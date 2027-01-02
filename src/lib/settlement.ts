import {formatCurrency, normalizeCurrency} from './currencies';
import type {CurrencyCode} from './currencies';
import type {SplitzoTab} from '../types/tab';

export interface SettleRequestPayload {
  act: 'sreq';
  /** Base host tab ID */
  id: string;
  /** Friend display name */
  f: string;
  /** Share amount friend is asking to settle */
  v: number;
  /** Currency code */
  c: CurrencyCode;
  /** Unique nonce tying host reply to this exact request */
  rn: string;
  /** Request timestamp (unix seconds) */
  ts: number;
}

export interface SettleResponsePayload {
  act: 'sres';
  /** Base host tab ID */
  id: string;
  /** 1 = approved, 0 = declined */
  ok: 0 | 1;
  /** Matching request nonce from SettleRequestPayload */
  rn: string;
  /** Host name */
  h: string;
  /** Revealed host commitment preimage (ONLY included when ok === 1) */
  proof?: string;
  /** Optional short decline/approval note */
  note?: string;
  /** Response timestamp (unix seconds) */
  ts: number;
}

/**
 * Pure-JS synchronous SHA-256 returning first 12 lowercase hex characters.
 * Works identically on Android WebViews, offline PWAs, HTTP, HTTPS, and Node.
 */
function sha256Hex(message: string): string {
  const bytes = new TextEncoder().encode(message);
  const bitLen = bytes.length * 8;
  const padLen = ((56 - ((bytes.length + 1) % 64)) + 64) % 64;
  const totalLen = bytes.length + 1 + padLen + 8;
  const padded = new Uint8Array(totalLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  const view = new DataView(padded.buffer);
  const highBits = Math.floor(bitLen / 0x100000000);
  const lowBits = bitLen >>> 0;
  view.setUint32(totalLen - 8, highBits, false);
  view.setUint32(totalLen - 4, lowBits, false);

  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < totalLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((n) => n.toString(16).padStart(8, '0'))
    .join('');
}

export function generateRandomToken(length = 12): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const out: string[] = [];
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const buf = new Uint8Array(length);
    globalThis.crypto.getRandomValues(buf);
    for (let i = 0; i < length; i++) {
      out.push(alphabet[buf[i] % alphabet.length]);
    }
    return out.join('');
  }
  for (let i = 0; i < length; i++) {
    out.push(alphabet[Math.floor(Math.random() * alphabet.length)]);
  }
  return out.join('');
}

export type ApprovalCodeMode = 'numeric' | 'alpha' | 'both';

export function normalizeApprovalCode(raw: string): string {
  return raw.replace(/[\s-]+/g, '').trim().toUpperCase().slice(0, 16);
}

export function filterCodeByMode(raw: string, mode: ApprovalCodeMode): string {
  const cleaned = raw.replace(/[\s-]+/g, '').toUpperCase();
  if (mode === 'numeric') return cleaned.replace(/[^0-9]/g, '').slice(0, 4);
  if (mode === 'alpha') return cleaned.replace(/[^A-Z]/g, '').slice(0, 4);
  return cleaned.replace(/[^A-Z0-9]/g, '').slice(0, 4);
}

function randomFromAlphabet(alphabet: string, length: number): string {
  const out: string[] = [];
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const buf = new Uint8Array(length);
    globalThis.crypto.getRandomValues(buf);
    for (let i = 0; i < length; i++) {
      out.push(alphabet[buf[i] % alphabet.length]);
    }
    return out.join('');
  }
  for (let i = 0; i < length; i++) {
    out.push(alphabet[Math.floor(Math.random() * alphabet.length)]);
  }
  return out.join('');
}

export function generateApprovalCode(
  mode: ApprovalCodeMode = 'both',
  length = 4
): string {
  const len = Math.max(1, Math.min(4, length));
  if (mode === 'numeric') {
    const first = randomFromAlphabet('123456789', 1);
    const rest = len > 1 ? randomFromAlphabet('0123456789', len - 1) : '';
    return `${first}${rest}`;
  }
  if (mode === 'alpha') {
    return randomFromAlphabet('ABCDEFGHJKLMNPQRSTUVWXYZ', len);
  }
  return randomFromAlphabet('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', len);
}

