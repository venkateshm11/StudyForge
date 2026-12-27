import type { ActiveTimerState, PauseInterval, StudySession } from '../types/models';
import { getDateKey, getNextLocalMidnightMs } from './dateUtils';

export interface ActiveSegment {
  start: number;
  end: number;
}

/**
 * Converts a session start/end and pauseIntervals into disjoint active focus segments.
 * Paused intervals and break intervals are NEVER included.
 */
export function buildActiveFocusSegments(
  startTime: number,
  endTime: number,
  pauseIntervals: PauseInterval[]
): ActiveSegment[] {
  if (endTime <= startTime) return [];

  const normalizedPauses = pauseIntervals
    .map((p) => ({
      start: Math.max(startTime, p.pausedAt),
      end: Math.min(endTime, p.resumedAt ?? endTime),
    }))
    .filter((p) => p.end > p.start)
    .sort((a, b) => a.start - b.start);

  // Merge overlapping pauses safely
  const mergedPauses: ActiveSegment[] = [];
  for (const p of normalizedPauses) {
    const prev = mergedPauses[mergedPauses.length - 1];
    if (prev && p.start <= prev.end) {
      prev.end = Math.max(prev.end, p.end);
    } else {
      mergedPauses.push({ ...p });
    }
  }

  const active: ActiveSegment[] = [];
  let cursor = startTime;
  for (const p of mergedPauses) {
    if (p.start > cursor) {
      active.push({ start: cursor, end: p.start });
    }
    cursor = Math.max(cursor, p.end);
  }
  if (cursor < endTime) {
    active.push({ start: cursor, end: endTime });
  }
  return active;
}

/**
 * Computes exact verified focused duration in seconds from timestamps.
 */
export function calculateFocusedSeconds(
  startTime: number,
  endTime: number,
  pauseIntervals: PauseInterval[]
): number {
  const segments = buildActiveFocusSegments(startTime, endTime, pauseIntervals);
  const totalMs = segments.reduce((sum, seg) => sum + (seg.end - seg.start), 0);
  return Math.max(0, Math.floor(totalMs / 1000));
}

/**
 * Splits active focused duration across local calendar dates (handles sessions crossing midnight).
 * Ensures every second is assigned to exactly ONE calendar date — never double counted.
 */
export function splitFocusedSecondsByDate(
  startTime: number,
  endTime: number,
  pauseIntervals: PauseInterval[],
  timezone: string
): { dateKeys: string[]; dateSegments: Record<string, number>; totalSeconds: number } {
  const activeSegments = buildActiveFocusSegments(startTime, endTime, pauseIntervals);
  const msByDate: Record<string, number> = {};

  for (const seg of activeSegments) {
    let cursor = seg.start;
    while (cursor < seg.end) {
      const dateKey = getDateKey(cursor, timezone);
      const nextMidnight = getNextLocalMidnightMs(cursor, timezone);
      const chunkEnd = Math.min(seg.end, nextMidnight);
      msByDate[dateKey] = (msByDate[dateKey] ?? 0) + Math.max(0, chunkEnd - cursor);
      cursor = chunkEnd;
    }
  }

  // Convert ms to integer seconds preserving exact floor total
  const rawTotalMs = Object.values(msByDate).reduce((a, b) => a + b, 0);
  const totalSeconds = Math.floor(rawTotalMs / 1000);
  const dateKeys = Object.keys(msByDate).sort();
  const dateSegments: Record<string, number> = {};

  let assigned = 0;
  for (let i = 0; i < dateKeys.length; i++) {
    const k = dateKeys[i];
    const secs = Math.floor(msByDate[k] / 1000);
    dateSegments[k] = secs;
    assigned += secs;
  }

  // Assign any rounding remainder (< dateKeys.length seconds) to the date with the largest fractional ms
  let remainder = totalSeconds - assigned;
  if (remainder > 0 && dateKeys.length > 0) {
    const byFraction = [...dateKeys].sort(
      (a, b) => (msByDate[b] % 1000) - (msByDate[a] % 1000)
    );
    for (let i = 0; i < remainder; i++) {
      dateSegments[byFraction[i % byFraction.length]] += 1;
    }
  }

  const nonZeroKeys = dateKeys.filter((k) => dateSegments[k] > 0);
  if (nonZeroKeys.length === 0 && totalSeconds === 0) {
    const fallbackKey = getDateKey(startTime, timezone);
    return { dateKeys: [fallbackKey], dateSegments: { [fallbackKey]: 0 }, totalSeconds: 0 };
  }

  return { dateKeys: nonZeroKeys, dateSegments, totalSeconds };
}

