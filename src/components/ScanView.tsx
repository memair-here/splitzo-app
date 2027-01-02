import {Html5Qrcode} from 'html5-qrcode';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CameraOff,
  Check,
  ClipboardPaste,
  Copy,
  MapPin,
  Menu,
  RefreshCw,
  X,
} from 'lucide-react';
import {useCallback, useEffect, useRef, useState} from 'react';
import {
  type TabCategory,
  getCategoryMeta,
  resolveTabCategory,
} from '../lib/categories';
import {
  type CurrencyCode,
  formatCurrency,
  getCurrency,
} from '../lib/currencies';
import {copyToClipboard} from '../lib/storage';
import {
  type SettleRequestPayload,
  extractShortApprovalCode,
  getBaseTabId,
  parseSettleAll,
  parseSettleRequest,
  parseSettleResponse,
} from '../lib/settlement';
import {
  type SplitMode,
  type SplitParticipant,
  type SplitzoQRPayload,
  type SplitzoTab,
  generateTabId,
  parseQRPayload,
} from '../types/tab';
import {
  type GuestReplyOutcome,
  GuestResponseResultModal,
  HostDecisionModal,
  type HostDecisionResult,
} from './SettleHandshakeModal';

export interface ClaimResult {
  tab: SplitzoTab;
  alreadyClaimed: boolean;
}

interface ScanViewProps {
  tabs: SplitzoTab[];
  onClaimTab: (payload: SplitzoQRPayload) => ClaimResult;
  onUpdateClaimedShare?: (tabId: string, participantName: string, amount: number) => void;
  onHostDecideSettlement: (
    hostTab: SplitzoTab,
    request: SettleRequestPayload,
    approved: boolean,
    note: string,
    targetRecipientId?: string,
    customCode?: string
  ) => HostDecisionResult;
  onApplyHostReply: (rawCode: string, targetTabId?: string) => GuestReplyOutcome;
  onBack: () => void;
  onViewTabs: () => void;
  onOpenMenu: () => void;
}

const READER_ELEMENT_ID = 'splitzo-qr-reader';

interface DemoBill {
  t: string;
  a: number;
  p: number;
  s: number;
  c: CurrencyCode;
  k: TabCategory;
  b?: string;
  r: string;
  h: string;
  m?: SplitMode;
  sp?: SplitParticipant[];
}

const DEMO_BILLS: DemoBill[] = [
  {
    t: 'Dinner at Cheezious',
    a: 5800,
    p: 4,
    s: 1450,
    c: 'PKR',
    k: 'food',
    b: 'Meezan Bank',
    r: '0300-4821930',
    h: 'Hamza',
  },
  {
    t: '01 Dozen Eggs & Milk',
    a: 620,
    p: 2,
    s: 310,
    c: 'PKR',
    k: 'grocery',
    b: 'SadaPay',
    r: '0300-4821930',
    h: 'Umair',
  },
  {
    t: 'Uber to Airport',
    a: 48,
    p: 3,
    s: 16,
    c: 'USD',
    k: 'ride',
    b: 'Chase',
    r: '@alex.pay',
    h: 'Alex',
  },
  {
    t: 'Coffee Run',
    a: 24,
    p: 3,
    s: 8,
    c: 'USD',
    k: 'chai',
    b: 'Revolut',
    r: '@alex.pay',
    h: 'Alex',
  },
  {
    t: 'Team Biryani',
    a: 4500,
    p: 3,
    s: 1500,
    c: 'PKR',
    k: 'food',
    b: 'NayaPay',
    r: '0321-5550199',
    h: 'Zain',
    m: 'shares',
    sp: [
      {n: 'Zain', v: 1800, w: 2, host: true},
      {n: 'Ali', v: 1800, w: 2},
      {n: 'Sara', v: 900, w: 1},
    ],
  },
];

type CameraState = 'starting' | 'active' | 'error';

