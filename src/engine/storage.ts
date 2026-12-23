import { SIGNAL_KEYS, STATE_VERSION } from './constants';
import { FEATURE_COUNT } from './features';
import { createDefaultHoldoutState } from './holdout';
import type { HoldoutState, LabState, Signals } from './types';

const STORAGE_KEY = `adtarget-lab-state-v${STATE_VERSION}`;

type StoredLabState = Omit<LabState, 'holdout'> & { holdout?: HoldoutState };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNonNegative(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0;
}

function isSignals(value: unknown): value is Signals {
  return (
    isRecord(value) &&
    typeof value.contextual === 'boolean' &&
    typeof value.firstParty === 'boolean' &&
    typeof value.crossApp === 'boolean'
  );
}

function isStudy(value: unknown): boolean {
  return (
    isRecord(value) &&
    Array.isArray(value.rows) &&
    isRecord(value.isolated) &&
    isRecord(value.incremental) &&
    isFiniteNumber(value.noneAuc) &&
    isFiniteNumber(value.fullAuc)
  );
}

function isArmStats(value: unknown): boolean {
  return (
    isRecord(value) &&
    isNonNegative(value.impressions) &&
    isNonNegative(value.clicks) &&
    isNonNegative(value.conversions) &&
    isNonNegative(value.revenue)
  );
}

function isHoldoutState(value: unknown): value is HoldoutState {
  if (!isRecord(value) || !isFiniteNumber(value.rate) || value.rate < 0 || value.rate > 1) return false;
  if (!isFiniteNumber(value.rngState)) return false;
  if (!isRecord(value.stats)) return false;
  const stats = value.stats;
  if (!isNonNegative(stats.requests) || !isNonNegative(stats.unfilled)) return false;
  if (!isArmStats(stats.holdout)) return false;
  const signals = stats.signals;
  if (!isRecord(signals)) return false;
  return SIGNAL_KEYS.every((key) => isArmStats(signals[key]));
}

function isStoredLabState(value: unknown): value is StoredLabState {
  if (!isRecord(value) || value.version !== STATE_VERSION || !isSignals(value.signals)) return false;
  if (!Array.isArray(value.players) || value.players.length === 0 || !value.players.every(isRecord)) return false;
  if (!Array.isArray(value.campaigns) || value.campaigns.length === 0 || !value.campaigns.every(isRecord)) {
    return false;
  }
  if (
    !Array.isArray(value.weights) ||
    value.weights.length !== FEATURE_COUNT ||
    !value.weights.every(isFiniteNumber)
  ) {
    return false;
  }
  if (
    !isRecord(value.modelMeta) ||
    !isSignals(value.modelMeta.trainedSignals) ||
    !isRecord(value.modelMeta.metrics) ||
    !isFiniteNumber(value.modelMeta.metrics.auc) ||
    !isFiniteNumber(value.modelMeta.metrics.logLoss) ||
    !Array.isArray(value.modelMeta.history)
  ) {
    return false;
  }
  if (!isRecord(value.totals)) return false;
  if (!Array.isArray(value.traffic) || !Array.isArray(value.events) || !Array.isArray(value.recentAuctions)) {
    return false;
  }
  if (!isRecord(value.playerLastAd)) return false;
  if (value.study !== null && !isStudy(value.study)) return false;
  if (value.holdout !== undefined && !isHoldoutState(value.holdout)) return false;
  if (
    !isFiniteNumber(value.rngState) ||
    typeof value.onlineLearning !== 'boolean' ||
    typeof value.running !== 'boolean' ||
    !isFiniteNumber(value.speed) ||
    value.speed <= 0 ||
    typeof value.selectedPlayerId !== 'string' ||
    !value.players.some((player) => player.id === value.selectedPlayerId)
  ) {
    return false;
  }
  return true;
}

export function saveSnapshot(state: LabState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage can be full or disabled; the lab still works in memory.
  }
}

export function loadSnapshot(): LabState | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isStoredLabState(parsed)) return null;
    // Snapshots saved before the live holdout feature get empty holdout stats.
    return { ...parsed, holdout: parsed.holdout ?? createDefaultHoldoutState() };
  } catch {
    return null;
  }
}

export function clearSnapshot(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore unavailable storage.
  }
}
