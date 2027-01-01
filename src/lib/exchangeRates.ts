import {type CurrencyCode, getCurrency} from './currencies';

export interface ExchangeRatesCache {
  base: 'USD';
  rates: Record<CurrencyCode, number>;
  updatedAt: number; // Unix ms
  source: 'live' | 'cached' | 'offline';
}

const FX_STORAGE_KEY = 'splitzo_fx_rates';
const REFRESH_TTL_MS = 60 * 60 * 1000; // 1 hour

// Approximate fallback rates (1 USD = X) used only before the first online fetch succeeds
export const BASELINE_USD_RATES: Record<CurrencyCode, number> = {
  USD: 1,
  PKR: 278.5,
  EUR: 0.92,
  GBP: 0.79,
  AED: 3.67,
  SAR: 3.75,
  CAD: 1.38,
  AUD: 1.52,
  INR: 84.1,
  TRY: 34.2,
};

const SUPPORTED_CODES: CurrencyCode[] = [
  'PKR',
  'USD',
  'EUR',
  'GBP',
  'AED',
  'SAR',
  'CAD',
  'AUD',
  'INR',
  'TRY',
];

function extractRates(rawRates: Record<string, unknown>): Record<CurrencyCode, number> | null {
  const next: Partial<Record<CurrencyCode, number>> = {};
  for (const code of SUPPORTED_CODES) {
    const val = rawRates[code] ?? rawRates[code.toLowerCase()];
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
      next[code] = val;
    } else {
      next[code] = BASELINE_USD_RATES[code];
    }
  }
  if (!next.USD || next.USD <= 0) {
    next.USD = 1;
  }
  return next as Record<CurrencyCode, number>;
}

export function loadCachedRates(): ExchangeRatesCache {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return {
        base: 'USD',
        rates: {...BASELINE_USD_RATES},
        updatedAt: 0,
        source: 'offline',
      };
    }
    const raw = window.localStorage.getItem(FX_STORAGE_KEY);
    if (!raw) {
      return {
        base: 'USD',
        rates: {...BASELINE_USD_RATES},
        updatedAt: 0,
        source: 'offline',
      };
    }
    const parsed = JSON.parse(raw) as Partial<ExchangeRatesCache>;
    if (!parsed || typeof parsed !== 'object' || !parsed.rates) {
      throw new Error('Invalid FX cache');
    }
    const rates = extractRates(parsed.rates as Record<string, unknown>);
    if (!rates) {
      throw new Error('Incomplete FX cache');
    }
    return {
      base: 'USD',
      rates,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0,
      source: parsed.updatedAt ? 'cached' : 'offline',
    };
  } catch {
    return {
      base: 'USD',
      rates: {...BASELINE_USD_RATES},
      updatedAt: 0,
      source: 'offline',
    };
  }
}

function saveCachedRates(cache: ExchangeRatesCache): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(FX_STORAGE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore quota limits gracefully
  }
}

export function shouldRefreshRates(cache: ExchangeRatesCache): boolean {
  if (!cache.updatedAt) return true;
  return Date.now() - cache.updatedAt > REFRESH_TTL_MS;
}

export async function fetchLiveExchangeRates(): Promise<ExchangeRatesCache | null> {
  // Primary: open.er-api.com (no key, CORS-enabled, supports PKR/AED/SAR/TRY/etc.)
  const primaryController = new AbortController();
  const primaryTimer = window.setTimeout(() => primaryController.abort(), 7000);
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/USD', {
      signal: primaryController.signal,
    });
    if (res.ok) {
      const json = (await res.json()) as {
        result?: string;
        rates?: Record<string, unknown>;
      };
      if (json.rates && typeof json.rates === 'object') {
        const rates = extractRates(json.rates);
        if (rates) {
          const cache: ExchangeRatesCache = {
            base: 'USD',
            rates,
            updatedAt: Date.now(),
            source: 'live',
          };
          saveCachedRates(cache);
          return cache;
        }
      }
    }
  } catch {
    // Fall through to secondary CDN mirror
  } finally {
    window.clearTimeout(primaryTimer);
  }

  // Secondary: jsdelivr currency-api mirror (no key, CORS-enabled, global CDN)
  const secondaryController = new AbortController();
  const secondaryTimer = window.setTimeout(() => secondaryController.abort(), 7000);
  try {
    const res = await fetch(
      'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json',
      {signal: secondaryController.signal}
    );
    if (res.ok) {
      const json = (await res.json()) as {usd?: Record<string, unknown>};
      if (json.usd && typeof json.usd === 'object') {
        const rates = extractRates(json.usd);
        if (rates) {
          const cache: ExchangeRatesCache = {
            base: 'USD',
            rates,
            updatedAt: Date.now(),
            source: 'live',
          };
          saveCachedRates(cache);
          return cache;
        }
      }
    }
  } catch {
    // Both endpoints failed; caller keeps cached/offline rates
  } finally {
    window.clearTimeout(secondaryTimer);
  }

  return null;
}

export function convertAmount(
  amount: number,
  from: CurrencyCode,
  to: CurrencyCode,
  rates: Record<CurrencyCode, number>
): number {
  if (from === to || !Number.isFinite(amount)) return amount;
  const fromRate = rates[from] || BASELINE_USD_RATES[from] || 1;
  const toRate = rates[to] || BASELINE_USD_RATES[to] || 1;
  const inUsd = amount / fromRate;
  return inUsd * toRate;
}

export function getExchangeRate(
  from: CurrencyCode,
  to: CurrencyCode,
  rates: Record<CurrencyCode, number>
): number {
  if (from === to) return 1;
  const fromRate = rates[from] || BASELINE_USD_RATES[from] || 1;
  const toRate = rates[to] || BASELINE_USD_RATES[to] || 1;
  return toRate / fromRate;
}

/**
 * Formats an FX unit rate without rounding small values (like 1 PKR -> USD) to 0.
 */
export function formatExchangeRate(rate: number, code: CurrencyCode): string {
  const currency = getCurrency(code);
  const safe = Number.isFinite(rate) && rate > 0 ? rate : 0;
  const decimals = safe < 0.1 ? 4 : 2;
  const locale = currency.code === 'INR' ? 'en-IN' : 'en-US';
  const formatted = safe.toLocaleString(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return currency.spaceAfterSymbol
    ? `${currency.symbol} ${formatted}`
    : `${currency.symbol}${formatted}`;
}
