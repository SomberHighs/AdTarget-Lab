import { SIGNAL_KEYS } from './constants';
import { nextRandom } from './random';
import type { HoldoutArmKey, HoldoutArmStats, HoldoutState, HoldoutStats, SignalKey } from './types';

export const DEFAULT_HOLDOUT_RATE = 0.1;
export const HOLDOUT_RATES = [0.05, 0.1, 0.2] as const;
const HOLDOUT_INITIAL_RNG_SEED = 0x9e3779b9;

function createEmptyArmStats(): HoldoutArmStats {
  return { impressions: 0, clicks: 0, conversions: 0, revenue: 0 };
}

export function createDefaultHoldoutState(): HoldoutState {
  const signals = {} as Record<SignalKey, HoldoutArmStats>;
  for (const key of SIGNAL_KEYS) signals[key] = createEmptyArmStats();
  return {
    rate: DEFAULT_HOLDOUT_RATE,
    rngState: HOLDOUT_INITIAL_RNG_SEED,
    stats: {
      requests: 0,
      unfilled: 0,
      holdout: createEmptyArmStats(),
      signals,
    },
  };
}

/**
 * Randomly assign one automatic request to the holdout.
 * This uses its own random stream so click, conversion, and player draws keep
 * the same sequence they had before the holdout was added.
 */
export function assignHoldout(holdout: HoldoutState): { holdout: boolean; rngState: number } {
  if (holdout.rate <= 0) return { holdout: false, rngState: holdout.rngState };
  if (holdout.rate >= 1) return { holdout: true, rngState: holdout.rngState };
  const draw = nextRandom(holdout.rngState);
  return { holdout: draw.value < holdout.rate, rngState: draw.seed };
}

export function recordHoldoutRequest(stats: HoldoutStats, filled: boolean): HoldoutStats {
  return {
    ...stats,
    requests: stats.requests + 1,
    unfilled: stats.unfilled + (filled ? 0 : 1),
  };
}

/** Add one delivered impression and its real outcome to a holdout arm. */
export function addArmOutcome(
  stats: HoldoutStats,
  arm: HoldoutArmKey,
  clicked: boolean,
  converted: boolean,
  revenue: number,
): HoldoutStats {
  const current = arm === 'holdout' ? stats.holdout : stats.signals[arm];
  const next: HoldoutArmStats = {
    impressions: current.impressions + 1,
    clicks: current.clicks + (clicked ? 1 : 0),
    conversions: current.conversions + (converted ? 1 : 0),
    revenue: current.revenue + revenue,
  };
  if (arm === 'holdout') return { ...stats, holdout: next };
  return { ...stats, signals: { ...stats.signals, [arm]: next } };
}
