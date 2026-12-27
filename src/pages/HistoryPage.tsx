import React, { useMemo, useState } from 'react';
import {
  History as HistoryIcon,
  Edit3,
  Award,
  ClipboardCheck,
  AlertTriangle,
  Clock,
  FileText,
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
  formatDurationHM,
  formatDurationHMS,
  formatReadableDate,
  formatTimeFromMs,
} from '../lib/dateUtils';
import type { StudySession } from '../types/models';

type HistoryTab = 'sessions' | 'daily' | 'reviews' | 'missed' | 'achievements';

export const HistoryPage: React.FC = () => {
  const {
    subjects,
    sessions,
    dailyStatsMap,
    reviews,
    achievements,
    settings,
    correctSessionRecord,
  } = useApp();

  const [tab, setTab] = useState<HistoryTab>('sessions');
  const [filterSubject, setFilterSubject] = useState('all');
  const [filterDate, setFilterDate] = useState('');

  // Audit correction modal
  const [editing, setEditing] = useState<StudySession | null>(null);
  const [editMinutes, setEditMinutes] = useState('');
  const [editSubject, setEditSubject] = useState('');
  const [editTopic, setEditTopic] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editReason, setEditReason] = useState('');
  const [saving, setSaving] = useState(false);

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const filteredSessions = useMemo(
    () =>
      sessions
        .filter((s) => s.status === 'completed')
        .filter((s) => filterSubject === 'all' || s.subjectId === filterSubject)
        .filter((s) => !filterDate || s.dateKeys.includes(filterDate))
        .sort((a, b) => b.startTime - a.startTime),
    [sessions, filterSubject, filterDate]
  );

  const sortedDays = useMemo(
    () => Object.values(dailyStatsMap).sort((a, b) => b.dateKey.localeCompare(a.dateKey)),
    [dailyStatsMap]
  );

  const missedDays = useMemo(
    () => sortedDays.filter((d) => d.status === 'missed'),
    [sortedDays]
  );

  const openCorrection = (s: StudySession) => {
    setEditing(s);
    setEditMinutes(String(Math.round((s.focusedSeconds / 60) * 10) / 10));
    setEditSubject(s.subjectId);
    setEditTopic(s.topic);
    setEditNotes(s.notes);
    setEditReason('');
  };

  const handleSaveCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      await correctSessionRecord({
        sessionId: editing.id,
        newFocusedSeconds: Math.round((Number(editMinutes) || 0) * 60),
        newSubjectId: editSubject,
        newTopic: editTopic,
        newNotes: editNotes,
        reason: editReason,
      });
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 animate-sf-fade-in">
      <PageHeader
        title="History"
        subtitle="Permanent study ledger. Missed targets are preserved; corrections keep an audit trail."
      />

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--border-subtle)] pb-3">
        {(
          [
            { key: 'sessions', label: `Sessions (${filteredSessions.length})` },
            { key: 'daily', label: 'Daily Summaries' },
            { key: 'reviews', label: `Reviews (${reviews.length})` },
            { key: 'missed', label: `Missed Targets (${missedDays.length})` },
            { key: 'achievements', label: `Achievements (${achievements.length})` },
          ] as Array<{ key: HistoryTab; label: string }>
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

      {tab === 'sessions' && (
        <div className="space-y-4">
          <Card className="p-3.5 flex flex-col sm:flex-row gap-3 sm:items-end">
            <div className="flex-1">
              <FieldLabel htmlFor="h-sub">Filter by Subject</FieldLabel>
              <Select
                id="h-sub"
                value={filterSubject}
                onChange={(e) => setFilterSubject(e.target.value)}
              >
                <option value="all">All Subjects</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex-1">
              <FieldLabel htmlFor="h-date">Filter by Date</FieldLabel>
              <Input
                id="h-date"
                type="date"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
              />
            </div>
            {(filterSubject !== 'all' || filterDate) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setFilterSubject('all');
                  setFilterDate('');
                }}
              >
                Clear
              </Button>
            )}
          </Card>

          {filteredSessions.length === 0 ? (
            <Card className="p-6">
              <EmptyState
                icon={<HistoryIcon className="h-7 w-7" />}
                title="No matching study sessions"
                description="Completed focus sessions will appear here permanently, including cross-midnight splits and audit history."
              />
            </Card>
          ) : (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[var(--bg-sidebar)] border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                      <th className="py-3 px-4">Date & Time</th>
                      <th className="py-3 px-3">Subject / Topic</th>
                      <th className="py-3 px-3">Mode</th>
                      <th className="py-3 px-3 text-right">Verified</th>
                      <th className="py-3 px-3 text-right">Break</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {filteredSessions.map((s) => {
                      const sub = subjectMap.get(s.subjectId);
                      return (
                        <tr key={s.id} className="hover:bg-[var(--bg-elevated)]/40">
                          <td className="py-3 px-4 whitespace-nowrap font-mono tabular-nums">
                            <div className="text-[var(--text-primary)]">{s.dateKeys.join(' → ')}</div>
                            <div className="text-[11px] text-[var(--text-muted)]">
                              {formatTimeFromMs(s.startTime, settings.timezone)}
                              {s.endTime ? ` – ${formatTimeFromMs(s.endTime, settings.timezone)}` : ''}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
                              <span
                                className="h-2 w-2 rounded-[2px] shrink-0"
                                style={{ backgroundColor: sub?.color ?? '#D9A65B' }}
                              />
                              {sub?.name ?? s.subjectId}
                            </div>
                            {s.topic && (
                              <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                                {s.topic}
                              </div>
                            )}
                            {s.notes && (
                              <div className="text-[11px] text-[var(--text-muted)] mt-0.5 italic">
                                {s.notes}
                              </div>
                            )}
                            {s.auditTrail && s.auditTrail.length > 0 && (
                              <div className="mt-1">
                                <Badge tone="warning">
                                  {s.auditTrail.length} audit correction{s.auditTrail.length === 1 ? '' : 's'}
                                </Badge>
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 capitalize text-[var(--text-secondary)]">
                            {s.mode}
                            {s.reconciled && (
                              <div className="mt-0.5">
                                <Badge tone="info">Reconciled</Badge>
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums text-[#D9A65B] whitespace-nowrap">
                            {formatDurationHMS(s.focusedSeconds)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-[var(--text-muted)] whitespace-nowrap">
                            {formatDurationHM(s.breakSeconds)}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openCorrection(s)}
                              aria-label="Correct session"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      )}

      {tab === 'daily' && (
        <Card className="overflow-hidden">
          {sortedDays.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Clock className="h-7 w-7" />}
                title="No daily summaries yet"
                description="Daily target outcomes are recorded automatically as you complete sessions."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[var(--bg-sidebar)] border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3 text-right">Target</th>
                    <th className="py-3 px-3 text-right">Verified</th>
                    <th className="py-3 px-3 text-right">Completion</th>
                    <th className="py-3 px-3 text-right">Sessions</th>
                    <th className="py-3 px-4 text-right">Distractions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {sortedDays.map((d) => {
                    const pct = Math.round((d.focusedSeconds / Math.max(1, d.targetMinutes * 60)) * 1000) / 10;
                    const tone =
                      d.status === 'achieved' ? 'success' : d.status === 'missed' ? 'danger' : 'neutral';
                    return (
                      <tr key={d.dateKey} className="hover:bg-[var(--bg-elevated)]/40">
                        <td className="py-3 px-4 font-medium whitespace-nowrap">
                          {formatReadableDate(d.dateKey)}
                        </td>
                        <td className="py-3 px-3">
                          <Badge tone={tone}>
                            {d.status === 'achieved'
                              ? 'Achieved'
                              : d.status === 'missed'
                                ? 'Missed'
                                : 'No Study'}
                          </Badge>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                          {(d.targetMinutes / 60).toFixed(1)}h
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums text-[#D9A65B]">
                          {formatDurationHMS(d.focusedSeconds)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">{pct}%</td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">{d.sessionCount}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-[var(--text-muted)]">
                          {d.distractionCount}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {tab === 'reviews' && (
        <div className="space-y-3">
          {reviews.length === 0 ? (
            <Card className="p-6">
              <EmptyState
                icon={<ClipboardCheck className="h-7 w-7" />}
                title="No daily reviews saved"
                description="Use the Daily Review button at night to reflect on accomplishments, wasted time, and tomorrow's improvement."
              />
            </Card>
          ) : (
            reviews.map((r) => (
              <Card key={r.id} className="p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--border-subtle)]">
                  <div>
                    <div className="text-sm font-semibold text-[var(--text-primary)]">
                      {formatReadableDate(r.dateKey)}
                    </div>
                    <div className="text-xs font-mono text-[var(--text-muted)]">
                      {formatDurationHMS(r.verifiedFocusedSeconds)} / {(r.targetMinutes / 60).toFixed(1)}h ·{' '}
                      {r.sessionCount} sessions · {r.distractionCount} distractions
                    </div>
                  </div>
                  <Badge
                    tone={
                      r.targetStatus === 'achieved'
                        ? 'success'
                        : r.targetStatus === 'missed'
                          ? 'danger'
                          : 'neutral'
                    }
                  >
                    {r.targetStatus}
                  </Badge>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[#8AC4A0] font-semibold mb-1">
                      Accomplished
                    </div>
                    <p className="text-[var(--text-primary)] leading-relaxed">{r.accomplished}</p>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[#E09A9A] font-semibold mb-1">
                      Time Wasted
                    </div>
                    <p className="text-[var(--text-primary)] leading-relaxed">{r.timeWasted}</p>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[#D9A65B] font-semibold mb-1">
                      Improve Tomorrow
                    </div>
                    <p className="text-[var(--text-primary)] leading-relaxed">{r.improveTomorrow}</p>
                  </div>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {tab === 'missed' && (
        <div className="space-y-3">
          {missedDays.length === 0 ? (
            <Card className="p-6">
              <EmptyState
                icon={<AlertTriangle className="h-7 w-7" />}
                title="No missed target days recorded"
                description="Days where study was recorded below your daily target remain permanently visible here."
              />
            </Card>
          ) : (
            missedDays.map((d) => {
              const gapSecs = Math.max(0, d.targetMinutes * 60 - d.focusedSeconds);
              return (
                <Card key={d.dateKey} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-l-2 border-l-[#B85C5C]">
                  <div>
                    <div className="text-sm font-semibold text-[var(--text-primary)]">
                      {formatReadableDate(d.dateKey)}
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] font-mono tabular-nums mt-0.5">
                      Studied {formatDurationHMS(d.focusedSeconds)} of {(d.targetMinutes / 60).toFixed(1)}h target
                    </div>
                  </div>
                  <Badge tone="danger">Short by {formatDurationHM(gapSecs)}</Badge>
                </Card>
              );
            })
          )}
        </div>
      )}

      {tab === 'achievements' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {achievements.length === 0 ? (
            <Card className="p-6 sm:col-span-2 lg:col-span-3">
              <EmptyState
                icon={<Award className="h-7 w-7" />}
                title="No achievements unlocked yet"
                description="Complete verified study sessions and targets to permanently record milestone badges."
              />
            </Card>
          ) : (
            achievements.map((a) => (
              <Card key={a.id} accent className="p-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <Badge tone="gold">+{a.xpReward} XP</Badge>
                  <span className="text-[10px] font-mono text-[var(--text-muted)]">
                    {new Date(a.unlockedAt).toLocaleDateString()}
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)] pt-1">{a.title}</h3>
                <p className="text-xs text-[var(--text-secondary)]">{a.description}</p>
              </Card>
            ))
          )}
        </div>
      )}

      {/* Auditable Session Correction Modal */}
      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title="Correct Study Session"
        subtitle="Changes are logged permanently in this session's audit trail."
      >
        {editing && (
          <form onSubmit={handleSaveCorrection} className="space-y-4">
            <div className="p-3 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[5px] text-xs flex justify-between">
              <span className="text-[var(--text-secondary)]">Previously Recorded:</span>
              <span className="font-mono font-semibold text-[#D9A65B]">
                {formatDurationHMS(editing.focusedSeconds)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel htmlFor="cor-mins">Corrected Minutes</FieldLabel>
                <Input
                  id="cor-mins"
                  type="number"
                  step="0.1"
                  min={0}
                  max={1440}
                  value={editMinutes}
                  onChange={(e) => setEditMinutes(e.target.value)}
                  required
                />
              </div>
              <div>
                <FieldLabel htmlFor="cor-sub">Subject</FieldLabel>
                <Select
                  id="cor-sub"
                  value={editSubject}
                  onChange={(e) => setEditSubject(e.target.value)}
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div>
              <FieldLabel htmlFor="cor-topic">Topic</FieldLabel>
              <Input
                id="cor-topic"
                value={editTopic}
                onChange={(e) => setEditTopic(e.target.value)}
              />
            </div>

            <div>
              <FieldLabel htmlFor="cor-reason">Reason for Correction (Required for Audit)</FieldLabel>
              <Input
                id="cor-reason"
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
                placeholder="e.g., Forgot to pause timer during phone call"
                required
              />
            </div>

            <div>
              <FieldLabel htmlFor="cor-notes">Session Notes</FieldLabel>
              <Textarea
                id="cor-notes"
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                rows={2}
              />
            </div>

            {editing.auditTrail && editing.auditTrail.length > 0 && (
              <div className="p-3 bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] rounded-[5px] space-y-1.5">
                <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1">
                  <FileText className="h-3 w-3" /> Existing Audit Trail
                </div>
                {editing.auditTrail.map((entry) => (
                  <div key={entry.id} className="text-[11px] text-[var(--text-secondary)]">
                    <span className="font-mono text-[#DEB173]">
                      {formatDurationHM(entry.previousFocusedSeconds)} → {formatDurationHM(entry.newFocusedSeconds)}
                    </span>{' '}
                    — {entry.reason}
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={saving}>
                Save Correction & Audit Entry
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
