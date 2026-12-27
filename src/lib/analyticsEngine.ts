import type {
  DailyStats,
  DailyStatus,
  DistractionRecord,
  ScheduleBlock,
  StudySession,
  Subject,
  WeeklyChallenge,
} from '../types/models';
import {
  addDaysToDateKey,
  getDateKey,
  getMonthDateKeys,
  getWeekDateKeys,
  getWeekKey,
} from './dateUtils';

export interface StreakSummary {
  currentStudyStreak: number;
  longestStudyStreak: number;
  currentTargetStreak: number;
  longestTargetStreak: number;
  totalAchievedDays: number;
  totalMissedDays: number;
  totalInactiveDays: number;
  weeklyTargetRate: number; // 0..100
}

export interface DailyAggregateMap {
  [dateKey: string]: {
    focusedSeconds: number;
    sessionCount: number;
    subjectSeconds: Record<string, number>;
    distractionCount: number;
  };
}

/**
 * Computes pure daily aggregates from verified completed sessions & distractions.
 * Guarantees each session's dateSegments are summed accurately across midnight splits.
 */
export function buildDailyAggregates(
  sessions: StudySession[],
  distractions: DistractionRecord[]
): DailyAggregateMap {
  const map: DailyAggregateMap = {};

  const ensure = (dateKey: string) => {
    if (!map[dateKey]) {
      map[dateKey] = {
        focusedSeconds: 0,
        sessionCount: 0,
        subjectSeconds: {},
        distractionCount: 0,
      };
    }
    return map[dateKey];
  };

  for (const s of sessions) {
    if (s.status !== 'completed' || s.focusedSeconds <= 0) continue;
    const segments = s.dateSegments && Object.keys(s.dateSegments).length > 0
      ? s.dateSegments
      : { [s.dateKeys[0] ?? getDateKey(s.startTime)]: s.focusedSeconds };

    for (const [dateKey, secs] of Object.entries(segments)) {
      if (secs <= 0) continue;
      const entry = ensure(dateKey);
      entry.focusedSeconds += secs;
      entry.sessionCount += 1;
      entry.subjectSeconds[s.subjectId] = (entry.subjectSeconds[s.subjectId] ?? 0) + secs;
    }
  }

  for (const d of distractions) {
    const entry = ensure(d.dateKey);
    entry.distractionCount += 1;
  }

  return map;
}

export function getDailyStatus(focusedSeconds: number, targetMinutes: number): DailyStatus {
  if (focusedSeconds <= 0) return 'inactive';
  return focusedSeconds >= targetMinutes * 60 ? 'achieved' : 'missed';
}

export function buildDailyStatsRecord(
  userId: string,
  dateKey: string,
  aggregates: DailyAggregateMap,
  targetMinutes: number,
  now = Date.now()
): DailyStats {
  const agg = aggregates[dateKey] ?? {
    focusedSeconds: 0,
    sessionCount: 0,
    subjectSeconds: {},
    distractionCount: 0,
  };
  return {
    id: dateKey,
    userId,
    dateKey,
    focusedSeconds: agg.focusedSeconds,
    targetMinutes,
    status: getDailyStatus(agg.focusedSeconds, targetMinutes),
    sessionCount: agg.sessionCount,
    distractionCount: agg.distractionCount,
    subjectSeconds: agg.subjectSeconds,
    updatedAt: now,
  };
}

/**
 * Computes honest study and target-completion streaks.
 * - Today does NOT break an active streak if the day is still in progress;
 *   if today already has activity/target, it extends the streak immediately.
 * - If yesterday had no study/target, the current streak is 0 (never fabricated/restored).
 */
