import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Crown,
  MapPin,
  Menu,
  Plus,
  QrCode,
  RotateCcw,
  ScanLine,
  Share2,
  ShieldCheck,
  Trash2,
  Users,
  WifiOff,
} from 'lucide-react';
import {useMemo, useState} from 'react';
import {getCategoryMeta, resolveTabCategory} from '../lib/categories';
import {
  type CurrencyCode,
  formatCurrency,
  getCurrency,
} from '../lib/currencies';
import {
  type ExchangeRatesCache,
  convertAmount,
  formatExchangeRate,
  getExchangeRate,
} from '../lib/exchangeRates';
import {getSplitModeLabel} from '../lib/splitMath';
import {copyToClipboard} from '../lib/storage';
import {
  type SplitzoTab,
  type TabPlace,
  formatTabDate,
  getHostRemainingAmount,
  getSettlementProgress,
} from '../types/tab';
import {SplitzoMark} from './BottomNav';
import {PWAInstallButton} from './PWAInstallButton';
import {
  type GuestReplyOutcome,
  GuestSettleRequestModal,
  HostSettleManagerModal,
} from './SettleHandshakeModal';

interface HomeViewProps {
  tabs: SplitzoTab[];
  currency: CurrencyCode;
  isOnline: boolean;
  rates: Record<CurrencyCode, number>;
  ratesSource: ExchangeRatesCache['source'];
  profileName: string;
  onCurrencyChange: (code: CurrencyCode) => void;
  onOpenMenu: () => void;
  onCreateNew: (place?: TabPlace) => void;
  onOpenScan: () => void;
  onOpenHostQR: (tab: SplitzoTab) => void;
  onToggleSettled: (id: string) => void;
  onToggleRecipient: (tabId: string, recipientId: string, customCode?: string) => void;
  onRenameRecipient: (tabId: string, recipientId: string, name: string) => void;
  onEnsureSettleRequest: (
    tabId: string,
    friendName: string,
    nonce?: string
  ) => {nonce: string; friendName: string};
  onApplyHostReply: (rawCode: string, targetTabId?: string) => GuestReplyOutcome;
  onDeleteTab: (id: string) => void;
}

type FilterMode = 'all' | 'pending' | 'settled';