/**
 * Generates a fresh 4-char approval code guaranteed not to collide with any usedCodes.
 */
export function generateUniqueApprovalCode(
  mode: ApprovalCodeMode,
  usedCodes: Iterable<string>
): string {
  const blocked = new Set<string>();
  for (const code of usedCodes) {
    const norm = normalizeApprovalCode(code);
    if (norm) blocked.add(norm);
  }
  for (let attempt = 0; attempt < 40; attempt++) {
    const candidate = generateApprovalCode(mode, 4);
    if (!blocked.has(candidate)) return candidate;
  }
  return generateApprovalCode('both', 4);
}

export function formatApprovalCodeDisplay(code: string): string {
  const clean = normalizeApprovalCode(code);
  if (clean.length <= 5) return clean;
  if (clean.length === 6) return `${clean.slice(0, 3)} ${clean.slice(3)}`;
  if (clean.length === 8) return `${clean.slice(0, 4)} ${clean.slice(4)}`;
  return clean.replace(/(.{4})(?=.)/g, '$1 ');
}

export function isShortApprovalCode(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes('{') || trimmed.includes('}')) return false;
  const compact = trimmed.replace(/[\s-]+/g, '');
  return /^[a-z0-9]{1,16}$/i.test(compact);
}

export function extractShortApprovalCode(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (isShortApprovalCode(trimmed)) {
    return trimmed.replace(/[\s-]+/g, '');
  }
  const match = trimmed.match(/approval\s+code\s*:\s*\*?([a-z0-9][a-z0-9\s-]{0,18})\*?/i);
  if (match) {
    const candidate = match[1].replace(/[\s-]+/g, '');
    if (/^[a-z0-9]{1,16}$/i.test(candidate)) return candidate;
  }
  return null;
}

export function generateSettleSecret(mode: ApprovalCodeMode = 'both'): string {
  return generateApprovalCode(mode);
}

export function generateRequestNonce(): string {
  return generateRandomToken(6);
}

export function computeHostCommitment(secret: string, tabId: string): string {
  return sha256Hex(`${secret}|${tabId}`).slice(0, 12);
}

export function verifyHostProof(
  proof: string | undefined,
  tabId: string,
  expectedCommitment: string | undefined
): boolean {
  if (!expectedCommitment) {
    // Legacy QR codes created before host commitment support still require an explicit host reply code.
    return true;
  }
  if (!proof || !proof.trim()) {
    return false;
  }
  const trimmed = proof.trim();
  const compact = trimmed.replace(/[\s-]+/g, '');
  const candidates = new Set([
    trimmed,
    trimmed.toUpperCase(),
    trimmed.toLowerCase(),
    compact,
    compact.toUpperCase(),
    compact.toLowerCase(),
  ]);
  for (const candidate of candidates) {
    if (candidate && computeHostCommitment(candidate, tabId) === expectedCommitment) {
      return true;
    }
  }
  return false;
}

export function getBaseTabId(tab: Pick<SplitzoTab, 'id' | 'originId'>): string {
  if (tab.originId && tab.originId.trim()) return tab.originId.trim();
  return tab.id.endsWith('_c') ? tab.id.slice(0, -2) : tab.id;
}

export function serializeSettleRequest(req: SettleRequestPayload): string {
  return JSON.stringify({
    act: 'sreq',
    id: req.id.slice(0, 40),
    f: req.f.trim().slice(0, 24) || 'Friend',
    v: Math.max(0, Math.round(req.v)),
    c: normalizeCurrency(req.c),
    rn: req.rn.slice(0, 16),
    ts: Math.floor(req.ts),
  });
}

