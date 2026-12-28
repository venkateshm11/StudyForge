import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  runTransaction,
  setDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from './config';
import {
  buildDefaultPersonalRewards,
  buildDefaultSubjects,
  DEFAULT_GENERAL_SETTINGS,
  DEFAULT_REWARD_SETTINGS,
} from '../lib/constants';
import {
  enqueuePendingSync,
  getAllPendingSync,
  removePendingSync,
  updatePendingSyncAttempt,
} from '../lib/idbStore';
import type {
  AchievementRecord,
  ActiveTimerState,
  DailyReview,
  DailyStats,
  DistractionRecord,
  ExamDate,
  GeneralSettings,
  PendingSyncItem,
  PersonalReward,
  RewardRedemption,
  RewardSettings,
  RewardTransaction,
  ScheduleBlock,
  StudyForgeBackup,
  StudySession,
  Subject,
  UserProfile,
  WeeklyChallenge,
} from '../types/models';

function getDb() {
  if (!db) throw new Error('Firestore is not initialized.');
  return db;
}

function userDoc(uid: string) {
  return doc(getDb(), 'users', uid);
}

function subCol(uid: string, name: string) {
  return collection(getDb(), 'users', uid, name);
}

function subDoc(uid: string, name: string, id: string) {
  return doc(getDb(), 'users', uid, name, id);
}

/**
 * Removes undefined values recursively before writing to Firestore.
 */
