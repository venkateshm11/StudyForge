import React, { useEffect, useMemo, useState } from 'react';
import {
  Play,
  Pause,
  Square,
  Coffee,
  Brain,
  AlertOctagon,
  Clock,
  CheckCircle2,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  Badge,
  Button,
  Card,
  FieldLabel,
  Input,
  PageHeader,
  ProgressBar,
  Select,
  Textarea,
} from '../components/ui/Primitives';
import { Modal } from '../components/ui/Modal';
import { formatDurationHMS, formatMinutesTo12h } from '../lib/dateUtils';
import {
  getActiveTimerFocusedSeconds,
  getCurrentPhaseElapsedSeconds,
} from '../lib/timerEngine';
import type { FocusMode } from '../types/models';

export const FocusTimerPage: React.FC = () => {
  const {
    activeTimer,
    activeSubjects,
    subjects,
    schedules,
    todayKey,
    todayStats,
    settings,
    startSession,
    pauseSession,
    resumeSession,
    togglePomodoroPhase,
    updateActiveTimerNotes,
    finishSession,
    setDistractionModalOpen,
  } = useApp();

  // Pre-start setup form
  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [topic, setTopic] = useState('');
  const [scheduleBlockId, setScheduleBlockId] = useState('');
  const [mode, setMode] = useState<FocusMode>(settings.defaultMode);
  const [starting, setStarting] = useState(false);

  // Confirm finish modal
  const [confirmFinishOpen, setConfirmFinishOpen] = useState(false);
  const [finishNotes, setFinishNotes] = useState('');
  const [finishing, setFinishing] = useState(false);

  // Tick every 250ms while running so display updates smoothly from true timestamps
  const [, setNowTick] = useState(0);
  useEffect(() => {
    if (!activeTimer || activeTimer.status !== 'running') return;
    const id = setInterval(() => setNowTick((t) => t + 1), 250);
    return () => clearInterval(id);
  }, [activeTimer]);

  useEffect(() => {
    if (!selectedSubjectId && activeSubjects.length > 0) {
      setSelectedSubjectId(activeSubjects[0].id);
    }
  }, [activeSubjects, selectedSubjectId]);

  useEffect(() => {
    setMode(settings.defaultMode);
  }, [settings.defaultMode]);

  const todayBlocks = useMemo(
    () =>
      schedules.filter(
        (b) => b.dateKey === todayKey && b.status !== 'completed' && b.status !== 'rescheduled'
      ),
    [schedules, todayKey]
  );

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  // Derived timestamp-based readouts
  const now = Date.now();
  const focusedSeconds = activeTimer ? getActiveTimerFocusedSeconds(activeTimer, now) : 0;
  const phaseElapsed = activeTimer ? getCurrentPhaseElapsedSeconds(activeTimer, now) : 0;
  const phaseTargetSeconds = activeTimer
    ? (activeTimer.phase === 'focus'
        ? activeTimer.pomodoroFocusMinutes
        : activeTimer.pomodoroBreakMinutes) * 60
    : 0;
  const phaseRemaining = Math.max(0, phaseTargetSeconds - phaseElapsed);
  const phaseComplete =
    activeTimer?.mode === 'pomodoro' && phaseElapsed >= phaseTargetSeconds && activeTimer.status === 'running';

  // Update browser document title when running so aspirant sees elapsed time in tab
  useEffect(() => {
    if (!activeTimer) {
      document.title = 'STUDYFORGE — Discipline Before Motivation';
      return;
    }
    const label = activeTimer.phase === 'break' ? 'BREAK' : activeTimer.status === 'paused' ? 'PAUSED' : 'FOCUS';
    const readout =
      activeTimer.mode === 'pomodoro'
        ? formatDurationHMS(phaseRemaining)
        : formatDurationHMS(focusedSeconds);
    document.title = `${readout} [${label}] — STUDYFORGE`;
    return () => {
      document.title = 'STUDYFORGE — Discipline Before Motivation';
    };
  }, [activeTimer, focusedSeconds, phaseRemaining]);

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSubjectId) return;
    setStarting(true);
    try {
      await startSession({
        subjectId: selectedSubjectId,
        topic,
        scheduleBlockId: scheduleBlockId || null,
        mode,
      });
      setTopic('');
      setScheduleBlockId('');
    } finally {
      setStarting(false);
    }
  };

  const handleOpenFinish = () => {
    setFinishNotes(activeTimer?.notes ?? '');
    setConfirmFinishOpen(true);
  };

  const handleConfirmFinish = async (discard = false) => {
    setFinishing(true);
    try {
      await finishSession({ notes: finishNotes, discard });
      setConfirmFinishOpen(false);
    } finally {
      setFinishing(false);
    }
  };

  const handleSelectScheduleBlock = (id: string) => {
    setScheduleBlockId(id);
    const blk = todayBlocks.find((b) => b.id === id);
    if (blk) {
      setSelectedSubjectId(blk.subjectId);
      if (!topic) setTopic(blk.title);
    }
  };

  const totalTodayWithLive = todayStats.focusedSeconds + focusedSeconds;
  const targetSecs = settings.dailyTargetMinutes * 60;
  const todayPct = Math.min(100, (totalTodayWithLive / Math.max(1, targetSecs)) * 100);

  const activeSubject = activeTimer ? subjectMap.get(activeTimer.subjectId) : null;

  return (
    <div className="space-y-6 animate-sf-fade-in">
      <PageHeader
        title="Focus Timer"
        subtitle="Timestamp-verified study sessions. Refresh-safe, pause-honest, break-excluded."
        actions={
          <Button variant="outline" size="sm" onClick={() => setDistractionModalOpen(true)}>
            <AlertOctagon className="h-4 w-4 text-[#DEB173]" />
            Log Distraction
          </Button>
        }
      />

      {/* Today's Running Progress Strip */}
      <Card className="p-4 flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="flex items-center justify-between sm:justify-start gap-6 shrink-0">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              Today Completed
            </div>
            <div className="text-lg font-mono font-semibold tabular-nums text-[#D9A65B]">
              {formatDurationHMS(todayStats.focusedSeconds)}
            </div>
          </div>
          {activeTimer && (
            <div>
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                With Live Session
              </div>
              <div className="text-lg font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                {formatDurationHMS(totalTodayWithLive)}
              </div>
            </div>
          )}
        </div>
        <div className="flex-1 space-y-1">
          <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
            <span>Daily Target ({settings.dailyTargetMinutes / 60}h)</span>
            <span className="font-mono tabular-nums">{todayPct.toFixed(1)}%</span>
          </div>
          <ProgressBar
            value={todayPct}
            color={todayPct >= 100 ? '#5F9A76' : '#D9A65B'}
            height="sm"
          />
        </div>
      </Card>

      {!activeTimer ? (
        /* Pre-Start Session Configuration */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-7 p-6">
            <h2 className="text-base font-semibold text-[var(--text-primary)] mb-1">
              Configure Focus Session
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mb-5">
              Select your subject and mode. Only genuine focused time counts toward your daily target.
            </p>

            <form onSubmit={handleStart} className="space-y-4">
              <div>
                <FieldLabel htmlFor="timer-subject">Subject</FieldLabel>
                <Select
                  id="timer-subject"
                  value={selectedSubjectId}
                  onChange={(e) => setSelectedSubjectId(e.target.value)}
                  required
                >
                  {activeSubjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <FieldLabel htmlFor="timer-topic">Topic (Optional)</FieldLabel>
                <Input
                  id="timer-topic"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g., Data Interpretation, Puzzles, Reading Comprehension"
                  maxLength={120}
                />
              </div>

              {todayBlocks.length > 0 && (
                <div>
                  <FieldLabel htmlFor="timer-block">Link Scheduled Block (Optional)</FieldLabel>
                  <Select
                    id="timer-block"
                    value={scheduleBlockId}
                    onChange={(e) => handleSelectScheduleBlock(e.target.value)}
                  >
                    <option value="">— No linked schedule block —</option>
                    {todayBlocks.map((b) => (
                      <option key={b.id} value={b.id}>
                        {formatMinutesTo12h(b.startMinutes)}–{formatMinutesTo12h(b.endMinutes)} · {b.title}
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              <div>
                <FieldLabel>Focus Mode</FieldLabel>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setMode('pomodoro')}
                    className={`p-3.5 text-left rounded-[6px] border cursor-pointer transition-colors ${
                      mode === 'pomodoro'
                        ? 'bg-[#3B3124] border-[#D9A65B] text-[#F3F0E9]'
                        : 'bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="text-sm font-semibold">Pomodoro</div>
                    <div className="text-xs text-[var(--text-muted)] mt-0.5 font-mono">
                      {settings.focusMinutes}m focus / {settings.breakMinutes}m break
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('continuous')}
                    className={`p-3.5 text-left rounded-[6px] border cursor-pointer transition-colors ${
                      mode === 'continuous'
                        ? 'bg-[#3B3124] border-[#D9A65B] text-[#F3F0E9]'
                        : 'bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="text-sm font-semibold">Continuous Study</div>
                    <div className="text-xs text-[var(--text-muted)] mt-0.5">
                      Uninterrupted deep block
                    </div>
                  </button>
                </div>
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={starting}
                disabled={activeSubjects.length === 0}
                className="w-full py-3.5 text-base tracking-wide"
              >
                <Play className="h-4 w-4 fill-current" />
                Start Focus Session
              </Button>
            </form>
          </Card>

          <Card className="lg:col-span-5 p-6 space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Session Integrity Rules
            </h3>
            <ul className="space-y-3 text-xs text-[var(--text-secondary)] leading-relaxed">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-[#5F9A76] shrink-0 mt-0.5" />
                <span>Time is computed from exact epoch timestamps — never an unreliable counter.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-[#5F9A76] shrink-0 mt-0.5" />
                <span>Refreshing or reopening the PWA recovers your exact session automatically.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-[#5F9A76] shrink-0 mt-0.5" />
                <span>Pauses and Pomodoro breaks are strictly excluded from your daily target.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-[#5F9A76] shrink-0 mt-0.5" />
                <span>Sessions crossing midnight automatically split seconds across the correct dates.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-[#5F9A76] shrink-0 mt-0.5" />
                <span>Lock your screen freely during a Pomodoro block; only extended forgotten gaps require manual reconciliation.</span>
              </li>
            </ul>
          </Card>
        </div>
      ) : (
        /* Distraction-Free Active Timer Display */
        <Card
          accent={activeTimer.status === 'running' && activeTimer.phase === 'focus'}
          className={`p-6 sm:p-10 text-center space-y-6 ${
            activeTimer.status === 'running' && activeTimer.phase === 'focus'
              ? 'animate-sf-border-pulse'
              : ''
          }`}
        >
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Badge
              tone={
                activeTimer.phase === 'break'
                  ? 'info'
                  : activeTimer.status === 'paused'
                    ? 'warning'
                    : 'gold'
              }
            >
              {activeTimer.phase === 'break' ? (
                <>
                  <Coffee className="h-3 w-3" /> Break Time (Not Counted)
                </>
              ) : activeTimer.status === 'paused' ? (
                <>
                  <Pause className="h-3 w-3" /> Paused
                </>
              ) : (
                <>
                  <Brain className="h-3 w-3" /> Focusing
                </>
              )}
            </Badge>
            <Badge tone="neutral">{activeTimer.mode}</Badge>
            {activeTimer.completedPomodoros > 0 && (
              <Badge tone="success">
                {activeTimer.completedPomodoros} cycle{activeTimer.completedPomodoros === 1 ? '' : 's'}
              </Badge>
            )}
          </div>

          <div>
            <div className="flex items-center justify-center gap-2 text-sm text-[var(--text-secondary)]">
              <span
                className="h-2.5 w-2.5 rounded-[2px]"
                style={{ backgroundColor: activeSubject?.color ?? '#D9A65B' }}
              />
              <span className="font-medium text-[var(--text-primary)]">
                {activeSubject?.name ?? activeTimer.subjectId}
              </span>
            </div>
            {activeTimer.topic && (
              <p className="text-xs text-[var(--text-muted)] mt-1">{activeTimer.topic}</p>
            )}
          </div>

          {/* Primary Digital Readout */}
          <div className="py-4">
            <div className="text-5xl sm:text-7xl md:text-8xl font-mono font-bold tabular-nums tracking-tight text-[var(--text-primary)] leading-none">
              {activeTimer.mode === 'pomodoro'
                ? formatDurationHMS(phaseRemaining)
                : formatDurationHMS(focusedSeconds)}
            </div>
            <div className="text-xs text-[var(--text-muted)] mt-3 font-mono tabular-nums flex flex-wrap items-center justify-center gap-4">
              <span className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-[#D9A65B]" />
                Verified session focus: <strong className="text-[#F3F0E9]">{formatDurationHMS(focusedSeconds)}</strong>
              </span>
              {activeTimer.completedBreakSeconds > 0 && (
                <span>Break logged: {formatDurationHMS(activeTimer.completedBreakSeconds)}</span>
              )}
            </div>
          </div>

          {/* Pomodoro Phase Progress & Switcher */}
          {activeTimer.mode === 'pomodoro' && (
            <div className="max-w-md mx-auto space-y-3">
              <ProgressBar
                value={Math.min(100, (phaseElapsed / Math.max(1, phaseTargetSeconds)) * 100)}
                color={activeTimer.phase === 'break' ? '#6B8EA8' : '#D9A65B'}
                height="md"
              />
              {phaseComplete && (
                <div className="p-3 bg-[#3B3124] border border-[#D9A65B] rounded-[5px] text-xs text-[#F3F0E9]">
                  {activeTimer.phase === 'focus'
                    ? 'Focus block complete. Transition to your break or keep focusing.'
                    : 'Break complete. Resume your next focused block.'}
                </div>
              )}
            </div>
          )}

          {/* Touch-Friendly Timer Controls */}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {activeTimer.status === 'running' ? (
              <Button variant="secondary" size="lg" onClick={pauseSession} className="min-w-[140px] py-3.5">
                <Pause className="h-4 w-4" />
                Pause
              </Button>
            ) : (
              <Button variant="primary" size="lg" onClick={resumeSession} className="min-w-[140px] py-3.5">
                <Play className="h-4 w-4 fill-current" />
                Resume
              </Button>
            )}

            {activeTimer.mode === 'pomodoro' && (
              <Button
                variant="outline"
                size="lg"
                onClick={() => togglePomodoroPhase(activeTimer.phase === 'focus' ? 'break' : 'focus')}
                className="min-w-[150px] py-3.5"
              >
                {activeTimer.phase === 'focus' ? (
                  <>
                    <Coffee className="h-4 w-4" /> Start Break
                  </>
                ) : (
                  <>
                    <Brain className="h-4 w-4" /> Resume Focus
                  </>
                )}
              </Button>
            )}

            <Button
              variant="danger"
              size="lg"
              onClick={handleOpenFinish}
              className="min-w-[160px] py-3.5"
            >
              <Square className="h-4 w-4 fill-current" />
              Finish Session
            </Button>
          </div>

          {/* Session Notes */}
          <div className="max-w-lg mx-auto text-left pt-4 border-t border-[var(--border-subtle)]">
            <FieldLabel htmlFor="active-notes">Quick Session Notes</FieldLabel>
            <Textarea
              id="active-notes"
              value={activeTimer.notes}
              onChange={(e) => updateActiveTimerNotes(e.target.value)}
              placeholder="Formulas to revisit, questions missed, key takeaways..."
              rows={2}
            />
          </div>
        </Card>
      )}

      {/* Confirm Finish Modal (protects against accidental button presses) */}
      <Modal
        open={confirmFinishOpen}
        onClose={() => setConfirmFinishOpen(false)}
        title="Finish Study Session"
        subtitle="Verify the recorded focused duration before saving to your permanent history."
      >
        <div className="space-y-4">
          <div className="p-4 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[6px] text-center">
            <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
              Verified Focused Time
            </div>
            <div className="text-3xl font-mono font-bold tabular-nums text-[#D9A65B] mt-1">
              {formatDurationHMS(focusedSeconds)}
            </div>
            {focusedSeconds < 300 && (
              <p className="text-xs text-[#DEB173] mt-2">
                Ending early (under 5 minutes). Confirm you want to record this session.
              </p>
            )}
          </div>

          <div>
            <FieldLabel htmlFor="finish-notes">Final Session Notes (Optional)</FieldLabel>
            <Textarea
              id="finish-notes"
              value={finishNotes}
              onChange={(e) => setFinishNotes(e.target.value)}
              rows={3}
              placeholder="Summarize what you completed..."
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button
              variant="ghost"
              size="sm"
              loading={finishing}
              onClick={() => handleConfirmFinish(true)}
              className="text-[#E09A9A] hover:text-[#E09A9A]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Discard Session
            </Button>
            <div className="flex gap-2 justify-end">
              <Button variant="secondary" onClick={() => setConfirmFinishOpen(false)}>
                Keep Studying
              </Button>
              <Button variant="primary" loading={finishing} onClick={() => handleConfirmFinish(false)}>
                Save & Finish
              </Button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
};
