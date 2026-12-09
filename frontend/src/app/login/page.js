'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, ShieldCheck, KeyRound } from 'lucide-react';
import { authService } from '@/services/authService';
import { useFoodCourt } from '@/context/FoodCourtContext';

export default function LoginPage() {
  const router = useRouter();
  const { auth, setSession, logout } = useFoodCourt();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [twoFactorRequired, setTwoFactorRequired] = useState(false);
  const [challengeToken, setChallengeToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);
    try {
      const data = await authService.login({ email, password });
      if (data.requires_2fa || data.twoFactorRequired || data.challenge_token) {
        setTwoFactorRequired(true);
        setChallengeToken(data.challenge_token || data.temp_token || '');
        setMessage('Enter your 6-digit authenticator code to complete 2FA.');
      } else {
        const token = data.access_token || data.token || null;
        setSession(token, data.user || { email });
        setMessage('Signed in successfully.');
        router.push('/menu');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleVerify2FA = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);
    try {
      const data = await authService.verify2FA({
        email,
        code: otpCode,
        totp_code: otpCode,
        challenge_token: challengeToken,
      });
      const token = data.access_token || data.token || null;
      setSession(token, data.user || { email, verified_2fa: true });
      setMessage('2FA verified. Redirecting to menu...');
      router.push('/menu');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-10">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-6 shadow-xl">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-white">Food Court Sign In</h1>
            <p className="text-xs text-slate-400">Authentication & TOTP 2FA</p>
          </div>
        </div>

        {auth?.token && (
          <div className="mb-4 flex items-center justify-between rounded-lg border border-emerald-800/60 bg-emerald-950/40 px-3 py-2 text-xs text-emerald-300">
            <span>Active session: {auth.user?.email || 'Authenticated'}</span>
            <button
              type="button"
              onClick={logout}
              className="rounded bg-emerald-800/50 px-2 py-1 text-emerald-100 hover:bg-emerald-800"
            >
              Sign out
            </button>
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-lg border border-rose-800 bg-rose-950/60 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        {message && (
          <div className="mb-4 rounded-lg border border-sky-800 bg-sky-950/60 px-3 py-2 text-xs text-sky-200">
            {message}
          </div>
        )}

        {!twoFactorRequired ? (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="staff@foodcourt.local"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50"
            >
              {loading ? 'Signing in...' : 'Continue'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerify2FA} className="space-y-4">
            <div className="flex items-center gap-2 text-xs text-amber-300">
              <ShieldCheck className="h-4 w-4" />
              <span>Two-Factor Authentication (TOTP)</span>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                6-Digit Authenticator Code
              </label>
              <div className="relative">
                <KeyRound className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="123456"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 py-2 pl-9 pr-3 text-sm tracking-widest text-white focus:border-amber-400 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50"
            >
              {loading ? 'Verifying...' : 'Verify 2FA Code'}
            </button>

            <button
              type="button"
              onClick={() => {
                setTwoFactorRequired(false);
                setOtpCode('');
              }}
              className="w-full rounded-lg border border-slate-700 px-4 py-2 text-xs text-slate-300 hover:bg-slate-800"
            >
              Back to credentials
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
