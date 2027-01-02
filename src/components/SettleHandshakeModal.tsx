import {
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  Copy,
  QrCode,
  RotateCcw,
  Share2,
  ShieldCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {QRCodeSVG} from 'qrcode.react';
import {useEffect, useMemo, useState} from 'react';
import {formatCurrency} from '../lib/currencies';
import {
  type SettleRequestPayload,
  buildSettleAllMessage,
  buildSettleRequestMessage,
  buildSettleResponseMessage,
  formatApprovalCodeDisplay,
  generateRequestNonce,
  getBaseTabId,
  normalizeApprovalCode,
  serializeSettleAll,
  serializeSettleRequest,
  serializeSettleResponse,
} from '../lib/settlement';
import {copyToClipboard} from '../lib/storage';
import {
  type SplitzoTab,
  type TabStatus,
  getSettlementProgress,
  getTabRecipients,
} from '../types/tab';

export interface HostDecisionResult {
  status: 'approved' | 'declined';
  code: string;
  message: string;
  shortCode?: string;
  needsVerifyToken?: boolean;
  note?: string;
  nextTabStatus?: TabStatus;
  paidCount?: number;
  totalCount?: number;
  pendingNames?: string[];
  targetFriend?: string;
}

export interface GuestReplyOutcome {
  ok: boolean;
  approved?: boolean;
  isSettleAll?: boolean;
  tabTitle?: string;
  hostName?: string;
  amountLabel?: string;
  note?: string;
  error?: string;
}

interface GuestSettleRequestModalProps {
  tab: SplitzoTab;
  defaultFriendName: string;
  onEnsureRequest: (
    tabId: string,
    friendName: string,
    nonce?: string
  ) => {nonce: string; friendName: string};
  onSubmitHostReply: (rawCode: string, targetTabId?: string) => GuestReplyOutcome;
  onClose: () => void;
}

export function GuestSettleRequestModal({
  tab,
  defaultFriendName,
  onEnsureRequest,
  onSubmitHostReply,
  onClose,
}: GuestSettleRequestModalProps) {
  const initialFriend = tab.claimedAs?.trim() || defaultFriendName.trim() || 'Friend';
  const [friendName, setFriendName] = useState(initialFriend);
  const [copied, setCopied] = useState(false);
  const [replyInput, setReplyInput] = useState('');
  const [replyOutcome, setReplyOutcome] = useState<GuestReplyOutcome | null>(null);
  const [showRequestQR, setShowRequestQR] = useState(
    tab.settleState === 'requested' || tab.settleState === 'declined'
  );

  const [fallbackNonce] = useState(() => tab.settleNonce || generateRequestNonce());
  const activeNonce = tab.settleNonce || fallbackNonce;

  useEffect(() => {
    if (showRequestQR && (!tab.settleNonce || tab.settleState !== 'requested')) {
      onEnsureRequest(tab.id, friendName.trim().slice(0, 24) || 'Friend', activeNonce);
    }
    // Only create a request nonce when the friend actually opens the request QR flow
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab.id, showRequestQR]);

  const requestInfo = useMemo(() => {
    const cleanFriend = friendName.trim().slice(0, 24) || 'Friend';
    const req: SettleRequestPayload = {
      act: 'sreq',
      id: getBaseTabId(tab),
      f: cleanFriend,
      v: tab.s,
      c: tab.c,
      rn: activeNonce,
      ts: Math.floor(Date.now() / 1000),
    };
    return {
      friend: cleanFriend,
      code: serializeSettleRequest(req),
    };
  }, [tab.id, tab.originId, activeNonce, tab.s, tab.c, friendName]);

  const shareText = useMemo(
    () => buildSettleRequestMessage(tab, requestInfo.friend, requestInfo.code),
    [tab, requestInfo.friend, requestInfo.code]
  );

  const handleCopy = async () => {
    const ok = await copyToClipboard(requestInfo.code);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleShare = async () => {
    const ok = await copyToClipboard(shareText);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    }
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Settle request • ${tab.t}`,
          text: shareText,
        });
      } catch {
        // User dismissed share sheet; text is already copied
      }
    }
  };

  const handleApplyReply = () => {
    const trimmed = replyInput.trim();
    if (!trimmed) return;
    const outcome = onSubmitHostReply(trimmed, tab.id);
    setReplyOutcome(outcome);
    if (outcome.ok && outcome.approved) {
      setReplyInput('');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-md sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settle-req-title"
      onClick={onClose}
    >
      <div
        className="animate-splitzo-spring max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-[2rem] border border-zinc-200 bg-white p-5 shadow-2xl dark:border-white/10 dark:bg-[#111113] sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2
              id="settle-req-title"
              className="font-display text-lg font-bold tracking-tight text-zinc-950 dark:text-zinc-50"
            >
              Ask host to approve
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              {tab.h} must confirm receipt before this bill settles.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-white/10 dark:hover:text-zinc-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {tab.settleState === 'declined' && (
          <div className="mt-3 rounded-2xl border border-rose-400/40 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
            <p className="font-semibold">
              {tab.h} declined your previous request.
            </p>
            {tab.settleNote && <p className="mt-0.5">{tab.settleNote}</p>}
          </div>
        )}

        <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl bg-zinc-100/80 px-3.5 py-2.5 text-xs dark:bg-white/[0.04]">
          <div className="min-w-0">
            <p className="truncate font-semibold text-zinc-900 dark:text-zinc-100">
              {tab.t}
            </p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Pay to {tab.h}
            </p>
          </div>
          <span className="shrink-0 font-mono text-sm font-bold text-amber-600 tabular-nums dark:text-amber-400">
            {formatCurrency(tab.s, tab.c)}
          </span>
        </div>

        {/* Primary fast path: type the host's short approval code */}
        <div className="mt-4">
          <label
            htmlFor="guest-approval-code-input"
            className="block text-xs font-semibold text-zinc-700 dark:text-zinc-200"
          >
            Enter {tab.h}&apos;s approval code
          </label>
          <div className="mt-1.5 flex items-center gap-1.5">
            <input
              id="guest-approval-code-input"
              type="text"
              value={replyInput}
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              onChange={(e) => {
                setReplyInput(e.target.value);
                if (replyOutcome) setReplyOutcome(null);
              }}
              placeholder="e.g. 4829 or CHAI"
              className="min-h-[46px] min-w-0 flex-1 rounded-2xl border border-zinc-200 bg-zinc-50 px-3.5 font-mono text-base font-bold tracking-[0.16em] text-zinc-950 placeholder:font-sans placeholder:text-xs placeholder:font-normal placeholder:tracking-normal placeholder:text-zinc-400 focus:border-violet-400 focus:outline-none dark:border-white/10 dark:bg-[#09090B] dark:text-zinc-50 dark:placeholder:text-zinc-600"
            />
            <button
              type="button"
              onClick={handleApplyReply}
              className="inline-flex min-h-[46px] shrink-0 items-center gap-1.5 rounded-2xl bg-[#8B5CF6] px-4 text-xs font-bold text-white transition-all hover:bg-violet-500 active:scale-95"
            >
              <Check className="h-4 w-4" />
              <span>Confirm</span>
            </button>
          </div>

          {replyOutcome && (
            <div
              role="status"
              className={`mt-2 rounded-xl px-3 py-2 text-xs font-medium ${
                replyOutcome.ok && replyOutcome.approved
                  ? 'border border-emerald-500/30 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200'
                  : 'border border-rose-400/40 bg-rose-50 text-rose-800 dark:bg-rose-500/10 dark:text-rose-200'
              }`}
            >
              {replyOutcome.ok && replyOutcome.approved ? (
                <span>Approved! This bill is now settled.</span>
              ) : replyOutcome.ok && replyOutcome.approved === false ? (
                <span>
                  Declined by {tab.h}.
                  {replyOutcome.note ? ` ${replyOutcome.note}` : ''} Bill stays Pending.
                </span>
              ) : (
                <span>{replyOutcome.error || 'Invalid code.'}</span>
              )}
            </div>
          )}
        </div>

        {/* Optional collapsed request QR flow for when the friend doesn't have the code yet */}
        <div className="mt-4 border-t border-zinc-200/80 pt-3 dark:border-white/[0.08]">
          <button
            type="button"
            onClick={() => setShowRequestQR((prev) => !prev)}
            className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-semibold text-zinc-700 transition-all hover:bg-zinc-100 active:scale-95 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200"
          >
            <QrCode className="h-3.5 w-3.5 text-violet-500 dark:text-violet-400" />
            <span>
              {showRequestQR ? 'Hide request QR' : `No code yet? Ask ${tab.h}`}
            </span>
          </button>

          {showRequestQR && (
            <div className="mt-3 space-y-3">
              <div>
                <label
                  htmlFor="settle-friend-name"
                  className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400"
                >
                  Your name (shown to {tab.h})
                </label>
                <input
                  id="settle-friend-name"
                  type="text"
                  value={friendName}
                  onChange={(e) => setFriendName(e.target.value)}
                  maxLength={24}
                  placeholder="Your name"
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm text-zinc-950 focus:border-violet-400 focus:outline-none dark:border-white/10 dark:bg-[#09090B] dark:text-zinc-50"
                />
              </div>

              <div className="flex flex-col items-center rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-zinc-200/80 dark:ring-transparent">
                <QRCodeSVG
                  value={requestInfo.code}
                  size={168}
                  level="M"
                  marginSize={1}
                  bgColor="#FFFFFF"
                  fgColor="#09090B"
                  title={`Settle request QR for ${tab.t}`}
                  className="h-auto w-[168px]"
                />
                <p className="mt-2 text-center text-[11px] text-zinc-600">
                  Let {tab.h} scan this in Scan, or send it below.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void handleShare()}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full bg-[#8B5CF6] px-3 py-2 text-xs font-semibold text-white transition-all hover:bg-violet-500 active:scale-95"
                >
                  <Share2 className="h-3.5 w-3.5 shrink-0" />
                  <span>Send request</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-semibold text-zinc-800 transition-all hover:bg-zinc-100 active:scale-95 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/[0.08]"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                      <span className="text-emerald-600 dark:text-emerald-300">Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                      <span>Copy request</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface HostDecisionModalProps {
  request: SettleRequestPayload;
  hostTab: SplitzoTab | null;
  onDecide: (
    hostTab: SplitzoTab,
    request: SettleRequestPayload,
    approved: boolean,
    note: string,
    targetRecipientId?: string,
    customCode?: string
  ) => HostDecisionResult;
  onClose: () => void;
}

export function HostDecisionModal({
  request,
  hostTab,
  onDecide,
  onClose,
}: HostDecisionModalProps) {
  const recipients = useMemo(
    () => (hostTab ? getTabRecipients(hostTab) : []),
    [hostTab]
  );

  const defaultRecipientId = useMemo(() => {
    if (recipients.length === 0) return '';
    const reqLower = request.f.trim().toLowerCase();
    const byName = recipients.find(
      (r) => r.status === 'pending' && r.name.trim().toLowerCase() === reqLower
    );
    if (byName) return byName.id;
    const firstPending = recipients.find((r) => r.status === 'pending');
    return firstPending?.id ?? recipients[0].id;
  }, [recipients, request.f]);

  const [selectedRecipientId, setSelectedRecipientId] = useState(defaultRecipientId);
  const [note, setNote] = useState('');
  const [result, setResult] = useState<HostDecisionResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [showQR, setShowQR] = useState(false);

  const fixedApprovalCode = hostTab?.settleSecret
    ? normalizeApprovalCode(hostTab.settleSecret).slice(0, 4)
    : undefined;

  if (!hostTab) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-4 backdrop-blur-md sm:items-center"
        role="dialog"
        aria-modal="true"
        onClick={onClose}
      >
        <div
          className="animate-splitzo-spring w-full max-w-sm rounded-[2rem] border border-amber-400/35 bg-white p-6 text-center shadow-2xl dark:bg-[#111113]"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h2 className="mt-3 font-display text-xl font-bold text-zinc-950 dark:text-zinc-50">
            Host bill not found
          </h2>
          <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
            {request.f} asked to settle {formatCurrency(request.v, request.c)}, but only the host device that created this bill can approve or decline it.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="mt-5 flex min-h-[46px] w-full items-center justify-center rounded-full bg-[#8B5CF6] px-4 py-2.5 text-sm font-bold text-white transition-all hover:bg-violet-500 active:scale-95"
          >
            Got it
          </button>
        </div>
      </div>
    );
  }

  const handleDecision = (approved: boolean) => {
    const cleanNote = note.trim().slice(0, 80);
    const decided = onDecide(
      hostTab,
      request,
      approved,
      cleanNote,
      approved && selectedRecipientId ? selectedRecipientId : undefined,
      approved ? fixedApprovalCode : undefined
    );
    setResult(decided);
  };

  const handleCopy = async () => {
    if (!result) return;
    const textToCopy =
      result.status === 'approved' && result.shortCode && !result.needsVerifyToken
        ? normalizeApprovalCode(result.shortCode)
        : result.code;
    const ok = await copyToClipboard(textToCopy);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleShare = async () => {
    if (!result) return;
    const ok = await copyToClipboard(result.message);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    }
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Settlement ${result.status} • ${hostTab.t}`,
          text: result.message,
        });
      } catch {
        // User closed share sheet
      }
    }
  };

  const hasMultipleFriends = recipients.length >= 2;
  const activeRecipient = recipients.find((r) => r.id === selectedRecipientId);
  const pendingAfterApprove = hasMultipleFriends
    ? recipients.filter((r) => r.status !== 'settled' && r.id !== selectedRecipientId).length
    : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-4 backdrop-blur-md sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="host-decision-title"
    >
      <div className="animate-splitzo-spring max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-[2rem] border border-violet-300 bg-white p-5 text-center shadow-2xl dark:border-violet-400/30 dark:bg-[#111113] sm:p-6">
        {!result ? (
          <>
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-violet-500/15 text-violet-600 dark:text-violet-300">
              <Bell className="h-6 w-6" />
            </div>
            <h2
              id="host-decision-title"
              className="mt-3 font-display text-xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50"
            >
              {request.f} says paid
            </h2>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Can you confirm you actually received payment from {request.f}?
            </p>

            <div className="mt-4 rounded-2xl bg-zinc-100/80 p-4 dark:bg-white/[0.04]">
              <p className="font-mono text-2xl font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
                {formatCurrency(request.v, request.c)}
              </p>
              <p className="mt-1 text-xs font-medium text-zinc-700 dark:text-zinc-200">
                {hostTab.t}
              </p>
              {hasMultipleFriends && (
                <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                  {pendingAfterApprove > 0
                    ? `Only ${request.f} will settle. ${pendingAfterApprove} other ${pendingAfterApprove === 1 ? 'friend stays' : 'friends stay'} Pending.`
                    : `Approving completes the bill for everyone.`}
                </p>
              )}
            </div>

            {hasMultipleFriends && (
              <div className="mt-3 text-left">
                <p className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                  Mark which friend as paid?
                </p>
                <div className="mt-1.5 flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {recipients.map((rec) => {
                    const isPicked = rec.id === selectedRecipientId;
                    const alreadyPaid = rec.status === 'settled';
                    return (
                      <button
                        key={rec.id}
                        type="button"
                        onClick={() => setSelectedRecipientId(rec.id)}
                        className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-all active:scale-95 whitespace-nowrap ${
                          isPicked
                            ? 'border-emerald-500 bg-emerald-600 text-white'
                            : alreadyPaid
                              ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                              : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-violet-400/50 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200'
                        }`}
                      >
                        {alreadyPaid && <Check className="h-3 w-3 shrink-0" />}
                        <span>{rec.name}</span>
                      </button>
                    );
                  })}
                </div>
                {activeRecipient && activeRecipient.name.toLowerCase() !== request.f.trim().toLowerCase() && /^friend(\s+\d+)?$/i.test(activeRecipient.name) && (
                  <p className="mt-1 text-[10px] text-zinc-500 dark:text-zinc-400">
                    Slot &ldquo;{activeRecipient.name}&rdquo; will be renamed to {request.f}.
                  </p>
                )}
              </div>
            )}

            {/* Read-only locked approval code */}
            {fixedApprovalCode && (
              <div className="mt-3 rounded-2xl border border-emerald-500/25 bg-emerald-50/60 p-3 text-center dark:border-emerald-400/20 dark:bg-emerald-500/[0.06]">
                <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-200">
                  Approval code
                </p>
                <p className="mt-1 font-mono text-xl font-bold tracking-[0.22em] text-zinc-950 dark:text-zinc-50">
                  {formatApprovalCodeDisplay(fixedApprovalCode)}
                </p>
              </div>
            )}

            <div className="mt-3 text-left">
              <label
                htmlFor="host-decision-note"
                className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400"
              >
                Optional note (shown if declined)
              </label>
              <input
                id="host-decision-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={80}
                placeholder="e.g., Not received yet"
                className="mt-1 min-h-[40px] w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-xs text-zinc-950 placeholder:text-zinc-400 focus:border-violet-400 focus:outline-none dark:border-white/10 dark:bg-[#09090B] dark:text-zinc-50 dark:placeholder:text-zinc-600"
              />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleDecision(false)}
                className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-full border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700 transition-all hover:bg-rose-100 active:scale-95 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-200"
              >
                <XCircle className="h-4 w-4 shrink-0" />
                <span>Decline</span>
              </button>
              <button
                type="button"
                onClick={() => handleDecision(true)}
                className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-full bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white transition-all hover:bg-emerald-500 active:scale-95"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Approve</span>
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="mt-2.5 text-xs font-medium text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
            >
              Cancel
            </button>
          </>
        ) : (
          <>
            <div
              className={`mx-auto flex h-12 w-12 items-center justify-center rounded-full ${
                result.status === 'approved'
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
              }`}
            >
              {result.status === 'approved' ? (
                <ShieldCheck className="h-6 w-6" />
              ) : (
                <XCircle className="h-6 w-6" />
              )}
            </div>
            <h2 className="mt-3 font-display text-xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              {result.status === 'approved' ? 'Approval ready' : 'Decline ready'}
            </h2>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Send this ONLY to {result.targetFriend || request.f}.
            </p>

            {result.status === 'approved' && result.totalCount && result.totalCount >= 2 && (
              <div
                className={`mt-2.5 rounded-xl px-3 py-2 text-[11px] font-medium ${
                  result.nextTabStatus === 'partial'
                    ? 'bg-sky-50 text-sky-800 dark:bg-sky-500/10 dark:text-sky-200'
                    : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200'
                }`}
              >
                {result.nextTabStatus === 'partial' ? (
                  <>
                    Partially settled ({result.paidCount}/{result.totalCount} paid)
                    {result.pendingNames && result.pendingNames.length > 0
                      ? `. Still pending: ${result.pendingNames.join(', ')}.`
                      : '.'}
                  </>
                ) : (
                  <>All {result.totalCount} friends paid. Bill is now Settled.</>
                )}
              </div>
            )}

            {result.status === 'approved' && result.shortCode && (
              <div className="mt-3 rounded-2xl border border-emerald-500/30 bg-emerald-50/90 px-4 py-3.5 text-center dark:border-emerald-400/30 dark:bg-emerald-500/10">
                <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  Unique approval code
                </p>
                <p className="mt-1 font-mono text-3xl font-bold tracking-[0.22em] text-zinc-950 select-all dark:text-zinc-50">
                  {formatApprovalCodeDisplay(result.shortCode)}
                </p>
                <p className="mt-1 text-[10px] text-zinc-600 dark:text-zinc-400">
                  {result.needsVerifyToken
                    ? 'Tap Send reply below so their offline phone verifies this custom code.'
                    : `Just tell ${result.targetFriend || request.f} this code, or send below.`}
                </p>
              </div>
            )}

            {(result.status === 'declined' || !result.shortCode || showQR) && (
              <div className="mt-3.5 flex flex-col items-center rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-zinc-200/80 dark:ring-transparent">
                <QRCodeSVG
                  value={result.code}
                  size={168}
                  level="M"
                  marginSize={1}
                  bgColor="#FFFFFF"
                  fgColor="#09090B"
                  title="Host settlement reply QR"
                  className="h-auto w-[168px]"
                />
              </div>
            )}

            {result.status === 'approved' && result.shortCode && (
              <button
                type="button"
                onClick={() => setShowQR((prev) => !prev)}
                className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-500 hover:text-violet-600 dark:text-zinc-400 dark:hover:text-violet-300"
              >
                <QrCode className="h-3.5 w-3.5" />
                <span>{showQR ? 'Hide QR' : 'Show QR instead'}</span>
              </button>
            )}

            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void handleShare()}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full bg-[#8B5CF6] px-3 py-2 text-xs font-semibold text-white transition-all hover:bg-violet-500 active:scale-95"
              >
                <Share2 className="h-3.5 w-3.5 shrink-0" />
                <span>Send reply</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-semibold text-zinc-800 transition-all hover:bg-zinc-100 active:scale-95 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                    <span className="text-emerald-600 dark:text-emerald-300">Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-zinc-400" />
                    <span>Copy code</span>
                  </>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="mt-3 flex min-h-[44px] w-full items-center justify-center rounded-full border border-zinc-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200"
            >
              Done
            </button>
          </>
        )}
      </div>
    </div>
  );
}

interface HostSettleManagerModalProps {
  tab: SplitzoTab;
  initialView?: 'manage' | 'broadcast';
  onToggleRecipient: (tabId: string, recipientId: string, customCode?: string) => void;
  onRenameRecipient: (tabId: string, recipientId: string, name: string) => void;
  onSettleAll: (tabId: string) => void;
  onReopenAll: (tabId: string) => void;
  onClose: () => void;
}

export function HostSettleManagerModal({
  tab,
  initialView = 'manage',
  onToggleRecipient,
  onRenameRecipient,
  onSettleAll,
  onReopenAll,
  onClose,
}: HostSettleManagerModalProps) {
  const [view, setView] = useState<'manage' | 'broadcast'>(initialView);
  const [copied, setCopied] = useState(false);
  const [showQR, setShowQR] = useState(false);

  const recipients = useMemo(() => getTabRecipients(tab), [tab]);
  const progress = useMemo(() => getSettlementProgress(tab), [tab]);
  const isAllSettled = tab.status === 'settled';
  const isPartial = tab.status === 'partial';
  const pct = progress.total > 0 ? Math.round((progress.paid / progress.total) * 100) : 0;

  const fixedCode = tab.settleSecret
    ? normalizeApprovalCode(tab.settleSecret).slice(0, 4)
    : '';

  const settleAllCode = useMemo(() => {
    return serializeSettleAll({
      act: 'sall',
      id: getBaseTabId(tab),
      h: tab.h,
      ...(tab.settleSecret ? {proof: tab.settleSecret} : {}),
      ts: Math.floor(Date.now() / 1000),
    });
  }, [tab.id, tab.originId, tab.h, tab.settleSecret]);

  const shortCode = fixedCode || undefined;

  const settleAllMessage = useMemo(
    () => buildSettleAllMessage(tab, settleAllCode, shortCode, false),
    [tab, settleAllCode, shortCode]
  );

  const handleCopy = async () => {
    const textToCopy = shortCode || settleAllCode;
    const ok = await copyToClipboard(textToCopy);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleShare = async () => {
    const ok = await copyToClipboard(settleAllMessage);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    }
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Settled • ${tab.t}`,
          text: settleAllMessage,
        });
      } catch {
        // User dismissed share sheet
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-md sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settle-mgr-title"
      onClick={onClose}
    >
      <div
        className="animate-splitzo-spring max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-[2rem] border border-zinc-200 bg-white p-5 shadow-2xl dark:border-white/10 dark:bg-[#111113] sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2
              id="settle-mgr-title"
              className="font-display text-lg font-bold tracking-tight text-zinc-950 dark:text-zinc-50"
            >
              {view === 'broadcast' ? 'Notify all friends' : 'Settle friends'}
            </h2>
            <p className="mt-0.5 truncate text-xs text-zinc-500 dark:text-zinc-400">
              {tab.t}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-white/10 dark:hover:text-zinc-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Status summary + progress bar */}
        <div className="mt-3 rounded-2xl bg-zinc-100/80 px-3.5 py-2.5 dark:bg-white/[0.04]">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span
              className={`font-semibold ${
                isAllSettled
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : isPartial
                    ? 'text-sky-600 dark:text-sky-400'
                    : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              {isAllSettled
                ? `All settled (${progress.paid}/${progress.total})`
                : isPartial
                  ? `Partially settled (${progress.paid}/${progress.total})`
                  : `Pending (0/${progress.total} paid)`}
            </span>
            <span className="font-mono font-bold text-zinc-900 tabular-nums dark:text-zinc-100">
              {progress.total > 0 ? `${pct}%` : '0%'}
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-white/10">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                isAllSettled ? 'bg-emerald-500' : 'bg-sky-500'
              }`}
              style={{width: `${pct}%`}}
            />
          </div>
        </div>

        {view === 'manage' ? (
          <>
            <p className="mt-3 flex items-center gap-1.5 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
              <Users className="h-3.5 w-3.5 text-violet-500 dark:text-violet-400" />
              <span>Pick who paid (tap name to edit)</span>
            </p>

            <ul className="mt-2 divide-y divide-zinc-200/80 rounded-2xl border border-zinc-200/80 bg-zinc-50/70 px-3 dark:divide-white/[0.07] dark:border-white/[0.08] dark:bg-white/[0.02]">
              {recipients.map((rec) => {
                const paid = rec.status === 'settled';
                return (
                  <li key={rec.id} className="py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <input
                          type="text"
                          value={rec.name}
                          onChange={(e) =>
                            onRenameRecipient(tab.id, rec.id, e.target.value)
                          }
                          maxLength={24}
                          aria-label={`Name for ${rec.name}`}
                          className="w-full truncate rounded-lg bg-transparent px-1 py-0.5 text-xs font-semibold text-zinc-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-violet-400 dark:text-zinc-100 dark:focus:bg-[#09090B]"
                        />
                        <p className="px-1 font-mono text-[11px] text-zinc-500 tabular-nums dark:text-zinc-400">
                          {formatCurrency(rec.amount, tab.c)}
                          {paid && rec.code && (
                            <span className="ml-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
                              · Code: {rec.code}
                            </span>
                          )}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (paid) {
                            onToggleRecipient(tab.id, rec.id);
                          } else {
                            onToggleRecipient(tab.id, rec.id, shortCode);
                          }
                        }}
                        className={`inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-semibold transition-all active:scale-95 whitespace-nowrap ${
                          paid
                            ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300'
                            : 'border-zinc-200 bg-white text-zinc-700 hover:border-emerald-400/50 hover:text-emerald-700 dark:border-white/10 dark:bg-white/[0.05] dark:text-zinc-200 dark:hover:text-emerald-300'
                        }`}
                      >
                        {paid ? (
                          <>
                            <Check className="h-3.5 w-3.5 shrink-0" />
                            <span>Paid</span>
                          </>
                        ) : (
                          <span>Mark paid</span>
                        )}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="mt-4 space-y-2">
              {!isAllSettled ? (
                <button
                  type="button"
                  onClick={() => {
                    onSettleAll(tab.id);
                    setView('broadcast');
                  }}
                  className="flex min-h-[46px] w-full items-center justify-center gap-1.5 rounded-full bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white transition-all hover:bg-emerald-500 active:scale-95"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>Settle all &amp; get share code</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setView('broadcast')}
                    className="flex min-h-[46px] w-full items-center justify-center gap-1.5 rounded-full bg-[#8B5CF6] px-4 py-2.5 text-xs font-bold text-white transition-all hover:bg-violet-500 active:scale-95"
                  >
                    <Share2 className="h-4 w-4 shrink-0" />
                    <span>Share settled code to all</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onReopenAll(tab.id)}
                    className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-300"
                  >
                    <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                    <span>Reopen entire bill</span>
                  </button>
                </>
              )}
              {isPartial && (
                <button
                  type="button"
                  onClick={onClose}
                  className="flex min-h-[40px] w-full items-center justify-center rounded-full border border-zinc-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200"
                >
                  Keep as partially settled
                </button>
              )}
            </div>
          </>
        ) : (
          <>
            <p className="mt-3 text-center text-xs text-zinc-500 dark:text-zinc-400">
              Send this approval code to your friends so they can mark their copy Settled offline.
            </p>
            {shortCode && (
              <div className="mt-3 rounded-2xl border border-violet-300/60 bg-violet-50/90 p-3.5 text-center dark:border-violet-400/30 dark:bg-violet-500/10">
                <span className="text-[11px] font-semibold text-violet-700 dark:text-violet-300">
                  Approval code
                </span>
                <div className="mt-2 flex min-h-[46px] select-all items-center justify-center rounded-xl border border-violet-200 bg-white px-3 font-mono text-2xl font-bold tracking-[0.22em] text-zinc-950 dark:border-white/10 dark:bg-[#09090B] dark:text-zinc-50">
                  {formatApprovalCodeDisplay(shortCode)}
                </div>
              </div>
            )}
            {(!shortCode || showQR) && (
              <div className="mt-3 flex flex-col items-center rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-zinc-200/80 dark:ring-transparent">
                <QRCodeSVG
                  value={settleAllCode}
                  size={168}
                  level="M"
                  marginSize={1}
                  bgColor="#FFFFFF"
                  fgColor="#09090B"
                  title={`Settled code for ${tab.t}`}
                  className="h-auto w-[168px]"
                />
              </div>
            )}
            {shortCode && (
              <button
                type="button"
                onClick={() => setShowQR((prev) => !prev)}
                className="mx-auto mt-2.5 flex items-center gap-1 text-[11px] font-semibold text-zinc-500 hover:text-violet-600 dark:text-zinc-400 dark:hover:text-violet-300"
              >
                <QrCode className="h-3.5 w-3.5" />
                <span>{showQR ? 'Hide QR' : 'Show QR instead'}</span>
              </button>
            )}

            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void handleShare()}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full bg-[#8B5CF6] px-3 py-2 text-xs font-semibold text-white transition-all hover:bg-violet-500 active:scale-95"
              >
                <Share2 className="h-3.5 w-3.5 shrink-0" />
                <span>Send to group</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-semibold text-zinc-800 transition-all hover:bg-zinc-100 active:scale-95 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                    <span className="text-emerald-600 dark:text-emerald-300">Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-zinc-400" />
                    <span>Copy code</span>
                  </>
                )}
              </button>
            </div>

            <div className="mt-3 flex items-center justify-between gap-2">
              {recipients.length >= 2 ? (
                <button
                  type="button"
                  onClick={() => setView('manage')}
                  className="text-xs font-semibold text-violet-600 hover:text-violet-500 dark:text-violet-300"
                >
                  Manage friends
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onReopenAll(tab.id);
                    onClose();
                  }}
                  className="text-xs font-semibold text-zinc-500 hover:text-zinc-800 dark:text-zinc-400"
                >
                  Reopen bill
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-[38px] items-center justify-center rounded-full border border-zinc-200 bg-white px-5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200"
              >
                Done
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

interface GuestResponseResultModalProps {
  outcome: GuestReplyOutcome;
  onDone: () => void;
  onScanAnother: () => void;
}

export function GuestResponseResultModal({
  outcome,
  onDone,
  onScanAnother,
}: GuestResponseResultModalProps) {
  const isApproved = outcome.ok && outcome.approved === true;
  const isDeclined = outcome.ok && outcome.approved === false;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-4 backdrop-blur-md sm:items-center"
      role="dialog"
      aria-modal="true"
    >
      <div className="animate-splitzo-spring w-full max-w-sm rounded-[2rem] border border-zinc-200 bg-white p-6 text-center shadow-2xl dark:border-white/10 dark:bg-[#111113]">
        <div
          className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ${
            isApproved
              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
              : isDeclined
                ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
          }`}
        >
          {isApproved ? (
            <ShieldCheck className="h-7 w-7" />
          ) : isDeclined ? (
            <XCircle className="h-7 w-7" />
          ) : (
            <AlertTriangle className="h-7 w-7" />
          )}
        </div>

        <h2 className="mt-4 font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
          {isApproved
            ? outcome.isSettleAll
              ? 'Bill settled by host!'
              : 'Settlement approved!'
            : isDeclined
              ? 'Declined by host'
              : 'Could not verify'}
        </h2>

        <p className="mt-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
          {isApproved && outcome.isSettleAll && (
            <>
              {outcome.hostName || 'The host'} marked{' '}
              <strong>{outcome.tabTitle}</strong> as settled for everyone. Your copy is now Settled.
            </>
          )}
          {isApproved && !outcome.isSettleAll && (
            <>
              {outcome.hostName || 'The host'} confirmed receipt for{' '}
              <strong>{outcome.tabTitle}</strong> ({outcome.amountLabel}). It is now marked Settled.
            </>
          )}
          {isDeclined && (
            <>
              {outcome.hostName || 'The host'} did not approve settling{' '}
              <strong>{outcome.tabTitle}</strong>. The bill remains Pending.
              {outcome.note ? ` Note: ${outcome.note}` : ''}
            </>
          )}
          {!outcome.ok && (outcome.error || 'This reply code did not match your bill.')}
        </p>

        <div className="mt-5 space-y-2.5">
          <button
            type="button"
            onClick={onDone}
            className="flex min-h-[48px] w-full items-center justify-center rounded-full bg-[#8B5CF6] px-4 py-3 text-sm font-bold text-white transition-all hover:bg-violet-500 active:scale-95"
          >
            View tabs
          </button>
          <button
            type="button"
            onClick={onScanAnother}
            className="flex min-h-[42px] w-full items-center justify-center rounded-full border border-zinc-200 bg-zinc-50 px-4 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-300"
          >
            Scan another
          </button>
        </div>
      </div>
    </div>
  );
}

export {buildSettleResponseMessage, serializeSettleResponse};