/**
 * Current elapsed focused seconds for an active timer state (excluding paused & break intervals).
 */
export function getActiveTimerFocusedSeconds(state: ActiveTimerState, now: number = Date.now()): number {
  const effectiveEnd =
    state.phase === 'break'
      ? state.phaseStartedAt // stop counting focus the instant break started
      : state.status === 'paused' && state.phasePausedAt
        ? state.phasePausedAt
        : now;
  return calculateFocusedSeconds(state.sessionStartTime, effectiveEnd, state.pauseIntervals);
}

/**
 * Current elapsed seconds inside the active Pomodoro phase (focus or break).
 */
export function getCurrentPhaseElapsedSeconds(state: ActiveTimerState, now: number = Date.now()): number {
  const end = state.status === 'paused' && state.phasePausedAt ? state.phasePausedAt : now;
  const elapsedMs = Math.max(0, end - state.phaseStartedAt - state.phasePausedAccumulatedMs);
  return Math.floor(elapsedMs / 1000);
}

/**
 * Screen-off grace thresholds before prompting for manual reconciliation:
 * - Pomodoro focus phase: committed focus length + 15 min buffer (so locking your
 *   screen for a 50-min Pomodoro never triggers an annoying popup on unlock).
 * - Continuous focus phase: 60 min screen-off buffer; longer forgotten gaps still prompt.
 */
export const CONTINUOUS_INTERRUPTION_THRESHOLD_MS = 60 * 60_000;
export const POMODORO_GRACE_BUFFER_MS = 15 * 60_000;

export function getInterruptionThresholdMs(state: ActiveTimerState): number {
  if (state.mode === 'pomodoro') {
    return Math.max(15, state.pomodoroFocusMinutes) * 60_000 + POMODORO_GRACE_BUFFER_MS;
  }
  return CONTINUOUS_INTERRUPTION_THRESHOLD_MS;
}

/**
 * Detects if a running timer state was left unattended past its expected screen-off grace window.
 */
export function detectInterruption(
  state: ActiveTimerState | null,
  now: number = Date.now()
): { isInterrupted: boolean; unverifiedSeconds: number; lastKnownAt: number } {
  if (!state || state.status !== 'running' || state.phase !== 'focus') {
    return { isInterrupted: false, unverifiedSeconds: 0, lastKnownAt: now };
  }
  const thresholdMs = getInterruptionThresholdMs(state);
  const gapMs = now - state.lastHeartbeatAt;
  if (gapMs >= thresholdMs) {
    return {
      isInterrupted: true,
      unverifiedSeconds: Math.floor(gapMs / 1000),
      lastKnownAt: state.lastHeartbeatAt,
    };
  }
  return { isInterrupted: false, unverifiedSeconds: 0, lastKnownAt: state.lastHeartbeatAt };
}

/**
 * Checks whether a candidate session overlaps any existing completed session.
 */
export function hasSessionOverlap(
  startTime: number,
  endTime: number,
  existingSessions: StudySession[],
  excludeSessionId?: string
): boolean {
  return existingSessions.some((s) => {
    if (s.id === excludeSessionId || s.status !== 'completed' || !s.endTime) return false;
    return startTime < s.endTime && endTime > s.startTime;
  });
}
