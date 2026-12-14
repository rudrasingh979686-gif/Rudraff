import React, { useCallback, useEffect, useState } from 'react';
import {
  ShieldAlert,
  Lock,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Sliders,
  Users,
  Landmark,
  TrendingUp,
  Radio,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { AdminOverviewData, UserProfile } from '../types';

interface AdminDashboardProps {
  token: string | null;
  currentUser: UserProfile | null;
  onAdminAuthenticated: (token: string, user: UserProfile) => void;
  onSettingsUpdated?: () => void;
}

export function AdminDashboard({
  token,
  currentUser,
  onAdminAuthenticated,
  onSettingsUpdated,
}: AdminDashboardProps) {
  const isAdmin = Boolean(token && currentUser?.role === 'admin');

  const [adminStatus, setAdminStatus] = useState<{
    isClaimed: boolean;
    envPasscodeConfigured: boolean;
  } | null>(null);
  const [claimName, setClaimName] = useState('App Owner');
  const [claimEmail, setClaimEmail] = useState('');
  const [claimMobile, setClaimMobile] = useState('');
  const [claimPassword, setClaimPassword] = useState('');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [tab, setTab] = useState<'overview' | 'withdrawals' | 'users' | 'fraud'>('overview');
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [actionError, setActionError] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [utrInputs, setUtrInputs] = useState<Record<string, string>>({});

  // Settings form state
  const [minWithdrawalCoins, setMinWithdrawalCoins] = useState('500');
  const [dailyAdLimit, setDailyAdLimit] = useState('15');
  const [cooldownSeconds, setCooldownSeconds] = useState('15');
  const [savingSettings, setSavingSettings] = useState(false);

  // AdMob config state
  const [admobAppId, setAdmobAppId] = useState('');
  const [rewardedAdUnitId, setRewardedAdUnitId] = useState('ca-app-pub-3940256099942544/5224354917');
  const [admobMode, setAdmobMode] = useState<'test_ssv' | 'live_ssv'>('test_ssv');
  const [savingAdmob, setSavingAdmob] = useState(false);

  useEffect(() => {
    if (isAdmin) return;
    apiRequest<{ isClaimed: boolean; envPasscodeConfigured: boolean }>('/api/admin/status')
      .then(setAdminStatus)
      .catch(() => setAdminStatus({ isClaimed: true, envPasscodeConfigured: false }));
  }, [isAdmin]);

  const loadOverview = useCallback(async () => {
    if (!token || currentUser?.role !== 'admin') return;
    setLoadingData(true);
    setActionError('');
    try {
      const data = await apiRequest<AdminOverviewData>('/api/admin/overview', {}, token);
      setOverview(data);
      setMinWithdrawalCoins(String(data.settings.minWithdrawalCoins));
      setDailyAdLimit(String(data.settings.dailyAdLimit));
      setCooldownSeconds(String(data.settings.cooldownSeconds));
      setAdmobAppId(data.settings.admobAppId || '');
      setAdmobMode(data.settings.admobMode === 'live_ssv' ? 'live_ssv' : 'test_ssv');
      if (data.campaigns[0]?.adUnitId) {
        setRewardedAdUnitId(data.campaigns[0].adUnitId);
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to load admin overview.');
    } finally {
      setLoadingData(false);
    }
  }, [token, currentUser?.role]);

  useEffect(() => {
    if (isAdmin) {
      loadOverview();
    }
  }, [isAdmin, loadOverview]);

  const handleClaimAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>('/api/admin/claim', {
        method: 'POST',
        body: JSON.stringify({
          fullName: claimName,
          email: claimEmail,
          mobile: claimMobile,
          password: claimPassword,
        }),
      });
      onAdminAuthenticated(res.token, res.user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to claim admin access.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      onAdminAuthenticated(res.token, res.user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Invalid admin credentials.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSavingSettings(true);
    setActionError('');
    setActionMsg('');
    try {
      await apiRequest(
        '/api/admin/settings',
        {
          method: 'PATCH',
          body: JSON.stringify({
            minWithdrawalCoins: Number(minWithdrawalCoins),
            dailyAdLimit: Number(dailyAdLimit),
            cooldownSeconds: Number(cooldownSeconds),
          }),
        },
        token
      );
      setActionMsg('Platform earning and withdrawal limits updated.');
      await loadOverview();
      onSettingsUpdated?.();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveAdmob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSavingAdmob(true);
    setActionError('');
    setActionMsg('');
    try {
      const res = await apiRequest<{ message: string }>(
        '/api/admin/admob',
        {
          method: 'PATCH',
          body: JSON.stringify({
            admobAppId,
            rewardedAdUnitId,
            admobMode,
          }),
        },
        token
      );
      setActionMsg(res.message);
      await loadOverview();
      onSettingsUpdated?.();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to save AdMob IDs.');
    } finally {
      setSavingAdmob(false);
    }
  };

  const handleSettleSsv = async () => {
    if (!token) return;
    setActionError('');
    setActionMsg('');
    try {
      const res = await apiRequest<{ settledCount: number }>(
        '/api/admin/ssv/settle',
        { method: 'POST' },
        token
      );
      setActionMsg(`Settled ${res.settledCount} pending SSV reward entries.`);
      await loadOverview();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to settle rewards.');
    }
  };

  const handleProcessWithdrawal = async (
    withdrawalId: string,
    action: 'approve' | 'reject'
  ) => {
    if (!token) return;
    setActionError('');
    setActionMsg('');
    try {
      await apiRequest(
        `/api/admin/withdrawals/${withdrawalId}/process`,
        {
          method: 'POST',
          body: JSON.stringify({
            action,
            utrReference: utrInputs[withdrawalId] || '',
          }),
        },
        token
      );
      setActionMsg(
        action === 'approve'
          ? 'Withdrawal approved and marked paid.'
          : 'Withdrawal rejected and coins refunded to user wallet.'
      );
      await loadOverview();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to process withdrawal.');
    }
  };

  const handleUpdateUserStatus = async (
    userId: string,
    status: 'active' | 'flagged' | 'suspended',
    resetRisk = false
  ) => {
    if (!token) return;
    setActionError('');
    try {
      await apiRequest(
        `/api/admin/users/${userId}/status`,
        {
          method: 'POST',
          body: JSON.stringify({ status, resetRisk }),
        },
        token
      );
      await loadOverview();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update user status.');
    }
  };

  const handleResolveFraud = async (alertId: string) => {
    if (!token) return;
    try {
      await apiRequest(`/api/admin/fraud/${alertId}/resolve`, { method: 'POST' }, token);
      await loadOverview();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to resolve alert.');
    }
  };

  if (!isAdmin) {
    const showClaimForm =
      adminStatus && !adminStatus.isClaimed && !adminStatus.envPasscodeConfigured;

    return (
      <div className="max-w-lg mx-auto py-8">
        <div className="bg-[#0E1218] border border-white/[0.08] rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#F5B82E]/15 border border-[#F5B82E]/30 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5 text-[#F5B82E]" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white">
                {showClaimForm ? 'First-Run Owner Admin Setup' : 'Admin Treasury Sign In'}
              </h2>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                {showClaimForm
                  ? 'No admin password is set yet. Claim the App Owner admin account now—this one-time setup locks automatically once submitted.'
                  : 'Authenticate with your App Owner admin credentials to manage withdrawals, 50/50 revenue share, and fraud protection.'}
              </p>
            </div>
          </div>

          {authError && (
            <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
              {authError}
            </div>
          )}

          {showClaimForm ? (
            <form onSubmit={handleClaimAdmin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Owner Name
                </label>
                <input
                  type="text"
                  required
                  value={claimName}
                  onChange={(e) => setClaimName(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-[#07090C] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-[#F5B82E]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Admin Email
                </label>
                <input
                  type="email"
                  required
                  value={claimEmail}
                  onChange={(e) => setClaimEmail(e.target.value)}
                  placeholder="owner@yourapp.com"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#07090C] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-[#F5B82E]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Mobile Number
                </label>
                <input
                  type="tel"
                  required
                  value={claimMobile}
                  onChange={(e) => setClaimMobile(e.target.value)}
                  placeholder="9876543210"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#07090C] border border-white/[0.1] text-sm text-white font-mono-tabular focus:outline-none focus:border-[#F5B82E]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Create Admin Password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={claimPassword}
                  onChange={(e) => setClaimPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#07090C] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-[#F5B82E]"
                />
              </div>
              <button
                type="submit"
                disabled={authLoading}
                className="w-full h-12 rounded-xl bg-[#F5B82E] hover:bg-[#e0a620] text-[#08090B] font-bold text-sm transition-colors cursor-pointer"
              >
                {authLoading ? 'Securing Admin Account...' : 'Claim Admin Treasury Access'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleAdminLogin} className="space-y-4">
              {!adminStatus?.envPasscodeConfigured && (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Admin Email
                  </label>
                  <input
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="owner@yourapp.com"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#07090C] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-[#F5B82E]"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  {adminStatus?.envPasscodeConfigured
                    ? 'Server Admin Passcode'
                    : 'Admin Password'}
                </label>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter admin credential"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#07090C] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-[#F5B82E]"
                />
              </div>
              <button
                type="submit"
                disabled={authLoading}
                className="w-full h-12 rounded-xl bg-[#F5B82E] hover:bg-[#e0a620] text-[#08090B] font-bold text-sm transition-colors cursor-pointer"
              >
                {authLoading ? 'Verifying...' : 'Open Admin Console'}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const m = overview?.metrics;
  const filteredUsers =
    overview?.users.filter(
      (u) =>
        u.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        u.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
        u.mobile.includes(searchQuery)
    ) || [];

  return (
    <div className="space-y-8">
      {/* Header & Refresh */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">App Owner &amp; Admin Treasury</h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            50/50 net ad revenue audit · Withdrawal approvals · Real-time fraud protection
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleSettleSsv}
            className="px-4 h-10 rounded-xl bg-[#161C24] hover:bg-[#1E2631] border border-white/[0.09] text-xs font-semibold text-[#18F268] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Settle Pending SSV
          </button>
          <button
            type="button"
            onClick={loadOverview}
            disabled={loadingData}
            className="px-4 h-10 rounded-xl bg-[#161C24] hover:bg-[#1E2631] border border-white/[0.09] text-xs font-semibold text-white flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Top Admin KPI Grid */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-[#0E1218] border border-[#F5B82E]/25 rounded-2xl p-5">
          <p className="text-xs text-slate-400">Owner 50% Revenue Share</p>
          <p className="text-2xl font-bold text-[#F5B82E] font-mono-tabular mt-1.5">
            ₹{m ? m.ownerShareInr.toFixed(2) : '0.00'}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">Net platform profit</p>
        </div>

        <div className="bg-[#0E1218] border border-white/[0.08] rounded-2xl p-5">
          <p className="text-xs text-slate-400">Users 50% Reward Pool</p>
          <p className="text-2xl font-bold text-[#18F268] font-mono-tabular mt-1.5">
            ₹{m ? m.userPoolInr.toFixed(2) : '0.00'}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            {m ? m.totalVerifiedAds : 0} verified ad views
          </p>
        </div>

        <div className="bg-[#0E1218] border border-white/[0.08] rounded-2xl p-5">
          <p className="text-xs text-slate-400">Net Ad Revenue (Total)</p>
          <p className="text-2xl font-bold text-white font-mono-tabular mt-1.5">
            ₹{m ? m.totalNetRevenueInr.toFixed(2) : '0.00'}
          </p>
          <p className="text-[11px] text-slate-400 font-mono-tabular mt-1">
            Gross: ₹{m ? m.totalGrossRevenueInr.toFixed(2) : '0.00'}
          </p>
        </div>

        <div className="bg-[#0E1218] border border-white/[0.08] rounded-2xl p-5">
          <p className="text-xs text-slate-400">Pending Withdrawals</p>
          <p className="text-2xl font-bold text-white font-mono-tabular mt-1.5">
            ₹{m ? m.pendingWithdrawalsInr.toFixed(2) : '0.00'}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            {m ? m.pendingWithdrawalsCount : 0} awaiting approval
          </p>
        </div>

        <div className="bg-[#0E1218] border border-white/[0.08] rounded-2xl p-5 col-span-2 lg:col-span-1">
          <p className="text-xs text-slate-400">Fraud &amp; Risk Alerts</p>
          <p className="text-2xl font-bold text-white font-mono-tabular mt-1.5">
            {m ? m.unresolvedFraudCount : 0}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            {m ? m.flaggedUsers : 0} flagged/suspended users
          </p>
        </div>
      </section>

      {actionError && (
        <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
          {actionError}
        </div>
      )}
      {actionMsg && (
        <div className="p-3.5 rounded-xl bg-[#18F268]/10 border border-[#18F268]/30 text-xs text-[#18F268]">
          {actionMsg}
        </div>
      )}

      {/* Segmented Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#0E1218] border border-white/[0.08] rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setTab('overview')}
          className={`px-4 min-h-[40px] rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            tab === 'overview' ? 'bg-[#18F268] text-[#050806]' : 'text-slate-400 hover:text-white'
          }`}
        >
          <TrendingUp className="w-3.5 h-3.5" />
          <span>Revenue &amp; Limits</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('withdrawals')}
          className={`px-4 min-h-[40px] rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            tab === 'withdrawals' ? 'bg-[#18F268] text-[#050806]' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Landmark className="w-3.5 h-3.5" />
          <span>Withdrawals ({overview?.withdrawals.filter((w) => w.status === 'pending').length || 0})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('users')}
          className={`px-4 min-h-[40px] rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            tab === 'users' ? 'bg-[#18F268] text-[#050806]' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Users ({overview?.users.length || 0})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('fraud')}
          className={`px-4 min-h-[40px] rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            tab === 'fraud' ? 'bg-[#18F268] text-[#050806]' : 'text-slate-400 hover:text-white'
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>Fraud Monitor ({m?.unresolvedFraudCount || 0})</span>
        </button>
      </div>

      {/* Tab Content */}
      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 space-y-6">
            {/* AdMob Unit ID Configuration */}
            <form
              onSubmit={handleSaveAdmob}
              className="bg-[#0E1218] border border-white/[0.08] rounded-2xl p-6 space-y-4"
            >
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-[#18F268]" />
                <h2 className="text-base font-bold text-white">Google AdMob Unit ID</h2>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1.5">
                  Rewarded Ad Unit ID (Required)
                </label>
                <input
                  type="text"
                  required
                  value={rewardedAdUnitId}
                  onChange={(e) => setRewardedAdUnitId(e.target.value)}
                  placeholder="ca-app-pub-XXXXXXXXXXXXXXXX/YYYYYYYYYY"
                  className="w-full h-10 px-3 rounded-xl bg-[#07090C] border border-white/[0.1] text-xs text-white font-mono-tabular focus:outline-none focus:border-[#18F268]"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1.5">
                  AdMob App ID (Optional)
                </label>
                <input
                  type="text"
                  value={admobAppId}
                  onChange={(e) => setAdmobAppId(e.target.value)}
                  placeholder="ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY"
                  className="w-full h-10 px-3 rounded-xl bg-[#07090C] border border-white/[0.1] text-xs text-white font-mono-tabular focus:outline-none focus:border-[#18F268]"
                />
              </div>

              <div className="flex items-center gap-1 p-1 bg-[#07090C] border border-white/[0.08] rounded-xl">
                <button
                  type="button"
                  onClick={() => setAdmobMode('test_ssv')}
                  className={`flex-1 h-9 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    admobMode === 'test_ssv'
                      ? 'bg-[#F5B82E] text-[#050806]'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Test SSV Mode
                </button>
                <button
                  type="button"
                  onClick={() => setAdmobMode('live_ssv')}
                  className={`flex-1 h-9 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    admobMode === 'live_ssv'
                      ? 'bg-[#18F268] text-[#050806]'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Live Production
                </button>
              </div>

              <button
                type="submit"
                disabled={savingAdmob}
                className="w-full h-11 rounded-xl bg-[#F5B82E] hover:bg-[#e0a620] text-[#08090B] font-bold text-xs transition-colors cursor-pointer"
              >
                {savingAdmob ? 'Saving AdMob ID...' : 'Save AdMob Unit ID'}
              </button>
            </form>

            {/* Admin Policy Settings */}
            <form
              onSubmit={handleSaveSettings}
              className="bg-[#0E1218] border border-white/[0.08] rounded-2xl p-6 space-y-4"
            >
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[#F5B82E]" />
                <h2 className="text-base font-bold text-white">Policy &amp; Limit Controls</h2>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1.5">
                  Minimum Withdrawal Limit (Coins)
                </label>
                <input
                  type="number"
                  min={100}
                  max={100000}
                  required
                  value={minWithdrawalCoins}
                  onChange={(e) => setMinWithdrawalCoins(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#07090C] border border-white/[0.1] text-sm text-white font-mono-tabular focus:outline-none focus:border-[#18F268]"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1.5">
                  Daily Rewarded Ad Limit per User
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  required
                  value={dailyAdLimit}
                  onChange={(e) => setDailyAdLimit(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#07090C] border border-white/[0.1] text-sm text-white font-mono-tabular focus:outline-none focus:border-[#18F268]"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1.5">
                  Anti-Bot Cooldown Between Ads (Seconds)
                </label>
                <input
                  type="number"
                  min={5}
                  max={300}
                  required
                  value={cooldownSeconds}
                  onChange={(e) => setCooldownSeconds(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#07090C] border border-white/[0.1] text-sm text-white font-mono-tabular focus:outline-none focus:border-[#18F268]"
                />
              </div>

              <button
                type="submit"
                disabled={savingSettings}
                className="w-full h-11 rounded-xl bg-[#18F268] hover:bg-[#14d95c] text-[#050806] font-bold text-xs transition-colors cursor-pointer"
              >
                {savingSettings ? 'Updating Limits...' : 'Save Policy Controls'}
              </button>
            </form>
          </div>

          {/* Recent 50/50 Revenue Ledger */}
          <div className="lg:col-span-8 bg-[#0E1218] border border-white/[0.08] rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-white">Recent 50/50 Revenue Ledger</h2>
            {!overview || overview.recentLedger.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center border-t border-white/[0.06]">
                No verified ad impressions recorded yet.
              </p>
            ) : (
              <div className="overflow-x-auto border-t border-white/[0.06]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.06] text-slate-400">
                      <th className="py-3 pr-3 font-medium">User / Advertiser</th>
                      <th className="py-3 px-3 font-medium text-right">Net Rev</th>
                      <th className="py-3 px-3 font-medium text-right">User 50%</th>
                      <th className="py-3 px-3 font-medium text-right">Owner 50%</th>
                      <th className="py-3 pl-3 font-medium text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {overview.recentLedger.map((r) => (
                      <tr key={r.id}>
                        <td className="py-3 pr-3">
                          <p className="font-medium text-white">
                            {r.userName || r.userId} · {r.advertiser}
                          </p>
                          <p className="text-[11px] text-slate-400 font-mono-tabular">
                            +{r.coinsCredited} Coins · {new Date(r.createdAt).toLocaleString()}
                          </p>
                        </td>
                        <td className="py-3 px-3 text-right font-mono-tabular text-slate-300">
                          ₹{r.netRevenueInr.toFixed(4)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-tabular text-[#18F268]">
                          ₹{r.userShareInr.toFixed(4)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-tabular text-[#F5B82E]">
                          ₹{r.ownerShareInr.toFixed(4)}
                        </td>
                        <td className="py-3 pl-3 text-right font-medium text-slate-200 capitalize">
                          {r.status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'withdrawals' && (
        <div className="bg-[#0E1218] border border-white/[0.08] rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-bold text-white">Withdrawal Verification Queue</h2>
          {!overview || overview.withdrawals.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center border-t border-white/[0.06]">
              No withdrawal requests in queue.
            </p>
          ) : (
            <div className="overflow-x-auto border-t border-white/[0.06]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/[0.06] text-slate-400">
                    <th className="py-3 pr-3 font-medium">User</th>
                    <th className="py-3 px-3 font-medium">Payout Destination</th>
                    <th className="py-3 px-3 font-medium text-right">Amount</th>
                    <th className="py-3 pl-3 font-medium text-right">Action / Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {overview.withdrawals.map((w) => {
                    const isVoucher = w.method === 'google_play' || w.method === 'flipkart';
                    const methodLabel =
                      w.method === 'google_play'
                        ? 'GOOGLE PLAY REDEEM CODE'
                        : w.method === 'flipkart'
                        ? 'FLIPKART GIFT CARD'
                        : w.method.toUpperCase();
                    return (
                      <tr key={w.id}>
                        <td className="py-3.5 pr-3">
                          <p className="font-medium text-white">{w.userName || w.userId}</p>
                          <p className="text-[11px] text-slate-400 font-mono-tabular">
                            {w.userEmail} · {w.userMobile}
                          </p>
                        </td>
                        <td className="py-3.5 px-3">
                          <p className="font-medium text-white">{methodLabel}</p>
                          <p className="text-[11px] text-slate-300 font-mono-tabular">
                            {w.destinationFull || w.destinationMasked}
                          </p>
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono-tabular">
                          <p className="font-bold text-white">₹{w.inrAmount.toFixed(2)}</p>
                          <p className="text-[11px] text-slate-400">
                            {w.coinsAmount.toLocaleString()} Coins
                          </p>
                        </td>
                        <td className="py-3.5 pl-3 text-right">
                          {w.status === 'pending' ? (
                            <div className="flex flex-wrap items-center justify-end gap-2">
                              <input
                                type="text"
                                value={utrInputs[w.id] || ''}
                                onChange={(e) =>
                                  setUtrInputs((prev) => ({ ...prev, [w.id]: e.target.value }))
                                }
                                placeholder={isVoucher ? 'Enter Gift / Redeem Code' : 'UTR / Ref ID'}
                                className="w-40 h-8 px-2.5 rounded-lg bg-[#07090C] border border-white/[0.1] text-xs text-white font-mono-tabular focus:outline-none focus:border-[#18F268]"
                              />
                              {isVoucher && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const prefix = w.method === 'google_play' ? 'PLAY' : 'FKRT';
                                    const seg = () =>
                                      Math.random().toString(36).substring(2, 6).toUpperCase();
                                    setUtrInputs((prev) => ({
                                      ...prev,
                                      [w.id]: `${prefix}-${seg()}-${seg()}-${seg()}`,
                                    }));
                                  }}
                                  className="px-2.5 h-8 rounded-lg bg-[#161C24] border border-white/[0.1] text-slate-300 hover:text-white text-[11px] font-medium cursor-pointer"
                                >
                                  Sample Code
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleProcessWithdrawal(w.id, 'approve')}
                                className="px-3 h-8 rounded-lg bg-[#18F268] text-[#050806] font-bold text-xs flex items-center gap-1 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>{isVoucher ? 'Issue Code' : 'Approve'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleProcessWithdrawal(w.id, 'reject')}
                                className="px-3 h-8 rounded-lg bg-red-500/15 border border-red-500/30 text-red-300 font-semibold text-xs flex items-center gap-1 cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Reject</span>
                              </button>
                            </div>
                          ) : (
                            <span
                              className={`font-semibold ${
                                w.status === 'approved' ? 'text-[#18F268]' : 'text-red-400'
                              }`}
                            >
                              {w.status === 'approved'
                                ? `${isVoucher ? 'Code Issued' : 'Paid'} (${w.utrReference || 'Settled'})`
                                : 'Rejected & Refunded'}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'users' && (
        <div className="bg-[#0E1218] border border-white/[0.08] rounded-2xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-base font-bold text-white">Registered Accounts</h2>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, email, or mobile..."
              className="w-full sm:w-64 h-10 px-3.5 rounded-xl bg-[#07090C] border border-white/[0.1] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#18F268]"
            />
          </div>

          <div className="overflow-x-auto border-t border-white/[0.06]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/[0.06] text-slate-400">
                  <th className="py-3 pr-3 font-medium">User</th>
                  <th className="py-3 px-3 font-medium text-right">Available</th>
                  <th className="py-3 px-3 font-medium text-right">Earned</th>
                  <th className="py-3 px-3 font-medium text-right">Risk Score</th>
                  <th className="py-3 pl-3 font-medium text-right">Account Control</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {filteredUsers.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 pr-3">
                      <p className="font-medium text-white">
                        {u.fullName} {u.role === 'admin' ? '· Admin' : ''}
                      </p>
                      <p className="text-[11px] text-slate-400 font-mono-tabular">
                        {u.email} · {u.mobile}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-right font-mono-tabular text-[#18F268]">
                      {u.availableCoins.toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-tabular text-white">
                      ₹{u.totalEarnedInr.toFixed(2)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-tabular">
                      <span
                        className={
                          u.riskScore >= 50
                            ? 'text-red-400 font-bold'
                            : u.riskScore >= 20
                            ? 'text-[#F5B82E]'
                            : 'text-slate-300'
                        }
                      >
                        {u.riskScore}/100 ({u.status})
                      </span>
                    </td>
                    <td className="py-3 pl-3 text-right">
                      {u.role !== 'admin' && (
                        <div className="flex items-center justify-end gap-2">
                          {u.status !== 'suspended' ? (
                            <button
                              type="button"
                              onClick={() => handleUpdateUserStatus(u.id, 'suspended')}
                              className="px-3 h-8 rounded-lg bg-red-500/15 border border-red-500/30 text-red-300 font-semibold text-xs cursor-pointer"
                            >
                              Suspend
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleUpdateUserStatus(u.id, 'active', true)}
                              className="px-3 h-8 rounded-lg bg-[#18F268]/15 border border-[#18F268]/30 text-[#18F268] font-semibold text-xs cursor-pointer"
                            >
                              Reinstate
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'fraud' && (
        <div className="bg-[#0E1218] border border-white/[0.08] rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-bold text-white">Anti-Fraud Detection Log</h2>
          {!overview || overview.fraudAlerts.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center border-t border-white/[0.06]">
              No fraudulent activity or replay attempts detected.
            </p>
          ) : (
            <div className="overflow-x-auto border-t border-white/[0.06]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/[0.06] text-slate-400">
                    <th className="py-3 pr-3 font-medium">Event &amp; User</th>
                    <th className="py-3 px-3 font-medium">Details</th>
                    <th className="py-3 px-3 font-medium">Severity</th>
                    <th className="py-3 pl-3 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {overview.fraudAlerts.map((f) => (
                    <tr key={f.id}>
                      <td className="py-3 pr-3">
                        <p className="font-mono-tabular font-semibold text-white">
                          {f.eventType}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {f.userEmail || f.userId} · {new Date(f.createdAt).toLocaleString()}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-slate-300 max-w-md">{f.details}</td>
                      <td className="py-3 px-3">
                        <span
                          className={`font-semibold uppercase ${
                            f.severity === 'high'
                              ? 'text-red-400'
                              : f.severity === 'medium'
                              ? 'text-[#F5B82E]'
                              : 'text-slate-300'
                          }`}
                        >
                          {f.severity}
                        </span>
                      </td>
                      <td className="py-3 pl-3 text-right">
                        {f.resolved ? (
                          <span className="text-slate-400">Resolved</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleResolveFraud(f.id)}
                            className="px-3 h-8 rounded-lg bg-[#161C24] border border-white/[0.1] text-white font-medium text-xs cursor-pointer"
                          >
                            Mark Resolved
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
