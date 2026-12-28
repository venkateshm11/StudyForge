import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Play,
  ArrowRight,
  Flame,
  Target,
  Trophy,
  Award,
  Clock,
  AlertOctagon,
  ClipboardCheck,
  Gift,
  BookOpen,
  CalendarDays,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ProgressBar,
  ProgressRing,
  SectionTitle,
} from '../components/ui/Primitives';
import {
  diffDateKeys,
  formatDurationHM,
  formatDurationHMS,
  formatMinutesTo12h,
  formatReadableDate,
  formatShortDate,
  formatTimeFromMs,
  formatWeekdayShort,
  getGreeting,
  getWeekDateKeys,
} from '../lib/dateUtils';
import {
  DISCIPLINE_MESSAGES,
  MISSED_TARGET_MESSAGE,
} from '../lib/constants';
import { getActiveTimerFocusedSeconds } from '../lib/timerEngine';

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    profile,
    todayKey,
    todayStats,
    settings,
    activeTimer,
    activeSubjects,
    subjects,
    sessions,
    schedules,
    dailyStatsMap,
    streaks,
    levelProgress,
    xpBalances,
    achievements,
    rewardSettings,
    exams,
    setDistractionModalOpen,
    setReviewModalOpen,
    openMissionCelebration,
  } = useApp();

  const targetSecs = settings.dailyTargetMinutes * 60;
  const completedSecs = todayStats.focusedSeconds;
  const remainingSecs = Math.max(0, targetSecs - completedSecs);
  const completionPct = Math.round((completedSecs / Math.max(1, targetSecs)) * 1000) / 10;
  const displayPct = Math.min(100, completionPct);
  const targetAchieved = completedSecs >= targetSecs;

  const liveActiveSecs = activeTimer ? getActiveTimerFocusedSeconds(activeTimer) : 0;

  // Daily deterministic motivation line based on date
  const dailyMessage = useMemo(() => {
    const hash = todayKey.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
    return DISCIPLINE_MESSAGES[hash % DISCIPLINE_MESSAGES.length];
  }, [todayKey]);

  // Weekly progress summary (Mon..Sun)
  const weekKeys = useMemo(() => getWeekDateKeys(todayKey), [todayKey]);
  const weeklySummary = useMemo(() => {
    const totalSecs = weekKeys.reduce((s, k) => s + (dailyStatsMap[k]?.focusedSeconds ?? 0), 0);
    const achievedDays = weekKeys.filter((k) => dailyStatsMap[k]?.status === 'achieved').length;
    return { totalSecs, achievedDays };
  }, [weekKeys, dailyStatsMap]);

  // Personal records
  const personalRecords = useMemo(() => {
    const completed = sessions.filter((s) => s.status === 'completed');
    const longestSession = completed.reduce((max, s) => Math.max(max, s.focusedSeconds), 0);
    const totalHours = completed.reduce((sum, s) => sum + s.focusedSeconds, 0) / 3600;
    const bestDay = Object.values(dailyStatsMap).reduce(
      (max, d) => Math.max(max, d.focusedSeconds),
      0
    );
    return { longestSession, totalHours, bestDay };
  }, [sessions, dailyStatsMap]);

  // Today's scheduled sessions
  const todayBlocks = useMemo(
    () =>
      schedules
        .filter((b) => b.dateKey === todayKey && b.status !== 'rescheduled')
        .sort((a, b) => a.startMinutes - b.startMinutes),
    [schedules, todayKey]
  );

  // Recent sessions (last 5)
  const recentSessions = useMemo(
    () => sessions.filter((s) => s.status === 'completed').slice(0, 5),
    [sessions]
  );

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);
  const chestUnclaimed = targetAchieved && !rewardSettings.claimedChestDates.includes(todayKey);

  const upcomingExams = useMemo(
    () =>
      exams
        .filter((e) => e.examDate >= todayKey)
        .sort((a, b) => a.examDate.localeCompare(b.examDate))
        .slice(0, 4),
    [exams, todayKey]
  );
  const nearestExam = upcomingExams[0] ?? null;
  const nearestDaysLeft = nearestExam ? diffDateKeys(todayKey, nearestExam.examDate) : null;

  return (
    <div className="space-y-6 animate-sf-fade-in">
      {/* Top Greeting & Primary Action */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[var(--border-subtle)]">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-[#D9A65B]">
            {formatReadableDate(todayKey)} · Strict Discipline Mode
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)] mt-1">
            {getGreeting(settings.timezone)}
            {profile?.displayName ? `, ${profile.displayName}` : ''}
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">{dailyMessage}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Button
            variant="outline"
            size="md"
            onClick={() => setDistractionModalOpen(true)}
          >
            <AlertOctagon className="h-4 w-4 text-[#DEB173]" />
            Log Distraction
          </Button>
          <Button
            variant="outline"
            size="md"
            onClick={() => setReviewModalOpen(true)}
          >
            <ClipboardCheck className="h-4 w-4" />
            Daily Review
          </Button>
          <Button
            variant="primary"
            size="lg"
            onClick={() => navigate('/timer')}
            className="min-w-[190px]"
          >
            <Play className="h-4 w-4 fill-current" />
            {activeTimer ? 'CONTINUE SESSION' : 'START STUDYING'}
          </Button>
        </div>
      </div>

      {/* Daily Exam Countdown Banner — keeps upcoming deadlines top of mind every day */}
      {nearestExam && nearestDaysLeft !== null ? (
        <Card
          accent
          className={`p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
            nearestDaysLeft <= 7 ? 'bg-[#362222] border-[#B85C5C]' : 'bg-[var(--bg-panel)]'
          }`}
        >
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <div
              className={`h-11 w-11 rounded-[6px] border flex flex-col items-center justify-center shrink-0 ${
                nearestDaysLeft <= 7
                  ? 'bg-[#191B20] border-[#B85C5C] text-[#E09A9A]'
                  : 'bg-[#3B3124] border-[#D9A65B] text-[#D9A65B]'
              }`}
            >
              <span className="text-sm font-mono font-bold tabular-nums leading-none">
                {nearestDaysLeft === 0 ? 'NOW' : `${nearestDaysLeft}d`}
              </span>
              <span className="text-[9px] uppercase tracking-wider mt-0.5">
                {nearestDaysLeft === 0 ? 'today' : 'left'}
              </span>
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#D9A65B]">
                  Next Exam Countdown
                </span>
                <Badge tone={nearestDaysLeft <= 7 ? 'danger' : 'gold'}>
                  {nearestExam.stage}
                </Badge>
              </div>
              <div className="text-sm sm:text-base font-semibold text-[var(--text-primary)] truncate mt-0.5">
                {nearestExam.name} — {formatShortDate(nearestExam.examDate)}
              </div>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                {nearestDaysLeft === 0
                  ? 'Exam day is here. Trust your preparation.'
                  : nearestDaysLeft === 1
                    ? 'Tomorrow is the exam. Protect sleep and revise key notes.'
                    : `${Math.round(nearestDaysLeft * (settings.dailyTargetMinutes / 60))} focused hours available before exam day. Make today count.`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {upcomingExams.slice(1, 4).map((ex) => {
              const dl = diffDateKeys(todayKey, ex.examDate);
              return (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => navigate('/exams')}
                  className="px-2.5 py-1.5 bg-[var(--bg-input)] border border-[var(--border-subtle)] hover:border-[#D9A65B] rounded-[5px] text-left cursor-pointer transition-colors"
                >
                  <div className="text-[10px] text-[var(--text-muted)] truncate max-w-[100px]">
                    {ex.name}
                  </div>
                  <div className="text-xs font-mono font-semibold tabular-nums text-[#D9A65B]">
                    {dl === 0 ? 'TODAY' : `${dl}d left`}
                  </div>
                </button>
              );
            })}
            <Button variant="secondary" size="sm" onClick={() => navigate('/exams')}>
              <CalendarDays className="h-3.5 w-3.5 text-[#D9A65B]" />
              Calendar
            </Button>
          </div>
        </Card>
      ) : (
        <Card className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-[var(--text-secondary)]">
            <CalendarDays className="h-4 w-4 text-[#D9A65B] shrink-0" />
            <span>
              Add your upcoming banking exam dates to see a daily countdown right here for extra focus.
            </span>
          </div>
          <Button variant="secondary" size="sm" onClick={() => navigate('/exams')} className="shrink-0">
            Set Exam Dates
          </Button>
        </Card>
      )}

      {/* Claimable Golden Reward Chest Banner (only when daily 12h target achieved) */}
      {chestUnclaimed && (
        <Card accent className="p-4 bg-[#3B3124] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-[6px] bg-[#191B20] border border-[#D9A65B] flex items-center justify-center shrink-0">
              <Gift className="h-5 w-5 text-[#D9A65B]" />
            </div>
            <div>
              <div className="text-sm font-semibold text-[#F3F0E9]">
                Daily Mission Accomplished — Golden Chest Ready
              </div>
              <div className="text-xs text-[#D9A65B]">
                Open your deterministic reward summary for today's verified study hours.
              </div>
            </div>
          </div>
          <Button variant="primary" size="sm" onClick={() => openMissionCelebration(todayKey)}>
            Open Reward Chest
          </Button>
        </Card>
      )}

      {/* Main Daily Mission Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card
          accent={targetAchieved}
          className="lg:col-span-8 p-5 sm:p-6 flex flex-col sm:flex-row items-center gap-6"
        >
          <ProgressRing
            percent={displayPct}
            size={184}
            strokeWidth={12}
            color={targetAchieved ? '#5F9A76' : '#D9A65B'}
          >
            <span className="text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
              Completion
            </span>
            <span className="text-3xl font-mono font-bold tabular-nums text-[var(--text-primary)] mt-0.5">
              {completionPct.toFixed(1)}%
            </span>
            <Badge
              tone={targetAchieved ? 'success' : completedSecs > 0 ? 'warning' : 'neutral'}
              className="mt-2"
            >
              {targetAchieved ? 'Achieved' : completedSecs > 0 ? 'In Progress' : 'Pending'}
            </Badge>
          </ProgressRing>

          <div className="flex-1 w-full space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#D9A65B]">
                Daily Mission
              </span>
              {activeTimer && (
                <Badge tone="gold">
                  Live +{formatDurationHMS(liveActiveSecs)}
                </Badge>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[5px]">
                <div className="text-[11px] text-[var(--text-muted)]">Target</div>
                <div className="text-lg font-mono font-semibold tabular-nums text-[var(--text-primary)] mt-0.5">
                  {formatDurationHMS(targetSecs)}
                </div>
              </div>
              <div className="p-3 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[5px]">
                <div className="text-[11px] text-[var(--text-muted)]">Studied</div>
                <div className="text-lg font-mono font-semibold tabular-nums text-[#D9A65B] mt-0.5">
                  {formatDurationHMS(completedSecs)}
                </div>
              </div>
              <div className="p-3 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[5px]">
                <div className="text-[11px] text-[var(--text-muted)]">Remaining</div>
                <div className="text-lg font-mono font-semibold tabular-nums text-[var(--text-primary)] mt-0.5">
                  {formatDurationHMS(remainingSecs)}
                </div>
              </div>
            </div>

            <ProgressBar
              value={displayPct}
              color={targetAchieved ? '#5F9A76' : '#D9A65B'}
              height="md"
              label="Daily target completion"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
              <span>
                {todayStats.sessionCount} session{todayStats.sessionCount === 1 ? '' : 's'} ·{' '}
                {todayStats.distractionCount} distraction{todayStats.distractionCount === 1 ? '' : 's'} today
              </span>
              {!targetAchieved && todayStats.status === 'missed' && (
                <span className="text-[#E09A9A]">{MISSED_TARGET_MESSAGE}</span>
              )}
              {targetAchieved && (
                <span className="text-[#8AC4A0] font-medium">
                  Full target reached. Protect your recovery and sleep.
                </span>
              )}
            </div>
          </div>
        </Card>

        {/* Accountability & XP Level Side Card */}
        <Card className="lg:col-span-4 p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <SectionTitle>Streaks & Rank</SectionTitle>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[5px]">
                <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                  <Flame className="h-3.5 w-3.5 text-[#D9A65B]" />
                  Study Streak
                </div>
                <div className="text-2xl font-mono font-bold tabular-nums text-[var(--text-primary)] mt-1">
                  {streaks.currentStudyStreak}
                  <span className="text-xs font-sans font-normal text-[var(--text-muted)] ml-1">d</span>
                </div>
                <div className="text-[10px] text-[var(--text-muted)]">
                  Best: {streaks.longestStudyStreak}d
                </div>
              </div>
              <div className="p-3 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[5px]">
                <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                  <Target className="h-3.5 w-3.5 text-[#5F9A76]" />
                  Target Streak
                </div>
                <div className="text-2xl font-mono font-bold tabular-nums text-[var(--text-primary)] mt-1">
                  {streaks.currentTargetStreak}
                  <span className="text-xs font-sans font-normal text-[var(--text-muted)] ml-1">d</span>
                </div>
                <div className="text-[10px] text-[var(--text-muted)]">
                  Best: {streaks.longestTargetStreak}d
                </div>
              </div>
            </div>
          </div>

          {/* Level Progress */}
          <div className="p-3.5 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[5px] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                Lv {levelProgress.current.level} · {levelProgress.current.title}
              </span>
              <span className="text-xs font-mono tabular-nums text-[#D9A65B] font-semibold">
                {xpBalances.xpBalance} XP
              </span>
            </div>
            <ProgressBar value={levelProgress.percentToNext} height="sm" />
            <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)]">
              <span>Lifetime: {xpBalances.totalXpEarned} XP</span>
              <span>
                {levelProgress.next
                  ? `${levelProgress.xpRequiredForNext} to ${levelProgress.next.title}`
                  : 'Max Level'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('/rewards')}
            className="flex items-center justify-between px-3 py-2 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[#D9A65B] rounded-[5px] text-xs font-medium text-[var(--text-primary)] cursor-pointer transition-colors"
          >
            <span className="flex items-center gap-2">
              <Award className="h-3.5 w-3.5 text-[#D9A65B]" />
              {achievements.length} Achievements · Reward Shop
            </span>
            <ArrowRight className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
          </button>
        </Card>
      </div>

      {/* Middle Grid: Subject-Wise Progress & Today's Schedule */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-7 p-5">
          <SectionTitle
            right={
              <button
                type="button"
                onClick={() => navigate('/settings')}
                className="text-[11px] text-[#D9A65B] hover:underline cursor-pointer"
              >
                Edit Targets
              </button>
            }
          >
            Today's Subject-Wise Progress
          </SectionTitle>
          {activeSubjects.length === 0 ? (
            <EmptyState
              icon={<BookOpen className="h-6 w-6" />}
              title="No active subjects"
              description="Configure your banking exam subjects in Settings to begin tracking daily allocations."
            />
          ) : (
            <div className="space-y-3">
              {activeSubjects.map((sub) => {
                const doneSecs = todayStats.subjectSeconds[sub.id] ?? 0;
                const tgtSecs = sub.dailyTargetMinutes * 60;
                const pct = tgtSecs > 0 ? Math.min(100, (doneSecs / tgtSecs) * 100) : doneSecs > 0 ? 100 : 0;
                return (
                  <div key={sub.id} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex items-center gap-2 font-medium text-[var(--text-primary)] truncate">
                        <span
                          className="h-2.5 w-2.5 rounded-[2px] shrink-0"
                          style={{ backgroundColor: sub.color }}
                        />
                        {sub.name}
                      </span>
                      <span className="font-mono tabular-nums text-[var(--text-secondary)] shrink-0">
                        {formatDurationHM(doneSecs)}
                        {tgtSecs > 0 ? ` / ${formatDurationHM(tgtSecs)}` : ' (flexible)'}
                      </span>
                    </div>
                    <ProgressBar value={pct} color={sub.color} height="sm" />
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card className="lg:col-span-5 p-5">
          <SectionTitle
            right={
              <button
                type="button"
                onClick={() => navigate('/schedule')}
                className="text-[11px] text-[#D9A65B] hover:underline cursor-pointer"
              >
                Manage Timetable
              </button>
            }
          >
            Today's Scheduled Sessions
          </SectionTitle>
          {todayBlocks.length === 0 ? (
            <EmptyState
              icon={<Clock className="h-6 w-6" />}
              title="No blocks scheduled today"
              description="Create your banking exam timetable in Schedule to compare planned vs. actual hours."
              action={
                <Button variant="secondary" size="sm" onClick={() => navigate('/schedule')}>
                  Plan Today
                </Button>
              }
            />
          ) : (
            <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
              {todayBlocks.map((blk) => {
                const sub = subjectMap.get(blk.subjectId);
                const statusTone =
                  blk.status === 'completed'
                    ? 'success'
                    : blk.status === 'in_progress'
                      ? 'gold'
                      : blk.status === 'missed'
                        ? 'danger'
                        : 'neutral';
                return (
                  <div
                    key={blk.id}
                    className="flex items-center justify-between gap-2 p-2.5 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[5px]"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                        {blk.title}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] font-mono tabular-nums">
                        {formatMinutesTo12h(blk.startMinutes)} – {formatMinutesTo12h(blk.endMinutes)} ·{' '}
                        <span className="font-sans">{sub?.shortName ?? blk.subjectId}</span>
                      </div>
                    </div>
                    <Badge tone={statusTone}>{blk.status.replace('_', ' ')}</Badge>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {/* Bottom Grid: Weekly Summary, Recent Sessions & Personal Records */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Weekly Strip */}
        <Card className="lg:col-span-5 p-5">
          <SectionTitle
            right={
              <span className="text-xs font-mono tabular-nums text-[#D9A65B]">
                {formatDurationHM(weeklySummary.totalSecs)}
              </span>
            }
          >
            This Week's Consistency
          </SectionTitle>
          <div className="grid grid-cols-7 gap-1.5 mt-2">
            {weekKeys.map((dk) => {
              const st = dailyStatsMap[dk];
              const isToday = dk === todayKey;
              const hrs = st ? st.focusedSeconds / 3600 : 0;
              const pct = Math.min(100, (hrs / Math.max(1, settings.dailyTargetMinutes / 60)) * 100);
              const color =
                st?.status === 'achieved'
                  ? '#5F9A76'
                  : st?.status === 'missed'
                    ? '#D9A65B'
                    : '#353941';
              return (
                <div
                  key={dk}
                  className={`flex flex-col items-center p-2 rounded-[5px] border bg-[var(--bg-input)] ${
                    isToday ? 'border-[#D9A65B]' : 'border-[var(--border-subtle)]'
                  }`}
                >
                  <span className="text-[10px] text-[var(--text-muted)]">
                    {formatWeekdayShort(dk).slice(0, 2)}
                  </span>
                  <div className="w-full h-14 bg-[var(--bg-panel)] rounded-[2px] mt-1.5 flex items-end overflow-hidden">
                    <div
                      className="w-full transition-all duration-300"
                      style={{ height: `${Math.max(hrs > 0 ? 6 : 0, pct)}%`, backgroundColor: color }}
                    />
                  </div>
                  <span className="text-[10px] font-mono tabular-nums text-[var(--text-secondary)] mt-1">
                    {hrs.toFixed(1)}h
                  </span>
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] mt-3 pt-3 border-t border-[var(--border-subtle)]">
            <span>Target days: {weeklySummary.achievedDays} / 7</span>
            <span>Rate: {streaks.weeklyTargetRate}%</span>
          </div>
        </Card>

        {/* Recent Study Sessions */}
        <Card className="lg:col-span-4 p-5">
          <SectionTitle
            right={
              <button
                type="button"
                onClick={() => navigate('/history')}
                className="text-[11px] text-[#D9A65B] hover:underline cursor-pointer"
              >
                Full History
              </button>
            }
          >
            Recent Study Sessions
          </SectionTitle>
          {recentSessions.length === 0 ? (
            <EmptyState
              icon={<Clock className="h-6 w-6" />}
              title="No sessions yet"
              description="Complete your first verified study session with the Focus Timer."
            />
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {recentSessions.map((s) => {
                const sub = subjectMap.get(s.subjectId);
                return (
                  <div key={s.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                        {sub?.name ?? s.subjectId}
                        {s.topic ? ` — ${s.topic}` : ''}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {formatTimeFromMs(s.startTime, settings.timezone)} · {s.dateKeys[0]}
                      </div>
                    </div>
                    <span className="text-xs font-mono font-semibold tabular-nums text-[#D9A65B] shrink-0">
                      {formatDurationHMS(s.focusedSeconds)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Personal Records & Milestones */}
        <Card className="lg:col-span-3 p-5 flex flex-col justify-between gap-3">
          <div>
            <SectionTitle>Personal Records</SectionTitle>
            <div className="space-y-2.5">
              <div className="p-2.5 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[5px] flex items-center justify-between">
                <span className="text-xs text-[var(--text-secondary)]">Total Focused</span>
                <span className="text-xs font-mono font-semibold tabular-nums text-[#D9A65B]">
                  {personalRecords.totalHours.toFixed(1)}h
                </span>
              </div>
              <div className="p-2.5 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[5px] flex items-center justify-between">
                <span className="text-xs text-[var(--text-secondary)]">Best Day</span>
                <span className="text-xs font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                  {formatDurationHM(personalRecords.bestDay)}
                </span>
              </div>
              <div className="p-2.5 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[5px] flex items-center justify-between">
                <span className="text-xs text-[var(--text-secondary)]">Longest Session</span>
                <span className="text-xs font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                  {formatDurationHMS(personalRecords.longestSession)}
                </span>
              </div>
              <div className="p-2.5 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[5px] flex items-center justify-between">
                <span className="text-xs text-[var(--text-secondary)]">12h Days Won</span>
                <span className="text-xs font-mono font-semibold tabular-nums text-[#8AC4A0] flex items-center gap-1">
                  <Trophy className="h-3 w-3" />
                  {streaks.totalAchievedDays}
                </span>
              </div>
            </div>
          </div>
          <Button variant="secondary" size="sm" onClick={() => navigate('/analytics')} className="w-full">
            Open Analytics
          </Button>
        </Card>
      </div>
    </div>
  );
};
