import {
  ArrowLeft,
  ChevronDown,
  MapPin,
  Menu,
  Minus,
  Plus,
  QrCode,
  User,
  X,
} from 'lucide-react';
import {type FormEvent, useCallback, useEffect, useState} from 'react';
import {
  type CurrencyCode,
  formatCurrency,
  getCurrency,
} from '../lib/currencies';
import type {AppTheme} from '../lib/storage';
import {
  type HostProfile,
  type SplitzoTab,
  type TabPlace,
  generateTabId,
} from '../types/tab';
import {CurrencyPicker} from './CurrencyPicker';
import {NearbyPlacesModal} from './NearbyPlacesModal';
import {NearbyTitleSuggestions} from './NearbyTitleSuggestions';

interface CreateViewProps {
  hostProfile: HostProfile;
  currency: CurrencyCode;
  theme: AppTheme;
  initialPlace?: TabPlace | null;
  onConsumeInitialPlace?: () => void;
  onCurrencyChange: (code: CurrencyCode) => void;
  onUpdateHostProfile: (profile: HostProfile) => void;
  onCreateTab: (tab: SplitzoTab) => void;
  onBack: () => void;
  onOpenMenu: () => void;
}

const TITLE_PRESETS = ['Dinner', 'Chai', 'Coffee', 'Uber', 'Pizza', 'Trip'];
const PEOPLE_PRESETS = [2, 3, 4, 6, 8];

