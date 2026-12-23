import { describe, expect, it } from 'vitest';
import { ALL_SIGNALS, NO_SIGNALS } from './constants';
import { createCampaigns, createPlayers } from './data';
import { FEATURE_BLOCK, FEATURE_COUNT, FEATURE_DEFS, extractFeatures } from './features';
import type { Signals } from './types';

const players = createPlayers();
const campaigns = createCampaigns();
const maya = players.find((player) => player.id === 'maya')!;
const leo = players.find((player) => player.id === 'leo')!;
const fitfuel = campaigns.find((campaign) => campaign.id === 'fitfuel')!;

function nonzeroByBlock(x: number[]) {
  const blocks = { base: 0, contextual: 0, firstParty: 0, crossApp: 0 };
  for (let i = 0; i < x.length; i += 1) {
    if (x[i] !== 0) blocks[FEATURE_BLOCK[i]] += 1;
  }
  return blocks;
}

function only(key: keyof Signals): Signals {
  return { contextual: false, firstParty: false, crossApp: false, [key]: true };
}

describe('feature isolation', () => {
  it('keeps every feature vector at the model width', () => {
    expect(extractFeatures(maya, fitfuel, ALL_SIGNALS)).toHaveLength(FEATURE_COUNT);
    expect(FEATURE_DEFS).toHaveLength(FEATURE_COUNT);
  });

  it('uses only ad baseline features when all three signals are off', () => {
    const x = extractFeatures(maya, fitfuel, NO_SIGNALS);
    expect(nonzeroByBlock(x)).toEqual({ base: 2, contextual: 0, firstParty: 0, crossApp: 0 });
  });

  it('turns on the contextual block alone', () => {
    const x = extractFeatures(maya, fitfuel, only('contextual'));
    const blocks = nonzeroByBlock(x);
    expect(blocks.contextual).toBeGreaterThan(0);
    expect(blocks.firstParty).toBe(0);
    expect(blocks.crossApp).toBe(0);
  });

  it('turns on the first-party block alone', () => {
    const x = extractFeatures(maya, fitfuel, only('firstParty'));
    const blocks = nonzeroByBlock(x);
    expect(blocks.contextual).toBe(0);
    expect(blocks.firstParty).toBe(3);
    expect(blocks.crossApp).toBe(0);
  });

  it('turns on the cross-app block alone for a consented player', () => {
    const x = extractFeatures(maya, fitfuel, only('crossApp'));
    const blocks = nonzeroByBlock(x);
    expect(blocks.contextual).toBe(0);
    expect(blocks.firstParty).toBe(0);
    expect(blocks.crossApp).toBe(4);
  });

  it('never uses cross-app features without consent, even when the signal is on', () => {
    const x = extractFeatures(leo, fitfuel, only('crossApp'));
    expect(nonzeroByBlock(x).crossApp).toBe(0);
    const consented = extractFeatures({ ...leo, crossApp: { ...leo.crossApp, consented: true } }, fitfuel, only('crossApp'));
    // Leo has three partner segments but none overlap with FitFuel's segments.
    expect(nonzeroByBlock(consented).crossApp).toBe(3);
  });
});
