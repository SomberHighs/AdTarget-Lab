import {
  CATEGORIES,
  CATEGORY_BASELINE,
  DEVICES,
  DEVICE_BASELINE,
  HOUR_BUCKETS,
  HOUR_BASELINE,
  SEGMENTS,
} from './constants';
import { mulberry32, pick } from './random';
import type { AdContext, Campaign, Category, Player, TrainingExample } from './types';

function affinities(values: Partial<Record<Category, number>>): Record<Category, number> {
  const result = {} as Record<Category, number>;
  for (const category of CATEGORIES) result[category] = values[category] ?? 0.2;
  return result;
}

type PlayerSeed = Omit<Player, 'runtime'>;

const PLAYER_SEEDS: PlayerSeed[] = [
  {
    id: 'maya',
    name: 'Maya Chen',
    role: 'Mobile puzzle player',
    age: 29,
    context: { appName: 'Puzzle Pop', category: 'Gaming', device: 'Mobile', hourBucket: 'Morning' },
    firstParty: {
      affinities: affinities({ Gaming: 0.92, Tech: 0.7, Entertainment: 0.62, Food: 0.45, Fitness: 0.28, Travel: 0.2, Finance: 0.12, Fashion: 0.3 }),
      engagement: 0.86,
      loyalty: 0.72,
    },
    crossApp: { consented: true, segments: ['Core Gamer', 'Tech Buyer', 'Foodie'], sources: ['Arcade Hub', 'ShopShelf'] },
    clickBias: 0.1,
    avatar: ['#2563EB', '#38BDF8'],
  },
  {
    id: 'leo',
    name: 'Leo Park',
    role: 'Newsletter reader',
    age: 41,
    context: { appName: 'Morning Ledger', category: 'Finance', device: 'Desktop', hourBucket: 'Morning' },
    firstParty: {
      affinities: affinities({ Finance: 0.88, Tech: 0.55, Food: 0.42, Travel: 0.4, Entertainment: 0.3, Fitness: 0.3, Fashion: 0.15, Gaming: 0.12 }),
      engagement: 0.64,
      loyalty: 0.82,
    },
    crossApp: { consented: false, segments: ['Investor', 'Tech Buyer', 'Frequent Traveler'], sources: ['Ledger Partners'] },
    clickBias: -0.04,
    avatar: ['#334155', '#94A3B8'],
  },
  {
    id: 'sofia',
    name: 'Sofia Reyes',
    role: 'Evening workout regular',
    age: 34,
    context: { appName: 'FitFlow', category: 'Fitness', device: 'Mobile', hourBucket: 'Evening' },
    firstParty: {
      affinities: affinities({ Gaming: 0.12, Fitness: 0.95, Food: 0.8, Travel: 0.5, Finance: 0.22, Fashion: 0.58, Tech: 0.32, Entertainment: 0.36 }),
      engagement: 0.9,
      loyalty: 0.66,
    },
    crossApp: { consented: true, segments: ['Fitness Enthusiast', 'Foodie', 'Fashion Shopper'], sources: ['Pulse Fitness Club', 'ShopShelf'] },
    clickBias: 0.08,
    avatar: ['#059669', '#34D399'],
  },
  {
    id: 'noah',
    name: 'Noah Williams',
    role: 'Strategy game devotee',
    age: 23,
    context: { appName: 'Stratosphere', category: 'Gaming', device: 'Desktop', hourBucket: 'Evening' },
    firstParty: {
      affinities: affinities({ Gaming: 0.9, Tech: 0.78, Entertainment: 0.74, Food: 0.46, Travel: 0.24, Fitness: 0.22, Finance: 0.16, Fashion: 0.1 }),
      engagement: 0.82,
      loyalty: 0.58,
    },
    crossApp: { consented: true, segments: ['Core Gamer', 'Tech Buyer', 'Movie Buff'], sources: ['Arcade Hub', 'StreamMate'] },
    clickBias: 0.04,
    avatar: ['#7C3AED', '#C4B5FD'],
  },
  {
    id: 'aisha',
    name: 'Aisha Khan',
    role: 'Weeknight home cook',
    age: 37,
    context: { appName: 'Pantry Notes', category: 'Food', device: 'Tablet', hourBucket: 'Afternoon' },
    firstParty: {
      affinities: affinities({ Food: 0.92, Travel: 0.52, Entertainment: 0.5, Fashion: 0.45, Fitness: 0.4, Finance: 0.32, Tech: 0.26, Gaming: 0.18 }),
      engagement: 0.7,
      loyalty: 0.84,
    },
    crossApp: { consented: false, segments: ['Foodie', 'Frequent Traveler', 'Fashion Shopper'], sources: ['Recipe Circle', 'ShopShelf'] },
    clickBias: 0.0,
    avatar: ['#D97706', '#FBBF24'],
  },
  {
    id: 'tom',
    name: 'Tom Becker',
    role: 'Frequent business traveler',
    age: 46,
    context: { appName: 'Market Pulse', category: 'Finance', device: 'Mobile', hourBucket: 'Afternoon' },
    firstParty: {
      affinities: affinities({ Finance: 0.9, Travel: 0.68, Tech: 0.6, Fitness: 0.36, Food: 0.32, Entertainment: 0.26, Fashion: 0.16, Gaming: 0.08 }),
      engagement: 0.62,
      loyalty: 0.76,
    },
    crossApp: { consented: true, segments: ['Investor', 'Frequent Traveler', 'Tech Buyer'], sources: ['Ledger Partners', 'TripLoop'] },
    clickBias: -0.03,
    avatar: ['#0F766E', '#5EEAD4'],
  },
  {
    id: 'emma',
    name: 'Emma Laurent',
    role: 'Fashion discovery shopper',
    age: 31,
    context: { appName: 'Style Scout', category: 'Fashion', device: 'Mobile', hourBucket: 'Evening' },
    firstParty: {
      affinities: affinities({ Fashion: 0.94, Entertainment: 0.64, Food: 0.6, Travel: 0.54, Fitness: 0.42, Tech: 0.38, Finance: 0.26, Gaming: 0.14 }),
      engagement: 0.88,
      loyalty: 0.64,
    },
    crossApp: { consented: true, segments: ['Fashion Shopper', 'Foodie', 'Movie Buff'], sources: ['ShopShelf', 'StreamMate'] },
    clickBias: 0.07,
    avatar: ['#BE185D', '#F472B6'],
  },
  {
    id: 'jordan',
    name: 'Jordan Lee',
    role: 'Developer tools buyer',
    age: 28,
    context: { appName: 'Build Notes', category: 'Tech', device: 'Desktop', hourBucket: 'Night' },
    firstParty: {
      affinities: affinities({ Tech: 0.95, Gaming: 0.72, Entertainment: 0.58, Food: 0.48, Finance: 0.46, Travel: 0.42, Fitness: 0.32, Fashion: 0.22 }),
      engagement: 0.76,
      loyalty: 0.7,
    },
    crossApp: { consented: true, segments: ['Tech Buyer', 'Core Gamer', 'Investor'], sources: ['DevStack', 'Arcade Hub'] },
    clickBias: 0.05,
    avatar: ['#0369A1', '#38BDF8'],
  },
];

