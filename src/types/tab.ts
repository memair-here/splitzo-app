import {
  type TabCategory,
  getCategoryMeta,
  isValidCategory,
  pickCategoryClaimBadge,
  resolveTabCategory,
} from '../lib/categories';
import {
  type CurrencyCode,
  DEFAULT_CURRENCY,
  formatCurrency,
  normalizeCurrency,
} from '../lib/currencies';

/**
 * Optional place metadata added manually by the user.
 */
export interface TabPlace {
  name: string;
  address?: string;
  placeId?: string;
}

export type SplitMode = 'equal' | 'exact' | 'percent' | 'shares';

/**
 * Compact participant entry for uneven splits encoded in QR codes.
 */
export interface SplitParticipant {
  /** Short display name (e.g. "You", "Ali") */
  n: string;
  /** Final amount owed in tab currency */
  v: number;
  /** Optional percentage or share multiplier */
  w?: number;
  /** True for the host who paid the bill */
  host?: boolean;
}

/**
 * Compact JSON payload encoded directly inside the Splitzo QR code.
 * Short keys keep QR codes low-density and fast to scan in dim rooms.
 */
export interface SplitzoQRPayload {
  /** Short unique tab ID */
  id: string;
  /** Bill title (e.g. "Dinner at Cheezious") */
  t: string;
  /** Total amount */
  a: number;
  /** Number of people */
  p: number;
  /** Per-person share (or average fallback for uneven splits) */
  s: number;
  /** ISO currency code (e.g. "PKR", "USD") */
  c: CurrencyCode;
  /** Optional split mode (omitted when equal) */
  m?: SplitMode;
  /** Optional per-person breakdown (omitted when equal) */
  sp?: SplitParticipant[];
  /** Optional category id (e.g. "grocery", "ride", "chai", "food") */
  k?: TabCategory;
  /** Optional host bank or wallet name (e.g. "Meezan Bank", "SadaPay") */
  b?: string;
  /** Optional host Raast ID, wallet handle, or IBAN */
  r?: string;
  /** Optional venue/place display name */
  pn?: string;
  /** Optional host settlement commitment hash (public, never includes secret) */
  hc?: string;
  /** Host display name */
  h: string;
  /** Unix timestamp (seconds) */
  ts: number;
}

export type TabRole = 'host' | 'guest';
export type TabStatus = 'pending' | 'partial' | 'settled';
export type SettleState = 'none' | 'requested' | 'declined' | 'approved';

export interface ClaimBadge {
  title: string;
  emoji: string;
  line: string;
}

export interface TabRecipient {
  id: string;
  name: string;
  amount: number;
  status: 'pending' | 'settled';
  settledAt?: number;
  /** Optional request nonce when settled via a friend's request */
  rn?: string;
  /** Unique max-4-char host approval code assigned to this friend */
  code?: string;
}

export interface ApprovedSettlementRecord {
  friend: string;
  amount: number;
  rn: string;
  at: number;
  code?: string;
}

export interface SplitzoTab extends SplitzoQRPayload {
  role: TabRole;
  status: TabStatus;
  settledAt?: number;
  claimBadge?: ClaimBadge;
  place?: TabPlace;
  claimedAs?: string;
  /** Base host tab ID when this guest copy uses a suffixed local ID */
  originId?: string;
  /** Host-only secret used to prove approval (never serialized into bill QR) */
  settleSecret?: string;
  /** Guest settlement approval status */
  settleState?: SettleState;
  /** Guest nonce for the active settlement request */
  settleNonce?: string;
  /** Optional short note from host on approval or decline */
  settleNote?: string;
  /** Unix timestamp of latest settlement request */
  settleRequestedAt?: number;
  /** Host-side log of approved friends for multi-way tabs */
  approvedSettlements?: ApprovedSettlementRecord[];
  /** Host-side per-recipient settlement status for partial or full tracking */
  recipients?: TabRecipient[];
}

export type GenderOption =
  | 'male'
  | 'female'
  | 'non-binary'
  | 'prefer-not-to-say'
  | '';

export interface HostProfile {
  name: string;
  bankName?: string;
  raastId: string;
  avatarDataUrl?: string;
  gender?: GenderOption;
  dob?: string;
}

export type AppView = 'home' | 'create' | 'host-qr' | 'scan';

