import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  MapPin,
  Menu,
  Plus,
  QrCode,
  Share2,
} from 'lucide-react';
import {QRCodeSVG} from 'qrcode.react';
import {useEffect, useMemo, useState} from 'react';
import {getCategoryMeta, resolveTabCategory} from '../lib/categories';
import {type CurrencyCode, formatCurrency, getCurrency} from '../lib/currencies';
import {convertAmount} from '../lib/exchangeRates';
import {formatApprovalCodeDisplay, normalizeApprovalCode} from '../lib/settlement';
import {getSplitModeLabel} from '../lib/splitMath';
import {copyToClipboard} from '../lib/storage';
import {
  type SplitzoTab,
  buildReceiptText,
  formatTabDate,
  getHostOwedAmount,
  getSettlementProgress,
  serializeQRPayload,
} from '../types/tab';

interface HostQRViewProps {
  tab: SplitzoTab | null;
  pendingTabs: SplitzoTab[];
  hasAnyHostTabs: boolean;
  activeCurrency: CurrencyCode;
  rates: Record<CurrencyCode, number>;
  onSelectTab: (id: string) => void;
  onBack: () => void;
  onCreateNew: () => void;
  onToggleSettled: (id: string) => void;
  onOpenMenu: () => void;
}

export function HostQRView({
  tab,
  pendingTabs,
  hasAnyHostTabs,
  activeCurrency,
  rates,
  onSelectTab,
  onBack,
  onCreateNew,
  onToggleSettled,
  onOpenMenu,
}: HostQRViewProps) {
  const [copiedRaast, setCopiedRaast] = useState(false);
  const [copiedReceipt, setCopiedReceipt] = useState(false);
  const [copiedPayload, setCopiedPayload] = useState(false);
  const [copiedApproval, setCopiedApproval] = useState(false);
  const [revealApproval, setRevealApproval] = useState(false);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  useEffect(() => {
    setSelectedIdx(null);
    setRevealApproval(false);
  }, [tab?.id]);

  const payloadJson = useMemo(() => (tab ? serializeQRPayload(tab) : ''), [tab]);
  const receiptText = useMemo(() => (tab ? buildReceiptText(tab) : ''), [tab]);

  if (!tab) {
    return (
      <div className="mx-auto w-full max-w-5xl px-4 pb-28 pt-safe sm:px-6 lg:px-10 lg:py-8">
        <header className="flex items-center justify-between gap-3 pt-2 lg:pt-0">
          <button
            type="button"
            onClick={onBack}
            className="-ml-2 inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-3 text-sm font-semibold tracking-tight text-zinc-700 transition-all hover:bg-zinc-200/70 hover:text-zinc-950 active:scale-95 dark:text-zinc-300 dark:hover:bg-white/[0.06] dark:hover:text-zinc-50 whitespace-nowrap"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span>Tabs</span>
          </button>
          <button
            type="button"
            onClick={onOpenMenu}
            aria-label="Open menu"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-white/90 text-zinc-700 shadow-sm backdrop-blur-md transition-all hover:border-zinc-300 hover:text-zinc-950 active:scale-95 dark:border-white/10 dark:bg-[#111113]/90 dark:text-zinc-200 dark:shadow-none dark:hover:border-white/20 dark:hover:text-zinc-50"
          >
            <Menu className="h-[18px] w-[18px]" />
          </button>
        </header>

        <div className="mx-auto flex min-h-[68dvh] w-full max-w-md flex-col items-center justify-center px-2 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-3xl border border-violet-200/80 bg-violet-500/10 text-violet-600 shadow-sm dark:border-violet-400/20 dark:bg-violet-500/15 dark:text-violet-300">
            <QrCode className="h-8 w-8" />
          </div>
          <h1 className="mt-5 font-display text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            {hasAnyHostTabs ? 'All settled' : 'No QR yet'}
          </h1>
          <p className="mt-2 max-w-[270px] text-balance text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
            {hasAnyHostTabs ? (
              <>
                No unsettled QR codes right now.
                <br />
                Open any past tab from Home.
              </>
            ) : (
              <>
                Spin up a split to flash your code.
                <br />
                Zero bars needed.
              </>
            )}
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onCreateNew}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#8B5CF6] px-6 py-2.5 text-sm font-semibold tracking-tight text-white shadow-[0_0_24px_-6px_rgba(139,92,246,0.75)] transition-all hover:bg-violet-500 active:scale-95"
            >
              <Plus className="h-4 w-4" strokeWidth={2.6} />
              <span>Split it</span>
            </button>
            {hasAnyHostTabs && (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-full border border-zinc-200 bg-white px-5 py-2.5 text-sm font-semibold tracking-tight text-zinc-800 transition-all hover:bg-zinc-50 active:scale-95 dark:border-white/10 dark:bg-[#111113] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
              >
                <span>View tabs</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const currencyMeta = getCurrency(tab.c);
  const categoryMeta = getCategoryMeta(
    resolveTabCategory(tab.k, tab.t, tab.place?.name ?? tab.pn)
  );
  const isSettled = tab.status === 'settled';
  const isPartial = tab.status === 'partial';
  const progress = getSettlementProgress(tab);
  const isUneven = Boolean(tab.sp && tab.sp.length >= 2 && tab.m && tab.m !== 'equal');
  const selectedPart =
    isUneven && selectedIdx !== null && tab.sp?.[selectedIdx] ? tab.sp[selectedIdx] : null;
  const highlightedAmount = selectedPart ? selectedPart.v : tab.s;

  const handleCopyRaast = async () => {
    if (!tab.r) return;
    const ok = await copyToClipboard(tab.r);
    if (ok) {
      setCopiedRaast(true);
      window.setTimeout(() => setCopiedRaast(false), 2000);
    }
  };

  const handleShareReceipt = async () => {
    const copied = await copyToClipboard(receiptText);
    if (copied) {
      setCopiedReceipt(true);
      window.setTimeout(() => setCopiedReceipt(false), 2600);
    }

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${tab.t} • Splitzo`,
          text: receiptText,
        });
      } catch {
        // User closed share sheet; clipboard copy is already done
      }
    }
  };

  const handleCopyPayload = async () => {
    const ok = await copyToClipboard(payloadJson);
    if (ok) {
      setCopiedPayload(true);
      window.setTimeout(() => setCopiedPayload(false), 2200);
    }
  };

  return (
    <div className="min-h-dvh bg-zinc-100 pb-28 pt-safe dark:bg-[#050507] lg:pb-12">
      <div className="mx-auto w-full max-w-5xl px-4 sm:px-6 lg:px-10 lg:py-8">
        <header className="flex items-center justify-between gap-3 pt-2 lg:pt-0">
          <button
            type="button"
            onClick={onBack}
            className="-ml-2 inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-3 text-sm font-semibold tracking-tight text-zinc-700 transition-all hover:bg-zinc-200/70 hover:text-zinc-950 active:scale-95 dark:text-zinc-300 dark:hover:bg-white/[0.06] dark:hover:text-zinc-50 whitespace-nowrap"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span>Tabs</span>
          </button>
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold tracking-tight whitespace-nowrap ${
                isSettled
                  ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/25 dark:text-emerald-300'
                  : isPartial
                    ? 'border-sky-500/25 bg-sky-500/10 text-sky-700 dark:border-sky-400/25 dark:text-sky-300'
                    : 'border-amber-500/25 bg-amber-500/10 text-amber-700 dark:border-amber-400/25 dark:text-amber-300'
              }`}
            >
              {isSettled
                ? 'Settled'
                : isPartial
                  ? `Partial · ${progress.paid}/${progress.total}`
                  : 'Pending'}
            </span>
            <button
              type="button"
              onClick={onOpenMenu}
              aria-label="Open menu"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-white/90 text-zinc-700 shadow-sm backdrop-blur-md transition-all hover:border-zinc-300 hover:text-zinc-950 active:scale-95 dark:border-white/10 dark:bg-[#111113]/90 dark:text-zinc-200 dark:shadow-none dark:hover:border-white/20 dark:hover:text-zinc-50"
            >
              <Menu className="h-[18px] w-[18px]" />
            </button>
          </div>
        </header>

        {pendingTabs.length > 0 && (pendingTabs.length > 1 || isSettled) && (() => {
          const activePendingIdx = pendingTabs.findIndex((item) => item.id === tab.id);
          const showArrows = pendingTabs.length > 1;
          const handleStep = (delta: number) => {
            if (pendingTabs.length === 0) return;
            if (activePendingIdx < 0) {
              onSelectTab(pendingTabs[0].id);
              return;
            }
            const nextIdx = (activePendingIdx + delta + pendingTabs.length) % pendingTabs.length;
            onSelectTab(pendingTabs[nextIdx].id);
          };

          return (
            <section
              aria-label="Unsettled QR codes"
              className="mt-3 rounded-2xl border border-zinc-200/90 bg-white/85 p-2.5 backdrop-blur-md dark:border-white/10 dark:bg-[#111113]/85 sm:mt-4 sm:p-3"
            >
              <div className="flex items-center justify-between gap-2 px-0.5">
                <p className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                  Unsettled QRs
                  <span className="ml-1.5 font-mono text-zinc-400 tabular-nums dark:text-zinc-500">
                    {activePendingIdx >= 0
                      ? `${activePendingIdx + 1}/${pendingTabs.length}`
                      : `(${pendingTabs.length})`}
                  </span>
                </p>
                {showArrows && (
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleStep(-1)}
                      aria-label="Previous unsettled QR"
                      className="flex h-7 w-7 items-center justify-center rounded-full border border-zinc-200 bg-zinc-50 text-zinc-600 transition-all hover:border-violet-400/50 hover:text-zinc-950 active:scale-95 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:text-zinc-50"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStep(1)}
                      aria-label="Next unsettled QR"
                      className="flex h-7 w-7 items-center justify-center rounded-full border border-zinc-200 bg-zinc-50 text-zinc-600 transition-all hover:border-violet-400/50 hover:text-zinc-950 active:scale-95 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:text-zinc-50"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>

              <div
                role="tablist"
                aria-label="Switch unsettled QR code"
                className="mt-2 flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
              >
                {pendingTabs.map((item) => {
                  const isCurrent = item.id === tab.id;
                  const itemCat = getCategoryMeta(
                    resolveTabCategory(item.k, item.t, item.place?.name ?? item.pn)
                  );
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={isCurrent}
                      onClick={() => onSelectTab(item.id)}
                      className={`inline-flex min-h-[34px] max-w-[210px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-all active:scale-95 ${
                        isCurrent
                          ? 'border-violet-500 bg-[#8B5CF6] text-white shadow-sm'
                          : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-violet-400/50 hover:text-zinc-950 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:text-zinc-50'
                      }`}
                    >
                      <span aria-hidden="true" className="text-xs leading-none">
                        {itemCat.emoji}
                      </span>
                      <span className="normal-case truncate">{item.t}</span>
                      <span
                        className={`shrink-0 font-mono text-[11px] tabular-nums ${
                          isCurrent
                            ? 'text-violet-100'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {formatCurrency(getHostOwedAmount(item), item.c)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })()}

        <div className="mt-4 grid grid-cols-1 items-center gap-5 sm:mt-6 sm:gap-8 lg:mt-8 lg:grid-cols-12 lg:gap-12">
          {/* Crisp bright white QR card */}
          <div className="flex flex-col items-center lg:col-span-6">
            {isUneven && tab.sp && (
              <div
                className="mb-1.5 flex w-full max-w-[360px] flex-nowrap items-center justify-start gap-1.5 overflow-x-auto no-scrollbar px-1 sm:justify-center"
                role="tablist"
                aria-label="Highlight participant share"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectedIdx === null}
                  onClick={() => setSelectedIdx(null)}
                  className={`inline-flex min-h-[28px] shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-all active:scale-95 whitespace-nowrap sm:min-h-[30px] sm:py-1 ${
                    selectedIdx === null
                      ? 'border-violet-500 bg-[#8B5CF6] text-white shadow-sm'
                      : 'border-zinc-200 bg-white text-zinc-600 hover:border-violet-400/50 dark:border-white/10 dark:bg-[#111113] dark:text-zinc-300'
                  }`}
                >
                  All
                </button>
                {tab.sp.map((part, idx) => {
                  const isActive = selectedIdx === idx;
                  return (
                    <button
                      key={`${part.n}_${idx}`}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setSelectedIdx(idx)}
                      className={`inline-flex min-h-[28px] max-w-[110px] shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-all active:scale-95 whitespace-nowrap sm:min-h-[30px] sm:py-1 ${
                        isActive
                          ? 'border-violet-500 bg-[#8B5CF6] text-white shadow-sm'
                          : 'border-zinc-200 bg-white text-zinc-600 hover:border-violet-400/50 dark:border-white/10 dark:bg-[#111113] dark:text-zinc-300'
                      }`}
                    >
                      <span className="truncate">{part.n}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="relative flex items-center justify-center p-3 sm:p-4">
              <div
                aria-hidden="true"
                className="animate-splitzo-ring pointer-events-none absolute inset-1 rounded-[2.5rem] border-2 border-[#8B5CF6]/70"
              />
              <div
                aria-hidden="true"
                className="animate-splitzo-ring-delayed pointer-events-none absolute inset-1 rounded-[2.5rem] border border-[#8B5CF6]/40"
              />

              <div className="animate-splitzo-spring relative z-10 w-full max-w-[300px] rounded-[2rem] border border-zinc-200/80 bg-white p-5 text-zinc-950 shadow-[0_24px_70px_-20px_rgba(139,92,246,0.45)] dark:border-transparent dark:shadow-[0_24px_70px_-20px_rgba(139,92,246,0.55)] sm:p-6">
                <div className="flex items-center justify-between gap-2 pb-3">
                  <span className="normal-case font-display text-sm font-bold tracking-tight text-zinc-950">
                    Splitzo
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-zinc-500 tabular-nums">
                    <span aria-hidden="true">{currencyMeta.flag}</span>
                    {tab.c} · {isUneven ? getSplitModeLabel(tab.m) : `${tab.p}x`}
                  </span>
                </div>

                <div className="flex items-center justify-center rounded-2xl bg-white p-1.5">
                  <QRCodeSVG
                    value={payloadJson}
                    size={224}
                    level="M"
                    marginSize={1}
                    bgColor="#FFFFFF"
                    fgColor="#09090B"
                    title={`Splitzo QR for ${tab.t}`}
                    className="h-auto w-full max-w-[224px]"
                  />
                </div>

                <div className="mt-3 border-t border-zinc-200 pt-3 text-center">
                  <p className="font-mono text-2xl font-bold tracking-tight text-zinc-950 tabular-nums">
                    {formatCurrency(highlightedAmount, tab.c)}
                  </p>
                  {tab.c !== activeCurrency && (
                    <p className="mt-0.5 font-mono text-xs font-semibold text-violet-600 tabular-nums">
                      ≈ {formatCurrency(Math.round(convertAmount(highlightedAmount, tab.c, activeCurrency, rates)), activeCurrency)}
                    </p>
                  )}
                  <p className="mt-0.5 text-xs font-medium text-zinc-500">
                    {selectedPart
                      ? selectedPart.host
                        ? `${selectedPart.n}'s share (paid bill)`
                        : `${selectedPart.n} pays ${tab.h}`
                      : isUneven
                        ? `uneven split · pay ${tab.h}`
                        : `each · pay ${tab.h}`}
                  </p>
                </div>
              </div>
            </div>
            <p className="mt-2 text-center text-xs text-zinc-500">
              {isUneven
                ? 'Friends scan and tap their name to claim.'
                : 'Scan to claim. Works with zero bars.'}
            </p>
          </div>

          {/* Minimal receipt summary & actions */}
          <div className="space-y-3 sm:space-y-4 lg:col-span-6">
            <div className="rounded-3xl border border-zinc-200 bg-white/90 p-4 shadow-sm backdrop-blur-xl dark:border-white/10 dark:bg-[#111113]/90 dark:shadow-none sm:p-6">
              <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                {tab.t}
              </h1>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                <span aria-hidden="true">{categoryMeta.emoji}</span> {categoryMeta.label} · {tab.h} · {formatTabDate(tab.ts)} · {tab.c}
                {isUneven ? ` · ${getSplitModeLabel(tab.m)}` : ''}
              </p>

              {(tab.place?.name || tab.pn) && (
                <div className="mt-2.5 flex items-start gap-1.5 text-xs text-zinc-600 dark:text-zinc-300">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-500 dark:text-violet-400" />
                  <span>
                    {tab.place?.name ?? tab.pn}
                    {tab.place?.address ? `, ${tab.place.address}` : ''}
                  </span>
                </div>
              )}

              <dl className="mt-5 grid grid-cols-2 gap-2.5 border-t border-zinc-200/80 pt-4 dark:border-white/[0.08]">
                <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-white/[0.06] dark:bg-[#09090B]/70">
                  <dt className="text-[11px] text-zinc-500">Total</dt>
                  <dd className="mt-1 font-mono text-base font-semibold text-zinc-900 tabular-nums dark:text-zinc-100">
                    {formatCurrency(tab.a, tab.c)}
                  </dd>
                  {tab.c !== activeCurrency && (
                    <dd className="mt-0.5 font-mono text-[11px] text-violet-600 tabular-nums dark:text-violet-300">
                      ≈ {formatCurrency(Math.round(convertAmount(tab.a, tab.c, activeCurrency, rates)), activeCurrency)}
                    </dd>
                  )}
                </div>
                <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-white/[0.06] dark:bg-[#09090B]/70">
                  <dt className="text-[11px] text-emerald-600 dark:text-emerald-300">
                    You&apos;re owed
                  </dt>
                  <dd className="mt-1 font-mono text-base font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
                    {formatCurrency(getHostOwedAmount(tab), tab.c)}
                  </dd>
                  {tab.c !== activeCurrency && (
                    <dd className="mt-0.5 font-mono text-[11px] text-violet-600 tabular-nums dark:text-violet-300">
                      ≈ {formatCurrency(Math.round(convertAmount(getHostOwedAmount(tab), tab.c, activeCurrency, rates)), activeCurrency)}
                    </dd>
                  )}
                </div>
              </dl>

              {isUneven && tab.sp && (
                <div className="mt-4 border-t border-zinc-200/80 pt-4 dark:border-white/[0.08]">
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Who owes what
                  </p>
                  <ul className="space-y-1.5">
                    {tab.sp.map((part, idx) => {
                      const isActive = selectedIdx === idx;
                      const weightLabel =
                        tab.m === 'percent' && part.w !== undefined
                          ? `${part.w}%`
                          : tab.m === 'shares' && part.w !== undefined
                            ? `${part.w}x`
                            : null;
                      return (
                        <li key={`${part.n}_${idx}`}>
                          <button
                            type="button"
                            onClick={() => setSelectedIdx(isActive ? null : idx)}
                            className={`flex w-full items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-left transition-all active:scale-[0.99] ${
                              isActive
                                ? 'border-violet-400/60 bg-violet-500/12 dark:border-violet-400/45 dark:bg-violet-500/15'
                                : 'border-zinc-200/80 bg-zinc-50 hover:border-zinc-300 dark:border-white/[0.06] dark:bg-[#09090B]/70 dark:hover:border-white/15'
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                              <span className="truncate">{part.n}</span>
                              {part.host && (
                                <span className="shrink-0 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                  Paid
                                </span>
                              )}
                              {weightLabel && (
                                <span className="shrink-0 font-mono text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                                  {weightLabel}
                                </span>
                              )}
                            </span>
                            <span className="shrink-0 text-right">
                              <span className="block font-mono text-xs font-bold text-zinc-950 tabular-nums dark:text-zinc-50">
                                {formatCurrency(part.v, tab.c)}
                              </span>
                              {tab.c !== activeCurrency && (
                                <span className="block font-mono text-[10px] text-violet-600 tabular-nums dark:text-violet-300">
                                  ≈ {formatCurrency(Math.round(convertAmount(part.v, tab.c, activeCurrency, rates)), activeCurrency)}
                                </span>
                              )}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {(tab.b || tab.r) && (
                <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3 dark:border-white/[0.08] dark:bg-[#09090B]/70">
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                      Pay to <span className="font-semibold text-zinc-800 dark:text-zinc-200">{tab.h}</span>
                    </p>
                    {tab.b && (
                      <p className="truncate text-xs font-semibold text-violet-700 dark:text-violet-300">
                        {tab.b}
                      </p>
                    )}
                    {tab.r && (
                      <p className="truncate font-mono text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        {tab.r}
                      </p>
                    )}
                  </div>
                  {tab.r && (
                    <button
                      type="button"
                      onClick={() => void handleCopyRaast()}
                      className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-semibold tracking-tight text-zinc-800 transition-all hover:bg-zinc-100 active:scale-95 dark:border-white/10 dark:bg-white/[0.06] dark:text-zinc-100 dark:hover:bg-white/[0.12] whitespace-nowrap"
                    >
                      {copiedRaast ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-500 dark:text-emerald-400" />
                          <span className="text-emerald-600 dark:text-emerald-300">
                            Copied!
                          </span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5 text-zinc-400 dark:text-zinc-300" />
                          <span>Copy ID</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              )}

              {tab.role === 'host' && tab.settleSecret && (() => {
                const usedByFriends = (tab.recipients ?? []).filter(
                  (rec) => rec.status === 'settled' && rec.code
                );
                return (
                  <div className="mt-3 space-y-2 rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-2.5 dark:border-white/[0.08] dark:bg-[#09090B]/70">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <KeyRound className="h-3.5 w-3.5 shrink-0 text-violet-500 dark:text-violet-400" />
                        <div className="min-w-0">
                          <p className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                            Starter bill code (private, max 4)
                          </p>
                          <p className="truncate font-mono text-sm font-bold tracking-[0.18em] text-zinc-950 dark:text-zinc-50">
                            {revealApproval
                              ? formatApprovalCodeDisplay(tab.settleSecret)
                              : '••••'}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setRevealApproval((prev) => !prev)}
                          aria-label={revealApproval ? 'Hide approval code' : 'Show approval code'}
                          className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-500 transition-all hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-zinc-100"
                        >
                          {revealApproval ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!tab.settleSecret) return;
                            const ok = await copyToClipboard(
                              normalizeApprovalCode(tab.settleSecret)
                            );
                            if (ok) {
                              setCopiedApproval(true);
                              window.setTimeout(() => setCopiedApproval(false), 1800);
                            }
                          }}
                          aria-label="Copy approval code"
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-zinc-200 bg-white px-2.5 text-[11px] font-semibold text-zinc-800 hover:bg-zinc-100 active:scale-95 dark:border-white/10 dark:bg-white/[0.06] dark:text-zinc-100"
                        >
                          {copiedApproval ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-500" />
                              <span className="text-emerald-600 dark:text-emerald-300">
                                Copied
                              </span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3 text-zinc-400" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                    {usedByFriends.length > 0 && (
                      <p className="border-t border-zinc-200/70 pt-1.5 text-[10px] text-zinc-500 dark:border-white/[0.06] dark:text-zinc-400">
                        Used codes:{' '}
                        <span className="font-mono font-semibold text-zinc-700 dark:text-zinc-200">
                          {usedByFriends
                            .map((rec) => `${rec.name} (${rec.code})`)
                            .join(', ')}
                        </span>
                      </p>
                    )}
                  </div>
                );
              })()}
            </div>

            <button
              type="button"
              onClick={() => void handleShareReceipt()}
              className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-full bg-[#8B5CF6] px-6 py-3.5 text-base font-bold tracking-tight text-white shadow-[0_0_28px_-6px_rgba(139,92,246,0.85)] transition-all hover:bg-violet-500 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400"
            >
              {copiedReceipt ? (
                <>
                  <Check className="h-5 w-5 text-emerald-200" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <Share2 className="h-5 w-5" />
                  <span>Share receipt</span>
                </>
              )}
            </button>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => onToggleSettled(tab.id)}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-zinc-200 bg-white/90 px-4 py-2 text-xs font-semibold tracking-tight text-zinc-800 transition-all hover:bg-zinc-50 active:scale-95 dark:border-white/10 dark:bg-[#111113]/90 dark:text-zinc-200 dark:hover:border-white/20 dark:hover:bg-white/[0.06] whitespace-nowrap"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500 dark:text-emerald-400" />
                <span>{isSettled ? 'Reopen' : tab.p > 2 ? 'Settle all' : 'Settle'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyPayload()}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-zinc-200 bg-white/90 px-4 py-2 text-xs font-semibold tracking-tight text-zinc-800 transition-all hover:bg-zinc-50 active:scale-95 dark:border-white/10 dark:bg-[#111113]/90 dark:text-zinc-200 dark:hover:border-white/20 dark:hover:bg-white/[0.06] whitespace-nowrap"
              >
                {copiedPayload ? (
                  <>
                    <Check className="h-4 w-4 shrink-0 text-emerald-500 dark:text-emerald-400" />
                    <span className="text-emerald-600 dark:text-emerald-300">
                      Copied!
                    </span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 shrink-0 text-zinc-400" />
                    <span>Copy code</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
