import type { GeneralSettings, RewardSettings, Subject, PersonalReward } from '../types/models';

export const APP_NAME = 'STUDYFORGE';
export const APP_TAGLINE = 'Discipline Before Motivation.';
export const DEFAULT_TIMEZONE = 'Asia/Kolkata';
export const BACKUP_SCHEMA_VERSION = 1;

export const BANKING_EXAMS = [
  'IBPS PO',
  'IBPS Clerk',
  'SBI PO',
  'SBI Clerk',
  'RRB PO',
  'RRB Clerk',
  'RBI / Other Banking Exams',
] as const;

export const DEFAULT_GENERAL_SETTINGS: GeneralSettings = {
  dailyTargetMinutes: 720, // 12 hours
  focusMinutes: 50,
  breakMinutes: 10,
  defaultMode: 'pomodoro',
  timezone: DEFAULT_TIMEZONE,
  theme: 'warm-dark',
  strictMode: true,
  updatedAt: 0,
};

export const DEFAULT_REWARD_SETTINGS: RewardSettings = {
  xpBalance: 0,
  totalXpEarned: 0,
  totalXpSpent: 0,
  claimedChestDates: [],
  updatedAt: 0,
};

export const SUBJECT_COLORS = [
  '#D9A65B', // warm gold
  '#6B8EA8', // muted slate blue
  '#5F9A76', // muted sage green
  '#C27D5E', // muted terracotta
  '#9A86B5', // muted plum
  '#769B97', // muted teal
  '#B85C5C', // muted crimson
  '#A7A9AF', // cool stone
];

export function buildDefaultSubjects(userId: string, now = Date.now()): Subject[] {
  const rows: Array<{ id: string; name: string; shortName: string; dailyTargetMinutes: number; color: string; order: number }> = [
    { id: 'quant', name: 'Quantitative Aptitude', shortName: 'Quant', dailyTargetMinutes: 180, color: '#D9A65B', order: 1 },
    { id: 'reasoning', name: 'Reasoning Ability', shortName: 'Reasoning', dailyTargetMinutes: 180, color: '#6B8EA8', order: 2 },
    { id: 'english', name: 'English Language', shortName: 'English', dailyTargetMinutes: 120, color: '#5F9A76', order: 3 },
    { id: 'ga', name: 'General Awareness', shortName: 'GA', dailyTargetMinutes: 120, color: '#C27D5E', order: 4 },
    { id: 'banking', name: 'Banking Awareness', shortName: 'Banking', dailyTargetMinutes: 60, color: '#9A86B5', order: 5 },
    { id: 'computer', name: 'Computer Knowledge', shortName: 'Computer', dailyTargetMinutes: 0, color: '#769B97', order: 6 },
    { id: 'mock_tests', name: 'Mock Tests', shortName: 'Mocks', dailyTargetMinutes: 30, color: '#B85C5C', order: 7 },
    { id: 'mock_analysis', name: 'Mock Test Analysis', shortName: 'Analysis', dailyTargetMinutes: 30, color: '#A7A9AF', order: 8 },
  ];
  // Total = 180+180+120+120+60+0+30+30 = 720 min (12 hours)
  return rows.map((r) => ({
    ...r,
    userId,
    archived: false,
    createdAt: now,
    updatedAt: now,
  }));
}

