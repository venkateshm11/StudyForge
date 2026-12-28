import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppProvider } from './context/AppContext';
import { ErrorBoundary } from './components/layout/ErrorBoundary';
import { AppShell } from './components/layout/AppShell';
import { ToastContainer } from './components/ui/Toast';
import { LogDistractionModal } from './components/modals/LogDistractionModal';
import { DailyReviewModal } from './components/modals/DailyReviewModal';
import { ReconcileSessionModal } from './components/modals/ReconcileSessionModal';
import { DailyMissionCompleteModal } from './components/modals/DailyMissionCompleteModal';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { FocusTimerPage } from './pages/FocusTimerPage';
import { SchedulePage } from './pages/SchedulePage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { HistoryPage } from './pages/HistoryPage';
import { RewardsPage } from './pages/RewardsPage';
import { SettingsPage } from './pages/SettingsPage';
import { ExamCalendarPage } from './pages/ExamCalendarPage';

const AuthenticatedApp: React.FC = () => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#191B20] text-[#F3F0E9] flex flex-col items-center justify-center gap-3">
        <div className="h-10 w-10 rounded-[6px] bg-[#22252A] border border-[#D9A65B] flex items-center justify-center">
          <span className="font-mono font-bold text-[#D9A65B] text-xl">F</span>
        </div>
        <div className="flex items-center gap-2 text-xs text-[#A7A9AF]">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D9A65B]" />
          Loading STUDYFORGE...
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  return (
    <AppProvider>
      <AppShell>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/timer" element={<FocusTimerPage />} />
          <Route path="/schedule" element={<SchedulePage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/rewards" element={<RewardsPage />} />
          <Route path="/exams" element={<ExamCalendarPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
      <LogDistractionModal />
      <DailyReviewModal />
      <ReconcileSessionModal />
      <DailyMissionCompleteModal />
      <ToastContainer />
    </AppProvider>
  );
};

export function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <AuthenticatedApp />
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}

export default App;
