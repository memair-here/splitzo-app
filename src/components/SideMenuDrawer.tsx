import {
  ArrowLeft,
  BookOpen,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Database,
  FileText,
  Lock,
  MapPin,
  Moon,
  RefreshCw,
  Shield,
  Sun,
  Trash2,
  User,
  Wallet,
  X,
} from 'lucide-react';
import {type ChangeEvent, type FormEvent, useEffect, useRef, useState} from 'react';
import {useAppUpdate} from '../hooks/useAppUpdate';
import {
  CURRENCIES,
  type CurrencyCode,
  getCurrency,
} from '../lib/currencies';
import {
  type ExchangeRatesCache,
  formatExchangeRate,
  getExchangeRate,
} from '../lib/exchangeRates';
import {type AppTheme, saveCurrency} from '../lib/storage';
import type {GenderOption, HostProfile} from '../types/tab';
import {SplitzoMark} from './BottomNav';
import {PWAInstallButton} from './PWAInstallButton';

interface SideMenuDrawerProps {
  open: boolean;
  onClose: () => void;
  hostProfile: HostProfile;
  onSaveProfile: (profile: HostProfile) => void;
  currency: CurrencyCode;
  onCurrencyChange: (code: CurrencyCode) => void;
  rates: Record<CurrencyCode, number>;
  ratesSource: ExchangeRatesCache['source'];
  ratesRefreshing: boolean;
  onRefreshRates: () => Promise<void>;
  theme: AppTheme;
  onSetTheme: (theme: AppTheme) => void;
  tabCount: number;
  onClearAllData: () => void;
}

type DrawerSection = 'menu' | 'profile' | 'currency' | 'terms' | 'privacy' | 'manual';

const GENDER_OPTIONS: {value: Exclude<GenderOption, ''>; label: string}[] = [
  {value: 'prefer-not-to-say', label: 'Prefer not to say'},
  {value: 'male', label: 'Male'},
  {value: 'female', label: 'Female'},
  {value: 'non-binary', label: 'Non-binary'},
];

const BANK_SUGGESTIONS = [
  'Meezan Bank',
  'SadaPay',
  'NayaPay',
  'EasyPaisa',
  'JazzCash',
  'HBL',
  'UBL',
  'Bank Alfalah',
];

