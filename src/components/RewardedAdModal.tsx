import React, { useEffect, useState } from 'react';
import { X, ShieldCheck, ExternalLink, Volume2, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { AdCompleteResponse, AdSessionStartResponse } from '../types';

interface RewardedAdModalProps {
  session: AdSessionStartResponse;
  token: string;
  onClose: () => void;
  onCompleted: (result: AdCompleteResponse) => void;
}

export function RewardedAdModal({
  session,
  token,
  onClose,
  onCompleted,
}: RewardedAdModalProps) {
  const [secondsLeft, setSecondsLeft] = useState<number>(session.minDurationSec);
  const [visibilityInterrupted, setVisibilityInterrupted] = useState(false);
  const [clickedAd, setClickedAd] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState<AdCompleteResponse | null>(null);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden' && secondsLeft > 0 && !receipt) {
        setVisibilityInterrupted(true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [secondsLeft, receipt]);

  useEffect(() => {
    if (receipt || secondsLeft <= 0 || visibilityInterrupted) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [secondsLeft, receipt, visibilityInterrupted]);

  const progressPct = Math.min(
    100,
    Math.round(((session.minDurationSec - secondsLeft) / session.minDurationSec) * 100)
  );

  const handleClaim = async () => {
    setError('');
    setClaiming(true);
    try {
      const result = await apiRequest<AdCompleteResponse>(
        '/api/ads/complete',
        {
          method: 'POST',
          body: JSON.stringify({
            sessionId: session.sessionId,
            nonce: session.nonce,
            clickedAd,
            visibilityInterrupted,
          }),
        },
        token
      );
      setReceipt(result);
      onCompleted(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setClaiming(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-xl bg-[#0E1218] border border-white/[0.12] rounded-2xl overflow-hidden shadow-2xl">
        {/* Top Ad Header */}
        <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#F5B82E] truncate">
              {session.campaign.network} · {session.campaign.adUnitId}
            </p>
            <p className="text-sm font-semibold text-white truncate">
              {session.campaign.title}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close ad player"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-[#161C24] text-slate-300 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Media Viewport */}
        <div className="relative h-56 sm:h-64 bg-[#07090C]">
          <img
            src={session.campaign.bannerImage}
            alt={session.campaign.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#07090C] via-[#07090C]/35 to-black/50" />

          <div className="absolute top-4 left-4 right-4 flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-white bg-black/70 px-3 py-1.5 rounded-lg border border-white/10">
              Sponsored · {session.campaign.advertiser}
            </span>
            <span className="text-xs font-mono-tabular font-semibold text-[#18F268] bg-black/75 px-3 py-1.5 rounded-lg border border-[#18F268]/30">
              {secondsLeft > 0 ? `${secondsLeft}s remaining` : 'View Complete'}
            </span>
          </div>

          <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-4">
            <div>
              <p className="text-xs text-slate-300 flex items-center gap-1.5">
                <Volume2 className="w-3.5 h-3.5 text-[#18F268]" />
                <span>Rewarded Video Playback</span>
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Complete full video to earn 50% net revenue share. Ad clicks are never rewarded.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setClickedAd(true)}
              className="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-medium text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{clickedAd ? 'Info Opened (0 Bonus)' : 'Learn More'}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="h-1.5 w-full bg-[#161C24]">
          <div
            className="h-full bg-[#18F268] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Verification & Receipt Body */}
        <div className="p-5 sm:p-6 space-y-4">
          {visibilityInterrupted && !receipt && (
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-200 leading-relaxed">
                <p className="font-semibold text-amber-300">Playback Paused (Tab Backgrounded)</p>
                <p className="mt-1">
                  AdMob rewarded policy requires active foreground viewing. Close and start a clean
                  ad session to earn a valid reward.
                </p>
              </div>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
              {error}
            </div>
          )}

          {receipt ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3 p-4 rounded-xl bg-[#18F268]/10 border border-[#18F268]/30">
                <CheckCircle2 className="w-5 h-5 text-[#18F268] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-white">
                    +{receipt.coinsAwarded} Coins Entered SSV Settlement
                  </p>
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">{receipt.message}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-white/[0.07]">
                <div>
                  <p className="text-[11px] text-slate-400">Gross Ad Rev</p>
                  <p className="text-sm font-semibold text-white font-mono-tabular">
                    ₹{receipt.grossRevenueInr.toFixed(4)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">Net Ad Rev</p>
                  <p className="text-sm font-semibold text-white font-mono-tabular">
                    ₹{receipt.netRevenueInr.toFixed(4)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">Your 50% Share</p>
                  <p className="text-sm font-semibold text-[#18F268] font-mono-tabular">
                    ₹{receipt.userShareInr.toFixed(4)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">Owner 50% Share</p>
                  <p className="text-sm font-semibold text-[#F5B82E] font-mono-tabular">
                    ₹{receipt.ownerShareInr.toFixed(4)}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-full h-11 rounded-xl bg-[#18F268] hover:bg-[#14d95c] text-[#050806] font-bold text-sm transition-colors cursor-pointer"
              >
                Done &amp; Return to Dashboard
              </button>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <ShieldCheck className="w-4 h-4 text-[#18F268] shrink-0" />
                <span>Single-use nonce active · Server timer enforced</span>
              </div>
              <button
                type="button"
                disabled={secondsLeft > 0 || claiming || visibilityInterrupted}
                onClick={handleClaim}
                className="px-5 h-11 rounded-xl bg-[#18F268] hover:bg-[#14d95c] disabled:bg-[#1B232D] disabled:text-slate-500 text-[#050806] font-bold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {claiming
                  ? 'Verifying Server Signature...'
                  : secondsLeft > 0
                  ? `Unlocking in ${secondsLeft}s`
                  : 'Claim Verified Reward'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
