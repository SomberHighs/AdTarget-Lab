import { describe, expect, it } from 'vitest';
import { ALL_SIGNALS, NO_SIGNALS } from './constants';
import { createBaseState } from './lab';
import { completeGameAd, executeAdRequest, prepareGameAd, runWarmup } from './simulation';
import { aggregateSignalPerformance } from './selectors';

describe('live simulator', () => {
  it('runs an end-to-end request, logs it, and updates budgets and model state', () => {
    const base = createBaseState();
    const before = base.campaigns.reduce((sum, campaign) => sum + campaign.impressions, 0);
    const next = executeAdRequest(base, 'sofia', 1_000_000, 'manual');
    const winnerId = next.recentAuctions[0].winner?.campaignId;
    const winner = next.campaigns.find((campaign) => campaign.id === winnerId)!;

    expect(winner.impressions).toBe(1);
    expect(winner.spent).toBeGreaterThan(0);
    expect(next.totals.requests).toBe(1);
    expect(next.totals.impressions).toBe(1);
    expect(next.campaigns.reduce((sum, campaign) => sum + campaign.impressions, 0)).toBe(before + 1);
    expect(next.modelMeta.onlineUpdates).toBe(1);
    expect(next.playerLastAd.sofia.result.winner?.campaignId).toBe(winnerId);
    expect(next.events[0].campaignId).toBe(winnerId);
    expect(next.events[0].source).toBe('manual');
  });

  it('builds buckets and traffic totals during a warm start', () => {
    const base = createBaseState();
    const warmed = runWarmup(base, 2_000_000, 200, 60_000);
    expect(warmed.totals.requests).toBe(200);
    expect(warmed.totals.impressions).toBeGreaterThan(180);
    expect(warmed.traffic.length).toBeGreaterThan(5);
    expect(warmed.events.length).toBeLessThanOrEqual(70);

    const perf = aggregateSignalPerformance(warmed.campaigns, warmed.signals);
    expect(perf.reduce((sum, row) => sum + row.impressions, 0)).toBe(warmed.totals.impressions);
  });

  it('serves a Unity game ad without changing state, then records the game click', () => {
    const base = createBaseState();
    const { offer, pending } = prepareGameAd(base, 'sofia', 1_000_000, 'game-offer-1');

    expect(offer.offerId).toBe('game-offer-1');
    expect(offer.filled).toBe(true);
    expect(offer.playerId).toBe('sofia');
    expect(offer.ad?.headline).toBeTruthy();
    expect(offer.ad?.brand).toBeTruthy();
    expect(base.totals.requests).toBe(0);
    expect(base.recentAuctions).toHaveLength(0);

    const next = completeGameAd(base, pending, true);
    const winnerId = offer.ad?.campaignId;
    const winner = next.campaigns.find((campaign) => campaign.id === winnerId)!;

    expect(winner.impressions).toBe(1);
    expect(winner.clicks).toBe(1);
    expect(winner.spent).toBeGreaterThan(0);
    expect(next.recentAuctions[0].source).toBe('game');
    expect(next.recentAuctions[0].winner?.campaignId).toBe(winnerId);
    expect(next.events[0].source).toBe('game');
    expect(next.events[0].clicked).toBe(true);
    expect(next.playerLastAd.sofia.source).toBe('game');
    expect(next.playerLastAd.sofia.result.winner?.campaignId).toBe(winnerId);
    expect(next.totals.requests).toBe(1);
    expect(next.totals.impressions).toBe(1);
    expect(next.totals.clicks).toBe(1);
    expect(next.modelMeta.onlineUpdates).toBe(1);
    expect(next.holdout.stats.requests).toBe(0);
    expect(next.holdout.stats.holdout.impressions).toBe(0);
    expect(next.holdout.stats.signals.contextual.impressions).toBe(0);
    expect(next.holdout.stats.signals.firstParty.impressions).toBe(0);
    expect(next.holdout.stats.signals.crossApp.impressions).toBe(0);
  });

  it('records an unfilled game request when no campaign can bid', () => {
    const base = createBaseState();
    const paused = {
      ...base,
      campaigns: base.campaigns.map((campaign) => ({ ...campaign, status: 'paused' as const })),
    };
    const { offer, pending } = prepareGameAd(paused, 'maya', 2_000_000, 'game-offer-2');

    expect(offer.filled).toBe(false);
    expect(offer.ad).toBeNull();

    const next = completeGameAd(paused, pending, false);
    expect(next.totals.requests).toBe(1);
    expect(next.totals.unfilled).toBe(1);
    expect(next.totals.impressions).toBe(0);
    expect(next.events[0].filled).toBe(false);
    expect(next.events[0].source).toBe('game');
    expect(next.modelMeta.onlineUpdates).toBe(0);
    expect(next.weights).toEqual(paused.weights);
    expect(next.holdout.stats.requests).toBe(0);
  });

  it('withholds signals on a forced auto holdout and keeps manual requests out of the experiment', () => {
    const base = createBaseState();
    const forced = { ...base, holdout: { ...base.holdout, rate: 1 } };
    const next = executeAdRequest(forced, 'sofia', 1_000_000, 'auto');

    expect(next.recentAuctions[0].holdout).toBe(true);
    expect(next.recentAuctions[0].signals).toEqual(NO_SIGNALS);
    expect(next.recentAuctions[0].winner?.signal).toBe('broad');
    expect(next.events[0].holdout).toBe(true);
    expect(next.holdout.stats.requests).toBe(1);
    expect(next.holdout.stats.unfilled).toBe(0);
    expect(next.holdout.stats.holdout.impressions).toBe(1);
    expect(next.holdout.stats.holdout.clicks).toBe(next.totals.clicks);
    expect(next.holdout.stats.holdout.conversions).toBe(next.totals.conversions);
    expect(next.holdout.stats.holdout.revenue).toBeCloseTo(next.totals.revenue);
    expect(next.holdout.stats.signals.contextual.impressions).toBe(0);
    expect(next.holdout.stats.signals.firstParty.impressions).toBe(0);
    expect(next.holdout.stats.signals.crossApp.impressions).toBe(0);

    const manual = executeAdRequest(forced, 'sofia', 1_000_000, 'manual');
    expect(manual.recentAuctions[0].holdout).toBe(false);
    expect(manual.recentAuctions[0].signals).toEqual(ALL_SIGNALS);
    expect(manual.events[0].holdout).toBe(false);
    expect(manual.holdout.stats.requests).toBe(0);
    expect(manual.holdout.stats.holdout.impressions).toBe(0);

    const paused = {
      ...forced,
      campaigns: forced.campaigns.map((campaign) => ({ ...campaign, status: 'paused' as const })),
    };
    const unfilled = executeAdRequest(paused, 'sofia', 1_000_000, 'auto');
    expect(unfilled.totals.unfilled).toBe(1);
    expect(unfilled.recentAuctions[0].holdout).toBe(true);
    expect(unfilled.holdout.stats.requests).toBe(1);
    expect(unfilled.holdout.stats.unfilled).toBe(1);
    expect(unfilled.holdout.stats.holdout.impressions).toBe(0);
  });

  it('splits automatic traffic between the holdout and the signal arms', () => {
    const base = createBaseState();
    let next = { ...base, holdout: { ...base.holdout, rate: 0.1 } };
    for (let i = 0; i < 300; i += 1) {
      next = executeAdRequest(next, 'maya', 3_000_000 + i * 300, 'auto');
    }

    const stats = next.holdout.stats;
    expect(stats.requests).toBeGreaterThan(10);
    expect(stats.requests).toBeLessThan(70);
    expect(stats.holdout.impressions).toBe(stats.requests - stats.unfilled);
    const signalImpressions =
      stats.signals.contextual.impressions +
      stats.signals.firstParty.impressions +
      stats.signals.crossApp.impressions;
    expect(signalImpressions).toBeGreaterThan(0);
    expect(stats.holdout.impressions + signalImpressions).toBeLessThanOrEqual(next.totals.impressions);
  });
});
