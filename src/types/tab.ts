import {
  type CurrencyCode,
  DEFAULT_CURRENCY,
  formatCurrency,
  normalizeCurrency,
} from '../lib/currencies';

/**
 * Optional place metadata attached from the Nearby picker.
 */
export interface TabPlace {
  name: string;
  address?: string;
  placeId?: string;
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
  /** Number of people (equal split) */
  p: number;
  /** Per-person share amount */
  s: number;
  /** ISO currency code (e.g. "PKR", "USD") */
  c: CurrencyCode;
  /** Optional host Raast ID, wallet handle, or IBAN */
  r?: string;
  /** Optional venue/place display name */
  pn?: string;
  /** Host display name */
  h: string;
  /** Unix timestamp (seconds) */
  ts: number;
}

export type TabRole = 'host' | 'guest';
export type TabStatus = 'pending' | 'settled';

export interface ClaimBadge {
  title: string;
  emoji: string;
  line: string;
}

export interface SplitzoTab extends SplitzoQRPayload {
  role: TabRole;
  status: TabStatus;
  settledAt?: number;
  claimBadge?: ClaimBadge;
  place?: TabPlace;
}

export type GenderOption =
  | 'male'
  | 'female'
  | 'non-binary'
  | 'prefer-not-to-say'
  | '';

export interface HostProfile {
  name: string;
  raastId: string;
  avatarDataUrl?: string;
  gender?: GenderOption;
  dob?: string;
}

export type AppView = 'home' | 'create' | 'host-qr' | 'scan';

export const CLAIM_BADGES: ClaimBadge[] = [
  {
    title: 'Speed Demon',
    emoji: '🏆',
    line: 'Zero guilt. Pick the dessert next time.',
  },
  {
    title: 'First Tapper',
    emoji: '⚡',
    line: 'Fastest scan at the table tonight.',
  },
  {
    title: 'Table MVP',
    emoji: '🎯',
    line: 'Never leaves the host chasing a tab.',
  },
  {
    title: 'Dead-Zone Ninja',
    emoji: '🥷',
    line: 'Zero bars, zero excuses, locked in.',
  },
  {
    title: 'Split Royalty',
    emoji: '👑',
    line: 'Keeping the group chat peaceful since day one.',
  },
  {
    title: 'Chai Sponsor',
    emoji: '☕',
    line: 'Claimed before the waiter turned around.',
  },
];

export function pickRandomClaimBadge(): ClaimBadge {
  return CLAIM_BADGES[Math.floor(Math.random() * CLAIM_BADGES.length)];
}

/**
 * Generates a compact, QR-safe unique ID.
 */
export function generateTabId(): string {
  const timePart = Date.now().toString(36).slice(-5);
  const randPart = Math.random().toString(36).slice(2, 6);
  return `spz_${timePart}${randPart}`;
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
  if (tab.r && tab.r.trim().length > 0) {
    payload.r = tab.r.trim();
  }
  if (tab.pn && tab.pn.trim().length > 0) {
    payload.pn = tab.pn.trim().slice(0, 60);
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
    if (!trimmed.startsWith('{') || trimmed.length > 1200) {
      return null;
    }
    const data = JSON.parse(trimmed) as Record<string, unknown>;
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return null;
    }

    const id = typeof data.id === 'string' ? data.id.trim().slice(0, 40) : '';
    const t = typeof data.t === 'string' ? data.t.trim().slice(0, 80) : '';
    const h = typeof data.h === 'string' ? data.h.trim().slice(0, 50) : '';
    const r = typeof data.r === 'string' ? data.r.trim().slice(0, 64) : undefined;
    const pn = typeof data.pn === 'string' ? data.pn.trim().slice(0, 60) : undefined;
    const c = data.c ? normalizeCurrency(data.c) : DEFAULT_CURRENCY;
    const a = typeof data.a === 'number' ? data.a : Number(data.a);
    const p = typeof data.p === 'number' ? data.p : Number(data.p);
    const s = typeof data.s === 'number' ? data.s : Number(data.s);
    const rawTs = typeof data.ts === 'number' ? data.ts : Number(data.ts);

    if (!id || !t || !h) return null;
    if (!Number.isFinite(a) || a <= 0 || a > 50_000_000) return null;
    if (!Number.isFinite(p) || !Number.isInteger(p) || p < 2 || p > 100) return null;
    if (!Number.isFinite(s) || s <= 0 || s > a) return null;

    // Accept either seconds or milliseconds Unix timestamps
    const nowSec = Math.floor(Date.now() / 1000);
    const ts =
      Number.isFinite(rawTs) && rawTs > 0
        ? rawTs > 1_000_000_000_000
          ? Math.floor(rawTs / 1000)
          : Math.floor(rawTs)
        : nowSec;

    return {
      id,
      t,
      a: Math.round(a),
      p,
      s: Math.round(s),
      c,
      ...(r ? {r} : {}),
      ...(pn ? {pn} : {}),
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
export function getHostOwedAmount(tab: Pick<SplitzoQRPayload, 'a' | 's' | 'p'>): number {
  return Math.max(0, tab.s * (tab.p - 1));
}

/**
 * Builds a clean WhatsApp-ready text receipt summary using the tab's saved currency.
 */
export function buildReceiptText(tab: SplitzoTab): string {
  const code = normalizeCurrency(tab.c);
  const lines = [
    `*${tab.t}* • Splitzo Receipt ⚡`,
    `Total: *${formatCurrency(tab.a, code)}* (${code})`,
    `Split: ${tab.p} ways, *${formatCurrency(tab.s, code)}* each`,
    `Paid by: ${tab.h}`,
  ];
  if (tab.place?.name) {
    lines.push(
      `Spot: ${tab.place.name}${tab.place.address ? `, ${tab.place.address}` : ''}`
    );
  }
  if (tab.r) {
    lines.push(`Pay to: \`${tab.r}\``);
  }
  lines.push('', 'Split in a flash with Splitzo. Works offline.');
  return lines.join('\n');
}