export function buildDefaultPersonalRewards(userId: string, now = Date.now()): PersonalReward[] {
  const items: Array<{ id: string; title: string; description: string; cost: number }> = [
    // Small everyday recovery rewards (100 – 300 XP; ~1.3 – 4 full 12h days at 75 XP/day)
    {
      id: 'reward_chai_break',
      title: 'Favourite Chai / Coffee Break',
      description: 'Step away from the desk for a slow, phone-free cup of your favourite brew.',
      cost: 100,
    },
    {
      id: 'reward_music_walk',
      title: '30-Min Music & Evening Walk',
      description: 'Reset your focus outdoors with a playlist or podcast you love.',
      cost: 120,
    },
    {
      id: 'reward_power_nap',
      title: 'Guilt-Free 30-Min Power Nap',
      description: 'Earned mid-day recharge after two full disciplined days.',
      cost: 150,
    },
    {
      id: 'reward_dessert',
      title: 'Favourite Dessert or Snack',
      description: 'Treat yourself to a sweet or savoury snack without second thoughts.',
      cost: 180,
    },
    {
      id: 'reward_entertainment',
      title: '60-Min Entertainment Break',
      description: 'Guilt-free show or gaming session earned over 3 full study days.',
      cost: 225,
    },
    {
      id: 'reward_episode',
      title: 'Series Double-Episode Night',
      description: 'Watch two back-to-back episodes after 4 full disciplined days.',
      cost: 300,
    },

    // Mid-tier discipline rewards (375 – 1,050 XP; 5 – 14 full 12h days)
    {
      id: 'reward_skip_social',
      title: 'Extended Friend Catch-Up Call',
      description: 'Unrushed evening conversation or video call with close friends or family.',
      cost: 375,
    },
    {
      id: 'reward_meal',
      title: 'Favourite Meal',
      description: 'Order or cook your favourite meal as a deliberate reward.',
      cost: 450,
    },
    {
      id: 'reward_cafe_outing',
      title: 'Café Visit or Bakery Treat',
      description: 'Head out for an hour at a good café and enjoy the break from your room.',
      cost: 600,
    },
    {
      id: 'reward_movie',
      title: 'Movie Night',
      description: 'Full feature film evening earned through 10 disciplined days.',
      cost: 750,
    },
    {
      id: 'reward_book',
      title: 'Buy a Non-Exam Book',
      description: 'Pick up a novel, biography, or curiosity read you have been eyeing.',
      cost: 900,
    },
    {
      id: 'reward_sleep_in',
      title: 'Planned Rest Morning (+2h Sleep)',
      description: 'Scheduled recovery morning with two extra hours of guilt-free sleep.',
      cost: 1050,
    },

    // Major milestone rewards (1,500 – 4,500 XP; weeks to months of consistency)
    {
      id: 'reward_treat',
      title: 'Personal Treat',
      description: 'Buy a small gadget, stationery upgrade, or personal item you want.',
      cost: 1500,
    },
    {
      id: 'reward_sunday_off',
      title: 'Guilt-Free Half-Day Off',
      description: 'Take an entire afternoon and evening completely off after a strong month.',
      cost: 2250,
    },
    {
      id: 'reward_clothes_gear',
      title: 'Apparel or Desk Upgrade',
      description: 'Reward sustained consistency with new clothes, headphones, or desk gear.',
      cost: 3000,
    },
    {
      id: 'reward_weekend_trip',
      title: 'Day Trip / Mini Weekend Outing',
      description: 'Plan a full day outing or short getaway after weeks of disciplined effort.',
      cost: 4500,
    },
  ];

  return items.map((item) => ({
    ...item,
    userId,
    archived: false,
    createdAt: now,
    updatedAt: now,
  }));
}

export const DISTRACTION_CATEGORIES = [
  'Instagram / Social Media',
  'YouTube',
  'WhatsApp / Conversations',
  'Unnecessary browsing',
  'Overthinking',
  'Other',
] as const;

// Progressive 8-Level System (exact thresholds from specification)
export interface LevelDefinition {
  level: number;
  title: string;
  minXp: number;
}

export const LEVEL_DEFINITIONS: LevelDefinition[] = [
  { level: 1, title: 'Beginner', minXp: 0 },
  { level: 2, title: 'Apprentice', minXp: 300 },
  { level: 3, title: 'Dedicated', minXp: 800 },
  { level: 4, title: 'Focused', minXp: 1500 },
  { level: 5, title: 'Disciplined', minXp: 2500 },
  { level: 6, title: 'Elite', minXp: 4000 },
  { level: 7, title: 'Champion', minXp: 6000 },
  { level: 8, title: 'Master', minXp: 9000 },
];

// Daily XP Tiers (strict mode — incremental, idempotent per calendar date; 75 XP max/day)
export const DAILY_XP_TIERS = [
  { source: 'daily_tier_3h' as const, hours: 3, seconds: 3 * 3600, xp: 5, label: '3 Verified Focused Hours' },
  { source: 'daily_tier_6h' as const, hours: 6, seconds: 6 * 3600, xp: 10, label: '6 Verified Focused Hours' },
  { source: 'daily_tier_9h' as const, hours: 9, seconds: 9 * 3600, xp: 15, label: '9 Verified Focused Hours' },
  { source: 'daily_tier_12h' as const, hours: 12, seconds: 12 * 3600, xp: 45, label: '12-Hour Daily Mission Bonus' },
] as const;

