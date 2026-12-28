import { z } from 'zod';

export type ThemeMode = 'warm-dark' | 'warm-light';
export type FocusMode = 'pomodoro' | 'continuous';
export type SessionStatus = 'running' | 'paused' | 'completed' | 'cancelled' | 'interrupted';
export type DailyStatus = 'achieved' | 'missed' | 'inactive';
export type ScheduleStatus = 'upcoming' | 'in_progress' | 'completed' | 'missed' | 'rescheduled';
export type SyncState = 'online' | 'offline' | 'syncing' | 'synced' | 'error';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  examTargets: string[];
  timezone: string;
  createdAt: number;
  updatedAt: number;
}

export interface GeneralSettings {
  dailyTargetMinutes: number; // default 720 (12 hours)
  focusMinutes: number; // default 50
  breakMinutes: number; // default 10
  defaultMode: FocusMode;
  timezone: string; // default 'Asia/Kolkata'
  theme: ThemeMode; // default 'warm-dark'
  strictMode: boolean; // default true; never auto-reduces target
  updatedAt: number;
}

export interface RewardSettings {
  xpBalance: number;
  totalXpEarned: number;
  totalXpSpent: number;
  claimedChestDates: string[]; // YYYY-MM-DD dates whose deterministic reward chest was opened
  updatedAt: number;
}

export interface Subject {
  id: string;
  userId: string;
  name: string;
  shortName: string;
  dailyTargetMinutes: number;
  color: string;
  archived: boolean;
  order: number;
  createdAt: number;
  updatedAt: number;
}

export interface PauseInterval {
  pausedAt: number;
  resumedAt: number | null;
}

export interface AuditEntry {
  id: string;
  timestamp: number;
  reason: string;
  previousFocusedSeconds: number;
  newFocusedSeconds: number;
  previousSubjectId?: string;
  newSubjectId?: string;
}

export interface StudySession {
  id: string;
  userId: string;
  subjectId: string;
  topic: string;
  scheduleBlockId?: string | null;
  mode: FocusMode;
  startTime: number; // epoch ms
  endTime: number | null; // epoch ms
  pauseIntervals: PauseInterval[];
  focusedSeconds: number; // verified focused duration (excludes paused & break time)
  breakSeconds: number; // recorded separately, NEVER counted toward daily target
  status: SessionStatus;
  dateKeys: string[]; // local calendar dates covered (supports midnight split)
  dateSegments: Record<string, number>; // YYYY-MM-DD -> verified focused seconds on that date
  notes: string;
  reconciled?: boolean;
  auditTrail: AuditEntry[];
  createdAt: number;
  updatedAt: number;
}

export interface ActiveTimerState {
  sessionId: string;
  userId: string;
  subjectId: string;
  topic: string;
  scheduleBlockId: string | null;
  mode: FocusMode;
  pomodoroFocusMinutes: number;
  pomodoroBreakMinutes: number;
  phase: 'focus' | 'break';
  phaseStartedAt: number; // epoch ms when current focus/break phase started
  phasePausedAt: number | null;
  phasePausedAccumulatedMs: number;
  sessionStartTime: number;
  pauseIntervals: PauseInterval[];
  completedBreakSeconds: number;
  completedPomodoros: number;
  lastHeartbeatAt: number; // used to detect app-close / interruption gap
  status: 'running' | 'paused';
  notes: string;
  updatedAt: number;
}

export interface DailyStats {
  id: string; // dateKey YYYY-MM-DD
  userId: string;
  dateKey: string;
  focusedSeconds: number;
  targetMinutes: number;
  status: DailyStatus;
  sessionCount: number;
  distractionCount: number;
  subjectSeconds: Record<string, number>;
  updatedAt: number;
}

export interface ScheduleBlock {
  id: string;
  userId: string;
  subjectId: string;
  title: string;
  dateKey: string; // YYYY-MM-DD (for non-recurring or specific-day override)
  startMinutes: number; // 0..1439
  endMinutes: number; // 1..1440
  originalStartMinutes?: number;
  originalEndMinutes?: number;
  originalDateKey?: string;
  recurring: boolean;
  recurringTemplateId?: string | null;
  status: ScheduleStatus;
  completedSessionIds: string[];
  notes: string;
  createdAt: number;
  updatedAt: number;
}

export interface DistractionRecord {
  id: string;
  userId: string;
  category: string;
  dateKey: string;
  occurredAt: number;
  durationMinutes: number;
  note: string;
  createdAt: number;
}

