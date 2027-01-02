import {
  getCategoryMeta,
  resolveTabCategory,
} from './categories';
import {
  type CurrencyCode,
  DEFAULT_CURRENCY,
  normalizeCurrency,
} from './currencies';
import {
  type HostProfile,
  type SplitMode,
  type SplitzoTab,
  type TabPlace,
  sanitizeParticipants,
} from '../types/tab';

export type AppTheme = 'dark' | 'light';

export const STORAGE_KEYS = {
  TABS: 'splitzo_tabs',
  HOST_PROFILE: 'splitzo_host_profile',
  CURRENCY: 'splitzo_currency',
  THEME: 'splitzo_theme',
} as const;

function readJSON<T>(key: string, fallback: T): T {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return fallback;
    }
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJSON<T>(key: string, value: T): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private-mode limits gracefully
  }
}

function normalizePlace(value: unknown): TabPlace | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const p = value as Partial<TabPlace>;
  if (typeof p.name !== 'string' || !p.name.trim()) return undefined;
  return {
    name: p.name.trim().slice(0, 80),
    ...(typeof p.address === 'string' && p.address.trim()
      ? {address: p.address.trim().slice(0, 140)}
      : {}),
    ...(typeof p.placeId === 'string' && p.placeId.trim()
      ? {placeId: p.placeId.trim().slice(0, 160)}
      : {}),
  };
}