// One-time Milestone XP Rewards
export const MILESTONE_XP_RULES = [
  { id: 'milestone_7_targets', source: 'milestone_7_targets' as const, type: 'targets' as const, threshold: 7, xp: 250, label: '7 Daily Target Completions' },
  { id: 'milestone_30_targets', source: 'milestone_30_targets' as const, type: 'targets' as const, threshold: 30, xp: 1000, label: '30 Daily Target Completions' },
  { id: 'milestone_100h', source: 'milestone_100h' as const, type: 'hours' as const, threshold: 100, xp: 300, label: '100 Verified Focused Hours' },
  { id: 'milestone_500h', source: 'milestone_500h' as const, type: 'hours' as const, threshold: 500, xp: 750, label: '500 Verified Focused Hours' },
  { id: 'milestone_1000h', source: 'milestone_1000h' as const, type: 'hours' as const, threshold: 1000, xp: 1500, label: '1,000 Verified Focused Hours' },
] as const;

export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  condition: string;
  xpReward: number;
  icon: 'flag' | 'flame' | 'shield' | 'trophy' | 'crown' | 'clock' | 'award' | 'star' | 'zap';
}

export const ACHIEVEMENT_DEFINITIONS: AchievementDefinition[] = [
  {
    id: 'first_step',
    title: 'First Step',
    description: 'Begin your ledger with real, verified effort.',
    condition: 'Complete your first verified study session.',
    xpReward: 25,
    icon: 'flag',
  },
  {
    id: 'consistency_3',
    title: 'Consistency',
    description: 'Discipline becomes visible after the third day.',
    condition: 'Complete 3 consecutive study days.',
    xpReward: 40,
    icon: 'flame',
  },
  {
    id: 'warrior_7',
    title: '7-Day Warrior',
    description: 'A full week of verified study without a missed day.',
    condition: 'Record study activity for 7 consecutive days.',
    xpReward: 100,
    icon: 'shield',
  },
  {
    id: 'first_victory',
    title: 'First Victory',
    description: 'Proof that a full target day is achievable.',
    condition: 'Achieve your first 12-hour daily target.',
    xpReward: 100,
    icon: 'trophy',
  },
  {
    id: 'champion_7',
    title: '7-Day Champion',
    description: 'Seven consecutive days at full target.',
    condition: 'Achieve 7 consecutive target-achieved days.',
    xpReward: 250,
    icon: 'crown',
  },
  {
    id: 'perfect_week',
    title: 'Perfect Week',
    description: 'Monday through Sunday, every single target met.',
    condition: 'Achieve all 7 daily targets in one calendar week.',
    xpReward: 200,
    icon: 'star',
  },
  {
    id: 'master_30',
    title: '30-Day Master',
    description: 'Thirty full target days etched permanently into history.',
    condition: 'Complete 30 total target-achieved days.',
    xpReward: 500,
    icon: 'award',
  },
  {
    id: 'club_50',
    title: '50-Hour Milestone',
    description: 'Fifty hours of genuine focused exam preparation.',
    condition: 'Accumulate 50 verified focused hours.',
    xpReward: 100,
    icon: 'clock',
  },
  {
    id: 'club_100',
    title: '100-Hour Club',
    description: 'One hundred focused hours without shortcuts.',
    condition: 'Accumulate 100 verified focused hours.',
    xpReward: 200,
    icon: 'clock',
  },
  {
    id: 'club_500',
    title: '500-Hour Club',
    description: 'Half a thousand hours of disciplined preparation.',
    condition: 'Accumulate 500 verified focused hours.',
    xpReward: 400,
    icon: 'clock',
  },
  {
    id: 'club_1000',
    title: '1,000-Hour Club',
    description: 'Mastery forged over a thousand verified hours.',
    condition: 'Accumulate 1,000 verified focused hours.',
    xpReward: 750,
    icon: 'crown',
  },
  {
    id: 'personal_record',
    title: 'Personal Record',
    description: 'Surpassed your previous longest single focus session.',
    condition: 'Beat your previous longest verified study session (minimum 30m).',
    xpReward: 50,
    icon: 'zap',
  },
];

export const DISCIPLINE_MESSAGES = [
  'Show up before the mood does. Begin the first block.',
  'Hours logged honestly compound faster than plans revised daily.',
  'A missed target is data, not an excuse. Study the gap and execute tomorrow.',
  'Protect the morning block. The rest of the day follows it.',
  'Quantity of genuine focus beats intensity that lasts two days.',
  'One distraction logged is one distraction stripped of power.',
  'Consistency across months beats brilliance across hours.',
];

export const MISSED_TARGET_MESSAGE =
  "You missed today's target. Identify what went wrong and restart tomorrow.";