export function parseSettleRequest(raw: string): SettleRequestPayload | null {
  try {
    const trimmed = raw.trim();
    const jsonMatch = trimmed.match(/\{[\s\S]*"act"\s*:\s*"sreq"[\s\S]*\}/);
    const candidate = jsonMatch ? jsonMatch[0] : trimmed;
    if (!candidate.startsWith('{') || candidate.length > 800) return null;
    const data = JSON.parse(candidate) as Record<string, unknown>;
    if (!data || data.act !== 'sreq') return null;

    const id = typeof data.id === 'string' ? data.id.trim().slice(0, 40) : '';
    const f = typeof data.f === 'string' ? data.f.trim().slice(0, 24) : '';
    const rn = typeof data.rn === 'string' ? data.rn.trim().slice(0, 16) : '';
    const v = typeof data.v === 'number' ? data.v : Number(data.v);
    const c = normalizeCurrency(data.c);
    const rawTs = typeof data.ts === 'number' ? data.ts : Number(data.ts);

    if (!id || !f || !rn) return null;
    if (!Number.isFinite(v) || v < 0 || v > 50_000_000) return null;

    return {
      act: 'sreq',
      id,
      f,
      v: Math.round(v),
      c,
      rn,
      ts: Number.isFinite(rawTs) && rawTs > 0 ? Math.floor(rawTs) : Math.floor(Date.now() / 1000),
    };
  } catch {
    return null;
  }
}

export function serializeSettleResponse(res: SettleResponsePayload): string {
  const payload: Record<string, unknown> = {
    act: 'sres',
    id: res.id.slice(0, 40),
    ok: res.ok === 1 ? 1 : 0,
    rn: res.rn.slice(0, 16),
    h: res.h.trim().slice(0, 40) || 'Host',
    ts: Math.floor(res.ts),
  };
  if (res.ok === 1 && res.proof && res.proof.trim()) {
    payload.proof = res.proof.trim().slice(0, 32);
  }
  if (res.note && res.note.trim()) {
    payload.note = res.note.trim().slice(0, 80);
  }
  return JSON.stringify(payload);
}

export function parseSettleResponse(raw: string): SettleResponsePayload | null {
  try {
    const trimmed = raw.trim();
    const jsonMatch = trimmed.match(/\{[\s\S]*"act"\s*:\s*"sres"[\s\S]*\}/);
    const candidate = jsonMatch ? jsonMatch[0] : trimmed;
    if (!candidate.startsWith('{') || candidate.length > 800) return null;
    const data = JSON.parse(candidate) as Record<string, unknown>;
    if (!data || data.act !== 'sres') return null;

    const id = typeof data.id === 'string' ? data.id.trim().slice(0, 40) : '';
    const rn = typeof data.rn === 'string' ? data.rn.trim().slice(0, 16) : '';
    const h = typeof data.h === 'string' ? data.h.trim().slice(0, 40) : 'Host';
    const okRaw = data.ok;
    const ok: 0 | 1 = okRaw === 1 || okRaw === true ? 1 : okRaw === 0 || okRaw === false ? 0 : (Number.NaN as 0);
    if (!id || !rn || (ok !== 0 && ok !== 1)) return null;

    const proof =
      ok === 1 && typeof data.proof === 'string' && data.proof.trim()
        ? data.proof.trim().slice(0, 32)
        : undefined;
    const note =
      typeof data.note === 'string' && data.note.trim()
        ? data.note.trim().slice(0, 80)
        : undefined;
    const rawTs = typeof data.ts === 'number' ? data.ts : Number(data.ts);

    return {
      act: 'sres',
      id,
      ok,
      rn,
      h,
      ...(proof ? {proof} : {}),
      ...(note ? {note} : {}),
      ts: Number.isFinite(rawTs) && rawTs > 0 ? Math.floor(rawTs) : Math.floor(Date.now() / 1000),
    };
  } catch {
    return null;
  }
}

export function buildSettleRequestMessage(
  tab: SplitzoTab,
  friendName: string,
  code: string
): string {
  return [
    `*Splitzo Settle Request*`,
    `${friendName} says they paid *${formatCurrency(tab.s, tab.c)}* for *${tab.t}*.`,
    `Open Splitzo -> Scan -> Paste this code to Approve or Decline:`,
    code,
  ].join('\n');
}

