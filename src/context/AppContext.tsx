import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAuth } from './AuthContext';
import {
  DEFAULT_GENERAL_SETTINGS,
  DEFAULT_REWARD_SETTINGS,
  BACKUP_SCHEMA_VERSION,
} from '../lib/constants';
import { getDateKey, getSafeTimezone } from '../lib/dateUtils';
import {
  buildDailyAggregates,
  buildDailyStatsRecord,
  computeStreaks,
  computeWeeklyChallenges,
  type StreakSummary,
} from '../lib/analyticsEngine';
import {
  computeLevelProgress,
  deriveXpBalances,
  evaluatePendingRewards,
  type LevelProgress,
} from '../lib/rewardEngine';
import {
  detectInterruption,
  getActiveTimerFocusedSeconds,
  hasSessionOverlap,
  splitFocusedSecondsByDate,
} from '../lib/timerEngine';
import {
  getAllPendingSync,
  loadLocalActiveTimer,
  saveLocalActiveTimer,
} from '../lib/idbStore';
import {
  commitRewardBatchAtomic,
  deleteDistraction,
  deleteExamDate,
  deletePersonalReward,
  deleteScheduleBlock,
  flushPendingSyncQueue,
  redeemPersonalRewardAtomic,
  restoreBackupToFirestore,
  saveDailyReview,
  saveDailyStatsDoc,
  saveDistraction,
  saveExamDate,
  saveGeneralSettings,
  savePersonalReward,
  saveRemoteActiveTimer,
  saveRewardSettings,
  saveScheduleBlock,
  saveSession,
  saveSubject,
  saveUserProfile,
  saveWeeklyChallengesBatch,
  subscribeAllUserData,
} from '../firebase/dataService';
import type {
  AchievementRecord,
  ActiveTimerState,
  AuditEntry,
  DailyReview,
  DailyStats,
  DistractionRecord,
  ExamDate,
  FocusMode,
  GeneralSettings,
  PersonalReward,
  RewardRedemption,
  RewardSettings,
  RewardTransaction,
  ScheduleBlock,
  StudyForgeBackup,
  StudySession,
  Subject,
  SyncState,
  UserProfile,
  WeeklyChallenge,
} from '../types/models';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone: 'neutral' | 'success' | 'warning' | 'danger' | 'gold';
}

export interface InterruptionPromptState {
  timer: ActiveTimerState;
  unverifiedSeconds: number;
  lastKnownAt: number;
}