export function computeStreaks(
  dailyStatsMap: Record<string, DailyStats>,
  todayKey: string,
  defaultTargetMinutes: number
): StreakSummary {
  const allKeys = Object.keys(dailyStatsMap).sort();
  const statusOf = (key: string): DailyStatus => {
    const st = dailyStatsMap[key];
    if (!st) return 'inactive';
    return getDailyStatus(st.focusedSeconds, st.targetMinutes || defaultTargetMinutes);
  };

  // Current study streak
  let currentStudyStreak = 0;
  let cursor = statusOf(todayKey) !== 'inactive' ? todayKey : addDaysToDateKey(todayKey, -1);
  while (statusOf(cursor) !== 'inactive') {
    currentStudyStreak += 1;
    cursor = addDaysToDateKey(cursor, -1);
  }

  // Current target streak
  let currentTargetStreak = 0;
  cursor = statusOf(todayKey) === 'achieved' ? todayKey : addDaysToDateKey(todayKey, -1);
  while (statusOf(cursor) === 'achieved') {
    currentTargetStreak += 1;
    cursor = addDaysToDateKey(cursor, -1);
  }

  // Longest streaks & totals across full recorded calendar span
  let longestStudyStreak = 0;
  let longestTargetStreak = 0;
  let totalAchievedDays = 0;
  let totalMissedDays = 0;
  let totalInactiveDays = 0;

  if (allKeys.length > 0) {
    const firstKey = allKeys[0];
    const endKey = allKeys[allKeys.length - 1] > todayKey ? allKeys[allKeys.length - 1] : todayKey;
    let runStudy = 0;
    let runTarget = 0;
    let d = firstKey;
    while (d <= endKey) {
      const st = statusOf(d);
      if (st === 'achieved') {
        totalAchievedDays += 1;
        runStudy += 1;
        runTarget += 1;
      } else if (st === 'missed') {
        totalMissedDays += 1;
        runStudy += 1;
        runTarget = 0;
      } else {
        // Count past inactive days inside the user's tracking span
        if (d < todayKey) totalInactiveDays += 1;
        runStudy = 0;
        runTarget = 0;
      }
      if (runStudy > longestStudyStreak) longestStudyStreak = runStudy;
      if (runTarget > longestTargetStreak) longestTargetStreak = runTarget;
      d = addDaysToDateKey(d, 1);
    }
  }

  const weekKeys = getWeekDateKeys(todayKey);
  const weekAchieved = weekKeys.filter((k) => statusOf(k) === 'achieved').length;
  const elapsedWeekDays = Math.max(1, weekKeys.filter((k) => k <= todayKey).length);
  const weeklyTargetRate = Math.round((weekAchieved / elapsedWeekDays) * 1000) / 10;

  return {
    currentStudyStreak,
    longestStudyStreak,
    currentTargetStreak,
    longestTargetStreak,
    totalAchievedDays,
    totalMissedDays,
    totalInactiveDays,
    weeklyTargetRate,
  };
}

/**
 * Generates deterministic Weekly Personal Challenges grounded solely in genuine records.
 */
export function computeWeeklyChallenges(
  userId: string,
  todayKey: string,
  dailyStatsMap: Record<string, DailyStats>,
  subjects: Subject[],
  distractions: DistractionRecord[],
  now = Date.now()
): WeeklyChallenge[] {
  const weekKey = getWeekKey(todayKey);
  const thisWeekKeys = getWeekDateKeys(todayKey);
  const prevWeekKeys = thisWeekKeys.map((k) => addDaysToDateKey(k, -7));
  const weekEnded = thisWeekKeys[6] < todayKey;

  const sumSeconds = (keys: string[]) =>
    keys.reduce((sum, k) => sum + (dailyStatsMap[k]?.focusedSeconds ?? 0), 0);

  const thisWeekHours = Math.round((sumSeconds(thisWeekKeys) / 3600) * 10) / 10;
  const prevWeekHours = Math.round((sumSeconds(prevWeekKeys) / 3600) * 10) / 10;
  const beatHoursTarget = prevWeekHours > 0 ? Math.round((prevWeekHours + 2) * 10) / 10 : 30;

  const achievedDays = thisWeekKeys.filter((k) => dailyStatsMap[k]?.status === 'achieved').length;

  const englishSubject = subjects.find((s) => s.id === 'english' || s.name.toLowerCase().includes('english'));
  const englishDays = englishSubject
    ? thisWeekKeys.filter((k) => (dailyStatsMap[k]?.subjectSeconds?.[englishSubject.id] ?? 0) >= 1800).length
    : 0;

  const thisWeekDistractions = distractions.filter((d) => thisWeekKeys.includes(d.dateKey)).length;
  const prevWeekDistractions = distractions.filter((d) => prevWeekKeys.includes(d.dateKey)).length;
  const distractionTarget = prevWeekDistractions > 0 ? Math.max(0, prevWeekDistractions - 2) : 10;

  const makeStatus = (met: boolean): WeeklyChallenge['status'] =>
    met ? 'completed' : weekEnded ? 'missed' : 'active';

  const challenges: WeeklyChallenge[] = [
    {
      id: `${weekKey}_beat_hours`,
      userId,
      weekKey,
      challengeKey: 'beat_hours',
      title: prevWeekHours > 0 ? "Beat Last Week's Hours" : 'Weekly Foundation Target',
      description:
        prevWeekHours > 0
          ? `Exceed last week (${prevWeekHours}h) by at least 2 hours.`
          : 'Complete 30 verified focused hours this week.',
      unit: 'hours',
      targetValue: beatHoursTarget,
      currentValue: thisWeekHours,
      status: makeStatus(thisWeekHours >= beatHoursTarget),
      xpReward: 75,
      updatedAt: now,
    },
    {
      id: `${weekKey}_perfect_seven`,
      userId,
      weekKey,
      challengeKey: 'perfect_seven',
      title: 'Seven Daily Targets',
      description: 'Achieve all 7 daily targets Monday through Sunday.',
      unit: 'days',
      targetValue: 7,
      currentValue: achievedDays,
      status: makeStatus(achievedDays >= 7),
      xpReward: 150,
      updatedAt: now,
    },
    {
      id: `${weekKey}_english_consistency`,
      userId,
      weekKey,
      challengeKey: 'english_consistency',
      title: 'English Consistency',
      description: 'Log at least 30m of English on 6 different days this week.',
      unit: 'days',
      targetValue: 6,
      currentValue: englishDays,
      status: makeStatus(englishDays >= 6),
      xpReward: 60,
      updatedAt: now,
    },
    {
      id: `${weekKey}_reduce_distractions`,
      userId,
      weekKey,
      challengeKey: 'reduce_distractions',
      title: 'Distraction Discipline',
      description:
        prevWeekDistractions > 0
          ? `Keep distractions at or below ${distractionTarget} (last week: ${prevWeekDistractions}).`
          : `Log honestly and keep weekly distractions at or below ${distractionTarget}.`,
      unit: 'count',
      targetValue: distractionTarget,
      currentValue: thisWeekDistractions,
      status: weekEnded
        ? thisWeekDistractions <= distractionTarget
          ? 'completed'
          : 'missed'
        : thisWeekDistractions > distractionTarget
          ? 'missed'
          : 'active',
      xpReward: 50,
      updatedAt: now,
    },
  ];

  return challenges;
}