type CampaignSeed = Omit<Campaign, 'spent' | 'impressions' | 'predictedClickSum' | 'clicks' | 'conversions' | 'status'>;

const CAMPAIGN_SEEDS: CampaignSeed[] = [
  {
    id: 'fitfuel',
    advertiser: 'FitFuel',
    product: 'Protein Bars',
    headline: 'Fuel the next rep.',
    body: '18g protein bars built for training weeks. No prep, no crash.',
    cta: 'Shop FitFuel',
    signal: 'contextual',
    targeting: { contextCategories: ['Fitness', 'Food'] },
    relevance: { contextCategories: ['Fitness', 'Food'], interestCategory: 'Fitness', segments: ['Fitness Enthusiast', 'Foodie'] },
    bidCpm: 11.0,
    dailyBudget: 95,
    conversionRate: 0.12,
    creativeStrength: 0.1,
    accent: '#C7F464',
    accent2: '#1B6B3A',
    ink: '#0C2416',
    motif: 'stripe',
  },
  {
    id: 'trailnest',
    advertiser: 'TrailNest',
    product: 'Trail Kits',
    headline: 'Go further this weekend.',
    body: 'Lightweight trail kits for one-night escapes.',
    cta: 'Plan your escape',
    signal: 'contextual',
    targeting: { contextCategories: ['Travel', 'Fitness'] },
    relevance: { contextCategories: ['Travel', 'Fitness'], interestCategory: 'Travel', segments: ['Frequent Traveler', 'Fitness Enthusiast'] },
    bidCpm: 11.4,
    dailyBudget: 85,
    conversionRate: 0.08,
    creativeStrength: 0.04,
    accent: '#9ADBF5',
    accent2: '#0B4F6C',
    ink: '#052330',
    motif: 'arc',
  },
  {
    id: 'bytewave',
    advertiser: 'ByteWave',
    product: 'Gaming Audio',
    headline: 'Hear every step.',
    body: 'Low-latency gaming audio with precise spatial cues.',
    cta: 'Meet ByteWave',
    signal: 'contextual',
    targeting: { contextCategories: ['Gaming', 'Tech'] },
    relevance: { contextCategories: ['Gaming', 'Tech'], interestCategory: 'Gaming', segments: ['Core Gamer', 'Tech Buyer'] },
    bidCpm: 13.6,
    dailyBudget: 110,
    conversionRate: 0.1,
    creativeStrength: 0.3,
    accent: '#BDB2FF',
    accent2: '#3730A3',
    ink: '#160B45',
    motif: 'waves',
  },
  {
    id: 'dailygrind',
    advertiser: 'DailyGrind',
    product: 'Coffee Subscription',
    headline: 'Your next bag, on repeat.',
    body: 'Fresh-roasted coffee matched to your taste. Skip or pause anytime.',
    cta: 'Start a subscription',
    signal: 'firstParty',
    targeting: { affinityCategory: 'Food', affinityThreshold: 0.55 },
    relevance: { contextCategories: ['Food', 'Finance'], interestCategory: 'Food', segments: ['Foodie'] },
    bidCpm: 11.5,
    dailyBudget: 75,
    conversionRate: 0.13,
    creativeStrength: 0.35,
    accent: '#FCD38D',
    accent2: '#8A4B1B',
    ink: '#2D1605',
    motif: 'dots',
  },
  {
    id: 'ledgerly',
    advertiser: 'Ledgerly',
    product: 'Personal Finance App',
    headline: 'Money, made clear.',
    body: 'One calm place for budgets, bills, and goals.',
    cta: 'Try Ledgerly free',
    signal: 'firstParty',
    targeting: { affinityCategory: 'Finance', affinityThreshold: 0.55 },
    relevance: { contextCategories: ['Finance', 'Tech'], interestCategory: 'Finance', segments: ['Investor'] },
    bidCpm: 13.5,
    dailyBudget: 100,
    conversionRate: 0.09,
    creativeStrength: 0.02,
    accent: '#86EFAC',
    accent2: '#065F46',
    ink: '#04291D',
    motif: 'grid',
  },
  {
    id: 'reelhouse',
    advertiser: 'ReelHouse',
    product: 'Streaming Service',
    headline: "Tonight's watchlist is ready.",
    body: 'Award-winning films and series, picked for your evening.',
    cta: 'Start watching',
    signal: 'firstParty',
    targeting: { affinityCategory: 'Entertainment', affinityThreshold: 0.55 },
    relevance: { contextCategories: ['Entertainment', 'Gaming', 'Fashion'], interestCategory: 'Entertainment', segments: ['Movie Buff'] },
    bidCpm: 8.9,
    dailyBudget: 65,
    conversionRate: 0.07,
    creativeStrength: -0.03,
    accent: '#FDA4AF',
    accent2: '#6D28D9',
    ink: '#2A0A2E',
    motif: 'sun',
  },
  {
    id: 'wanderloop',
    advertiser: 'Wanderloop',
    product: 'Stay Membership',
    headline: 'Stay somewhere unforgettable.',
    body: 'Member rates on design-led stays in 40 countries.',
    cta: 'Join Wanderloop',
    signal: 'crossApp',
    targeting: { segments: ['Frequent Traveler'] },
    relevance: { contextCategories: ['Travel', 'Entertainment'], interestCategory: 'Travel', segments: ['Frequent Traveler'] },
    bidCpm: 15.5,
    dailyBudget: 90,
    conversionRate: 0.06,
    creativeStrength: 0.3,
    accent: '#FDBA74',
    accent2: '#C2410C',
    ink: '#2B1004',
    motif: 'orbit',
  },
  {
    id: 'stitchco',
    advertiser: 'Stitch & Co.',
    product: 'Independent Fashion',
    headline: "The edit you've been saving.",
    body: 'New-season pieces from independent makers. Free returns.',
    cta: 'Shop the edit',
    signal: 'crossApp',
    targeting: { segments: ['Fashion Shopper'] },
    relevance: { contextCategories: ['Fashion', 'Entertainment'], interestCategory: 'Fashion', segments: ['Fashion Shopper'] },
    bidCpm: 11.9,
    dailyBudget: 80,
    conversionRate: 0.1,
    creativeStrength: 0.02,
    accent: '#F9A8D4',
    accent2: '#9D174D',
    ink: '#37071F',
    motif: 'blocks',
  },
  {
    id: 'forgestack',
    advertiser: 'ForgeStack',
    product: 'Developer Workspace',
    headline: 'Ship faster. Debug less.',
    body: 'Deploy previews, logs, and alerts in one fast workspace.',
    cta: 'Start building',
    signal: 'crossApp',
    targeting: { segments: ['Tech Buyer'] },
    relevance: { contextCategories: ['Tech', 'Gaming'], interestCategory: 'Tech', segments: ['Tech Buyer'] },
    bidCpm: 14.8,
    dailyBudget: 105,
    conversionRate: 0.08,
    creativeStrength: 0.06,
    accent: '#67E8F9',
    accent2: '#1D4ED8',
    ink: '#071C3A',
    motif: 'pulse',
  },
  {
    id: 'novacloud',
    advertiser: 'NovaCloud',
    product: 'Cloud Storage',
    headline: 'All your files. Every device.',
    body: 'Fast, private cloud storage for work and life.',
    cta: 'Get 2 TB free',
    signal: 'broad',
    targeting: {},
    relevance: { contextCategories: ['Tech', 'Gaming'], interestCategory: 'Tech', segments: ['Tech Buyer', 'Core Gamer'] },
    bidCpm: 12.5,
    dailyBudget: 130,
    conversionRate: 0.07,
    creativeStrength: 0.25,
    accent: '#BFDBFE',
    accent2: '#334155',
    ink: '#0B1220',
    motif: 'ring',
  },
  {
    id: 'harborsupply',
    advertiser: 'Harbor Supply',
    product: 'Homeware',
    headline: 'Good things for everyday rooms.',
    body: 'Small-batch homeware that makes a house feel like yours.',
    cta: 'Explore Harbor',
    signal: 'broad',
    targeting: {},
    relevance: { contextCategories: ['Food', 'Fashion', 'Entertainment'], interestCategory: 'Food', segments: ['Foodie', 'Fashion Shopper', 'Movie Buff'] },
    bidCpm: 6.2,
    dailyBudget: 100,
    conversionRate: 0.06,
    creativeStrength: -0.04,
    accent: '#FDE68A',
    accent2: '#92400E',
    ink: '#2A1704',
    motif: 'dots',
  },
  {
    id: 'orbitmobile',
    advertiser: 'Orbit Mobile',
    product: 'Prepaid 5G',
    headline: 'Data that goes the distance.',
    body: 'Unlimited 5G with no annual contract. Switch in minutes.',
    cta: 'See plans',
    signal: 'broad',
    targeting: {},
    relevance: { contextCategories: ['Entertainment', 'Gaming', 'Tech'], interestCategory: 'Entertainment', segments: ['Core Gamer', 'Movie Buff'] },
    bidCpm: 7.9,
    dailyBudget: 115,
    conversionRate: 0.06,
    creativeStrength: 0.0,
    accent: '#F0ABFC',
    accent2: '#7E22CE',
    ink: '#26062B',
    motif: 'sun',
  },
];

