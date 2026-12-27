import React, { useState } from 'react';
import { Award, CheckCircle2, Gift, Sparkles } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Badge, Button, ProgressBar } from '../ui/Primitives';
import { useApp } from '../../context/AppContext';
import { buildDailyRewardChestSummary } from '../../lib/rewardEngine';
import { formatReadableDate } from '../../lib/dateUtils';

export const DailyMissionCompleteModal: React.FC = () => {
  const {
    celebration,
    dismissCelebration,
    transactions,
    levelProgress,
    rewardSettings,
    markChestClaimed,
  } = useApp();
  const [opened, setOpened] = useState(false);

  if (!celebration) return null;

  const alreadyClaimed = rewardSettings.claimedChestDates.includes(celebration.dateKey);
  const chest = buildDailyRewardChestSummary(celebration.dateKey, transactions);
  const isRevealed = opened || alreadyClaimed;

  const handleOpenChest = async () => {
    setOpened(true);
    await markChestClaimed(celebration.dateKey);
  };

  return (
    <Modal
      open={Boolean(celebration)}
      onClose={dismissCelebration}
      title="Daily Mission Accomplished"
      subtitle={formatReadableDate(celebration.dateKey)}
      maxWidth="520px"
    >
      <div className="space-y-5 text-center">
        {/* Golden Mission Banner */}
        <div className="p-5 bg-[#3B3124] border border-[#D9A65B] rounded-[6px]">
          <div className="mx-auto h-12 w-12 rounded-[6px] bg-[#191B20] border border-[#D9A65B] flex items-center justify-center mb-3">
            <Award className="h-6 w-6 text-[#D9A65B]" />
          </div>
          <h3 className="text-xl font-semibold text-[#F3F0E9]">
            12-Hour Target Completed
          </h3>
          <p className="text-xs text-[#D9A65B] mt-1 font-medium tracking-wide uppercase">
            Discipline Delivered. Recorded Permanently.
          </p>
        </div>

        {/* Deterministic Golden Reward Chest */}
        <div className="p-5 bg-[var(--bg-input)] border border-[var(--border-strong)] rounded-[6px]">
          <div className="flex flex-col items-center">
            <div className="relative h-20 w-24 mb-3 flex items-end justify-center">
              {/* Lid */}
              <div
                className={`absolute top-2 w-24 h-7 rounded-t-[6px] bg-[#B5843D] border-2 border-[#D9A65B] ${
                  isRevealed ? 'animate-sf-lid-open' : ''
                }`}
              />
              {/* Base */}
              <div className="w-24 h-12 rounded-b-[5px] bg-[#292D33] border-2 border-[#D9A65B] flex items-center justify-center">
                <Gift className="h-5 w-5 text-[#D9A65B]" />
              </div>
            </div>

            {!isRevealed ? (
              <>
                <p className="text-xs text-[var(--text-secondary)] mb-3">
                  Your deterministic daily reward chest contains the XP earned from today's verified study milestones.
                </p>
                <Button variant="primary" size="lg" onClick={handleOpenChest}>
                  <Sparkles className="h-4 w-4" />
                  Open Daily Reward Chest
                </Button>
              </>
            ) : (
              <div className="w-full space-y-3 animate-sf-fade-in">
                <div className="text-2xl font-mono font-bold text-[#D9A65B] tabular-nums">
                  +{chest.totalXp} XP Earned Today
                </div>
                <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-[5px] bg-[var(--bg-panel)] text-left text-xs">
                  {chest.items.map((item) => (
                    <div key={item.label} className="flex items-center justify-between px-3 py-2">
                      <span className="flex items-center gap-2 text-[var(--text-primary)]">
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#5F9A76]" />
                        {item.label}
                      </span>
                      <span className="font-mono tabular-nums text-[#D9A65B] font-semibold">
                        +{item.xp} XP
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Level Progress */}
        <div className="text-left p-3.5 bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] rounded-[6px]">
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="font-semibold text-[var(--text-primary)]">
              Level {levelProgress.current.level}: {levelProgress.current.title}
            </span>
            <span className="font-mono tabular-nums text-[#D9A65B]">
              {levelProgress.totalXpEarned} XP
            </span>
          </div>
          <ProgressBar value={levelProgress.percentToNext} height="md" />
          {levelProgress.next && (
            <p className="text-[11px] text-[var(--text-muted)] mt-1.5">
              {levelProgress.xpRequiredForNext} XP to Level {levelProgress.next.level} ({levelProgress.next.title})
            </p>
          )}
        </div>

        {celebration.leveledUpTo && (
          <Badge tone="gold" className="mx-auto">
            Level Up → Lv {celebration.leveledUpTo.level} {celebration.leveledUpTo.title}
          </Badge>
        )}

        {celebration.newlyUnlockedAchievements.length > 0 && (
          <div className="text-left space-y-1.5">
            <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              Newly Unlocked Achievements
            </div>
            {celebration.newlyUnlockedAchievements.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between px-3 py-2 bg-[#3B3124] border border-[#785C33] rounded-[5px] text-xs"
              >
                <span className="font-semibold text-[#F3F0E9]">{a.title}</span>
                <span className="font-mono text-[#D9A65B]">+{a.xpReward} XP</span>
              </div>
            ))}
          </div>
        )}

        <Button variant="secondary" className="w-full" onClick={dismissCelebration}>
          Return to Dashboard
        </Button>
      </div>
    </Modal>
  );
};
