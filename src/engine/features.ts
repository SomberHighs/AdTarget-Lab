import {
  AD_LABELS,
  CAMPAIGN_IDS,
  CATEGORIES,
  DEVICES,
  HOUR_BUCKETS,
  SEGMENTS,
} from './constants';
import type {
  Campaign,
  FeatureBlock,
  FeatureDef,
  Player,
  Signals,
} from './types';

function buildFeatureDefs(): FeatureDef[] {
  const defs: FeatureDef[] = [
    { key: 'bias', block: 'base', label: 'Base click tendency', shortLabel: 'Base' },
  ];

  for (const id of CAMPAIGN_IDS) {
    defs.push({
      key: `ad:${id}`,
      block: 'base',
      label: `Creative · ${AD_LABELS[id]}`,
      shortLabel: AD_LABELS[id],
    });
  }

  defs.push({ key: 'ctx:match', block: 'contextual', label: 'Ad matches current content', shortLabel: 'Context match' });
  for (const category of CATEGORIES) {
    defs.push({ key: `ctx:cat:${category}`, block: 'contextual', label: `Content · ${category}`, shortLabel: category });
  }
  for (const hour of HOUR_BUCKETS) {
    defs.push({ key: `ctx:hour:${hour}`, block: 'contextual', label: `Time · ${hour}`, shortLabel: hour });
  }
  for (const device of DEVICES) {
    defs.push({ key: `ctx:device:${device}`, block: 'contextual', label: `Device · ${device}`, shortLabel: device });
  }

  defs.push(
    { key: 'fp:affinity', block: 'firstParty', label: 'First-party interest in this ad', shortLabel: 'Interest affinity' },
    { key: 'fp:engagement', block: 'firstParty', label: 'First-party engagement', shortLabel: 'Engagement' },
    { key: 'fp:loyalty', block: 'firstParty', label: 'First-party loyalty', shortLabel: 'Loyalty' },
  );

  defs.push({ key: 'xp:match', block: 'crossApp', label: 'Ad matches a consented segment', shortLabel: 'Segment match' });
  for (const segment of SEGMENTS) {
    defs.push({ key: `xp:seg:${segment}`, block: 'crossApp', label: `Consented segment · ${segment}`, shortLabel: segment });
  }

  return defs;
}

export const FEATURE_DEFS: FeatureDef[] = buildFeatureDefs();

const FEATURE_INDEX: Record<string, number> = Object.fromEntries(
  FEATURE_DEFS.map((definition, index) => [definition.key, index]),
);

export const FEATURE_COUNT = FEATURE_DEFS.length;

export const FEATURE_BLOCK: FeatureBlock[] = FEATURE_DEFS.map((definition) => definition.block);

/**
 * Build the model input for one (player, ad) pair.
 * Each signal owns a feature block. A disabled signal contributes zeros.
 * Cross-app features also stay zero when the player has not consented.
 */
export function extractFeatures(player: Player, campaign: Campaign, signals: Signals): number[] {
  const x = new Array<number>(FEATURE_COUNT).fill(0);
  x[FEATURE_INDEX.bias] = 1;
  x[FEATURE_INDEX[`ad:${campaign.id}`]] = 1;

  if (signals.contextual) {
    const context = player.context;
    if (campaign.relevance.contextCategories.includes(context.category)) {
      x[FEATURE_INDEX['ctx:match']] = 1;
    }
    x[FEATURE_INDEX[`ctx:cat:${context.category}`]] = 1;
    x[FEATURE_INDEX[`ctx:hour:${context.hourBucket}`]] = 1;
    x[FEATURE_INDEX[`ctx:device:${context.device}`]] = 1;
  }

  if (signals.firstParty) {
    x[FEATURE_INDEX['fp:affinity']] = player.firstParty.affinities[campaign.relevance.interestCategory];
    x[FEATURE_INDEX['fp:engagement']] = player.firstParty.engagement;
    x[FEATURE_INDEX['fp:loyalty']] = player.firstParty.loyalty;
  }

  if (signals.crossApp && player.crossApp.consented) {
    const playerSegments = player.crossApp.segments;
    if (campaign.relevance.segments.some((segment) => playerSegments.includes(segment))) {
      x[FEATURE_INDEX['xp:match']] = 1;
    }
    for (const segment of playerSegments) {
      const index = FEATURE_INDEX[`xp:seg:${segment}`];
      if (index !== undefined) x[index] = 1;
    }
  }

  return x;
}

export function activeFeatureCount(signals: Signals): number {
  return FEATURE_DEFS.filter((definition) => definition.block === 'base' || signals[definition.block]).length;
}

export function featureContributions(x: number[], weights: number[]): Record<FeatureBlock, number> {
  const totals: Record<FeatureBlock, number> = { base: 0, contextual: 0, firstParty: 0, crossApp: 0 };
  for (let i = 0; i < FEATURE_DEFS.length; i += 1) {
    totals[FEATURE_DEFS[i].block] += x[i] * (weights[i] ?? 0);
  }
  return totals;
}

/** Features with the largest absolute weight, for the "what the model learned" panel. */
export function topWeightedFeatures(weights: number[], limit = 8): Array<{ def: FeatureDef; weight: number; index: number }> {
  return FEATURE_DEFS.map((definition, index) => ({ def: definition, weight: weights[index] ?? 0, index }))
    .filter((item) => item.def.key !== 'bias')
    .sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight))
    .slice(0, limit);
}
