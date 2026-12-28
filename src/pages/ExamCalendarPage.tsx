import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  Plus,
  Target,
  Trash2,
  AlertTriangle,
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
  SectionTitle,
  Select,
  Textarea,
} from '../components/ui/Primitives';
import { Modal } from '../components/ui/Modal';
import {
  diffDateKeys,
  formatReadableDate,
  getMonthDateKeys,
  getMonthKey,
} from '../lib/dateUtils';
import { BANKING_EXAMS, SUBJECT_COLORS } from '../lib/constants';
import type { ExamDate, ExamStage } from '../types/models';

const WEEKDAY_HEADERS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const STAGE_META: Record<ExamStage, { label: string; tone: 'gold' | 'danger' | 'info' | 'neutral' }> = {
  prelims: { label: 'Prelims', tone: 'gold' },
  mains: { label: 'Mains', tone: 'danger' },
  interview: { label: 'Interview', tone: 'info' },
  other: { label: 'Exam', tone: 'neutral' },
};

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, 15, 12, 0, 0));
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  }).format(dt);
}

function shiftMonth(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 15, 12, 0, 0));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

function getCountdownLabel(daysLeft: number): string {
  if (daysLeft === 0) return 'TODAY';
  if (daysLeft === 1) return 'TOMORROW';
  if (daysLeft > 1) return `${daysLeft} DAYS LEFT`;
  const ago = Math.abs(daysLeft);
  return ago === 1 ? '1 day ago' : `${ago} days ago`;
}

