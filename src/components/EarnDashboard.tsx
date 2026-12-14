import React from 'react';
import { Play, ShieldCheck, Coins, Clock, AlertCircle, HelpCircle } from 'lucide-react';
import type { AdCampaign, PlatformSettings, UserProfile } from '../types';

interface EarnDashboardProps {
  user: UserProfile;
  campaigns: AdCampaign[];
  settings: PlatformSettings;
  cooldownLeft: number;
  startingCampaignId: string | null;
  error: string;
  onStartAd: (campaignId: string) => void;
  onNavigateWallet: () => void;
  onNavigateQuiz: () => void;
}

export function EarnDashboard({
  user,
  campaigns,
  settings,
  cooldownLeft,
  startingCampaignId,
  error,
  onStartAd,
  onNavigateWallet,
  onNavigateQuiz,
}: EarnDashboardProps) {
  const remainingAds = Math.max(0, user.dailyAdLimit - user.adsWatchedToday);
  const inrAvailable = (user.availableCoins / settings.coinsPerInr).toFixed(2);
  const inrPending = (user.pendingCoins / settings.coinsPerInr).toFixed(2);

  return (
    <div className="space-y-8">
      {/* Hero Split Banner */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-[#0E1218] border border-white/[0.08] rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <p className="text-xs font-medium text-[#18F268] tracking-wide">
              AdMob Rewarded Arena · 50% User Share · Server-Side Nonce Verification
            </p>
            <h1 className="text-2xl sm:text-4xl font-bold text-white tracking-tight text-balance">
              Turn Verified Video Completions Into Real Rewards
            </h1>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
              Watch eligible rewarded video placements from start to finish. Net advertising
              revenue varies dynamically by advertiser auction eCPM and is split evenly: 50% to
              your wallet and 50% to the app owner.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={remainingAds <= 0 || cooldownLeft > 0 || campaigns.length === 0 || Boolean(startingCampaignId)}
              onClick={() => campaigns[0] && onStartAd(campaigns[0].id)}
              className="px-6 h-12 rounded-xl bg-[#18F268] hover:bg-[#14d95c] disabled:bg-[#1A212B] disabled:text-slate-500 text-[#050806] font-bold text-sm flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>
                {cooldownLeft > 0
                  ? `Next Ad Ready in ${cooldownLeft}s`
                  : remainingAds <= 0
                  ? 'Daily Ad Limit Reached'
                  : 'Watch Next Rewarded Ad'}
              </span>
            </button>

            <button
              type="button"
              onClick={onNavigateQuiz}
              className="px-5 h-12 rounded-xl bg-[#161C24] hover:bg-[#1D2530] border border-white/[0.09] text-sm font-semibold text-white flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <HelpCircle className="w-4 h-4 text-[#18F268]" />
              <span>Play Math Quiz</span>
            </button>

            <button
              type="button"
              onClick={onNavigateWallet}
              className="px-5 h-12 rounded-xl bg-[#161C24] hover:bg-[#1D2530] border border-white/[0.09] text-sm font-semibold text-white flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Coins className="w-4 h-4 text-[#F5B82E]" />
              <span>Wallet</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 bg-[#0E1218] border border-white/[0.08] rounded-2xl overflow-hidden relative min-h-[220px]">
          <img
            src="/src/assets/images/hero_vault_arena_1797228394858.jpg"
            alt="Gaming reward vault"
            referrerPolicy="no-referrer"
            className="w-full h-full lg:h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#07090C]/90 via-[#07090C]/20 to-transparent" />
          <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between gap-4">
            <div>
              <p className="text-xs text-slate-300">Conversion Rate</p>
              <p className="text-lg font-bold text-[#F5B82E] font-mono-tabular">
                {settings.coinsPerInr} Coins = ₹1.00 INR
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-300">Min Payout</p>
              <p className="text-lg font-bold text-white font-mono-tabular">
                {settings.minWithdrawalCoins.toLocaleString()} Coins
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Full-Width 4-Column KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0E1218] border border-white/[0.08] rounded-2xl p-5">
          <p className="text-xs text-slate-400">Available Balance</p>
          <p className="text-2xl font-bold text-[#18F268] font-mono-tabular mt-1.5">
            {user.availableCoins.toLocaleString()} <span className="text-xs font-medium text-slate-400">Coins</span>
          </p>
          <p className="text-xs text-slate-400 font-mono-tabular mt-1">≈ ₹{inrAvailable} INR</p>
        </div>

        <div className="bg-[#0E1218] border border-white/[0.08] rounded-2xl p-5">
          <p className="text-xs text-slate-400">Pending SSV Clearance</p>
          <p className="text-2xl font-bold text-[#F5B82E] font-mono-tabular mt-1.5">
            {user.pendingCoins.toLocaleString()} <span className="text-xs font-medium text-slate-400">Coins</span>
          </p>
          <p className="text-xs text-slate-400 font-mono-tabular mt-1">≈ ₹{inrPending} INR</p>
        </div>

        <div className="bg-[#0E1218] border border-white/[0.08] rounded-2xl p-5">
          <p className="text-xs text-slate-400">Daily Earning Quota</p>
          <p className="text-2xl font-bold text-white font-mono-tabular mt-1.5">
            {user.adsWatchedToday} / {user.dailyAdLimit}
          </p>
          <p className="text-xs text-slate-400 mt-1">{remainingAds} eligible views remaining today</p>
        </div>

        <div className="bg-[#0E1218] border border-white/[0.08] rounded-2xl p-5">
          <p className="text-xs text-slate-400">Lifetime Verified Earnings</p>
          <p className="text-2xl font-bold text-white font-mono-tabular mt-1.5">
            ₹{user.totalEarnedInr.toFixed(2)}
          </p>
          <p className="text-xs text-slate-400 font-mono-tabular mt-1">
            {user.totalEarnedCoins.toLocaleString()} Coins credited
          </p>
        </div>
      </section>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center gap-3 text-sm text-red-300">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Available Rewarded Video Campaigns */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold text-white">Available Rewarded Video Ads</h2>
            <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
              AdMob Rewarded Policy · Variable eCPM payout · Clicks do not award coins
            </p>
          </div>
          {cooldownLeft > 0 && (
            <div className="flex items-center gap-1.5 text-xs font-mono-tabular text-[#F5B82E]">
              <Clock className="w-3.5 h-3.5" />
              <span>Anti-bot cooldown: {cooldownLeft}s</span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {campaigns.map((camp) => {
            const isStarting = startingCampaignId === camp.id;
            const disabled = remainingAds <= 0 || cooldownLeft > 0 || Boolean(startingCampaignId);
            return (
              <div
                key={camp.id}
                className="bg-[#0E1218] border border-white/[0.08] rounded-2xl overflow-hidden flex flex-col justify-between"
              >
                <div className="relative h-44 bg-[#121822]">
                  <img
                    src={camp.bannerImage}
                    alt={camp.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0E1218] via-[#0E1218]/30 to-transparent" />
                </div>

                <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <p className="text-xs text-slate-400">
                      {camp.network} · {camp.category} · {camp.durationSec}s Video
                    </p>
                    <h3 className="text-lg font-bold text-white mt-1">{camp.title}</h3>
                    <p className="text-xs text-slate-400 mt-1">
                      Sponsor: {camp.advertiser} · Est. Share: {camp.estCoinRange}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-white/[0.07] flex items-center justify-between gap-4">
                    <span className="text-xs font-mono-tabular text-slate-400 truncate max-w-[190px]">
                      {camp.adUnitId}
                    </span>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onStartAd(camp.id)}
                      className="px-4 min-h-[44px] rounded-xl bg-[#18F268] hover:bg-[#14d95c] disabled:bg-[#1B232D] disabled:text-slate-500 text-[#050806] font-bold text-xs flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>
                        {isStarting
                          ? 'Starting...'
                          : cooldownLeft > 0
                          ? `Wait ${cooldownLeft}s`
                          : remainingAds <= 0
                          ? 'Limit Reached'
                          : 'Watch Ad'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Transparent 50/50 Revenue Sharing Disclosure */}
      <section className="bg-[#0E1218] border border-white/[0.08] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-[#F5B82E] shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-bold text-white">
              Transparent 50/50 Net Ad Revenue Policy
            </h3>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed max-w-3xl">
              Actual earnings depend on verified ad network auction eCPM, region, and advertiser
              demand—fixed coin amounts are never promised. After network fees, 50% of net
              revenue is credited to your user wallet and 50% goes to the app owner. Fraudulent
              views, automated bots, or premature claims are blocked server-side.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