export function CreateView({
  hostProfile,
  currency,
  theme,
  initialPlace = null,
  onConsumeInitialPlace,
  onCurrencyChange,
  onUpdateHostProfile,
  onCreateTab,
  onBack,
  onOpenMenu,
}: CreateViewProps) {
  const [title, setTitle] = useState(initialPlace?.name ?? '');
  const [selectedPlace, setSelectedPlace] = useState<TabPlace | null>(
    initialPlace ?? null
  );
  const [amountInput, setAmountInput] = useState('');
  const [people, setPeople] = useState(4);
  const [hostName, setHostName] = useState(hostProfile.name);
  const [raastId, setRaastId] = useState(hostProfile.raastId);
  const [showDetails, setShowDetails] = useState(!hostProfile.name.trim());
  const [showNearby, setShowNearby] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [geoCenter, setGeoCenter] = useState<{lat: number; lng: number} | null>(null);
  const [geoStatus, setGeoStatus] = useState<'idle' | 'locating' | 'ready' | 'denied'>('idle');
  const [error, setError] = useState<string | null>(null);

  const requestLocation = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoStatus('denied');
      return;
    }
    setGeoStatus('locating');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoCenter({lat: pos.coords.latitude, lng: pos.coords.longitude});
        setGeoStatus('ready');
      },
      () => {
        setGeoStatus('denied');
      },
      {enableHighAccuracy: false, timeout: 7000, maximumAge: 60_000}
    );
  }, []);

  useEffect(() => {
    if (initialPlace) {
      setSelectedPlace(initialPlace);
      setTitle(initialPlace.name);
      onConsumeInitialPlace?.();
    }
  }, [initialPlace, onConsumeInitialPlace]);

  useEffect(() => {
    setHostName(hostProfile.name);
    setRaastId(hostProfile.raastId);
  }, [hostProfile.name, hostProfile.raastId]);

  const activeCurrency = getCurrency(currency);

  const numericAmount = (() => {
    const cleaned = amountInput.replace(/,/g, '').trim();
    if (!cleaned) return 0;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 0;
  })();

  const perPerson = numericAmount > 0 ? Math.round(numericAmount / people) : 0;
  const owedByOthers = perPerson * (people - 1);
  const hasRounding = numericAmount > 0 && perPerson * people !== numericAmount;

  const persistHostDetails = () => {
    const nextName = hostName;
    const nextRaast = raastId;
    if (nextName === hostProfile.name && nextRaast === hostProfile.raastId) return;
    onUpdateHostProfile({...hostProfile, name: nextName, raastId: nextRaast});
  };

  const handleHostNameChange = (value: string) => {
    setHostName(value);
    if (error) setError(null);
  };

  const handleRaastChange = (value: string) => {
    setRaastId(value);
  };

  const handleAmountChange = (value: string) => {
    const sanitized = value.replace(/[^0-9.,]/g, '');
    setAmountInput(sanitized);
    if (error) setError(null);
  };

  const adjustPeople = (delta: number) => {
    setPeople((prev) => Math.max(2, Math.min(50, prev + delta)));
  };

  const handlePickPlace = (place: TabPlace) => {
    setSelectedPlace(place);
    setTitle(place.name.slice(0, 80));
    setShowSuggestions(false);
    if (error) setError(null);
  };

  const handleToggleNearbySuggestions = () => {
    const next = !showSuggestions;
    setShowSuggestions(next);
    if (next && geoCenter === null && geoStatus === 'idle') {
      requestLocation();
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    const trimmedHost = hostName.trim();

    if (!trimmedTitle) {
      setError('Add a quick title.');
      return;
    }
    if (numericAmount <= 0) {
      setError('Drop in the bill total.');
      return;
    }
    if (!trimmedHost) {
      setShowDetails(true);
      setError('Add your name so friends know who to pay.');
      return;
    }

    onUpdateHostProfile({
      ...hostProfile,
      name: trimmedHost,
      raastId: raastId.trim(),
    });

    const newTab: SplitzoTab = {
      id: generateTabId(),
      t: trimmedTitle.slice(0, 80),
      a: numericAmount,
      p: people,
      s: Math.max(1, perPerson),
      c: currency,
      ...(raastId.trim() ? {r: raastId.trim().slice(0, 64)} : {}),
      ...(selectedPlace ? {pn: selectedPlace.name.slice(0, 60), place: selectedPlace} : {}),
      h: trimmedHost.slice(0, 50),
      ts: Math.floor(Date.now() / 1000),
      role: 'host',
      status: 'pending',
    };

    onCreateTab(newTab);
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
              New split
            </h1>
            <p className="whitespace-nowrap text-[11px] text-zinc-500 dark:text-zinc-400 sm:text-sm">
              Quick split. Instant QR. Zero bars needed.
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

      <form
        onSubmit={handleSubmit}
        noValidate
        className="mt-6 grid grid-cols-1 gap-5 lg:mt-8 lg:grid-cols-12 lg:items-start lg:gap-8"
      >
        <div className="space-y-4 lg:col-span-7">
          {/* Amount + Currency selector */}
          <div className="relative z-20 rounded-3xl border border-zinc-200 bg-white/90 p-5 shadow-sm backdrop-blur-xl dark:border-white/10 dark:bg-[#111113]/90 dark:shadow-none sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <label
                htmlFor="bill-amount"
                className="text-xs font-semibold tracking-tight text-zinc-500 dark:text-zinc-400"
              >
                Bill total
              </label>
              <CurrencyPicker
                value={currency}
                onChange={onCurrencyChange}
                variant="amount"
                align="right"
              />
            </div>

            <div className="mt-3 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-semibold text-zinc-400 dark:text-zinc-500 sm:text-3xl">
                {activeCurrency.symbol}
              </span>
              <input
                id="bill-amount"
                type="text"
                inputMode="numeric"
                value={amountInput}
                onChange={(e) => handleAmountChange(e.target.value)}
                placeholder="0"
                autoFocus
                className="min-w-0 flex-1 bg-transparent font-mono text-4xl font-bold tracking-tight text-zinc-950 tabular-nums placeholder:text-zinc-300 focus:outline-none dark:text-zinc-50 dark:placeholder:text-zinc-700 sm:text-5xl"
              />
            </div>

            <div className="mt-5 border-t border-zinc-200/80 pt-4 dark:border-white/[0.08]">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="bill-title"
                  className="text-xs font-semibold tracking-tight text-zinc-500 dark:text-zinc-400"
                >
                  What&apos;s it for?
                </label>
                <button
                  type="button"
                  onClick={handleToggleNearbySuggestions}
                  aria-expanded={showSuggestions}
                  className={`inline-flex min-h-[30px] items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-tight transition-all active:scale-95 whitespace-nowrap ${
                    showSuggestions
                      ? 'border-violet-400/60 bg-violet-500/15 text-violet-700 dark:border-violet-400/50 dark:bg-violet-500/20 dark:text-violet-100'
                      : 'border-zinc-200 bg-zinc-100 text-zinc-700 hover:border-violet-400/50 hover:text-violet-700 dark:border-white/10 dark:bg-white/[0.05] dark:text-zinc-300 dark:hover:border-violet-400/40 dark:hover:text-violet-200'
                  }`}
                >
                  <MapPin className="h-3 w-3 text-violet-500 dark:text-violet-400 shrink-0" />
                  <span>Nearby</span>
                </button>
              </div>
              <input
                id="bill-title"
                type="text"
                value={title}
                onChange={(e) => {
                  const val = e.target.value;
                  setTitle(val);
                  if (val.trim().length >= 2) {
                    setShowSuggestions(true);
                  } else if (val.trim().length === 0 && geoStatus === 'idle') {
                    setShowSuggestions(false);
                  }
                  if (selectedPlace && val !== selectedPlace.name) {
                    setSelectedPlace(null);
                  }
                  if (error) setError(null);
                }}
                placeholder="Dinner at Cheezious"
                maxLength={80}
                autoComplete="off"
                className="mt-2 min-h-[46px] w-full rounded-2xl border border-zinc-200 bg-zinc-50 px-4 text-base text-zinc-950 placeholder:text-zinc-400 transition-colors focus:border-violet-400 focus:outline-none dark:border-white/10 dark:bg-[#09090B]/80 dark:text-zinc-50 dark:placeholder:text-zinc-600 dark:focus:border-violet-400/60"
              />

              <NearbyTitleSuggestions
                query={title}
                active={showSuggestions && selectedPlace === null}
                center={geoCenter}
                geoStatus={geoStatus}
                onSelectPlace={handlePickPlace}
                onDismiss={() => setShowSuggestions(false)}
                onOpenMap={() => {
                  setShowSuggestions(false);
                  setShowNearby(true);
                }}
                onRequestLocation={requestLocation}
              />

              {selectedPlace && (
                <div className="mt-2.5 flex items-center justify-between gap-2 rounded-2xl border border-violet-300/50 bg-violet-50 px-3 py-2 dark:border-violet-400/25 dark:bg-violet-500/10">
                  <div className="flex min-w-0 items-center gap-2">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-violet-600 dark:text-violet-400" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-violet-900 dark:text-violet-100">
                        {selectedPlace.name}
                      </p>
                      {selectedPlace.address && (
                        <p className="truncate text-[11px] text-violet-700/80 dark:text-violet-200/70">
                          {selectedPlace.address}
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedPlace(null)}
                    aria-label="Remove location"
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-violet-600 hover:bg-violet-200/60 dark:text-violet-300 dark:hover:bg-white/10"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <div className="mt-3 flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
                {TITLE_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setTitle(preset);
                      if (error) setError(null);
                    }}
                    className={`min-h-[34px] shrink-0 rounded-full border px-3.5 py-1 text-xs font-semibold tracking-tight transition-all active:scale-95 whitespace-nowrap ${
                      title === preset
                        ? 'border-violet-400/50 bg-violet-500/15 text-violet-700 dark:border-violet-400/45 dark:bg-violet-500/20 dark:text-violet-100'
                        : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:border-zinc-300 hover:text-zinc-950 dark:border-white/10 dark:bg-white/[0.03] dark:text-zinc-400 dark:hover:border-white/20 dark:hover:text-zinc-100'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* People stepper */}
          <div className="relative z-10 rounded-3xl border border-zinc-200 bg-white/90 p-5 shadow-sm backdrop-blur-xl dark:border-white/10 dark:bg-[#111113]/90 dark:shadow-none sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold tracking-tight text-zinc-500 dark:text-zinc-400">
                Split between
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => adjustPeople(-1)}
                  disabled={people <= 2}
                  aria-label="Fewer people"
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-zinc-200 bg-zinc-100 text-zinc-900 transition-all hover:bg-zinc-200 active:scale-90 disabled:pointer-events-none disabled:opacity-35 dark:border-white/10 dark:bg-white/[0.05] dark:text-zinc-100 dark:hover:bg-white/[0.1]"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="min-w-[2.5ch] text-center font-mono text-2xl font-bold text-zinc-950 tabular-nums dark:text-zinc-50">
                  {people}
                </span>
                <button
                  type="button"
                  onClick={() => adjustPeople(1)}
                  disabled={people >= 50}
                  aria-label="More people"
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-zinc-200 bg-zinc-100 text-zinc-900 transition-all hover:bg-zinc-200 active:scale-90 disabled:pointer-events-none disabled:opacity-35 dark:border-white/10 dark:bg-white/[0.05] dark:text-zinc-100 dark:hover:bg-white/[0.1]"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="mt-4 flex items-center gap-2">
              {PEOPLE_PRESETS.map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => setPeople(count)}
                  className={`min-h-[38px] flex-1 rounded-full border font-mono text-xs font-semibold tabular-nums transition-all active:scale-95 ${
                    people === count
                      ? 'border-violet-400/50 bg-violet-500/15 text-violet-700 dark:border-violet-400/45 dark:bg-violet-500/20 dark:text-violet-100'
                      : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:border-zinc-300 hover:text-zinc-950 dark:border-white/10 dark:bg-white/[0.03] dark:text-zinc-400 dark:hover:border-white/20 dark:hover:text-zinc-100'
                  }`}
                >
                  {count}
                </button>
              ))}
            </div>
          </div>

          {/* Collapsible host details */}
          <div className="relative z-10 rounded-3xl border border-zinc-200 bg-white/90 shadow-sm backdrop-blur-xl dark:border-white/10 dark:bg-[#111113]/90 dark:shadow-none">
            <button
              type="button"
              onClick={() => setShowDetails((prev) => !prev)}
              aria-expanded={showDetails}
              className="flex min-h-[56px] w-full items-center justify-between gap-3 rounded-3xl px-5 py-3 text-left transition-colors hover:bg-zinc-50 dark:hover:bg-white/[0.02]"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-zinc-600 dark:bg-white/[0.06] dark:text-zinc-300">
                  <User className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                    {hostName.trim() || 'Your details'}
                  </span>
                  <span className="block truncate font-mono text-[11px] text-zinc-500">
                    {raastId.trim() || 'Name & optional payment handle'}
                  </span>
                </span>
              </span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-zinc-400 transition-transform duration-200 ${
                  showDetails ? 'rotate-180 text-violet-500 dark:text-violet-300' : ''
                }`}
              />
            </button>

            {showDetails && (
              <div className="space-y-4 border-t border-zinc-200/80 px-5 pb-5 pt-4 dark:border-white/[0.07]">
                <div>
                  <label
                    htmlFor="host-name"
                    className="block text-xs font-semibold tracking-tight text-zinc-500 dark:text-zinc-400"
                  >
                    Your name
                  </label>
                  <input
                    id="host-name"
                    type="text"
                    value={hostName}
                    onChange={(e) => handleHostNameChange(e.target.value)}
                    onBlur={persistHostDetails}
                    placeholder="Hamza"
                    maxLength={50}
                    autoComplete="name"
                    className="mt-1.5 min-h-[46px] w-full rounded-2xl border border-zinc-200 bg-zinc-50 px-4 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-violet-400 focus:outline-none dark:border-white/10 dark:bg-[#09090B]/80 dark:text-zinc-50 dark:placeholder:text-zinc-600 dark:focus:border-violet-400/60"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="raast-id"
                      className="text-xs font-semibold tracking-tight text-zinc-500 dark:text-zinc-400"
                    >
                      Raast / wallet / handle
                    </label>
                    <span className="text-[11px] text-zinc-400 dark:text-zinc-600">
                      Optional
                    </span>
                  </div>
                  <input
                    id="raast-id"
                    type="text"
                    value={raastId}
                    onChange={(e) => handleRaastChange(e.target.value)}
                    onBlur={persistHostDetails}
                    placeholder="0300-1234567, @handle, or IBAN"
                    maxLength={64}
                    className="mt-1.5 min-h-[46px] w-full rounded-2xl border border-zinc-200 bg-zinc-50 px-4 font-mono text-sm text-zinc-950 placeholder:font-sans placeholder:text-zinc-400 focus:border-violet-400 focus:outline-none dark:border-white/10 dark:bg-[#09090B]/80 dark:text-zinc-50 dark:placeholder:text-zinc-600 dark:focus:border-violet-400/60"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Live preview & CTA */}
        <div className="space-y-4 lg:col-span-5 lg:sticky lg:top-8">
          <div className="rounded-3xl border border-violet-300/60 bg-white/95 p-6 shadow-sm backdrop-blur-xl dark:border-violet-400/25 dark:bg-[#111113]/90 dark:shadow-[0_0_40px_-20px_rgba(139,92,246,0.55)]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold tracking-tight text-violet-600 dark:text-violet-300">
                Each person pays
              </span>
              <span className="font-mono text-[11px] text-zinc-500">
                {currency}
              </span>
            </div>
            <p className="mt-2 font-mono text-4xl font-bold tracking-tight text-zinc-950 tabular-nums dark:text-zinc-50">
              {formatCurrency(perPerson, currency)}
            </p>
            <div className="mt-4 flex items-center justify-between border-t border-zinc-200/80 pt-4 text-xs dark:border-white/[0.08]">
              <span className="text-zinc-500 dark:text-zinc-400">
                You&apos;re owed ({people - 1} others)
              </span>
              <span className="font-mono text-sm font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
                {formatCurrency(owedByOthers, currency)}
              </span>
            </div>
            {hasRounding && (
              <p className="mt-2 text-[11px] text-zinc-500">
                Rounded to nearest whole ({formatCurrency(perPerson * people, currency)} total).
              </p>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-2xl border border-amber-400/40 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800 dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-200"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-full bg-[#8B5CF6] px-6 py-3.5 text-base font-bold tracking-tight text-white shadow-[0_0_28px_-6px_rgba(139,92,246,0.85)] transition-all hover:bg-violet-500 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400"
          >
            <QrCode className="h-5 w-5 shrink-0" />
            <span>Split it</span>
          </button>
        </div>
      </form>

      <NearbyPlacesModal
        open={showNearby}
        onClose={() => setShowNearby(false)}
        onSelectPlace={handlePickPlace}
        mode="pick"
        isDark={theme === 'dark'}
      />
    </div>
  );
}
