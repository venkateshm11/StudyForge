import React from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Timer,
  CalendarClock,
  CalendarDays,
  BarChart3,
  History,
  Settings,
  Award,
  AlertOctagon,
  ClipboardCheck,
  Download,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SyncIndicator } from '../ui/SyncIndicator';
import { formatDurationHMS } from '../../lib/dateUtils';
import { getActiveTimerFocusedSeconds } from '../../lib/timerEngine';
import { APP_NAME, APP_TAGLINE } from '../../lib/constants';
import { cn } from '../ui/Primitives';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/timer', label: 'Focus Timer', icon: Timer },
  { to: '/schedule', label: 'Schedule', icon: CalendarClock },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/history', label: 'History', icon: History },
] as const;

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    activeTimer,
    levelProgress,
    xpBalances,
    setDistractionModalOpen,
    setReviewModalOpen,
    canInstallPwa,
    promptInstallPwa,
    todayStats,
    settings,
  } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [tick, setTick] = React.useState(0);

  React.useEffect(() => {
    if (!activeTimer || activeTimer.status !== 'running') return;
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [activeTimer]);

  void tick;
  const activeElapsed = activeTimer ? getActiveTimerFocusedSeconds(activeTimer) : 0;
  const targetSecs = settings.dailyTargetMinutes * 60;
  const todayPct = Math.min(100, Math.round((todayStats.focusedSeconds / Math.max(1, targetSecs)) * 1000) / 10);

  return (
    <div className="min-h-screen bg-[var(--bg-main)] text-[var(--text-primary)] flex">
      {/* Desktop Fixed Compact Left Sidebar */}
      <aside className="hidden lg:flex flex-col w-60 shrink-0 bg-[var(--bg-sidebar)] border-r border-[var(--border-subtle)] fixed inset-y-0 left-0 z-30">
        {/* Brand */}
        <div className="px-4 py-5 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-[4px] bg-[#191B20] border border-[#D9A65B] flex items-center justify-center shrink-0">
              <span className="font-mono font-bold text-[#D9A65B] text-base leading-none">F</span>
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-[0.14em] text-[var(--text-primary)]">
                {APP_NAME}
              </div>
              <div className="text-[10px] text-[var(--text-muted)] tracking-wide truncate">
                {APP_TAGLINE}
              </div>
            </div>
          </div>
        </div>

        {/* Active session quick banner */}
        {activeTimer && location.pathname !== '/timer' && (
          <button
            type="button"
            onClick={() => navigate('/timer')}
            className="mx-3 mt-3 px-3 py-2.5 bg-[#3B3124] border border-[#D9A65B] rounded-[6px] text-left cursor-pointer hover:bg-[#463A2A] transition-colors"
          >
            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[#D9A65B]">
              <span>{activeTimer.phase === 'break' ? 'Break' : activeTimer.status === 'paused' ? 'Paused' : 'Live Focus'}</span>
              <span className="font-mono tabular-nums">{formatDurationHMS(activeElapsed)}</span>
            </div>
            <div className="text-xs text-[#F3F0E9] mt-0.5 truncate">Continue session →</div>
          </button>
        )}

        {/* Primary 5 Navigation Sections */}
        <nav className="flex-1 px-2.5 py-4 space-y-1 overflow-y-auto" aria-label="Main navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 px-3 py-2.5 rounded-[5px] text-sm font-medium transition-colors border',
                  isActive
                    ? 'bg-[var(--bg-panel)] text-[#D9A65B] border-[var(--border-strong)]'
                    : 'text-[var(--text-secondary)] border-transparent hover:bg-[var(--bg-panel)]/60 hover:text-[var(--text-primary)]'
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}

          <div className="pt-4 mt-4 border-t border-[var(--border-subtle)] space-y-1">
            <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Accountability
            </div>
            <NavLink
              to="/exams"
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 px-3 py-2 rounded-[5px] text-sm font-medium transition-colors border',
                  isActive
                    ? 'bg-[var(--bg-panel)] text-[#D9A65B] border-[var(--border-strong)]'
                    : 'text-[var(--text-secondary)] border-transparent hover:bg-[var(--bg-panel)]/60 hover:text-[var(--text-primary)]'
                )
              }
            >
              <CalendarDays className="h-4 w-4 shrink-0" />
              <span>Exam Calendar</span>
            </NavLink>
            <NavLink
              to="/rewards"
              className={({ isActive }) =>
                cn(
                  'flex items-center justify-between px-3 py-2 rounded-[5px] text-sm font-medium transition-colors border',
                  isActive
                    ? 'bg-[var(--bg-panel)] text-[#D9A65B] border-[var(--border-strong)]'
                    : 'text-[var(--text-secondary)] border-transparent hover:bg-[var(--bg-panel)]/60 hover:text-[var(--text-primary)]'
                )
              }
            >
              <span className="flex items-center gap-3">
                <Award className="h-4 w-4 shrink-0" />
                Rewards & XP
              </span>
              <span className="text-[10px] font-mono tabular-nums text-[#D9A65B]">
                {xpBalances.xpBalance}
              </span>
            </NavLink>
            <button
              type="button"
              onClick={() => setDistractionModalOpen(true)}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-[5px] text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-panel)]/60 hover:text-[#DEB173] transition-colors cursor-pointer text-left"
            >
              <AlertOctagon className="h-4 w-4 shrink-0" />
              <span>Log Distraction</span>
            </button>
            <button
              type="button"
              onClick={() => setReviewModalOpen(true)}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-[5px] text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-panel)]/60 hover:text-[var(--text-primary)] transition-colors cursor-pointer text-left"
            >
              <ClipboardCheck className="h-4 w-4 shrink-0" />
              <span>Daily Review</span>
            </button>
          </div>
        </nav>

        {/* Bottom Sidebar Footer */}
        <div className="p-3 border-t border-[var(--border-subtle)] space-y-2.5">
          {/* Compact Daily Progress Summary */}
          <div className="px-2.5 py-2 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[5px]">
            <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              <span>Lv {levelProgress.current.level} {levelProgress.current.title}</span>
              <span className="font-mono tabular-nums text-[#D9A65B]">{todayPct}%</span>
            </div>
            <div className="mt-1.5 h-1.5 bg-[var(--bg-panel)] rounded-[2px] overflow-hidden">
              <div
                className="h-full bg-[#D9A65B] transition-all duration-300"
                style={{ width: `${todayPct}%` }}
              />
            </div>
          </div>

          {canInstallPwa && (
            <button
              type="button"
              onClick={promptInstallPwa}
              className="w-full flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-medium bg-[#3B3124] text-[#D9A65B] border border-[#785C33] rounded-[4px] hover:bg-[#493C2B] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Install App
            </button>
          )}

          <div className="flex items-center justify-between gap-2">
            <SyncIndicator />
            <NavLink
              to="/settings"
              aria-label="Settings"
              className={({ isActive }) =>
                cn(
                  'p-1.5 rounded-[4px] border transition-colors',
                  isActive
                    ? 'bg-[var(--bg-panel)] text-[#D9A65B] border-[#D9A65B]'
                    : 'text-[var(--text-secondary)] border-[var(--border-subtle)] bg-[var(--bg-input)] hover:text-[var(--text-primary)]'
                )
              }
            >
              <Settings className="h-4 w-4" />
            </NavLink>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-60">
        {/* Mobile Compact Top Header */}
        <header className="lg:hidden sticky top-0 z-20 flex items-center justify-between px-4 pb-3 pt-safe bg-[var(--bg-sidebar)] border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2 min-w-0">
            <div className="h-7 w-7 rounded-[4px] bg-[#191B20] border border-[#D9A65B] flex items-center justify-center shrink-0">
              <span className="font-mono font-bold text-[#D9A65B] text-sm">F</span>
            </div>
            <span className="text-sm font-bold tracking-[0.12em] truncate">{APP_NAME}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <SyncIndicator compact />
            <button
              type="button"
              onClick={() => setDistractionModalOpen(true)}
              aria-label="Log distraction"
              className="p-1.5 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-input)] text-[#DEB173] cursor-pointer"
            >
              <AlertOctagon className="h-4 w-4" />
            </button>
            <NavLink
              to="/exams"
              aria-label="Exam Calendar"
              className="p-1.5 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-input)] text-[#D9A65B]"
            >
              <CalendarDays className="h-4 w-4" />
            </NavLink>
            <NavLink
              to="/rewards"
              aria-label="Rewards"
              className="p-1.5 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-input)] text-[#D9A65B]"
            >
              <Award className="h-4 w-4" />
            </NavLink>
            <NavLink
              to="/settings"
              aria-label="Settings"
              className="p-1.5 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-secondary)]"
            >
              <Settings className="h-4 w-4" />
            </NavLink>
          </div>
        </header>

        {/* Active session compact mobile bar */}
        {activeTimer && location.pathname !== '/timer' && (
          <button
            type="button"
            onClick={() => navigate('/timer')}
            className="lg:hidden flex items-center justify-between px-4 py-2 bg-[#3B3124] border-b border-[#D9A65B] text-xs cursor-pointer"
          >
            <span className="text-[#D9A65B] font-semibold uppercase tracking-wide">
              {activeTimer.phase === 'break' ? 'Break Running' : activeTimer.status === 'paused' ? 'Session Paused' : 'Session Running'}
            </span>
            <span className="font-mono tabular-nums text-[#F3F0E9] font-semibold">
              {formatDurationHMS(activeElapsed)} →
            </span>
          </button>
        )}

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10">
          {children}
        </main>

        {/* Mobile Bottom Navigation (5 primary sections) */}
        <nav
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[var(--bg-sidebar)] border-t border-[var(--border-subtle)] pb-safe"
          aria-label="Mobile navigation"
        >
          <div className="grid grid-cols-5">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  cn(
                    'flex flex-col items-center justify-center py-2.5 gap-1 text-[10px] font-medium transition-colors border-t-2',
                    isActive
                      ? 'text-[#D9A65B] border-[#D9A65B]'
                      : 'text-[var(--text-secondary)] border-transparent'
                  )
                }
              >
                <Icon className="h-4.5 w-4.5" />
                <span className="truncate max-w-full px-0.5">
                  {label === 'Focus Timer' ? 'Timer' : label}
                </span>
              </NavLink>
            ))}
          </div>
        </nav>
      </div>
    </div>
  );
};