export interface DailyReview {
  id: string; // dateKey YYYY-MM-DD
  userId: string;
  dateKey: string;
  accomplished: string;
  timeWasted: string;
  improveTomorrow: string;
  verifiedFocusedSeconds: number;
  targetMinutes: number;
  targetStatus: DailyStatus;
  distractionCount: number;
  sessionCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface AchievementRecord {
  id: string; // deterministic achievementId
  userId: string;
  achievementId: string;
  title: string;
  description: string;
  xpReward: number;
  unlockedAt: number;
}

export interface WeeklyChallenge {
  id: string; // deterministic `${weekKey}_${challengeKey}`
  userId: string;
  weekKey: string; // YYYY-Www (Monday-based local week)
  challengeKey: string;
  title: string;
  description: string;
  unit: 'hours' | 'days' | 'count';
  targetValue: number;
  currentValue: number;
  status: 'active' | 'completed' | 'missed';
  xpReward: number;
  updatedAt: number;
}

export interface RewardTransaction {
  id: string; // deterministic idempotency key
  userId: string;
  type: 'earn' | 'redeem';
  amount: number; // positive integer
  source:
    | 'daily_tier_3h'
    | 'daily_tier_6h'
    | 'daily_tier_9h'
    | 'daily_tier_12h'
    | 'milestone_7_targets'
    | 'milestone_30_targets'
    | 'milestone_100h'
    | 'milestone_500h'
    | 'milestone_1000h'
    | 'achievement'
    | 'challenge'
    | 'shop_redemption';
  referenceId: string;
  description: string;
  dateKey: string;
  createdAt: number;
}

export interface PersonalReward {
  id: string;
  userId: string;
  title: string;
  description: string;
  cost: number; // XP cost
  archived: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface RewardRedemption {
  id: string;
  userId: string;
  rewardId: string;
  rewardTitle: string;
  cost: number;
  redeemedAt: number;
}

export type ExamStage = 'prelims' | 'mains' | 'interview' | 'other';

export interface ExamDate {
  id: string;
  userId: string;
  name: string;
  stage: ExamStage;
  examDate: string; // YYYY-MM-DD
  notes: string;
  color: string;
  createdAt: number;
  updatedAt: number;
}

export interface PendingSyncItem {
  id: string;
  collection: string;
  docId: string;
  operation: 'set' | 'delete';
  payload?: Record<string, unknown>;
  createdAt: number;
  attempts: number;
  lastError?: string;
}

export interface StudyForgeBackup {
  schemaVersion: number;
  exportedAt: number;
  app: 'STUDYFORGE';
  timezone: string;
  settings: GeneralSettings;
  rewardSettings: RewardSettings;
  subjects: Subject[];
  sessions: StudySession[];
  dailyStats: DailyStats[];
  schedules: ScheduleBlock[];
  distractions: DistractionRecord[];
  reviews: DailyReview[];
  achievements: AchievementRecord[];
  weeklyChallenges: WeeklyChallenge[];
  rewardTransactions: RewardTransaction[];
  rewards: PersonalReward[];
  rewardRedemptions: RewardRedemption[];
  exams?: ExamDate[];
}

// Zod schema for validating imported JSON backups before touching Firestore
export const backupSchema = z.object({
  schemaVersion: z.number().int().min(1).max(10),
  exportedAt: z.number().positive(),
  app: z.literal('STUDYFORGE'),
  timezone: z.string().min(1),
  settings: z.object({
    dailyTargetMinutes: z.number().int().min(60).max(1080),
    focusMinutes: z.number().int().min(5).max(180),
    breakMinutes: z.number().int().min(1).max(60),
    defaultMode: z.enum(['pomodoro', 'continuous']),
    timezone: z.string().min(1),
    theme: z.enum(['warm-dark', 'warm-light']),
    strictMode: z.boolean(),
    updatedAt: z.number(),
  }),
  rewardSettings: z.object({
    xpBalance: z.number().int().min(0),
    totalXpEarned: z.number().int().min(0),
    totalXpSpent: z.number().int().min(0),
    claimedChestDates: z.array(z.string()),
    updatedAt: z.number(),
  }),
  subjects: z.array(z.record(z.unknown())),
  sessions: z.array(z.record(z.unknown())),
  dailyStats: z.array(z.record(z.unknown())),
  schedules: z.array(z.record(z.unknown())),
  distractions: z.array(z.record(z.unknown())),
  reviews: z.array(z.record(z.unknown())),
  achievements: z.array(z.record(z.unknown())),
  weeklyChallenges: z.array(z.record(z.unknown())),
  rewardTransactions: z.array(z.record(z.unknown())),
  rewards: z.array(z.record(z.unknown())),
  rewardRedemptions: z.array(z.record(z.unknown())),
  exams: z.array(z.record(z.unknown())).optional().default([]),
});
