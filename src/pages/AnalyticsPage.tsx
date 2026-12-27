import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Flame,
  Target,
  TrendingUp,
  AlertOctagon,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  Badge,
  Card,
  EmptyState,
  PageHeader,
  ProgressBar,
  SectionTitle,
} from '../components/ui/Primitives';
import {
  DailyHoursBarChart,
  DistractionTrendBarChart,
  MonthlyTrendLineChart,
  SubjectComparisonBarChart,
} from '../components/charts/StudyCharts';
import {
  computeMonthlyAnalytics,
  getTopDistractionCategory,
} from '../lib/analyticsEngine';
import {
  addDaysToDateKey,
  formatDurationHM,
  formatDurationHMS,
  formatWeekdayShort,
  getMonthKey,
  getWeekDateKeys,
} from '../lib/dateUtils';

type TabKey = 'daily' | 'weekly' | 'monthly' | 'subjects';

export const AnalyticsPage: React.FC = () => {
  const {
    todayKey,
    todayStats,
    settings,
    subjects,
    sessions,
    dailyStatsMap,
    distractions,
    streaks,
    weeklyChallenges,
  } = useApp();

  const [tab, setTab] = useState<TabKey>('weekly');
  const [selectedMonth, setSelectedMonth] = useState(() => getMonthKey(todayKey));

  const targetHours = settings.dailyTargetMinutes / 60;
  const completedSessions = useMemo(
    () => sessions.filter((s) => s.status === 'completed' && s.focusedSeconds > 0),
    [sessions]
  );

  // Weekly metrics + comparison with previous week
  const weekKeys = useMemo(() => getWeekDateKeys(todayKey), [todayKey]);
  const prevWeekKeys = useMemo(() => weekKeys.map((k) => addDaysToDateKey(k, -7)), [weekKeys]);

  const weeklyStats = useMemo(() => {
    const chartData = weekKeys.map((k) => {
      const st = dailyStatsMap[k];
      const hrs = st ? Math.round((st.focusedSeconds / 3600) * 100) / 100 : 0;
      const tHrs = st ? st.targetMinutes / 60 : targetHours;
      return { label: formatWeekdayShort(k), hours: hrs, target: tHrs };
    });
    const totalHours = chartData.reduce((s, d) => s + d.hours, 0);
    const prevTotalHours = prevWeekKeys.reduce(
      (s, k) => s + (dailyStatsMap[k]?.focusedSeconds ?? 0) / 3600,
      0
    );
    const elapsedDays = Math.max(1, weekKeys.filter((k) => k <= todayKey).length);
    const avgDailyHours = totalHours / elapsedDays;
    const diffHours = totalHours - prevTotalHours;

    const distractionChart = weekKeys.map((k) => ({
      label: formatWeekdayShort(k),
      count: distractions.filter((d) => d.dateKey === k).length,
    }));
    const weekDistractions = distractions.filter((d) => weekKeys.includes(d.dateKey));
    const topDistraction = getTopDistractionCategory(weekDistractions);

    return {
      chartData,
      totalHours: Math.round(totalHours * 10) / 10,
      prevTotalHours: Math.round(prevTotalHours * 10) / 10,
      avgDailyHours: Math.round(avgDailyHours * 10) / 10,
      diffHours: Math.round(diffHours * 10) / 10,
      distractionChart,
      weekDistractionsCount: weekDistractions.length,
      topDistraction,
    };
  }, [weekKeys, prevWeekKeys, dailyStatsMap, targetHours, todayKey, distractions]);

  // Monthly summary
  const monthly = useMemo(
    () =>
      computeMonthlyAnalytics(
        selectedMonth,
        todayKey,
        dailyStatsMap,
        sessions,
        settings.dailyTargetMinutes
      ),
    [selectedMonth, todayKey, dailyStatsMap, sessions, settings.dailyTargetMinutes]
  );

  // Subject analytics (total, weekly, monthly, planned vs actual)
  const subjectAnalytics = useMemo(() => {
    const monthPrefix = selectedMonth;
    return subjects.map((sub) => {
      let totalSecs = 0;
      let weekSecs = 0;
      let monthSecs = 0;
      let todaySecs = todayStats.subjectSeconds[sub.id] ?? 0;

      for (const [dk, st] of Object.entries(dailyStatsMap)) {
        const s = st.subjectSeconds[sub.id] ?? 0;
        if (s <= 0) continue;
        totalSecs += s;
        if (weekKeys.includes(dk)) weekSecs += s;
        if (dk.startsWith(monthPrefix)) monthSecs += s;
      }

      return {
        id: sub.id,
        name: sub.shortName || sub.name,
        fullName: sub.name,
        color: sub.color,
        archived: sub.archived,
        plannedDailyHours: Math.round((sub.dailyTargetMinutes / 60) * 10) / 10,
        todayHours: Math.round((todaySecs / 3600) * 100) / 100,
        weekHours: Math.round((weekSecs / 3600) * 10) / 10,
        monthHours: Math.round((monthSecs / 3600) * 10) / 10,
        totalHours: Math.round((totalSecs / 3600) * 10) / 10,
      };
    });
  }, [subjects, dailyStatsMap, todayStats, weekKeys, selectedMonth]);

  const noDataYet = completedSessions.length === 0 && distractions.length === 0;

  return (
    <div className="space-y-6 animate-sf-fade-in">
      <PageHeader
        title="Analytics"
        subtitle="Calculated purely from verified stored records — zero fabricated data."
        actions={
          <div className="flex p-1 bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] rounded-[5px] gap-1">
            {(['daily', 'weekly', 'monthly', 'subjects'] as TabKey[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`px-3 py-1.5 text-xs font-medium capitalize rounded-[4px] cursor-pointer transition-colors ${
                  tab === t
                    ? 'bg-[var(--bg-panel)] text-[#D9A65B] border border-[var(--border-strong)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        }
      />

      {/* Top Accountability KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-4">
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] uppercase tracking-wider">
            <Flame className="h-3.5 w-3.5 text-[#D9A65B]" /> Study Streak
          </div>
          <div className="text-2xl font-mono font-bold tabular-nums mt-1">
            {streaks.currentStudyStreak}d
          </div>
          <div className="text-[11px] text-[var(--text-muted)]">
            Longest: {streaks.longestStudyStreak}d
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] uppercase tracking-wider">
            <Target className="h-3.5 w-3.5 text-[#5F9A76]" /> Target Streak
          </div>
          <div className="text-2xl font-mono font-bold tabular-nums mt-1">
            {streaks.currentTargetStreak}d
          </div>
          <div className="text-[11px] text-[var(--text-muted)]">
            Longest: {streaks.longestTargetStreak}d
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] text-[var(--text-muted)] uppercase tracking-wider">
            Achieved / Missed / Inactive
          </div>
          <div className="text-2xl font-mono font-bold tabular-nums mt-1">
            <span className="text-[#8AC4A0]">{streaks.totalAchievedDays}</span>
            <span className="text-[var(--text-muted)] text-base mx-1">/</span>
            <span className="text-[#DEB173]">{streaks.totalMissedDays}</span>
            <span className="text-[var(--text-muted)] text-base mx-1">/</span>
            <span className="text-[#E09A9A]">{streaks.totalInactiveDays}</span>
          </div>
          <div className="text-[11px] text-[var(--text-muted)]">Lifetime calendar days</div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] uppercase tracking-wider">
            <TrendingUp className="h-3.5 w-3.5 text-[#D9A65B]" /> Weekly Rate
          </div>
          <div className="text-2xl font-mono font-bold tabular-nums text-[#D9A65B] mt-1">
            {streaks.weeklyTargetRate}%
          </div>
          <div className="text-[11px] text-[var(--text-muted)]">Target achievement</div>
        </Card>
      </div>

      {noDataYet ? (
        <Card className="p-6">
          <EmptyState
            icon={<BarChart3 className="h-8 w-8" />}
            title="No verified study records yet"
            description="Complete your first session using the Focus Timer (or log a distraction). Your daily, weekly, monthly, and subject analytics will populate automatically from real Firestore records."
          />
        </Card>
      ) : (
        <>
          {tab === 'daily' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <Card className="lg:col-span-5 p-5 space-y-4">
                <SectionTitle>Today's Breakdown ({todayKey})</SectionTitle>
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[5px]">
                    <div className="text-[10px] uppercase text-[var(--text-muted)]">Focused</div>
                    <div className="text-lg font-mono font-semibold tabular-nums text-[#D9A65B]">
                      {formatDurationHMS(todayStats.focusedSeconds)}
                    </div>
                  </div>
                  <div className="p-3 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[5px]">
                    <div className="text-[10px] uppercase text-[var(--text-muted)]">Completion</div>
                    <div className="text-lg font-mono font-semibold tabular-nums">
                      {Math.round((todayStats.focusedSeconds / Math.max(1, settings.dailyTargetMinutes * 60)) * 1000) / 10}%
                    </div>
                  </div>
                  <div className="p-3 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[5px]">
                    <div className="text-[10px] uppercase text-[var(--text-muted)]">Sessions</div>
                    <div className="text-lg font-mono font-semibold tabular-nums">
                      {todayStats.sessionCount}
                    </div>
                  </div>
                  <div className="p-3 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[5px]">
                    <div className="text-[10px] uppercase text-[var(--text-muted)]">Distractions</div>
                    <div className="text-lg font-mono font-semibold tabular-nums text-[#E09A9A]">
                      {todayStats.distractionCount}
                    </div>
                  </div>
                </div>
                <Badge
                  tone={
                    todayStats.status === 'achieved'
                      ? 'success'
                      : todayStats.status === 'missed'
                        ? 'danger'
                        : 'neutral'
                  }
                >
                  {todayStats.status === 'achieved'
                    ? 'Target Achieved'
                    : todayStats.status === 'missed'
                      ? 'Target Missed'
                      : 'No Study Recorded'}
                </Badge>
              </Card>

              <Card className="lg:col-span-7 p-5">
                <SectionTitle>Today: Planned vs Actual by Subject (Hours)</SectionTitle>
                <SubjectComparisonBarChart
                  data={subjectAnalytics
                    .filter((s) => !s.archived || s.todayHours > 0)
                    .map((s) => ({
                      name: s.name,
                      planned: s.plannedDailyHours,
                      actual: s.todayHours,
                      color: s.color,
                    }))}
                />
              </Card>
            </div>
          )}

          {tab === 'weekly' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <Card className="lg:col-span-8 p-5">
                  <SectionTitle
                    right={
                      <span className="text-xs font-mono text-[#D9A65B]">
                        Dashed line = {targetHours}h target
                      </span>
                    }
                  >
                    Weekly Study Hours
                  </SectionTitle>
                  <DailyHoursBarChart data={weeklyStats.chartData} targetHours={targetHours} />
                </Card>

                <Card className="lg:col-span-4 p-5 space-y-3">
                  <SectionTitle>Weekly Summary</SectionTitle>
                  <div className="p-3 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[5px] flex items-center justify-between">
                    <span className="text-xs text-[var(--text-secondary)]">Total Weekly Hours</span>
                    <span className="text-base font-mono font-bold tabular-nums text-[#D9A65B]">
                      {weeklyStats.totalHours}h
                    </span>
                  </div>
                  <div className="p-3 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[5px] flex items-center justify-between">
                    <span className="text-xs text-[var(--text-secondary)]">Daily Average</span>
                    <span className="text-base font-mono font-semibold tabular-nums">
                      {weeklyStats.avgDailyHours}h
                    </span>
                  </div>
                  <div className="p-3 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[5px] flex items-center justify-between">
                    <span className="text-xs text-[var(--text-secondary)]">vs Last Week</span>
                    <span
                      className={`text-base font-mono font-semibold tabular-nums ${
                        weeklyStats.diffHours >= 0 ? 'text-[#8AC4A0]' : 'text-[#E09A9A]'
                      }`}
                    >
                      {weeklyStats.diffHours >= 0 ? '+' : ''}
                      {weeklyStats.diffHours}h
                    </span>
                  </div>
                  <div className="p-3 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[5px] flex items-center justify-between">
                    <span className="text-xs text-[var(--text-secondary)]">Previous Week</span>
                    <span className="text-sm font-mono tabular-nums text-[var(--text-secondary)]">
                      {weeklyStats.prevTotalHours}h
                    </span>
                  </div>
                </Card>
              </div>

              {/* Distraction Trends */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <Card className="lg:col-span-7 p-5">
                  <SectionTitle
                    right={
                      <span className="text-xs text-[var(--text-muted)]">
                        {weeklyStats.weekDistractionsCount} logged this week
                      </span>
                    }
                  >
                    Weekly Distraction Trend
                  </SectionTitle>
                  <DistractionTrendBarChart data={weeklyStats.distractionChart} />
                </Card>
                <Card className="lg:col-span-5 p-5 space-y-3">
                  <SectionTitle>Distraction Insight</SectionTitle>
                  {weeklyStats.topDistraction ? (
                    <div className="p-4 bg-[#362222] border border-[#7D4040] rounded-[6px] flex items-start gap-3">
                      <AlertOctagon className="h-5 w-5 text-[#E09A9A] shrink-0 mt-0.5" />
                      <div>
                        <div className="text-[11px] uppercase tracking-wider text-[#E09A9A]">
                          Most Frequent Distraction
                        </div>
                        <div className="text-base font-semibold text-[#F3F0E9] mt-0.5">
                          {weeklyStats.topDistraction.category}
                        </div>
                        <div className="text-xs text-[#A7A9AF] mt-1">
                          Occurred {weeklyStats.topDistraction.count} time
                          {weeklyStats.topDistraction.count === 1 ? '' : 's'} this week.
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-[var(--text-muted)]">
                      No distractions recorded this week. Keep logging honestly when interruptions occur.
                    </p>
                  )}
                </Card>
              </div>
            </div>
          )}

          {tab === 'monthly' && (
            <div className="space-y-5">
              <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="text-sm font-semibold text-[var(--text-primary)]">
                  Monthly Performance Trend
                </div>
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="bg-[var(--bg-input)] border border-[var(--border-strong)] rounded-[4px] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#D9A65B]"
                />
              </Card>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <Card className="p-3.5">
                  <div className="text-[10px] uppercase text-[var(--text-muted)]">Total Hours</div>
                  <div className="text-xl font-mono font-bold text-[#D9A65B] mt-0.5">{monthly.totalHours}h</div>
                </Card>
                <Card className="p-3.5">
                  <div className="text-[10px] uppercase text-[var(--text-muted)]">Daily Avg</div>
                  <div className="text-xl font-mono font-bold mt-0.5">{monthly.averageDailyHours}h</div>
                </Card>
                <Card className="p-3.5">
                  <div className="text-[10px] uppercase text-[var(--text-muted)]">Best Day</div>
                  <div className="text-xl font-mono font-bold mt-0.5">{monthly.bestDayHours}h</div>
                  <div className="text-[10px] text-[var(--text-muted)]">{monthly.bestDayKey ?? '—'}</div>
                </Card>
                <Card className="p-3.5">
                  <div className="text-[10px] uppercase text-[var(--text-muted)]">Longest Session</div>
                  <div className="text-xl font-mono font-bold mt-0.5">
                    {formatDurationHM(monthly.longestSessionSeconds)}
                  </div>
                </Card>
                <Card className="p-3.5">
                  <div className="text-[10px] uppercase text-[var(--text-muted)]">Achieved</div>
                  <div className="text-xl font-mono font-bold text-[#8AC4A0] mt-0.5">{monthly.achievedDays}d</div>
                </Card>
                <Card className="p-3.5">
                  <div className="text-[10px] uppercase text-[var(--text-muted)]">Missed</div>
                  <div className="text-xl font-mono font-bold text-[#E09A9A] mt-0.5">{monthly.missedDays}d</div>
                </Card>
              </div>

              <Card className="p-5">
                <SectionTitle>Daily Hours — {selectedMonth}</SectionTitle>
                <MonthlyTrendLineChart data={monthly.days} targetHours={targetHours} height={260} />
              </Card>
            </div>
          )}

          {tab === 'subjects' && (
            <Card className="p-5 overflow-hidden">
              <SectionTitle>Subject-Wise Preparation Matrix</SectionTitle>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                      <th className="py-2.5 pr-4">Subject</th>
                      <th className="py-2.5 px-3 text-right">Daily Target</th>
                      <th className="py-2.5 px-3 text-right">Today</th>
                      <th className="py-2.5 px-3 text-right">This Week</th>
                      <th className="py-2.5 px-3 text-right">{selectedMonth}</th>
                      <th className="py-2.5 pl-3 text-right">All-Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {subjectAnalytics.map((row) => (
                      <tr key={row.id} className="hover:bg-[var(--bg-elevated)]/40">
                        <td className="py-3 pr-4 font-medium text-[var(--text-primary)] whitespace-nowrap">
                          <span className="inline-flex items-center gap-2">
                            <span className="h-2.5 w-2.5 rounded-[2px]" style={{ backgroundColor: row.color }} />
                            {row.fullName}
                            {row.archived && <Badge tone="neutral">Archived</Badge>}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                          {row.plannedDailyHours}h
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-[#D9A65B]">
                          {row.todayHours.toFixed(2)}h
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">
                          {row.weekHours.toFixed(1)}h
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">
                          {row.monthHours.toFixed(1)}h
                        </td>
                        <td className="py-3 pl-3 text-right font-mono tabular-nums font-semibold">
                          {row.totalHours.toFixed(1)}h
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}

      {/* Personal Weekly Challenges */}
      <div className="space-y-3 pt-2">
        <SectionTitle
          right={
            <span className="text-[11px] text-[var(--text-muted)] flex items-center gap-1">
              <Clock className="h-3 w-3" /> Private personal targets
            </span>
          }
        >
          Weekly Personal Challenges
        </SectionTitle>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {weeklyChallenges.map((ch) => {
            const isDistraction = ch.challengeKey === 'reduce_distractions';
            const pct = isDistraction
              ? ch.currentValue <= ch.targetValue
                ? 100
                : Math.max(0, 100 - ((ch.currentValue - ch.targetValue) / Math.max(1, ch.targetValue)) * 100)
              : Math.min(100, (ch.currentValue / Math.max(1, ch.targetValue)) * 100);
            const tone =
              ch.status === 'completed' ? 'success' : ch.status === 'missed' ? 'danger' : 'gold';
            return (
              <Card key={ch.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">{ch.title}</h3>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">{ch.description}</p>
                  </div>
                  <Badge tone={tone}>
                    {ch.status === 'completed' && <CheckCircle2 className="h-3 w-3" />}
                    {ch.status}
                  </Badge>
                </div>
                <ProgressBar
                  value={pct}
                  color={ch.status === 'completed' ? '#5F9A76' : ch.status === 'missed' ? '#B85C5C' : '#D9A65B'}
                  height="sm"
                />
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                  <span>
                    {ch.currentValue} / {ch.targetValue} {ch.unit}
                  </span>
                  <span className="text-[#D9A65B]">+{ch.xpReward} XP</span>
                </div>
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
};