export const CLAIM_BADGES: ClaimBadge[] = [
  {
    title: 'Quick Scan',
    emoji: '⚡',
    line: 'Locked in fast. Zero bars needed.',
  },
  {
    title: 'Square & Fair',
    emoji: '🤝',
    line: 'Your exact share is saved.',
  },
  {
    title: 'On The Record',
    emoji: '✅',
    line: 'Saved offline in your tabs.',
  },
  {
    title: 'Tab Claimed',
    emoji: '🎯',
    line: 'Ready to settle whenever you are.',
  },
  {
    title: 'Offline Ready',
    emoji: '📶',
    line: 'Claimed with zero signal.',
  },
  {
    title: 'Zero Drama',
    emoji: '✨',
    line: 'Split cleanly, no guesswork.',
  },
];

export function pickRandomClaimBadge(category?: TabCategory): ClaimBadge {
  return pickCategoryClaimBadge(category);
}

/**
 * Generates a compact, QR-safe unique ID.
 */
export function generateTabId(): string {
  const timePart = Date.now().toString(36).slice(-5);
  const randPart = Math.random().toString(36).slice(2, 6);
  return `spz_${timePart}${randPart}`;
}

const VALID_SPLIT_MODES = new Set<SplitMode>(['equal', 'exact', 'percent', 'shares']);

export function sanitizeParticipants(raw: unknown): SplitParticipant[] | undefined {
  if (!Array.isArray(raw) || raw.length < 2 || raw.length > 16) return undefined;
  const parsed: SplitParticipant[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') return undefined;
    const rec = item as Record<string, unknown>;
    const n = typeof rec.n === 'string' ? rec.n.trim().slice(0, 20) : '';
    const v = typeof rec.v === 'number' ? rec.v : Number(rec.v);
    if (!n || !Number.isFinite(v) || v < 0 || v > 50_000_000) return undefined;
    const entry: SplitParticipant = {
      n,
      v: Math.round(v),
    };
    if (typeof rec.w === 'number' && Number.isFinite(rec.w) && rec.w >= 0 && rec.w <= 1000) {
      entry.w = Math.round(rec.w * 10) / 10;
    }
    if (rec.host === true) {
      entry.host = true;
    }
    parsed.push(entry);
  }
  return parsed.length >= 2 ? parsed : undefined;
}

/**
 * Converts a tab into the compact QR JSON string.
 */
export function serializeQRPayload(tab: SplitzoQRPayload): string {
  const payload: SplitzoQRPayload = {
    id: tab.id,
    t: tab.t,
    a: tab.a,
    p: tab.p,
    s: tab.s,
    c: normalizeCurrency(tab.c),
    h: tab.h,
    ts: tab.ts,
  };
  if (tab.m && tab.m !== 'equal' && tab.sp && tab.sp.length >= 2) {
    payload.m = tab.m;
    payload.sp = tab.sp.map((part) => {
      const clean: SplitParticipant = {n: part.n.slice(0, 20), v: Math.round(part.v)};
      if (part.w !== undefined && Number.isFinite(part.w)) {
        clean.w = Math.round(part.w * 10) / 10;
      }
      if (part.host) clean.host = true;
      return clean;
    });
  }
  if (isValidCategory(tab.k)) {
    payload.k = tab.k;
  }
  if (tab.b && tab.b.trim().length > 0) {
    payload.b = tab.b.trim().slice(0, 40);
  }
  if (tab.r && tab.r.trim().length > 0) {
    payload.r = tab.r.trim().slice(0, 64);
  }
  if (tab.pn && tab.pn.trim().length > 0) {
    payload.pn = tab.pn.trim().slice(0, 60);
  }
  if (tab.hc && tab.hc.trim().length > 0) {
    payload.hc = tab.hc.trim().slice(0, 24);
  }
  return JSON.stringify(payload);
}

/**
 * Validates and parses a scanned QR JSON string into a SplitzoQRPayload.
 * Returns null if malformed or missing required fields.
 */
