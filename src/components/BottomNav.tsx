import {
  Home,
  Menu,
  Plus,
  QrCode,
  ScanLine,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import type {AppView} from '../types/tab';
import {PWAInstallButton} from './PWAInstallButton';

interface BottomNavProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  hasActiveQR: boolean;
  isOnline: boolean;
  pendingCount: number;
  onOpenMenu: () => void;
}

interface NavItem {
  id: AppView;
  label: string;
  icon: typeof Home;
}

const NAV_ITEMS: NavItem[] = [
  {id: 'home', label: 'Home', icon: Home},
  {id: 'create', label: 'Split', icon: Plus},
  {id: 'scan', label: 'Scan', icon: ScanLine},
  {id: 'host-qr', label: 'QR', icon: QrCode},
];

export function SplitzoMark({className = 'h-8 w-8'}: {className?: string}) {
  return (
    <div
      className={`overflow-hidden rounded-xl border border-zinc-200/80 bg-[#1A1A1E] shadow-sm dark:border-white/15 ${className}`}
    >
      <img
        src={`${import.meta.env.BASE_URL}assets/aistudio/Gemini_Generated_Image_cd8426b9.jpeg`}
        alt="Splitzo logo"
        className="h-full w-full scale-[1.28] object-cover"
      />
    </div>
  );
}

export function BottomNav({
  activeView,
  onNavigate,
  hasActiveQR,
  isOnline,
  pendingCount,
  onOpenMenu,
}: BottomNavProps) {
  return (
    <>
      {/* Sleek floating mobile dock (active item uses icon/text color contrast only) */}
      <nav
        aria-label="Primary navigation"
        className="dock-safe-bottom fixed left-1/2 z-40 w-[calc(100%-2rem)] max-w-[360px] -translate-x-1/2 rounded-full border border-zinc-200/90 bg-white/90 p-1.5 shadow-2xl shadow-zinc-900/15 backdrop-blur-xl dark:border-white/10 dark:bg-[#111113]/85 dark:shadow-black/75 lg:hidden"
      >
        <div className="grid grid-cols-4 items-center gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            const isMutedQR = item.id === 'host-qr' && !hasActiveQR && !isActive;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-full px-2 transition-colors duration-150 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400 ${
                  isActive
                    ? 'text-violet-600 dark:text-violet-400'
                    : isMutedQR
                      ? 'text-zinc-300 hover:text-zinc-600 dark:text-zinc-600 dark:hover:text-zinc-300'
                      : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                <Icon className="h-[19px] w-[19px]" strokeWidth={isActive ? 2.4 : 1.9} />
                <span className="text-[10px] font-semibold leading-none tracking-tight whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Desktop minimal rail */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-zinc-200 lg:bg-white/90 lg:backdrop-blur-xl dark:lg:border-white/10 dark:lg:bg-[#09090B]/95">
        <div className="flex flex-1 flex-col px-5 py-7">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="flex items-center gap-3 rounded-xl text-left transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-400"
            >
              <SplitzoMark className="h-9 w-9 shrink-0" />
              <span className="normal-case font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 whitespace-nowrap">
                Splitzo
              </span>
            </button>
          </div>

          <p className="mt-2.5 text-xs text-zinc-500 dark:text-zinc-400">
            Split bills fast. Zero signal needed.
          </p>

          <div className="mt-4">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                isOnline
                  ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/25 dark:text-emerald-300'
                  : 'border-amber-500/25 bg-amber-500/10 text-amber-700 dark:border-amber-400/25 dark:text-amber-300'
              }`}
            >
              {isOnline ? (
                <>
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                  <span>Offline Ready</span>
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5 shrink-0" />
                  <span>Offline</span>
                </>
              )}
            </span>
          </div>

          <nav aria-label="Primary navigation" className="mt-8 space-y-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex min-h-[44px] w-full items-center justify-between rounded-full border px-4 py-2.5 text-sm font-medium transition-all duration-150 active:scale-[0.98] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400 ${
                    isActive
                      ? 'border-violet-400/35 bg-violet-500/15 text-violet-700 dark:bg-violet-500/18 dark:text-violet-100'
                      : 'border-transparent text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-white/[0.05] dark:hover:text-zinc-100'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon
                      className={`h-[18px] w-[18px] shrink-0 ${
                        isActive
                          ? 'text-violet-600 dark:text-violet-300'
                          : 'text-zinc-400 dark:text-zinc-500'
                      }`}
                      strokeWidth={isActive ? 2.4 : 1.9}
                    />
                    <span>{item.label}</span>
                  </span>
                  {item.id === 'home' && pendingCount > 0 && (
                    <span className="font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                      {pendingCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="mt-auto space-y-3 pt-6">
            <button
              type="button"
              onClick={onOpenMenu}
              className="flex min-h-[42px] w-full items-center gap-3 rounded-full border border-zinc-200 bg-zinc-50 px-4 py-2 text-sm font-medium text-zinc-700 transition-all hover:border-zinc-300 hover:bg-zinc-100 active:scale-[0.98] dark:border-white/10 dark:bg-[#111113] dark:text-zinc-200 dark:hover:border-white/20"
            >
              <Menu className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
              <span>Menu &amp; Legal</span>
            </button>
            <PWAInstallButton />
            <p className="text-[11px] leading-relaxed text-zinc-500">
              Saved on your device. No account, no servers.
            </p>
          </div>
        </div>
      </aside>
    </>
  );
}
