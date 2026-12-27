import React, { useEffect, useState } from 'react';
import { Modal } from '../ui/Modal';
import { Badge, Button, FieldLabel, Textarea } from '../ui/Primitives';
import { useApp } from '../../context/AppContext';
import { formatDurationHMS, formatReadableDate } from '../../lib/dateUtils';
import { getPlannedHoursForDate } from '../../lib/analyticsEngine';
import { MISSED_TARGET_MESSAGE } from '../../lib/constants';

export const DailyReviewModal: React.FC = () => {
  const {
    reviewModalOpen,
    setReviewModalOpen,
    todayKey,
    todayStats,
    subjects,
    schedules,
    reviews,
    submitDailyReview,
  } = useApp();

  const existing = reviews.find((r) => r.dateKey === todayKey);
  const [accomplished, setAccomplished] = useState('');
  const [timeWasted, setTimeWasted] = useState('');
  const [improveTomorrow, setImproveTomorrow] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (reviewModalOpen) {
      setAccomplished(existing?.accomplished ?? '');
      setTimeWasted(existing?.timeWasted ?? '');
      setImproveTomorrow(existing?.improveTomorrow ?? '');
    }
  }, [reviewModalOpen, existing]);

  const targetSecs = todayStats.targetMinutes * 60;
  const pct = Math.min(999, Math.round((todayStats.focusedSeconds / Math.max(1, targetSecs)) * 1000) / 10);
  const plannedHours = getPlannedHoursForDate(schedules, todayKey);
  const actualHours = Math.round((todayStats.focusedSeconds / 3600) * 10) / 10;

  const statusTone =
    todayStats.status === 'achieved'
      ? 'success'
      : todayStats.status === 'missed'
        ? 'danger'
        : 'neutral';

  const statusLabel =
    todayStats.status === 'achieved'
      ? 'Target Achieved'
      : todayStats.status === 'missed'
        ? 'Target Missed'
        : 'No Study Recorded';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await submitDailyReview({
        dateKey: todayKey,
        accomplished,
        timeWasted,
        improveTomorrow,
      });
      setReviewModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={reviewModalOpen}
      onClose={() => setReviewModalOpen(false)}
      title="Daily Accountability Review"
      subtitle={formatReadableDate(todayKey)}
      maxWidth="620px"
    >
      <div className="space-y-4">
        {/* Metrics Summary */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="p-2.5 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[5px]">
            <div className="text-[10px] uppercase text-[var(--text-muted)]">Verified</div>
            <div className="text-sm font-mono font-semibold tabular-nums text-[var(--text-primary)] mt-0.5">
              {formatDurationHMS(todayStats.focusedSeconds)}
            </div>
          </div>
          <div className="p-2.5 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[5px]">
            <div className="text-[10px] uppercase text-[var(--text-muted)]">Completion</div>
            <div className="text-sm font-mono font-semibold tabular-nums text-[#D9A65B] mt-0.5">
              {pct}%
            </div>
          </div>
          <div className="p-2.5 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[5px]">
            <div className="text-[10px] uppercase text-[var(--text-muted)]">Planned / Actual</div>
            <div className="text-sm font-mono font-semibold tabular-nums text-[var(--text-primary)] mt-0.5">
              {plannedHours}h / {actualHours}h
            </div>
          </div>
          <div className="p-2.5 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[5px]">
            <div className="text-[10px] uppercase text-[var(--text-muted)]">Distractions</div>
            <div className="text-sm font-mono font-semibold tabular-nums text-[var(--text-primary)] mt-0.5">
              {todayStats.distractionCount} · {todayStats.sessionCount} sess
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge tone={statusTone}>{statusLabel}</Badge>
          {todayStats.status !== 'achieved' && (
            <span className="text-xs text-[#E09A9A]">{MISSED_TARGET_MESSAGE}</span>
          )}
        </div>

        {/* Subject distribution */}
        {Object.keys(todayStats.subjectSeconds).length > 0 && (
          <div className="p-3 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[5px]">
            <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-2">
              Today's Subject Breakdown
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
              {Object.entries(todayStats.subjectSeconds).map(([sid, secs]) => {
                const sub = subjects.find((s) => s.id === sid);
                return (
                  <div key={sid} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-[var(--text-secondary)] truncate">
                      <span
                        className="h-2 w-2 rounded-[2px] shrink-0"
                        style={{ backgroundColor: sub?.color ?? '#D9A65B' }}
                      />
                      {sub?.name ?? sid}
                    </span>
                    <span className="font-mono tabular-nums text-[var(--text-primary)]">
                      {formatDurationHMS(secs)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5 pt-2 border-t border-[var(--border-subtle)]">
          <div>
            <FieldLabel htmlFor="rev-acc">1. What did I accomplish today?</FieldLabel>
            <Textarea
              id="rev-acc"
              value={accomplished}
              onChange={(e) => setAccomplished(e.target.value)}
              placeholder="List topics completed, mocks taken, accuracy achieved..."
              rows={2}
              maxLength={2000}
              required
            />
          </div>
          <div>
            <FieldLabel htmlFor="rev-waste">2. What wasted my time?</FieldLabel>
            <Textarea
              id="rev-waste"
              value={timeWasted}
              onChange={(e) => setTimeWasted(e.target.value)}
              placeholder="Identify exact triggers, lost minutes, or avoided tasks..."
              rows={2}
              maxLength={2000}
              required
            />
          </div>
          <div>
            <FieldLabel htmlFor="rev-imp">3. What should I improve tomorrow?</FieldLabel>
            <Textarea
              id="rev-imp"
              value={improveTomorrow}
              onChange={(e) => setImproveTomorrow(e.target.value)}
              placeholder="Define one concrete execution adjustment for tomorrow..."
              rows={2}
              maxLength={2000}
              required
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setReviewModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              Save Review
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  );
};
