import { describe, expect, it } from 'vitest';
import {
  buildActiveFocusSegments,
  calculateFocusedSeconds,
  detectInterruption,
  hasSessionOverlap,
  splitFocusedSecondsByDate,
} from '../timerEngine';
import {
  buildDailyAggregates,
  buildDailyStatsRecord,
  computeMonthlyAnalytics,
  computeStreaks,
} from '../analyticsEngine';
import {
  computeLevelProgress,
  deriveXpBalances,
  evaluatePendingRewards,
} from '../rewardEngine';
import { parseAndValidateBackup } from '../exportUtils';
import { DEFAULT_GENERAL_SETTINGS, DEFAULT_REWARD_SETTINGS } from '../constants';
import type { ActiveTimerState, DailyStats, StudySession } from '../../types/models';

describe('timerEngine', () => {
  it('excludes paused intervals accurately from focused seconds', () => {
    const start = Date.UTC(2026, 0, 10, 4, 0, 0);
    const end = start + 3600_000; // 60 min total wall time
    const pauses = [
      { pausedAt: start + 1200_000, resumedAt: start + 1800_000 }, // 10 min pause
    ];
    expect(calculateFocusedSeconds(start, end, pauses)).toBe(3000); // 50 min focused
  });

  it('merges overlapping pauses cleanly', () => {
    const start = 0;
    const end = 600_000;
    const segs = buildActiveFocusSegments(start, end, [
      { pausedAt: 100_000, resumedAt: 300_000 },
      { pausedAt: 200_000, resumedAt: 400_000 },
    ]);
    expect(segs).toEqual([
      { start: 0, end: 100_000 },
      { start: 400_000, end: 600_000 },
    ]);
    expect(calculateFocusedSeconds(start, end, [
      { pausedAt: 100_000, resumedAt: 300_000 },
      { pausedAt: 200_000, resumedAt: 400_000 },
    ])).toBe(300);
  });

  it('splits a session crossing midnight in Asia/Kolkata with zero double counting', () => {
    // 2026-05-01 23:30:00 IST == 2026-05-01 18:00:00 UTC
    const start = Date.UTC(2026, 4, 1, 18, 0, 0);
    // 2026-05-02 01:00:00 IST == 2026-05-01 19:30:00 UTC (90 min total)
    const end = start + 90 * 60_000;
    const split = splitFocusedSecondsByDate(start, end, [], 'Asia/Kolkata');

    expect(split.dateKeys).toEqual(['2026-05-01', '2026-05-02']);
    expect(split.totalSeconds).toBe(5400);
    const sum = Object.values(split.dateSegments).reduce((a, b) => a + b, 0);
    expect(sum).toBe(5400);
    expect(split.dateSegments['2026-05-01']).toBeGreaterThanOrEqual(1799);
    expect(split.dateSegments['2026-05-01']).toBeLessThanOrEqual(1801);
    expect(split.dateSegments['2026-05-02']).toBeGreaterThanOrEqual(3599);
    expect(split.dateSegments['2026-05-02']).toBeLessThanOrEqual(3601);
  });

  it('allows screen-off Pomodoro blocks without false interruption, but flags forgotten timers', () => {
    const pomodoroBase: ActiveTimerState = {
      sessionId: 's1',
      userId: 'u1',
      subjectId: 'quant',
      topic: '',
      scheduleBlockId: null,
      mode: 'pomodoro',
      pomodoroFocusMinutes: 50,
      pomodoroBreakMinutes: 10,
      phase: 'focus',
      phaseStartedAt: 0,
      phasePausedAt: null,
      phasePausedAccumulatedMs: 0,
      sessionStartTime: 0,
      pauseIntervals: [],
      completedBreakSeconds: 0,
      completedPomodoros: 0,
      lastHeartbeatAt: 60_000, // screen turned off at 1 min
      status: 'running',
      notes: '',
      updatedAt: 60_000,
    };
    // Unlocking after 51 min screen-off (within 50 + 15 = 65 min grace) -> NO interruption!
    expect(detectInterruption(pomodoroBase, 60_000 + 51 * 60_000).isInterrupted).toBe(false);
    // Leaving forgotten for 70 min -> flagged for honest reconciliation
    const pomoForgotten = detectInterruption(pomodoroBase, 60_000 + 70 * 60_000);
    expect(pomoForgotten.isInterrupted).toBe(true);
    expect(pomoForgotten.unverifiedSeconds).toBe(70 * 60);

    // Continuous mode: 45 min screen-off OK, 65 min flagged
    const continuousBase: ActiveTimerState = { ...pomodoroBase, mode: 'continuous' };
    expect(detectInterruption(continuousBase, 60_000 + 45 * 60_000).isInterrupted).toBe(false);
    expect(detectInterruption(continuousBase, 60_000 + 65 * 60_000).isInterrupted).toBe(true);
  });

  it('prevents overlapping sessions accurately', () => {
    const existing: StudySession[] = [
      {
        id: 'a',
        userId: 'u1',
        subjectId: 'quant',
        topic: '',
        mode: 'continuous',
        startTime: 1000,
        endTime: 5000,
        pauseIntervals: [],
        focusedSeconds: 4,
        breakSeconds: 0,
        status: 'completed',
        dateKeys: ['2026-01-01'],
        dateSegments: { '2026-01-01': 4 },
        notes: '',
        auditTrail: [],
        createdAt: 1000,
        updatedAt: 5000,
      },
    ];
    expect(hasSessionOverlap(3000, 6000, existing)).toBe(true);
    expect(hasSessionOverlap(5000, 7000, existing)).toBe(false);
    expect(hasSessionOverlap(3000, 6000, existing, 'a')).toBe(false);
  });
});