export function parseQRPayload(raw: string): SplitzoQRPayload | null {
  try {
    const trimmed = raw.trim();
    if (!trimmed.startsWith('{') || trimmed.length > 2400) {
      return null;
    }
    const data = JSON.parse(trimmed) as Record<string, unknown>;
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return null;
    }

    const id = typeof data.id === 'string' ? data.id.trim().slice(0, 40) : '';
    const t = typeof data.t === 'string' ? data.t.trim().slice(0, 80) : '';
    const h = typeof data.h === 'string' ? data.h.trim().slice(0, 50) : '';
    const b = typeof data.b === 'string' ? data.b.trim().slice(0, 40) : undefined;
    const r = typeof data.r === 'string' ? data.r.trim().slice(0, 64) : undefined;
    const pn = typeof data.pn === 'string' ? data.pn.trim().slice(0, 60) : undefined;
    const hc = typeof data.hc === 'string' && /^[a-f0-9]{8,24}$/i.test(data.hc.trim())
      ? data.hc.trim().toLowerCase()
      : undefined;
    const c = data.c ? normalizeCurrency(data.c) : DEFAULT_CURRENCY;
    const a = typeof data.a === 'number' ? data.a : Number(data.a);
    const p = typeof data.p === 'number' ? data.p : Number(data.p);
    const s = typeof data.s === 'number' ? data.s : Number(data.s);
    const rawTs = typeof data.ts === 'number' ? data.ts : Number(data.ts);

    if (!id || !t || !h) return null;
    if (!Number.isFinite(a) || a <= 0 || a > 50_000_000) return null;
    if (!Number.isFinite(p) || !Number.isInteger(p) || p < 2 || p > 100) return null;
    if (!Number.isFinite(s) || s < 0 || s > a) return null;

    const rawMode = typeof data.m === 'string' ? (data.m as SplitMode) : undefined;
    const sp = sanitizeParticipants(data.sp);
    const m = rawMode && VALID_SPLIT_MODES.has(rawMode) && rawMode !== 'equal' && sp
      ? rawMode
      : undefined;

    if (!m && s <= 0) return null;

    // Accept either seconds or milliseconds Unix timestamps
    const nowSec = Math.floor(Date.now() / 1000);
    const ts =
      Number.isFinite(rawTs) && rawTs > 0
        ? rawTs > 1_000_000_000_000
          ? Math.floor(rawTs / 1000)
          : Math.floor(rawTs)
        : nowSec;

    const k = resolveTabCategory(data.k, t, pn);

    return {
      id,
      t,
      a: Math.round(a),
      p,
      s: Math.round(s),
      c,
      ...(m && sp ? {m, sp} : {}),
      ...(k ? {k} : {}),
      ...(b ? {b} : {}),
      ...(r ? {r} : {}),
      ...(pn ? {pn} : {}),
      ...(hc ? {hc} : {}),
      h,
      ts,
    };
  } catch {
    return null;
  }
}

/**
 * Formats a Unix timestamp (seconds) into a compact friendly label.
 */