export const ExamCalendarPage: React.FC = () => {
  const {
    profile,
    todayKey,
    settings,
    exams,
    dailyStatsMap,
    upsertExam,
    removeExam,
  } = useApp();

  const [monthKey, setMonthKey] = useState(() => getMonthKey(todayKey));
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);

  // Add / Edit Exam Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ExamDate | null>(null);
  const [name, setName] = useState('');
  const [stage, setStage] = useState<ExamStage>('prelims');
  const [examDate, setExamDate] = useState(todayKey);
  const [color, setColor] = useState(SUBJECT_COLORS[0]);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const dailyTargetHours = settings.dailyTargetMinutes / 60;

  // Group exams by YYYY-MM-DD
  const examsByDate = useMemo(() => {
    const map: Record<string, ExamDate[]> = {};
    for (const ex of exams) {
      if (!map[ex.examDate]) map[ex.examDate] = [];
      map[ex.examDate].push(ex);
    }
    return map;
  }, [exams]);

  const upcomingExams = useMemo(
    () =>
      exams
        .filter((e) => e.examDate >= todayKey)
        .sort((a, b) => a.examDate.localeCompare(b.examDate)),
    [exams, todayKey]
  );

  const pastExams = useMemo(
    () =>
      exams
        .filter((e) => e.examDate < todayKey)
        .sort((a, b) => b.examDate.localeCompare(a.examDate)),
    [exams, todayKey]
  );

  const nextExam = upcomingExams[0] ?? null;
  const nextDaysLeft = nextExam ? diffDateKeys(todayKey, nextExam.examDate) : null;

  // Build Monday-first calendar grid cells
  const calendarCells = useMemo(() => {
    const monthKeys = getMonthDateKeys(monthKey);
    const [y, m] = monthKey.split('-').map(Number);
    const firstDow = new Date(Date.UTC(y, m - 1, 1, 12, 0, 0)).getUTCDay(); // 0=Sun..6=Sat
    const leadingBlanks = firstDow === 0 ? 6 : firstDow - 1;
    const cells: Array<string | null> = Array.from({ length: leadingBlanks }, () => null);
    for (const k of monthKeys) cells.push(k);
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [monthKey]);

  const openCreate = (presetName = '', presetDate?: string) => {
    setEditing(null);
    setName(presetName);
    setStage('prelims');
    setExamDate(presetDate ?? selectedDateKey ?? todayKey);
    setColor(SUBJECT_COLORS[exams.length % SUBJECT_COLORS.length]);
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (ex: ExamDate) => {
    setEditing(ex);
    setName(ex.name);
    setStage(ex.stage);
    setExamDate(ex.examDate);
    setColor(ex.color);
    setNotes(ex.notes);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !examDate) return;
    setSaving(true);
    try {
      const now = Date.now();
      const payload: ExamDate = editing
        ? {
            ...editing,
            name: name.trim(),
            stage,
            examDate,
            color,
            notes: notes.trim(),
            updatedAt: now,
          }
        : {
            id: `exam_${now}_${Math.random().toString(36).slice(2, 6)}`,
            userId: profile?.uid ?? '',
            name: name.trim(),
            stage,
            examDate,
            color,
            notes: notes.trim(),
            createdAt: now,
            updatedAt: now,
          };
      await upsertExam(payload);
      setMonthKey(getMonthKey(examDate));
      setSelectedDateKey(examDate);
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const selectedExams = examsByDate[selectedDateKey] ?? [];
  const selectedDayStats = dailyStatsMap[selectedDateKey];

  return (
    <div className="space-y-6 animate-sf-fade-in">
      <PageHeader
        title="Exam Calendar"
        subtitle="Track every banking exam date with live countdowns and focused hours remaining."
        actions={
          <Button variant="primary" onClick={() => openCreate()}>
            <Plus className="h-4 w-4" />
            Add Exam Date
          </Button>
        }
      />

      {/* Next Exam Urgency Hero */}
      {nextExam && nextDaysLeft !== null && (
        <Card
          accent
          className={`p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            nextDaysLeft <= 7 ? 'bg-[#362222] border-[#B85C5C]' : 'bg-[#3B3124]'
          }`}
        >
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#D9A65B]">
                Next Exam Ahead
              </span>
              <Badge tone={STAGE_META[nextExam.stage].tone}>
                {STAGE_META[nextExam.stage].label}
              </Badge>
              {nextDaysLeft <= 7 && (
                <Badge tone="danger">
                  <AlertTriangle className="h-3 w-3" /> Final Sprint
                </Badge>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-semibold text-[#F3F0E9] truncate">
              {nextExam.name}
            </h2>
            <p className="text-xs text-[#A7A9AF]">
              {formatReadableDate(nextExam.examDate)} ·{' '}
              {nextDaysLeft > 0 ? (
                <span>
                  <strong className="text-[#F3F0E9] font-mono">
                    {Math.round(nextDaysLeft * dailyTargetHours)}h
                  </strong>{' '}
                  of focused study capacity left at {dailyTargetHours}h/day.
                </span>
              ) : (
                <span className="text-[#D9A65B] font-medium">Exam day is here. Stay calm and execute.</span>
              )}
            </p>
          </div>

          <div className="flex sm:flex-col items-baseline sm:items-end justify-between gap-1 shrink-0">
            <div
              className={`text-3xl sm:text-4xl font-mono font-bold tabular-nums leading-none ${
                nextDaysLeft <= 7 ? 'text-[#E09A9A]' : 'text-[#D9A65B]'
              }`}
            >
              {nextDaysLeft === 0 ? 'TODAY' : `${nextDaysLeft}d`}
            </div>
            <div className="text-[11px] uppercase tracking-wider text-[#A7A9AF]">
              {nextDaysLeft === 0
                ? 'Exam Day'
                : nextDaysLeft === 1
                  ? 'Tomorrow'
                  : 'Days Remaining'}
            </div>
          </div>
        </Card>
      )}

      {/* Quick-add common banking exams */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] mr-1">
          Quick Add:
        </span>
        {BANKING_EXAMS.slice(0, 6).map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => openCreate(preset)}
            className="px-2.5 py-1 text-xs font-medium rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:border-[#D9A65B] hover:text-[#F3F0E9] cursor-pointer transition-colors"
          >
            + {preset}
          </button>
        ))}
      </div>

      {/* Main Grid: Interactive Calendar + Selected Day / Upcoming List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Monthly Calendar */}
        <Card className="lg:col-span-8 p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                aria-label="Previous month"
                onClick={() => setMonthKey((m) => shiftMonth(m, -1))}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <h2 className="text-sm sm:text-base font-semibold min-w-[140px] text-center">
                {formatMonthLabel(monthKey)}
              </h2>
              <Button
                variant="secondary"
                size="sm"
                aria-label="Next month"
                onClick={() => setMonthKey((m) => shiftMonth(m, 1))}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setMonthKey(getMonthKey(todayKey));
                setSelectedDateKey(todayKey);
              }}
            >
              Today
            </Button>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1 text-center">
            {WEEKDAY_HEADERS.map((w) => (
              <div
                key={w}
                className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] py-1"
              >
                {w}
              </div>
            ))}
          </div>

          {/* Day Cells */}
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
            {calendarCells.map((dk, idx) => {
              if (!dk) {
                return <div key={`blank-${idx}`} className="min-h-[54px] sm:min-h-[76px]" />;
              }
              const dayNum = Number(dk.slice(8, 10));
              const isToday = dk === todayKey;
              const isSelected = dk === selectedDateKey;
              const dayExams = examsByDate[dk] ?? [];
              const st = dailyStatsMap[dk];
              const hasExam = dayExams.length > 0;

              return (
                <button
                  key={dk}
                  type="button"
                  onClick={() => setSelectedDateKey(dk)}
                  className={`min-h-[54px] sm:min-h-[76px] p-1.5 rounded-[5px] border text-left flex flex-col justify-between transition-colors cursor-pointer ${
                    hasExam
                      ? 'bg-[#3B3124] border-[#D9A65B]'
                      : isSelected
                        ? 'bg-[var(--bg-elevated)] border-[var(--border-strong)]'
                        : 'bg-[var(--bg-input)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                  } ${isToday ? 'ring-1 ring-[#D9A65B]' : ''}`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`text-xs font-mono tabular-nums font-semibold ${
                        isToday
                          ? 'text-[#D9A65B]'
                          : hasExam
                            ? 'text-[#F3F0E9]'
                            : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {dayNum}
                    </span>
                    {st && st.status !== 'inactive' && (
                      <span
                        className="h-1.5 w-1.5 rounded-full shrink-0"
                        style={{
                          backgroundColor: st.status === 'achieved' ? '#5F9A76' : '#C9914C',
                        }}
                        title={
                          st.status === 'achieved'
                            ? 'Daily target achieved'
                            : 'Studied (target missed)'
                        }
                      />
                    )}
                  </div>

                  {hasExam && (
                    <div className="space-y-0.5 w-full mt-1">
                      {dayExams.slice(0, 2).map((ex) => (
                        <div
                          key={ex.id}
                          className="text-[9px] sm:text-[10px] font-semibold px-1 py-0.5 rounded-[2px] truncate text-[#191B20]"
                          style={{ backgroundColor: ex.color }}
                        >
                          {ex.name}
                        </div>
                      ))}
                      {dayExams.length > 2 && (
                        <div className="text-[9px] font-mono text-[#D9A65B]">
                          +{dayExams.length - 2} more
                        </div>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[2px] bg-[#D9A65B]" /> Exam Date
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#5F9A76]" /> Target Achieved
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#C9914C]" /> Studied (Missed Target)
            </span>
          </div>
        </Card>

        {/* Right Panel: Selected Date Detail + Add */}
        <Card className="lg:col-span-4 p-5 space-y-4 h-fit">
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-[#D9A65B]">
                Selected Date
              </div>
              <div className="text-sm font-semibold text-[var(--text-primary)] mt-0.5">
                {formatReadableDate(selectedDateKey)}
              </div>
              <div className="text-[11px] font-mono text-[var(--text-muted)] mt-0.5">
                {getCountdownLabel(diffDateKeys(todayKey, selectedDateKey))}
              </div>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => openCreate('', selectedDateKey)}
            >
              <Plus className="h-3.5 w-3.5" />
              Add Here
            </Button>
          </div>

          {selectedDayStats && selectedDayStats.focusedSeconds > 0 && (
            <div className="p-2.5 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[5px] flex items-center justify-between text-xs">
              <span className="text-[var(--text-secondary)]">Verified Study</span>
              <span className="font-mono font-semibold text-[#D9A65B]">
                {(selectedDayStats.focusedSeconds / 3600).toFixed(1)}h
              </span>
            </div>
          )}

          {selectedExams.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] leading-relaxed py-3">
              No exam scheduled on this date. Click <strong>Add Here</strong> to pin an exam date and start counting down every day.
            </p>
          ) : (
            <div className="space-y-2.5">
              {selectedExams.map((ex) => (
                <div
                  key={ex.id}
                  className="p-3 bg-[var(--bg-input)] border border-[var(--border-strong)] rounded-[5px] space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-[2px] shrink-0"
                        style={{ backgroundColor: ex.color }}
                      />
                      <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                        {ex.name}
                      </span>
                    </div>
                    <Badge tone={STAGE_META[ex.stage].tone}>
                      {STAGE_META[ex.stage].label}
                    </Badge>
                  </div>
                  {ex.notes && (
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      {ex.notes}
                    </p>
                  )}
                  <div className="flex justify-end gap-1 pt-1">
                    <Button variant="ghost" size="sm" onClick={() => openEdit(ex)} aria-label="Edit exam">
                      <Edit3 className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => removeExam(ex.id)}
                      aria-label="Delete exam"
                      className="text-[#E09A9A]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Upcoming Exams Countdown List */}
      <div className="space-y-3">
        <SectionTitle>Upcoming Exams ({upcomingExams.length})</SectionTitle>
        {upcomingExams.length === 0 ? (
          <Card className="p-6">
            <EmptyState
              icon={<CalendarDays className="h-8 w-8" />}
              title="No exam dates added yet"
              description="Add your IBPS, SBI, or RRB exam dates so every morning you see exactly how many days and focused hours remain."
              action={
                <Button variant="primary" size="sm" onClick={() => openCreate()}>
                  <Plus className="h-4 w-4" /> Add Your First Exam Date
                </Button>
              }
            />
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {upcomingExams.map((ex) => {
              const daysLeft = diffDateKeys(todayKey, ex.examDate);
              const hoursLeft = Math.max(0, Math.round(daysLeft * dailyTargetHours));
              const urgent = daysLeft <= 14;
              return (
                <Card
                  key={ex.id}
                  accent={urgent}
                  className="p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-[2px] shrink-0"
                          style={{ backgroundColor: ex.color }}
                        />
                        <h3 className="text-sm font-semibold text-[var(--text-primary)] truncate">
                          {ex.name}
                        </h3>
                      </div>
                      <div className="text-xs text-[var(--text-muted)] mt-1">
                        {formatReadableDate(ex.examDate)}
                      </div>
                    </div>
                    <Badge tone={STAGE_META[ex.stage].tone}>
                      {STAGE_META[ex.stage].label}
                    </Badge>
                  </div>

                  <div className="p-3 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[5px] flex items-center justify-between">
                    <span
                      className={`text-sm font-mono font-bold tabular-nums ${
                        daysLeft <= 7 ? 'text-[#E09A9A]' : 'text-[#D9A65B]'
                      }`}
                    >
                      {getCountdownLabel(daysLeft)}
                    </span>
                    <span className="text-[11px] font-mono text-[var(--text-secondary)] flex items-center gap-1">
                      <Clock className="h-3 w-3" /> {hoursLeft}h cap
                    </span>
                  </div>

                  {ex.notes && (
                    <p className="text-xs text-[var(--text-secondary)] line-clamp-2">{ex.notes}</p>
                  )}

                  <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)]">
                    <button
                      type="button"
                      onClick={() => {
                        setMonthKey(getMonthKey(ex.examDate));
                        setSelectedDateKey(ex.examDate);
                      }}
                      className="text-[11px] text-[#D9A65B] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Target className="h-3 w-3" /> View on calendar
                    </button>
                    <div className="flex items-center gap-1">
                      <Button variant="ghost" size="sm" onClick={() => openEdit(ex)} aria-label="Edit exam">
                        <Edit3 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => removeExam(ex.id)}
                        aria-label="Delete exam"
                        className="text-[#E09A9A]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Past Exams */}
      {pastExams.length > 0 && (
        <Card className="p-5 space-y-2.5">
          <SectionTitle>Past Exam Dates ({pastExams.length})</SectionTitle>
          <div className="divide-y divide-[var(--border-subtle)] text-xs">
            {pastExams.map((ex) => (
              <div key={ex.id} className="py-2.5 flex items-center justify-between gap-2 opacity-75">
                <div className="min-w-0">
                  <div className="font-medium text-[var(--text-primary)] truncate">
                    {ex.name} · {STAGE_META[ex.stage].label}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {formatReadableDate(ex.examDate)} ({getCountdownLabel(diffDateKeys(todayKey, ex.examDate))})
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => removeExam(ex.id)}
                  aria-label="Delete past exam"
                  className="text-[#E09A9A]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Add / Edit Exam Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Exam Date' : 'Add Exam Date'}
        subtitle="Keep upcoming exam deadlines visible every single day."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <FieldLabel htmlFor="ex-name">Exam Name</FieldLabel>
            <Input
              id="ex-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., IBPS PO Prelims"
              maxLength={80}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="ex-stage">Stage</FieldLabel>
              <Select
                id="ex-stage"
                value={stage}
                onChange={(e) => setStage(e.target.value as ExamStage)}
              >
                <option value="prelims">Prelims</option>
                <option value="mains">Mains</option>
                <option value="interview">Interview</option>
                <option value="other">Other</option>
              </Select>
            </div>
            <div>
              <FieldLabel htmlFor="ex-date">Exam Date</FieldLabel>
              <Input
                id="ex-date"
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                required
              />
            </div>
          </div>

          <div>
            <FieldLabel>Calendar Marker Color</FieldLabel>
            <div className="flex flex-wrap gap-2">
              {SUBJECT_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setColor(hex)}
                  aria-label={`Select color ${hex}`}
                  className={`h-7 w-7 rounded-[4px] border-2 cursor-pointer ${
                    color === hex ? 'border-[#F3F0E9]' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="ex-notes">Notes (Optional — syllabus reminder, shift, city)</FieldLabel>
            <Textarea
              id="ex-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              maxLength={1000}
              placeholder="e.g., Revise GA last 6 months before this date"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              {editing ? 'Update Exam' : 'Save Exam Date'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