function cropImageToSquare(file: File, size = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        const side = Math.min(img.naturalWidth, img.naturalHeight);
        const sx = (img.naturalWidth - side) / 2;
        const sy = (img.naturalHeight - side) / 2;
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function SideMenuDrawer({
  open,
  onClose,
  hostProfile,
  onSaveProfile,
  currency,
  onCurrencyChange,
  rates,
  ratesSource,
  ratesRefreshing,
  onRefreshRates,
  theme,
  onSetTheme,
  tabCount,
  onClearAllData,
}: SideMenuDrawerProps) {
  const [section, setSection] = useState<DrawerSection>('menu');
  const [nameInput, setNameInput] = useState(hostProfile.name);
  const [bankInput, setBankInput] = useState(hostProfile.bankName ?? '');
  const [raastInput, setRaastInput] = useState(hostProfile.raastId);
  const [avatarInput, setAvatarInput] = useState<string | undefined>(
    hostProfile.avatarDataUrl
  );
  const [genderInput, setGenderInput] = useState<GenderOption>(
    hostProfile.gender || 'prefer-not-to-say'
  );
  const [dobInput, setDobInput] = useState(hostProfile.dob ?? '');
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [viewingAvatar, setViewingAvatar] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearedNotice, setClearedNotice] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const {
    status: updateStatus,
    version: appVersion,
    buildDate,
    checkForUpdate,
    applyUpdate,
  } = useAppUpdate();

  useEffect(() => {
    if (open) {
      setNameInput(hostProfile.name);
      setBankInput(hostProfile.bankName ?? '');
      setRaastInput(hostProfile.raastId);
      setAvatarInput(hostProfile.avatarDataUrl);
      setGenderInput(hostProfile.gender || 'prefer-not-to-say');
      setDobInput(hostProfile.dob ?? '');
      setAvatarError(null);
      setViewingAvatar(false);
      setSavedNotice(false);
      setConfirmClear(false);
      setClearedNotice(false);
    } else {
      setViewingAvatar(false);
      const t = window.setTimeout(() => setSection('menu'), 220);
      return () => window.clearTimeout(t);
    }
  }, [
    open,
    hostProfile.name,
    hostProfile.bankName,
    hostProfile.raastId,
    hostProfile.avatarDataUrl,
    hostProfile.gender,
    hostProfile.dob,
  ]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (viewingAvatar) {
          setViewingAvatar(false);
        } else {
          onClose();
        }
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKey);
    };
  }, [open, onClose, viewingAvatar]);

  if (!open) return null;

  const handleAvatarChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setAvatarError('Pick a JPG, PNG, or WebP image.');
      return;
    }
    try {
      const squareDataUrl = await cropImageToSquare(file, 512);
      setAvatarInput(squareDataUrl);
      setAvatarError(null);
      if (savedNotice) setSavedNotice(false);
    } catch {
      setAvatarError('Could not load that image. Try another photo.');
    }
  };

  const handleProfileSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedBank = bankInput.trim().slice(0, 40);
    onSaveProfile({
      name: nameInput.trim().slice(0, 50),
      ...(trimmedBank ? {bankName: trimmedBank} : {bankName: undefined}),
      raastId: raastInput.trim().slice(0, 64),
      ...(avatarInput ? {avatarDataUrl: avatarInput} : {}),
      gender: genderInput || 'prefer-not-to-say',
      ...(dobInput ? {dob: dobInput} : {}),
    });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2000);
  };

  const selectedCurrency = getCurrency(currency);

  const sectionTitle =
    section === 'profile'
      ? 'Profile'
      : section === 'currency'
        ? 'Currency'
        : section === 'terms'
          ? 'Terms & Conditions'
          : section === 'privacy'
            ? 'Privacy & Data'
            : section === 'manual'
              ? 'User Manual'
              : 'Splitzo';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={sectionTitle}
    >
      {/* Backdrop (kept crisp so the Splitzo logo stays visible on the left) */}
      <button
        type="button"
        aria-label="Close menu"
        onClick={onClose}
        className="animate-splitzo-fade fixed inset-0 bg-black/30"
      />

      {/* Drawer panel (leaves room on the left so the Splitzo logo stays visible) */}
      <aside className="animate-splitzo-drawer relative z-10 flex h-full w-[calc(100%-8.25rem)] min-w-[244px] max-w-[330px] flex-col border-l border-zinc-200 bg-white shadow-2xl dark:border-white/10 dark:bg-[#0C0C0E] sm:w-[320px] sm:max-w-[340px]">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-zinc-200/80 px-3.5 py-3 pt-safe dark:border-white/[0.08] sm:px-5 sm:py-4">
          <div className="flex min-w-0 items-center gap-2">
            {section === 'menu' ? (
              <>
                <SplitzoMark className="h-7 w-7 shrink-0 sm:h-8 sm:w-8" />
                <span className="normal-case font-display text-base font-bold tracking-tight text-zinc-950 dark:text-zinc-50 whitespace-nowrap sm:text-lg">
                  Splitzo
                </span>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setSection('menu')}
                  aria-label="Back to menu"
                  className="-ml-1.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950 active:scale-95 dark:text-zinc-300 dark:hover:bg-white/[0.06] dark:hover:text-zinc-50 sm:h-9 sm:w-9"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <span className="truncate font-display text-[15px] font-semibold tracking-tight text-zinc-950 dark:text-zinc-50 sm:text-base">
                  {sectionTitle}
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="-mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-950 active:scale-95 dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-zinc-50 sm:h-9 sm:w-9"
          >
            <X className="h-[18px] w-[18px] sm:h-5 sm:w-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-x-hidden overflow-y-auto px-3.5 py-4 break-words sm:px-5 sm:py-5">
          {section === 'menu' && (
            <div className="space-y-5 sm:space-y-6">
              {/* Profile card */}
              <button
                type="button"
                onClick={() => setSection('profile')}
                className="flex w-full items-center justify-between gap-2.5 rounded-2xl border border-zinc-200 bg-zinc-50 p-3 text-left transition-all hover:border-violet-400/50 hover:bg-zinc-100/80 active:scale-[0.98] dark:border-white/10 dark:bg-[#141417] dark:hover:border-violet-400/40 dark:hover:bg-[#18181C] sm:gap-3 sm:p-4"
              >
                <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-zinc-200/80 bg-gradient-to-br from-violet-500 to-emerald-500 text-sm font-bold text-white shadow-sm dark:border-white/10 sm:h-11 sm:w-11">
                    {hostProfile.avatarDataUrl ? (
                      <img
                        src={hostProfile.avatarDataUrl}
                        alt={hostProfile.name || 'Profile photo'}
                        className="h-full w-full object-cover"
                      />
                    ) : hostProfile.name.trim() ? (
                      hostProfile.name.trim().charAt(0).toUpperCase()
                    ) : (
                      <User className="h-4 w-4 sm:h-5 sm:w-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-display text-[13px] font-semibold tracking-tight text-zinc-950 dark:text-zinc-50 sm:text-sm">
                      {hostProfile.name.trim() || 'Set up profile'}
                    </p>
                    <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400 sm:text-xs">
                      {[hostProfile.bankName?.trim(), hostProfile.raastId.trim()]
                        .filter(Boolean)
                        .join(' · ') || 'Name, bank & payout ID'}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-zinc-400" />
              </button>

              {/* Appearance */}
              <div>
                <p className="mb-2 px-1 text-[11px] font-semibold tracking-tight text-zinc-500 dark:text-zinc-400 sm:text-xs">
                  Appearance
                </p>
                <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-zinc-200 bg-zinc-100 p-1 dark:border-white/10 dark:bg-[#141417] sm:p-1.5">
                  <button
                    type="button"
                    onClick={() => onSetTheme('light')}
                    className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-semibold transition-all active:scale-95 sm:min-h-[40px] sm:gap-2 ${
                      theme === 'light'
                        ? 'bg-white text-zinc-950 shadow-sm'
                        : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                    }`}
                  >
                    <Sun className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                    <span>Light</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetTheme('dark')}
                    className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-semibold transition-all active:scale-95 sm:min-h-[40px] sm:gap-2 ${
                      theme === 'dark'
                        ? 'bg-violet-600 text-white shadow-sm'
                        : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                    }`}
                  >
                    <Moon className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                    <span>Dark</span>
                  </button>
                </div>
              </div>

              {/* Default currency */}
              <div>
                <p className="mb-2 px-1 text-[11px] font-semibold tracking-tight text-zinc-500 dark:text-zinc-400 sm:text-xs">
                  Default currency
                </p>
                <button
                  type="button"
                  onClick={() => setSection('currency')}
                  className="flex min-h-[52px] w-full items-center justify-between gap-2.5 rounded-2xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-left transition-all hover:border-violet-400/50 hover:bg-zinc-100/80 active:scale-[0.98] dark:border-white/10 dark:bg-[#141417] dark:hover:border-violet-400/40 dark:hover:bg-[#18181C] sm:min-h-[56px] sm:px-4 sm:py-3"
                >
                  <span className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                    <span
                      aria-hidden="true"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white text-base shadow-sm dark:bg-white/[0.06] dark:shadow-none sm:h-9 sm:w-9 sm:text-lg"
                    >
                      {selectedCurrency.flag}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-semibold tracking-tight text-zinc-950 dark:text-zinc-50 sm:text-sm">
                        {selectedCurrency.name}
                      </span>
                      <span className="block truncate font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                        {selectedCurrency.code} ({selectedCurrency.symbol})
                      </span>
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-zinc-400" />
                </button>
              </div>

              {/* Help & Legal */}
              <div>
                <p className="mb-2 px-1 text-[11px] font-semibold tracking-tight text-zinc-500 dark:text-zinc-400 sm:text-xs">
                  Help &amp; Legal
                </p>
                <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-50 divide-y divide-zinc-200/80 dark:border-white/10 dark:bg-[#141417] dark:divide-white/[0.07]">
                  <button
                    type="button"
                    onClick={() => setSection('manual')}
                    className="flex min-h-[46px] w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors hover:bg-zinc-100/80 dark:hover:bg-white/[0.04] sm:min-h-[50px] sm:px-4 sm:py-3"
                  >
                    <span className="flex min-w-0 items-center gap-2.5 text-[13px] font-medium text-zinc-900 dark:text-zinc-100 sm:gap-3 sm:text-sm">
                      <BookOpen className="h-4 w-4 shrink-0 text-violet-500 dark:text-violet-400" />
                      <span className="truncate">User Manual</span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-zinc-400" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSection('privacy')}
                    className="flex min-h-[46px] w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors hover:bg-zinc-100/80 dark:hover:bg-white/[0.04] sm:min-h-[50px] sm:px-4 sm:py-3"
                  >
                    <span className="flex min-w-0 items-center gap-2.5 text-[13px] font-medium text-zinc-900 dark:text-zinc-100 sm:gap-3 sm:text-sm">
                      <Shield className="h-4 w-4 shrink-0 text-emerald-500 dark:text-emerald-400" />
                      <span className="truncate">Privacy &amp; Data</span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-zinc-400" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSection('terms')}
                    className="flex min-h-[46px] w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors hover:bg-zinc-100/80 dark:hover:bg-white/[0.04] sm:min-h-[50px] sm:px-4 sm:py-3"
                  >
                    <span className="flex min-w-0 items-center gap-2.5 text-[13px] font-medium text-zinc-900 dark:text-zinc-100 sm:gap-3 sm:text-sm">
                      <FileText className="h-4 w-4 shrink-0 text-zinc-500 dark:text-zinc-400" />
                      <span className="truncate">Terms &amp; Conditions</span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-zinc-400" />
                  </button>
                </div>
              </div>

              {/* App update */}
              <div>
                <p className="mb-2 px-1 text-[11px] font-semibold tracking-tight text-zinc-500 dark:text-zinc-400 sm:text-xs">
                  App update
                </p>
                <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3 dark:border-white/10 dark:bg-[#141417] sm:p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-display text-[13px] font-semibold tracking-tight text-zinc-950 dark:text-zinc-50 sm:text-sm">
                        Splitzo v{appVersion}
                      </p>
                      <p className="mt-0.5 text-[11px] leading-snug text-pretty text-zinc-500 dark:text-zinc-400">
                        {updateStatus === 'checking' ? (
                          'Checking for updates...'
                        ) : updateStatus === 'update-available' ? (
                          <>
                            New version ready.
                            <br />
                            Tap below to install.
                          </>
                        ) : updateStatus === 'updating' ? (
                          'Applying update and reloading...'
                        ) : updateStatus === 'up-to-date' ? (
                          'You are on the latest version.'
                        ) : updateStatus === 'offline' ? (
                          <>
                            Offline right now.
                            <br />
                            Connect to check updates.
                          </>
                        ) : updateStatus === 'unsupported' ? (
                          buildDate ? (
                            <>
                              Built {buildDate}.
                              <br />
                              Updates run when installed.
                            </>
                          ) : (
                            'Updates run when installed.'
                          )
                        ) : buildDate ? (
                          `Built ${buildDate}`
                        ) : (
                          'Tap to check for updates.'
                        )}
                      </p>
                    </div>
                    {updateStatus === 'up-to-date' && (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500 dark:text-emerald-400" />
                    )}
                  </div>

                  {updateStatus === 'update-available' ? (
                    <button
                      type="button"
                      onClick={() => void applyUpdate()}
                      className="mt-3 flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-full bg-[#8B5CF6] px-3.5 py-2 text-xs font-semibold text-white shadow-[0_0_20px_-6px_rgba(139,92,246,0.75)] transition-all hover:bg-violet-500 active:scale-95"
                    >
                      <RefreshCw className="h-3.5 w-3.5 shrink-0" />
                      <span>Update now</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={updateStatus === 'checking' || updateStatus === 'updating'}
                      onClick={() => void checkForUpdate()}
                      className="mt-3 flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-800 transition-all hover:border-violet-400/50 hover:text-violet-700 active:scale-95 disabled:opacity-60 dark:border-white/10 dark:bg-[#0C0C0E] dark:text-zinc-200 dark:hover:border-violet-400/40 dark:hover:text-violet-300"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 shrink-0 ${
                          updateStatus === 'checking' || updateStatus === 'updating'
                            ? 'animate-spin'
                            : ''
                        }`}
                      />
                      <span>
                        {updateStatus === 'checking'
                          ? 'Checking...'
                          : updateStatus === 'updating'
                            ? 'Updating...'
                            : 'Check for updates'}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              <PWAInstallButton />
            </div>
          )}

          {section === 'currency' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 dark:border-white/10 dark:bg-[#141417]">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-zinc-800 dark:text-zinc-200">
                    {ratesSource === 'live'
                      ? 'Live exchange rates'
                      : ratesSource === 'cached'
                        ? 'Cached rates (offline)'
                        : 'Offline estimated rates'}
                  </p>
                  <p className="truncate font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                    1 USD ≈ {formatExchangeRate(getExchangeRate('USD', currency === 'USD' ? 'PKR' : currency, rates), currency === 'USD' ? 'PKR' : currency)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void onRefreshRates()}
                  disabled={ratesRefreshing}
                  aria-label="Refresh exchange rates"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-600 transition-all hover:text-violet-600 active:scale-95 disabled:opacity-50 dark:border-white/10 dark:bg-[#0C0C0E] dark:text-zinc-300 dark:hover:text-violet-300"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${ratesRefreshing ? 'animate-spin' : ''}`} />
                </button>
              </div>

              <div className="space-y-1.5" role="listbox" aria-label="Choose default currency">
                {CURRENCIES.map((item) => {
                  const isSelected = item.code === currency;
                  const perUnit = getExchangeRate(currency, item.code, rates);
                  return (
                    <button
                      key={item.code}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        saveCurrency(item.code);
                        onCurrencyChange(item.code);
                        setSection('menu');
                      }}
                      className={`flex min-h-[52px] w-full items-center justify-between gap-2.5 rounded-2xl border px-3 py-2 text-left transition-all active:scale-[0.98] sm:px-3.5 sm:py-2.5 ${
                        isSelected
                          ? 'border-violet-400/50 bg-violet-500/12 text-zinc-950 dark:border-violet-400/45 dark:bg-violet-500/20 dark:text-zinc-50'
                          : 'border-zinc-200 bg-zinc-50 text-zinc-800 hover:border-zinc-300 hover:bg-zinc-100/80 dark:border-white/10 dark:bg-[#141417] dark:text-zinc-200 dark:hover:border-white/20 dark:hover:bg-[#18181C]'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span aria-hidden="true" className="text-lg leading-none shrink-0 sm:text-xl">
                          {item.flag}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-[13px] font-semibold tracking-tight sm:text-sm">
                            {item.name}
                          </span>
                          <span className="block truncate font-mono text-[10px] text-zinc-500 dark:text-zinc-400 sm:text-[11px]">
                            {item.code} ({item.symbol})
                            {!isSelected && ` · 1 ${currency} ≈ ${perUnit >= 10 ? perUnit.toFixed(1) : perUnit.toFixed(2)}`}
                          </span>
                        </span>
                      </span>
                      {isSelected && (
                        <Check className="h-4 w-4 shrink-0 text-violet-600 dark:text-violet-400" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {section === 'profile' && (
            <form onSubmit={handleProfileSubmit} className="space-y-4">
              {/* Circular avatar with WhatsApp-style 1:1 preview & camera upload badge */}
              <div className="flex flex-col items-center py-2 text-center">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      if (avatarInput) {
                        setViewingAvatar(true);
                      } else {
                        fileInputRef.current?.click();
                      }
                    }}
                    aria-label={
                      avatarInput ? 'View profile photo' : 'Upload profile photo'
                    }
                    className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-2 border-zinc-200 bg-gradient-to-br from-violet-500 to-emerald-500 text-3xl font-bold text-white shadow-lg shadow-violet-500/20 transition-transform active:scale-95 dark:border-white/15"
                  >
                    {avatarInput ? (
                      <img
                        src={avatarInput}
                        alt="Profile photo"
                        className="h-full w-full object-cover"
                      />
                    ) : nameInput.trim() ? (
                      nameInput.trim().charAt(0).toUpperCase()
                    ) : (
                      <User className="h-9 w-9" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    aria-label={avatarInput ? 'Change photo' : 'Upload photo'}
                    className="absolute bottom-0 right-0 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-[#8B5CF6] text-white shadow-md transition-transform hover:bg-violet-500 active:scale-90 dark:border-[#0C0C0E]"
                  >
                    <Camera className="h-3.5 w-3.5" />
                  </button>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleAvatarChange(e)}
                  className="hidden"
                />

                <p className="mt-2.5 text-balance text-[11px] leading-snug text-zinc-500 dark:text-zinc-400">
                  {avatarInput ? (
                    'Tap photo to view full 1:1 square.'
                  ) : (
                    <>
                      Tap to add a photo.
                      <br />
                      Stays on this device.
                    </>
                  )}
                </p>
                {avatarInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setAvatarInput(undefined);
                      if (savedNotice) setSavedNotice(false);
                    }}
                    className="mt-1 text-[11px] font-semibold text-rose-600 transition-colors hover:text-rose-500 dark:text-rose-400"
                  >
                    Remove photo
                  </button>
                )}
                {avatarError && (
                  <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                    {avatarError}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="drawer-host-name"
                  className="block text-xs font-semibold tracking-tight text-zinc-600 dark:text-zinc-400"
                >
                  Name
                </label>
                <input
                  id="drawer-host-name"
                  type="text"
                  value={nameInput}
                  onChange={(e) => {
                    setNameInput(e.target.value);
                    if (savedNotice) setSavedNotice(false);
                  }}
                  placeholder="Hamza"
                  maxLength={50}
                  autoComplete="name"
                  className="mt-1.5 min-h-[46px] w-full rounded-2xl border border-zinc-200 bg-zinc-50 px-4 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-violet-400 focus:outline-none dark:border-white/10 dark:bg-[#141417] dark:text-zinc-50 dark:placeholder:text-zinc-600"
                />
              </div>

              <div>
                <label
                  htmlFor="drawer-gender"
                  className="block text-xs font-semibold tracking-tight text-zinc-600 dark:text-zinc-400"
                >
                  Gender
                </label>
                <div className="relative mt-1.5">
                  <select
                    id="drawer-gender"
                    value={genderInput || 'prefer-not-to-say'}
                    onChange={(e) => {
                      setGenderInput(e.target.value as GenderOption);
                      if (savedNotice) setSavedNotice(false);
                    }}
                    className="min-h-[46px] w-full appearance-none rounded-2xl border border-zinc-200 bg-zinc-50 pl-4 pr-10 text-sm text-zinc-950 focus:border-violet-400 focus:outline-none dark:border-white/10 dark:bg-[#141417] dark:text-zinc-50"
                  >
                    {GENDER_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="drawer-dob"
                    className="text-xs font-semibold tracking-tight text-zinc-600 dark:text-zinc-400"
                  >
                    Date of birth
                  </label>
                  <span className="shrink-0 text-[11px] text-zinc-400 dark:text-zinc-600">
                    Optional
                  </span>
                </div>
                <input
                  id="drawer-dob"
                  type="date"
                  value={dobInput}
                  max={new Date().toISOString().split('T')[0]}
                  onChange={(e) => {
                    setDobInput(e.target.value);
                    if (savedNotice) setSavedNotice(false);
                  }}
                  className="mt-1.5 min-h-[44px] w-full min-w-0 max-w-full rounded-2xl border border-zinc-200 bg-zinc-50 px-3 text-[13px] text-zinc-950 focus:border-violet-400 focus:outline-none dark:border-white/10 dark:bg-[#141417] dark:text-zinc-50 dark:[color-scheme:dark] sm:min-h-[46px] sm:px-4 sm:text-sm"
                />
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                  <label
                    htmlFor="drawer-bank-name"
                    className="text-xs font-semibold tracking-tight text-zinc-600 dark:text-zinc-400"
                  >
                    Bank / wallet name
                  </label>
                  <span className="shrink-0 text-[11px] text-zinc-400 dark:text-zinc-600">
                    Optional
                  </span>
                </div>
                <input
                  id="drawer-bank-name"
                  type="text"
                  list="drawer-bank-suggestions"
                  value={bankInput}
                  onChange={(e) => {
                    setBankInput(e.target.value);
                    if (savedNotice) setSavedNotice(false);
                  }}
                  placeholder="Meezan Bank, SadaPay, HBL..."
                  maxLength={40}
                  autoComplete="organization"
                  className="mt-1.5 min-h-[44px] w-full min-w-0 rounded-2xl border border-zinc-200 bg-zinc-50 px-3 text-[13px] text-zinc-950 placeholder:text-zinc-400 focus:border-violet-400 focus:outline-none dark:border-white/10 dark:bg-[#141417] dark:text-zinc-50 dark:placeholder:text-zinc-600 sm:min-h-[46px] sm:px-4 sm:text-sm"
                />
                <datalist id="drawer-bank-suggestions">
                  {BANK_SUGGESTIONS.map((bank) => (
                    <option key={bank} value={bank} />
                  ))}
                </datalist>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                  <label
                    htmlFor="drawer-raast-id"
                    className="text-xs font-semibold tracking-tight text-zinc-600 dark:text-zinc-400"
                  >
                    IBAN / account / Raast ID
                  </label>
                  <span className="shrink-0 text-[11px] text-zinc-400 dark:text-zinc-600">
                    Optional
                  </span>
                </div>
                <input
                  id="drawer-raast-id"
                  type="text"
                  value={raastInput}
                  onChange={(e) => {
                    setRaastInput(e.target.value);
                    if (savedNotice) setSavedNotice(false);
                  }}
                  placeholder="PK00 MEZN... or 0300-1234567"
                  maxLength={64}
                  className="mt-1.5 min-h-[44px] w-full min-w-0 rounded-2xl border border-zinc-200 bg-zinc-50 px-3 font-mono text-[13px] text-zinc-950 placeholder:font-sans placeholder:text-zinc-400 focus:border-violet-400 focus:outline-none dark:border-white/10 dark:bg-[#141417] dark:text-zinc-50 dark:placeholder:text-zinc-600 sm:min-h-[46px] sm:px-4 sm:text-sm"
                />
                <p className="mt-1.5 text-pretty text-[11px] leading-snug text-zinc-500">
                  Shown on your QR card, scan screen, and receipts.
                </p>
              </div>

              <button
                type="submit"
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#8B5CF6] px-5 py-3 text-sm font-bold tracking-tight text-white shadow-[0_0_24px_-6px_rgba(139,92,246,0.75)] transition-all hover:bg-violet-500 active:scale-95"
              >
                {savedNotice ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-200" />
                    <span>Saved!</span>
                  </>
                ) : (
                  <span>Save profile</span>
                )}
              </button>
            </form>
          )}

          {section === 'privacy' && (
            <div className="space-y-4">
              {/* Hero trust card */}
              <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-4">
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                    <Shield className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-balance font-display text-sm font-bold leading-snug tracking-tight text-emerald-900 dark:text-emerald-100">
                      Your data stays on your phone
                    </p>
                    <p className="mt-1 text-pretty text-xs leading-relaxed text-emerald-800/80 dark:text-emerald-200/80">
                      Zero accounts or trackers.
                      <br />
                      Runs completely on your device.
                    </p>
                  </div>
                </div>
              </div>

              {/* Scannable privacy cards */}
              <div className="space-y-2.5">
                <div className="flex items-start gap-3 rounded-2xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-white/10 dark:bg-[#141417]">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-600 dark:text-violet-300">
                    <Lock className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-balance font-display text-xs font-bold leading-snug text-zinc-950 dark:text-zinc-50">
                      Saved locally only
                    </h3>
                    <p className="mt-0.5 text-pretty text-[11px] leading-relaxed text-zinc-600 dark:text-zinc-400">
                      Your tabs, profile photo, name, bank/account details, gender, DOB, currency, and theme live only in your browser storage.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-2xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-white/10 dark:bg-[#141417]">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                    <Camera className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-balance font-display text-xs font-bold leading-snug text-zinc-950 dark:text-zinc-50">
                      Camera stays private
                    </h3>
                    <p className="mt-0.5 text-pretty text-[11px] leading-relaxed text-zinc-600 dark:text-zinc-400">
                      Used only when you open Scan to read a Splitzo QR code live. Nothing is recorded, saved, or uploaded.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-2xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-white/10 dark:bg-[#141417]">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-300">
                    <MapPin className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-balance font-display text-xs font-bold leading-snug text-zinc-950 dark:text-zinc-50">
                      No location tracking
                    </h3>
                    <p className="mt-0.5 text-pretty text-[11px] leading-relaxed text-zinc-600 dark:text-zinc-400">
                      Splitzo never asks for GPS or maps access. Any spot name you add is typed manually and saved locally on your device.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-2xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-white/10 dark:bg-[#141417]">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-300">
                    <Wallet className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-balance font-display text-xs font-bold leading-snug text-zinc-950 dark:text-zinc-50">
                      No real money handled
                    </h3>
                    <p className="mt-0.5 text-pretty text-[11px] leading-relaxed text-zinc-600 dark:text-zinc-400">
                      Splitzo only calculates shares and tracks IOUs. Actual transfers happen outside the app in your bank or wallet.
                    </p>
                  </div>
                </div>
              </div>

              {/* Compact device snapshot */}
              <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-white/10 dark:bg-[#141417]">
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  <Database className="h-3.5 w-3.5 text-zinc-500" />
                  <span>Stored on this device</span>
                </div>
                <dl className="mt-2.5 grid grid-cols-3 gap-1.5 text-center sm:gap-2">
                  <div className="min-w-0 rounded-xl bg-white px-1.5 py-2 dark:bg-[#0C0C0E] sm:px-2">
                    <dt className="truncate text-[10px] text-zinc-500">Tabs</dt>
                    <dd className="mt-0.5 font-mono text-sm font-bold text-zinc-900 dark:text-zinc-100">
                      {tabCount}
                    </dd>
                  </div>
                  <div className="min-w-0 rounded-xl bg-white px-1.5 py-2 dark:bg-[#0C0C0E] sm:px-2">
                    <dt className="truncate text-[10px] text-zinc-500">Photo</dt>
                    <dd className="mt-0.5 truncate text-[11px] font-semibold text-zinc-900 dark:text-zinc-100 sm:text-xs">
                      {hostProfile.avatarDataUrl ? 'Saved' : 'None'}
                    </dd>
                  </div>
                  <div className="min-w-0 rounded-xl bg-white px-1.5 py-2 dark:bg-[#0C0C0E] sm:px-2">
                    <dt className="truncate text-[10px] text-zinc-500">Unit</dt>
                    <dd className="mt-0.5 truncate font-mono text-[11px] font-bold text-zinc-900 dark:text-zinc-100 sm:text-xs">
                      {currency}
                    </dd>
                  </div>
                </dl>

                <details className="mt-3 text-[11px] text-zinc-500 dark:text-zinc-400">
                  <summary className="cursor-pointer font-medium hover:text-zinc-800 dark:hover:text-zinc-200">
                    Storage details
                  </summary>
                  <p className="mt-1.5 break-all leading-relaxed">
                    Keys: <code className="font-mono text-[10px] text-violet-600 dark:text-violet-300">splitzo_tabs</code>, <code className="font-mono text-[10px] text-violet-600 dark:text-violet-300">splitzo_host_profile</code>, <code className="font-mono text-[10px] text-violet-600 dark:text-violet-300">splitzo_currency</code>, <code className="font-mono text-[10px] text-violet-600 dark:text-violet-300">splitzo_theme</code>.
                  </p>
                </details>
              </div>

              {/* Safe clear data control */}
              <div className="rounded-2xl border border-rose-200/80 bg-rose-50/70 p-3.5 dark:border-rose-500/25 dark:bg-rose-500/10">
                <p className="text-xs font-semibold text-rose-900 dark:text-rose-200">
                  Reset local data
                </p>
                <p className="mt-0.5 text-pretty text-[11px] leading-relaxed text-rose-700/85 dark:text-rose-200/75">
                  Wipes all saved tabs, your profile, and photo from this browser.
                  <br />
                  There is no cloud backup.
                </p>
                {clearedNotice ? (
                  <p className="mt-2.5 flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    <Check className="h-3.5 w-3.5" />
                    <span>All cleared!</span>
                  </p>
                ) : confirmClear ? (
                  <div className="mt-2.5 flex items-center gap-1.5 sm:gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClearAllData();
                        setConfirmClear(false);
                        setClearedNotice(true);
                        window.setTimeout(() => setClearedNotice(false), 2200);
                      }}
                      className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-full bg-rose-600 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-all hover:bg-rose-500 active:scale-95 sm:gap-1.5 sm:px-3 sm:text-xs"
                    >
                      <Trash2 className="h-3.5 w-3.5 shrink-0" />
                      <span>Yes, wipe</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="inline-flex min-h-[36px] items-center justify-center whitespace-nowrap rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-zinc-700 dark:border-white/10 dark:bg-[#141417] dark:text-zinc-200 sm:px-4 sm:text-xs"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="mt-2.5 inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-full border border-rose-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-rose-600 transition-all hover:bg-rose-50 active:scale-95 dark:border-rose-500/35 dark:bg-transparent dark:text-rose-300 dark:hover:bg-rose-500/15"
                  >
                    <Trash2 className="h-3.5 w-3.5 shrink-0" />
                    <span>Clear my data</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {section === 'terms' && (
            <div className="space-y-4 text-pretty text-xs leading-relaxed text-zinc-600 dark:text-zinc-300 sm:space-y-5">
              <section className="space-y-1.5">
                <h3 className="text-balance font-display text-sm font-bold leading-snug text-zinc-950 dark:text-zinc-50">
                  1. Acceptance of Terms
                </h3>
                <p>
                  By installing, accessing, or using Splitzo (the &quot;App&quot;), you agree to be bound by these Terms and Conditions. If you do not agree, do not use the App.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-balance font-display text-sm font-bold leading-snug text-zinc-950 dark:text-zinc-50">
                  2. Nature of the Service (No Payment Processing)
                </h3>
                <p>Splitzo is an offline-first bill-splitting and IOU tracking tool.</p>
                <ul className="list-disc space-y-1 pl-4">
                  <li>Splitzo does not process, hold, transmit, or settle real money, bank transfers, card payments, or digital wallet balances.</li>
                  <li>Splitzo does not act as a bank, payment gateway, escrow service, or financial institution.</li>
                  <li>All financial calculations, Raast IDs, wallet handles, and payment details shared via QR codes or receipt text are strictly for informational and record-keeping purposes between users. Any actual money transfer takes place outside Splitzo through your chosen bank or payment app.</li>
                </ul>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-balance font-display text-sm font-bold leading-snug text-zinc-950 dark:text-zinc-50">
                  3. Offline Data &amp; Local Storage
                </h3>
                <ul className="list-disc space-y-1 pl-4">
                  <li>Splitzo stores your saved tabs, host profile, preferred currency, and theme settings locally on your device using browser localStorage (<code className="font-mono text-[11px]">splitzo_tabs</code>, <code className="font-mono text-[11px]">splitzo_host_profile</code>, <code className="font-mono text-[11px]">splitzo_currency</code>, <code className="font-mono text-[11px]">splitzo_theme</code>).</li>
                  <li>Splitzo does not operate a central cloud database and cannot recover deleted or lost data. Clearing your browser cache, uninstalling the PWA, or resetting your device will permanently erase your saved tabs.</li>
                </ul>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-balance font-display text-sm font-bold leading-snug text-zinc-950 dark:text-zinc-50">
                  4. Camera Permission
                </h3>
                <ul className="list-disc space-y-1 pl-4">
                  <li><strong>Camera Access:</strong> Splitzo requests camera permission solely to scan QR codes locally on your device using your browser. No photos, videos, or camera feeds are recorded, stored, or uploaded.</li>
                  <li><strong>No Location Access:</strong> Splitzo does not request GPS location or load external map services. Spot names are entered manually.</li>
                </ul>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-balance font-display text-sm font-bold leading-snug text-zinc-950 dark:text-zinc-50">
                  5. User Responsibility &amp; Accuracy
                </h3>
                <ul className="list-disc space-y-1 pl-4">
                  <li>You are responsible for verifying bill totals, split amounts, currency codes, and recipient payment handles (such as Raast IDs or IBANs) before sending any real money outside the App.</li>
                  <li>Splitzo is not liable for miscalculations entered by users, disputed group expenses, unpaid IOUs between individuals, or misdirected transfers made through third-party banking apps.</li>
                </ul>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-balance font-display text-sm font-bold leading-snug text-zinc-950 dark:text-zinc-50">
                  6. Intellectual Property
                </h3>
                <p>
                  The Splitzo name, logo, interface design, and source code remain the property of its creator(s). You may use the App for personal, non-commercial bill splitting unless otherwise licensed in the project repository.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-balance font-display text-sm font-bold leading-snug text-zinc-950 dark:text-zinc-50">
                  7. No Warranties &amp; Limitation of Liability
                </h3>
                <p>
                  Splitzo is provided on an &quot;as is&quot; and &quot;as available&quot; basis without warranties of any kind. To the fullest extent permitted by law, the creator(s) of Splitzo shall not be liable for any direct, indirect, incidental, or consequential losses arising from your use of the App, including data loss, device issues, or financial disputes between users.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-balance font-display text-sm font-bold leading-snug text-zinc-950 dark:text-zinc-50">
                  8. Changes to These Terms
                </h3>
                <p>
                  These Terms may be updated as new features are added to Splitzo. Continued use of the App after updates means you accept the revised Terms.
                </p>
              </section>
            </div>
          )}

          {section === 'manual' && (
            <div className="space-y-4 text-pretty text-xs leading-relaxed text-zinc-600 dark:text-zinc-300 sm:space-y-5">
              <div className="rounded-2xl border border-violet-300/50 bg-violet-50 p-3.5 dark:border-violet-400/25 dark:bg-violet-500/10">
                <p className="text-balance font-display text-sm font-bold leading-snug text-violet-900 dark:text-violet-100">
                  Splitzo User Manual
                </p>
                <p className="mt-1 text-xs leading-snug text-violet-700 dark:text-violet-200/80">
                  Split the bill in a flash.
                  <br />
                  Even offline.
                </p>
              </div>

              <section className="space-y-1.5">
                <h3 className="text-balance font-display text-sm font-bold leading-snug text-zinc-950 dark:text-zinc-50">
                  1. Getting Started (Install as an App)
                </h3>
                <p>
                  Splitzo is a Progressive Web App (PWA) that works in Airplane Mode or low-signal basements once installed.
                </p>
                <ul className="list-disc space-y-1 pl-4">
                  <li><strong>Android (Chrome):</strong> Open the Splitzo link, tap the menu (&#8942;), and select Add to Home screen or Install app.</li>
                  <li><strong>iPhone (Safari):</strong> Open the Splitzo link, tap the Share icon, and select Add to Home Screen.</li>
                </ul>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-balance font-display text-sm font-bold leading-snug text-zinc-950 dark:text-zinc-50">
                  2. Quick Overview of the 4 Tabs
                </h3>
                <ul className="list-disc space-y-1 pl-4">
                  <li><strong>Home:</strong> Shows your summary cards (You&apos;re owed and You owe), live currency switcher chips, quick buttons (Split it and Scan QR), and compact recent tab cards with Total, Each/Split, and Your share (plus an expandable Shares view for uneven tabs).</li>
                  <li><strong>Split:</strong> Create equal or uneven bills, pick the currency, add named participants, and generate a scannable QR code.</li>
                  <li><strong>Scan:</strong> Open your phone camera to scan a friend&apos;s Splitzo QR code and claim your exact share offline.</li>
                  <li><strong>QR:</strong> Browse and switch between all your unsettled host QR codes, highlight any friend&apos;s share, view Who owes what, and share receipts.</li>
                </ul>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-balance font-display text-sm font-bold leading-snug text-zinc-950 dark:text-zinc-50">
                  3. How to Split a Bill (Equal &amp; Uneven)
                </h3>
                <ol className="list-decimal space-y-1 pl-4">
                  <li>Tap Split it (or the Split tab).</li>
                  <li>Pick your Currency and enter the Total Amount.</li>
                  <li>Enter your custom title under <strong>What&apos;s it for?</strong> (e.g., Dinner at Cheezious, 01 Dozen Eggs, or Uber).</li>
                  <li><strong>Category</strong> stays on <strong>Auto</strong> by default and detects the matching type (Food, Chai, Grocery, Ride, Trip, Bills, Shop). Tap any chip to override it, or tap <strong>Auto</strong> to switch it to <strong>Other</strong>.</li>
                  <li>Optionally type a place name under <strong>Spot</strong> (works 100% offline with zero GPS or maps setup needed).</li>
                  <li>Choose a <strong>Split mode</strong>:
                    <ul className="mt-1 list-disc space-y-0.5 pl-4">
                      <li><strong>Equal:</strong> Divide the bill evenly between 2 to 50 people.</li>
                      <li><strong>Exact:</strong> Type exact amounts for up to 12 friends. Use <strong>Auto-fill</strong> to assign whatever is left.</li>
                      <li><strong>%:</strong> Split by percentage totaling 100%. Tap <strong>Host 50%</strong> to cover half quickly.</li>
                      <li><strong>Shares:</strong> Use ratios like 1x, 1.5x, or 2x for couples or bigger orders.</li>
                    </ul>
                  </li>
                  <li>Tap the <strong>crown icon</strong> beside anyone&apos;s name to mark who actually paid the bill.</li>
                  <li>Feeling playful? Tap <strong>Shuffle</strong> to spin random roulette weights or <strong>Who treats?</strong> to pick one friend to cover the whole tab. Tap <strong>Even</strong> anytime to reset.</li>
                  <li>Add your Name plus optional <strong>Bank / wallet name</strong> and <strong>IBAN / account / Raast ID</strong>, then tap <strong>Split it</strong> to generate your QR card.</li>
                  <li>On uneven tabs, tap any friend&apos;s chip above the QR or row in <strong>Who owes what</strong> to highlight their exact amount. On any tab, tap <strong>Share receipt</strong> to copy the full breakdown with your spot, bank, and account details.</li>
                </ol>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-balance font-display text-sm font-bold leading-snug text-zinc-950 dark:text-zinc-50">
                  4. How to Claim Your Share (Friend Flow)
                </h3>
                <ol className="list-decimal space-y-1 pl-4">
                  <li>Tap Scan QR (or the Scan tab) and allow camera access.</li>
                  <li>Point your camera at the host&apos;s Splitzo QR screen. No internet or mobile data is required.</li>
                  <li>Testing on one device? Use <strong>Demo / Paste</strong> inside Scan to try sample bills (including <strong>Team Biryani</strong> for uneven splits) or paste a code manually.</li>
                  <li>Your phone vibrates and opens the <strong>Splitzo Claimed!</strong> card showing your share, optional spot name, sender&apos;s name, bank / wallet name, copyable account / ID, and a category-matched badge.</li>
                  <li>For uneven QR codes, tap your name under <strong>Who are you?</strong> to save your exact share to Home automatically.</li>
                </ol>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-balance font-display text-sm font-bold leading-snug text-zinc-950 dark:text-zinc-50">
                  5. Live Currency Conversion
                </h3>
                <ul className="list-disc space-y-1 pl-4">
                  <li>Open <strong>Default currency</strong> in this menu to switch currencies anytime. Splitzo converts your open tabs and summary totals using live exchange rates.</li>
                  <li>Tap the refresh icon in Currency to fetch the latest rates. Offline? Splitzo safely uses your last cached rates or built-in estimates.</li>
                  <li>When you have tabs in multiple currencies, Home shows quick currency chips at the top so you can switch totals with one tap.</li>
                </ul>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-balance font-display text-sm font-bold leading-snug text-zinc-950 dark:text-zinc-50">
                  6. Managing, Settling &amp; Updating the App
                </h3>
                <ul className="list-disc space-y-1 pl-4">
                  <li><strong>Custom approval code:</strong> When creating a bill, open <strong>Approval code</strong> to pick <strong>Numbers</strong> (e.g. 4829), <strong>Letters</strong> (e.g. CHAI), or <strong>Both</strong> (e.g. K7M 4P9), or type your own 4 to 12 character code. It stays private on your phone until you share it.</li>
                  <li><strong>Host-only approval:</strong> Friends cannot settle a shared bill alone. When a friend taps <strong>Request settle</strong>, the host scans or pastes it in <strong>Scan</strong> and taps <strong>Approve</strong> (shows the short code to read aloud or send) or <strong>Decline</strong> (keeps it Pending with an optional note).</li>
                  <li><strong>Partial settlements (3+ friends):</strong> If one friend pays while another has not, the host approves only the friend who paid (or taps <strong>Manage</strong> to pick who paid and rename slots). The host bill turns <strong>Partial</strong> with a progress bar and exact remaining amount, while unpaid friends stay <strong>Pending</strong>.</li>
                  <li><strong>Host Settle all &amp; Notify:</strong> Hosts can settle every friend at once using <strong>Settle all</strong>, then share the short approval code or QR. Friends simply type that code (or scan/paste it) to mark their copy <strong>Settled</strong>, even offline.</li>
                  <li><strong>Offline note:</strong> Because Splitzo stores data on your phone with no cloud server, confirmations and settle-all updates travel through short codes, QRs, or WhatsApp messages rather than background internet push notifications.</li>
                  <li>To remove an old or mistaken entry, tap the trash icon on the tab card.</li>
                  <li>Switch between <strong>Light</strong> and <strong>Dark</strong> mode inside this menu anytime.</li>
                  <li>To get the newest version, scroll to <strong>App update</strong> in this menu and tap <strong>Check for updates</strong>. When a release is ready, tap <strong>Update now</strong> to reload with the latest features.</li>
                </ul>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-balance font-display text-sm font-bold leading-snug text-zinc-950 dark:text-zinc-50">
                  7. Troubleshooting
                </h3>
                <ul className="list-disc space-y-1 pl-4">
                  <li><strong>Camera not opening?</strong> Check your browser/phone permissions and allow camera access. Browser camera scanning requires https:// (or localhost).</li>
                  <li><strong>Uneven split won&apos;t submit?</strong> Check the balance indicator under the participant list: Exact amounts must match the bill total, and % splits must add up to 100%.</li>
                  <li><strong>Update not showing?</strong> Make sure you are online when tapping Check for updates. Installed apps check directly against the live service worker.</li>
                  <li><strong>Lost your tabs?</strong> Because Splitzo stores everything offline in localStorage, clearing browser site data removes saved tabs. Back up important receipts by copying the WhatsApp text summary.</li>
                </ul>
              </section>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-zinc-200/80 px-4 py-3 text-center text-[11px] text-zinc-500 dark:border-white/[0.08] sm:px-5 sm:py-3.5">
          Splitzo · Offline-first bill splitting
        </div>
      </aside>

      {/* WhatsApp-style 1:1 square fullscreen photo viewer */}
      {viewingAvatar && avatarInput && (
        <div
          className="animate-splitzo-fade fixed inset-0 z-[60] flex flex-col items-center justify-center bg-black/95 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Profile photo preview"
          onClick={() => setViewingAvatar(false)}
        >
          <div className="absolute inset-x-0 top-0 flex items-center justify-between px-4 py-4 pt-safe">
            <span className="font-display text-base font-bold text-white">
              {nameInput.trim() || 'Profile photo'}
            </span>
            <button
              type="button"
              onClick={() => setViewingAvatar(false)}
              aria-label="Close photo preview"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 active:scale-95"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div
            className="animate-splitzo-spring aspect-square w-full max-w-[380px] overflow-hidden bg-zinc-900 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={avatarInput}
              alt={nameInput.trim() || 'Profile photo'}
              className="h-full w-full object-cover"
            />
          </div>

          <div
            className="mt-6 flex items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => {
                setViewingAvatar(false);
                fileInputRef.current?.click();
              }}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#8B5CF6] px-5 py-2 text-xs font-semibold text-white transition-all hover:bg-violet-500 active:scale-95"
            >
              <Camera className="h-4 w-4" />
              <span>Change photo</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAvatarInput(undefined);
                setViewingAvatar(false);
                if (savedNotice) setSavedNotice(false);
              }}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-xs font-semibold text-white transition-all hover:bg-white/20 active:scale-95"
            >
              <Trash2 className="h-4 w-4" />
              <span>Remove</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
