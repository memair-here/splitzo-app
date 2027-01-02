import {Check, Compass, Copy, Download, PlusSquare, Share, X} from 'lucide-react';
import {useEffect, useState} from 'react';
import {createPortal} from 'react-dom';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {copyToClipboard} from '../lib/storage';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({compact = false}: PWAInstallButtonProps) {
  const {isInstallable, isInstalled, isIOS, isIOSSafari, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [showAndroidBanner, setShowAndroidBanner] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    if (isInstalled || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('install') !== '1') return;

    if (isIOS) {
      setShowIOSGuide(true);
    } else if (isInstallable) {
      setShowAndroidBanner(true);
    }
  }, [isInstalled, isIOS, isInstallable]);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    const androidModal = showAndroidBanner
      ? createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center"
            role="dialog"
            aria-modal="true"
            onClick={() => setShowAndroidBanner(false)}
          >
            <div
              className="animate-splitzo-spring w-full max-w-sm rounded-3xl border border-violet-400/30 bg-white p-6 text-center shadow-2xl dark:bg-[#111113]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-600 dark:text-violet-300">
                <Download className="h-6 w-6" />
              </div>
              <h3 className="mt-3 font-display text-lg font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
                Install Splitzo App
              </h3>
              <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                Add Splitzo to your home screen for instant offline bill splitting.
              </p>
              <button
                type="button"
                onClick={async () => {
                  setShowAndroidBanner(false);
                  await install();
                }}
                className="mt-5 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-[#8B5CF6] px-4 py-2.5 text-sm font-bold text-white transition-all hover:bg-violet-500 active:scale-95"
              >
                <Download className="h-4 w-4" />
                <span>Download / Install Now</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAndroidBanner(false)}
                className="mt-2.5 text-xs font-medium text-zinc-500 hover:text-zinc-800 dark:text-zinc-400"
              >
                Continue in browser
              </button>
            </div>
          </div>,
          document.body
        )
      : null;

    return (
      <>
        <button
          type="button"
          onClick={() => void install()}
          className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-full border border-violet-400/35 bg-violet-500/12 font-semibold tracking-tight text-violet-700 transition-all hover:bg-violet-500/20 active:scale-95 whitespace-nowrap shrink-0 dark:border-violet-400/30 dark:bg-violet-500/15 dark:text-violet-200 dark:hover:bg-violet-500/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400 ${
            compact ? 'px-3 py-1 text-xs' : 'w-full px-4 py-2.5 text-sm'
          }`}
        >
          <Download className="h-3.5 w-3.5 shrink-0" />
          <span>{compact ? 'Install' : 'Install Splitzo'}</span>
        </button>
        {androidModal}
      </>
    );
  }

  if (isIOS) {
    const handleCopyLink = async () => {
      const ok = await copyToClipboard(window.location.href);
      if (ok) {
        setCopiedUrl(true);
        window.setTimeout(() => setCopiedUrl(false), 2000);
      }
    };

    const modal = showIOSGuide
      ? createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="animate-splitzo-spring w-full max-w-sm rounded-3xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-white/10 dark:bg-[#111113]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-4">
                <h3
                  id="ios-install-title"
                  className="font-display text-lg font-bold tracking-tight text-zinc-900 dark:text-zinc-50"
                >
                  Install on iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close"
                  className="-mr-2 -mt-2 flex h-10 w-10 items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-zinc-100 active:scale-95"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {!isIOSSafari && (
                <div className="mt-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
                  <p className="font-semibold">
                    <Compass className="mr-1 inline h-3.5 w-3.5" />
                    Open in Safari first
                  </p>
                  <p className="mt-1 text-[11px] opacity-90">
                    iOS only allows installing apps from Safari (not inside LinkedIn, WhatsApp, or Chrome). Copy the link below and open it in Safari.
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleCopyLink()}
                    className="mt-2.5 inline-flex min-h-[34px] w-full items-center justify-center gap-1.5 rounded-full bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white transition-all hover:bg-amber-500 active:scale-95"
                  >
                    {copiedUrl ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        <span>Link copied! Paste in Safari</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy link for Safari</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              <ol className="mt-4 space-y-3 text-sm text-zinc-600 dark:text-zinc-300">
                <li className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-500/15 text-xs font-semibold text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">
                    1
                  </span>
                  <span>
                    In <strong className="font-semibold text-zinc-900 dark:text-zinc-50">Safari</strong>, tap the{' '}
                    <Share className="mx-0.5 inline h-3.5 w-3.5 text-violet-600 dark:text-violet-300" />{' '}
                    <strong className="font-semibold text-zinc-900 dark:text-zinc-50">Share</strong> button at the bottom bar.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-500/15 text-xs font-semibold text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">
                    2
                  </span>
                  <span>
                    Scroll down and tap{' '}
                    <PlusSquare className="mx-0.5 inline h-3.5 w-3.5 text-violet-600 dark:text-violet-300" />{' '}
                    <strong className="font-semibold text-zinc-900 dark:text-zinc-50">Add to Home Screen</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-500/15 text-xs font-semibold text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">
                    3
                  </span>
                  <span>
                    Tap <strong className="font-semibold text-zinc-900 dark:text-zinc-50">Add</strong> — Splitzo will open fullscreen &amp; work 100% offline.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-6 flex min-h-[44px] w-full items-center justify-center rounded-full bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white transition-all hover:bg-violet-500 active:scale-95"
              >
                Got it
              </button>
            </div>
          </div>,
          document.body
        )
      : null;

    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-full border border-violet-400/35 bg-violet-500/12 font-semibold tracking-tight text-violet-700 transition-all hover:bg-violet-500/20 active:scale-95 whitespace-nowrap shrink-0 dark:border-violet-400/30 dark:bg-violet-500/15 dark:text-violet-200 dark:hover:bg-violet-500/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400 ${
            compact ? 'px-3 py-1 text-xs' : 'w-full px-4 py-2.5 text-sm'
          }`}
        >
          <Download className="h-3.5 w-3.5 shrink-0" />
          <span>{compact ? 'Install' : 'Add to Home'}</span>
        </button>
        {modal}
      </>
    );
  }

  return null;
}
