import type { CampaignSignal, Category, Device, FeatureBlock, HourBucket, Segment, SignalKey, Signals } from './types';

export const CATEGORIES: Category[] = [
  'Gaming',
  'Fitness',
  'Food',
  'Travel',
  'Finance',
  'Fashion',
  'Tech',
  'Entertainment',
];

export const SEGMENTS: Segment[] = [
  'Core Gamer',
  'Fitness Enthusiast',
  'Foodie',
  'Frequent Traveler',
  'Investor',
  'Fashion Shopper',
  'Tech Buyer',
  'Movie Buff',
];

export const DEVICES: Device[] = ['Mobile', 'Desktop', 'Tablet'];
export const HOUR_BUCKETS: HourBucket[] = ['Morning', 'Afternoon', 'Evening', 'Night'];

export const SIGNAL_KEYS: SignalKey[] = ['contextual', 'firstParty', 'crossApp'];

export const ALL_SIGNALS: Signals = { contextual: true, firstParty: true, crossApp: true };
export const NO_SIGNALS: Signals = { contextual: false, firstParty: false, crossApp: false };

export const SIGNAL_META: Record<
  CampaignSignal,
  { label: string; short: string; color: string; soft: string; description: string }
> = {
  contextual: {
    label: 'Contextual',
    short: 'Context',
    color: '#2563EB',
    soft: '#E5EEFF',
    description: 'Reads only the content and device in front of the player right now. No identity needed.',
  },
  firstParty: {
    label: 'First-party behavioral',
    short: 'First-party',
    color: '#7C3AED',
    soft: '#F0EAFE',
    description: 'Learns interests from activity inside your own apps and games.',
  },
  crossApp: {
    label: 'Consented cross-app',
    short: 'Cross-app',
    color: '#059669',
    soft: '#DDF5EA',
    description: 'Uses partner-app signals only after the player gives explicit consent.',
  },
  broad: {
    label: 'Run of network',
    short: 'Broad',
    color: '#64748B',
    soft: '#EEF1F5',
    description: 'A baseline campaign that can bid on every request.',
  },
};

export const BLOCK_META: Record<FeatureBlock, { label: string; color: string; soft: string }> = {
  base: { label: 'Ad baseline', color: '#64748B', soft: '#EEF1F5' },
  contextual: { label: 'Contextual', color: '#2563EB', soft: '#E5EEFF' },
  firstParty: { label: 'First-party', color: '#7C3AED', soft: '#F0EAFE' },
  crossApp: { label: 'Cross-app', color: '#059669', soft: '#DDF5EA' },
};

/** Stable order of campaign ids. The model uses this order for its ad-identity features. */
export const CAMPAIGN_IDS = [
  'fitfuel',
  'trailnest',
  'bytewave',
  'dailygrind',
  'ledgerly',
  'reelhouse',
  'wanderloop',
  'stitchco',
  'forgestack',
  'novacloud',
  'harborsupply',
  'orbitmobile',
] as const;

export const AD_LABELS: Record<(typeof CAMPAIGN_IDS)[number], string> = {
  fitfuel: 'FitFuel',
  trailnest: 'TrailNest',
  bytewave: 'ByteWave',
  dailygrind: 'DailyGrind',
  ledgerly: 'Ledgerly',
  reelhouse: 'ReelHouse',
  wanderloop: 'Wanderloop',
  stitchco: 'Stitch & Co.',
  forgestack: 'ForgeStack',
  novacloud: 'NovaCloud',
  harborsupply: 'Harbor Supply',
  orbitmobile: 'Orbit Mobile',
};

export const CATEGORY_BASELINE: Record<Category, number> = {
  Gaming: 0.1,
  Fitness: 0.04,
  Food: 0.0,
  Travel: 0.02,
  Finance: -0.08,
  Fashion: 0.06,
  Tech: 0.0,
  Entertainment: 0.08,
};

export const DEVICE_BASELINE: Record<Device, number> = {
  Mobile: 0.04,
  Desktop: 0.01,
  Tablet: -0.02,
};

export const HOUR_BASELINE: Record<HourBucket, number> = {
  Morning: 0.0,
  Afternoon: 0.02,
  Evening: 0.07,
  Night: -0.05,
};

export const TRAFFIC_BUCKET_MS = 5000;
export const MAX_TRAFFIC_BUCKETS = 18;
export const MAX_EVENTS = 70;
export const MAX_AUCTIONS = 36;
export const SIM_BASE_INTERVAL_MS = 300;
export const INITIAL_RNG_SEED = 0x51f15e;
export const WARMUP_TICKS = 230;
export const WARMUP_SPAN_MS = 70_000;
export const STATE_VERSION = 6;

export function signalLabel(value: Signals): string {
  const on = SIGNAL_KEYS.filter((key) => value[key]).map((key) => SIGNAL_META[key].short);
  return on.length === 0 ? 'Ad baseline only' : on.join(' + ');
}