export function formatTabDate(tsSeconds: number): string {
  const date = new Date(tsSeconds * 1000);
  const now = new Date();
  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  const timeStr = date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });

  if (isSameDay) {
    return `Today, ${timeStr}`;
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate();

  if (isYesterday) {
    return `Yesterday, ${timeStr}`;
  }

  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Computes the net amount still owed to the host for a hosted tab (excluding host share).
 */
export function getHostOwedAmount(
  tab: Pick<SplitzoQRPayload, 'a' | 's' | 'p' | 'sp'>
): number {
  if (tab.sp && tab.sp.length >= 2) {
    return Math.max(
      0,
      tab.sp.reduce((sum, part) => (part.host ? sum : sum + Math.max(0, part.v)), 0)
    );
  }
  return Math.max(0, tab.s * (tab.p - 1));
}

/**
 * Generates initial host-side recipient slots (everyone except the host).
 */
export function buildInitialRecipients(
  tab: Pick<SplitzoQRPayload, 'p' | 's' | 'sp'>
): TabRecipient[] {
  if (tab.sp && tab.sp.length >= 2) {
    const guests = tab.sp.filter((part) => !part.host);
    if (guests.length > 0) {
      return guests.map((part, idx) => ({
        id: `rec_${idx + 1}`,
        name: part.n.trim().slice(0, 24) || `Friend ${idx + 1}`,
        amount: Math.max(0, Math.round(part.v)),
        status: 'pending',
      }));
    }
  }
  const count = Math.max(1, Math.min(20, Math.floor(tab.p) - 1));
  return Array.from({length: count}, (_, idx) => ({
    id: `rec_${idx + 1}`,
    name: count === 1 ? 'Friend' : `Friend ${idx + 1}`,
    amount: Math.max(0, Math.round(tab.s)),
    status: 'pending',
  }));
}

/**
 * Returns the host tab's recipient list, lazily migrating older tabs that lack one.
 */
export function getTabRecipients(tab: SplitzoTab): TabRecipient[] {
  if (tab.recipients && tab.recipients.length > 0) {
    return tab.recipients;
  }
  const base = buildInitialRecipients(tab);
  if (tab.status === 'settled') {
    return base.map((rec) => ({
      ...rec,
      status: 'settled',
      settledAt: tab.settledAt,
    }));
  }
  const approved = tab.approvedSettlements ?? [];
  if (approved.length === 0) return base;

  const updated = base.map((rec) => ({...rec}));
  for (const entry of approved) {
    const entryName = entry.friend.trim().toLowerCase();
    let idx = updated.findIndex(
      (r) => r.status === 'pending' && r.name.trim().toLowerCase() === entryName
    );
    if (idx === -1) {
      idx = updated.findIndex((r) => r.status === 'pending');
    }
    if (idx !== -1) {
      updated[idx] = {
        ...updated[idx],
        name: entry.friend.trim().slice(0, 24) || updated[idx].name,
        status: 'settled',
        settledAt: entry.at,
        rn: entry.rn,
      };
    }
  }
  return updated;
}

/**
 * Derives overall host tab status from per-recipient statuses.
 */
export function deriveHostTabStatus(recipients: TabRecipient[]): TabStatus {
  if (recipients.length === 0) return 'pending';
  const paidCount = recipients.filter((r) => r.status === 'settled').length;
  if (paidCount === 0) return 'pending';
  if (paidCount >= recipients.length) return 'settled';
  return 'partial';
}

/**
 * Computes net remaining amount still owed to the host (accounting for partial settlements).
 */
export function getHostRemainingAmount(tab: SplitzoTab): number {
  if (tab.status === 'settled') return 0;
  if (tab.role !== 'host') return tab.s;
  const recipients = getTabRecipients(tab);
  if (recipients.length === 0) return getHostOwedAmount(tab);
  return Math.max(
    0,
    recipients.reduce((sum, r) => (r.status === 'settled' ? sum : sum + Math.max(0, r.amount)), 0)
  );
}

export interface SettlementProgress {
  paid: number;
  total: number;
  pending: number;
  paidNames: string[];
  pendingNames: string[];
}

export function getSettlementProgress(tab: SplitzoTab): SettlementProgress {
  const recipients = getTabRecipients(tab);
  const paidRecs = recipients.filter((r) => r.status === 'settled');
  const pendingRecs = recipients.filter((r) => r.status !== 'settled');
  return {
    paid: paidRecs.length,
    total: recipients.length,
    pending: pendingRecs.length,
    paidNames: paidRecs.map((r) => r.name),
    pendingNames: pendingRecs.map((r) => r.name),
  };
}

/**
 * Returns all approval codes already used by friends on this host tab (normalized uppercase).
 */
export function getUsedApprovalCodes(tab: SplitzoTab, excludeRecipientId?: string): string[] {
  const used = new Set<string>();
  const recipients = getTabRecipients(tab);
  for (const rec of recipients) {
    if (excludeRecipientId && rec.id === excludeRecipientId) continue;
    if (rec.code && rec.code.trim()) {
      used.add(rec.code.trim().toUpperCase());
    }
  }
  for (const entry of tab.approvedSettlements ?? []) {
    if (entry.code && entry.code.trim()) {
      used.add(entry.code.trim().toUpperCase());
    }
  }
  return Array.from(used);
}

/**
 * Builds a clean WhatsApp-ready text receipt summary using the tab's saved currency.
 */
export function buildReceiptText(tab: SplitzoTab): string {
  const code = normalizeCurrency(tab.c);
  const category = getCategoryMeta(resolveTabCategory(tab.k, tab.t, tab.place?.name ?? tab.pn));
  const lines = [
    `*${tab.t}* • Splitzo Receipt ${category.emoji}`,
    `Category: ${category.label}`,
    `Total: *${formatCurrency(tab.a, code)}* (${code})`,
  ];
  if (tab.sp && tab.sp.length >= 2) {
    const modeName = tab.m === 'percent' ? 'Percent' : tab.m === 'shares' ? 'Shares' : 'Exact';
    lines.push(`Split: ${tab.p} ways (${modeName})`);
    for (const part of tab.sp) {
      const tag = part.host ? ' (paid)' : '';
      const weightNote =
        tab.m === 'percent' && part.w !== undefined
          ? ` (${part.w}%)`
          : tab.m === 'shares' && part.w !== undefined
            ? ` (${part.w}x)`
            : '';
      lines.push(`- ${part.n}${tag}: *${formatCurrency(part.v, code)}*${weightNote}`);
    }
  } else {
    lines.push(`Split: ${tab.p} ways, *${formatCurrency(tab.s, code)}* each`);
  }
  lines.push(`Paid by: ${tab.h}`);
  if (tab.place?.name) {
    lines.push(
      `Spot: ${tab.place.name}${tab.place.address ? `, ${tab.place.address}` : ''}`
    );
  }
  if (tab.b && tab.b.trim()) {
    lines.push(`Bank: ${tab.b.trim()}`);
  }
  if (tab.r && tab.r.trim()) {
    lines.push(`Account / ID: \`${tab.r.trim()}\``);
  }
  lines.push('', 'Split in a flash with Splitzo. Works offline.');
  return lines.join('\n');
}
