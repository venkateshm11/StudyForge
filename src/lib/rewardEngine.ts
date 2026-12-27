import type {
  AchievementRecord,
  DailyStats,
  RewardTransaction,
  StudySession,
} from '../types/models';
import {
  ACHIEVEMENT_DEFINITIONS,
  DAILY_XP_TIERS,
  LEVEL_DEFINITIONS,
  MILESTONE_XP_RULES,
  type LevelDefinition,
} from './constants';
import type { StreakSummary } from './analyticsEngine';
import { getWeekDateKeys } from './dateUtils';

export interface LevelProgress {
  current: LevelDefinition;
  next: LevelDefinition | null;
  totalXpEarned: number;
  xpIntoLevel: number;
  xpRequiredForNext: number;
  percentToNext: number;
}

/**
 * Levels are based on lifetime totalXpEarned so spending XP in the Personal Reward Shop
 * or breaking a streak NEVER reduces level progress.
 */
export function computeLevelProgress(totalXpEarned: number): LevelProgress {
  const safeXp = Math.max(0, Math.floor(totalXpEarned));
  let currentIdx = 0;
  for (let i = 0; i < LEVEL_DEFINITIONS.length; i++) {
    if (safeXp >= LEVEL_DEFINITIONS[i].minXp) {
      currentIdx = i;
    }
  }
  const current = LEVEL_DEFINITIONS[currentIdx];
  const next = LEVEL_DEFINITIONS[currentIdx + 1] ?? null;

  if (!next) {
    return {
      current,
      next: null,
      totalXpEarned: safeXp,
      xpIntoLevel: safeXp - current.minXp,
      xpRequiredForNext: 0,
      percentToNext: 100,
    };
  }

  const span = next.minXp - current.minXp;
  const xpIntoLevel = safeXp - current.minXp;
  return {
    current,
    next,
    totalXpEarned: safeXp,
    xpIntoLevel,
    xpRequiredForNext: Math.max(0, next.minXp - safeXp),
    percentToNext: Math.min(100, Math.round((xpIntoLevel / span) * 1000) / 10),
  };
}

export interface RewardEvaluationResult {
  newTransactions: RewardTransaction[];
  newAchievements: AchievementRecord[];
  dailyMissionJustCompleted: boolean;
  previousLevel: LevelDefinition;
  newLevel: LevelDefinition;
  leveledUp: boolean;
}

/**
 * Deterministic, idempotent reward evaluator.
 * Every reward transaction and achievement has a deterministic ID so refreshes, retries,
 * or sync replays can never award duplicate XP.
 */