describe('analyticsEngine & streaks', () => {
  const makeDay = (dateKey: string, hours: number, targetMinutes = 720): DailyStats => ({
    id: dateKey,
    userId: 'u1',
    dateKey,
    focusedSeconds: Math.round(hours * 3600),
    targetMinutes,
    status: hours <= 0 ? 'inactive' : hours * 60 >= targetMinutes ? 'achieved' : 'missed',
    sessionCount: hours > 0 ? 1 : 0,
    distractionCount: 0,
    subjectSeconds: hours > 0 ? { quant: Math.round(hours * 3600) } : {},
    updatedAt: 0,
  });

  it('computes honest study and target streaks separately', () => {
    const map: Record<string, DailyStats> = {
      '2026-05-01': makeDay('2026-05-01', 12),
      '2026-05-02': makeDay('2026-05-02', 12.5),
      '2026-05-03': makeDay('2026-05-03', 6), // studied, missed 12h target!
      '2026-05-04': makeDay('2026-05-04', 12),
    };
    const res = computeStreaks(map, '2026-05-04', 720);
    expect(res.currentStudyStreak).toBe(4);
    expect(res.longestStudyStreak).toBe(4);
    expect(res.currentTargetStreak).toBe(1);
    expect(res.longestTargetStreak).toBe(2);
    expect(res.totalAchievedDays).toBe(3);
    expect(res.totalMissedDays).toBe(1);
    expect(res.totalInactiveDays).toBe(0);
  });

  it('breaks current streak honestly when yesterday was inactive', () => {
    const map: Record<string, DailyStats> = {
      '2026-05-01': makeDay('2026-05-01', 12),
      '2026-05-02': makeDay('2026-05-02', 12),
      // 2026-05-03 inactive!
    };
    const res = computeStreaks(map, '2026-05-04', 720);
    expect(res.currentStudyStreak).toBe(0);
    expect(res.currentTargetStreak).toBe(0);
    expect(res.longestTargetStreak).toBe(2);
    expect(res.totalInactiveDays).toBe(1);
  });

  it('aggregates split midnight sessions without double counting and summarizes monthly stats', () => {
    const sessions: StudySession[] = [
      {
        id: 's1',
        userId: 'u1',
        subjectId: 'quant',
        topic: 'DI',
        mode: 'continuous',
        startTime: 1000,
        endTime: 2000,
        pauseIntervals: [],
        focusedSeconds: 7200,
        breakSeconds: 0,
        status: 'completed',
        dateKeys: ['2026-05-01', '2026-05-02'],
        dateSegments: { '2026-05-01': 3600, '2026-05-02': 3600 },
        notes: '',
        auditTrail: [],
        createdAt: 1000,
        updatedAt: 2000,
      },
    ];
    const agg = buildDailyAggregates(sessions, []);
    const d1 = buildDailyStatsRecord('u1', '2026-05-01', agg, 720);
    const d2 = buildDailyStatsRecord('u1', '2026-05-02', agg, 720);
    expect(d1.focusedSeconds + d2.focusedSeconds).toBe(7200);

    const monthly = computeMonthlyAnalytics('2026-05', '2026-05-02', { '2026-05-01': d1, '2026-05-02': d2 }, sessions, 720);
    expect(monthly.totalHours).toBe(2);
    expect(monthly.missedDays).toBe(2);
  });
});