export function loadTabs(): SplitzoTab[] {
  const items = readJSON<unknown>(STORAGE_KEYS.TABS, []);
  if (!Array.isArray(items)) return [];
  return items
    .filter((item): item is Partial<SplitzoTab> & Pick<SplitzoTab, 'id' | 't' | 'a' | 'p' | 's' | 'h' | 'ts' | 'role' | 'status'> => {
      if (!item || typeof item !== 'object') return false;
      const t = item as Partial<SplitzoTab>;
      return (
        typeof t.id === 'string' &&
        typeof t.t === 'string' &&
        typeof t.a === 'number' &&
        typeof t.p === 'number' &&
        typeof t.s === 'number' &&
        typeof t.h === 'string' &&
        typeof t.ts === 'number' &&
        (t.role === 'host' || t.role === 'guest') &&
        (t.status === 'pending' || t.status === 'partial' || t.status === 'settled')
      );
    })
    .map((item) => {
      const place = normalizePlace(item.place);
      const sp = sanitizeParticipants(item.sp);
      const validMode: SplitMode | undefined =
        sp && (item.m === 'exact' || item.m === 'percent' || item.m === 'shares')
          ? item.m
          : undefined;
      const claimedAs =
        typeof item.claimedAs === 'string' && item.claimedAs.trim()
          ? item.claimedAs.trim().slice(0, 20)
          : undefined;
      const resolvedCategory = resolveTabCategory(
        item.k,
        item.t,
        place?.name ?? item.pn
      );
      const legacyBadgeTitles = new Set([
        'Chai Sponsor',
        'Speed Demon',
        'First Tapper',
        'Table MVP',
        'Dead-Zone Ninja',
        'Split Royalty',
      ]);
      const catMeta = getCategoryMeta(resolvedCategory);
      const claimBadge =
        item.claimBadge && legacyBadgeTitles.has(item.claimBadge.title)
          ? catMeta.badges[0]
          : item.claimBadge;
      const bankName =
        typeof item.b === 'string' && item.b.trim()
          ? item.b.trim().slice(0, 40)
          : undefined;
      const originId =
        typeof item.originId === 'string' && item.originId.trim()
          ? item.originId.trim().slice(0, 40)
          : undefined;
      const hc =
        typeof item.hc === 'string' && /^[a-f0-9]{8,24}$/i.test(item.hc.trim())
          ? item.hc.trim().toLowerCase()
          : undefined;
      const settleSecret =
        item.role === 'host' &&
        typeof item.settleSecret === 'string' &&
        item.settleSecret.trim()
          ? item.settleSecret.trim().slice(0, 32)
          : undefined;
      const settleState =
        item.settleState === 'requested' ||
        item.settleState === 'declined' ||
        item.settleState === 'approved' ||
        item.settleState === 'none'
          ? item.settleState
          : undefined;
      const settleNonce =
        typeof item.settleNonce === 'string' && item.settleNonce.trim()
          ? item.settleNonce.trim().slice(0, 16)
          : undefined;
      const settleNote =
        typeof item.settleNote === 'string' && item.settleNote.trim()
          ? item.settleNote.trim().slice(0, 80)
          : undefined;
      const settleRequestedAt =
        typeof item.settleRequestedAt === 'number' && Number.isFinite(item.settleRequestedAt)
          ? Math.floor(item.settleRequestedAt)
          : undefined;
      const approvedSettlements = Array.isArray(item.approvedSettlements)
        ? item.approvedSettlements
            .filter(
              (rec): rec is {friend: string; amount: number; rn: string; at: number; code?: string} =>
                Boolean(
                  rec &&
                    typeof rec === 'object' &&
                    typeof rec.friend === 'string' &&
                    typeof rec.amount === 'number' &&
                    typeof rec.rn === 'string' &&
                    typeof rec.at === 'number'
                )
            )
            .slice(0, 50)
            .map((rec) => ({
              friend: rec.friend,
              amount: rec.amount,
              rn: rec.rn,
              at: rec.at,
              ...(typeof rec.code === 'string' && rec.code.trim()
                ? {code: rec.code.trim().toUpperCase().slice(0, 8)}
                : {}),
            }))
        : undefined;
      const recipients =
        item.role === 'host' && Array.isArray(item.recipients)
          ? item.recipients
              .filter(
                (
                  rec
                ): rec is {
                  id: string;
                  name: string;
                  amount: number;
                  status: 'pending' | 'settled';
                  settledAt?: number;
                  rn?: string;
                  code?: string;
                } =>
                  Boolean(
                    rec &&
                      typeof rec === 'object' &&
                      typeof rec.id === 'string' &&
                      typeof rec.name === 'string' &&
                      typeof rec.amount === 'number' &&
                      Number.isFinite(rec.amount) &&
                      (rec.status === 'pending' || rec.status === 'settled')
                  )
              )
              .slice(0, 20)
              .map((rec) => ({
                id: rec.id.trim().slice(0, 24),
                name: rec.name.trim().slice(0, 24) || 'Friend',
                amount: Math.max(0, Math.round(rec.amount)),
                status: rec.status,
                ...(typeof rec.settledAt === 'number' && Number.isFinite(rec.settledAt)
                  ? {settledAt: Math.floor(rec.settledAt)}
                  : {}),
                ...(typeof rec.rn === 'string' && rec.rn.trim()
                  ? {rn: rec.rn.trim().slice(0, 16)}
                  : {}),
                ...(typeof rec.code === 'string' && rec.code.trim()
                  ? {code: rec.code.trim().toUpperCase().slice(0, 8)}
                  : {}),
              }))
          : undefined;
      const {
        originId: _rawOriginId,
        hc: _rawHc,
        settleSecret: _rawSettleSecret,
        settleState: _rawSettleState,
        settleNonce: _rawSettleNonce,
        settleNote: _rawSettleNote,
        settleRequestedAt: _rawSettleRequestedAt,
        approvedSettlements: _rawApprovedSettlements,
        recipients: _rawRecipients,
        ...rest
      } = item;
      void _rawOriginId;
      void _rawHc;
      void _rawSettleSecret;
      void _rawSettleState;
      void _rawSettleNonce;
      void _rawSettleNote;
      void _rawSettleRequestedAt;
      void _rawApprovedSettlements;
      void _rawRecipients;
      return {
        ...rest,
        c: normalizeCurrency(item.c),
        k: resolvedCategory,
        ...(bankName ? {b: bankName} : {b: undefined}),
        ...(validMode && sp ? {m: validMode, sp} : {m: undefined, sp: undefined}),
        ...(claimedAs ? {claimedAs} : {}),
        ...(claimBadge ? {claimBadge} : {}),
        ...(place ? {place} : {}),
        ...(originId ? {originId} : {}),
        ...(hc ? {hc} : {}),
        ...(settleSecret ? {settleSecret} : {}),
        ...(settleState ? {settleState} : {}),
        ...(settleNonce ? {settleNonce} : {}),
        ...(settleNote ? {settleNote} : {}),
        ...(settleRequestedAt ? {settleRequestedAt} : {}),
        ...(approvedSettlements && approvedSettlements.length > 0
          ? {approvedSettlements}
          : {}),
        ...(recipients && recipients.length > 0 ? {recipients} : {}),
      };
    })
    .sort((a, b) => b.ts - a.ts);
}

