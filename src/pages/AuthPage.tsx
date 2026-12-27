import React, { useState } from 'react';
import { Lock, Mail, User, ShieldCheck, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { mapAuthError } from '../firebase/authService';
import { APP_NAME, APP_TAGLINE, BANKING_EXAMS } from '../lib/constants';
import { Button, Card, FieldLabel, Input } from '../components/ui/Primitives';

type AuthMode = 'login' | 'register' | 'reset';

export const AuthPage: React.FC = () => {
  const { login, register, resetPassword, configured } = useAuth();
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else if (mode === 'register') {
        if (password.length < 6) {
          setError('Password must be at least 6 characters.');
          return;
        }
        await register(email, password, displayName);
      } else {
        await resetPassword(email);
        setNotice('Password reset link sent. Check your inbox and spam folder.');
      }
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#191B20] text-[#F3F0E9] flex flex-col lg:flex-row">
      {/* Left Identity Panel */}
      <div className="hidden lg:flex lg:w-[46%] flex-col justify-between p-12 bg-[#22252A] border-r border-[#353941]">
        <div>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-[6px] bg-[#191B20] border border-[#D9A65B] flex items-center justify-center">
              <span className="font-mono font-bold text-[#D9A65B] text-xl">F</span>
            </div>
            <div>
              <div className="text-lg font-bold tracking-[0.18em] text-[#F3F0E9]">
                {APP_NAME}
              </div>
              <div className="text-xs text-[#D9A65B] tracking-wide">{APP_TAGLINE}</div>
            </div>
          </div>

          <h1 className="text-3xl xl:text-4xl font-semibold tracking-tight leading-tight mt-14 max-w-md text-[#F3F0E9]">
            Twelve focused hours, recorded honestly every day.
          </h1>
          <p className="text-sm text-[#A7A9AF] mt-4 max-w-md leading-relaxed">
            A private, strict study accountability system built exclusively for competitive banking examination preparation.
          </p>

          <div className="mt-8 flex flex-wrap gap-2 max-w-md">
            {BANKING_EXAMS.slice(0, 6).map((exam) => (
              <span
                key={exam}
                className="px-2.5 py-1 text-xs font-medium bg-[#191B20] border border-[#353941] rounded-[4px] text-[#A7A9AF]"
              >
                {exam}
              </span>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4 pt-8 border-t border-[#353941]">
          <div>
            <div className="text-xl font-mono font-semibold text-[#D9A65B]">12:00</div>
            <div className="text-[11px] text-[#767A84] mt-0.5 uppercase tracking-wider">Strict Daily Target</div>
          </div>
          <div>
            <div className="text-xl font-mono font-semibold text-[#F3F0E9]">100%</div>
            <div className="text-[11px] text-[#767A84] mt-0.5 uppercase tracking-wider">Verified Time Only</div>
          </div>
          <div>
            <div className="text-xl font-mono font-semibold text-[#F3F0E9]">PWA</div>
            <div className="text-[11px] text-[#767A84] mt-0.5 uppercase tracking-wider">Offline Resilient</div>
          </div>
        </div>
      </div>

      {/* Right Authentication Form Panel */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          {/* Mobile Brand */}
          <div className="lg:hidden flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-[5px] bg-[#22252A] border border-[#D9A65B] flex items-center justify-center">
              <span className="font-mono font-bold text-[#D9A65B] text-lg">F</span>
            </div>
            <div>
              <div className="text-base font-bold tracking-[0.16em]">{APP_NAME}</div>
              <div className="text-[11px] text-[#D9A65B]">{APP_TAGLINE}</div>
            </div>
          </div>

          {!configured && (
            <div className="p-4 bg-[#362B1E] border border-[#C9914C] rounded-[6px] text-xs space-y-2">
              <div className="flex items-center gap-2 font-semibold text-[#DEB173]">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Firebase Configuration Required
              </div>
              <p className="text-[#F3F0E9] leading-relaxed">
                Copy <code className="px-1 py-0.5 bg-[#191B20] rounded-[3px] font-mono">.env.example</code> to{' '}
                <code className="px-1 py-0.5 bg-[#191B20] rounded-[3px] font-mono">.env.local</code>, add your Firebase web config values (Spark plan), and rebuild or restart the dev server.
              </p>
            </div>
          )}

          <Card className="p-6 sm:p-7">
            <div className="mb-6">
              <h2 className="text-xl font-semibold text-[#F3F0E9]">
                {mode === 'login'
                  ? 'Sign in to your study ledger'
                  : mode === 'register'
                    ? 'Create your private account'
                    : 'Reset your password'}
              </h2>
              <p className="text-xs text-[#A7A9AF] mt-1">
                {mode === 'login'
                  ? 'Your study history, timer state, and streaks sync securely to your UID.'
                  : mode === 'register'
                    ? 'Single-user workspace with strict Firestore ownership rules.'
                    : 'Enter the email associated with your STUDYFORGE account.'}
              </p>
            </div>

            {mode !== 'reset' && (
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#1E2126] border border-[#353941] rounded-[5px] mb-5">
                <button
                  type="button"
                  onClick={() => { setMode('login'); setError(''); setNotice(''); }}
                  className={`py-2 text-xs font-medium rounded-[4px] cursor-pointer transition-colors ${
                    mode === 'login' ? 'bg-[#31363E] text-[#F3F0E9]' : 'text-[#A7A9AF] hover:text-[#F3F0E9]'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => { setMode('register'); setError(''); setNotice(''); }}
                  className={`py-2 text-xs font-medium rounded-[4px] cursor-pointer transition-colors ${
                    mode === 'register' ? 'bg-[#31363E] text-[#F3F0E9]' : 'text-[#A7A9AF] hover:text-[#F3F0E9]'
                  }`}
                >
                  Create Account
                </button>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <FieldLabel htmlFor="auth-name">Full Name / Callsign</FieldLabel>
                  <div className="relative">
                    <User className="h-4 w-4 text-[#767A84] absolute left-3 top-2.5" />
                    <Input
                      id="auth-name"
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="e.g., Arjun"
                      className="pl-9"
                      autoComplete="name"
                      required
                    />
                  </div>
                </div>
              )}

              <div>
                <FieldLabel htmlFor="auth-email">Email Address</FieldLabel>
                <div className="relative">
                  <Mail className="h-4 w-4 text-[#767A84] absolute left-3 top-2.5" />
                  <Input
                    id="auth-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="pl-9"
                    autoComplete="email"
                    required
                  />
                </div>
              </div>

              {mode !== 'reset' && (
                <div>
                  <FieldLabel htmlFor="auth-password">Password</FieldLabel>
                  <div className="relative">
                    <Lock className="h-4 w-4 text-[#767A84] absolute left-3 top-2.5" />
                    <Input
                      id="auth-password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === 'register' ? 'Minimum 6 characters' : 'Enter password'}
                      className="pl-9"
                      autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                      required
                    />
                  </div>
                </div>
              )}

              {error && (
                <div className="p-3 bg-[#362222] border border-[#B85C5C] rounded-[4px] text-xs text-[#E6A3A3]" role="alert">
                  {error}
                </div>
              )}

              {notice && (
                <div className="p-3 bg-[#223229] border border-[#5F9A76] rounded-[4px] text-xs text-[#A2D4B5] flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  {notice}
                </div>
              )}

              <Button
                type="submit"
                variant="primary"
                size="lg"
                className="w-full"
                loading={submitting}
                disabled={!configured}
              >
                {mode === 'login'
                  ? 'Sign In'
                  : mode === 'register'
                    ? 'Register & Start Forging'
                    : 'Send Password Reset Email'}
              </Button>
            </form>

            <div className="mt-4 text-center">
              {mode === 'reset' ? (
                <button
                  type="button"
                  onClick={() => { setMode('login'); setError(''); setNotice(''); }}
                  className="text-xs text-[#D9A65B] hover:underline cursor-pointer"
                >
                  Back to Sign In
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => { setMode('reset'); setError(''); setNotice(''); }}
                  className="text-xs text-[#A7A9AF] hover:text-[#D9A65B] cursor-pointer"
                >
                  Forgot password?
                </button>
              )}
            </div>
          </Card>

          <div className="flex items-center justify-center gap-2 text-[11px] text-[#767A84]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#5F9A76]" />
            Protected by Firebase Authentication & strict Firestore UID isolation.
          </div>
        </div>
      </div>
    </div>
  );
};