export interface MonthlyAnalyticsSummary {
  monthKey: string;
  totalHours: number;
  averageDailyHours: number;
  bestDayKey: string | null;
  bestDayHours: number;
  longestSessionSeconds: number;
  achievedDays: number;
  missedDays: number;
  inactiveDays: number;
  days: Array<{ dateKey: string; day: number; hours: number; targetHours: number; status: DailyStatus }>;
}

export function computeMonthlyAnalytics(
  monthKey: string,
  todayKey: string,
  dailyStatsMap: Record<string, DailyStats>,
  sessions: StudySession[],
  defaultTargetMinutes: number
): MonthlyAnalyticsSummary {
  const keys = getMonthDateKeys(monthKey);
  let totalSeconds = 0;
  let achievedDays = 0;
  let missedDays = 0;
  let inactiveDays = 0;
  let bestDayKey: string | null = null;
  let bestDaySeconds = 0;

  const days = keys.map((k) => {
    const st = dailyStatsMap[k];
    const secs = st?.focusedSeconds ?? 0;
    const tMins = st?.targetMinutes ?? defaultTargetMinutes;
    const status = getDailyStatus(secs, tMins);
    totalSeconds += secs;
    if (secs > bestDaySeconds) {
      bestDaySeconds = secs;
      bestDayKey = k;
    }
    if (k <= todayKey) {
      if (status === 'achieved') achievedDays += 1;
      else if (status === 'missed') missedDays += 1;
      else if (k < todayKey) inactiveDays += 1;
    }
    return {
      dateKey: k,
      day: Number(k.slice(8, 10)),
      hours: Math.round((secs / 3600) * 100) / 100,
      targetHours: Math.round((tMins / 60) * 10) / 10,
      status,
    };
  });

  const elapsedDays = Math.max(1, keys.filter((k) => k <= todayKey).length);
  const monthSessions = sessions.filter(
    (s) => s.status === 'completed' && s.dateKeys.some((dk) => dk.startsWith(monthKey))
  );
  const longestSessionSeconds = monthSessions.reduce(
    (max, s) => Math.max(max, s.focusedSeconds),
    0
  );

  return {
    monthKey,
    totalHours: Math.round((totalSeconds / 3600) * 10) / 10,
    averageDailyHours: Math.round((totalSeconds / 3600 / elapsedDays) * 10) / 10,
    bestDayKey,
    bestDayHours: Math.round((bestDaySeconds / 3600) * 10) / 10,
    longestSessionSeconds,
    achievedDays,
    missedDays,
    inactiveDays,
    days,
  };
}

export function getPlannedHoursForDate(blocks: ScheduleBlock[], dateKey: string): number {
  const mins = blocks
    .filter((b) => b.dateKey === dateKey && b.status !== 'rescheduled')
    .reduce((sum, b) => sum + Math.max(0, b.endMinutes - b.startMinutes), 0);
  return Math.round((mins / 60) * 10) / 10;
}

export function getTopDistractionCategory(distractions: DistractionRecord[]): {
  category: string;
  count: number;
} | null {
  if (distractions.length === 0) return null;
  const counts: Record<string, number> = {};
  for (const d of distractions) {
    counts[d.category] = (counts[d.category] ?? 0) + 1;
  }
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  return top ? { category: top[0], count: top[1] } : null;
}