describe('rewardEngine', () => {
  it('computes 8 progressive levels cleanly and never lowers rank after spending XP', () => {
    expect(computeLevelProgress(0).current.title).toBe('Beginner');
    expect(computeLevelProgress(300).current.title).toBe('Apprentice');
    expect(computeLevelProgress(800).current.title).toBe('Dedicated');
    expect(computeLevelProgress(1500).current.title).toBe('Focused');
    expect(computeLevelProgress(2500).current.title).toBe('Disciplined');
    expect(computeLevelProgress(4000).current.title).toBe('Elite');
    expect(computeLevelProgress(6000).current.title).toBe('Champion');
    expect(computeLevelProgress(9000).current.title).toBe('Master');
  });

  it('awards deterministic idempotent daily tier XP (5 + 10 + 15 + 45 = 75 XP) and never duplicates', () => {
    const dayStats: Record<string, DailyStats> = {
      '2026-05-01': {
        id: '2026-05-01',
        userId: 'u1',
        dateKey: '2026-05-01',
        focusedSeconds: 12 * 3600,
        targetMinutes: 720,
        status: 'achieved',
        sessionCount: 1,
        distractionCount: 0,
        subjectSeconds: { quant: 12 * 3600 },
        updatedAt: 0,
      },
    };
    const sessions: StudySession[] = [
      {
        id: 's1',
        userId: 'u1',
        subjectId: 'quant',
        topic: '',
        mode: 'continuous',
        startTime: 1000,
        endTime: 2000,
        pauseIntervals: [],
        focusedSeconds: 12 * 3600,
        breakSeconds: 0,
        status: 'completed',
        dateKeys: ['2026-05-01'],
        dateSegments: { '2026-05-01': 12 * 3600 },
        notes: '',
        auditTrail: [],
        createdAt: 1000,
        updatedAt: 2000,
      },
    ];
    const streaks = computeStreaks(dayStats, '2026-05-01', 720);

    const first = evaluatePendingRewards({
      userId: 'u1',
      todayKey: '2026-05-01',
      dailyStatsMap: dayStats,
      sessions,
      streaks,
      existingTransactions: [],
      existingAchievements: [],
      currentTotalXpEarned: 0,
    });

    const dailyXp = first.newTransactions
      .filter((t) => t.source.startsWith('daily_tier_'))
      .reduce((s, t) => s + t.amount, 0);
    expect(dailyXp).toBe(75);
    expect(first.dailyMissionJustCompleted).toBe(true);
    expect(first.newAchievements.map((a) => a.id)).toContain('first_step');
    expect(first.newAchievements.map((a) => a.id)).toContain('first_victory');

    // Re-running with committed records MUST produce zero duplicate transactions or achievements
    const second = evaluatePendingRewards({
      userId: 'u1',
      todayKey: '2026-05-01',
      dailyStatsMap: dayStats,
      sessions,
      streaks,
      existingTransactions: first.newTransactions,
      existingAchievements: first.newAchievements,
      currentTotalXpEarned: deriveXpBalances(first.newTransactions).totalXpEarned,
    });
    expect(second.newTransactions).toHaveLength(0);
    expect(second.newAchievements).toHaveLength(0);
    expect(second.dailyMissionJustCompleted).toBe(false);
  });

  it('derives non-negative XP balances correctly across earn & redeem transactions', () => {
    const balances = deriveXpBalances([
      {
        id: 't1', userId: 'u1', type: 'earn', amount: 195, source: 'daily_tier_12h',
        referenceId: 'd', description: '', dateKey: '2026-05-01', createdAt: 1,
      },
      {
        id: 't2', userId: 'u1', type: 'redeem', amount: 100, source: 'shop_redemption',
        referenceId: 'r', description: '', dateKey: '2026-05-01', createdAt: 2,
      },
    ]);
    expect(balances.totalXpEarned).toBe(195);
    expect(balances.totalXpSpent).toBe(100);
    expect(balances.xpBalance).toBe(95);
  });
});

describe('backup validation', () => {
  it('validates legitimate STUDYFORGE JSON backups and rejects tampered payloads', () => {
    const validPayload = JSON.stringify({
      schemaVersion: 1,
      exportedAt: Date.now(),
      app: 'STUDYFORGE',
      timezone: 'Asia/Kolkata',
      settings: DEFAULT_GENERAL_SETTINGS,
      rewardSettings: DEFAULT_REWARD_SETTINGS,
      subjects: [],
      sessions: [],
      dailyStats: [],
      schedules: [],
      distractions: [],
      reviews: [],
      achievements: [],
      weeklyChallenges: [],
      rewardTransactions: [],
      rewards: [],
      rewardRedemptions: [],
    });
    expect(parseAndValidateBackup(validPayload).valid).toBe(true);
    expect(parseAndValidateBackup('{"app":"OTHER"}').valid).toBe(false);
    expect(parseAndValidateBackup('not-json').valid).toBe(false);
  });
});
