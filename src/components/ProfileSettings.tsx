import React, { useState } from 'react';
import { ShieldCheck, LogOut, Save, CheckCircle2, AlertCircle } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { PWAInstallButton } from './PWAInstallButton';
import type { UserProfile } from '../types';

interface ProfileSettingsProps {
  user: UserProfile;
  token: string;
  onUserUpdated: (user: UserProfile) => void;
  onLogout: () => void;
}

export function ProfileSettings({
  user,
  token,
  onUserUpdated,
  onLogout,
}: ProfileSettingsProps) {
  const [fullName, setFullName] = useState(user.fullName);
  const [upiId, setUpiId] = useState(user.upiId);
  const [bankHolder, setBankHolder] = useState(user.bankHolder);
  const [bankAccount, setBankAccount] = useState(user.bankAccount);
  const [bankIfsc, setBankIfsc] = useState(user.bankIfsc);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaved(false);
    setSaving(true);
    try {
      const res = await apiRequest<{ user: UserProfile }>(
        '/api/auth/profile',
        {
          method: 'PATCH',
          body: JSON.stringify({
            fullName,
            upiId,
            bankHolder,
            bankAccount,
            bankIfsc,
          }),
        },
        token
      );
      onUserUpdated(res.user);
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Identity Card */}
      <div className="lg:col-span-4 bg-[#0E1218] border border-white/[0.08] rounded-2xl p-6 space-y-5">
        <div className="flex items-center gap-4">
          <img
            src="/src/assets/images/avatar_gamer_pro_1797228395336.jpg"
            alt={user.fullName}
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-2xl object-cover border border-white/[0.12] shrink-0"
          />
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-white truncate">{user.fullName}</h2>
            <p className="text-xs text-slate-400 truncate">{user.email}</p>
            <p className="text-xs text-slate-400 font-mono-tabular mt-0.5">+91 {user.mobile}</p>
          </div>
        </div>

        <div className="pt-4 border-t border-white/[0.07] space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Account Standing</span>
            <span
              className={`font-semibold ${
                user.status === 'active'
                  ? 'text-[#18F268]'
                  : user.status === 'flagged'
                  ? 'text-[#F5B82E]'
                  : 'text-red-400'
              }`}
            >
              {user.status === 'active'
                ? 'Verified Active'
                : user.status === 'flagged'
                ? 'Under Review'
                : 'Suspended'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Anti-Fraud Risk Score</span>
            <span className="font-mono-tabular text-white">{user.riskScore} / 100</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Role</span>
            <span className="font-medium text-white capitalize">{user.role}</span>
          </div>
        </div>

        <div className="space-y-2.5">
          <PWAInstallButton />
          <button
            type="button"
            onClick={onLogout}
            className="w-full h-11 rounded-xl bg-[#161C24] hover:bg-red-500/15 border border-white/[0.09] hover:border-red-500/35 text-xs font-semibold text-slate-200 hover:text-red-300 flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out Safely</span>
          </button>
        </div>
      </div>

      {/* Account & Payout Settings Form */}
      <div className="lg:col-span-8 bg-[#0E1218] border border-white/[0.08] rounded-2xl p-6 space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-white">Profile &amp; Saved Payout Settings</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Save your default UPI ID or Bank Account for faster verified withdrawals
            </p>
          </div>
          <ShieldCheck className="w-5 h-5 text-[#18F268] shrink-0" />
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {saved && (
          <div className="p-3.5 rounded-xl bg-[#18F268]/10 border border-[#18F268]/30 text-xs text-[#18F268] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Profile and payout preferences saved.</span>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Full Name
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#07090C] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-[#18F268]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Default UPI ID
              </label>
              <input
                type="text"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="name@okaxis"
                className="w-full h-11 px-3.5 rounded-xl bg-[#07090C] border border-white/[0.1] text-sm text-white font-mono-tabular placeholder:text-slate-500 focus:outline-none focus:border-[#18F268]"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-white/[0.07] grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Bank Account Holder
              </label>
              <input
                type="text"
                value={bankHolder}
                onChange={(e) => setBankHolder(e.target.value)}
                placeholder="Account holder name"
                className="w-full h-11 px-3.5 rounded-xl bg-[#07090C] border border-white/[0.1] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#18F268]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Bank Account Number
              </label>
              <input
                type="text"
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
                value={bankIfsc}
                onChange={(e) => setBankIfsc(e.target.value.toUpperCase())}
                placeholder="HDFC0001234"
                className="w-full h-11 px-3.5 rounded-xl bg-[#07090C] border border-white/[0.1] text-sm text-white font-mono-tabular uppercase placeholder:text-slate-500 focus:outline-none focus:border-[#18F268]"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-6 h-11 rounded-xl bg-[#18F268] hover:bg-[#14d95c] disabled:opacity-50 text-[#050806] font-bold text-sm flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Settings'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