export function evaluatePendingRewards(params: {
  userId: string;
  todayKey: string;
  dailyStatsMap: Record<string, DailyStats>;
  sessions: StudySession[];
  streaks: StreakSummary;
  existingTransactions: RewardTransaction[];
  existingAchievements: AchievementRecord[];
  currentTotalXpEarned: number;
  now?: number;
}): RewardEvaluationResult {
  const {
    userId,
    todayKey,
    dailyStatsMap,
    sessions,
    streaks,
    existingTransactions,
    existingAchievements,
    currentTotalXpEarned,
    now = Date.now(),
  } = params;

  const existingTxIds = new Set(existingTransactions.map((t) => t.id));
  const existingAchIds = new Set(existingAchievements.map((a) => a.achievementId));

  const newTransactions: RewardTransaction[] = [];
  const newAchievements: AchievementRecord[] = [];
  let dailyMissionJustCompleted = false;

  const completedSessions = sessions.filter((s) => s.status === 'completed' && s.focusedSeconds > 0);
  const totalFocusedSeconds = completedSessions.reduce((sum, s) => sum + s.focusedSeconds, 0);
  const totalFocusedHours = totalFocusedSeconds / 3600;
  const totalAchievedDays = Object.values(dailyStatsMap).filter((d) => d.status === 'achieved').length;

  // 1. Daily XP Tiers for all dates that have recorded activity (backfills safely once per date)
  for (const [dateKey, st] of Object.entries(dailyStatsMap)) {
    for (const tier of DAILY_XP_TIERS) {
      if (st.focusedSeconds >= tier.seconds) {
        const txId = `${tier.source}_${dateKey}`;
        if (!existingTxIds.has(txId)) {
          existingTxIds.add(txId);
          newTransactions.push({
            id: txId,
            userId,
            type: 'earn',
            amount: tier.xp,
            source: tier.source,
            referenceId: dateKey,
            description: `${tier.label} on ${dateKey}`,
            dateKey,
            createdAt: now,
          });
          if (tier.source === 'daily_tier_12h' && dateKey === todayKey) {
            dailyMissionJustCompleted = true;
          }
        }
      }
    }
  }

  // 2. One-time Milestone XP rules
  for (const rule of MILESTONE_XP_RULES) {
    const met =
      rule.type === 'targets'
        ? totalAchievedDays >= rule.threshold
        : totalFocusedHours >= rule.threshold;
    if (met && !existingTxIds.has(rule.id)) {
      existingTxIds.add(rule.id);
      newTransactions.push({
        id: rule.id,
        userId,
        type: 'earn',
        amount: rule.xp,
        source: rule.source,
        referenceId: rule.id,
        description: `Milestone: ${rule.label}`,
        dateKey: todayKey,
        createdAt: now,
      });
    }
  }

  // 3. Collectible Achievements
  const unlock = (achievementId: string) => {
    if (existingAchIds.has(achievementId)) return;
    const def = ACHIEVEMENT_DEFINITIONS.find((a) => a.id === achievementId);
    if (!def) return;
    existingAchIds.add(achievementId);
    newAchievements.push({
      id: achievementId,
      userId,
      achievementId: def.id,
      title: def.title,
      description: def.description,
      xpReward: def.xpReward,
      unlockedAt: now,
    });
    const txId = `achievement_${def.id}`;
    if (!existingTxIds.has(txId) && def.xpReward > 0) {
      existingTxIds.add(txId);
      newTransactions.push({
        id: txId,
        userId,
        type: 'earn',
        amount: def.xpReward,
        source: 'achievement',
        referenceId: def.id,
        description: `Achievement Unlocked: ${def.title}`,
        dateKey: todayKey,
        createdAt: now,
      });
    }
  };

  if (completedSessions.length >= 1) unlock('first_step');
  if (streaks.longestStudyStreak >= 3) unlock('consistency_3');
  if (streaks.longestStudyStreak >= 7) unlock('warrior_7');
  if (totalAchievedDays >= 1) unlock('first_victory');
  if (streaks.longestTargetStreak >= 7) unlock('champion_7');
  if (totalAchievedDays >= 30) unlock('master_30');
  if (totalFocusedHours >= 50) unlock('club_50');
  if (totalFocusedHours >= 100) unlock('club_100');
  if (totalFocusedHours >= 500) unlock('club_500');
  if (totalFocusedHours >= 1000) unlock('club_1000');

  // Perfect Week: check all completed weeks & current week
  const checkedWeeks = new Set<string>();
  for (const dateKey of Object.keys(dailyStatsMap)) {
    const wk = getWeekDateKeys(dateKey);
    const sig = wk[0];
    if (checkedWeeks.has(sig)) continue;
    checkedWeeks.add(sig);
    if (wk.every((k) => dailyStatsMap[k]?.status === 'achieved')) {
      unlock('perfect_week');
      break;
    }
  }

  // Personal Record: at least 2 completed sessions and latest (or max) >= 30m strictly beats an earlier record
  if (completedSessions.length >= 2) {
    const chrono = [...completedSessions].sort((a, b) => a.startTime - b.startTime);
    let prevMax = chrono[0].focusedSeconds;
    for (let i = 1; i < chrono.length; i++) {
      if (chrono[i].focusedSeconds >= 1800 && chrono[i].focusedSeconds > prevMax) {
        unlock('personal_record');
        break;
      }
      prevMax = Math.max(prevMax, chrono[i].focusedSeconds);
    }
  }

  const earnedDelta = newTransactions.reduce((sum, t) => sum + t.amount, 0);
  const previousLevel = computeLevelProgress(currentTotalXpEarned).current;
  const newLevel = computeLevelProgress(currentTotalXpEarned + earnedDelta).current;

  return {
    newTransactions,
    newAchievements,
    dailyMissionJustCompleted,
    previousLevel,
    newLevel,
    leveledUp: newLevel.level > previousLevel.level,
  };
}

/**
 * Deterministic daily reward chest summary (never random/gambling).
 */
export function buildDailyRewardChestSummary(dateKey: string, transactions: RewardTransaction[]) {
  const dailyTiers = transactions.filter(
    (t) =>
      t.dateKey === dateKey &&
      (t.source === 'daily_tier_3h' ||
        t.source === 'daily_tier_6h' ||
        t.source === 'daily_tier_9h' ||
        t.source === 'daily_tier_12h')
  );
  const totalXp = dailyTiers.reduce((s, t) => s + t.amount, 0);
  return {
    dateKey,
    totalXp: totalXp > 0 ? totalXp : 75, // 5 + 10 + 15 + 45 = 75 deterministic XP
    items: DAILY_XP_TIERS.map((tier) => ({
      label: tier.label,
      xp: tier.xp,
      earned: dailyTiers.some((t) => t.source === tier.source) || totalXp === 0,
    })),
  };
}

export function deriveXpBalances(transactions: RewardTransaction[]): {
  xpBalance: number;
  totalXpEarned: number;
  totalXpSpent: number;
} {
  let earned = 0;
  let spent = 0;
  for (const t of transactions) {
    if (t.type === 'earn') earned += t.amount;
    else spent += t.amount;
  }
  return {
    xpBalance: Math.max(0, earned - spent),
    totalXpEarned: earned,
    totalXpSpent: spent,
  };
}
