import React, { useState } from 'react';
import {
  Wallet,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  AlertCircle,
  Landmark,
  Smartphone,
  Gamepad2,
  Gift,
  Copy,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type {
  PlatformSettings,
  RewardLedgerEntry,
  UserProfile,
  WithdrawalMethod,
  WithdrawalRecord,
} from '../types';

interface WalletSectionProps {
  user: UserProfile;
  settings: PlatformSettings;
  ledger: RewardLedgerEntry[];
  withdrawals: WithdrawalRecord[];
  token: string;
  onRefreshWallet: () => Promise<void>;
  onUserUpdated: (user: UserProfile) => void;
}

export function WalletSection({
  user,
  settings,
  ledger,
  withdrawals,
  token,
  onRefreshWallet,
  onUserUpdated,
}: WalletSectionProps) {
  const [historyTab, setHistoryTab] = useState<'earnings' | 'withdrawals'>('earnings');
  const [method, setMethod] = useState<WithdrawalMethod>('upi');
  const [coinsAmount, setCoinsAmount] = useState<string>(String(settings.minWithdrawalCoins));
  const [upiId, setUpiId] = useState<string>(user.upiId || '');
  const [bankHolder, setBankHolder] = useState<string>(user.bankHolder || '');
  const [bankAccount, setBankAccount] = useState<string>(user.bankAccount || '');
  const [bankIfsc, setBankIfsc] = useState<string>(user.bankIfsc || '');
  const [deliveryEmail, setDeliveryEmail] = useState<string>(user.email || '');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleCopyCode = async (id: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        withdrawalId: string;
        user: UserProfile;
        message: string;
      }>(
        '/api/withdrawals',
        {
          method: 'POST',
          body: JSON.stringify({
            method,
            coinsAmount: Number(coinsAmount),
            upiId,
            bankHolder,
            bankAccount,
            bankIfsc,
            deliveryEmail,
          }),
        },
        token
      );
      onUserUpdated(res.user);
      setSuccessMsg(res.message);
      await onRefreshWallet();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Withdrawal failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const parsedCoins = Number(coinsAmount) || 0;
  const previewInr = (parsedCoins / settings.coinsPerInr).toFixed(2);

  return (
    <div className="space-y-8">
      {/* Wallet Top Summary */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0E1218] border border-white/[0.08] rounded-2xl p-5">
          <p className="text-xs text-slate-400">Available to Withdraw</p>
          <p className="text-2xl font-bold text-[#18F268] font-mono-tabular mt-1.5">
            {user.availableCoins.toLocaleString()} Coins
          </p>
          <p className="text-xs text-slate-400 font-mono-tabular mt-1">
            ₹{(user.availableCoins / settings.coinsPerInr).toFixed(2)} INR
          </p>
        </div>

        <div className="bg-[#0E1218] border border-white/[0.08] rounded-2xl p-5">
          <p className="text-xs text-slate-400">Pending Rewards (SSV)</p>
          <p className="text-2xl font-bold text-[#F5B82E] font-mono-tabular mt-1.5">
            {user.pendingCoins.toLocaleString()} Coins
          </p>
          <p className="text-xs text-slate-400 mt-1">
            Clears automatically after SSV check
          </p>
        </div>

        <div className="bg-[#0E1218] border border-white/[0.08] rounded-2xl p-5">
          <p className="text-xs text-slate-400">Total Verified Earnings</p>
          <p className="text-2xl font-bold text-white font-mono-tabular mt-1.5">
            ₹{user.totalEarnedInr.toFixed(2)}
          </p>
          <p className="text-xs text-slate-400 font-mono-tabular mt-1">
            {user.totalEarnedCoins.toLocaleString()} Coins lifetime
          </p>
        </div>

        <div className="bg-[#0E1218] border border-white/[0.08] rounded-2xl p-5">
          <p className="text-xs text-slate-400">Minimum Withdrawal</p>
          <p className="text-2xl font-bold text-white font-mono-tabular mt-1.5">
            {settings.minWithdrawalCoins.toLocaleString()} Coins
          </p>
          <p className="text-xs text-slate-400 font-mono-tabular mt-1">
            ₹{(settings.minWithdrawalCoins / settings.coinsPerInr).toFixed(2)} INR minimum
          </p>
        </div>
      </section>

      {/* Withdrawal Form + History Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Withdrawal Request Card */}
        <div className="lg:col-span-5 bg-[#0E1218] border border-white/[0.08] rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Wallet className="w-5 h-5 text-[#18F268]" />
                <span>Withdraw &amp; Redeem Gifts</span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                UPI, Bank Transfer, Google Play Redeem Code &amp; Flipkart E-Gift Card
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 p-1.5 bg-[#07090C] border border-white/[0.08] rounded-xl">
            <button
              type="button"
              onClick={() => setMethod('upi')}
              className={`min-h-[42px] px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                method === 'upi'
                  ? 'bg-[#18F268] text-[#050806]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5 shrink-0" />
              <span>UPI Instant</span>
            </button>
            <button
              type="button"
              onClick={() => setMethod('bank')}
              className={`min-h-[42px] px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                method === 'bank'
                  ? 'bg-[#18F268] text-[#050806]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Landmark className="w-3.5 h-3.5 shrink-0" />
              <span>Bank Account</span>
            </button>
            <button
              type="button"
              onClick={() => setMethod('google_play')}
              className={`min-h-[42px] px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                method === 'google_play'
                  ? 'bg-[#18F268] text-[#050806]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Gamepad2 className="w-3.5 h-3.5 shrink-0" />
              <span>Google Play</span>
            </button>
            <button
              type="button"
              onClick={() => setMethod('flipkart')}
              className={`min-h-[42px] px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                method === 'flipkart'
                  ? 'bg-[#F5B82E] text-[#050806]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Gift className="w-3.5 h-3.5 shrink-0" />
              <span>Flipkart Gift</span>
            </button>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3.5 rounded-xl bg-[#18F268]/10 border border-[#18F268]/30 text-xs text-[#18F268] flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          <form onSubmit={handleWithdraw} className="space-y-4">
            {(method === 'google_play' || method === 'flipkart') && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Quick Voucher Denomination
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {[10, 50, 100, 500].map((inrVal) => {
                    const reqCoins = inrVal * settings.coinsPerInr;
                    const belowMin = reqCoins < settings.minWithdrawalCoins;
                    const isSelected = Number(coinsAmount) === reqCoins;
                    return (
                      <button
                        key={inrVal}
                        type="button"
                        disabled={belowMin}
                        onClick={() => setCoinsAmount(String(reqCoins))}
                        className={`h-10 rounded-lg border text-xs font-mono-tabular font-semibold transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                          isSelected
                            ? 'bg-[#18F268]/15 border-[#18F268] text-[#18F268]'
                            : 'bg-[#07090C] border-white/[0.1] text-slate-200 hover:border-white/25'
                        }`}
                      >
                        ₹{inrVal}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label className="font-medium text-slate-300">Coins to Redeem</label>
                <span className="font-mono-tabular text-[#F5B82E]">= ₹{previewInr} INR</span>
              </div>
              <input
                type="number"
                min={settings.minWithdrawalCoins}
                step={1}
                required
                value={coinsAmount}
                onChange={(e) => setCoinsAmount(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#07090C] border border-white/[0.1] text-sm text-white font-mono-tabular focus:outline-none focus:border-[#18F268]"
              />
            </div>

            {method === 'upi' ? (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  UPI ID
                </label>
                <input
                  type="text"
                  required
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="yourname@okaxis"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#07090C] border border-white/[0.1] text-sm text-white font-mono-tabular placeholder:text-slate-500 focus:outline-none focus:border-[#18F268]"
                />
              </div>
            ) : method === 'bank' ? (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Account Holder Name
                  </label>
                  <input
                    type="text"
                    required
                    value={bankHolder}
                    onChange={(e) => setBankHolder(e.target.value)}
                    placeholder="Full name as on bank passbook"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#07090C] border border-white/[0.1] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#18F268]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Bank Account Number
                  </label>
                  <input
                    type="text"
                    required
                    value={bankAccount}
                    onChange={(e) => setBankAccount(e.target.value)}
                    placeholder="9–18 digits"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#07090C] border border-white/[0.1] text-sm text-white font-mono-tabular placeholder:text-slate-500 focus:outline-none focus:border-[#18F268]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    IFSC Code
                  </label>
                  <input
                    type="text"
                    required
                    value={bankIfsc}
                    onChange={(e) => setBankIfsc(e.target.value.toUpperCase())}
                    placeholder="HDFC0001234"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#07090C] border border-white/[0.1] text-sm text-white font-mono-tabular uppercase placeholder:text-slate-500 focus:outline-none focus:border-[#18F268]"
                  />
                </div>
              </>
            ) : (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  {method === 'google_play'
                    ? 'Google Play Code Delivery Email'
                    : 'Flipkart Gift Card Delivery Email'}
                </label>
                <input
                  type="email"
                  required
                  value={deliveryEmail}
                  onChange={(e) => setDeliveryEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#07090C] border border-white/[0.1] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#18F268]"
                />
                <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">
                  Once approved by Admin, your redeem code also unlocks directly inside your
                  Withdrawal History with one-tap copy.
                </p>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || user.availableCoins < settings.minWithdrawalCoins}
              className="w-full h-12 rounded-xl bg-[#18F268] hover:bg-[#14d95c] disabled:bg-[#1B232D] disabled:text-slate-500 text-[#050806] font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>
                {submitting
                  ? 'Submitting Secure Request...'
                  : user.availableCoins < settings.minWithdrawalCoins
                  ? `Need ${settings.minWithdrawalCoins - user.availableCoins} More Coins`
                  : 'Submit Withdrawal Request'}
              </span>
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </form>
        </div>

        {/* History Ledger Card */}
        <div className="lg:col-span-7 bg-[#0E1218] border border-white/[0.08] rounded-2xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-white">Transparent Ledger</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Every ad impression split (50% User / 50% Owner) &amp; payout status
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#07090C] border border-white/[0.08] rounded-xl">
              <button
                type="button"
                onClick={() => setHistoryTab('earnings')}
                className={`px-3.5 min-h-[38px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  historyTab === 'earnings'
                    ? 'bg-[#1D2530] text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                50/50 Earning History
              </button>
              <button
                type="button"
                onClick={() => setHistoryTab('withdrawals')}
                className={`px-3.5 min-h-[38px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  historyTab === 'withdrawals'
                    ? 'bg-[#1D2530] text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Withdrawals ({withdrawals.length})
              </button>
            </div>
          </div>

          {historyTab === 'earnings' ? (
            ledger.length === 0 ? (
              <div className="py-12 text-center border-t border-white/[0.06]">
                <p className="text-sm font-medium text-slate-300">No rewarded ad views yet</p>
                <p className="text-xs text-slate-500 mt-1">
                  Watch an eligible rewarded video in Earn Ads to see your 50/50 split breakdown.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto border-t border-white/[0.06]">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/[0.06] text-[11px] text-slate-400">
                      <th className="py-3 pr-3 font-medium">Campaign</th>
                      <th className="py-3 px-3 font-medium text-right">Net Rev</th>
                      <th className="py-3 px-3 font-medium text-right">Your 50%</th>
                      <th className="py-3 px-3 font-medium text-right">Owner 50%</th>
                      <th className="py-3 pl-3 font-medium text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05] text-xs">
                    {ledger.map((row) => (
                      <tr key={row.id} className="hover:bg-white/[0.02]">
                        <td className="py-3 pr-3">
                          <p className="font-medium text-white">{row.advertiser}</p>
                          <p className="text-[11px] text-slate-400 font-mono-tabular">
                            {new Date(row.createdAt).toLocaleTimeString()} · +{row.coinsCredited} Coins
                          </p>
                        </td>
                        <td className="py-3 px-3 text-right font-mono-tabular text-slate-300">
                          ₹{row.netRevenueInr.toFixed(4)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-tabular text-[#18F268]">
                          ₹{row.userShareInr.toFixed(4)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-tabular text-[#F5B82E]">
                          ₹{row.ownerShareInr.toFixed(4)}
                        </td>
                        <td className="py-3 pl-3 text-right">
                          <span
                            className={`inline-flex items-center gap-1 font-medium ${
                              row.status === 'verified'
                                ? 'text-[#18F268]'
                                : row.status === 'pending'
                                ? 'text-[#F5B82E]'
                                : 'text-red-400'
                            }`}
                          >
                            {row.status === 'pending' ? (
                              <Clock className="w-3 h-3" />
                            ) : (
                              <CheckCircle2 className="w-3 h-3" />
                            )}
                            <span>{row.status === 'verified' ? 'Verified' : row.status === 'pending' ? 'Pending SSV' : 'Revoked'}</span>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : withdrawals.length === 0 ? (
            <div className="py-12 text-center border-t border-white/[0.06]">
              <p className="text-sm font-medium text-slate-300">No withdrawal requests yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Reach the minimum limit and submit a UPI or Bank payout request.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto border-t border-white/[0.06]">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.06] text-[11px] text-slate-400">
                    <th className="py-3 pr-3 font-medium">Method &amp; Destination</th>
                    <th className="py-3 px-3 font-medium text-right">Coins</th>
                    <th className="py-3 px-3 font-medium text-right">Amount</th>
                    <th className="py-3 pl-3 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05] text-xs">
                  {withdrawals.map((w) => {
                    const isVoucher = w.method === 'google_play' || w.method === 'flipkart';
                    const methodLabel =
                      w.method === 'google_play'
                        ? 'Google Play Code'
                        : w.method === 'flipkart'
                        ? 'Flipkart Gift Card'
                        : w.method.toUpperCase();
                    return (
                      <tr key={w.id} className="hover:bg-white/[0.02]">
                        <td className="py-3 pr-3">
                          <p className="font-medium text-white">
                            {methodLabel} · {w.destinationMasked}
                          </p>
                          <p className="text-[11px] text-slate-400 font-mono-tabular">
                            {new Date(w.createdAt).toLocaleDateString()}
                            {w.utrReference && !isVoucher ? ` · UTR ${w.utrReference}` : ''}
                          </p>
                          {isVoucher && w.status === 'approved' && w.utrReference && (
                            <div className="mt-1.5 flex items-center gap-2">
                              <span className="font-mono-tabular text-xs font-bold text-[#F5B82E]">
                                Code: {w.utrReference}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopyCode(w.id, w.utrReference)}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#18F268] hover:underline cursor-pointer"
                              >
                                <Copy className="w-3 h-3" />
                                <span>{copiedId === w.id ? 'Copied' : 'Copy'}</span>
                              </button>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-tabular text-slate-300">
                          {w.coinsAmount.toLocaleString()}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-tabular text-white font-semibold">
                          ₹{w.inrAmount.toFixed(2)}
                        </td>
                        <td className="py-3 pl-3 text-right">
                          <span
                            className={`font-medium ${
                              w.status === 'approved'
                                ? 'text-[#18F268]'
                                : w.status === 'pending'
                                ? 'text-[#F5B82E]'
                                : 'text-red-400'
                            }`}
                          >
                            {w.status === 'approved'
                              ? isVoucher
                                ? 'Code Delivered'
                                : 'Paid'
                              : w.status === 'pending'
                              ? 'Pending Review'
                              : 'Rejected (Refunded)'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
