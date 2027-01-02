import {
  ArrowLeft,
  ChevronDown,
  Crown,
  Dices,
  KeyRound,
  MapPin,
  Menu,
  Minus,
  Plus,
  QrCode,
  RefreshCw,
  Sparkles,
  Trash2,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import {type FormEvent, useEffect, useMemo, useState} from 'react';
import {
  TAB_CATEGORIES,
  type TabCategory,
  detectCategory,
  getCategoryMeta,
} from '../lib/categories';
import {
  type CurrencyCode,
  formatCurrency,
  getCurrency,
} from '../lib/currencies';
import {
  buildParticipantsPayload,
  computeExactSplit,
  computePercentSplit,
  computeSharesSplit,
  distributeByWeights,
  makeDefaultPercents,
  makeHostHalfPercents,
  spinRouletteWeights,
} from '../lib/splitMath';
import {
  type ApprovalCodeMode,
  computeHostCommitment,
  filterCodeByMode,
  formatApprovalCodeDisplay,
  generateApprovalCode,
} from '../lib/settlement';
import {
  type HostProfile,
  type SplitMode,
  type SplitzoTab,
  buildInitialRecipients,
  generateTabId,
} from '../types/tab';
import {CurrencyPicker} from './CurrencyPicker';

interface CreateViewProps {
  hostProfile: HostProfile;
  currency: CurrencyCode;
  onCurrencyChange: (code: CurrencyCode) => void;
  onUpdateHostProfile: (profile: HostProfile) => void;
  onCreateTab: (tab: SplitzoTab) => void;
  onBack: () => void;
  onOpenMenu: () => void;
}

const TITLE_PRESETS = ['Grocery', 'Dinner', 'Chai', 'Uber', 'Pizza', 'Trip', 'Bills'];
const BANK_PRESETS = ['Meezan Bank', 'SadaPay', 'NayaPay', 'EasyPaisa', 'JazzCash', 'HBL', 'UBL', 'Bank Alfalah'];
const PEOPLE_PRESETS = [2, 3, 4, 6, 8];
const SPLIT_MODE_OPTIONS: {id: SplitMode; label: string}[] = [
  {id: 'equal', label: 'Equal'},
  {id: 'exact', label: 'Exact'},
  {id: 'percent', label: '%'},
  {id: 'shares', label: 'Shares'},
];
const MAX_UNEVEN_PEOPLE = 12;

interface ParticipantDraft {
  id: number;
  name: string;
  exactInput: string;
  percentInput: string;
  shares: number;
}

function makeInitialDrafts(count: number, hostFirstName: string, totalAmount: number): ParticipantDraft[] {
  const safeCount = Math.max(2, Math.min(MAX_UNEVEN_PEOPLE, count));
  const equalAmounts = totalAmount > 0 ? distributeByWeights(totalAmount, Array(safeCount).fill(1)) : Array(safeCount).fill(0);
  const equalPercents = makeDefaultPercents(safeCount);
  return Array.from({length: safeCount}, (_, idx) => ({
    id: idx + 1,
    name: idx === 0 ? hostFirstName || 'You' : `Friend ${idx + 1}`,
    exactInput: totalAmount > 0 ? String(equalAmounts[idx]) : '',
    percentInput: String(equalPercents[idx]),
    shares: 1,
  }));
}

export function CreateView({
  hostProfile,
  currency,
  onCurrencyChange,
  onUpdateHostProfile,
  onCreateTab,
  onBack,
  onOpenMenu,
}: CreateViewProps) {
  const [title, setTitle] = useState('');
  const [spotName, setSpotName] = useState('');
  const [category, setCategory] = useState<TabCategory>('other');
  const [categoryLocked, setCategoryLocked] = useState(false);
  const [amountInput, setAmountInput] = useState('');
  const [people, setPeople] = useState(4);
  const [splitMode, setSplitMode] = useState<SplitMode>('equal');
  const [participants, setParticipants] = useState<ParticipantDraft[]>(() =>
    makeInitialDrafts(4, hostProfile.name.trim().split(/\s+/)[0] || 'You', 0)
  );
  const [hostIndex, setHostIndex] = useState(0);
  const [funNote, setFunNote] = useState<string | null>(null);
  const [hostName, setHostName] = useState(hostProfile.name);
  const [bankName, setBankName] = useState(hostProfile.bankName ?? '');
  const [raastId, setRaastId] = useState(hostProfile.raastId);
  const [showDetails, setShowDetails] = useState(!hostProfile.name.trim());
  const [showApprovalCode, setShowApprovalCode] = useState(false);
  const [approvalMode, setApprovalMode] = useState<ApprovalCodeMode>('both');
  const [approvalCode, setApprovalCode] = useState(() => generateApprovalCode('both'));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (categoryLocked) return;
    setCategory(detectCategory(title, spotName.trim() || undefined));
  }, [title, spotName, categoryLocked]);

  useEffect(() => {
    setHostName(hostProfile.name);
    setBankName(hostProfile.bankName ?? '');
    setRaastId(hostProfile.raastId);
  }, [hostProfile.name, hostProfile.bankName, hostProfile.raastId]);

  const activeCurrency = getCurrency(currency);

  const numericAmount = (() => {
    const cleaned = amountInput.replace(/,/g, '').trim();
    if (!cleaned) return 0;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 0;
  })();

  const parseDraftNum = (raw: string) => {
    const cleaned = raw.replace(/,/g, '').trim();
    if (!cleaned) return 0;
    const val = Number(cleaned);
    return Number.isFinite(val) && val > 0 ? val : 0;
  };

  const unevenResult = useMemo(() => {
    if (splitMode === 'exact') {
      return computeExactSplit(
        numericAmount,
        participants.map((p) => parseDraftNum(p.exactInput))
      );
    }
    if (splitMode === 'percent') {
      return computePercentSplit(
        numericAmount,
        participants.map((p) => parseDraftNum(p.percentInput))
      );
    }
    if (splitMode === 'shares') {
      return computeSharesSplit(
        numericAmount,
        participants.map((p) => p.shares)
      );
    }
    return null;
  }, [splitMode, numericAmount, participants]);

  const effectivePeople = splitMode === 'equal' ? people : participants.length;
  const perPerson = numericAmount > 0 ? Math.round(numericAmount / effectivePeople) : 0;
  const safeHostIdx = Math.min(hostIndex, Math.max(0, participants.length - 1));
  const yourShare =
    splitMode === 'equal' || !unevenResult
      ? perPerson
      : (unevenResult.amounts[safeHostIdx] ?? 0);
  const owedByOthers =
    splitMode === 'equal' || !unevenResult
      ? perPerson * (people - 1)
      : unevenResult.amounts.reduce(
          (sum, amt, idx) => (idx === safeHostIdx ? sum : sum + amt),
          0
        );
  const hasRounding =
    splitMode === 'equal' && numericAmount > 0 && perPerson * people !== numericAmount;

  const persistHostDetails = () => {
    const nextName = hostName;
    const nextBank = bankName.trim().slice(0, 40);
    const nextRaast = raastId;
    if (
      nextName === hostProfile.name &&
      nextBank === (hostProfile.bankName ?? '') &&
      nextRaast === hostProfile.raastId
    ) {
      return;
    }
    onUpdateHostProfile({
      ...hostProfile,
      name: nextName,
      ...(nextBank ? {bankName: nextBank} : {bankName: undefined}),
      raastId: nextRaast,
    });
  };

  const handleHostNameChange = (value: string) => {
    setHostName(value);
    if (error) setError(null);
  };

  const handleBankNameChange = (value: string) => {
    setBankName(value);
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

  const handleSwitchMode = (nextMode: SplitMode) => {
    setError(null);
    setFunNote(null);
    if (nextMode === 'equal') {
      setPeople(Math.max(2, participants.length));
      setSplitMode('equal');
      return;
    }

    // Seed participants from current people count when leaving equal mode
    if (splitMode === 'equal') {
      const targetCount = Math.max(2, Math.min(MAX_UNEVEN_PEOPLE, people));
      const hostFirst = hostName.trim().split(/\s+/)[0] || 'You';
      setParticipants(makeInitialDrafts(targetCount, hostFirst, numericAmount));
      setHostIndex(0);
    } else if (nextMode === 'exact' && numericAmount > 0 && unevenResult) {
      // Carry calculated shares straight into Exact inputs
      setParticipants((prev) =>
        prev.map((p, idx) => ({
          ...p,
          exactInput: String(unevenResult.amounts[idx] ?? 0),
        }))
      );
    } else if (nextMode === 'percent') {
      const eq = makeDefaultPercents(participants.length);
      setParticipants((prev) =>
        prev.map((p, idx) => ({...p, percentInput: String(eq[idx])}))
      );
    }
    setSplitMode(nextMode);
  };

  const handleAddParticipant = () => {
    if (participants.length >= MAX_UNEVEN_PEOPLE) return;
    setFunNote(null);
    setError(null);
    const nextCount = participants.length + 1;
    const eqPct = makeDefaultPercents(nextCount);
    setParticipants((prev) => [
      ...prev.map((p, idx) => ({
        ...p,
        percentInput: splitMode === 'percent' ? String(eqPct[idx]) : p.percentInput,
      })),
      {
        id: Date.now() + Math.floor(Math.random() * 1000),
        name: `Friend ${nextCount}`,
        exactInput: '0',
        percentInput: String(eqPct[nextCount - 1]),
        shares: 1,
      },
    ]);
  };

  const handleRemoveParticipant = (idx: number) => {
    if (participants.length <= 2) return;
    setFunNote(null);
    setError(null);
    const nextList = participants.filter((_, i) => i !== idx);
    if (splitMode === 'percent') {
      const eqPct = makeDefaultPercents(nextList.length);
      setParticipants(nextList.map((p, i) => ({...p, percentInput: String(eqPct[i])})));
    } else {
      setParticipants(nextList);
    }
    if (hostIndex === idx) {
      setHostIndex(0);
    } else if (hostIndex > idx) {
      setHostIndex((h) => Math.max(0, h - 1));
    }
  };

  const handleParticipantChange = (idx: number, patch: Partial<ParticipantDraft>) => {
    setFunNote(null);
    if (error) setError(null);
    setParticipants((prev) => prev.map((p, i) => (i === idx ? {...p, ...patch} : p)));
  };

  const handleResetEven = () => {
    setError(null);
    setFunNote(null);
    const eqAmounts =
      numericAmount > 0
        ? distributeByWeights(numericAmount, Array(participants.length).fill(1))
        : participants.map(() => 0);
    const eqPct = makeDefaultPercents(participants.length);
    setParticipants((prev) =>
      prev.map((p, idx) => ({
        ...p,
        exactInput: numericAmount > 0 ? String(eqAmounts[idx]) : '',
        percentInput: String(eqPct[idx]),
        shares: 1,
      }))
    );
  };

  const handleAutoFillRemaining = () => {
    if (splitMode !== 'exact' || !unevenResult || numericAmount <= 0) return;
    setError(null);
    const diff = unevenResult.diff;
    if (diff === 0) return;
    // Apply remaining delta to the first empty row, else last non-host row
    const emptyIdx = participants.findIndex((p) => parseDraftNum(p.exactInput) === 0);
    const targetIdx =
      emptyIdx >= 0
        ? emptyIdx
        : participants.findIndex((_, i) => i !== safeHostIdx);
    const idx = targetIdx >= 0 ? targetIdx : 0;
    const nextVal = Math.max(0, parseDraftNum(participants[idx].exactInput) + diff);
    handleParticipantChange(idx, {exactInput: String(Math.round(nextVal))});
  };

  const handleHostHalf = () => {
    const pcts = makeHostHalfPercents(participants.length, safeHostIdx);
    setFunNote(null);
    setError(null);
    setParticipants((prev) =>
      prev.map((p, idx) => ({...p, percentInput: String(pcts[idx])}))
    );
  };

  const handleShuffleWeights = () => {
    const weights = spinRouletteWeights(participants.length);
    setError(null);
    setSplitMode('shares');
    setParticipants((prev) =>
      prev.map((p, idx) => ({...p, shares: weights[idx]}))
    );
    setFunNote('Roulette weights spun! Tap Even anytime to reset.');
  };

  const handleWhoTreats = () => {
    if (numericAmount <= 0) {
      setError('Drop in the bill total first to spin.');
      return;
    }
    const chosenIdx = Math.floor(Math.random() * participants.length);
    const chosenName = participants[chosenIdx].name.trim() || `Friend ${chosenIdx + 1}`;
    setError(null);
    setSplitMode('exact');
    setParticipants((prev) =>
      prev.map((p, idx) => ({
        ...p,
        exactInput: idx === chosenIdx ? String(numericAmount) : '0',
      }))
    );
    setFunNote(`${chosenName} treats the whole tab! Tap Even to undo.`);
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

    if (splitMode !== 'equal' && unevenResult) {
      if (splitMode === 'exact' && !unevenResult.isBalanced) {
        setError(
          unevenResult.diff > 0
            ? `${formatCurrency(unevenResult.diff, currency)} still left to assign.`
            : `${formatCurrency(Math.abs(unevenResult.diff), currency)} over the bill total.`
        );
        return;
      }
      if (splitMode === 'percent' && !unevenResult.isBalanced) {
        setError(`Percentages must add up to 100% (now ${unevenResult.percentSum ?? 0}%).`);
        return;
      }
      if (splitMode === 'shares' && !unevenResult.isBalanced) {
        setError('Give at least one person a share above 0.');
        return;
      }
    }

    const trimmedBank = bankName.trim().slice(0, 40);
    const trimmedRaast = raastId.trim().slice(0, 64);

    onUpdateHostProfile({
      ...hostProfile,
      name: trimmedHost,
      ...(trimmedBank ? {bankName: trimmedBank} : {bankName: undefined}),
      raastId: trimmedRaast,
    });

    const isUneven = splitMode !== 'equal' && unevenResult !== null;
    const weights =
      splitMode === 'percent'
        ? participants.map((p) => parseDraftNum(p.percentInput))
        : splitMode === 'shares'
          ? participants.map((p) => p.shares)
          : undefined;
    const sp = isUneven
      ? buildParticipantsPayload(
          participants.map((p) => p.name),
          unevenResult.amounts,
          safeHostIdx,
          splitMode,
          weights
        )
      : undefined;
    const nonHostShares = sp ? sp.filter((p) => !p.host && p.v > 0) : [];
    const fallbackShare = isUneven
      ? Math.max(
          0,
          nonHostShares.length > 0
            ? Math.round(
                nonHostShares.reduce((sum, p) => sum + p.v, 0) / nonHostShares.length
              )
            : Math.round(numericAmount / effectivePeople)
        )
      : Math.max(1, perPerson);

    const cleanedApproval = filterCodeByMode(approvalCode, approvalMode);
    if (cleanedApproval.length > 0 && cleanedApproval.length < 4) {
      setShowApprovalCode(true);
      setError('Approval code needs at least 4 characters.');
      return;
    }

    const trimmedSpot = spotName.trim().slice(0, 60);
    const newId = generateTabId();
    const settleSecret =
      cleanedApproval.length >= 4
        ? cleanedApproval
        : generateApprovalCode(approvalMode);
    const hc = computeHostCommitment(settleSecret, newId);

    const newTab: SplitzoTab = {
      id: newId,
      t: trimmedTitle.slice(0, 80),
      a: numericAmount,
      p: effectivePeople,
      s: fallbackShare,
      c: currency,
      k: category,
      ...(isUneven && sp ? {m: splitMode, sp} : {}),
      ...(trimmedBank ? {b: trimmedBank} : {}),
      ...(trimmedRaast ? {r: trimmedRaast} : {}),
      ...(trimmedSpot ? {pn: trimmedSpot, place: {name: trimmedSpot}} : {}),
      hc,
      settleSecret,
      recipients: buildInitialRecipients({
        p: effectivePeople,
        s: fallbackShare,
        ...(isUneven && sp ? {sp} : {}),
      }),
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
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-zinc-600 transition-all hover:bg-zinc-200/70 hover:text-zinc-950 active:scale-95 dark:text-zinc-300 dark:hover:bg-white/[0.06] dark:hover:text-zinc-50 lg:hidden"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 lg:text-4xl">
              New split
            </h1>
            <p className="text-[11px] leading-snug text-zinc-500 dark:text-zinc-400 sm:text-sm">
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
        className="mt-4 grid grid-cols-1 gap-3.5 sm:mt-6 sm:gap-5 lg:mt-8 lg:grid-cols-12 lg:items-start lg:gap-8"
      >
        <div className="space-y-3 sm:space-y-4 lg:col-span-7">
          {/* Amount + Currency selector */}
          <div className="relative z-20 rounded-3xl border border-zinc-200 bg-white/90 p-4 shadow-sm backdrop-blur-xl dark:border-white/10 dark:bg-[#111113]/90 dark:shadow-none sm:p-6">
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
              <label
                htmlFor="bill-title"
                className="block text-xs font-semibold tracking-tight text-zinc-500 dark:text-zinc-400"
              >
                What&apos;s it for?
              </label>
              <div className="mt-2 flex min-h-[48px] items-center gap-2 rounded-2xl border border-zinc-200 bg-zinc-50 pl-2.5 pr-3.5 transition-colors focus-within:border-violet-400 dark:border-white/10 dark:bg-[#09090B]/80 dark:focus-within:border-violet-400/60">
                <span
                  aria-hidden="true"
                  title={getCategoryMeta(category).label}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white text-base shadow-sm dark:bg-white/[0.06] dark:shadow-none"
                >
                  {getCategoryMeta(category).emoji}
                </span>
                <input
                  id="bill-title"
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Dinner at Cheezious"
                  maxLength={80}
                  autoComplete="off"
                  className="min-w-0 flex-1 bg-transparent py-2.5 text-base text-zinc-950 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-50 dark:placeholder:text-zinc-600"
                />
                {title.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setTitle('');
                      setCategoryLocked(false);
                      setCategory(detectCategory('', spotName.trim() || undefined));
                    }}
                    aria-label="Clear title"
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-zinc-200/70 hover:text-zinc-700 dark:hover:bg-white/10 dark:hover:text-zinc-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="mt-2.5 flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:mt-3 sm:gap-2">
                {TITLE_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setTitle(preset);
                      setCategoryLocked(false);
                      setCategory(detectCategory(preset));
                      if (error) setError(null);
                    }}
                    className={`min-h-[30px] shrink-0 rounded-full border px-3 py-1 text-[11px] font-semibold tracking-tight transition-all active:scale-95 whitespace-nowrap sm:min-h-[34px] sm:px-3.5 sm:text-xs ${
                      title === preset
                        ? 'border-violet-400/50 bg-violet-500/15 text-violet-700 dark:border-violet-400/45 dark:bg-violet-500/20 dark:text-violet-100'
                        : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:border-zinc-300 hover:text-zinc-950 dark:border-white/10 dark:bg-white/[0.03] dark:text-zinc-400 dark:hover:border-white/20 dark:hover:text-zinc-100'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <div className="mt-3 border-t border-zinc-200/70 pt-3 dark:border-white/[0.07]">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold tracking-tight text-zinc-500 dark:text-zinc-400">
                    Category
                  </span>
                  <button
                    type="button"
                    aria-pressed={!categoryLocked}
                    onClick={() => {
                      if (!categoryLocked) {
                        setCategoryLocked(true);
                        setCategory('other');
                      } else {
                        setCategoryLocked(false);
                        setCategory(detectCategory(title, spotName.trim() || undefined));
                      }
                    }}
                    title={
                      !categoryLocked
                        ? 'Auto is on. Tap to switch to Other'
                        : 'Tap to turn Auto back on'
                    }
                    className={`inline-flex min-h-[26px] shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-all active:scale-95 ${
                      categoryLocked && category === 'other'
                        ? 'border-violet-500 bg-[#8B5CF6] text-white shadow-sm'
                        : !categoryLocked
                          ? 'border-violet-400/50 bg-violet-500/15 text-violet-700 dark:border-violet-400/45 dark:bg-violet-500/20 dark:text-violet-200'
                          : 'border-zinc-200 bg-zinc-100 text-zinc-600 hover:border-violet-400/50 hover:text-violet-700 dark:border-white/10 dark:bg-white/[0.06] dark:text-zinc-300 dark:hover:text-violet-200'
                    }`}
                  >
                    <span aria-hidden="true" className="text-[11px] leading-none">
                      ✨
                    </span>
                    <span>
                      {categoryLocked && category === 'other' ? 'Other' : 'Auto'}
                    </span>
                  </button>
                </div>
                <div
                  className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
                  role="radiogroup"
                  aria-label="Bill category"
                >
                  {TAB_CATEGORIES.filter((cat) => cat.id !== 'other').map((cat) => {
                    const isSelected = category === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => {
                          if (isSelected) {
                            setCategory('other');
                            setCategoryLocked(true);
                          } else {
                            setCategory(cat.id);
                            setCategoryLocked(true);
                          }
                        }}
                        className={`inline-flex min-h-[28px] shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-all active:scale-95 sm:min-h-[30px] ${
                          isSelected
                            ? 'border-violet-500 bg-[#8B5CF6] text-white shadow-sm'
                            : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:border-violet-400/50 hover:text-zinc-950 dark:border-white/10 dark:bg-white/[0.03] dark:text-zinc-300 dark:hover:border-violet-400/40'
                        }`}
                      >
                        <span aria-hidden="true" className="text-xs leading-none">
                          {cat.emoji}
                        </span>
                        <span>{cat.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-3 border-t border-zinc-200/70 pt-3 dark:border-white/[0.07]">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="bill-spot"
                    className="text-[11px] font-semibold tracking-tight text-zinc-500 dark:text-zinc-400"
                  >
                    Spot
                  </label>
                  <span className="text-[10px] text-zinc-400 dark:text-zinc-600">
                    Optional
                  </span>
                </div>
                <div className="flex min-h-[44px] items-center gap-2 rounded-2xl border border-zinc-200 bg-zinc-50 px-3 transition-colors focus-within:border-violet-400 dark:border-white/10 dark:bg-[#09090B]/80 dark:focus-within:border-violet-400/60">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-zinc-400 dark:text-zinc-500" />
                  <input
                    id="bill-spot"
                    type="text"
                    value={spotName}
                    onChange={(e) => setSpotName(e.target.value)}
                    placeholder="e.g., Cheezious Johar Town"
                    maxLength={60}
                    autoComplete="off"
                    className="min-w-0 flex-1 bg-transparent py-2 text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-50 dark:placeholder:text-zinc-600"
                  />
                  {spotName.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSpotName('')}
                      aria-label="Clear spot"
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-zinc-200/70 hover:text-zinc-700 dark:hover:bg-white/10 dark:hover:text-zinc-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Split mode & people */}
          <div className="relative z-10 rounded-3xl border border-zinc-200 bg-white/90 p-4 shadow-sm backdrop-blur-xl dark:border-white/10 dark:bg-[#111113]/90 dark:shadow-none sm:p-6">
            <div className="flex flex-nowrap items-center justify-between gap-2">
              <span className="shrink-0 text-xs font-semibold tracking-tight text-zinc-500 dark:text-zinc-400">
                Split mode
              </span>
              <div
                role="tablist"
                aria-label="Split mode"
                className="grid shrink-0 grid-cols-4 gap-0.5 rounded-full border border-zinc-200 bg-zinc-100 p-0.5 dark:border-white/10 dark:bg-[#09090B]/80 sm:gap-1 sm:p-1"
              >
                {SPLIT_MODE_OPTIONS.map((opt) => {
                  const active = splitMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => handleSwitchMode(opt.id)}
                      className={`min-h-[28px] rounded-full px-2 py-0.5 text-[11px] font-semibold tracking-tight transition-all active:scale-95 whitespace-nowrap sm:min-h-[30px] sm:px-3 sm:py-1 sm:text-xs ${
                        active
                          ? 'bg-violet-600 text-white shadow-sm'
                          : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {splitMode === 'equal' ? (
              <div className="mt-4 border-t border-zinc-200/80 pt-4 dark:border-white/[0.08]">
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

                <div className="mt-3 flex items-center gap-1.5 sm:mt-4 sm:gap-2">
                  {PEOPLE_PRESETS.map((count) => (
                    <button
                      key={count}
                      type="button"
                      onClick={() => setPeople(count)}
                      className={`min-h-[34px] flex-1 rounded-full border font-mono text-xs font-semibold tabular-nums transition-all active:scale-95 sm:min-h-[38px] ${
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
            ) : (
              <div className="mt-3 space-y-2.5 border-t border-zinc-200/80 pt-3 dark:border-white/[0.08] sm:mt-4 sm:space-y-3 sm:pt-4">
                {/* Quick helpers: single compact row */}
                <div className="flex flex-nowrap items-center gap-1 overflow-x-auto no-scrollbar sm:gap-1.5">
                  <button
                    type="button"
                    onClick={handleResetEven}
                    className="inline-flex min-h-[28px] shrink-0 items-center whitespace-nowrap rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-semibold text-zinc-700 transition-all hover:border-violet-400/50 hover:text-violet-700 active:scale-95 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:text-violet-200 sm:min-h-[30px] sm:px-2.5"
                  >
                    Even
                  </button>
                  {splitMode === 'percent' && (
                    <button
                      type="button"
                      onClick={handleHostHalf}
                      className="inline-flex min-h-[28px] shrink-0 items-center whitespace-nowrap rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-semibold text-zinc-700 transition-all hover:border-violet-400/50 hover:text-violet-700 active:scale-95 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:text-violet-200 sm:min-h-[30px] sm:px-2.5"
                    >
                      Host 50%
                    </button>
                  )}
                  {splitMode === 'exact' && unevenResult && unevenResult.diff !== 0 && numericAmount > 0 && (
                    <button
                      type="button"
                      onClick={handleAutoFillRemaining}
                      className="inline-flex min-h-[28px] shrink-0 items-center whitespace-nowrap rounded-full border border-violet-400/40 bg-violet-500/12 px-2 py-0.5 text-[11px] font-semibold text-violet-700 transition-all hover:bg-violet-500/20 active:scale-95 dark:border-violet-400/35 dark:text-violet-200 sm:min-h-[30px] sm:px-2.5"
                    >
                      Auto-fill
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleShuffleWeights}
                    className="inline-flex min-h-[28px] shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 transition-all hover:bg-emerald-500/20 active:scale-95 dark:border-emerald-400/25 dark:text-emerald-300 sm:min-h-[30px] sm:px-2.5"
                  >
                    <Dices className="h-3 w-3 shrink-0" />
                    <span>Shuffle</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleWhoTreats}
                    className="inline-flex min-h-[28px] shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-700 transition-all hover:bg-amber-500/20 active:scale-95 dark:border-amber-400/25 dark:text-amber-300 sm:min-h-[30px] sm:px-2.5"
                  >
                    <Sparkles className="h-3 w-3 shrink-0" />
                    <span>Who treats?</span>
                  </button>
                </div>

                {funNote && (
                  <p className="rounded-xl border border-violet-300/50 bg-violet-50 px-3 py-1.5 text-[11px] font-medium text-violet-800 dark:border-violet-400/25 dark:bg-violet-500/10 dark:text-violet-200">
                    {funNote}
                  </p>
                )}

                {/* Participant rows */}
                <ul className="space-y-1.5 sm:space-y-2">
                  {participants.map((person, idx) => {
                    const isHost = idx === safeHostIdx;
                    const calcAmount = unevenResult?.amounts[idx] ?? 0;

                    return (
                      <li
                        key={person.id}
                        className="flex flex-nowrap items-center gap-1.5 rounded-2xl border border-zinc-200 bg-zinc-50 px-2 py-1.5 dark:border-white/[0.08] dark:bg-[#09090B]/70 sm:gap-2 sm:px-2.5 sm:py-2"
                      >
                        <button
                          type="button"
                          onClick={() => setHostIndex(idx)}
                          title={isHost ? 'Paid the bill' : 'Tap to mark as payer'}
                          aria-label={isHost ? `${person.name} paid the bill` : `Mark ${person.name} as payer`}
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-all active:scale-90 sm:h-7 sm:w-7 ${
                            isHost
                              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:border-emerald-400/40 dark:text-emerald-300'
                              : 'border-zinc-200 bg-white text-zinc-400 hover:text-zinc-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-500 dark:hover:text-zinc-200'
                          }`}
                        >
                          <Crown className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                        </button>

                        <input
                          type="text"
                          value={person.name}
                          onChange={(e) => handleParticipantChange(idx, {name: e.target.value})}
                          maxLength={20}
                          aria-label={`Person ${idx + 1} name`}
                          placeholder={`Friend ${idx + 1}`}
                          className="min-w-0 flex-1 bg-transparent text-xs font-semibold text-zinc-900 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-100 dark:placeholder:text-zinc-600 sm:text-sm"
                        />

                        {splitMode === 'exact' && (
                          <div className="flex shrink-0 items-center gap-0.5 rounded-xl border border-zinc-200 bg-white px-2 py-1 dark:border-white/10 dark:bg-[#111113] sm:gap-1">
                            <span className="font-mono text-[10px] text-zinc-400 sm:text-[11px]">
                              {activeCurrency.symbol}
                            </span>
                            <input
                              type="text"
                              inputMode="numeric"
                              value={person.exactInput}
                              onChange={(e) =>
                                handleParticipantChange(idx, {
                                  exactInput: e.target.value.replace(/[^0-9.,]/g, ''),
                                })
                              }
                              aria-label={`${person.name} exact amount`}
                              placeholder="0"
                              className="w-[58px] bg-transparent text-right font-mono text-xs font-semibold text-zinc-950 tabular-nums focus:outline-none dark:text-zinc-50 sm:w-[82px]"
                            />
                          </div>
                        )}

                        {splitMode === 'percent' && (
                          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
                            <span className="font-mono text-[10px] text-zinc-500 tabular-nums dark:text-zinc-400 sm:text-[11px]">
                              {formatCurrency(calcAmount, currency)}
                            </span>
                            <div className="flex items-center gap-0.5 rounded-xl border border-zinc-200 bg-white px-1.5 py-1 dark:border-white/10 dark:bg-[#111113] sm:px-2">
                              <input
                                type="text"
                                inputMode="decimal"
                                value={person.percentInput}
                                onChange={(e) =>
                                  handleParticipantChange(idx, {
                                    percentInput: e.target.value.replace(/[^0-9.]/g, ''),
                                  })
                                }
                                aria-label={`${person.name} percent`}
                                placeholder="0"
                                className="w-[34px] bg-transparent text-right font-mono text-xs font-semibold text-zinc-950 tabular-nums focus:outline-none dark:text-zinc-50 sm:w-[42px]"
                              />
                              <span className="font-mono text-[10px] text-zinc-400 sm:text-[11px]">%</span>
                            </div>
                          </div>
                        )}

                        {splitMode === 'shares' && (
                          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
                            <span className="font-mono text-[10px] text-zinc-500 tabular-nums dark:text-zinc-400 sm:text-[11px]">
                              {formatCurrency(calcAmount, currency)}
                            </span>
                            <div className="flex items-center gap-0.5 rounded-full border border-zinc-200 bg-white p-0.5 dark:border-white/10 dark:bg-[#111113] sm:gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  handleParticipantChange(idx, {
                                    shares: Math.max(0, Math.round((person.shares - 0.5) * 10) / 10),
                                  })
                                }
                                aria-label={`Decrease ${person.name} share`}
                                className="flex h-6 w-6 items-center justify-center rounded-full text-zinc-600 hover:bg-zinc-100 active:scale-90 dark:text-zinc-300 dark:hover:bg-white/10"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <span className="min-w-[2.6ch] text-center font-mono text-[11px] font-bold text-violet-700 tabular-nums dark:text-violet-300 sm:min-w-[3ch]">
                                {person.shares}x
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleParticipantChange(idx, {
                                    shares: Math.min(10, Math.round((person.shares + 0.5) * 10) / 10),
                                  })
                                }
                                aria-label={`Increase ${person.name} share`}
                                className="flex h-6 w-6 items-center justify-center rounded-full text-zinc-600 hover:bg-zinc-100 active:scale-90 dark:text-zinc-300 dark:hover:bg-white/10"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        )}

                        {participants.length > 2 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveParticipant(idx)}
                            aria-label={`Remove ${person.name}`}
                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-rose-500/10 hover:text-rose-600 dark:text-zinc-500 dark:hover:text-rose-400 sm:h-7 sm:w-7"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>

                <div className="flex flex-nowrap items-center justify-between gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={handleAddParticipant}
                    disabled={participants.length >= MAX_UNEVEN_PEOPLE}
                    className="inline-flex min-h-[32px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-zinc-200 bg-white px-3 py-1 text-[11px] font-semibold text-zinc-700 transition-all hover:border-violet-400/50 hover:text-violet-700 active:scale-95 disabled:opacity-40 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:text-violet-200 sm:min-h-[34px] sm:text-xs"
                  >
                    <UserPlus className="h-3.5 w-3.5 shrink-0" />
                    <span>Add person</span>
                  </button>

                  {unevenResult && (
                    <span
                      className={`font-mono text-[11px] font-semibold tabular-nums ${
                        unevenResult.isBalanced
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {splitMode === 'exact' && numericAmount > 0 && (
                        unevenResult.diff === 0
                          ? 'Matched 100%'
                          : unevenResult.diff > 0
                            ? `${formatCurrency(unevenResult.diff, currency)} left`
                            : `${formatCurrency(Math.abs(unevenResult.diff), currency)} over`
                      )}
                      {splitMode === 'percent' && (
                        unevenResult.isBalanced
                          ? '100% matched'
                          : `${unevenResult.percentSum ?? 0}% / 100%`
                      )}
                      {splitMode === 'shares' && (
                        numericAmount > 0
                          ? `${participants.reduce((s, p) => s + p.shares, 0)}x total`
                          : 'Add total above'
                      )}
                    </span>
                  )}
                </div>

                <p className="text-[10px] text-zinc-400 dark:text-zinc-500">
                  Crown marks who paid the bill. Tap any crown to switch.
                </p>
              </div>
            )}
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
                    {[bankName.trim(), raastId.trim()].filter(Boolean).join(' · ') ||
                      'Name, bank & payment ID'}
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
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="bank-name"
                      className="text-xs font-semibold tracking-tight text-zinc-500 dark:text-zinc-400"
                    >
                      Bank / wallet name
                    </label>
                    <span className="text-[11px] text-zinc-400 dark:text-zinc-600">
                      Optional
                    </span>
                  </div>
                  <input
                    id="bank-name"
                    type="text"
                    list="splitzo-bank-list"
                    value={bankName}
                    onChange={(e) => handleBankNameChange(e.target.value)}
                    onBlur={persistHostDetails}
                    placeholder="Meezan Bank, SadaPay, HBL..."
                    maxLength={40}
                    autoComplete="organization"
                    className="mt-1.5 min-h-[46px] w-full rounded-2xl border border-zinc-200 bg-zinc-50 px-4 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-violet-400 focus:outline-none dark:border-white/10 dark:bg-[#09090B]/80 dark:text-zinc-50 dark:placeholder:text-zinc-600 dark:focus:border-violet-400/60"
                  />
                  <datalist id="splitzo-bank-list">
                    {BANK_PRESETS.map((bank) => (
                      <option key={bank} value={bank} />
                    ))}
                  </datalist>
                  <div className="mt-2 flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    {BANK_PRESETS.slice(0, 6).map((bank) => {
                      const active = bankName.trim().toLowerCase() === bank.toLowerCase();
                      return (
                        <button
                          key={bank}
                          type="button"
                          onClick={() => {
                            const nextVal = active ? '' : bank;
                            setBankName(nextVal);
                            onUpdateHostProfile({
                              ...hostProfile,
                              name: hostName,
                              ...(nextVal ? {bankName: nextVal} : {bankName: undefined}),
                              raastId,
                            });
                          }}
                          className={`min-h-[26px] shrink-0 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-all active:scale-95 ${
                            active
                              ? 'border-violet-400/50 bg-violet-500/15 text-violet-700 dark:border-violet-400/45 dark:bg-violet-500/20 dark:text-violet-200'
                              : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:border-violet-400/40 hover:text-zinc-950 dark:border-white/10 dark:bg-white/[0.03] dark:text-zinc-400 dark:hover:text-zinc-100'
                          }`}
                        >
                          {bank}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="raast-id"
                      className="text-xs font-semibold tracking-tight text-zinc-500 dark:text-zinc-400"
                    >
                      IBAN / account / Raast ID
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
                    placeholder="PK00 MEZN 0000... or 0300-1234567"
                    maxLength={64}
                    className="mt-1.5 min-h-[46px] w-full rounded-2xl border border-zinc-200 bg-zinc-50 px-4 font-mono text-sm text-zinc-950 placeholder:font-sans placeholder:text-zinc-400 focus:border-violet-400 focus:outline-none dark:border-white/10 dark:bg-[#09090B]/80 dark:text-zinc-50 dark:placeholder:text-zinc-600 dark:focus:border-violet-400/60"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Custom approval code accordion */}
          <div className="overflow-hidden rounded-3xl border border-zinc-200 bg-white/90 shadow-sm backdrop-blur-xl dark:border-white/10 dark:bg-[#111113]/90 dark:shadow-none">
            <button
              type="button"
              onClick={() => setShowApprovalCode((prev) => !prev)}
              aria-expanded={showApprovalCode}
              className="flex min-h-[60px] w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-zinc-50 dark:hover:bg-white/[0.02]"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-zinc-100 text-zinc-600 dark:border-white/10 dark:bg-white/[0.05] dark:text-zinc-300">
                  <KeyRound className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                    Approval code
                  </p>
                  <p className="truncate font-mono text-xs text-zinc-500">
                    {approvalMode === 'numeric'
                      ? 'Numbers'
                      : approvalMode === 'alpha'
                        ? 'Letters'
                        : 'Mixed'}{' '}
                    · {formatApprovalCodeDisplay(approvalCode || 'AUTO')}
                  </p>
                </div>
              </div>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-violet-600 transition-transform dark:text-violet-300 ${
                  showApprovalCode ? 'rotate-180' : ''
                }`}
              />
            </button>

            {showApprovalCode && (
              <div className="space-y-3 border-t border-zinc-200/80 px-5 pb-5 pt-4 dark:border-white/[0.08]">
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      {id: 'numeric', label: '123 Numbers'},
                      {id: 'alpha', label: 'ABC Letters'},
                      {id: 'both', label: 'A1B Both'},
                    ] as const
                  ).map((opt) => {
                    const active = approvalMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setApprovalMode(opt.id);
                          setApprovalCode(generateApprovalCode(opt.id));
                          if (error) setError(null);
                        }}
                        className={`min-h-[32px] flex-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-all active:scale-95 ${
                          active
                            ? 'border-violet-500 bg-[#8B5CF6] text-white'
                            : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:border-violet-400/50 hover:text-zinc-950 dark:border-white/10 dark:bg-white/[0.03] dark:text-zinc-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    id="approval-code"
                    type="text"
                    inputMode={approvalMode === 'numeric' ? 'numeric' : 'text'}
                    autoCapitalize="characters"
                    autoCorrect="off"
                    spellCheck={false}
                    value={approvalCode}
                    onChange={(e) => {
                      setApprovalCode(filterCodeByMode(e.target.value, approvalMode));
                      if (error) setError(null);
                    }}
                    placeholder={
                      approvalMode === 'numeric'
                        ? 'e.g. 4829'
                        : approvalMode === 'alpha'
                          ? 'e.g. CHAI'
                          : 'e.g. OK74'
                    }
                    maxLength={12}
                    aria-label="Custom approval code"
                    className="min-h-[46px] min-w-0 flex-1 rounded-2xl border border-zinc-200 bg-zinc-50 px-4 font-mono text-base font-bold tracking-[0.18em] text-zinc-950 placeholder:text-sm placeholder:font-normal placeholder:tracking-normal placeholder:text-zinc-400 focus:border-violet-400 focus:outline-none dark:border-white/10 dark:bg-[#09090B]/80 dark:text-zinc-50 dark:placeholder:text-zinc-600"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setApprovalCode(generateApprovalCode(approvalMode));
                      if (error) setError(null);
                    }}
                    aria-label="Generate random approval code"
                    title="Generate new code"
                    className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-2xl border border-zinc-200 bg-zinc-50 text-zinc-600 transition-all hover:border-violet-400/50 hover:text-violet-600 active:scale-95 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:text-violet-300"
                  >
                    <RefreshCw className="h-4 w-4" />
                  </button>
                </div>

                <p className="text-[11px] leading-snug text-zinc-500 dark:text-zinc-400">
                  4 to 12 chars. Kept private until you approve a friend or settle the bill.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Live preview & CTA */}
        <div className="space-y-3 sm:space-y-4 lg:col-span-5 lg:sticky lg:top-8">
          <div className="rounded-3xl border border-violet-300/60 bg-white/95 p-4 shadow-sm backdrop-blur-xl dark:border-violet-400/25 dark:bg-[#111113]/90 dark:shadow-[0_0_40px_-20px_rgba(139,92,246,0.55)] sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold tracking-tight text-violet-600 dark:text-violet-300">
                {splitMode === 'equal' ? 'Each person pays' : 'Your share'}
              </span>
              <span className="font-mono text-[11px] text-zinc-500">
                {splitMode === 'equal' ? currency : `${splitMode.toUpperCase()} · ${currency}`}
              </span>
            </div>
            <p className="mt-2 font-mono text-4xl font-bold tracking-tight text-zinc-950 tabular-nums dark:text-zinc-50">
              {formatCurrency(yourShare, currency)}
            </p>
            <div className="mt-4 flex items-center justify-between border-t border-zinc-200/80 pt-4 text-xs dark:border-white/[0.08]">
              <span className="text-zinc-500 dark:text-zinc-400">
                You&apos;re owed ({effectivePeople - 1} others)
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
    </div>
  );
}
