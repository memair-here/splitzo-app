export type CurrencyCode =
  | 'PKR'
  | 'USD'
  | 'EUR'
  | 'GBP'
  | 'AED'
  | 'SAR'
  | 'CAD'
  | 'AUD'
  | 'INR'
  | 'TRY';

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  name: string;
  flag: string;
  spaceAfterSymbol: boolean;
}

export const DEFAULT_CURRENCY: CurrencyCode = 'PKR';

export const CURRENCIES: CurrencyConfig[] = [
  {code: 'PKR', symbol: 'Rs.', name: 'Pakistani Rupee', flag: '🇵🇰', spaceAfterSymbol: true},
  {code: 'USD', symbol: '$', name: 'US Dollar', flag: '🇺🇸', spaceAfterSymbol: false},
  {code: 'EUR', symbol: '€', name: 'Euro', flag: '🇪🇺', spaceAfterSymbol: false},
  {code: 'GBP', symbol: '£', name: 'British Pound', flag: '🇬🇧', spaceAfterSymbol: false},
  {code: 'AED', symbol: 'AED', name: 'UAE Dirham', flag: '🇦🇪', spaceAfterSymbol: true},
  {code: 'SAR', symbol: 'SAR', name: 'Saudi Riyal', flag: '🇸🇦', spaceAfterSymbol: true},
  {code: 'CAD', symbol: '$', name: 'Canadian Dollar', flag: '🇨🇦', spaceAfterSymbol: false},
  {code: 'AUD', symbol: '$', name: 'Australian Dollar', flag: '🇦🇺', spaceAfterSymbol: false},
  {code: 'INR', symbol: '₹', name: 'Indian Rupee', flag: '🇮🇳', spaceAfterSymbol: false},
  {code: 'TRY', symbol: '₺', name: 'Turkish Lira', flag: '🇹🇷', spaceAfterSymbol: false},
];

const CURRENCY_MAP = new Map<CurrencyCode, CurrencyConfig>(
  CURRENCIES.map((c) => [c.code, c])
);

export function isCurrencyCode(value: unknown): value is CurrencyCode {
  if (typeof value !== 'string') return false;
  return CURRENCY_MAP.has(value.toUpperCase() as CurrencyCode);
}

export function normalizeCurrency(value: unknown): CurrencyCode {
  if (typeof value === 'string') {
    const upper = value.trim().toUpperCase();
    if (CURRENCY_MAP.has(upper as CurrencyCode)) {
      return upper as CurrencyCode;
    }
  }
  return DEFAULT_CURRENCY;
}

export function getCurrency(code: CurrencyCode | string | undefined): CurrencyConfig {
  return CURRENCY_MAP.get(normalizeCurrency(code)) ?? CURRENCIES[0];
}

/**
 * Formats a numeric amount using the currency's symbol and comma grouping.
 */
export function formatCurrency(amount: number, code: CurrencyCode | string = DEFAULT_CURRENCY): string {
  const currency = getCurrency(code);
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const locale = currency.code === 'INR' ? 'en-IN' : 'en-US';
  const formatted = safe.toLocaleString(locale);
  return currency.spaceAfterSymbol
    ? `${currency.symbol} ${formatted}`
    : `${currency.symbol}${formatted}`;
}
