import { describe, expect, it } from 'vitest';
import { buildAuction, evaluateEligibility } from './auction';
import { ALL_SIGNALS, NO_SIGNALS } from './constants';
import { FEATURE_COUNT } from './features';
import { createCampaigns, createPlayers } from './data';
import { toggleConsentState, createBaseState } from './lab';
import type { CampaignSignal, Signals } from './types';

const players = createPlayers();
const campaigns = createCampaigns();
const maya = players.find((player) => player.id === 'maya')!;
const leo = players.find((player) => player.id === 'leo')!;
const sofia = players.find((player) => player.id === 'sofia')!;
const zeroWeights = new Array<number>(FEATURE_COUNT).fill(0);

function auctionFor(player = maya, signals: Signals = ALL_SIGNALS) {
  return buildAuction(player, campaigns, signals, zeroWeights, { id: 'test', at: 0, source: 'manual' });
}

function candidateSignals(signals: Signals, player = maya): CampaignSignal[] {
  return [...new Set(auctionFor(player, signals).candidates.map((candidate) => candidate.signal))];
}

describe('auction eligibility gates', () => {
  it('lets broad campaigns bid on every request', () => {
    const result = auctionFor(maya, NO_SIGNALS);
    expect(result.candidates.every((candidate) => candidate.signal === 'broad')).toBe(true);
    expect(result.candidates).toHaveLength(3);
  });

  it('shows contextual campaigns only when contextual is enabled and the context matches', () => {
    const onlyContext = { ...NO_SIGNALS, contextual: true };
    const contextSignals = candidateSignals(onlyContext);
    expect(contextSignals).toContain('contextual');
    expect(contextSignals).not.toContain('firstParty');
    expect(contextSignals).not.toContain('crossApp');

    const fitfuel = campaigns.find((campaign) => campaign.id === 'fitfuel')!;
    expect(evaluateEligibility(fitfuel, sofia, onlyContext).eligible).toBe(true);
    expect(evaluateEligibility(fitfuel, maya, onlyContext).reason).toBe('no_context_match');
  });

  it('shows first-party campaigns only with the signal on and enough affinity', () => {
    const onlyFirstParty = { ...NO_SIGNALS, firstParty: true };
    const signals = candidateSignals(onlyFirstParty);
    expect(signals).toContain('firstParty');
    expect(signals).not.toContain('contextual');
    expect(signals).not.toContain('crossApp');

    const dailygrind = campaigns.find((campaign) => campaign.id === 'dailygrind')!;
    expect(evaluateEligibility(dailygrind, maya, onlyFirstParty).reason).toBe('below_affinity');
    expect(evaluateEligibility(dailygrind, sofia, onlyFirstParty).eligible).toBe(true);
  });

  it('requires both the cross-app signal and explicit consent', () => {
    const onlyCrossApp = { ...NO_SIGNALS, crossApp: true };
    const consentedSignals = candidateSignals(onlyCrossApp, maya);
    expect(consentedSignals).toContain('crossApp');
    expect(consentedSignals).not.toContain('contextual');
    expect(consentedSignals).not.toContain('firstParty');

    const leoResult = auctionFor(leo, onlyCrossApp);
    expect(leoResult.candidates.some((candidate) => candidate.signal === 'crossApp')).toBe(false);
    expect(leoResult.excluded.find((item) => item.campaignId === 'forgestack')?.reason).toBe('no_consent');
  });

  it('removes cross-app campaigns for a player who revokes consent', () => {
    const before = auctionFor(maya, ALL_SIGNALS);
    expect(before.candidates.some((candidate) => candidate.campaignId === 'forgestack')).toBe(true);

    const revoked = toggleConsentState({ players, campaigns } as ReturnType<typeof createBaseState>, 'maya');
    const revokedMaya = revoked.players.find((player) => player.id === 'maya')!;
    const after = auctionFor(revokedMaya, ALL_SIGNALS);
    expect(after.candidates.some((candidate) => candidate.campaignId === 'forgestack')).toBe(false);
    expect(after.excluded.find((item) => item.campaignId === 'forgestack')?.reason).toBe('no_consent');
  });

  it('reports a disabled signal before a targeting miss', () => {
    const fitfuel = campaigns.find((campaign) => campaign.id === 'fitfuel')!;
    expect(evaluateEligibility(fitfuel, sofia, NO_SIGNALS).reason).toBe('signal_off');
  });
});

describe('auction scoring', () => {
  it('sorts candidates by bid times predicted CTR and picks the top one', () => {
    const result = auctionFor(maya, ALL_SIGNALS);
    expect(result.candidates.length).toBeGreaterThan(1);
    for (let i = 1; i < result.candidates.length; i += 1) {
      expect(result.candidates[i - 1].score).toBeGreaterThanOrEqual(result.candidates[i].score);
    }
    expect(result.winner).toBe(result.candidates[0]);
    // With equal pCTR the highest CPM wins.
    expect(result.candidates[0].bidCpm).toBe(Math.max(...result.candidates.map((item) => item.bidCpm)));
  });

  it('skips campaigns whose budget cannot cover one more impression', () => {
    const pausedBudget = campaigns.map((campaign) =>
      campaign.id === 'orbitmobile' ? { ...campaign, spent: campaign.dailyBudget } : campaign,
    );
    const result = buildAuction(maya, pausedBudget, NO_SIGNALS, zeroWeights, { id: 'test', at: 0, source: 'manual' });
    expect(result.candidates.some((candidate) => candidate.campaignId === 'orbitmobile')).toBe(false);
    expect(result.excluded.find((item) => item.campaignId === 'orbitmobile')?.reason).toBe('budget');
  });
});
