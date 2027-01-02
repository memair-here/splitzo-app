import type {SplitMode, SplitParticipant} from '../types/tab';

export interface SplitComputation {
  amounts: number[];
  sum: number;
  diff: number;
  isBalanced: boolean;
  percentSum?: number;
}

/**
 * Largest-remainder rounding so weighted/percentage integer shares always sum EXACTLY to total.
 */
export function distributeByWeights(total: number, weights: number[]): number[] {
  const safeTotal = Math.max(0, Math.round(total));
  const count = weights.length;
  if (count === 0) return [];
  if (safeTotal === 0) return weights.map(() => 0);

  const sanitized = weights.map((w) => (Number.isFinite(w) && w > 0 ? w : 0));
  const weightSum = sanitized.reduce((acc, w) => acc + w, 0);

  if (weightSum <= 0) {
    const base = Math.floor(safeTotal / count);
    let remainder = safeTotal - base * count;
    return sanitized.map(() => {
      if (remainder > 0) {
        remainder -= 1;
        return base + 1;
      }
      return base;
    });
  }

  const exacts = sanitized.map((w) => (safeTotal * w) / weightSum);
  const floors = exacts.map((x) => Math.floor(x));
  let remainder = safeTotal - floors.reduce((acc, x) => acc + x, 0);

  const ranked = exacts
    .map((x, idx) => ({idx, frac: x - floors[idx]}))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < remainder; i += 1) {
    floors[ranked[i % ranked.length].idx] += 1;
  }

  return floors;
}

export function computeExactSplit(total: number, rawAmounts: number[]): SplitComputation {
  const safeTotal = Math.max(0, Math.round(total));
  const amounts = rawAmounts.map((v) =>
    Number.isFinite(v) && v > 0 ? Math.round(v) : 0
  );
  const sum = amounts.reduce((acc, v) => acc + v, 0);
  const diff = safeTotal - sum;
  return {
    amounts,
    sum,
    diff,
    isBalanced: safeTotal > 0 && diff === 0,
  };
}

export function computePercentSplit(total: number, rawPercents: number[]): SplitComputation {
  const safeTotal = Math.max(0, Math.round(total));
  const cleanPercents = rawPercents.map((p) =>
    Number.isFinite(p) && p > 0 ? p : 0
  );
  const percentSum = Math.round(cleanPercents.reduce((acc, p) => acc + p, 0) * 10) / 10;
  const amounts =
    percentSum > 0 ? distributeByWeights(safeTotal, cleanPercents) : cleanPercents.map(() => 0);
  const sum = amounts.reduce((acc, v) => acc + v, 0);
  const isBalanced = safeTotal > 0 && Math.abs(percentSum - 100) < 0.05;
  return {
    amounts,
    sum,
    diff: safeTotal - sum,
    percentSum,
    isBalanced,
  };
}

export function computeSharesSplit(total: number, rawShares: number[]): SplitComputation {
  const safeTotal = Math.max(0, Math.round(total));
  const cleanShares = rawShares.map((s) =>
    Number.isFinite(s) && s > 0 ? s : 0
  );
  const shareSum = cleanShares.reduce((acc, s) => acc + s, 0);
  const amounts =
    shareSum > 0 ? distributeByWeights(safeTotal, cleanShares) : cleanShares.map(() => 0);
  const sum = amounts.reduce((acc, v) => acc + v, 0);
  return {
    amounts,
    sum,
    diff: safeTotal - sum,
    isBalanced: safeTotal > 0 && shareSum > 0 && sum === safeTotal,
  };
}

export function makeDefaultPercents(count: number): number[] {
  if (count <= 0) return [];
  const base = Math.floor((1000 / count)) / 10;
  const result = Array.from({length: count}, () => base);
  const sumExceptLast = result.slice(0, -1).reduce((a, b) => a + b, 0);
  result[count - 1] = Math.round((100 - sumExceptLast) * 10) / 10;
  return result;
}

export function makeHostHalfPercents(count: number, hostIndex: number): number[] {
  if (count <= 1) return [100];
  if (count === 2) return [50, 50];
  const restCount = count - 1;
  const restBase = Math.floor(500 / restCount) / 10;
  const result = Array.from({length: count}, () => restBase);
  result[hostIndex] = 50;
  const sum = result.reduce((a, b) => a + b, 0);
  const adjustIdx = hostIndex === count - 1 ? 0 : count - 1;
  result[adjustIdx] = Math.round((result[adjustIdx] + (100 - sum)) * 10) / 10;
  return result;
}

export function spinRouletteWeights(count: number): number[] {
  const palette = [0.5, 1, 1, 1.5, 2, 2.5];
  const weights = Array.from(
    {length: count},
    () => palette[Math.floor(Math.random() * palette.length)]
  );
  // Guarantee uneven variety when possible
  if (count >= 2 && weights.every((w) => w === weights[0])) {
    weights[Math.floor(Math.random() * count)] = 2;
  }
  return weights;
}

export function buildParticipantsPayload(
  names: string[],
  amounts: number[],
  hostIndex: number,
  mode: SplitMode,
  weights?: number[]
): SplitParticipant[] {
  return names.map((rawName, idx) => {
    const cleanName = rawName.trim().slice(0, 20) || (idx === hostIndex ? 'Host' : `P${idx + 1}`);
    const entry: SplitParticipant = {
      n: cleanName,
      v: Math.max(0, Math.round(amounts[idx] ?? 0)),
    };
    if (idx === hostIndex) {
      entry.host = true;
    }
    if ((mode === 'percent' || mode === 'shares') && weights && Number.isFinite(weights[idx])) {
      entry.w = Math.round(weights[idx] * 10) / 10;
    }
    return entry;
  });
}

export function getSplitModeLabel(mode: SplitMode | undefined): string {
  switch (mode) {
    case 'exact':
      return 'Exact';
    case 'percent':
      return 'Percent';
    case 'shares':
      return 'Shares';
    default:
      return 'Equal';
  }
}
