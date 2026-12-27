import React, { useMemo, useState } from 'react';
import {
  Award,
  Clock,
  Crown,
  Flag,
  Flame,
  Gift,
  Lock,
  Plus,
  Shield,
  ShoppingBag,
  Star,
  Trash2,
  Trophy,
  Zap,
  CheckCircle2,
  Info,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FieldLabel,
  Input,
  PageHeader,
  ProgressBar,
  SectionTitle,
  Textarea,
} from '../components/ui/Primitives';
import { Modal } from '../components/ui/Modal';
import {
  ACHIEVEMENT_DEFINITIONS,
  DAILY_XP_TIERS,
  LEVEL_DEFINITIONS,
  MILESTONE_XP_RULES,
  buildDefaultPersonalRewards,
  type AchievementDefinition,
} from '../lib/constants';
import type { PersonalReward } from '../types/models';

const ACH_ICONS: Record<AchievementDefinition['icon'], React.ReactNode> = {
  flag: <Flag className="h-5 w-5" />,
  flame: <Flame className="h-5 w-5" />,
  shield: <Shield className="h-5 w-5" />,
  trophy: <Trophy className="h-5 w-5" />,
  crown: <Crown className="h-5 w-5" />,
  clock: <Clock className="h-5 w-5" />,
  award: <Award className="h-5 w-5" />,
  star: <Star className="h-5 w-5" />,
  zap: <Zap className="h-5 w-5" />,
};

type RewardsTab = 'overview' | 'achievements' | 'shop' | 'ledger';

