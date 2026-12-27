import type {
  DailyStats,
  DistractionRecord,
  StudyForgeBackup,
  StudySession,
  Subject,
} from '../types/models';
import { backupSchema } from '../types/models';
import { formatDurationHMS, formatTimeFromMs } from './dateUtils';

export function downloadFile(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeCsv(value: string | number | boolean | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportJsonBackup(backup: StudyForgeBackup) {
  const json = JSON.stringify(backup, null, 2);
  const dateStamp = new Date(backup.exportedAt).toISOString().slice(0, 10);
  downloadFile(json, `studyforge-backup-${dateStamp}.json`, 'application/json');
}

export function parseAndValidateBackup(rawJson: string): {
  valid: boolean;
  data?: StudyForgeBackup;
  error?: string;
} {
  try {
    const parsed = JSON.parse(rawJson);
    const result = backupSchema.safeParse(parsed);
    if (!result.success) {
      const firstIssue = result.error.issues[0];
      return {
        valid: false,
        error: `Invalid backup schema at "${firstIssue.path.join('.') || 'root'}": ${firstIssue.message}`,
      };
    }
    return { valid: true, data: parsed as StudyForgeBackup };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? `Failed to parse JSON: ${err.message}` : 'Invalid JSON file.',
    };
  }
}

export function exportSessionsCsv(
  sessions: StudySession[],
  subjects: Subject[],
  timezone: string
) {
  const subMap = new Map(subjects.map((s) => [s.id, s.name]));
  const header = [
    'Session ID',
    'Date Keys',
    'Subject',
    'Topic',
    'Mode',
    'Status',
    'Start Time',
    'End Time',
    'Focused Duration (HH:MM:SS)',
    'Focused Minutes',
    'Break Minutes',
    'Notes',
    'Audit Corrections',
  ];
  const rows = [...sessions]
    .sort((a, b) => b.startTime - a.startTime)
    .map((s) => [
      s.id,
      s.dateKeys.join(' | '),
      subMap.get(s.subjectId) ?? s.subjectId,
      s.topic,
      s.mode,
      s.status,
      formatTimeFromMs(s.startTime, timezone),
      s.endTime ? formatTimeFromMs(s.endTime, timezone) : '',
      formatDurationHMS(s.focusedSeconds),
      (s.focusedSeconds / 60).toFixed(1),
      (s.breakSeconds / 60).toFixed(1),
      s.notes,
      s.auditTrail?.length ?? 0,
    ]);

  const csv = [header, ...rows].map((r) => r.map(escapeCsv).join(',')).join('\n');
  downloadFile(csv, `studyforge-sessions-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8');
}

export function exportDailyStatsCsv(dailyStats: DailyStats[]) {
  const header = [
    'Date',
    'Status',
    'Target Hours',
    'Focused Hours',
    'Completion %',
    'Sessions',
    'Distractions',
  ];
  const rows = [...dailyStats]
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey))
    .map((d) => {
      const targetH = d.targetMinutes / 60;
      const focusedH = d.focusedSeconds / 3600;
      const pct = d.targetMinutes > 0 ? Math.min(999, (focusedH / targetH) * 100) : 0;
      return [
        d.dateKey,
        d.status,
        targetH.toFixed(1),
        focusedH.toFixed(2),
        `${pct.toFixed(1)}%`,
        d.sessionCount,
        d.distractionCount,
      ];
    });
  const csv = [header, ...rows].map((r) => r.map(escapeCsv).join(',')).join('\n');
  downloadFile(csv, `studyforge-daily-performance-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8');
}

export function exportSubjectStatsCsv(
  subjects: Subject[],
  sessions: StudySession[]
) {
  const totals: Record<string, { seconds: number; sessions: number }> = {};
  for (const s of sessions) {
    if (s.status !== 'completed') continue;
    totals[s.subjectId] = totals[s.subjectId] ?? { seconds: 0, sessions: 0 };
    totals[s.subjectId].seconds += s.focusedSeconds;
    totals[s.subjectId].sessions += 1;
  }
  const header = ['Subject', 'Daily Target (min)', 'Total Hours', 'Total Sessions', 'Archived'];
  const rows = subjects.map((sub) => [
    sub.name,
    sub.dailyTargetMinutes,
    ((totals[sub.id]?.seconds ?? 0) / 3600).toFixed(2),
    totals[sub.id]?.sessions ?? 0,
    sub.archived ? 'Yes' : 'No',
  ]);
  const csv = [header, ...rows].map((r) => r.map(escapeCsv).join(',')).join('\n');
  downloadFile(csv, `studyforge-subject-stats-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8');
}

export function exportDistractionsCsv(distractions: DistractionRecord[], timezone: string) {
  const header = ['Date', 'Time', 'Category', 'Duration (min)', 'Note'];
  const rows = [...distractions]
    .sort((a, b) => b.occurredAt - a.occurredAt)
    .map((d) => [
      d.dateKey,
      formatTimeFromMs(d.occurredAt, timezone),
      d.category,
      d.durationMinutes,
      d.note,
    ]);
  const csv = [header, ...rows].map((r) => r.map(escapeCsv).join(',')).join('\n');
  downloadFile(csv, `studyforge-distractions-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8');
}