export function ScanView({
  tabs,
  onClaimTab,
  onUpdateClaimedShare,
  onHostDecideSettlement,
  onApplyHostReply,
  onBack,
  onViewTabs,
  onOpenMenu,
}: ScanViewProps) {
  const [cameraState, setCameraState] = useState<CameraState>('starting');
  const [cameraError, setCameraError] = useState('');
  const [scanNotice, setScanNotice] = useState<string | null>(null);
  const [showFallback, setShowFallback] = useState(false);
  const [pastedCode, setPastedCode] = useState('');
  const [pasteError, setPasteError] = useState<string | null>(null);
  const [claimResult, setClaimResult] = useState<ClaimResult | null>(null);
  const [pendingRequest, setPendingRequest] = useState<SettleRequestPayload | null>(null);
  const [replyOutcome, setReplyOutcome] = useState<GuestReplyOutcome | null>(null);
  const [copiedRaast, setCopiedRaast] = useState(false);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const isMountedRef = useRef(true);
  const isLockedRef = useRef(false);

  const stopScanner = useCallback(async () => {
    const scanner = scannerRef.current;
    if (!scanner) return;
    try {
      if (scanner.isScanning) {
        await scanner.stop();
      }
    } catch {
      // Ignore stop errors if camera was already halted
    }
    try {
      scanner.clear();
    } catch {
      // Ignore clear errors on unmounted nodes
    }
    scannerRef.current = null;
  }, []);

  const handleDecodedPayload = useCallback(
    async (rawText: string) => {
      if (isLockedRef.current) return;

      // 1. Friend settlement request scanned by host
      const settleReq = parseSettleRequest(rawText);
      if (settleReq) {
        isLockedRef.current = true;
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate([80, 40, 80]);
        }
        await stopScanner();
        if (!isMountedRef.current) return;
        setShowFallback(false);
        setPastedCode('');
        setPasteError(null);
        setPendingRequest(settleReq);
        return;
      }

      // 2. Host approve/decline reply or settle-all broadcast scanned by friend
      const settleRes = parseSettleResponse(rawText);
      const settleAll = parseSettleAll(rawText);
      if (settleRes || settleAll) {
        isLockedRef.current = true;
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate([80, 40, 80]);
        }
        await stopScanner();
        if (!isMountedRef.current) return;
        setShowFallback(false);
        setPastedCode('');
        setPasteError(null);
        setReplyOutcome(onApplyHostReply(rawText));
        return;
      }

      // 3. Standard Splitzo bill QR
      const parsed = parseQRPayload(rawText);
      if (!parsed) {
        setScanNotice('Not a Splitzo QR.');
        window.setTimeout(() => {
          if (isMountedRef.current) setScanNotice(null);
        }, 2400);
        return;
      }

      isLockedRef.current = true;
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate([80, 40, 80]);
      }

      await stopScanner();
      if (!isMountedRef.current) return;

      const result = onClaimTab(parsed);
      setShowFallback(false);
      setPastedCode('');
      setPasteError(null);
      setClaimResult(result);
    },
    [onApplyHostReply, onClaimTab, stopScanner]
  );

  const startScanner = useCallback(async () => {
    await stopScanner();
    if (!isMountedRef.current) return;

    const container = document.getElementById(READER_ELEMENT_ID);
    if (!container) return;

    setCameraState('starting');
    setCameraError('');
    isLockedRef.current = false;

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setCameraState('error');
      setCameraError('No camera here. Use Demo / Paste below.');
      return;
    }

    try {
      const scanner = new Html5Qrcode(READER_ELEMENT_ID, {verbose: false});
      scannerRef.current = scanner;

      await scanner.start(
        {facingMode: 'environment'},
        {
          fps: 10,
          qrbox: {width: 220, height: 220},
          aspectRatio: 1,
        },
        (decodedText) => {
          void handleDecodedPayload(decodedText);
        },
        () => {
          // Ignore per-frame misses
        }
      );

      if (isMountedRef.current) {
        setCameraState('active');
      } else {
        await stopScanner();
      }
    } catch (err) {
      await stopScanner();
      if (!isMountedRef.current) return;
      const message = err instanceof Error ? err.message : String(err);
      const isDenied = /notallowed|permission|denied/i.test(message);
      setCameraState('error');
      setCameraError(
        isDenied
          ? 'Camera blocked. Allow access or use Demo / Paste.'
          : 'Camera unavailable. Use Demo / Paste to test.'
      );
    }
  }, [handleDecodedPayload, stopScanner]);

  useEffect(() => {
    isMountedRef.current = true;
    const timer = window.setTimeout(() => {
      void startScanner();
    }, 60);

    return () => {
      isMountedRef.current = false;
      window.clearTimeout(timer);
      void stopScanner();
    };
  }, [startScanner, stopScanner]);

  const handleLoadDemo = (bill: DemoBill) => {
    const demoPayload: SplitzoQRPayload = {
      id: generateTabId(),
      t: bill.t,
      a: bill.a,
      p: bill.p,
      s: bill.s,
      c: bill.c,
      k: bill.k,
      ...(bill.b ? {b: bill.b} : {}),
      r: bill.r,
      h: bill.h,
      ts: Math.floor(Date.now() / 1000),
      ...(bill.m && bill.m !== 'equal' ? {m: bill.m} : {}),
      ...(bill.sp ? {sp: bill.sp} : {}),
    };
    void handleDecodedPayload(JSON.stringify(demoPayload));
  };

  const handleClaimPasted = () => {
    const trimmed = pastedCode.trim();
    if (
      parseSettleRequest(trimmed) ||
      parseSettleResponse(trimmed) ||
      parseSettleAll(trimmed)
    ) {
      setPasteError(null);
      void handleDecodedPayload(trimmed);
      return;
    }
    if (extractShortApprovalCode(trimmed)) {
      isLockedRef.current = true;
      setShowFallback(false);
      setPastedCode('');
      setPasteError(null);
      void stopScanner().then(() => {
        if (isMountedRef.current) {
          setReplyOutcome(onApplyHostReply(trimmed));
        }
      });
      return;
    }
    const parsed = parseQRPayload(trimmed);
    if (!parsed) {
      setPasteError('Enter an approval code (e.g. 4829) or paste a bill QR code.');
      return;
    }
    setPasteError(null);
    void handleDecodedPayload(JSON.stringify(parsed));
  };

  const handleScanAnother = () => {
    setClaimResult(null);
    setPendingRequest(null);
    setReplyOutcome(null);
    setCopiedRaast(false);
    isLockedRef.current = false;
    void startScanner();
  };

  const handleCopyRaast = async (raast: string) => {
    const ok = await copyToClipboard(raast);
    if (ok && isMountedRef.current) {
      setCopiedRaast(true);
      window.setTimeout(() => {
        if (isMountedRef.current) setCopiedRaast(false);
      }, 2000);
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-28 pt-safe sm:px-6 lg:px-10 lg:py-10">
      <header className="flex items-center justify-between gap-3 pt-2 lg:pt-0">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-zinc-600 transition-all hover:bg-zinc-200/70 hover:text-zinc-950 active:scale-95 dark:text-zinc-300 dark:hover:bg-white/[0.06] dark:hover:text-zinc-50 lg:hidden"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 lg:text-4xl">
              Scan to claim
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 sm:text-sm">
              Scan a bill QR, settle request, reply, or settle-all code offline.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenMenu}
          aria-label="Open menu"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-white/90 text-zinc-700 shadow-sm backdrop-blur-md transition-all hover:border-zinc-300 hover:text-zinc-950 active:scale-95 dark:border-white/10 dark:bg-[#111113]/90 dark:text-zinc-200 dark:shadow-none dark:hover:border-white/20 dark:hover:text-zinc-50"
        >
          <Menu className="h-[18px] w-[18px]" />
        </button>
      </header>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:mt-6 sm:gap-6 lg:mt-8 lg:grid-cols-12 lg:items-start lg:gap-8">
        {/* Camera stage */}
        <div className="lg:col-span-7">
          <div className="relative mx-auto aspect-square w-full max-w-[400px] overflow-hidden rounded-3xl border border-zinc-200 bg-zinc-900 shadow-sm dark:border-white/10 dark:bg-[#111113] dark:shadow-none lg:max-w-none">
            <div id={READER_ELEMENT_ID} className="h-full w-full" />

            {cameraState === 'active' && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center"
              >
                <div className="relative h-56 w-56">
                  <span className="absolute left-0 top-0 h-8 w-8 rounded-tl-2xl border-l-[3px] border-t-[3px] border-violet-400" />
                  <span className="absolute right-0 top-0 h-8 w-8 rounded-tr-2xl border-r-[3px] border-t-[3px] border-violet-400" />
                  <span className="absolute bottom-0 left-0 h-8 w-8 rounded-bl-2xl border-b-[3px] border-l-[3px] border-violet-400" />
                  <span className="absolute bottom-0 right-0 h-8 w-8 rounded-br-2xl border-b-[3px] border-r-[3px] border-violet-400" />
                  <div className="animate-splitzo-scan absolute inset-x-3 top-2 h-0.5 rounded-full bg-violet-400 shadow-[0_0_14px_rgba(139,92,246,0.95)]" />
                </div>
              </div>
            )}

            {cameraState === 'starting' && !claimResult && !pendingRequest && !replyOutcome && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-white p-6 text-center dark:bg-[#111113]">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-zinc-200 bg-violet-500/12 text-violet-600 dark:border-white/10 dark:bg-violet-500/15 dark:text-violet-300">
                  <Camera className="h-6 w-6" />
                </div>
                <p className="text-sm font-semibold tracking-tight text-zinc-700 dark:text-zinc-200">
                  Starting camera...
                </p>
              </div>
            )}

            {cameraState === 'error' && !claimResult && !pendingRequest && !replyOutcome && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-white p-6 text-center dark:bg-[#111113]">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-zinc-200 bg-zinc-100 text-zinc-600 dark:border-white/10 dark:bg-white/[0.05] dark:text-zinc-300">
                  <CameraOff className="h-6 w-6" />
                </div>
                <p className="font-display text-base font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
                  Camera off
                </p>
                <p className="max-w-[240px] text-xs text-zinc-500 dark:text-zinc-400">
                  {cameraError}
                </p>
                <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => void startScanner()}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-800 transition-all hover:bg-zinc-200 active:scale-95 dark:border-white/10 dark:bg-white/[0.06] dark:text-zinc-100 dark:hover:bg-white/[0.1]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Retry</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowFallback(true)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#8B5CF6] px-4 py-2 text-xs font-semibold text-white transition-all hover:bg-violet-500 active:scale-95 lg:hidden"
                  >
                    <ClipboardPaste className="h-3.5 w-3.5" />
                    <span>Demo / Paste</span>
                  </button>
                </div>
              </div>
            )}

            {scanNotice && (
              <div
                role="status"
                className="absolute inset-x-4 bottom-4 flex items-center justify-center gap-2 rounded-full border border-amber-400/35 bg-zinc-950/90 px-4 py-2 text-xs font-semibold text-amber-200 backdrop-blur-md"
              >
                <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" />
                <span>{scanNotice}</span>
              </div>
            )}
          </div>

          <div className="mx-auto mt-4 max-w-[400px] lg:hidden">
            <button
              type="button"
              onClick={() => setShowFallback(true)}
              className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full border border-zinc-200 bg-white/90 px-5 py-3 text-sm font-semibold tracking-tight text-zinc-900 shadow-sm backdrop-blur-xl transition-all hover:border-zinc-300 hover:bg-zinc-50 active:scale-95 dark:border-white/10 dark:bg-[#111113]/90 dark:text-zinc-100 dark:shadow-none dark:hover:border-white/20 dark:hover:bg-white/[0.06]"
            >
              <ClipboardPaste className="h-4 w-4 text-violet-600 dark:text-violet-400" />
              <span>Demo / Paste Code</span>
            </button>
          </div>
        </div>

        {/* Desktop Demo / Paste panel */}
        <div className="hidden space-y-4 lg:col-span-5 lg:block">
          <div className="rounded-3xl border border-zinc-200 bg-white/90 p-6 shadow-sm backdrop-blur-xl dark:border-white/10 dark:bg-[#111113]/90 dark:shadow-none">
            <h2 className="font-display text-lg font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              Demo / Paste
            </h2>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Tap a sample split or paste a host code.
            </p>

            <div className="mt-4 space-y-2">
              {DEMO_BILLS.map((bill) => {
                const meta = getCurrency(bill.c);
                return (
                  <button
                    key={bill.t}
                    type="button"
                    onClick={() => handleLoadDemo(bill)}
                    className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-2.5 text-left transition-all hover:border-violet-400/50 hover:bg-zinc-100 active:scale-[0.98] dark:border-white/[0.08] dark:bg-[#09090B]/70 dark:hover:border-violet-400/40 dark:hover:bg-white/[0.04]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                        {bill.t}
                      </p>
                      <p className="text-[11px] text-zinc-500">
                        <span aria-hidden="true">{meta.flag}</span> {bill.c} · {bill.h} · {bill.p}x
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-sm font-semibold text-violet-600 tabular-nums dark:text-violet-300">
                      {bill.m && bill.m !== 'equal' ? 'Uneven' : formatCurrency(bill.s, bill.c)}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-5 border-t border-zinc-200/80 pt-4 dark:border-white/[0.08]">
              <textarea
                rows={3}
                value={pastedCode}
                onChange={(e) => {
                  setPastedCode(e.target.value);
                  if (pasteError) setPasteError(null);
                }}
                placeholder="Enter approval code (e.g. 4829) or paste bill code"
                className="w-full rounded-2xl border border-zinc-200 bg-zinc-50 p-3 font-mono text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-violet-400 focus:outline-none dark:border-white/10 dark:bg-[#09090B]/80 dark:text-zinc-100 dark:placeholder:text-zinc-600 dark:focus:border-violet-400/60"
              />
              {pasteError && (
                <p className="mt-1.5 text-xs text-amber-600 dark:text-amber-300">
                  {pasteError}
                </p>
              )}
              <button
                type="button"
                onClick={handleClaimPasted}
                className="mt-3 flex min-h-[44px] w-full items-center justify-center rounded-full bg-[#8B5CF6] px-4 py-2.5 text-sm font-semibold tracking-tight text-white transition-all hover:bg-violet-500 active:scale-95"
              >
                Claim code
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Demo / Paste modal */}
      {showFallback && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="fallback-modal-title"
        >
          <div className="animate-splitzo-spring w-full max-w-md rounded-3xl border border-zinc-200 bg-white p-5 dark:border-white/10 dark:bg-[#111113] sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="fallback-modal-title"
                  className="font-display text-lg font-bold tracking-tight text-zinc-950 dark:text-zinc-50"
                >
                  Demo / Paste
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  Pick a sample bill or paste a Splitzo code.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowFallback(false)}
                aria-label="Close"
                className="-mr-2 -mt-2 flex h-10 w-10 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-zinc-100 active:scale-95"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-2">
              {DEMO_BILLS.map((bill) => {
                const meta = getCurrency(bill.c);
                return (
                  <button
                    key={bill.t}
                    type="button"
                    onClick={() => handleLoadDemo(bill)}
                    className="flex min-h-[50px] w-full items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-left transition-all hover:border-violet-400/50 active:scale-[0.98] dark:border-white/[0.08] dark:bg-[#09090B]/80 dark:hover:border-violet-400/40"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                        {bill.t}
                      </p>
                      <p className="text-[11px] text-zinc-500">
                        <span aria-hidden="true">{meta.flag}</span> {bill.c} · {bill.h} · {bill.p}x
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-sm font-semibold text-violet-600 tabular-nums dark:text-violet-300">
                      {bill.m && bill.m !== 'equal' ? 'Uneven' : formatCurrency(bill.s, bill.c)}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 border-t border-zinc-200/80 pt-4 dark:border-white/[0.08]">
              <textarea
                rows={2}
                value={pastedCode}
                onChange={(e) => {
                  setPastedCode(e.target.value);
                  if (pasteError) setPasteError(null);
                }}
                placeholder="Enter approval code (e.g. 4829) or paste bill code"
                className="w-full rounded-2xl border border-zinc-200 bg-zinc-50 p-3 font-mono text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-violet-400 focus:outline-none dark:border-white/10 dark:bg-[#09090B]/80 dark:text-zinc-100 dark:placeholder:text-zinc-600 dark:focus:border-violet-400/60"
              />
              {pasteError && (
                <p className="mt-1.5 text-xs text-amber-600 dark:text-amber-300">
                  {pasteError}
                </p>
              )}
              <button
                type="button"
                onClick={handleClaimPasted}
                className="mt-3 flex min-h-[46px] w-full items-center justify-center rounded-full bg-[#8B5CF6] px-4 py-2.5 text-sm font-semibold tracking-tight text-white transition-all hover:bg-violet-500 active:scale-95"
              >
                Claim code
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Spring-animated Splitzo Claimed! Modal */}
      {claimResult && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-4 backdrop-blur-md sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="claimed-modal-title"
        >
          <div className="animate-splitzo-spring max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-[2rem] border border-violet-300 bg-white p-5 text-center shadow-[0_24px_80px_-20px_rgba(139,92,246,0.45)] dark:border-violet-400/35 dark:bg-[#111113] dark:shadow-[0_24px_80px_-20px_rgba(139,92,246,0.6)] sm:p-6">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/15 text-emerald-600 dark:border-emerald-400/30 dark:text-emerald-400">
              <Check className="h-7 w-7" strokeWidth={2.7} />
            </div>

            <h2
              id="claimed-modal-title"
              className="mt-4 font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50"
            >
              {claimResult.alreadyClaimed ? 'Already saved!' : 'Splitzo Claimed!'}
            </h2>

            <div className="mt-4 rounded-2xl border border-zinc-200 bg-zinc-50 p-4 dark:border-white/[0.08] dark:bg-[#09090B]/80">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {claimResult.tab.claimedAs
                  ? `${claimResult.tab.claimedAs} owes ${claimResult.tab.h}`
                  : `You owe ${claimResult.tab.h}`}
              </p>
              <p className="mt-1 font-mono text-3xl font-bold tracking-tight text-amber-600 tabular-nums dark:text-amber-400">
                {formatCurrency(claimResult.tab.s, claimResult.tab.c)}
              </p>
              <p className="mt-1.5 text-xs text-zinc-500">
                {(() => {
                  const cat = getCategoryMeta(
                    resolveTabCategory(
                      claimResult.tab.k,
                      claimResult.tab.t,
                      claimResult.tab.place?.name ?? claimResult.tab.pn
                    )
                  );
                  return (
                    <>
                      <span aria-hidden="true">{cat.emoji}</span> {cat.label} · {claimResult.tab.t} · {claimResult.tab.p}x · {claimResult.tab.c}
                    </>
                  );
                })()}
              </p>
              {(claimResult.tab.place?.name || claimResult.tab.pn) && (
                <p className="mt-1 inline-flex max-w-full items-center justify-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                  <MapPin className="h-3 w-3 shrink-0 text-violet-500 dark:text-violet-400" />
                  <span className="truncate">
                    {claimResult.tab.place?.name ?? claimResult.tab.pn}
                  </span>
                </p>
              )}
            </div>

            {claimResult.tab.sp &&
              claimResult.tab.sp.some((part) => !part.host) &&
              (() => {
                const guests = claimResult.tab.sp.filter((part) => !part.host);
                return (
                  <div className="mt-3 rounded-2xl border border-zinc-200 bg-zinc-50 p-3 text-left dark:border-white/[0.08] dark:bg-[#09090B]/70">
                    <p className="mb-2 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                      Who are you? Pick your share:
                    </p>
                    <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                      {guests.map((part, idx) => {
                        const isPicked = claimResult.tab.claimedAs === part.n;
                        return (
                          <button
                            key={`${part.n}_${idx}`}
                            type="button"
                            onClick={() => {
                              onUpdateClaimedShare?.(claimResult.tab.id, part.n, part.v);
                              setClaimResult((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      tab: {
                                        ...prev.tab,
                                        s: part.v,
                                        claimedAs: part.n,
                                      },
                                    }
                                  : null
                              );
                            }}
                            className={`inline-flex min-h-[32px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-all active:scale-95 ${
                              isPicked
                                ? 'border-violet-500 bg-[#8B5CF6] text-white shadow-sm'
                                : 'border-zinc-200 bg-white text-zinc-800 hover:border-violet-400/50 dark:border-white/10 dark:bg-[#141417] dark:text-zinc-100'
                            }`}
                          >
                            <span>{part.n}</span>
                            <span
                              className={`font-mono text-[11px] tabular-nums ${
                                isPicked ? 'text-violet-100' : 'text-zinc-500 dark:text-zinc-400'
                              }`}
                            >
                              {formatCurrency(part.v, claimResult.tab.c)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

            {claimResult.tab.claimBadge && (
              <div className="mt-3 rounded-2xl border border-violet-300/60 bg-violet-50 px-4 py-3 dark:border-violet-400/25 dark:bg-violet-500/10">
                <p className="font-display text-sm font-bold tracking-tight text-violet-800 dark:text-violet-200">
                  {claimResult.tab.claimBadge.title}{' '}
                  <span aria-hidden="true">{claimResult.tab.claimBadge.emoji}</span>
                </p>
                <p className="mt-0.5 text-xs text-violet-700/80 dark:text-violet-200/75">
                  {claimResult.tab.claimBadge.line}
                </p>
              </div>
            )}

            {(claimResult.tab.h || claimResult.tab.b || claimResult.tab.r) && (
              <div className="mt-3 rounded-2xl border border-zinc-200 bg-zinc-50 px-3.5 py-3 text-left dark:border-white/[0.08] dark:bg-[#09090B]/80">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <p className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                      Sender &amp; payment details
                    </p>
                    <p className="truncate text-xs text-zinc-700 dark:text-zinc-300">
                      <span className="text-zinc-500 dark:text-zinc-400">Name: </span>
                      <span className="font-semibold text-zinc-950 dark:text-zinc-50">
                        {claimResult.tab.h}
                      </span>
                    </p>
                    {claimResult.tab.b && (
                      <p className="truncate text-xs text-zinc-700 dark:text-zinc-300">
                        <span className="text-zinc-500 dark:text-zinc-400">Bank: </span>
                        <span className="font-semibold text-violet-700 dark:text-violet-300">
                          {claimResult.tab.b}
                        </span>
                      </p>
                    )}
                    {claimResult.tab.r && (
                      <p className="break-all font-mono text-xs font-medium text-zinc-900 dark:text-zinc-100">
                        {claimResult.tab.r}
                      </p>
                    )}
                  </div>
                  {claimResult.tab.r && (
                    <button
                      type="button"
                      onClick={() => void handleCopyRaast(claimResult.tab.r!)}
                      className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3 py-1 text-xs font-semibold text-zinc-800 transition-all hover:bg-zinc-100 active:scale-95 dark:border-white/10 dark:bg-white/[0.06] dark:text-zinc-100 dark:hover:bg-white/[0.12] whitespace-nowrap"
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
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copy ID</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={onViewTabs}
                className="flex min-h-[48px] w-full items-center justify-center rounded-full bg-[#8B5CF6] px-4 py-3 text-sm font-bold tracking-tight text-white shadow-[0_0_24px_-6px_rgba(139,92,246,0.8)] transition-all hover:bg-violet-500 active:scale-95"
              >
                Done
              </button>
              <button
                type="button"
                onClick={handleScanAnother}
                className="flex min-h-[42px] w-full items-center justify-center rounded-full border border-zinc-200 bg-zinc-50 px-4 py-2 text-sm font-semibold tracking-tight text-zinc-700 transition-all hover:bg-zinc-100 active:scale-95 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:bg-white/[0.08]"
              >
                Scan another
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingRequest && (
        <HostDecisionModal
          request={pendingRequest}
          hostTab={
            tabs.find(
              (t) => t.role === 'host' && getBaseTabId(t) === pendingRequest.id
            ) ?? null
          }
          onDecide={onHostDecideSettlement}
          onClose={() => {
            setPendingRequest(null);
            isLockedRef.current = false;
            void startScanner();
          }}
        />
      )}

      {replyOutcome && (
        <GuestResponseResultModal
          outcome={replyOutcome}
          onDone={onViewTabs}
          onScanAnother={handleScanAnother}
        />
      )}
    </div>
  );
}
