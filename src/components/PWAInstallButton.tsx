import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  return (
    <>
      {isInstallable ? (
        <button
          type="button"
          onClick={install}
          className="w-full h-10 rounded-xl bg-[#161C24] hover:bg-[#1E2632] border border-[#18F268]/35 text-xs font-semibold text-[#18F268] flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>Install App on Phone</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className="w-full h-10 rounded-xl bg-[#161C24] hover:bg-[#1E2632] border border-white/[0.1] text-xs font-semibold text-slate-200 flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <Smartphone className="w-4 h-4 text-[#18F268]" />
          <span>How to Install on Phone</span>
        </button>
      )}

      {showGuide && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#0E1218] border border-white/[0.12] rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h3 className="text-lg font-bold text-white">Install Money Earning App</h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-[#161C24] text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {isIOS ? (
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                1. Tap the <strong>Share</strong> icon in Safari.<br />
                2. Scroll down and select <strong>Add to Home Screen</strong>.
              </p>
            ) : (
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                1. Open the app URL directly in <strong>Google Chrome</strong> on Android (outside
                the preview frame).<br />
                2. Tap the <strong>⋮</strong> menu in the top-right corner and choose{' '}
                <strong>Install app</strong> or <strong>Add to Home screen</strong>.
              </p>
            )}
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full h-11 rounded-xl bg-[#18F268] text-[#050806] font-bold text-xs cursor-pointer"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
}
