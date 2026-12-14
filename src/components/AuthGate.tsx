import React, { useState } from 'react';
import { ShieldCheck, Lock, Smartphone, Mail, User, ArrowRight, PlayCircle } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { PWAInstallButton } from './PWAInstallButton';
import type { UserProfile } from '../types';

interface AuthGateProps {
  onAuthenticated: (token: string, user: UserProfile) => void;
  publicStats: {
    totalVerifiedImpressions: number;
    totalNetRevenueInr: number;
    userSharePoolInr: number;
    ownerSharePoolInr: number;
  } | null;
  onOpenAdminPortal: () => void;
}

export function AuthGate({
  onAuthenticated,
  publicStats,
  onOpenAdminPortal,
}: AuthGateProps) {
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'register') {
        const res = await apiRequest<{ token: string; user: UserProfile }>(
          '/api/auth/register',
          {
            method: 'POST',
            body: JSON.stringify({ fullName, email, mobile, password }),
          }
        );
        onAuthenticated(res.token, res.user);
      } else {
        const res = await apiRequest<{ token: string; user: UserProfile }>(
          '/api/auth/login',
          {
            method: 'POST',
            body: JSON.stringify({ identifier, password }),
          }
        );
        onAuthenticated(res.token, res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const fillQuickRegistration = () => {
    const suffix = Math.floor(1000 + Math.random() * 9000);
    setMode('register');
    setFullName(`Rohan Verma ${suffix}`);
    setEmail(`player${suffix}@example.com`);
    setMobile(`98765${suffix}0`);
    setPassword(`PlayerPass#${suffix}`);
    setError('');
  };

  return (
    <div className="min-h-[calc(100vh-80px)] max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
      {/* Left Showcase Column */}
      <div className="lg:col-span-7 flex flex-col justify-between bg-[#0E1218] border border-white/[0.08] rounded-2xl overflow-hidden">
        <div className="relative h-56 sm:h-72 w-full bg-[#11161F]">
          <img
            src="/src/assets/images/hero_vault_arena_1797228394858.jpg"
            alt="Money Earning App Vault Treasury"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0E1218] via-[#0E1218]/45 to-transparent" />
          <div className="absolute bottom-5 left-6 right-6">
            <p className="text-xs font-medium text-[#18F268] tracking-wide mb-1.5">
              AdMob Rewarded Network · Server-Verified 50/50 Revenue Split
            </p>
            <h1 className="text-2xl sm:text-4xl font-bold text-white tracking-tight text-balance">
              Watch Eligible Rewarded Ads. Share 50% of Net Ad Revenue.
            </h1>
          </div>
        </div>

        <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between gap-6">
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
            Every completed rewarded video ad is verified server-side with single-use session
            nonces, anti-bot timers, and transparent ledger accounting. Earnings vary dynamically
            with actual ad network eCPM—we never promise fixed payouts per view, and ad clicks
            never grant bonus coins.
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-5 border-t border-white/[0.07]">
            <div>
              <p className="text-xs text-slate-400">User Share</p>
              <p className="text-xl font-bold text-[#18F268] font-mono-tabular mt-1">50%</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Owner Share</p>
              <p className="text-xl font-bold text-[#F5B82E] font-mono-tabular mt-1">50%</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Verified Views</p>
              <p className="text-xl font-bold text-white font-mono-tabular mt-1">
                {publicStats ? publicStats.totalVerifiedImpressions.toLocaleString() : '0'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Net Pool Shared</p>
              <p className="text-xl font-bold text-white font-mono-tabular mt-1">
                ₹{publicStats ? publicStats.userSharePoolInr.toFixed(2) : '0.00'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-white/[0.07]">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <ShieldCheck className="w-4 h-4 text-[#18F268] shrink-0" />
              <span>UPI &amp; Bank Payouts · Anti-Fraud Session Protection</span>
            </div>
            <button
              type="button"
              onClick={onOpenAdminPortal}
              className="text-xs font-medium text-[#F5B82E] hover:text-[#fbd16b] transition-colors whitespace-nowrap shrink-0 min-h-[40px] px-2"
            >
              App Owner / Admin Console →
            </button>
          </div>
        </div>
      </div>

      {/* Right Auth Card */}
      <div className="lg:col-span-5 bg-[#0E1218] border border-white/[0.08] rounded-2xl p-6 sm:p-8 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-4 mb-6">
            <h2 className="text-xl font-bold text-white">
              {mode === 'register' ? 'Create Player Account' : 'Sign In to Wallet'}
            </h2>
            <div className="flex items-center gap-1 p-1 bg-[#07090C] border border-white/[0.08] rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'register'
                    ? 'bg-[#18F268] text-[#050806]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Register
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'login'
                    ? 'bg-[#18F268] text-[#050806]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Login
              </button>
            </div>
          </div>

          {error && (
            <div className="mb-4 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-sm text-red-300">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' ? (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Aarav Sharma"
                      className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#07090C] border border-white/[0.1] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#18F268]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Mobile Number
                  </label>
                  <div className="relative">
                    <Smartphone className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      required
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value)}
                      placeholder="9876543210"
                      className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#07090C] border border-white/[0.1] text-sm text-white font-mono-tabular placeholder:text-slate-500 focus:outline-none focus:border-[#18F268]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#07090C] border border-white/[0.1] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#18F268]"
                    />
                  </div>
                </div>
              </>
            ) : (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Email or Mobile Number
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="you@example.com or 9876543210"
                    className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#07090C] border border-white/[0.1] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#18F268]"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#07090C] border border-white/[0.1] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#18F268]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-12 rounded-xl bg-[#18F268] hover:bg-[#14d95c] disabled:opacity-50 text-[#050806] font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>
                {loading
                  ? 'Verifying...'
                  : mode === 'register'
                  ? 'Create Account & Start Earning'
                  : 'Sign In to Dashboard'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>

        <div className="mt-6 pt-5 border-t border-white/[0.07] space-y-3">
          {mode === 'register' && (
            <button
              type="button"
              onClick={fillQuickRegistration}
              className="w-full h-10 rounded-xl bg-[#161C24] hover:bg-[#1D2530] border border-white/[0.08] text-xs font-medium text-slate-200 flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <PlayCircle className="w-4 h-4 text-[#F5B82E]" />
              <span>Autofill Sample Player Details</span>
            </button>
          )}
          <PWAInstallButton />
          <p className="text-xs text-slate-400 leading-relaxed">
            Passwords are salted and hashed with scrypt on the server. Session tokens remain in
            memory and are never written to browser storage.
          </p>
        </div>
      </div>
    </div>
  );
}