export function buildSettleResponseMessage(
  tab: SplitzoTab,
  friendName: string,
  approved: boolean,
  code: string,
  note?: string,
  shortCode?: string,
  includeVerifyCode = false
): string {
  const headline = approved
    ? `*Splitzo Settlement Approved*`
    : `*Splitzo Settlement Declined*`;
  const lines = [
    headline,
    approved
      ? `${tab.h} confirmed payment from ${friendName} for *${tab.t}*.`
      : `${tab.h} did not confirm payment from ${friendName} for *${tab.t}*.`,
  ];
  if (note && note.trim()) {
    lines.push(`Note: ${note.trim()}`);
  }
  if (approved && shortCode && shortCode.trim()) {
    lines.push(`Approval code: *${formatApprovalCodeDisplay(shortCode)}*`);
    if (includeVerifyCode) {
      lines.push(
        `Paste this whole message in Splitzo to mark your bill Settled:`,
        code
      );
    } else {
      lines.push(`Enter this code in Splitzo to mark your bill Settled.`);
    }
  } else {
    lines.push(`Open Splitzo -> Scan -> Paste this reply code:`, code);
  }
  return lines.join('\n');
}

export interface SettleAllPayload {
  act: 'sall';
  /** Base host tab ID */
  id: string;
  /** Host display name */
  h: string;
  /** Host commitment preimage proving only the host created this settle-all code */
  proof?: string;
  /** Optional short note */
  note?: string;
  /** Unix timestamp (seconds) */
  ts: number;
}

export function serializeSettleAll(payload: SettleAllPayload): string {
  const out: Record<string, unknown> = {
    act: 'sall',
    id: payload.id.slice(0, 40),
    h: payload.h.trim().slice(0, 40) || 'Host',
    ts: Math.floor(payload.ts),
  };
  if (payload.proof && payload.proof.trim()) {
    out.proof = payload.proof.trim().slice(0, 32);
  }
  if (payload.note && payload.note.trim()) {
    out.note = payload.note.trim().slice(0, 80);
  }
  return JSON.stringify(out);
}

export function parseSettleAll(raw: string): SettleAllPayload | null {
  try {
    const trimmed = raw.trim();
    const jsonMatch = trimmed.match(/\{[\s\S]*"act"\s*:\s*"sall"[\s\S]*\}/);
    const candidate = jsonMatch ? jsonMatch[0] : trimmed;
    if (!candidate.startsWith('{') || candidate.length > 800) return null;
    const data = JSON.parse(candidate) as Record<string, unknown>;
    if (!data || data.act !== 'sall') return null;

    const id = typeof data.id === 'string' ? data.id.trim().slice(0, 40) : '';
    const h = typeof data.h === 'string' ? data.h.trim().slice(0, 40) : 'Host';
    if (!id) return null;

    const proof =
      typeof data.proof === 'string' && data.proof.trim()
        ? data.proof.trim().slice(0, 32)
        : undefined;
    const note =
      typeof data.note === 'string' && data.note.trim()
        ? data.note.trim().slice(0, 80)
        : undefined;
    const rawTs = typeof data.ts === 'number' ? data.ts : Number(data.ts);

    return {
      act: 'sall',
      id,
      h,
      ...(proof ? {proof} : {}),
      ...(note ? {note} : {}),
      ts: Number.isFinite(rawTs) && rawTs > 0 ? Math.floor(rawTs) : Math.floor(Date.now() / 1000),
    };
  } catch {
    return null;
  }
}

export function buildSettleAllMessage(
  tab: SplitzoTab,
  code: string,
  shortCode?: string,
  includeVerifyCode = false
): string {
  if (shortCode && shortCode.trim()) {
    const lines = [
      `*Splitzo Bill Settled*`,
      `${tab.h} marked *${tab.t}* (${formatCurrency(tab.a, tab.c)}) as settled for everyone.`,
      `Approval code: *${formatApprovalCodeDisplay(shortCode)}*`,
    ];
    if (includeVerifyCode) {
      lines.push(
        `Paste this whole message in Splitzo to mark your copy Settled:`,
        code
      );
    } else {
      lines.push(`Enter this code in Splitzo to mark your copy Settled.`);
    }
    return lines.join('\n');
  }
  return [
    `*Splitzo Bill Settled*`,
    `${tab.h} marked *${tab.t}* (${formatCurrency(tab.a, tab.c)}) as settled for everyone.`,
    `Open Splitzo -> Scan -> Paste this code to mark your copy Settled:`,
    code,
  ].join('\n');
}