export interface CelebrationState {
  dateKey: string;
  leveledUpTo?: { level: number; title: string };
  newlyUnlockedAchievements: AchievementRecord[];
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface AppContextValue {
  dataReady: boolean;
  todayKey: string;
  profile: UserProfile | null;
  settings: GeneralSettings;
  rewardSettings: RewardSettings;
  subjects: Subject[];
  activeSubjects: Subject[];
  sessions: StudySession[];
  dailyStatsMap: Record<string, DailyStats>;
  todayStats: DailyStats;
  schedules: ScheduleBlock[];
  distractions: DistractionRecord[];
  reviews: DailyReview[];
  achievements: AchievementRecord[];
  weeklyChallenges: WeeklyChallenge[];
  transactions: RewardTransaction[];
  rewards: PersonalReward[];
  redemptions: RewardRedemption[];
  exams: ExamDate[];
  streaks: StreakSummary;
  levelProgress: LevelProgress;
  xpBalances: { xpBalance: number; totalXpEarned: number; totalXpSpent: number };
  syncState: SyncState;
  pendingSyncCount: number;
  isOnline: boolean;

  // Timer state & controls
  activeTimer: ActiveTimerState | null;
  interruptionPrompt: InterruptionPromptState | null;
  startSession: (params: {
    subjectId: string;
    topic: string;
    scheduleBlockId?: string | null;
    mode: FocusMode;
    notes?: string;
  }) => Promise<boolean>;
  pauseSession: () => Promise<void>;
  resumeSession: () => Promise<void>;
  togglePomodoroPhase: (nextPhase: 'focus' | 'break') => Promise<void>;
  updateActiveTimerNotes: (notes: string) => void;
  finishSession: (options?: {
    overrideEndTime?: number;
    reconciled?: boolean;
    notes?: string;
    discard?: boolean;
  }) => Promise<StudySession | null>;
  resolveInterruption: (action: 'verify_all' | 'stop_at_last_known' | 'custom_minutes', customMinutes?: number) => Promise<void>;

  // Domain actions
  updateSettings: (next: Partial<GeneralSettings>) => Promise<void>;
  updateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  upsertSubject: (subject: Subject) => Promise<void>;
  upsertScheduleBlock: (block: ScheduleBlock) => Promise<void>;
  removeScheduleBlock: (id: string) => Promise<void>;
  logDistraction: (params: { category: string; durationMinutes: number; note: string; occurredAt?: number }) => Promise<void>;
  removeDistraction: (id: string) => Promise<void>;
  submitDailyReview: (params: {
    dateKey: string;
    accomplished: string;
    timeWasted: string;
    improveTomorrow: string;
  }) => Promise<void>;
  correctSessionRecord: (params: {
    sessionId: string;
    newFocusedSeconds: number;
    newSubjectId: string;
    newTopic: string;
    newNotes: string;
    reason: string;
  }) => Promise<void>;
  upsertPersonalReward: (reward: PersonalReward, silent?: boolean) => Promise<void>;
  removePersonalReward: (id: string) => Promise<void>;
  redeemReward: (reward: PersonalReward) => Promise<void>;
  markChestClaimed: (dateKey: string) => Promise<void>;
  upsertExam: (exam: ExamDate) => Promise<void>;
  removeExam: (id: string) => Promise<void>;

  // Sync & Backup
  retrySync: () => Promise<void>;
  buildBackupSnapshot: () => StudyForgeBackup;
  restoreBackup: (backup: StudyForgeBackup) => Promise<number>;

  // UI & Modals
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
  celebration: CelebrationState | null;
  dismissCelebration: () => void;
  openMissionCelebration: (dateKey: string) => void;
  distractionModalOpen: boolean;
  setDistractionModalOpen: (open: boolean) => void;
  reviewModalOpen: boolean;
  setReviewModalOpen: (open: boolean) => void;
  canInstallPwa: boolean;
  promptInstallPwa: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();

  const [dataReady, setDataReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [settings, setSettings] = useState<GeneralSettings>(DEFAULT_GENERAL_SETTINGS);
  const [rewardSettings, setRewardSettings] = useState<RewardSettings>(DEFAULT_REWARD_SETTINGS);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [sessions, setSessions] = useState<StudySession[]>([]);
  const [storedDailyStats, setStoredDailyStats] = useState<DailyStats[]>([]);
  const [schedules, setSchedules] = useState<ScheduleBlock[]>([]);
  const [distractions, setDistractions] = useState<DistractionRecord[]>([]);
  const [reviews, setReviews] = useState<DailyReview[]>([]);
  const [achievements, setAchievements] = useState<AchievementRecord[]>([]);
  const [storedChallenges, setStoredChallenges] = useState<WeeklyChallenge[]>([]);
  const [transactions, setTransactions] = useState<RewardTransaction[]>([]);
  const [rewards, setRewards] = useState<PersonalReward[]>([]);
  const [redemptions, setRedemptions] = useState<RewardRedemption[]>([]);
  const [exams, setExams] = useState<ExamDate[]>([]);

  const [activeTimer, setActiveTimer] = useState<ActiveTimerState | null>(null);
  const [interruptionPrompt, setInterruptionPrompt] = useState<InterruptionPromptState | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [syncState, setSyncState] = useState<SyncState>(navigator.onLine ? 'online' : 'offline');
  const [pendingSyncCount, setPendingSyncCount] = useState(0);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [celebration, setCelebration] = useState<CelebrationState | null>(null);
  const [distractionModalOpen, setDistractionModalOpen] = useState(false);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [installPromptEvent, setInstallPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);

  const timezone = getSafeTimezone(settings.timezone);
  const [todayKey, setTodayKey] = useState(() => getDateKey(Date.now(), timezone));
  const timerRecoveryCheckedRef = useRef<string | null>(null);

  const pushToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Keep todayKey updated across timezone changes and midnight rollovers
  useEffect(() => {
    setTodayKey(getDateKey(Date.now(), timezone));
    const interval = setInterval(() => {
      const next = getDateKey(Date.now(), timezone);
      setTodayKey((prev) => (prev !== next ? next : prev));
    }, 30_000);
    return () => clearInterval(interval);
  }, [timezone]);

  // Apply theme attribute to :root (strictly opaque solid palettes)
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme);
  }, [settings.theme]);

  // Capture PWA install prompt
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPromptEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const promptInstallPwa = useCallback(async () => {
    if (!installPromptEvent) return;
    await installPromptEvent.prompt();
    await installPromptEvent.userChoice;
    setInstallPromptEvent(null);
  }, [installPromptEvent]);

  // Flush pending IndexedDB sync queue
  const retrySync = useCallback(async () => {
    if (!user) return;
    if (!navigator.onLine) {
      setSyncState('offline');
      const items = await getAllPendingSync();
      setPendingSyncCount(items.length);
      return;
    }
    setSyncState('syncing');
    const result = await flushPendingSyncQueue(user.uid);
    setPendingSyncCount(result.remaining);
    if (result.failed) {
      setSyncState('error');
      if (result.lastError) {
        pushToast({
          title: 'Sync failed',
          description: `${result.remaining} item${result.remaining === 1 ? '' : 's'} pending: ${result.lastError}`,
          tone: 'danger',
        });
      }
    } else {
      setSyncState('synced');
      if (result.flushed > 0) {
        pushToast({
          title: 'Synchronization complete',
          description: `Synced ${result.flushed} pending record${result.flushed === 1 ? '' : 's'} to Firestore.`,
          tone: 'success',
        });
      }
    }
  }, [user, pushToast]);

  // Online/offline listeners
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      setSyncState('syncing');
      retrySync();
    };
    const onOffline = () => {
      setIsOnline(false);
      setSyncState('offline');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [retrySync]);

  // Subscribe to all Firestore user collections + recover local timer
  useEffect(() => {
    if (!user) {
      setDataReady(false);
      setProfile(null);
      setSubjects([]);
      setSessions([]);
      setStoredDailyStats([]);
      setSchedules([]);
      setDistractions([]);
      setReviews([]);
      setAchievements([]);
      setStoredChallenges([]);
      setTransactions([]);
      setRewards([]);
      setRedemptions([]);
      setExams([]);
      setActiveTimer(null);
      setInterruptionPrompt(null);
      timerRecoveryCheckedRef.current = null;
      return;
    }

    let cancelled = false;
    setDataReady(false);

    // Recover local active timer immediately from IndexedDB/localStorage
    loadLocalActiveTimer(user.uid).then((localTimer) => {
      if (cancelled || timerRecoveryCheckedRef.current === user.uid) return;
      timerRecoveryCheckedRef.current = user.uid;
      if (localTimer) {
        const check = detectInterruption(localTimer, Date.now());
        if (check.isInterrupted) {
          setActiveTimer(localTimer);
          setInterruptionPrompt({
            timer: localTimer,
            unverifiedSeconds: check.unverifiedSeconds,
            lastKnownAt: check.lastKnownAt,
          });
        } else {
          setActiveTimer(localTimer);
        }
      }
    });

    getAllPendingSync().then((q) => {
      if (!cancelled) setPendingSyncCount(q.length);
    });

    const unsub = subscribeAllUserData(user.uid, {
      onProfile: setProfile,
      onSettings: setSettings,
      onRewardSettings: setRewardSettings,
      onSubjects: setSubjects,
      onSessions: setSessions,
      onDailyStats: setStoredDailyStats,
      onSchedules: setSchedules,
      onDistractions: setDistractions,
      onReviews: setReviews,
      onAchievements: setAchievements,
      onChallenges: setStoredChallenges,
      onTransactions: setTransactions,
      onRewards: setRewards,
      onRedemptions: setRedemptions,
      onExams: setExams,
      onRemoteActiveTimer: (remote) => {
        setActiveTimer((currentLocal) => {
          if (!currentLocal && remote) {
            const check = detectInterruption(remote, Date.now());
            if (check.isInterrupted) {
              setInterruptionPrompt({
                timer: remote,
                unverifiedSeconds: check.unverifiedSeconds,
                lastKnownAt: check.lastKnownAt,
              });
            }
            saveLocalActiveTimer(user.uid, remote);
            return remote;
          }
          if (currentLocal && remote && remote.updatedAt > currentLocal.updatedAt) {
            saveLocalActiveTimer(user.uid, remote);
            return remote;
          }
          return currentLocal;
        });
      },
      onError: (err) => {
        console.error('Firestore listener error:', err);
        setSyncState(navigator.onLine ? 'error' : 'offline');
      },
    });

    setDataReady(true);
    if (navigator.onLine) {
      flushPendingSyncQueue(user.uid).then((res) => {
        if (!cancelled) {
          setPendingSyncCount(res.remaining);
          setSyncState(res.failed ? 'error' : 'synced');
        }
      });
    } else {
      setSyncState('offline');
    }

    return () => {
      cancelled = true;
      unsub();
    };
  }, [user]);

  // Persist heartbeat every 10 seconds while running, and refresh cleanly on screen unlock / tab return
  useEffect(() => {
    if (!user || !activeTimer || interruptionPrompt) return;
    if (activeTimer.status !== 'running') return;

    const refreshHeartbeat = () => {
      const now = Date.now();
      const check = detectInterruption(activeTimer, now);
      if (check.isInterrupted) {
        setInterruptionPrompt({
          timer: activeTimer,
          unverifiedSeconds: check.unverifiedSeconds,
          lastKnownAt: check.lastKnownAt,
        });
        return;
      }
      const updated: ActiveTimerState = {
        ...activeTimer,
        lastHeartbeatAt: now,
        updatedAt: now,
      };
      setActiveTimer(updated);
      saveLocalActiveTimer(user.uid, updated);
    };

    const id = setInterval(refreshHeartbeat, 10_000);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refreshHeartbeat();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [user, activeTimer, interruptionPrompt]);

  // Derived daily aggregates (always truthful to verified completed sessions)
  const aggregates = useMemo(
    () => buildDailyAggregates(sessions, distractions),
    [sessions, distractions]
  );

  const dailyStatsMap = useMemo(() => {
    const map: Record<string, DailyStats> = {};
    // Preserve historical stored targets
    const storedMap = new Map(storedDailyStats.map((d) => [d.dateKey, d]));
    const keys = new Set<string>([...Object.keys(aggregates), ...storedMap.keys(), todayKey]);

    for (const key of keys) {
      const existing = storedMap.get(key);
      const targetMins =
        key === todayKey
          ? settings.dailyTargetMinutes
          : existing?.targetMinutes ?? settings.dailyTargetMinutes;
      map[key] = buildDailyStatsRecord(
        user?.uid ?? '',
        key,
        aggregates,
        targetMins,
        existing?.updatedAt ?? Date.now()
      );
    }
    return map;
  }, [aggregates, storedDailyStats, todayKey, settings.dailyTargetMinutes, user]);

  const todayStats = useMemo(
    () =>
      dailyStatsMap[todayKey] ??
      buildDailyStatsRecord(user?.uid ?? '', todayKey, aggregates, settings.dailyTargetMinutes),
    [dailyStatsMap, todayKey, user, aggregates, settings.dailyTargetMinutes]
  );

  const streaks = useMemo(
    () => computeStreaks(dailyStatsMap, todayKey, settings.dailyTargetMinutes),
    [dailyStatsMap, todayKey, settings.dailyTargetMinutes]
  );

  const weeklyChallenges = useMemo(() => {
    if (!user) return storedChallenges;
    return computeWeeklyChallenges(user.uid, todayKey, dailyStatsMap, subjects, distractions);
  }, [user, todayKey, dailyStatsMap, subjects, distractions, storedChallenges]);

  const xpBalances = useMemo(() => {
    if (transactions.length > 0) {
      const derived = deriveXpBalances(transactions);
      return derived;
    }
    return {
      xpBalance: rewardSettings.xpBalance,
      totalXpEarned: rewardSettings.totalXpEarned,
      totalXpSpent: rewardSettings.totalXpSpent,
    };
  }, [transactions, rewardSettings]);

  const levelProgress = useMemo(
    () => computeLevelProgress(xpBalances.totalXpEarned),
    [xpBalances.totalXpEarned]
  );

  const activeSubjects = useMemo(
    () => subjects.filter((s) => !s.archived),
    [subjects]
  );

  // Check and award deterministic XP / achievements safely after session mutations
  const runRewardCheck = useCallback(
    async (nextSessions: StudySession[], nextDailyMap: Record<string, DailyStats>, triggerCelebration: boolean) => {
      if (!user) return;
      const nextStreaks = computeStreaks(nextDailyMap, todayKey, settings.dailyTargetMinutes);
      const evaluation = evaluatePendingRewards({
        userId: user.uid,
        todayKey,
        dailyStatsMap: nextDailyMap,
        sessions: nextSessions,
        streaks: nextStreaks,
        existingTransactions: transactions,
        existingAchievements: achievements,
        currentTotalXpEarned: xpBalances.totalXpEarned,
      });

      if (evaluation.newTransactions.length > 0 || evaluation.newAchievements.length > 0) {
        try {
          const { committedAchievements } = await commitRewardBatchAtomic(
            user.uid,
            evaluation.newTransactions,
            evaluation.newAchievements
          );

          if (triggerCelebration && evaluation.dailyMissionJustCompleted) {
            setCelebration({
              dateKey: todayKey,
              leveledUpTo: evaluation.leveledUp
                ? { level: evaluation.newLevel.level, title: evaluation.newLevel.title }
                : undefined,
              newlyUnlockedAchievements: committedAchievements,
            });
          } else {
            if (evaluation.leveledUp) {
              pushToast({
                title: `Level Up: ${evaluation.newLevel.title}`,
                description: `You reached Level ${evaluation.newLevel.level}.`,
                tone: 'gold',
              });
            }
            for (const ach of committedAchievements) {
              pushToast({
                title: `Achievement Unlocked: ${ach.title}`,
                description: `+${ach.xpReward} XP awarded.`,
                tone: 'gold',
              });
            }
          }
        } catch (err) {
          console.error('Reward evaluation commit deferred:', err);
        }
      }
    },
    [user, todayKey, settings.dailyTargetMinutes, transactions, achievements, xpBalances.totalXpEarned, pushToast]
  );

  // Timer controls
  const startSession = useCallback(
    async (params: {
      subjectId: string;
      topic: string;
      scheduleBlockId?: string | null;
      mode: FocusMode;
      notes?: string;
    }) => {
      if (!user) return false;
      if (activeTimer) {
        pushToast({
          title: 'Session already active',
          description: 'Finish your current session before starting a new one.',
          tone: 'warning',
        });
        return false;
      }
      const now = Date.now();
      const sessionId = `sess_${now}_${Math.random().toString(36).slice(2, 8)}`;
      const next: ActiveTimerState = {
        sessionId,
        userId: user.uid,
        subjectId: params.subjectId,
        topic: params.topic.trim(),
        scheduleBlockId: params.scheduleBlockId ?? null,
        mode: params.mode,
        pomodoroFocusMinutes: settings.focusMinutes,
        pomodoroBreakMinutes: settings.breakMinutes,
        phase: 'focus',
        phaseStartedAt: now,
        phasePausedAt: null,
        phasePausedAccumulatedMs: 0,
        sessionStartTime: now,
        pauseIntervals: [],
        completedBreakSeconds: 0,
        completedPomodoros: 0,
        lastHeartbeatAt: now,
        status: 'running',
        notes: params.notes?.trim() ?? '',
        updatedAt: now,
      };
      setActiveTimer(next);
      await saveLocalActiveTimer(user.uid, next);
      saveRemoteActiveTimer(user.uid, next);

      // Update linked schedule block to in_progress
      if (params.scheduleBlockId) {
        const block = schedules.find((b) => b.id === params.scheduleBlockId);
        if (block && block.status !== 'completed') {
          saveScheduleBlock(user.uid, { ...block, status: 'in_progress', updatedAt: now });
        }
      }

      pushToast({ title: 'Focus session started', tone: 'success' });
      return true;
    },
    [user, activeTimer, settings.focusMinutes, settings.breakMinutes, schedules, pushToast]
  );

  const pauseSession = useCallback(async () => {
    if (!user || !activeTimer || activeTimer.status !== 'running') return;
    const now = Date.now();
    const next: ActiveTimerState = {
      ...activeTimer,
      status: 'paused',
      phasePausedAt: now,
      lastHeartbeatAt: now,
      pauseIntervals:
        activeTimer.phase === 'focus'
          ? [...activeTimer.pauseIntervals, { pausedAt: now, resumedAt: null }]
          : activeTimer.pauseIntervals,
      updatedAt: now,
    };
    setActiveTimer(next);
    await saveLocalActiveTimer(user.uid, next);
    saveRemoteActiveTimer(user.uid, next);
  }, [user, activeTimer]);

  const resumeSession = useCallback(async () => {
    if (!user || !activeTimer || activeTimer.status !== 'paused') return;
    const now = Date.now();
    const pausedMs = activeTimer.phasePausedAt ? Math.max(0, now - activeTimer.phasePausedAt) : 0;
    const nextIntervals = activeTimer.pauseIntervals.map((p, idx) =>
      idx === activeTimer.pauseIntervals.length - 1 && p.resumedAt === null
        ? { ...p, resumedAt: now }
        : p
    );
    const next: ActiveTimerState = {
      ...activeTimer,
      status: 'running',
      phasePausedAt: null,
      phasePausedAccumulatedMs: activeTimer.phasePausedAccumulatedMs + pausedMs,
      pauseIntervals: nextIntervals,
      lastHeartbeatAt: now,
      updatedAt: now,
    };
    setActiveTimer(next);
    await saveLocalActiveTimer(user.uid, next);
    saveRemoteActiveTimer(user.uid, next);
  }, [user, activeTimer]);

  const togglePomodoroPhase = useCallback(
    async (nextPhase: 'focus' | 'break') => {
      if (!user || !activeTimer || activeTimer.phase === nextPhase) return;
      const now = Date.now();
      let pauseIntervals = [...activeTimer.pauseIntervals];
      let completedBreakSeconds = activeTimer.completedBreakSeconds;
      let completedPomodoros = activeTimer.completedPomodoros;

      if (nextPhase === 'break') {
        // Switching from focus -> break: record pause interval so break time NEVER counts
        if (activeTimer.status === 'running') {
          pauseIntervals.push({ pausedAt: now, resumedAt: null });
        }
        completedPomodoros += 1;
      } else {
        // Switching from break -> focus: close open pause interval and store break duration separately
        const breakElapsed = Math.max(
          0,
          Math.floor((now - activeTimer.phaseStartedAt - activeTimer.phasePausedAccumulatedMs) / 1000)
        );
        completedBreakSeconds += breakElapsed;
        pauseIntervals = pauseIntervals.map((p, idx) =>
          idx === pauseIntervals.length - 1 && p.resumedAt === null
            ? { ...p, resumedAt: now }
            : p
        );
      }

      const next: ActiveTimerState = {
        ...activeTimer,
        phase: nextPhase,
        phaseStartedAt: now,
        phasePausedAt: null,
        phasePausedAccumulatedMs: 0,
        status: 'running',
        pauseIntervals,
        completedBreakSeconds,
        completedPomodoros,
        lastHeartbeatAt: now,
        updatedAt: now,
      };
      setActiveTimer(next);
      await saveLocalActiveTimer(user.uid, next);
      saveRemoteActiveTimer(user.uid, next);
    },
    [user, activeTimer]
  );

  const updateActiveTimerNotes = useCallback(
    (notes: string) => {
      if (!user || !activeTimer) return;
      const next = { ...activeTimer, notes, updatedAt: Date.now() };
      setActiveTimer(next);
      saveLocalActiveTimer(user.uid, next);
    },
    [user, activeTimer]
  );

  const finishSession = useCallback(
    async (options?: {
      overrideEndTime?: number;
      reconciled?: boolean;
      notes?: string;
      discard?: boolean;
    }): Promise<StudySession | null> => {
      if (!user || !activeTimer) return null;
      const now = options?.overrideEndTime ?? Date.now();

      // Clear local & remote active timer first to prevent double-submit
      const timerSnapshot = activeTimer;
      setActiveTimer(null);
      setInterruptionPrompt(null);
      await saveLocalActiveTimer(user.uid, null);
      saveRemoteActiveTimer(user.uid, null);

      if (options?.discard) {
        if (timerSnapshot.scheduleBlockId) {
          const blk = schedules.find((b) => b.id === timerSnapshot.scheduleBlockId);
          if (blk && blk.status === 'in_progress') {
            saveScheduleBlock(user.uid, { ...blk, status: 'upcoming', updatedAt: Date.now() });
          }
        }
        pushToast({ title: 'Session discarded', description: 'Zero time recorded.', tone: 'neutral' });
        return null;
      }

      // Close any open pause interval at effective end time
      const closedPauses = timerSnapshot.pauseIntervals.map((p) =>
        p.resumedAt === null ? { ...p, resumedAt: Math.min(now, Math.max(p.pausedAt, now)) } : p
      );

      let extraBreakSeconds = 0;
      let effectiveEnd = now;
      if (timerSnapshot.phase === 'break') {
        extraBreakSeconds = Math.max(
          0,
          Math.floor((now - timerSnapshot.phaseStartedAt - timerSnapshot.phasePausedAccumulatedMs) / 1000)
        );
        effectiveEnd = Math.min(now, timerSnapshot.phaseStartedAt);
      }

      const split = splitFocusedSecondsByDate(
        timerSnapshot.sessionStartTime,
        effectiveEnd,
        closedPauses,
        timezone
      );

      if (split.totalSeconds < 1) {
        pushToast({
          title: 'No focused time to save',
          description: 'Session ended with less than 1 verified second.',
          tone: 'warning',
        });
        return null;
      }

      // Prevent overlapping sessions by clamping notice
      if (hasSessionOverlap(timerSnapshot.sessionStartTime, effectiveEnd, sessions, timerSnapshot.sessionId)) {
        pushToast({
          title: 'Overlap notice',
          description: 'This interval partially overlapped an existing session. Review in History if needed.',
          tone: 'warning',
        });
      }

      const completedSession: StudySession = {
        id: timerSnapshot.sessionId,
        userId: user.uid,
        subjectId: timerSnapshot.subjectId,
        topic: timerSnapshot.topic,
        scheduleBlockId: timerSnapshot.scheduleBlockId,
        mode: timerSnapshot.mode,
        startTime: timerSnapshot.sessionStartTime,
        endTime: effectiveEnd,
        pauseIntervals: closedPauses,
        focusedSeconds: split.totalSeconds,
        breakSeconds: timerSnapshot.completedBreakSeconds + extraBreakSeconds,
        status: 'completed',
        dateKeys: split.dateKeys,
        dateSegments: split.dateSegments,
        notes: (options?.notes ?? timerSnapshot.notes ?? '').trim(),
        reconciled: options?.reconciled ?? false,
        auditTrail: [],
        createdAt: timerSnapshot.sessionStartTime,
        updatedAt: Date.now(),
      };

      // Optimistic offline-safe write
      setSyncState(navigator.onLine ? 'syncing' : 'offline');
      const synced = await saveSession(user.uid, completedSession);

      // Update affected dailyStats docs (handles midnight splits cleanly)
      const nextSessions = [completedSession, ...sessions.filter((s) => s.id !== completedSession.id)];
      const nextAgg = buildDailyAggregates(nextSessions, distractions);
      const nextDailyMap: Record<string, DailyStats> = { ...dailyStatsMap };
      for (const dk of split.dateKeys) {
        const targetMins =
          dk === todayKey
            ? settings.dailyTargetMinutes
            : dailyStatsMap[dk]?.targetMinutes ?? settings.dailyTargetMinutes;
        const statDoc = buildDailyStatsRecord(user.uid, dk, nextAgg, targetMins);
        nextDailyMap[dk] = statDoc;
        await saveDailyStatsDoc(user.uid, statDoc);
      }

      // Mark linked schedule block completed (ONLY from verified study activity)
      if (timerSnapshot.scheduleBlockId) {
        const block = schedules.find((b) => b.id === timerSnapshot.scheduleBlockId);
        if (block) {
          await saveScheduleBlock(user.uid, {
            ...block,
            status: 'completed',
            completedSessionIds: Array.from(new Set([...(block.completedSessionIds ?? []), completedSession.id])),
            updatedAt: Date.now(),
          });
        }
      }

      // Evaluate deterministic XP & Achievements
      await runRewardCheck(nextSessions, nextDailyMap, true);

      // Update pending count & sync status
      const q = await getAllPendingSync();
      setPendingSyncCount(q.length);
      setSyncState(synced && q.length === 0 ? 'synced' : navigator.onLine ? 'error' : 'offline');

      pushToast({
        title: 'Session recorded',
        description: synced
          ? 'Saved and synchronized to Firestore.'
          : 'Saved locally. Will sync automatically when online.',
        tone: synced ? 'success' : 'warning',
      });

      return completedSession;
    },
    [
      user,
      activeTimer,
      timezone,
      sessions,
      distractions,
      dailyStatsMap,
      todayKey,
      settings.dailyTargetMinutes,
      schedules,
      runRewardCheck,
      pushToast,
    ]
  );

  const resolveInterruption = useCallback(
    async (action: 'verify_all' | 'stop_at_last_known' | 'custom_minutes', customMinutes = 0) => {
      if (!user || !interruptionPrompt) return;
      const { timer, lastKnownAt } = interruptionPrompt;
      const now = Date.now();

      if (action === 'verify_all') {
        // User explicitly verifies the unverified interval was genuine study
        const resumed: ActiveTimerState = { ...timer, lastHeartbeatAt: now, updatedAt: now };
        setActiveTimer(resumed);
        setInterruptionPrompt(null);
        await saveLocalActiveTimer(user.uid, resumed);
        saveRemoteActiveTimer(user.uid, resumed);
        pushToast({ title: 'Interval verified', description: 'Timer resumed.', tone: 'success' });
      } else if (action === 'stop_at_last_known') {
        // Honest fallback: stop session at last heartbeat (discard unverified gap)
        await finishSession({ overrideEndTime: lastKnownAt, reconciled: true });
      } else {
        // Custom verified minutes during the gap: pause the remainder
        const verifiedGapMs = Math.max(0, Math.min(now - lastKnownAt, customMinutes * 60_000));
        const unverifiedStart = lastKnownAt + verifiedGapMs;
        const nextPauses =
          unverifiedStart < now
            ? [...timer.pauseIntervals, { pausedAt: unverifiedStart, resumedAt: now }]
            : timer.pauseIntervals;
        const reconciledTimer: ActiveTimerState = {
          ...timer,
          pauseIntervals: nextPauses,
          lastHeartbeatAt: now,
          updatedAt: now,
        };
        setActiveTimer(reconciledTimer);
        setInterruptionPrompt(null);
        await saveLocalActiveTimer(user.uid, reconciledTimer);
        saveRemoteActiveTimer(user.uid, reconciledTimer);
        pushToast({
          title: 'Session reconciled',
          description: `Added ${Math.round(verifiedGapMs / 60_000)}m verified time; excluded unverified gap.`,
          tone: 'success',
        });
      }
    },
    [user, interruptionPrompt, finishSession, pushToast]
  );

  // Domain CRUD actions
  const updateSettings = useCallback(
    async (nextPatch: Partial<GeneralSettings>) => {
      if (!user) return;
      const merged: GeneralSettings = { ...settings, ...nextPatch, updatedAt: Date.now() };
      setSettings(merged);
      const ok = await saveGeneralSettings(user.uid, merged);
      setSyncState(ok ? 'synced' : navigator.onLine ? 'error' : 'offline');
      pushToast({ title: 'Settings saved', tone: 'success' });
    },
    [user, settings, pushToast]
  );

  const updateProfile = useCallback(
    async (patch: Partial<UserProfile>) => {
      if (!user) return;
      await saveUserProfile(user.uid, patch);
      pushToast({ title: 'Profile updated', tone: 'success' });
    },
    [user, pushToast]
  );

  const upsertSubject = useCallback(
    async (subject: Subject) => {
      if (!user) return;
      await saveSubject(user.uid, { ...subject, userId: user.uid, updatedAt: Date.now() });
      pushToast({ title: 'Subject saved', tone: 'success' });
    },
    [user, pushToast]
  );

  const upsertScheduleBlock = useCallback(
    async (block: ScheduleBlock) => {
      if (!user) return;
      await saveScheduleBlock(user.uid, { ...block, userId: user.uid, updatedAt: Date.now() });
      pushToast({ title: 'Schedule updated', tone: 'success' });
    },
    [user, pushToast]
  );

  const removeScheduleBlock = useCallback(
    async (id: string) => {
      if (!user) return;
      await deleteScheduleBlock(user.uid, id);
      pushToast({ title: 'Block deleted', tone: 'neutral' });
    },
    [user, pushToast]
  );

  const logDistraction = useCallback(
    async (params: { category: string; durationMinutes: number; note: string; occurredAt?: number }) => {
      if (!user) return;
      const now = params.occurredAt ?? Date.now();
      const dateKey = getDateKey(now, timezone);
      const record: DistractionRecord = {
        id: `dist_${now}_${Math.random().toString(36).slice(2, 7)}`,
        userId: user.uid,
        category: params.category,
        dateKey,
        occurredAt: now,
        durationMinutes: Math.max(0, Math.round(params.durationMinutes)),
        note: params.note.trim(),
        createdAt: now,
      };
      await saveDistraction(user.uid, record);
      pushToast({
        title: 'Distraction logged',
        description: `${params.category} recorded honestly.`,
        tone: 'warning',
      });
    },
    [user, timezone, pushToast]
  );

  const removeDistraction = useCallback(
    async (id: string) => {
      if (!user) return;
      await deleteDistraction(user.uid, id);
    },
    [user]
  );

  const submitDailyReview = useCallback(
    async (params: {
      dateKey: string;
      accomplished: string;
      timeWasted: string;
      improveTomorrow: string;
    }) => {
      if (!user) return;
      const st = dailyStatsMap[params.dateKey] ?? todayStats;
      const now = Date.now();
      const existing = reviews.find((r) => r.dateKey === params.dateKey);
      const review: DailyReview = {
        id: params.dateKey,
        userId: user.uid,
        dateKey: params.dateKey,
        accomplished: params.accomplished.trim(),
        timeWasted: params.timeWasted.trim(),
        improveTomorrow: params.improveTomorrow.trim(),
        verifiedFocusedSeconds: st.focusedSeconds,
        targetMinutes: st.targetMinutes,
        targetStatus: st.status,
        distractionCount: st.distractionCount,
        sessionCount: st.sessionCount,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      await saveDailyReview(user.uid, review);
      pushToast({ title: 'Daily review saved', tone: 'success' });
    },
    [user, dailyStatsMap, todayStats, reviews, pushToast]
  );

  const correctSessionRecord = useCallback(
    async (params: {
      sessionId: string;
      newFocusedSeconds: number;
      newSubjectId: string;
      newTopic: string;
      newNotes: string;
      reason: string;
    }) => {
      if (!user) return;
      const existing = sessions.find((s) => s.id === params.sessionId);
      if (!existing) return;
      const safeSecs = Math.max(0, Math.min(86400, Math.round(params.newFocusedSeconds)));
      const now = Date.now();
      const entry: AuditEntry = {
        id: `audit_${now}`,
        timestamp: now,
        reason: params.reason.trim() || 'Manual recording correction',
        previousFocusedSeconds: existing.focusedSeconds,
        newFocusedSeconds: safeSecs,
        previousSubjectId: existing.subjectId,
        newSubjectId: params.newSubjectId,
      };

      // Proportionally redistribute across original dateSegments (preserves midnight splits)
      const oldTotal = Object.values(existing.dateSegments).reduce((a, b) => a + b, 0) || existing.focusedSeconds || 1;
      const dateSegments: Record<string, number> = {};
      const keys = Object.keys(existing.dateSegments);
      if (keys.length <= 1) {
        dateSegments[keys[0] ?? getDateKey(existing.startTime, timezone)] = safeSecs;
      } else {
        let assigned = 0;
        keys.forEach((k, idx) => {
          if (idx === keys.length - 1) {
            dateSegments[k] = Math.max(0, safeSecs - assigned);
          } else {
            const share = Math.round(((existing.dateSegments[k] ?? 0) / oldTotal) * safeSecs);
            dateSegments[k] = share;
            assigned += share;
          }
        });
      }

      const updated: StudySession = {
        ...existing,
        focusedSeconds: safeSecs,
        subjectId: params.newSubjectId,
        topic: params.newTopic.trim(),
        notes: params.newNotes.trim(),
        dateSegments,
        dateKeys: Object.keys(dateSegments),
        auditTrail: [...(existing.auditTrail ?? []), entry],
        updatedAt: now,
      };

      await saveSession(user.uid, updated);

      const nextSessions = sessions.map((s) => (s.id === updated.id ? updated : s));
      const nextAgg = buildDailyAggregates(nextSessions, distractions);
      const nextMap: Record<string, DailyStats> = { ...dailyStatsMap };
      for (const dk of updated.dateKeys) {
        const statDoc = buildDailyStatsRecord(
          user.uid,
          dk,
          nextAgg,
          dailyStatsMap[dk]?.targetMinutes ?? settings.dailyTargetMinutes
        );
        nextMap[dk] = statDoc;
        await saveDailyStatsDoc(user.uid, statDoc);
      }
      await runRewardCheck(nextSessions, nextMap, false);

      pushToast({
        title: 'Session corrected',
        description: 'Audit trail entry permanently recorded.',
        tone: 'success',
      });
    },
    [user, sessions, distractions, dailyStatsMap, timezone, settings.dailyTargetMinutes, runRewardCheck, pushToast]
  );

  const upsertPersonalReward = useCallback(
    async (reward: PersonalReward, silent = false) => {
      if (!user) return;
      await savePersonalReward(user.uid, reward);
      if (!silent) {
        pushToast({ title: 'Reward saved', tone: 'success' });
      }
    },
    [user, pushToast]
  );

  const removePersonalReward = useCallback(
    async (id: string) => {
      if (!user) return;
      await deletePersonalReward(user.uid, id);
      pushToast({ title: 'Reward removed', tone: 'neutral' });
    },
    [user, pushToast]
  );

  const redeemReward = useCallback(
    async (reward: PersonalReward) => {
      if (!user) return;
      await redeemPersonalRewardAtomic(user.uid, reward, todayKey);
      pushToast({
        title: `Redeemed: ${reward.title}`,
        description: `-${reward.cost} XP recorded in ledger.`,
        tone: 'gold',
      });
    },
    [user, todayKey, pushToast]
  );

  const markChestClaimed = useCallback(
    async (dateKey: string) => {
      if (!user) return;
      if (rewardSettings.claimedChestDates.includes(dateKey)) return;
      const next: RewardSettings = {
        ...rewardSettings,
        claimedChestDates: [...rewardSettings.claimedChestDates, dateKey],
        updatedAt: Date.now(),
      };
      setRewardSettings(next);
      await saveRewardSettings(user.uid, next);
    },
    [user, rewardSettings]
  );

  const upsertExam = useCallback(
    async (exam: ExamDate) => {
      if (!user) return;
      await saveExamDate(user.uid, { ...exam, userId: user.uid, updatedAt: Date.now() });
      pushToast({ title: 'Exam date saved', description: `${exam.name} added to your calendar.`, tone: 'success' });
    },
    [user, pushToast]
  );

  const removeExam = useCallback(
    async (id: string) => {
      if (!user) return;
      await deleteExamDate(user.uid, id);
      pushToast({ title: 'Exam date removed', tone: 'neutral' });
    },
    [user, pushToast]
  );

  // Sync weekly challenges quietly when user is online and values change
  useEffect(() => {
    if (!user || !dataReady || !navigator.onLine || weeklyChallenges.length === 0) return;
    const changed = weeklyChallenges.some((ch) => {
      const prev = storedChallenges.find((s) => s.id === ch.id);
      return !prev || prev.currentValue !== ch.currentValue || prev.status !== ch.status;
    });
    if (changed) {
      saveWeeklyChallengesBatch(user.uid, weeklyChallenges).catch(() => {});
    }
  }, [user, dataReady, weeklyChallenges, storedChallenges]);

  const buildBackupSnapshot = useCallback((): StudyForgeBackup => {
    return {
      schemaVersion: BACKUP_SCHEMA_VERSION,
      exportedAt: Date.now(),
      app: 'STUDYFORGE',
      timezone,
      settings,
      rewardSettings: {
        ...rewardSettings,
        ...xpBalances,
      },
      subjects,
      sessions,
      dailyStats: Object.values(dailyStatsMap),
      schedules,
      distractions,
      reviews,
      achievements,
      weeklyChallenges,
      rewardTransactions: transactions,
      rewards,
      rewardRedemptions: redemptions,
      exams,
    };
  }, [
    timezone,
    settings,
    rewardSettings,
    xpBalances,
    subjects,
    sessions,
    dailyStatsMap,
    schedules,
    distractions,
    reviews,
    achievements,
    weeklyChallenges,
    transactions,
    rewards,
    redemptions,
    exams,
  ]);

  const restoreBackup = useCallback(
    async (backup: StudyForgeBackup): Promise<number> => {
      if (!user) throw new Error('Must be signed in to restore backup.');
      const count = await restoreBackupToFirestore(user.uid, backup);
      pushToast({
        title: 'Backup restored',
        description: `Imported ${count} records safely.`,
        tone: 'success',
      });
      return count;
    },
    [user, pushToast]
  );

  const openMissionCelebration = useCallback((dateKey: string) => {
    setCelebration({ dateKey, newlyUnlockedAchievements: [] });
  }, []);

  const dismissCelebration = useCallback(() => setCelebration(null), []);

  // Re-evaluate live active timer tick helper export not needed here; pages use Date.now() interval
  void getActiveTimerFocusedSeconds;

  const value: AppContextValue = {
    dataReady,
    todayKey,
    profile,
    settings,
    rewardSettings,
    subjects,
    activeSubjects,
    sessions,
    dailyStatsMap,
    todayStats,
    schedules,
    distractions,
    reviews,
    achievements,
    weeklyChallenges,
    transactions,
    rewards,
    redemptions,
    exams,
    streaks,
    levelProgress,
    xpBalances,
    syncState,
    pendingSyncCount,
    isOnline,
    activeTimer,
    interruptionPrompt,
    startSession,
    pauseSession,
    resumeSession,
    togglePomodoroPhase,
    updateActiveTimerNotes,
    finishSession,
    resolveInterruption,
    updateSettings,
    updateProfile,
    upsertSubject,
    upsertScheduleBlock,
    removeScheduleBlock,
    logDistraction,
    removeDistraction,
    submitDailyReview,
    correctSessionRecord,
    upsertPersonalReward,
    removePersonalReward,
    redeemReward,
    markChestClaimed,
    upsertExam,
    removeExam,
    retrySync,
    buildBackupSnapshot,
    restoreBackup,
    toasts,
    pushToast,
    dismissToast,
    celebration,
    dismissCelebration,
    openMissionCelebration,
    distractionModalOpen,
    setDistractionModalOpen,
    reviewModalOpen,
    setReviewModalOpen,
    canInstallPwa: Boolean(installPromptEvent),
    promptInstallPwa,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
