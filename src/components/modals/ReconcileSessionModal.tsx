import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button, FieldLabel, Input } from '../ui/Primitives';
import { useApp } from '../../context/AppContext';
import { formatDurationHMS, formatTimeFromMs } from '../../lib/dateUtils';

export const ReconcileSessionModal: React.FC = () => {
  const { interruptionPrompt, resolveInterruption, subjects, settings } = useApp();
  const [customMinutes, setCustomMinutes] = useState('0');
  const [busy, setBusy] = useState(false);

  if (!interruptionPrompt) return null;

  const { timer, unverifiedSeconds, lastKnownAt } = interruptionPrompt;
  const subject = subjects.find((s) => s.id === timer.subjectId);
  const maxMinutes = Math.max(1, Math.floor(unverifiedSeconds / 60));

  const run = async (action: 'verify_all' | 'stop_at_last_known' | 'custom_minutes') => {
    setBusy(true);
    try {
      await resolveInterruption(
        action,
        action === 'custom_minutes' ? Number(customMinutes) || 0 : undefined
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={Boolean(interruptionPrompt)}
      onClose={() => {}}
      hideClose
      title="Interrupted Session Detected"
      subtitle="Verify unverified elapsed time before adding it to your daily total."
    >
      <div className="space-y-4">
        <div className="p-3.5 bg-[#362B1E] border border-[#C9914C] rounded-[6px] flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-[#DEB173] shrink-0 mt-0.5" />
          <div className="text-xs leading-relaxed text-[#F3F0E9]">
            <p className="font-semibold">Application was closed or inactive during a running session.</p>
            <p className="text-[#DEB173] mt-1">
              STUDYFORGE never assumes unverified background time is focused study. Reconcile honestly below.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="p-3 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[5px]">
            <div className="text-[10px] uppercase text-[var(--text-muted)]">Subject</div>
            <div className="font-semibold text-[var(--text-primary)] mt-0.5 truncate">
              {subject?.name ?? timer.subjectId}
            </div>
          </div>
          <div className="p-3 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[5px]">
            <div className="text-[10px] uppercase text-[var(--text-muted)]">Last Known Active</div>
            <div className="font-mono font-semibold text-[var(--text-primary)] mt-0.5">
              {formatTimeFromMs(lastKnownAt, settings.timezone)}
            </div>
          </div>
        </div>

        <div className="p-3.5 bg-[var(--bg-input)] border border-[var(--border-strong)] rounded-[6px] text-center">
          <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
            Unverified Interval
          </div>
          <div className="text-2xl font-mono font-bold tabular-nums text-[#D9A65B] mt-1">
            {formatDurationHMS(unverifiedSeconds)}
          </div>
        </div>

        <div className="space-y-2.5 pt-1">
          <div className="p-3 bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] rounded-[5px] space-y-2">
            <FieldLabel htmlFor="rec-mins">Verify exact focused minutes during the gap (0–{maxMinutes})</FieldLabel>
            <div className="flex gap-2">
              <Input
                id="rec-mins"
                type="number"
                min={0}
                max={maxMinutes}
                value={customMinutes}
                onChange={(e) => setCustomMinutes(e.target.value)}
              />
              <Button
                variant="secondary"
                loading={busy}
                onClick={() => run('custom_minutes')}
                className="shrink-0"
              >
                Apply & Resume
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <Button
              variant="danger"
              loading={busy}
              onClick={() => run('stop_at_last_known')}
            >
              <ShieldAlert className="h-4 w-4" />
              End at Last Verified Time
            </Button>
            <Button
              variant="success"
              loading={busy}
              onClick={() => run('verify_all')}
            >
              <CheckCircle2 className="h-4 w-4" />
              Confirm Full Interval & Resume
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
};