export function HomeView({
  tabs,
  currency,
  isOnline,
  rates,
  ratesSource,
  profileName,
  onCurrencyChange,
  onOpenMenu,
  onCreateNew,
  onOpenScan,
  onOpenHostQR,
  onToggleSettled,
  onToggleRecipient,
  onRenameRecipient,
  onEnsureSettleRequest,
  onApplyHostReply,
  onDeleteTab,
}: HomeViewProps) {
  const [filter, setFilter] = useState<FilterMode>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [settleModalTabId, setSettleModalTabId] = useState<string | null>(null);
  const [hostManager, setHostManager] = useState<{
    tabId: string;
    view: 'manage' | 'broadcast';
  } | null>(null);

  const summary = useMemo(() => {
    let owedToYou = 0;
    let youOwe = 0;
    let hostCount = 0;
    let guestCount = 0;
    let hasConverted = false;
    const otherCurrencySet = new Set<CurrencyCode>();

    for (const tab of tabs) {
      if (tab.status === 'settled') continue;
      if (tab.c !== currency) {
        otherCurrencySet.add(tab.c);
        hasConverted = true;
      }
      if (tab.role === 'host') {
        owedToYou += convertAmount(getHostRemainingAmount(tab), tab.c, currency, rates);
        hostCount += 1;
      } else {
        youOwe += convertAmount(tab.s, tab.c, currency, rates);
        guestCount += 1;
      }
    }

    const otherCurrencies = Array.from(otherCurrencySet);
    const sampleForeign = otherCurrencies[0];
    const sampleRate = sampleForeign
      ? getExchangeRate(sampleForeign, currency, rates)
      : null;

    return {
      activeTotals: {
        owedToYou: Math.round(owedToYou),
        youOwe: Math.round(youOwe),
        hostCount,
        guestCount,
      },
      otherCurrencies,
      hasConverted,
      sampleForeign,
      sampleRate,
    };
  }, [tabs, currency, rates]);

  const filteredTabs = useMemo(() => {
    if (filter === 'all') return tabs;
    if (filter === 'pending') {
      return tabs.filter((tab) => tab.status === 'pending' || tab.status === 'partial');
    }
    return tabs.filter((tab) => tab.status === 'settled');
  }, [tabs, filter]);

  const handleCopyRaast = async (tab: SplitzoTab) => {
    if (!tab.r) return;
    const ok = await copyToClipboard(tab.r);
    if (ok) {
      setCopiedId(tab.id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === tab.id ? null : current));
      }, 2000);
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-28 pt-safe sm:px-6 lg:px-10 lg:py-10">
      {/* Mobile header */}
      <header className="flex items-center justify-between gap-3 pt-2 lg:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <SplitzoMark className="h-8 w-8 shrink-0" />
          <h1 className="normal-case font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 whitespace-nowrap">
            Splitzo
          </h1>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <PWAInstallButton compact />
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
              isOnline
                ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/25 dark:text-emerald-300'
                : 'border-amber-500/25 bg-amber-500/10 text-amber-700 dark:border-amber-400/25 dark:text-amber-300'
            }`}
          >
            {isOnline ? (
              <>
                <ShieldCheck className="h-3 w-3 shrink-0" />
                <span>Offline Ready</span>
              </>
            ) : (
              <>
                <WifiOff className="h-3 w-3 shrink-0" />
                <span>Offline</span>
              </>
            )}
          </span>
          <button
            type="button"
            onClick={onOpenMenu}
            aria-label="Open menu"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-700 shadow-sm transition-all hover:border-zinc-300 hover:text-zinc-950 active:scale-95 dark:border-white/10 dark:bg-[#111113]/90 dark:text-zinc-200 dark:shadow-none dark:hover:border-white/20 dark:hover:text-zinc-50"
          >
            <Menu className="h-[18px] w-[18px]" />
          </button>
        </div>
      </header>

      {/* Desktop heading */}
      <div className="hidden lg:flex lg:items-end lg:justify-between lg:gap-6">
        <div>
          <h1 className="font-display text-4xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            Your tabs
          </h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Flash a QR. Claim your cut. Works offline.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <button
            type="button"
            onClick={onOpenScan}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full border border-zinc-200 bg-white/90 px-5 py-2.5 text-sm font-semibold tracking-tight text-zinc-900 backdrop-blur-md transition-all hover:border-zinc-300 hover:bg-zinc-50 active:scale-95 dark:border-white/10 dark:bg-[#111113]/90 dark:text-zinc-100 dark:hover:border-white/20 dark:hover:bg-white/[0.06] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400"
          >
            <ScanLine className="h-4 w-4 text-violet-600 dark:text-violet-400" />
            <span>Scan to claim</span>
          </button>
          <button
            type="button"
            onClick={() => onCreateNew()}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full bg-[#8B5CF6] px-6 py-2.5 text-sm font-semibold tracking-tight text-white shadow-[0_0_24px_-6px_rgba(139,92,246,0.75)] transition-all hover:bg-violet-500 active:scale-95 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400"
          >
            <Plus className="h-4 w-4" strokeWidth={2.6} />
            <span>Split it</span>
          </button>
          <button
            type="button"
            onClick={onOpenMenu}
            aria-label="Open menu"
            className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-white/90 text-zinc-700 backdrop-blur-md transition-all hover:border-zinc-300 hover:text-zinc-950 active:scale-95 dark:border-white/10 dark:bg-[#111113]/90 dark:text-zinc-200 dark:hover:border-white/20 dark:hover:text-zinc-50"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Main layout */}
      <div className="mt-4 grid grid-cols-1 gap-4 sm:mt-6 sm:gap-6 lg:mt-8 lg:grid-cols-12 lg:items-start lg:gap-8">
        {/* Balances & Actions */}
        <section
          aria-label="Balances"
          className="space-y-3 lg:col-span-5 lg:sticky lg:top-8"
        >
          {/* Switch summary / show live FX conversion note when open tabs use another currency */}
          {summary.otherCurrencies.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar">
                {([currency, ...summary.otherCurrencies] as CurrencyCode[]).map((code) => {
                  const meta = getCurrency(code);
                  const isActive = code === currency;
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => onCurrencyChange(code)}
                      title={`View totals in ${meta.name}`}
                      className={`inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-all active:scale-95 whitespace-nowrap ${
                        isActive
                          ? 'border-violet-400/50 bg-violet-500/15 text-violet-700 dark:border-violet-400/45 dark:bg-violet-500/20 dark:text-violet-200'
                          : 'border-zinc-200 bg-white/70 text-zinc-600 hover:border-violet-400/50 hover:text-zinc-950 dark:border-white/10 dark:bg-white/[0.03] dark:text-zinc-400 dark:hover:border-violet-400/35 dark:hover:text-zinc-100'
                      }`}
                    >
                      <span aria-hidden="true">{meta.flag}</span>
                      <span className="font-mono">{code}</span>
                    </button>
                  );
                })}
              </div>
              {summary.hasConverted && summary.sampleForeign && summary.sampleRate !== null && (
                <p className="px-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                  {ratesSource === 'live'
                    ? 'Live rate'
                    : ratesSource === 'cached'
                      ? 'Cached rate'
                      : 'Offline est.'}{' '}
                  ·{' '}
                  <span className="font-mono tabular-nums">
                    1 {summary.sampleForeign} ≈ {formatExchangeRate(summary.sampleRate, currency)}
                  </span>
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-1 lg:gap-3.5">
            {/* You're owed */}
            <div className="group rounded-3xl border border-zinc-200 bg-white/90 p-3.5 shadow-sm backdrop-blur-xl transition-colors hover:border-emerald-400/50 dark:border-white/10 dark:bg-[#111113]/90 dark:shadow-none dark:hover:border-emerald-400/30 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium tracking-tight text-emerald-600 dark:text-emerald-300 sm:text-sm">
                  You&apos;re owed
                </span>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                  <ArrowDownLeft className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 font-mono text-xl font-semibold tracking-tight text-zinc-950 tabular-nums dark:text-zinc-50 sm:text-2xl lg:text-3xl">
                {formatCurrency(summary.activeTotals.owedToYou, currency)}
              </p>
              <p className="mt-1 text-[11px] text-zinc-500">
                {summary.activeTotals.hostCount === 0
                  ? 'Nothing owed'
                  : `${summary.activeTotals.hostCount} open ${summary.activeTotals.hostCount === 1 ? 'tab' : 'tabs'}`}
              </p>
            </div>

            {/* You owe */}
            <div className="group rounded-3xl border border-zinc-200 bg-white/90 p-3.5 shadow-sm backdrop-blur-xl transition-colors hover:border-amber-400/50 dark:border-white/10 dark:bg-[#111113]/90 dark:shadow-none dark:hover:border-amber-400/30 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium tracking-tight text-amber-600 dark:text-amber-300 sm:text-sm">
                  You owe
                </span>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
                  <ArrowUpRight className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 font-mono text-xl font-semibold tracking-tight text-zinc-950 tabular-nums dark:text-zinc-50 sm:text-2xl lg:text-3xl">
                {formatCurrency(summary.activeTotals.youOwe, currency)}
              </p>
              <p className="mt-1 text-[11px] text-zinc-500">
                {summary.activeTotals.guestCount === 0
                  ? 'No pending IOUs'
                  : `${summary.activeTotals.guestCount} open ${summary.activeTotals.guestCount === 1 ? 'IOU' : 'IOUs'}`}
              </p>
            </div>
          </div>

          {/* Mobile primary CTAs */}
          <div className="grid grid-cols-2 gap-3 pt-0.5 lg:hidden">
            <button
              type="button"
              onClick={() => onCreateNew()}
              className="flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-[#8B5CF6] px-4 py-3 text-sm font-semibold tracking-tight text-white shadow-[0_0_24px_-6px_rgba(139,92,246,0.8)] transition-all hover:bg-violet-500 active:scale-95 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400"
            >
              <Plus className="h-4 w-4 shrink-0" strokeWidth={2.7} />
              <span>Split it</span>
            </button>
            <button
              type="button"
              onClick={onOpenScan}
              className="flex min-h-[52px] items-center justify-center gap-2 rounded-full border border-zinc-200 bg-white/90 px-4 py-3 text-sm font-semibold tracking-tight text-zinc-900 shadow-sm backdrop-blur-xl transition-all hover:border-zinc-300 hover:bg-zinc-50 active:scale-95 dark:border-white/10 dark:bg-[#111113]/90 dark:text-zinc-50 dark:shadow-none dark:hover:border-white/20 dark:hover:bg-white/[0.06] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400"
            >
              <ScanLine className="h-4 w-4 shrink-0 text-violet-600 dark:text-violet-400" />
              <span>Scan QR</span>
            </button>
          </div>
        </section>

        {/* Recent tabs */}
        <section aria-label="Recent tabs" className="lg:col-span-7">
          <div className="flex flex-nowrap items-center justify-between gap-2">
            <h2 className="shrink-0 font-display text-lg font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
              Recent
            </h2>
            {tabs.length > 0 && (
              <div
                role="tablist"
                aria-label="Filter tabs"
                className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-zinc-200 bg-white/90 p-0.5 backdrop-blur-md dark:border-white/10 dark:bg-[#111113]/90 sm:gap-1 sm:p-1"
              >
                {(['all', 'pending', 'settled'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    role="tab"
                    aria-selected={filter === mode}
                    onClick={() => setFilter(mode)}
                    className={`min-h-[28px] rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize tracking-tight transition-all active:scale-95 whitespace-nowrap sm:min-h-[30px] sm:px-3 sm:py-1 sm:text-xs ${
                      filter === mode
                        ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-950'
                        : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            )}
          </div>

          {tabs.length === 0 ? (
            <div className="mt-4 flex flex-col items-center justify-center rounded-3xl border border-dashed border-zinc-300 bg-white/70 px-6 py-14 text-center backdrop-blur-md dark:border-white/10 dark:bg-[#111113]/60">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-violet-200 bg-violet-500/12 text-violet-600 dark:border-white/10 dark:bg-violet-500/15 dark:text-violet-300">
                <QrCode className="h-6 w-6" />
              </div>
              <h3 className="mt-4 font-display text-lg font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
                No tabs yet, zero stress
              </h3>
              <p className="mt-1.5 max-w-[270px] text-balance text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
                Drop a split or scan a friend&apos;s QR.
                <br />
                No Wi-Fi? Still works.
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onCreateNew()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#8B5CF6] px-5 py-2 text-sm font-semibold tracking-tight text-white transition-all hover:bg-violet-500 active:scale-95"
                >
                  <Plus className="h-4 w-4" />
                  <span>Split it</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenScan}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-5 py-2 text-sm font-semibold tracking-tight text-zinc-800 transition-all hover:bg-zinc-50 active:scale-95 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:border-white/20 dark:hover:bg-white/[0.08]"
                >
                  <ScanLine className="h-4 w-4 text-violet-600 dark:text-violet-300" />
                  <span>Try a demo</span>
                </button>
              </div>
            </div>
          ) : filteredTabs.length === 0 ? (
            <div className="mt-4 rounded-3xl border border-zinc-200 bg-white/80 px-6 py-10 text-center dark:border-white/10 dark:bg-[#111113]/70">
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                Nothing {filter} rn.
              </p>
            </div>
          ) : (
            <ul className="mt-3 space-y-2.5 sm:mt-4 sm:space-y-3">
              {filteredTabs.map((tab) => {
                const isHost = tab.role === 'host';
                const isSettled = tab.status === 'settled';
                const isPartial = tab.status === 'partial';
                const isMultiHost = isHost && tab.p > 2;
                const progress = isHost ? getSettlementProgress(tab) : null;
                const isUneven = Boolean(tab.m && tab.m !== 'equal');
                const hasBreakdown = Boolean(tab.sp && tab.sp.length >= 2);
                const hostPart = tab.sp?.find((part) => part.host);
                const primaryAmount = isHost ? getHostRemainingAmount(tab) : tab.s;
                const yourShare = isHost
                  ? isUneven && hostPart
                    ? hostPart.v
                    : tab.s
                  : tab.s;
                const isConfirmingDelete = confirmDeleteId === tab.id;
                const isCopied = copiedId === tab.id;
                const isExpanded = expandedId === tab.id;
                const spotLabel = tab.place?.name ?? tab.pn;
                const cat = getCategoryMeta(resolveTabCategory(tab.k, tab.t, spotLabel));
                const roleLabel = isHost
                  ? 'Hosted'
                  : tab.claimedAs
                    ? `To ${tab.h} (${tab.claimedAs})`
                    : `To ${tab.h}`;
                const hasContextRow = Boolean(
                  spotLabel || (!isHost && (tab.b || tab.r)) || tab.claimBadge
                );

                return (
                  <li
                    key={tab.id}
                    className={`rounded-2xl border bg-white/95 p-3 shadow-sm backdrop-blur-xl transition-all dark:bg-[#111113]/90 dark:shadow-none sm:rounded-3xl sm:p-4 ${
                      isSettled
                        ? 'border-zinc-200/70 opacity-75 dark:border-white/[0.06]'
                        : 'border-zinc-200 hover:border-zinc-300 dark:border-white/10 dark:hover:border-white/20'
                    }`}
                  >
                    {/* Header row: category icon + title/meta | primary owed/owe amount */}
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex min-w-0 flex-1 items-start gap-2.5">
                        <span
                          aria-hidden="true"
                          title={cat.label}
                          className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-sm dark:bg-white/[0.06]"
                        >
                          {cat.emoji}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex min-w-0 items-center gap-1.5">
                            {isHost ? (
                              <button
                                type="button"
                                onClick={() => onOpenHostQR(tab)}
                                className="normal-case truncate text-left font-display text-[15px] font-bold leading-tight tracking-tight text-zinc-950 transition-colors hover:text-violet-600 dark:text-zinc-50 dark:hover:text-violet-300 sm:text-base"
                              >
                                {tab.t}
                              </button>
                            ) : (
                              <h3 className="normal-case truncate font-display text-[15px] font-bold leading-tight tracking-tight text-zinc-950 dark:text-zinc-50 sm:text-base">
                                {tab.t}
                              </h3>
                            )}
                            <span
                              className={`shrink-0 text-[11px] font-semibold leading-none whitespace-nowrap ${
                                isSettled
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : isPartial && progress
                                    ? 'text-sky-600 dark:text-sky-400'
                                    : !isHost && tab.settleState === 'declined'
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : 'text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              {isSettled
                                ? 'Settled'
                                : isPartial && progress
                                  ? `Partial · ${progress.paid}/${progress.total}`
                                  : !isHost && tab.settleState === 'requested'
                                    ? 'Awaiting host'
                                    : !isHost && tab.settleState === 'declined'
                                      ? 'Declined'
                                      : 'Pending'}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-[11px] leading-snug text-zinc-500 dark:text-zinc-400">
                            {roleLabel} · {formatTabDate(tab.ts)}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        <p
                          className={`font-mono text-base font-bold leading-tight tracking-tight tabular-nums sm:text-lg ${
                            isSettled
                              ? 'text-zinc-400 line-through decoration-zinc-400 dark:text-zinc-500 dark:decoration-zinc-600'
                              : isPartial
                                ? 'text-sky-600 dark:text-sky-400'
                                : isHost
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {formatCurrency(primaryAmount, tab.c)}
                        </p>
                        <p className="mt-0.5 text-[10px] font-medium leading-none text-zinc-500 dark:text-zinc-400">
                          {isSettled
                            ? 'Done'
                            : isPartial
                              ? 'Remaining'
                              : isHost
                                ? "You're owed"
                                : 'You owe'}
                        </p>
                        {tab.c !== currency && (
                          <p className="mt-0.5 font-mono text-[10px] font-medium leading-none text-violet-600 tabular-nums dark:text-violet-300">
                            ≈ {formatCurrency(Math.round(convertAmount(primaryAmount, tab.c, currency, rates)), currency)}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Compact 3-column split breakdown strip (no outer border nesting) */}
                    <dl className="mt-2.5 grid grid-cols-3 divide-x divide-zinc-200/80 rounded-xl bg-zinc-100/80 py-1.5 text-center dark:divide-white/[0.08] dark:bg-white/[0.04]">
                      <div className="min-w-0 px-1.5">
                        <dt className="truncate text-[10px] leading-tight text-zinc-500 dark:text-zinc-400">
                          Total ({tab.c})
                        </dt>
                        <dd className="mt-0.5 truncate font-mono text-xs font-semibold leading-tight text-zinc-900 tabular-nums dark:text-zinc-100">
                          {formatCurrency(tab.a, tab.c)}
                        </dd>
                      </div>
                      <div className="min-w-0 px-1.5">
                        <dt className="truncate text-[10px] leading-tight text-zinc-500 dark:text-zinc-400">
                          {isUneven
                            ? `Split · ${getSplitModeLabel(tab.m)}`
                            : `Each (${tab.p} ways)`}
                        </dt>
                        <dd className="mt-0.5 truncate font-mono text-xs font-semibold leading-tight text-zinc-900 tabular-nums dark:text-zinc-100">
                          {isUneven ? `${tab.p} ways` : formatCurrency(tab.s, tab.c)}
                        </dd>
                      </div>
                      <div className="min-w-0 px-1.5">
                        <dt className="truncate text-[10px] leading-tight text-zinc-500 dark:text-zinc-400">
                          Your share
                        </dt>
                        <dd className="mt-0.5 truncate font-mono text-xs font-semibold leading-tight text-zinc-900 tabular-nums dark:text-zinc-100">
                          {formatCurrency(yourShare, tab.c)}
                        </dd>
                      </div>
                    </dl>

                    {/* Optional single compact context line (bank/account, spot, badge) */}
                    {hasContextRow && (
                      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] leading-snug text-zinc-500 dark:text-zinc-400">
                        {!isHost && (tab.b || tab.r) && (
                          <span className="min-w-0 truncate">
                            {tab.b && (
                              <span className="font-semibold text-violet-700 dark:text-violet-300">
                                {tab.b}
                              </span>
                            )}
                            {tab.b && tab.r ? ' · ' : ''}
                            {tab.r && <span className="font-mono">{tab.r}</span>}
                          </span>
                        )}
                        {spotLabel && (
                          <span className="inline-flex min-w-0 items-center gap-1 truncate">
                            <MapPin className="h-3 w-3 shrink-0 text-violet-500 dark:text-violet-400" />
                            <span className="truncate">{spotLabel}</span>
                          </span>
                        )}
                        {tab.claimBadge && (
                          <span className="shrink-0 font-medium text-violet-600 dark:text-violet-300">
                            {tab.claimBadge.title}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Host partial settlement progress or guest decline notice */}
                    {isHost && isPartial && progress && (
                      <div className="mt-2 space-y-1">
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200/90 dark:bg-white/[0.08]">
                          <div
                            className="h-full rounded-full bg-sky-500 transition-all duration-300"
                            style={{
                              width: `${Math.round((progress.paid / Math.max(1, progress.total)) * 100)}%`,
                            }}
                          />
                        </div>
                        <p className="truncate text-[11px] leading-snug text-zinc-600 dark:text-zinc-300">
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                            Paid:
                          </span>{' '}
                          {progress.paidNames.join(', ')}
                          {progress.pendingNames.length > 0 && (
                            <>
                              {' · '}
                              <span className="font-semibold text-amber-600 dark:text-amber-400">
                                Pending:
                              </span>{' '}
                              {progress.pendingNames.join(', ')}
                            </>
                          )}
                        </p>
                      </div>
                    )}
                    {!isHost && !isSettled && tab.settleState === 'declined' && (
                      <p className="mt-1.5 rounded-xl bg-rose-50 px-2.5 py-1.5 text-[11px] font-medium text-rose-700 dark:bg-rose-500/10 dark:text-rose-200">
                        {tab.h} declined settling.{tab.settleNote ? ` ${tab.settleNote}` : ' Still Pending.'}
                      </p>
                    )}
                    {isHost && !isPartial && tab.approvedSettlements && tab.approvedSettlements.length > 0 && (
                      <p className="mt-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                        Approved: {tab.approvedSettlements.map((entry) => entry.friend).join(', ')}
                      </p>
                    )}

                    {/* Expandable per-person breakdown for uneven tabs */}
                    {hasBreakdown && isExpanded && tab.sp && (
                      <ul className="mt-2 divide-y divide-zinc-200/70 rounded-xl bg-zinc-50/90 px-2.5 py-1 dark:divide-white/[0.06] dark:bg-white/[0.03]">
                        {tab.sp.map((part, idx) => (
                          <li
                            key={`${part.n}_${idx}`}
                            className="flex items-center justify-between gap-2 py-1 text-[11px]"
                          >
                            <span className="flex min-w-0 items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                              {part.host && (
                                <Crown
                                  aria-label="Paid the bill"
                                  className="h-3 w-3 shrink-0 text-emerald-600 dark:text-emerald-400"
                                />
                              )}
                              <span className="truncate font-medium">
                                {part.n}
                                {part.host ? ' (paid)' : ''}
                                {!isHost && tab.claimedAs === part.n ? ' · you' : ''}
                              </span>
                            </span>
                            <span className="shrink-0 font-mono font-semibold text-zinc-900 tabular-nums dark:text-zinc-100">
                              {formatCurrency(part.v, tab.c)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {/* Compact action footer */}
                    <div className="mt-2.5 flex flex-nowrap items-center justify-between gap-1.5 border-t border-zinc-200/80 pt-2 dark:border-white/[0.07] sm:gap-2">
                      <div className="flex min-w-0 flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar sm:gap-2">
                        {isHost && (
                          <button
                            type="button"
                            onClick={() => onOpenHostQR(tab)}
                            className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-full border border-violet-400/30 bg-violet-500/12 px-2.5 py-1 text-[11px] font-semibold tracking-tight text-violet-700 transition-all hover:bg-violet-500/20 active:scale-95 dark:bg-violet-500/15 dark:text-violet-200 dark:hover:bg-violet-500/25 whitespace-nowrap sm:min-h-[34px] sm:gap-1.5 sm:px-3 sm:text-xs"
                          >
                            <QrCode className="h-3.5 w-3.5 shrink-0" />
                            <span>QR</span>
                          </button>
                        )}
                        {!isHost && tab.r && (
                          <button
                            type="button"
                            onClick={() => void handleCopyRaast(tab)}
                            className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-semibold tracking-tight text-zinc-800 transition-all hover:bg-zinc-100 active:scale-95 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/[0.08] whitespace-nowrap sm:min-h-[34px] sm:gap-1.5 sm:px-3 sm:text-xs"
                          >
                            {isCopied ? (
                              <>
                                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500 dark:text-emerald-400" />
                                <span className="text-emerald-600 dark:text-emerald-300">
                                  Copied!
                                </span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                                <span>Copy ID</span>
                              </>
                            )}
                          </button>
                        )}
                        {isHost ? (
                          isMultiHost ? (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  setHostManager({
                                    tabId: tab.id,
                                    view: isSettled ? 'manage' : 'manage',
                                  })
                                }
                                className={`inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold tracking-tight transition-all active:scale-95 whitespace-nowrap sm:min-h-[34px] sm:gap-1.5 sm:px-3 sm:text-xs ${
                                  isSettled
                                    ? 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:bg-white/[0.08]'
                                    : isPartial
                                      ? 'border-sky-500/30 bg-sky-500/10 text-sky-700 hover:bg-sky-500/20 dark:border-sky-400/30 dark:text-sky-300'
                                      : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:border-emerald-400/25 dark:text-emerald-300'
                                }`}
                              >
                                {isSettled ? (
                                  <>
                                    <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                                    <span>Manage</span>
                                  </>
                                ) : isPartial ? (
                                  <>
                                    <Users className="h-3.5 w-3.5 shrink-0" />
                                    <span>Manage</span>
                                  </>
                                ) : (
                                  <>
                                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                    <span>Settle</span>
                                  </>
                                )}
                              </button>
                              {isSettled && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setHostManager({tabId: tab.id, view: 'broadcast'})
                                  }
                                  className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-full border border-violet-400/30 bg-violet-500/10 px-2.5 py-1 text-[11px] font-semibold tracking-tight text-violet-700 transition-all hover:bg-violet-500/20 active:scale-95 dark:text-violet-200 whitespace-nowrap sm:min-h-[34px] sm:gap-1.5 sm:px-3 sm:text-xs"
                                >
                                  <Share2 className="h-3.5 w-3.5 shrink-0" />
                                  <span>Notify</span>
                                </button>
                              )}
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => onToggleSettled(tab.id)}
                                className={`inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold tracking-tight transition-all active:scale-95 whitespace-nowrap sm:min-h-[34px] sm:gap-1.5 sm:px-3 sm:text-xs ${
                                  isSettled
                                    ? 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:bg-white/[0.08]'
                                    : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:border-emerald-400/25 dark:text-emerald-300'
                                }`}
                              >
                                {isSettled ? (
                                  <>
                                    <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                                    <span>Reopen</span>
                                  </>
                                ) : (
                                  <>
                                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                    <span>Settle</span>
                                  </>
                                )}
                              </button>
                              {isSettled && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setHostManager({tabId: tab.id, view: 'broadcast'})
                                  }
                                  className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-full border border-violet-400/30 bg-violet-500/10 px-2.5 py-1 text-[11px] font-semibold tracking-tight text-violet-700 transition-all hover:bg-violet-500/20 active:scale-95 dark:text-violet-200 whitespace-nowrap sm:min-h-[34px] sm:gap-1.5 sm:px-3 sm:text-xs"
                                >
                                  <Share2 className="h-3.5 w-3.5 shrink-0" />
                                  <span>Notify</span>
                                </button>
                              )}
                            </>
                          )
                        ) : isSettled ? (
                          <span className="inline-flex min-h-[32px] shrink-0 items-center gap-1 px-1.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 whitespace-nowrap sm:min-h-[34px] sm:text-xs">
                            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                            <span>Host approved</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setSettleModalTabId(tab.id)}
                            className={`inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold tracking-tight transition-all active:scale-95 whitespace-nowrap sm:min-h-[34px] sm:gap-1.5 sm:px-3 sm:text-xs ${
                              tab.settleState === 'requested'
                                ? 'border-amber-400/40 bg-amber-500/10 text-amber-700 hover:bg-amber-500/20 dark:text-amber-300'
                                : tab.settleState === 'declined'
                                  ? 'border-rose-400/40 bg-rose-500/10 text-rose-700 hover:bg-rose-500/20 dark:text-rose-300'
                                  : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:border-emerald-400/25 dark:text-emerald-300'
                            }`}
                          >
                            {tab.settleState === 'requested' ? (
                              <>
                                <Clock className="h-3.5 w-3.5 shrink-0" />
                                <span>View request</span>
                              </>
                            ) : tab.settleState === 'declined' ? (
                              <>
                                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                                <span>Try again</span>
                              </>
                            ) : (
                              <>
                                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                                <span>Settle</span>
                              </>
                            )}
                          </button>
                        )}
                        {hasBreakdown && (
                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            onClick={() =>
                              setExpandedId((curr) => (curr === tab.id ? null : tab.id))
                            }
                            className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-semibold tracking-tight text-zinc-700 transition-all hover:bg-zinc-100 active:scale-95 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:bg-white/[0.08] whitespace-nowrap sm:min-h-[34px] sm:px-3 sm:text-xs"
                          >
                            <span>Shares</span>
                            <ChevronDown
                              className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${
                                isExpanded ? 'rotate-180' : ''
                              }`}
                            />
                          </button>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        {isConfirmingDelete ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteTab(tab.id);
                                setConfirmDeleteId(null);
                              }}
                              className="inline-flex min-h-[32px] items-center rounded-full bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white transition-all hover:bg-rose-500 active:scale-95 whitespace-nowrap sm:min-h-[34px] sm:px-3 sm:text-xs"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="inline-flex min-h-[32px] items-center rounded-full px-2 py-1 text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 whitespace-nowrap sm:min-h-[34px] sm:px-2.5 sm:text-xs"
                            >
                              Keep
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(tab.id)}
                            aria-label={`Delete ${tab.t}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 transition-all hover:bg-zinc-100 hover:text-rose-600 active:scale-95 dark:text-zinc-500 dark:hover:bg-white/[0.06] dark:hover:text-rose-400 sm:h-9 sm:w-9"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {settleModalTabId && (() => {
        const targetTab = tabs.find((t) => t.id === settleModalTabId && t.role === 'guest');
        if (!targetTab) return null;
        return (
          <GuestSettleRequestModal
            tab={targetTab}
            defaultFriendName={profileName}
            onEnsureRequest={onEnsureSettleRequest}
            onSubmitHostReply={onApplyHostReply}
            onClose={() => setSettleModalTabId(null)}
          />
        );
      })()}

      {hostManager && (() => {
        const targetTab = tabs.find((t) => t.id === hostManager.tabId && t.role === 'host');
        if (!targetTab) return null;
        return (
          <HostSettleManagerModal
            tab={targetTab}
            initialView={hostManager.view}
            onToggleRecipient={onToggleRecipient}
            onRenameRecipient={onRenameRecipient}
            onSettleAll={(id) => {
              if (targetTab.status !== 'settled') {
                onToggleSettled(id);
              }
            }}
            onReopenAll={(id) => {
              if (targetTab.status === 'settled') {
                onToggleSettled(id);
              }
            }}
            onClose={() => setHostManager(null)}
          />
        );
      })()}
    </div>
  );
}
