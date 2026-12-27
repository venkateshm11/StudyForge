import React, { useRef, useState } from 'react';
import {
  Save,
  Plus,
  Archive,
  RotateCcw,
  Download,
  Upload,
  LogOut,
  Shield,
  Smartphone,
  Edit3,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import {
  Badge,
  Button,
  Card,
  FieldLabel,
  Input,
  PageHeader,
  SectionTitle,
  Select,
} from '../components/ui/Primitives';
import { Modal } from '../components/ui/Modal';
import { getCommonTimezones } from '../lib/dateUtils';
import { SUBJECT_COLORS } from '../lib/constants';
import {
  exportDailyStatsCsv,
  exportDistractionsCsv,
  exportJsonBackup,
  exportSessionsCsv,
  exportSubjectStatsCsv,
  parseAndValidateBackup,
} from '../lib/exportUtils';
import type { FocusMode, StudyForgeBackup, Subject, ThemeMode } from '../types/models';

export const SettingsPage: React.FC = () => {
  const { user, logout } = useAuth();
  const {
    profile,
    settings,
    subjects,
    sessions,
    dailyStatsMap,
    distractions,
    updateSettings,
    updateProfile,
    upsertSubject,
    buildBackupSnapshot,
    restoreBackup,
    canInstallPwa,
    promptInstallPwa,
    pushToast,
  } = useApp();

  // General settings draft
  const [targetHours, setTargetHours] = useState(String(settings.dailyTargetMinutes / 60));
  const [focusMinutes, setFocusMinutes] = useState(String(settings.focusMinutes));
  const [breakMinutes, setBreakMinutes] = useState(String(settings.breakMinutes));
  const [defaultMode, setDefaultMode] = useState<FocusMode>(settings.defaultMode);
  const [timezone, setTimezone] = useState(settings.timezone);
  const [theme, setTheme] = useState<ThemeMode>(settings.theme);
  const [displayName, setDisplayName] = useState(profile?.displayName ?? '');
  const [savingGeneral, setSavingGeneral] = useState(false);

  // Subject editor modal
  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [subName, setSubName] = useState('');
  const [subShort, setSubShort] = useState('');
  const [subTargetMin, setSubTargetMin] = useState('60');
  const [subColor, setSubColor] = useState(SUBJECT_COLORS[0]);

  // Restore backup confirmation modal
  const fileRef = useRef<HTMLInputElement>(null);
  const [pendingBackup, setPendingBackup] = useState<StudyForgeBackup | null>(null);
  const [restoring, setRestoring] = useState(false);

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    const clampedTargetMins = Math.max(60, Math.min(1080, Math.round((Number(targetHours) || 12) * 60)));
    const clampedFocus = Math.max(5, Math.min(180, Math.round(Number(focusMinutes) || 50)));
    const clampedBreak = Math.max(1, Math.min(60, Math.round(Number(breakMinutes) || 10)));
    setSavingGeneral(true);
    try {
      await updateSettings({
        dailyTargetMinutes: clampedTargetMins,
        focusMinutes: clampedFocus,
        breakMinutes: clampedBreak,
        defaultMode,
        timezone,
        theme,
        strictMode: true,
      });
      if (displayName.trim() && displayName.trim() !== profile?.displayName) {
        await updateProfile({ displayName: displayName.trim(), timezone });
      }
    } finally {
      setSavingGeneral(false);
    }
  };

  const openNewSubject = () => {
    setEditingSubject(null);
    setSubName('');
    setSubShort('');
    setSubTargetMin('60');
    setSubColor(SUBJECT_COLORS[subjects.length % SUBJECT_COLORS.length]);
    setSubjectModalOpen(true);
  };

  const openEditSubject = (sub: Subject) => {
    setEditingSubject(sub);
    setSubName(sub.name);
    setSubShort(sub.shortName);
    setSubTargetMin(String(sub.dailyTargetMinutes));
    setSubColor(sub.color);
    setSubjectModalOpen(true);
  };

  const handleSaveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    const now = Date.now();
    const targetMins = Math.max(0, Math.min(720, Math.round(Number(subTargetMin) || 0)));
    const payload: Subject = editingSubject
      ? {
          ...editingSubject,
          name: subName.trim(),
          shortName: subShort.trim() || subName.trim().slice(0, 12),
          dailyTargetMinutes: targetMins,
          color: subColor,
          updatedAt: now,
        }
      : {
          id: `sub_${now}_${Math.random().toString(36).slice(2, 6)}`,
          userId: user?.uid ?? '',
          name: subName.trim(),
          shortName: subShort.trim() || subName.trim().slice(0, 12),
          dailyTargetMinutes: targetMins,
          color: subColor,
          archived: false,
          order: subjects.length + 1,
          createdAt: now,
          updatedAt: now,
        };
    await upsertSubject(payload);
    setSubjectModalOpen(false);
  };

  const handleToggleArchive = async (sub: Subject) => {
    await upsertSubject({ ...sub, archived: !sub.archived, updatedAt: Date.now() });
  };

  const handleBackupFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseAndValidateBackup(text);
    e.target.value = '';
    if (!parsed.valid || !parsed.data) {
      pushToast({
        title: 'Invalid backup file',
        description: parsed.error ?? 'Schema validation failed.',
        tone: 'danger',
      });
      return;
    }
    setPendingBackup(parsed.data);
  };

  const handleConfirmRestore = async () => {
    if (!pendingBackup) return;
    setRestoring(true);
    try {
      await restoreBackup(pendingBackup);
      setPendingBackup(null);
    } catch (err) {
      pushToast({
        title: 'Restore failed',
        description: err instanceof Error ? err.message : 'Unable to write backup to Firestore.',
        tone: 'danger',
      });
    } finally {
      setRestoring(false);
    }
  };

  const allocatedSubjectHours =
    subjects.filter((s) => !s.archived).reduce((sum, s) => sum + s.dailyTargetMinutes, 0) / 60;

  return (
    <div className="space-y-6 animate-sf-fade-in">
      <PageHeader
        title="Settings"
        subtitle="Configure strict daily target, subjects, timer defaults, backup & export."
        actions={
          canInstallPwa ? (
            <Button variant="primary" size="sm" onClick={promptInstallPwa}>
              <Smartphone className="h-4 w-4" />
              Install PWA
            </Button>
          ) : undefined
        }
      />

      {/* General & Timer Preferences */}
      <Card className="p-6">
        <SectionTitle
          right={
            <Badge tone="gold">
              <Shield className="h-3 w-3" /> Strict Mode Locked On
            </Badge>
          }
        >
          Study Target, Timer & Regional Settings
        </SectionTitle>
        <form onSubmit={handleSaveGeneral} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <FieldLabel htmlFor="set-target">Daily Target (Hours, 1–18)</FieldLabel>
              <Input
                id="set-target"
                type="number"
                step="0.5"
                min={1}
                max={18}
                value={targetHours}
                onChange={(e) => setTargetHours(e.target.value)}
                required
              />
              <p className="text-[11px] text-[var(--text-muted)] mt-1">
                Strict mode never lowers this automatically on missed days.
              </p>
            </div>
            <div>
              <FieldLabel htmlFor="set-focus">Pomodoro Focus (Minutes)</FieldLabel>
              <Input
                id="set-focus"
                type="number"
                min={5}
                max={180}
                value={focusMinutes}
                onChange={(e) => setFocusMinutes(e.target.value)}
                required
              />
            </div>
            <div>
              <FieldLabel htmlFor="set-break">Pomodoro Break (Minutes)</FieldLabel>
              <Input
                id="set-break"
                type="number"
                min={1}
                max={60}
                value={breakMinutes}
                onChange={(e) => setBreakMinutes(e.target.value)}
                required
              />
            </div>
            <div>
              <FieldLabel htmlFor="set-mode">Default Focus Mode</FieldLabel>
              <Select
                id="set-mode"
                value={defaultMode}
                onChange={(e) => setDefaultMode(e.target.value as FocusMode)}
              >
                <option value="pomodoro">Pomodoro</option>
                <option value="continuous">Continuous Study</option>
              </Select>
            </div>
            <div>
              <FieldLabel htmlFor="set-tz">Timezone (Local Calendar Date)</FieldLabel>
              <Select
                id="set-tz"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
              >
                {getCommonTimezones().map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <FieldLabel htmlFor="set-theme">Theme Preference</FieldLabel>
              <Select
                id="set-theme"
                value={theme}
                onChange={(e) => setTheme(e.target.value as ThemeMode)}
              >
                <option value="warm-dark">Warm Charcoal (Default)</option>
                <option value="warm-light">Warm Parchment (Light)</option>
              </Select>
            </div>
          </div>

          <div className="max-w-sm">
            <FieldLabel htmlFor="set-name">Display Name</FieldLabel>
            <Input
              id="set-name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your name"
            />
          </div>

          <div className="flex justify-end pt-2 border-t border-[var(--border-subtle)]">
            <Button type="submit" variant="primary" loading={savingGeneral}>
              <Save className="h-4 w-4" />
              Save Preferences
            </Button>
          </div>
        </form>
      </Card>

      {/* Banking Exam Subject Manager */}
      <Card className="p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Banking Exam Subjects & Allocations
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Subject targets sum to <strong className="font-mono text-[#D9A65B]">{allocatedSubjectHours.toFixed(1)}h</strong> (configurable independently of daily target).
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={openNewSubject}>
            <Plus className="h-4 w-4" />
            Add Subject
          </Button>
        </div>

        <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-[5px]">
          {subjects.map((sub) => (
            <div
              key={sub.id}
              className={`px-4 py-3 flex items-center justify-between gap-3 ${
                sub.archived ? 'opacity-55 bg-[var(--bg-input)]' : ''
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="h-3 w-3 rounded-[2px] shrink-0"
                  style={{ backgroundColor: sub.color }}
                />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[var(--text-primary)] truncate flex items-center gap-2">
                    {sub.name}
                    {sub.archived && <Badge tone="neutral">Archived</Badge>}
                  </div>
                  <div className="text-xs font-mono text-[var(--text-muted)]">
                    Target: {(sub.dailyTargetMinutes / 60).toFixed(1)}h / day ({sub.dailyTargetMinutes}m)
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <Button variant="ghost" size="sm" onClick={() => openEditSubject(sub)} aria-label="Edit subject">
                  <Edit3 className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleToggleArchive(sub)}
                  title={sub.archived ? 'Restore subject' : 'Archive subject'}
                >
                  {sub.archived ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Backup & Export */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="p-6 space-y-4">
          <SectionTitle>JSON Full Backup & Restore</SectionTitle>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Export every study session, daily summary, subject, schedule, review, achievement, distraction, and XP transaction as a portable JSON file. Restoring validates the entire schema before writing anything.
          </p>
          <div className="flex flex-wrap gap-2.5">
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                exportJsonBackup(buildBackupSnapshot());
                pushToast({ title: 'JSON backup downloaded', tone: 'success' });
              }}
            >
              <Download className="h-4 w-4" />
              Export JSON Backup
            </Button>
            <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
              <Upload className="h-4 w-4" />
              Restore from JSON
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={handleBackupFileSelected}
            />
          </div>
        </Card>

        <Card className="p-6 space-y-4">
          <SectionTitle>CSV Data Exports</SectionTitle>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Download spreadsheet-ready reports for personal analysis or archival.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => exportSessionsCsv(sessions, subjects, settings.timezone)}
            >
              <Download className="h-3.5 w-3.5" /> Sessions CSV
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => exportDailyStatsCsv(Object.values(dailyStatsMap))}
            >
              <Download className="h-3.5 w-3.5" /> Daily CSV
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => exportSubjectStatsCsv(subjects, sessions)}
            >
              <Download className="h-3.5 w-3.5" /> Subjects CSV
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => exportDistractionsCsv(distractions, settings.timezone)}
            >
              <Download className="h-3.5 w-3.5" /> Distractions CSV
            </Button>
          </div>
        </Card>
      </div>

      {/* Account Session */}
      <Card className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Authenticated Account
          </div>
          <div className="text-sm font-medium text-[var(--text-primary)] mt-1">
            {user?.email}
          </div>
          <div className="text-[11px] font-mono text-[var(--text-muted)] mt-0.5">
            UID: {user?.uid}
          </div>
        </div>
        <Button variant="danger" size="sm" onClick={logout}>
          <LogOut className="h-4 w-4" />
          Sign Out
        </Button>
      </Card>

      {/* Subject Editor Modal */}
      <Modal
        open={subjectModalOpen}
        onClose={() => setSubjectModalOpen(false)}
        title={editingSubject ? 'Edit Subject' : 'Add Subject'}
      >
        <form onSubmit={handleSaveSubject} className="space-y-4">
          <div>
            <FieldLabel htmlFor="sub-name">Subject Name</FieldLabel>
            <Input
              id="sub-name"
              value={subName}
              onChange={(e) => setSubName(e.target.value)}
              placeholder="e.g., Descriptive Writing"
              maxLength={80}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="sub-short">Short Label</FieldLabel>
              <Input
                id="sub-short"
                value={subShort}
                onChange={(e) => setSubShort(e.target.value)}
                placeholder="e.g., Descriptive"
                maxLength={16}
              />
            </div>
            <div>
              <FieldLabel htmlFor="sub-mins">Daily Target (Minutes)</FieldLabel>
              <Input
                id="sub-mins"
                type="number"
                min={0}
                max={720}
                value={subTargetMin}
                onChange={(e) => setSubTargetMin(e.target.value)}
                required
              />
            </div>
          </div>
          <div>
            <FieldLabel>Color Marker</FieldLabel>
            <div className="flex flex-wrap gap-2">
              {SUBJECT_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setSubColor(hex)}
                  aria-label={`Select color ${hex}`}
                  className={`h-7 w-7 rounded-[4px] border-2 cursor-pointer ${
                    subColor === hex ? 'border-[#F3F0E9]' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button type="button" variant="ghost" onClick={() => setSubjectModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Save Subject
            </Button>
          </div>
        </form>
      </Modal>

      {/* Restore Backup Confirmation Modal */}
      <Modal
        open={Boolean(pendingBackup)}
        onClose={() => setPendingBackup(null)}
        title="Confirm Backup Restore"
        subtitle="Review validated backup contents before writing to Firestore."
      >
        {pendingBackup && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[4px]">
                Sessions: <strong className="font-mono">{pendingBackup.sessions.length}</strong>
              </div>
              <div className="p-2.5 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[4px]">
                Subjects: <strong className="font-mono">{pendingBackup.subjects.length}</strong>
              </div>
              <div className="p-2.5 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[4px]">
                Daily Records: <strong className="font-mono">{pendingBackup.dailyStats.length}</strong>
              </div>
              <div className="p-2.5 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[4px]">
                XP Ledger: <strong className="font-mono">{pendingBackup.rewardTransactions.length}</strong>
              </div>
            </div>
            <p className="text-xs text-[#DEB173]">
              Records with matching IDs will be merged/updated under your authenticated UID. Export a fresh backup first if you want a rollback point.
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <Button variant="ghost" onClick={() => setPendingBackup(null)}>
                Cancel
              </Button>
              <Button variant="primary" loading={restoring} onClick={handleConfirmRestore}>
                Confirm & Restore
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
