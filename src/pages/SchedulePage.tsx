import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  Play,
  Edit3,
  Trash2,
  CalendarClock,
  RefreshCw,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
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
  Select,
  Textarea,
} from '../components/ui/Primitives';
import { Modal } from '../components/ui/Modal';
import {
  addDaysToDateKey,
  formatMinutesTo12h,
  formatMinutesToClock,
  formatReadableDate,
  getMinutesOfDay,
} from '../lib/dateUtils';
import type { ScheduleBlock, ScheduleStatus } from '../types/models';

function parseClockToMinutes(clock: string): number {
  const [h, m] = clock.split(':').map(Number);
  return Math.max(0, Math.min(1440, (h || 0) * 60 + (m || 0)));
}

export const SchedulePage: React.FC = () => {
  const navigate = useNavigate();
  const {
    profile: user,
    todayKey,
    settings,
    subjects,
    activeSubjects,
    schedules,
    activeTimer,
    upsertScheduleBlock,
    removeScheduleBlock,
    startSession,
    pushToast,
  } = useApp();

  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingBlock, setEditingBlock] = useState<ScheduleBlock | null>(null);
  const [rescheduleBlock, setRescheduleBlock] = useState<ScheduleBlock | null>(null);

  // Form state
  const [subjectId, setSubjectId] = useState('');
  const [title, setTitle] = useState('');
  const [startClock, setStartClock] = useState('06:00');
  const [endClock, setEndClock] = useState('09:00');
  const [recurring, setRecurring] = useState(false);
  const [repeatDays, setRepeatDays] = useState('7');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Reschedule state
  const [newDateKey, setNewDateKey] = useState(todayKey);
  const [newStartClock, setNewStartClock] = useState('14:00');
  const [newEndClock, setNewEndClock] = useState('16:00');

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const dayBlocks = useMemo(
    () =>
      schedules
        .filter((b) => b.dateKey === selectedDate)
        .sort((a, b) => a.startMinutes - b.startMinutes),
    [schedules, selectedDate]
  );

  const upcomingBlocks = useMemo(
    () =>
      schedules
        .filter((b) => b.dateKey > todayKey && b.status === 'upcoming')
        .sort((a, b) => a.dateKey.localeCompare(b.dateKey) || a.startMinutes - b.startMinutes)
        .slice(0, 6),
    [schedules, todayKey]
  );

  const plannedMinutes = useMemo(
    () =>
      dayBlocks
        .filter((b) => b.status !== 'rescheduled')
        .reduce((sum, b) => sum + Math.max(0, b.endMinutes - b.startMinutes), 0),
    [dayBlocks]
  );

  const openCreate = () => {
    setEditingBlock(null);
    setSubjectId(activeSubjects[0]?.id ?? '');
    setTitle('');
    setStartClock('06:00');
    setEndClock('09:00');
    setRecurring(false);
    setRepeatDays('7');
    setNotes('');
    setEditorOpen(true);
  };

  const openEdit = (blk: ScheduleBlock) => {
    setEditingBlock(blk);
    setSubjectId(blk.subjectId);
    setTitle(blk.title);
    setStartClock(formatMinutesToClock(blk.startMinutes));
    setEndClock(formatMinutesToClock(blk.endMinutes));
    setRecurring(blk.recurring);
    setRepeatDays('1');
    setNotes(blk.notes);
    setEditorOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const sMin = parseClockToMinutes(startClock);
    const eMin = parseClockToMinutes(endClock);
    if (eMin <= sMin) {
      pushToast({ title: 'Invalid time range', description: 'End time must be after start time.', tone: 'danger' });
      return;
    }

    setSaving(true);
    try {
      const now = Date.now();
      const subName = subjectMap.get(subjectId)?.name ?? 'Study Block';
      if (editingBlock) {
        await upsertScheduleBlock({
          ...editingBlock,
          subjectId,
          title: title.trim() || subName,
          startMinutes: sMin,
          endMinutes: eMin,
          recurring,
          notes: notes.trim(),
          updatedAt: now,
        });
      } else {
        const templateId = recurring ? `tpl_${now}` : null;
        const count = recurring ? Math.max(1, Math.min(30, Number(repeatDays) || 7)) : 1;
        for (let i = 0; i < count; i++) {
          const dk = addDaysToDateKey(selectedDate, i);
          await upsertScheduleBlock({
            id: `blk_${dk}_${sMin}_${Math.random().toString(36).slice(2, 6)}`,
            userId: user?.uid ?? '',
            subjectId,
            title: title.trim() || subName,
            dateKey: dk,
            startMinutes: sMin,
            endMinutes: eMin,
            recurring,
            recurringTemplateId: templateId,
            status: 'upcoming',
            completedSessionIds: [],
            notes: notes.trim(),
            createdAt: now,
            updatedAt: now,
          });
        }
      }
      setEditorOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleOpenReschedule = (blk: ScheduleBlock) => {
    setRescheduleBlock(blk);
    setNewDateKey(addDaysToDateKey(blk.dateKey, 0));
    setNewStartClock(formatMinutesToClock(blk.startMinutes));
    setNewEndClock(formatMinutesToClock(blk.endMinutes));
  };

  const handleConfirmReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleBlock) return;
    const sMin = parseClockToMinutes(newStartClock);
    const eMin = parseClockToMinutes(newEndClock);
    if (eMin <= sMin) {
      pushToast({ title: 'Invalid time range', description: 'End time must be after start time.', tone: 'danger' });
      return;
    }

    const now = Date.now();
    // Preserve original scheduled record as 'rescheduled' for honest accountability
    await upsertScheduleBlock({
      ...rescheduleBlock,
      status: 'rescheduled',
      originalDateKey: rescheduleBlock.originalDateKey ?? rescheduleBlock.dateKey,
      originalStartMinutes: rescheduleBlock.originalStartMinutes ?? rescheduleBlock.startMinutes,
      originalEndMinutes: rescheduleBlock.originalEndMinutes ?? rescheduleBlock.endMinutes,
      updatedAt: now,
    });

    // Create the new rescheduled block referencing the original time
    await upsertScheduleBlock({
      id: `blk_${newDateKey}_${sMin}_${Math.random().toString(36).slice(2, 6)}`,
      userId: rescheduleBlock.userId,
      subjectId: rescheduleBlock.subjectId,
      title: rescheduleBlock.title,
      dateKey: newDateKey,
      startMinutes: sMin,
      endMinutes: eMin,
      originalDateKey: rescheduleBlock.originalDateKey ?? rescheduleBlock.dateKey,
      originalStartMinutes: rescheduleBlock.originalStartMinutes ?? rescheduleBlock.startMinutes,
      originalEndMinutes: rescheduleBlock.originalEndMinutes ?? rescheduleBlock.endMinutes,
      recurring: false,
      status: 'upcoming',
      completedSessionIds: [],
      notes: rescheduleBlock.notes,
      createdAt: now,
      updatedAt: now,
    });
    setRescheduleBlock(null);
  };

  const handleStartFromBlock = async (blk: ScheduleBlock) => {
    const ok = await startSession({
      subjectId: blk.subjectId,
      topic: blk.title,
      scheduleBlockId: blk.id,
      mode: settings.defaultMode,
    });
    if (ok) navigate('/timer');
  };

  const setStatus = async (blk: ScheduleBlock, status: ScheduleStatus) => {
    // Only mark completed through verified session activity — warn explicitly if attempted
    if (status === 'completed') return;
    await upsertScheduleBlock({ ...blk, status, updatedAt: Date.now() });
  };

  const currentMins = getMinutesOfDay(Date.now(), settings.timezone);

  return (
    <div className="space-y-6 animate-sf-fade-in">
      <PageHeader
        title="Daily Schedule"
        subtitle="Plan study blocks. Completion requires verified timer activity — never clock passage."
        actions={
          <Button variant="primary" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Add Study Block
          </Button>
        }
      />

      {/* Date Navigation Bar */}
      <Card className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            aria-label="Previous day"
            onClick={() => setSelectedDate(addDaysToDateKey(selectedDate, -1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <div className="px-2 min-w-[165px] text-center">
            <div className="text-sm font-semibold text-[var(--text-primary)]">
              {formatReadableDate(selectedDate)}
            </div>
            <div className="text-[11px] text-[#D9A65B]">
              {selectedDate === todayKey ? 'Today' : selectedDate > todayKey ? 'Upcoming' : 'Past Date'}
            </div>
          </div>
          <Button
            variant="secondary"
            size="sm"
            aria-label="Next day"
            onClick={() => setSelectedDate(addDaysToDateKey(selectedDate, 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          {selectedDate !== todayKey && (
            <Button variant="ghost" size="sm" onClick={() => setSelectedDate(todayKey)}>
              Today
            </Button>
          )}
        </div>
        <div className="text-xs text-[var(--text-secondary)] font-mono tabular-nums">
          Planned: <strong className="text-[#D9A65B]">{(plannedMinutes / 60).toFixed(1)} hrs</strong>{' '}
          ({dayBlocks.filter((b) => b.status !== 'rescheduled').length} blocks)
        </div>
      </Card>

      {/* Main Timetable */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 space-y-3">
          {dayBlocks.length === 0 ? (
            <Card className="p-6">
              <EmptyState
                icon={<CalendarClock className="h-7 w-7" />}
                title="No study blocks scheduled"
                description="Build a strict daily timetable covering your banking exam subjects. You can create recurring blocks for up to 30 days."
                action={
                  <Button variant="primary" size="sm" onClick={openCreate}>
                    <Plus className="h-4 w-4" />
                    Create First Block
                  </Button>
                }
              />
            </Card>
          ) : (
            dayBlocks.map((blk) => {
              const sub = subjectMap.get(blk.subjectId);
              const isPastDue =
                blk.status === 'upcoming' &&
                (selectedDate < todayKey || (selectedDate === todayKey && blk.endMinutes < currentMins));
              const durationHrs = ((blk.endMinutes - blk.startMinutes) / 60).toFixed(1);
              const tone: Record<ScheduleStatus, 'neutral' | 'gold' | 'success' | 'danger' | 'warning'> = {
                upcoming: 'neutral',
                in_progress: 'gold',
                completed: 'success',
                missed: 'danger',
                rescheduled: 'warning',
              };

              return (
                <Card
                  key={blk.id}
                  accent={blk.status === 'in_progress'}
                  className={`p-4 ${blk.status === 'rescheduled' ? 'opacity-70' : ''}`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-[2px] shrink-0"
                          style={{ backgroundColor: sub?.color ?? '#D9A65B' }}
                        />
                        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                          {blk.title}
                        </h3>
                        <Badge tone={tone[blk.status]}>
                          {blk.status.replace('_', ' ')}
                        </Badge>
                        {blk.recurring && <Badge tone="info">Recurring</Badge>}
                      </div>

                      <div className="text-xs text-[var(--text-secondary)] font-mono tabular-nums">
                        {formatMinutesTo12h(blk.startMinutes)} – {formatMinutesTo12h(blk.endMinutes)} ({durationHrs}h) ·{' '}
                        <span className="font-sans">{sub?.name ?? blk.subjectId}</span>
                      </div>

                      {blk.originalStartMinutes !== undefined && blk.originalEndMinutes !== undefined && (
                        <div className="text-[11px] text-[#DEB173]">
                          Original slot preserved: {blk.originalDateKey ?? blk.dateKey}{' '}
                          {formatMinutesTo12h(blk.originalStartMinutes)}–{formatMinutesTo12h(blk.originalEndMinutes)}
                        </div>
                      )}

                      {isPastDue && (
                        <div className="flex items-center gap-1.5 text-[11px] text-[#E09A9A] pt-0.5">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          Scheduled window passed with no completed focus session.
                        </div>
                      )}

                      {blk.notes && (
                        <p className="text-xs text-[var(--text-muted)] pt-0.5">{blk.notes}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {blk.status === 'upcoming' && !activeTimer && (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => handleStartFromBlock(blk)}
                        >
                          <Play className="h-3 w-3 fill-current" />
                          Start
                        </Button>
                      )}
                      {blk.status === 'upcoming' && (
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => setStatus(blk, 'missed')}
                          title="Mark block as missed"
                        >
                          Mark Missed
                        </Button>
                      )}
                      {blk.status !== 'completed' && blk.status !== 'rescheduled' && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleOpenReschedule(blk)}
                          title="Reschedule preserving original time"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openEdit(blk)}
                        aria-label="Edit block"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => removeScheduleBlock(blk.id)}
                        aria-label="Delete block"
                        className="text-[#E09A9A]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })
          )}
        </div>

        {/* Upcoming Blocks Sidebar */}
        <Card className="lg:col-span-4 p-5 h-fit space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Upcoming Blocks
          </h2>
          {upcomingBlocks.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              No future blocks planned yet. Use recurring blocks when creating your timetable.
            </p>
          ) : (
            <div className="space-y-2">
              {upcomingBlocks.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setSelectedDate(b.dateKey)}
                  className="w-full text-left p-2.5 bg-[var(--bg-input)] border border-[var(--border-subtle)] hover:border-[#D9A65B] rounded-[5px] cursor-pointer transition-colors"
                >
                  <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                    {b.title}
                  </div>
                  <div className="text-[11px] font-mono text-[var(--text-muted)] mt-0.5">
                    {b.dateKey} · {formatMinutesTo12h(b.startMinutes)}–{formatMinutesTo12h(b.endMinutes)}
                  </div>
                </button>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Create / Edit Study Block Modal */}
      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editingBlock ? 'Edit Study Block' : 'Add Study Block'}
        subtitle={formatReadableDate(selectedDate)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <FieldLabel htmlFor="blk-subject">Subject</FieldLabel>
            <Select
              id="blk-subject"
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              required
            >
              {activeSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <FieldLabel htmlFor="blk-title">Block Title</FieldLabel>
            <Input
              id="blk-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Arithmetic & DI Practice"
              maxLength={100}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="blk-start">Start Time</FieldLabel>
              <Input
                id="blk-start"
                type="time"
                value={startClock}
                onChange={(e) => setStartClock(e.target.value)}
                required
              />
            </div>
            <div>
              <FieldLabel htmlFor="blk-end">End Time</FieldLabel>
              <Input
                id="blk-end"
                type="time"
                value={endClock}
                onChange={(e) => setEndClock(e.target.value)}
                required
              />
            </div>
          </div>

          {!editingBlock && (
            <div className="p-3 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[5px] space-y-2">
              <label className="flex items-center gap-2 text-xs text-[var(--text-primary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={recurring}
                  onChange={(e) => setRecurring(e.target.checked)}
                  className="accent-[#D9A65B]"
                />
                Repeat daily as a recurring schedule
              </label>
              {recurring && (
                <div>
                  <FieldLabel htmlFor="blk-days">Number of consecutive days (1–30)</FieldLabel>
                  <Input
                    id="blk-days"
                    type="number"
                    min={1}
                    max={30}
                    value={repeatDays}
                    onChange={(e) => setRepeatDays(e.target.value)}
                  />
                </div>
              )}
            </div>
          )}

          <div>
            <FieldLabel htmlFor="blk-notes">Notes (Optional)</FieldLabel>
            <Textarea
              id="blk-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button type="button" variant="ghost" onClick={() => setEditorOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              {editingBlock ? 'Update Block' : 'Save Block'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Reschedule Modal */}
      <Modal
        open={Boolean(rescheduleBlock)}
        onClose={() => setRescheduleBlock(null)}
        title="Reschedule Study Block"
        subtitle="The original slot is permanently preserved for accountability."
      >
        <form onSubmit={handleConfirmReschedule} className="space-y-4">
          <div>
            <FieldLabel htmlFor="rs-date">New Date</FieldLabel>
            <Input
              id="rs-date"
              type="date"
              value={newDateKey}
              onChange={(e) => setNewDateKey(e.target.value)}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="rs-start">New Start</FieldLabel>
              <Input
                id="rs-start"
                type="time"
                value={newStartClock}
                onChange={(e) => setNewStartClock(e.target.value)}
                required
              />
            </div>
            <div>
              <FieldLabel htmlFor="rs-end">New End</FieldLabel>
              <Input
                id="rs-end"
                type="time"
                value={newEndClock}
                onChange={(e) => setNewEndClock(e.target.value)}
                required
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button type="button" variant="ghost" onClick={() => setRescheduleBlock(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Confirm Reschedule
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
