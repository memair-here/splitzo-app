import {Download, Share, X} from 'lucide-react';
import {useState} from 'react';
import {usePWAInstall} from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({compact = false}: PWAInstallButtonProps) {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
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
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-full border border-zinc-200 bg-white font-semibold tracking-tight text-zinc-800 transition-all hover:bg-zinc-100 active:scale-95 whitespace-nowrap shrink-0 dark:border-white/10 dark:bg-[#111113]/90 dark:text-zinc-200 dark:hover:border-white/20 dark:hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400 ${
            compact ? 'px-3 py-1 text-xs' : 'w-full px-4 py-2.5 text-sm'
          }`}
        >
          <Download className="h-3.5 w-3.5 shrink-0" />
          <span>{compact ? 'Install' : 'Add to Home'}</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div className="animate-splitzo-spring w-full max-w-sm rounded-3xl border border-zinc-200 bg-white p-6 dark:border-white/10 dark:bg-[#111113]">
              <div className="flex items-start justify-between gap-4">
                <h3
                  id="ios-install-title"
                  className="font-display text-lg font-bold tracking-tight text-zinc-900 dark:text-zinc-50"
                >
                  Add to Home Screen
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
              <ol className="mt-4 space-y-3 text-sm text-zinc-600 dark:text-zinc-300">
                <li className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-500/15 text-xs font-semibold text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">
                    1
                  </span>
                  <span>
                    Tap <Share className="mx-0.5 inline h-3.5 w-3.5 text-violet-600 dark:text-violet-300" />{' '}
                    <strong className="font-semibold text-zinc-900 dark:text-zinc-50">Share</strong> in Safari.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-500/15 text-xs font-semibold text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">
                    2
                  </span>
                  <span>
                    Tap <strong className="font-semibold text-zinc-900 dark:text-zinc-50">Add to Home Screen</strong> to use offline.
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
          </div>
        )}
      </>
    );
  }

  return null;
}
