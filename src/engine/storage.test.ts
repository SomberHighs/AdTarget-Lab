import { afterEach, describe, expect, it, vi } from 'vitest';
import { STATE_VERSION } from './constants';
import { createDefaultHoldoutState } from './holdout';
import { createBaseState } from './lab';
import { clearSnapshot, loadSnapshot, saveSnapshot } from './storage';

const STORAGE_KEY = `adtarget-lab-state-v${STATE_VERSION}`;

function createStorage(): Storage {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => {
      items.set(key, value);
    },
    removeItem: (key: string) => {
      items.delete(key);
    },
  } as unknown as Storage;
}

const baseState = createBaseState();

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('saved lab state', () => {
  it('saves and restores the full lab state', () => {
    const storage = createStorage();
    vi.stubGlobal('window', { localStorage: storage });

    const state = {
      ...baseState,
      holdout: {
        ...baseState.holdout,
        rate: 0.2,
        stats: {
          ...baseState.holdout.stats,
          requests: 4,
          signals: {
            ...baseState.holdout.stats.signals,
            contextual: { impressions: 3, clicks: 1, conversions: 0, revenue: 0.02 },
          },
        },
      },
    };
    saveSnapshot(state);
    expect(loadSnapshot()).toEqual(state);
  });

  it('ignores a snapshot with a different version or a missing required field', () => {
    const storage = createStorage();
    vi.stubGlobal('window', { localStorage: storage });
    saveSnapshot(baseState);
    const saved = JSON.parse(storage.getItem(STORAGE_KEY)!) as Record<string, unknown>;

    storage.setItem(STORAGE_KEY, JSON.stringify({ ...saved, version: STATE_VERSION + 1 }));
    expect(loadSnapshot()).toBeNull();

    storage.setItem(STORAGE_KEY, JSON.stringify({ ...saved, weights: [1, 2, 3] }));
    expect(loadSnapshot()).toBeNull();

    storage.setItem(STORAGE_KEY, JSON.stringify({ ...saved, running: 'yes' }));
    expect(loadSnapshot()).toBeNull();

    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...saved, modelMeta: { ...(saved.modelMeta as object), trainedSignals: null } }),
    );
    expect(loadSnapshot()).toBeNull();
  });

  it('adds default holdout stats to an older snapshot and rejects malformed holdout data', () => {
    const storage = createStorage();
    vi.stubGlobal('window', { localStorage: storage });

    saveSnapshot(baseState);
    const saved = JSON.parse(storage.getItem(STORAGE_KEY)!) as Record<string, unknown>;
    delete saved.holdout;
    storage.setItem(STORAGE_KEY, JSON.stringify(saved));
    const loaded = loadSnapshot();
    expect(loaded).not.toBeNull();
    expect(loaded!.holdout).toEqual(createDefaultHoldoutState());

    storage.setItem(STORAGE_KEY, JSON.stringify({ ...saved, holdout: { rate: 'often' } }));
    expect(loadSnapshot()).toBeNull();

    const missingArm = {
      ...baseState.holdout,
      stats: {
        ...baseState.holdout.stats,
        signals: { contextual: baseState.holdout.stats.signals.contextual },
      },
    };
    storage.setItem(STORAGE_KEY, JSON.stringify({ ...saved, holdout: missingArm }));
    expect(loadSnapshot()).toBeNull();
  });

  it('clears the saved state on reset', () => {
    const storage = createStorage();
    vi.stubGlobal('window', { localStorage: storage });

    saveSnapshot(baseState);
    clearSnapshot();
    expect(storage.getItem(STORAGE_KEY)).toBeNull();
    expect(loadSnapshot()).toBeNull();
  });
});
