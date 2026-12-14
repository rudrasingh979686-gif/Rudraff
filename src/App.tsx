import React, { useCallback, useEffect, useState } from 'react';
import { Tv, Wallet, UserCheck, Shield, Play, HelpCircle } from 'lucide-react';
import { MotionConfig, motion, AnimatePresence } from 'motion/react';
import { apiRequest } from './lib/api';
import { AuthGate } from './components/AuthGate';
import { EarnDashboard } from './components/EarnDashboard';
import { WalletSection } from './components/WalletSection';
import { ProfileSettings } from './components/ProfileSettings';
import { AdminDashboard } from './components/AdminDashboard';
import { RewardedAdModal } from './components/RewardedAdModal';
import { MathQuizGame } from './components/MathQuizGame';
import type {
  AdCampaign,
  AdCompleteResponse,
  AdSessionStartResponse,
  PlatformSettings,
  RewardLedgerEntry,
  UserProfile,
  WithdrawalRecord,
} from './types';

type AppTab = 'earn' | 'quiz' | 'wallet' | 'profile' | 'admin';

export default function App() {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [activeTab, setActiveTab] = useState<AppTab>('earn');

  const [publicStats, setPublicStats] = useState<{
    totalVerifiedImpressions: number;
    totalNetRevenueInr: number;
    userSharePoolInr: number;
    ownerSharePoolInr: number;
  } | null>(null);

  const [campaigns, setCampaigns] = useState<AdCampaign[]>([]);
  const [settings, setSettings] = useState<PlatformSettings>({
    minWithdrawalCoins: 500,
    dailyAdLimit: 15,
    cooldownSeconds: 15,
    coinsPerInr: 100,
    admobMode: 'test_ssv',
  });
  const [ledger, setLedger] = useState<RewardLedgerEntry[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRecord[]>([]);
  const [cooldownLeft, setCooldownLeft] = useState(0);
  const [startingCampaignId, setStartingCampaignId] = useState<string | null>(null);
  const [earnError, setEarnError] = useState('');
  const [activeAdSession, setActiveAdSession] = useState<AdSessionStartResponse | null>(null);

  const fetchPublicSummary = useCallback(async () => {
    try {
      const data = await apiRequest<{
        settings: PlatformSettings;
        transparency: {
          totalVerifiedImpressions: number;
          totalNetRevenueInr: number;
          userSharePoolInr: number;
          ownerSharePoolInr: number;
        };
        campaigns: AdCampaign[];
      }>('/api/public/summary');
      setSettings(data.settings);
      setPublicStats(data.transparency);
      setCampaigns(data.campaigns);
    } catch {
      // Keep initial defaults if offline
    }
  }, []);

  const refreshUserAndWallet = useCallback(async () => {
    if (!token) return;
    try {
      const [walletData, adData] = await Promise.all([
        apiRequest<{
          user: UserProfile;
          settings: PlatformSettings;
          ledger: RewardLedgerEntry[];
          withdrawals: WithdrawalRecord[];
        }>('/api/wallet', {}, token),
        apiRequest<{
          user: UserProfile;
          settings: PlatformSettings;
          campaigns: AdCampaign[];
        }>('/api/ads/campaigns', {}, token),
      ]);
      setUser(walletData.user);
      setSettings(walletData.settings);
      setLedger(walletData.ledger);
      setWithdrawals(walletData.withdrawals);
      setCampaigns(adData.campaigns);
      setCooldownLeft(walletData.user.cooldownRemainingSec || 0);
    } catch {
      // Token may be expired or revoked
    }
  }, [token]);

  useEffect(() => {
    fetchPublicSummary();
  }, [fetchPublicSummary]);

  useEffect(() => {
    if (token) {
      refreshUserAndWallet();
    }
  }, [token, refreshUserAndWallet]);

  // Cooldown countdown ticker
  useEffect(() => {
    if (cooldownLeft <= 0) return;
    const t = window.setInterval(() => {
      setCooldownLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [cooldownLeft]);

  // Poll to release pending SSV rewards once 8s verification window clears
  useEffect(() => {
    if (!token || !user || user.pendingCoins <= 0) return;
    const t = window.setTimeout(() => {
      refreshUserAndWallet();
    }, 8500);
    return () => window.clearTimeout(t);
  }, [token, user?.pendingCoins, refreshUserAndWallet]);

  const handleAuthenticated = (newToken: string, profile: UserProfile) => {
    setToken(newToken);
    setUser(profile);
    setCooldownLeft(profile.cooldownRemainingSec || 0);
    setActiveTab(profile.role === 'admin' ? 'admin' : 'earn');
  };

  const handleLogout = () => {
    setToken(null);
    setUser(null);
    setLedger([]);
    setWithdrawals([]);
    setActiveAdSession(null);
    setActiveTab('earn');
    fetchPublicSummary();
  };

  const handleStartAd = async (campaignId: string) => {
    if (!token) return;
    setEarnError('');
    setStartingCampaignId(campaignId);
    try {
      const session = await apiRequest<AdSessionStartResponse>(
        '/api/ads/start',
        {
          method: 'POST',
          body: JSON.stringify({
            campaignId,
            deviceFingerprint: `${navigator.language}-${screen.width}x${screen.height}`,
          }),
        },
        token
      );
      setActiveAdSession(session);
    } catch (err) {
      setEarnError(err instanceof Error ? err.message : 'Unable to load rewarded ad.');
      await refreshUserAndWallet();
    } finally {
      setStartingCampaignId(null);
    }
  };

  const handleAdCompleted = async (_result: AdCompleteResponse) => {
    await refreshUserAndWallet();
    await fetchPublicSummary();
  };

  const showMobileBottomNav = Boolean(user || activeTab === 'admin');

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#07090C] text-[#F1F5F9] flex flex-col">
        {/* Top Bar Contract: 3-Zone Desktop Header & Compact Mobile Bar */}
        <header className="sticky top-0 z-30 h-14 lg:h-16 bg-[#07090C]/90 backdrop-blur-md border-b border-white/[0.08]">
          <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
            {/* Zone 1: Single-line brand wordmark */}
            <button
              type="button"
              onClick={() => setActiveTab('earn')}
              className="text-base sm:text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer font-display"
            >
              Money Earning App
            </button>

            {/* Zone 2: Concise single-line nav links (desktop) */}
            {user ? (
              <nav className="hidden lg:flex items-center gap-6 text-sm font-medium">
                <button
                  type="button"
                  onClick={() => setActiveTab('earn')}
                  className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer py-1 border-b-2 ${
                    activeTab === 'earn'
                      ? 'text-[#18F268] border-[#18F268]'
                      : 'text-slate-400 hover:text-white border-transparent'
                  }`}
                >
                  Earn Ads
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('quiz')}
                  className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer py-1 border-b-2 ${
                    activeTab === 'quiz'
                      ? 'text-[#18F268] border-[#18F268]'
                      : 'text-slate-400 hover:text-white border-transparent'
                  }`}
                >
                  Math Quiz
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('wallet')}
                  className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer py-1 border-b-2 ${
                    activeTab === 'wallet'
                      ? 'text-[#18F268] border-[#18F268]'
                      : 'text-slate-400 hover:text-white border-transparent'
                  }`}
                >
                  Wallet
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('profile')}
                  className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer py-1 border-b-2 ${
                    activeTab === 'profile'
                      ? 'text-[#18F268] border-[#18F268]'
                      : 'text-slate-400 hover:text-white border-transparent'
                  }`}
                >
                  Profile
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('admin')}
                  className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer py-1 border-b-2 ${
                    activeTab === 'admin'
                      ? 'text-[#F5B82E] border-[#F5B82E]'
                      : 'text-slate-400 hover:text-white border-transparent'
                  }`}
                >
                  Admin Console
                </button>
              </nav>
            ) : (
              <nav className="hidden lg:flex items-center gap-6 text-sm font-medium">
                <button
                  type="button"
                  onClick={() => setActiveTab('earn')}
                  className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer py-1 border-b-2 ${
                    activeTab !== 'admin'
                      ? 'text-[#18F268] border-[#18F268]'
                      : 'text-slate-400 hover:text-white border-transparent'
                  }`}
                >
                  Player Access
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('admin')}
                  className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer py-1 border-b-2 ${
                    activeTab === 'admin'
                      ? 'text-[#F5B82E] border-[#F5B82E]'
                      : 'text-slate-400 hover:text-white border-transparent'
                  }`}
                >
                  Admin Console
                </button>
              </nav>
            )}

            {/* Zone 3: Single primary action */}
            <div className="flex items-center shrink-0">
              {user ? (
                <button
                  type="button"
                  disabled={
                    campaigns.length === 0 ||
                    cooldownLeft > 0 ||
                    user.adsWatchedToday >= user.dailyAdLimit ||
                    Boolean(startingCampaignId)
                  }
                  onClick={() => {
                    setActiveTab('earn');
                    if (campaigns[0]) handleStartAd(campaigns[0].id);
                  }}
                  className="px-4 h-9 sm:h-10 rounded-xl bg-[#18F268] hover:bg-[#14d95c] disabled:bg-[#161C24] disabled:text-slate-400 text-[#050806] text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>
                    {cooldownLeft > 0
                      ? `Ready in ${cooldownLeft}s`
                      : `${user.availableCoins.toLocaleString()} Coins`}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setActiveTab(activeTab === 'admin' ? 'earn' : 'admin')}
                  className="px-4 h-9 sm:h-10 rounded-xl bg-[#161C24] hover:bg-[#1E2530] border border-white/[0.1] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {activeTab === 'admin' ? 'Player Login' : 'Admin Portal'}
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Main Viewport */}
        <main
          className={`flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 ${
            showMobileBottomNav ? 'pb-24 lg:pb-10' : 'pb-10'
          }`}
        >
          <AnimatePresence mode="wait">
            {!user && activeTab !== 'admin' ? (
              <motion.div
                key="auth"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.16 }}
              >
                <AuthGate
                  onAuthenticated={handleAuthenticated}
                  publicStats={publicStats}
                  onOpenAdminPortal={() => setActiveTab('admin')}
                />
              </motion.div>
            ) : activeTab === 'admin' ? (
              <motion.div
                key="admin"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.16 }}
              >
                <AdminDashboard
                  token={token}
                  currentUser={user}
                  onAdminAuthenticated={handleAuthenticated}
                  onSettingsUpdated={refreshUserAndWallet}
                />
              </motion.div>
            ) : activeTab === 'quiz' && user && token ? (
              <motion.div
                key="quiz"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.16 }}
              >
                <MathQuizGame
                  token={token}
                  user={user}
                  campaigns={campaigns}
                  cooldownLeft={cooldownLeft}
                  onTriggerRewardedAd={handleStartAd}
                />
              </motion.div>
            ) : activeTab === 'wallet' && user && token ? (
              <motion.div
                key="wallet"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.16 }}
              >
                <WalletSection
                  user={user}
                  settings={settings}
                  ledger={ledger}
                  withdrawals={withdrawals}
                  token={token}
                  onRefreshWallet={refreshUserAndWallet}
                  onUserUpdated={setUser}
                />
              </motion.div>
            ) : activeTab === 'profile' && user && token ? (
              <motion.div
                key="profile"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.16 }}
              >
                <ProfileSettings
                  user={user}
                  token={token}
                  onUserUpdated={setUser}
                  onLogout={handleLogout}
                />
              </motion.div>
            ) : user ? (
              <motion.div
                key="earn"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.16 }}
              >
                <EarnDashboard
                  user={user}
                  campaigns={campaigns}
                  settings={settings}
                  cooldownLeft={cooldownLeft}
                  startingCampaignId={startingCampaignId}
                  error={earnError}
                  onStartAd={handleStartAd}
                  onNavigateWallet={() => setActiveTab('wallet')}
                  onNavigateQuiz={() => setActiveTab('quiz')}
                />
              </motion.div>
            ) : null}
          </AnimatePresence>
        </main>

        {/* Mobile Bottom Thumb-Zone Navigation (Strictly <= 15% mobile height) */}
        {showMobileBottomNav && (
          <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-[#0B0E14]/95 backdrop-blur-md border-t border-white/[0.08] grid grid-cols-5 items-center px-1">
            <button
              type="button"
              onClick={() => setActiveTab('earn')}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors cursor-pointer ${
                activeTab === 'earn' ? 'text-[#18F268]' : 'text-slate-400'
              }`}
            >
              <Tv className="w-5 h-5" />
              <span>Earn</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('quiz')}
              disabled={!user}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors cursor-pointer disabled:opacity-40 ${
                activeTab === 'quiz' ? 'text-[#18F268]' : 'text-slate-400'
              }`}
            >
              <HelpCircle className="w-5 h-5" />
              <span>Quiz</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('wallet')}
              disabled={!user}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors cursor-pointer disabled:opacity-40 ${
                activeTab === 'wallet' ? 'text-[#18F268]' : 'text-slate-400'
              }`}
            >
              <Wallet className="w-5 h-5" />
              <span>Wallet</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              disabled={!user}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors cursor-pointer disabled:opacity-40 ${
                activeTab === 'profile' ? 'text-[#18F268]' : 'text-slate-400'
              }`}
            >
              <UserCheck className="w-5 h-5" />
              <span>Profile</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('admin')}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors cursor-pointer ${
                activeTab === 'admin' ? 'text-[#F5B82E]' : 'text-slate-400'
              }`}
            >
              <Shield className="w-5 h-5" />
              <span>Admin</span>
            </button>
          </nav>
        )}

        {/* Rewarded Ad Modal */}
        {activeAdSession && token && (
          <RewardedAdModal
            session={activeAdSession}
            token={token}
            onClose={() => {
              setActiveAdSession(null);
              refreshUserAndWallet();
            }}
            onCompleted={handleAdCompleted}
          />
        )}
      </div>
    </MotionConfig>
  );
}