export function saveTabs(tabs: SplitzoTab[]): void {
  writeJSON(STORAGE_KEYS.TABS, tabs);
}

const VALID_GENDERS = new Set([
  'male',
  'female',
  'non-binary',
  'prefer-not-to-say',
]);

export function loadHostProfile(): HostProfile {
  const profile = readJSON<Partial<HostProfile>>(STORAGE_KEYS.HOST_PROFILE, {});
  const avatar =
    typeof profile.avatarDataUrl === 'string' &&
    profile.avatarDataUrl.startsWith('data:image/')
      ? profile.avatarDataUrl
      : undefined;
  const gender =
    typeof profile.gender === 'string' && VALID_GENDERS.has(profile.gender)
      ? (profile.gender as HostProfile['gender'])
      : 'prefer-not-to-say';
  const dob =
    typeof profile.dob === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(profile.dob)
      ? profile.dob
      : undefined;

  const bankName =
    typeof profile.bankName === 'string' && profile.bankName.trim()
      ? profile.bankName.trim().slice(0, 40)
      : '';

  return {
    name: typeof profile.name === 'string' ? profile.name : '',
    ...(bankName ? {bankName} : {}),
    raastId: typeof profile.raastId === 'string' ? profile.raastId : '',
    ...(avatar ? {avatarDataUrl: avatar} : {}),
    gender,
    ...(dob ? {dob} : {}),
  };
}

export function saveHostProfile(profile: HostProfile): void {
  const avatar =
    typeof profile.avatarDataUrl === 'string' &&
    profile.avatarDataUrl.startsWith('data:image/')
      ? profile.avatarDataUrl
      : undefined;
  const gender =
    typeof profile.gender === 'string' && VALID_GENDERS.has(profile.gender)
      ? profile.gender
      : undefined;
  const dob =
    typeof profile.dob === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(profile.dob)
      ? profile.dob
      : undefined;
  const bankName =
    typeof profile.bankName === 'string' && profile.bankName.trim()
      ? profile.bankName.trim().slice(0, 40)
      : '';

  writeJSON(STORAGE_KEYS.HOST_PROFILE, {
    name: profile.name.trim(),
    ...(bankName ? {bankName} : {}),
    raastId: profile.raastId.trim(),
    ...(avatar ? {avatarDataUrl: avatar} : {}),
    ...(gender ? {gender} : {}),
    ...(dob ? {dob} : {}),
  });
}

export function clearAllSplitzoData(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    window.localStorage.removeItem(STORAGE_KEYS.TABS);
    window.localStorage.removeItem(STORAGE_KEYS.HOST_PROFILE);
    window.localStorage.removeItem(STORAGE_KEYS.CURRENCY);
  } catch {
    // Ignore storage limits gracefully
  }
}

export function loadCurrency(): CurrencyCode {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return DEFAULT_CURRENCY;
    }
    const raw = window.localStorage.getItem(STORAGE_KEYS.CURRENCY);
    if (!raw) return DEFAULT_CURRENCY;
    const cleaned = raw.startsWith('"') ? (JSON.parse(raw) as string) : raw;
    return normalizeCurrency(cleaned);
  } catch {
    return DEFAULT_CURRENCY;
  }
}

export function saveCurrency(code: CurrencyCode): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    window.localStorage.setItem(STORAGE_KEYS.CURRENCY, normalizeCurrency(code));
  } catch {
    // Ignore storage quota or private-mode limits gracefully
  }
}

export function loadTheme(): AppTheme {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return 'dark';
    }
    const raw = window.localStorage.getItem(STORAGE_KEYS.THEME);
    return raw === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function saveTheme(theme: AppTheme): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    window.localStorage.setItem(STORAGE_KEYS.THEME, theme);
  } catch {
    // Ignore storage quota or private-mode limits gracefully
  }
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