export const RewardsPage: React.FC = () => {
  const {
    profile,
    todayKey,
    todayStats,
    levelProgress,
    xpBalances,
    achievements,
    transactions,
    rewards,
    redemptions,
    rewardSettings,
    upsertPersonalReward,
    removePersonalReward,
    redeemReward,
    openMissionCelebration,
    pushToast,
  } = useApp();

  const [tab, setTab] = useState<RewardsTab>('overview');
  const [rewardModalOpen, setRewardModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [cost, setCost] = useState('200');
  const [savingReward, setSavingReward] = useState(false);
  const [redeemingId, setRedeemingId] = useState<string | null>(null);
  const [loadingPresets, setLoadingPresets] = useState(false);

  const unlockedMap = useMemo(
    () => new Map(achievements.map((a) => [a.achievementId, a])),
    [achievements]
  );

  const presetsToSync = useMemo(() => {
    const existingMap = new Map(rewards.map((r) => [r.id, r]));
    return buildDefaultPersonalRewards(profile?.uid ?? '').filter((p) => {
      const existing = existingMap.get(p.id);
      return !existing || existing.cost !== p.cost;
    });
  }, [rewards, profile?.uid]);

  const handleSyncPresets = async () => {
    if (presetsToSync.length === 0) return;
    setLoadingPresets(true);
    try {
      for (const preset of presetsToSync) {
        await upsertPersonalReward(preset, true);
      }
      pushToast({
        title: `Synced ${presetsToSync.length} reward preset${presetsToSync.length === 1 ? '' : 's'}`,
        description: 'Added new items and applied updated XP prices.',
        tone: 'success',
      });
    } finally {
      setLoadingPresets(false);
    }
  };

  const handleCreateReward = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericCost = Math.max(1, Math.min(5000, Math.round(Number(cost) || 100)));
    setSavingReward(true);
    try {
      const now = Date.now();
      const item: PersonalReward = {
        id: `rew_${now}_${Math.random().toString(36).slice(2, 6)}`,
        userId: profile?.uid ?? '',
        title: title.trim(),
        description: description.trim(),
        cost: numericCost,
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      await upsertPersonalReward(item);
      setTitle('');
      setDescription('');
      setCost('200');
      setRewardModalOpen(false);
    } finally {
      setSavingReward(false);
    }
  };

  const handleRedeem = async (reward: PersonalReward) => {
    if (xpBalances.xpBalance < reward.cost) {
      pushToast({
        title: 'Insufficient XP',
        description: `Earn ${reward.cost - xpBalances.xpBalance} more XP to redeem this reward.`,
        tone: 'warning',
      });
      return;
    }
    setRedeemingId(reward.id);
    try {
      await redeemReward(reward);
    } catch (err) {
      pushToast({
        title: 'Redemption failed',
        description: err instanceof Error ? err.message : 'Unable to redeem reward.',
        tone: 'danger',
      });
    } finally {
      setRedeemingId(null);
    }
  };

  const chestReady =
    todayStats.status === 'achieved' && !rewardSettings.claimedChestDates.includes(todayKey);

  return (
    <div className="space-y-6 animate-sf-fade-in">
      <PageHeader
        title="Rewards & Study XP"
        subtitle="Effort-based, deterministic XP ledger earned strictly through verified focused hours."
        actions={
          chestReady ? (
            <Button variant="primary" onClick={() => openMissionCelebration(todayKey)}>
              <Gift className="h-4 w-4" />
              Open Today's Reward Chest
            </Button>
          ) : undefined
        }
      />

      {/* Level & Balance Hero */}
      <Card accent className="p-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-8 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="gold">Level {levelProgress.current.level}</Badge>
              <span className="text-xl font-semibold text-[var(--text-primary)]">
                {levelProgress.current.title}
              </span>
            </div>
            <ProgressBar value={levelProgress.percentToNext} height="lg" color="#D9A65B" />
            <div className="flex flex-wrap justify-between text-xs text-[var(--text-secondary)]">
              <span>
                Lifetime XP Earned: <strong className="font-mono text-[var(--text-primary)]">{xpBalances.totalXpEarned} XP</strong>
              </span>
              <span>
                {levelProgress.next
                  ? `${levelProgress.xpRequiredForNext} XP to Level ${levelProgress.next.level} (${levelProgress.next.title})`
                  : 'Maximum rank attained — Master'}
              </span>
            </div>
          </div>

          <div className="lg:col-span-4 grid grid-cols-2 gap-3">
            <div className="p-3.5 bg-[var(--bg-input)] border border-[#785C33] rounded-[6px]">
              <div className="text-[10px] uppercase tracking-wider text-[#D9A65B]">Available XP</div>
              <div className="text-2xl font-mono font-bold tabular-nums text-[#D9A65B] mt-0.5">
                {xpBalances.xpBalance}
              </div>
              <div className="text-[10px] text-[var(--text-muted)]">For Reward Shop</div>
            </div>
            <div className="p-3.5 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[6px]">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">XP Spent</div>
              <div className="text-2xl font-mono font-bold tabular-nums mt-0.5">
                {xpBalances.totalXpSpent}
              </div>
              <div className="text-[10px] text-[var(--text-muted)]">Redeemed rewards</div>
            </div>
          </div>
        </div>
      </Card>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--border-subtle)] pb-3">
        {(
          [
            { key: 'overview', label: 'Levels & XP Tiers' },
            { key: 'achievements', label: `Achievements (${achievements.length}/${ACHIEVEMENT_DEFINITIONS.length})` },
            { key: 'shop', label: `Personal Reward Shop (${rewards.filter((r) => !r.archived).length})` },
            { key: 'ledger', label: `XP Ledger (${transactions.length})` },
          ] as Array<{ key: RewardsTab; label: string }>
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`px-3 py-1.5 text-xs font-medium rounded-[4px] border cursor-pointer transition-colors ${
              tab === t.key
                ? 'bg-[#3B3124] border-[#D9A65B] text-[#D9A65B]'
                : 'bg-[var(--bg-panel)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* 8 Levels */}
          <Card className="lg:col-span-6 p-5 space-y-3">
            <SectionTitle>Eight Progressive Levels</SectionTitle>
            <div className="space-y-2">
              {LEVEL_DEFINITIONS.map((lvl) => {
                const reached = xpBalances.totalXpEarned >= lvl.minXp;
                const isCurrent = levelProgress.current.level === lvl.level;
                return (
                  <div
                    key={lvl.level}
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-[5px] border ${
                      isCurrent
                        ? 'bg-[#3B3124] border-[#D9A65B]'
                        : reached
                          ? 'bg-[var(--bg-input)] border-[#426E53]'
                          : 'bg-[var(--bg-input)] border-[var(--border-subtle)] opacity-70'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-mono font-bold text-[#D9A65B] w-9">
                        LV {lvl.level}
                      </span>
                      <span className="text-sm font-medium text-[var(--text-primary)]">
                        {lvl.title}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
                      <span className="text-[var(--text-secondary)]">{lvl.minXp.toLocaleString()} XP</span>
                      {reached && <CheckCircle2 className="h-4 w-4 text-[#5F9A76]" />}
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="text-[11px] text-[var(--text-muted)] pt-1">
              XP and rank never decrease when a streak breaks or when you redeem personal rewards.
            </p>
          </Card>

          {/* Daily XP Tiers & Milestones */}
          <div className="lg:col-span-6 space-y-5">
            <Card className="p-5 space-y-3">
              <SectionTitle>Daily Focused-Hour XP Tiers</SectionTitle>
              <div className="divide-y divide-[var(--border-subtle)]">
                {DAILY_XP_TIERS.map((tier) => {
                  const earnedToday = todayStats.focusedSeconds >= tier.seconds;
                  return (
                    <div key={tier.source} className="py-2.5 flex items-center justify-between text-xs">
                      <span className="flex items-center gap-2 text-[var(--text-primary)]">
                        {earnedToday ? (
                          <CheckCircle2 className="h-4 w-4 text-[#5F9A76]" />
                        ) : (
                          <Clock className="h-4 w-4 text-[var(--text-muted)]" />
                        )}
                        {tier.label}
                      </span>
                      <Badge tone={earnedToday ? 'success' : 'gold'}>+{tier.xp} XP</Badge>
                    </div>
                  );
                })}
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                Total available per 12h mission day: <strong>75 XP</strong>. Awarded idempotently once per calendar date.
              </p>
            </Card>

            <Card className="p-5 space-y-3">
              <SectionTitle>One-Time Milestone XP</SectionTitle>
              <div className="divide-y divide-[var(--border-subtle)]">
                {MILESTONE_XP_RULES.map((m) => {
                  const claimed = transactions.some((t) => t.id === m.id);
                  return (
                    <div key={m.id} className="py-2.5 flex items-center justify-between text-xs">
                      <span className="flex items-center gap-2 text-[var(--text-primary)]">
                        {claimed ? (
                          <CheckCircle2 className="h-4 w-4 text-[#5F9A76]" />
                        ) : (
                          <Lock className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                        )}
                        {m.label}
                      </span>
                      <Badge tone={claimed ? 'success' : 'neutral'}>
                        +{m.xp.toLocaleString()} XP
                      </Badge>
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>
        </div>
      )}

      {tab === 'achievements' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {ACHIEVEMENT_DEFINITIONS.map((def) => {
            const unlocked = unlockedMap.get(def.id);
            return (
              <Card
                key={def.id}
                accent={Boolean(unlocked)}
                className={`p-5 flex flex-col justify-between gap-3 ${!unlocked ? 'opacity-75' : ''}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div
                    className={`h-10 w-10 rounded-[6px] flex items-center justify-center border shrink-0 ${
                      unlocked
                        ? 'bg-[#3B3124] border-[#D9A65B] text-[#D9A65B]'
                        : 'bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-muted)]'
                    }`}
                  >
                    {unlocked ? ACH_ICONS[def.icon] : <Lock className="h-4 w-4" />}
                  </div>
                  <Badge tone={unlocked ? 'gold' : 'neutral'}>+{def.xpReward} XP</Badge>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">{def.title}</h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-1">{def.description}</p>
                </div>
                <div className="pt-2 border-t border-[var(--border-subtle)] text-[11px] flex items-center justify-between gap-2">
                  <span className="text-[var(--text-muted)]">{def.condition}</span>
                  {unlocked && (
                    <span className="font-mono text-[#8AC4A0] shrink-0">
                      {new Date(unlocked.unlockedAt).toLocaleDateString()}
                    </span>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {tab === 'shop' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[var(--text-secondary)]">
              Create meaningful personal treats and spend only XP earned through verified study.
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {presetsToSync.length > 0 && (
                <Button
                  variant="secondary"
                  size="sm"
                  loading={loadingPresets}
                  onClick={handleSyncPresets}
                >
                  <Gift className="h-4 w-4 text-[#D9A65B]" />
                  Update Shop Presets ({presetsToSync.length})
                </Button>
              )}
              <Button variant="primary" size="sm" onClick={() => setRewardModalOpen(true)}>
                <Plus className="h-4 w-4" />
                Add Personal Reward
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {rewards.filter((r) => !r.archived).map((reward) => {
              const affordable = xpBalances.xpBalance >= reward.cost;
              return (
                <Card key={reward.id} className="p-5 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                        {reward.title}
                      </h3>
                      <Badge tone="gold">{reward.cost} XP</Badge>
                    </div>
                    {reward.description && (
                      <p className="text-xs text-[var(--text-secondary)] mt-1.5 leading-relaxed">
                        {reward.description}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                    <Button
                      variant={affordable ? 'primary' : 'secondary'}
                      size="sm"
                      disabled={!affordable}
                      loading={redeemingId === reward.id}
                      onClick={() => handleRedeem(reward)}
                      className="flex-1"
                    >
                      <ShoppingBag className="h-3.5 w-3.5" />
                      {affordable ? 'Redeem' : `Need ${reward.cost - xpBalances.xpBalance} more XP`}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label="Delete reward"
                      onClick={() => removePersonalReward(reward.id)}
                      className="text-[#E09A9A]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>

          {/* Redemption History */}
          <Card className="p-5">
            <SectionTitle>Redemption History</SectionTitle>
            {redemptions.length === 0 ? (
              <EmptyState
                icon={<Gift className="h-6 w-6" />}
                title="No redemptions yet"
                description="When you redeem a personal reward, the immutable deduction transaction is recorded here."
              />
            ) : (
              <div className="divide-y divide-[var(--border-subtle)] text-xs">
                {redemptions.map((r) => (
                  <div key={r.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-medium text-[var(--text-primary)]">{r.rewardTitle}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {new Date(r.redeemedAt).toLocaleString()}
                      </div>
                    </div>
                    <span className="font-mono font-semibold text-[#E09A9A]">-{r.cost} XP</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'ledger' && (
        <Card className="overflow-hidden">
          {transactions.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Award className="h-7 w-7" />}
                title="XP ledger is empty"
                description="Reach 3, 6, 9, or 12 verified focused hours in a day — or unlock an achievement — to create immutable XP transactions."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[var(--bg-sidebar)] border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-3">Description</th>
                    <th className="py-3 px-3">Type</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {transactions.map((t) => (
                    <tr key={t.id} className="hover:bg-[var(--bg-elevated)]/40">
                      <td className="py-2.5 px-4 font-mono whitespace-nowrap text-[var(--text-secondary)]">
                        {t.dateKey}
                      </td>
                      <td className="py-2.5 px-3 text-[var(--text-primary)]">{t.description}</td>
                      <td className="py-2.5 px-3">
                        <Badge tone={t.type === 'earn' ? 'success' : 'danger'}>
                          {t.type === 'earn' ? 'Earned' : 'Redeemed'}
                        </Badge>
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                          t.type === 'earn' ? 'text-[#8AC4A0]' : 'text-[#E09A9A]'
                        }`}
                      >
                        {t.type === 'earn' ? '+' : '-'}
                        {t.amount} XP
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Honest Spark-Plan Trust Boundary Notice */}
      <div className="p-3.5 bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] rounded-[6px] flex items-start gap-2.5 text-[11px] text-[var(--text-muted)]">
        <Info className="h-4 w-4 shrink-0 mt-0.5 text-[var(--text-secondary)]" />
        <p className="leading-relaxed">
          <strong className="text-[var(--text-secondary)]">Architecture Note (Firebase Spark Plan):</strong>{' '}
          All XP transactions use deterministic IDs and atomic Firestore transactions to prevent duplicate rewards and negative balances. Because paid Cloud Functions are intentionally avoided, server-side re-verification of study session authenticity is not available — strict integrity relies on Firestore schema rules and honest personal tracking.
        </p>
      </div>

      {/* Add Personal Reward Modal */}
      <Modal
        open={rewardModalOpen}
        onClose={() => setRewardModalOpen(false)}
        title="Create Personal Reward"
        subtitle="Assign an honest XP cost (1–5,000 XP)."
      >
        <form onSubmit={handleCreateReward} className="space-y-4">
          <div>
            <FieldLabel htmlFor="rew-title">Reward Title</FieldLabel>
            <Input
              id="rew-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Sunday Movie Night"
              maxLength={80}
              required
            />
          </div>
          <div>
            <FieldLabel htmlFor="rew-desc">Description (Optional)</FieldLabel>
            <Textarea
              id="rew-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
            />
          </div>
          <div>
            <FieldLabel htmlFor="rew-cost">XP Cost (1–5,000)</FieldLabel>
            <Input
              id="rew-cost"
              type="number"
              min={1}
              max={5000}
              value={cost}
              onChange={(e) => setCost(e.target.value)}
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button type="button" variant="ghost" onClick={() => setRewardModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={savingReward}>
              Save Reward
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