function stripUndefined<T>(obj: T): T {
  if (Array.isArray(obj)) {
    return obj.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (obj && typeof obj === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return obj;
}

/**
 * Resilient write helper: writes to Firestore immediately; if offline/error, queues
 * deterministically in IndexedDB pending sync queue so data is never silently dropped.
 */
export async function resilientSet(
  uid: string,
  colName: string,
  docId: string,
  payload: Record<string, unknown>
): Promise<boolean> {
  const clean = stripUndefined(payload);
  try {
    await setDoc(subDoc(uid, colName, docId), clean, { merge: true });
    return true;
  } catch (err) {
    const item: PendingSyncItem = {
      id: `${colName}__${docId}`,
      collection: colName,
      docId,
      operation: 'set',
      payload: clean,
      createdAt: Date.now(),
      attempts: 1,
      lastError: err instanceof Error ? err.message : String(err),
    };
    await enqueuePendingSync(item);
    return false;
  }
}

export async function resilientDelete(
  uid: string,
  colName: string,
  docId: string
): Promise<boolean> {
  try {
    await deleteDoc(subDoc(uid, colName, docId));
    return true;
  } catch (err) {
    const item: PendingSyncItem = {
      id: `${colName}__${docId}`,
      collection: colName,
      docId,
      operation: 'delete',
      createdAt: Date.now(),
      attempts: 1,
      lastError: err instanceof Error ? err.message : String(err),
    };
    await enqueuePendingSync(item);
    return false;
  }
}

/**
 * Replays IndexedDB pending sync items against Firestore with duplicate-write protection.
 * For mutable docs that already exist, preserves immutable fields (createdAt, id, userId)
 * so queued updates never stay permanently stuck on Firestore security rules.
 */
export async function flushPendingSyncQueue(uid: string): Promise<{
  flushed: number;
  remaining: number;
  failed: boolean;
  lastError?: string;
}> {
  const queue = await getAllPendingSync();
  if (queue.length === 0) return { flushed: 0, remaining: 0, failed: false };

  let flushed = 0;
  let failed = false;
  let lastError: string | undefined;

  for (const item of queue) {
    try {
      const ref = subDoc(uid, item.collection, item.docId);
      if (item.operation === 'delete') {
        await deleteDoc(ref);
      } else if (item.payload) {
        const cleanPayload = stripUndefined(item.payload);
        // Immutable collections must never be overwritten via merge if doc already exists
        if (
          item.collection === 'rewardTransactions' ||
          item.collection === 'achievements' ||
          item.collection === 'rewardRedemptions'
        ) {
          const existing = await getDoc(ref);
          if (!existing.exists()) {
            await setDoc(ref, cleanPayload);
          }
        } else if (
          item.collection === 'rewards' ||
          item.collection === 'subjects' ||
          item.collection === 'schedules' ||
          item.collection === 'distractions' ||
          item.collection === 'reviews' ||
          item.collection === 'sessions' ||
          item.collection === 'exams'
        ) {
          const existing = await getDoc(ref);
          if (existing.exists()) {
            // Preserve immutable createdAt / id / userId on existing docs so update rules pass
            const existingData = existing.data() as Record<string, unknown>;
            const safeUpdate: Record<string, unknown> = { ...cleanPayload };
            if ('createdAt' in existingData) safeUpdate.createdAt = existingData.createdAt;
            if ('id' in existingData) safeUpdate.id = existingData.id;
            if ('userId' in existingData) safeUpdate.userId = existingData.userId;
            await setDoc(ref, safeUpdate, { merge: true });
          } else {
            await setDoc(ref, cleanPayload, { merge: true });
          }
        } else {
          await setDoc(ref, cleanPayload, { merge: true });
        }
      }
      await removePendingSync(item.id);
      flushed += 1;
    } catch (err) {
      failed = true;
      lastError = err instanceof Error ? err.message : String(err);
      await updatePendingSyncAttempt(item.id, lastError);
    }
  }

  const remaining = (await getAllPendingSync()).length;
  return { flushed, remaining, failed, lastError };
}

/**
 * First-time user bootstrap: initializes default settings, 8 banking exam subjects,
 * and starter personal reward shop items ONLY if missing (never overwrites user edits).
 */
export async function bootstrapNewAccountData(uid: string): Promise<void> {
  const fbDb = getDb();
  const now = Date.now();
  const batch = writeBatch(fbDb);
  let hasWrites = false;

  const generalRef = subDoc(uid, 'settings', 'general');
  const generalSnap = await getDoc(generalRef);
  if (!generalSnap.exists()) {
    batch.set(generalRef, { ...DEFAULT_GENERAL_SETTINGS, updatedAt: now });
    hasWrites = true;
  }

  const rewardSettingsRef = subDoc(uid, 'settings', 'rewardSettings');
  const rewardSettingsSnap = await getDoc(rewardSettingsRef);
  if (!rewardSettingsSnap.exists()) {
    batch.set(rewardSettingsRef, { ...DEFAULT_REWARD_SETTINGS, updatedAt: now });
    hasWrites = true;
  }

  const subjectsSnap = await getDocs(subCol(uid, 'subjects'));
  if (subjectsSnap.empty) {
    for (const sub of buildDefaultSubjects(uid, now)) {
      batch.set(subDoc(uid, 'subjects', sub.id), sub);
    }
    hasWrites = true;
  }

  const rewardsSnap = await getDocs(subCol(uid, 'rewards'));
  if (rewardsSnap.empty) {
    for (const reward of buildDefaultPersonalRewards(uid, now)) {
      batch.set(subDoc(uid, 'rewards', reward.id), reward);
    }
    hasWrites = true;
  }

  if (hasWrites) {
    await batch.commit();
  }
}

export interface UserDataSubscriptions {
  onProfile: (profile: UserProfile | null) => void;
  onSettings: (settings: GeneralSettings) => void;
  onRewardSettings: (settings: RewardSettings) => void;
  onSubjects: (items: Subject[]) => void;
  onSessions: (items: StudySession[]) => void;
  onDailyStats: (items: DailyStats[]) => void;
  onSchedules: (items: ScheduleBlock[]) => void;
  onDistractions: (items: DistractionRecord[]) => void;
  onReviews: (items: DailyReview[]) => void;
  onAchievements: (items: AchievementRecord[]) => void;
  onChallenges: (items: WeeklyChallenge[]) => void;
  onTransactions: (items: RewardTransaction[]) => void;
  onRewards: (items: PersonalReward[]) => void;
  onRedemptions: (items: RewardRedemption[]) => void;
  onExams: (items: ExamDate[]) => void;
  onRemoteActiveTimer: (timer: ActiveTimerState | null) => void;
  onError: (err: Error) => void;
}

export function subscribeAllUserData(uid: string, handlers: UserDataSubscriptions): Unsubscribe {
  const unsubs: Unsubscribe[] = [];
  const handleErr = (e: Error) => handlers.onError(e);

  unsubs.push(
    onSnapshot(
      userDoc(uid),
      (snap) => handlers.onProfile(snap.exists() ? (snap.data() as UserProfile) : null),
      handleErr
    )
  );
  unsubs.push(
    onSnapshot(
      subDoc(uid, 'settings', 'general'),
      (snap) => {
        if (snap.exists()) {
          handlers.onSettings({ ...DEFAULT_GENERAL_SETTINGS, ...(snap.data() as Partial<GeneralSettings>) });
        }
      },
      handleErr
    )
  );
  unsubs.push(
    onSnapshot(
      subDoc(uid, 'settings', 'rewardSettings'),
      (snap) => {
        if (snap.exists()) {
          handlers.onRewardSettings({ ...DEFAULT_REWARD_SETTINGS, ...(snap.data() as Partial<RewardSettings>) });
        }
      },
      handleErr
    )
  );
  unsubs.push(
    onSnapshot(
      subCol(uid, 'subjects'),
      (snap) =>
        handlers.onSubjects(
          snap.docs.map((d) => d.data() as Subject).sort((a, b) => a.order - b.order)
        ),
      handleErr
    )
  );
  unsubs.push(
    onSnapshot(
      subCol(uid, 'sessions'),
      (snap) =>
        handlers.onSessions(
          snap.docs.map((d) => d.data() as StudySession).sort((a, b) => b.startTime - a.startTime)
        ),
      handleErr
    )
  );
  unsubs.push(
    onSnapshot(
      subCol(uid, 'dailyStats'),
      (snap) =>
        handlers.onDailyStats(
          snap.docs.map((d) => d.data() as DailyStats).sort((a, b) => b.dateKey.localeCompare(a.dateKey))
        ),
      handleErr
    )
  );
  unsubs.push(
    onSnapshot(
      subCol(uid, 'schedules'),
      (snap) =>
        handlers.onSchedules(
          snap.docs
            .map((d) => d.data() as ScheduleBlock)
            .sort((a, b) => a.dateKey.localeCompare(b.dateKey) || a.startMinutes - b.startMinutes)
        ),
      handleErr
    )
  );
  unsubs.push(
    onSnapshot(
      subCol(uid, 'distractions'),
      (snap) =>
        handlers.onDistractions(
          snap.docs.map((d) => d.data() as DistractionRecord).sort((a, b) => b.occurredAt - a.occurredAt)
        ),
      handleErr
    )
  );
  unsubs.push(
    onSnapshot(
      subCol(uid, 'reviews'),
      (snap) =>
        handlers.onReviews(
          snap.docs.map((d) => d.data() as DailyReview).sort((a, b) => b.dateKey.localeCompare(a.dateKey))
        ),
      handleErr
    )
  );
  unsubs.push(
    onSnapshot(
      subCol(uid, 'achievements'),
      (snap) =>
        handlers.onAchievements(
          snap.docs.map((d) => d.data() as AchievementRecord).sort((a, b) => b.unlockedAt - a.unlockedAt)
        ),
      handleErr
    )
  );
  unsubs.push(
    onSnapshot(
      subCol(uid, 'weeklyChallenges'),
      (snap) => handlers.onChallenges(snap.docs.map((d) => d.data() as WeeklyChallenge)),
      handleErr
    )
  );
  unsubs.push(
    onSnapshot(
      subCol(uid, 'rewardTransactions'),
      (snap) =>
        handlers.onTransactions(
          snap.docs.map((d) => d.data() as RewardTransaction).sort((a, b) => b.createdAt - a.createdAt)
        ),
      handleErr
    )
  );
  unsubs.push(
    onSnapshot(
      subCol(uid, 'rewards'),
      (snap) =>
        handlers.onRewards(
          snap.docs.map((d) => d.data() as PersonalReward).sort((a, b) => a.cost - b.cost)
        ),
      handleErr
    )
  );
  unsubs.push(
    onSnapshot(
      subCol(uid, 'rewardRedemptions'),
      (snap) =>
        handlers.onRedemptions(
          snap.docs.map((d) => d.data() as RewardRedemption).sort((a, b) => b.redeemedAt - a.redeemedAt)
        ),
      handleErr
    )
  );
  unsubs.push(
    onSnapshot(
      subCol(uid, 'exams'),
      (snap) =>
        handlers.onExams(
          snap.docs
            .map((d) => d.data() as ExamDate)
            .sort((a, b) => a.examDate.localeCompare(b.examDate))
        ),
      handleErr
    )
  );
  unsubs.push(
    onSnapshot(
      subDoc(uid, 'activeSession', 'current'),
      (snap) => handlers.onRemoteActiveTimer(snap.exists() ? (snap.data() as ActiveTimerState) : null),
      handleErr
    )
  );

  return () => {
    for (const u of unsubs) u();
  };
}

// Specific domain writers
export const saveUserProfile = async (uid: string, patch: Partial<UserProfile>) => {
  await setDoc(userDoc(uid), stripUndefined({ ...patch, uid, updatedAt: Date.now() }), { merge: true });
};

export const saveGeneralSettings = (uid: string, settings: GeneralSettings) =>
  resilientSet(uid, 'settings', 'general', { ...settings, updatedAt: Date.now() });

export const saveRewardSettings = (uid: string, settings: RewardSettings) =>
  resilientSet(uid, 'settings', 'rewardSettings', { ...settings, updatedAt: Date.now() });

export const saveSubject = (uid: string, subject: Subject) =>
  resilientSet(uid, 'subjects', subject.id, { ...subject, userId: uid, updatedAt: Date.now() });

export const saveSession = (uid: string, session: StudySession) =>
  resilientSet(uid, 'sessions', session.id, { ...session, userId: uid, updatedAt: Date.now() });

export const saveRemoteActiveTimer = (uid: string, state: ActiveTimerState | null) =>
  state
    ? resilientSet(uid, 'activeSession', 'current', { ...state, userId: uid, updatedAt: Date.now() })
    : resilientDelete(uid, 'activeSession', 'current');

export const saveDailyStatsDoc = (uid: string, stats: DailyStats) =>
  resilientSet(uid, 'dailyStats', stats.dateKey, { ...stats, userId: uid, updatedAt: Date.now() });

export const saveScheduleBlock = (uid: string, block: ScheduleBlock) =>
  resilientSet(uid, 'schedules', block.id, { ...block, userId: uid, updatedAt: Date.now() });

export const deleteScheduleBlock = (uid: string, blockId: string) =>
  resilientDelete(uid, 'schedules', blockId);

export const saveDistraction = (uid: string, record: DistractionRecord) =>
  resilientSet(uid, 'distractions', record.id, { ...record, userId: uid });

export const deleteDistraction = (uid: string, id: string) =>
  resilientDelete(uid, 'distractions', id);

export const saveDailyReview = (uid: string, review: DailyReview) =>
  resilientSet(uid, 'reviews', review.dateKey, { ...review, userId: uid, updatedAt: Date.now() });

export const savePersonalReward = (uid: string, reward: PersonalReward) =>
  resilientSet(uid, 'rewards', reward.id, { ...reward, userId: uid, updatedAt: Date.now() });

export const deletePersonalReward = (uid: string, id: string) =>
  resilientDelete(uid, 'rewards', id);

export const saveExamDate = (uid: string, exam: ExamDate) =>
  resilientSet(uid, 'exams', exam.id, { ...exam, userId: uid, updatedAt: Date.now() });

export const deleteExamDate = (uid: string, id: string) =>
  resilientDelete(uid, 'exams', id);

export const saveWeeklyChallengesBatch = async (uid: string, challenges: WeeklyChallenge[]) => {
  const fbDb = getDb();
  const batch = writeBatch(fbDb);
  for (const ch of challenges) {
    batch.set(subDoc(uid, 'weeklyChallenges', ch.id), stripUndefined({ ...ch, userId: uid }), { merge: true });
  }
  await batch.commit();
};

/**
 * Atomically awards idempotent XP transactions & achievements inside a Firestore transaction.
 * Guarantees no duplicate rewards even across rapid refreshes or multi-tab events.
 */
export async function commitRewardBatchAtomic(
  uid: string,
  newTransactions: RewardTransaction[],
  newAchievements: AchievementRecord[]
): Promise<{ committedTransactions: RewardTransaction[]; committedAchievements: AchievementRecord[] }> {
  if (newTransactions.length === 0 && newAchievements.length === 0) {
    return { committedTransactions: [], committedAchievements: [] };
  }
  const fbDb = getDb();
  const settingsRef = subDoc(uid, 'settings', 'rewardSettings');

  return runTransaction(fbDb, async (tx) => {
    const settingsSnap = await tx.get(settingsRef);
    const currentSettings: RewardSettings = settingsSnap.exists()
      ? { ...DEFAULT_REWARD_SETTINGS, ...(settingsSnap.data() as Partial<RewardSettings>) }
      : { ...DEFAULT_REWARD_SETTINGS };

    const txSnaps = await Promise.all(
      newTransactions.map((t) => tx.get(subDoc(uid, 'rewardTransactions', t.id)))
    );
    const achSnaps = await Promise.all(
      newAchievements.map((a) => tx.get(subDoc(uid, 'achievements', a.id)))
    );

    const committedTransactions: RewardTransaction[] = [];
    const committedAchievements: AchievementRecord[] = [];
    let xpDelta = 0;

    newTransactions.forEach((item, idx) => {
      if (!txSnaps[idx].exists()) {
        tx.set(subDoc(uid, 'rewardTransactions', item.id), stripUndefined({ ...item, userId: uid }));
        committedTransactions.push(item);
        if (item.type === 'earn') xpDelta += item.amount;
      }
    });

    newAchievements.forEach((ach, idx) => {
      if (!achSnaps[idx].exists()) {
        tx.set(subDoc(uid, 'achievements', ach.id), stripUndefined({ ...ach, userId: uid }));
        committedAchievements.push(ach);
      }
    });

    if (xpDelta > 0) {
      tx.set(
        settingsRef,
        {
          ...currentSettings,
          xpBalance: currentSettings.xpBalance + xpDelta,
          totalXpEarned: currentSettings.totalXpEarned + xpDelta,
          updatedAt: Date.now(),
        },
        { merge: true }
      );
    }

    return { committedTransactions, committedAchievements };
  });
}

/**
 * Atomically redeems a Personal Reward from the Shop inside a Firestore transaction.
 * Never allows negative XP balance.
 */
export async function redeemPersonalRewardAtomic(
  uid: string,
  reward: PersonalReward,
  dateKey: string
): Promise<RewardRedemption> {
  const fbDb = getDb();
  const settingsRef = subDoc(uid, 'settings', 'rewardSettings');
  const now = Date.now();
  const redemptionId = `redeem_${reward.id}_${now}`;
  const txId = `shop_redeem_${reward.id}_${now}`;

  return runTransaction(fbDb, async (tx) => {
    const snap = await tx.get(settingsRef);
    const current: RewardSettings = snap.exists()
      ? { ...DEFAULT_REWARD_SETTINGS, ...(snap.data() as Partial<RewardSettings>) }
      : { ...DEFAULT_REWARD_SETTINGS };

    if (current.xpBalance < reward.cost) {
      throw new Error(`Insufficient XP balance. Need ${reward.cost} XP, have ${current.xpBalance} XP.`);
    }

    const redemption: RewardRedemption = {
      id: redemptionId,
      userId: uid,
      rewardId: reward.id,
      rewardTitle: reward.title,
      cost: reward.cost,
      redeemedAt: now,
    };

    const ledgerTx: RewardTransaction = {
      id: txId,
      userId: uid,
      type: 'redeem',
      amount: reward.cost,
      source: 'shop_redemption',
      referenceId: redemptionId,
      description: `Redeemed: ${reward.title}`,
      dateKey,
      createdAt: now,
    };

    tx.set(subDoc(uid, 'rewardRedemptions', redemptionId), redemption);
    tx.set(subDoc(uid, 'rewardTransactions', txId), ledgerTx);
    tx.set(
      settingsRef,
      {
        ...current,
        xpBalance: current.xpBalance - reward.cost,
        totalXpSpent: current.totalXpSpent + reward.cost,
        updatedAt: now,
      },
      { merge: true }
    );

    return redemption;
  });
}

/**
 * Restores a validated JSON backup safely in chunks (<= 400 writes per batch).
 * Preserves user UID ownership on every restored document.
 */
export async function restoreBackupToFirestore(uid: string, backup: StudyForgeBackup): Promise<number> {
  const fbDb = getDb();
  const ops: Array<{ col: string; id: string; data: Record<string, unknown> }> = [
    { col: 'settings', id: 'general', data: { ...backup.settings, updatedAt: Date.now() } },
    { col: 'settings', id: 'rewardSettings', data: { ...backup.rewardSettings, updatedAt: Date.now() } },
  ];

  const pushCollection = (col: string, items: Array<Record<string, unknown>>) => {
    for (const item of items) {
      const id = String(item.id || item.dateKey || item.achievementId || '');
      if (!id) continue;
      ops.push({ col, id, data: { ...item, userId: uid } });
    }
  };

  pushCollection('subjects', backup.subjects as unknown as Array<Record<string, unknown>>);
  pushCollection('sessions', backup.sessions as unknown as Array<Record<string, unknown>>);
  pushCollection('dailyStats', backup.dailyStats as unknown as Array<Record<string, unknown>>);
  pushCollection('schedules', backup.schedules as unknown as Array<Record<string, unknown>>);
  pushCollection('distractions', backup.distractions as unknown as Array<Record<string, unknown>>);
  pushCollection('reviews', backup.reviews as unknown as Array<Record<string, unknown>>);
  pushCollection('achievements', backup.achievements as unknown as Array<Record<string, unknown>>);
  pushCollection('weeklyChallenges', backup.weeklyChallenges as unknown as Array<Record<string, unknown>>);
  pushCollection('rewardTransactions', backup.rewardTransactions as unknown as Array<Record<string, unknown>>);
  pushCollection('rewards', backup.rewards as unknown as Array<Record<string, unknown>>);
  pushCollection('rewardRedemptions', backup.rewardRedemptions as unknown as Array<Record<string, unknown>>);
  if (Array.isArray(backup.exams)) {
    pushCollection('exams', backup.exams as unknown as Array<Record<string, unknown>>);
  }

  const CHUNK_SIZE = 380;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const batch = writeBatch(fbDb);
    const slice = ops.slice(i, i + CHUNK_SIZE);
    for (const op of slice) {
      batch.set(subDoc(uid, op.col, op.id), stripUndefined(op.data), { merge: true });
    }
    await batch.commit();
  }

  return ops.length;
}