function clonePlayer(seed: PlayerSeed): Player {
  return {
    ...seed,
    context: { ...seed.context },
    firstParty: {
      affinities: { ...seed.firstParty.affinities },
      engagement: seed.firstParty.engagement,
      loyalty: seed.firstParty.loyalty,
    },
    crossApp: {
      consented: seed.crossApp.consented,
      segments: [...seed.crossApp.segments],
      sources: [...seed.crossApp.sources],
    },
    avatar: [...seed.avatar] as [string, string],
    runtime: { impressions: 0, clicks: 0 },
  };
}

export function createPlayers(): Player[] {
  return PLAYER_SEEDS.map(clonePlayer);
}

export function createCampaigns(): Campaign[] {
  return CAMPAIGN_SEEDS.map((seed) => ({
    ...seed,
    targeting: {
      ...seed.targeting,
      contextCategories: seed.targeting.contextCategories ? [...seed.targeting.contextCategories] : undefined,
      segments: seed.targeting.segments ? [...seed.targeting.segments] : undefined,
    },
    relevance: {
      contextCategories: [...seed.relevance.contextCategories],
      interestCategory: seed.relevance.interestCategory,
      segments: [...seed.relevance.segments],
    },
    spent: 0,
    impressions: 0,
    predictedClickSum: 0,
    clicks: 0,
    conversions: 0,
    status: 'active' as const,
  }));
}

/**
 * The simulated ground truth. It is deliberately additive across the three
 * signal families so a linear click model can learn each contribution.
 */
export function trueClickProbability(player: Player, campaign: Campaign): number {
  const context = player.context;
  const relevance = campaign.relevance;
  const contextFit = relevance.contextCategories.includes(context.category);
  const affinity = player.firstParty.affinities[relevance.interestCategory];
  const consentedOverlap =
    player.crossApp.consented && relevance.segments.some((segment) => player.crossApp.segments.includes(segment));

  const logit =
    -4.2 +
    campaign.creativeStrength +
    player.clickBias +
    (contextFit ? 1.1 : -0.1) +
    1.5 * (affinity - 0.35) +
    (consentedOverlap ? 1.15 : 0) +
    0.22 * player.firstParty.engagement +
    0.12 * player.firstParty.loyalty +
    CATEGORY_BASELINE[context.category] +
    DEVICE_BASELINE[context.device] +
    HOUR_BASELINE[context.hourBucket];

  // Thin clicks by a constant so the market shows a believable click rate.
  // A constant factor keeps the relative ranking of click odds unchanged.
  const raw = 1 / (1 + Math.exp(-logit));
  return 0.3 * raw;
}

function shuffleInPlace<T>(items: T[], rng: () => number): T[] {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

/** A broad synthetic audience for training, separate from the eight live personas. */
function createSyntheticPlayer(rng: () => number, index: number): Player {
  const category = pick(rng, CATEGORIES);
  const device = pick(rng, DEVICES);
  const hourBucket = pick(rng, HOUR_BUCKETS);
  const context: AdContext = {
    appName: `Synthetic app ${index + 1}`,
    category,
    device,
    hourBucket,
  };
  const affinityValues: Partial<Record<Category, number>> = {};
  for (const item of CATEGORIES) affinityValues[item] = 0.08 + rng() * 0.87;
  const segments = shuffleInPlace([...SEGMENTS], rng).slice(0, 1 + Math.floor(rng() * 3));

  return {
    id: `synthetic-${index}`,
    name: 'Synthetic user',
    role: 'Training sample',
    age: 18 + Math.floor(rng() * 45),
    context,
    firstParty: {
      affinities: affinities(affinityValues),
      engagement: 0.25 + rng() * 0.65,
      loyalty: 0.25 + rng() * 0.65,
    },
    crossApp: {
      consented: rng() < 0.75,
      segments,
      sources: ['Synthetic partner'],
    },
    clickBias: (rng() - 0.5) * 0.24,
    avatar: ['#64748B', '#CBD5E1'],
    runtime: { impressions: 0, clicks: 0 },
  };
}

interface Dataset {
  train: TrainingExample[];
  test: TrainingExample[];
  seed: number;
}

/** Build a reproducible click-feedback dataset from the simulated ground truth. */
export function buildDataset(seed: number, trainSize: number, testSize: number): Dataset {
  const rng = mulberry32(seed);
  const campaigns = createCampaigns();
  const total = trainSize + testSize;
  const examples: TrainingExample[] = [];

  for (let i = 0; i < total; i += 1) {
    const player = createSyntheticPlayer(rng, i);
    const campaign = pick(rng, campaigns);
    const probability = trueClickProbability(player, campaign);
    const label = rng() < probability ? 1 : 0;
    examples.push({ player, campaign, label });
  }

  return { train: examples.slice(0, trainSize), test: examples.slice(trainSize), seed };
}

