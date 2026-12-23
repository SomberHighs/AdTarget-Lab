export type Category =
  | 'Gaming'
  | 'Fitness'
  | 'Food'
  | 'Travel'
  | 'Finance'
  | 'Fashion'
  | 'Tech'
  | 'Entertainment';

export type Segment =
  | 'Core Gamer'
  | 'Fitness Enthusiast'
  | 'Foodie'
  | 'Frequent Traveler'
  | 'Investor'
  | 'Fashion Shopper'
  | 'Tech Buyer'
  | 'Movie Buff';

export type Device = 'Mobile' | 'Desktop' | 'Tablet';
export type HourBucket = 'Morning' | 'Afternoon' | 'Evening' | 'Night';

export type SignalKey = 'contextual' | 'firstParty' | 'crossApp';
export type CampaignSignal = SignalKey | 'broad';
export type AdRequestSource = 'auto' | 'manual' | 'game';

export interface Signals {
  contextual: boolean;
  firstParty: boolean;
  crossApp: boolean;
}

export interface AdContext {
  appName: string;
  category: Category;
  device: Device;
  hourBucket: HourBucket;
}

export interface FirstPartyProfile {
  affinities: Record<Category, number>;
  engagement: number;
  loyalty: number;
}

export interface CrossAppProfile {
  consented: boolean;
  /** Partner signals are never read unless consented is true. */
  segments: Segment[];
  sources: string[];
}

export interface PlayerRuntime {
  impressions: number;
  clicks: number;
}

export interface Player {
  id: string;
  name: string;
  role: string;
  age: number;
  context: AdContext;
  firstParty: FirstPartyProfile;
  crossApp: CrossAppProfile;
  clickBias: number;
  avatar: [string, string];
  runtime: PlayerRuntime;
}

export interface CampaignTargeting {
  contextCategories?: Category[];
  affinityCategory?: Category;
  affinityThreshold?: number;
  segments?: Segment[];
}

export interface CampaignRelevance {
  contextCategories: Category[];
  interestCategory: Category;
  segments: Segment[];
}

export type CreativeMotif = 'orbit' | 'waves' | 'grid' | 'sun' | 'arc' | 'pulse' | 'dots' | 'blocks' | 'ring' | 'stripe';

export interface Campaign {
  id: string;
  advertiser: string;
  product: string;
  headline: string;
  body: string;
  cta: string;
  signal: CampaignSignal;
  targeting: CampaignTargeting;
  relevance: CampaignRelevance;
  bidCpm: number;
  dailyBudget: number;
  spent: number;
  impressions: number;
  predictedClickSum: number;
  clicks: number;
  conversions: number;
  status: 'active' | 'paused';
  conversionRate: number;
  creativeStrength: number;
  accent: string;
  accent2: string;
  ink: string;
  motif: CreativeMotif;
}

export type FeatureBlock = 'base' | SignalKey;

export interface FeatureDef {
  key: string;
  block: FeatureBlock;
  label: string;
  shortLabel: string;
}

export interface TrainingExample {
  player: Player;
  campaign: Campaign;
  label: number;
}

export interface ModelMetrics {
  logLoss: number;
  auc: number;
  brier: number;
  n: number;
  positiveRate: number;
  meanPrediction: number;
}

export interface EpochPoint {
  epoch: number;
  trainLoss: number;
  testLoss: number;
}

export interface ModelMeta {
  trainedAt: number;
  trainedSignals: Signals;
  trainingSize: number;
  testSize: number;
  epochs: number;
  featureCount: number;
  metrics: ModelMetrics;
  history: EpochPoint[];
  onlineUpdates: number;
  dataSeed: number;
}

export type ExclusionReason =
  | 'signal_off'
  | 'no_context_match'
  | 'below_affinity'
  | 'no_consent'
  | 'no_segment_match'
  | 'paused'
  | 'budget';

export interface ExcludedCampaign {
  campaignId: string;
  campaignName: string;
  signal: CampaignSignal;
  reason: ExclusionReason;
}

export interface AuctionCandidate {
  campaignId: string;
  campaignName: string;
  advertiser: string;
  signal: CampaignSignal;
  bidCpm: number;
  pCTR: number;
  score: number;
  blocks: Record<FeatureBlock, number>;
}

export interface AuctionResult {
  id: string;
  at: number;
  playerId: string;
  signals: Signals;
  /** Consent state at auction time. Older saved snapshots may omit it. */
  consented?: boolean;
  /** True when signals were withheld for the live randomization. */
  holdout?: boolean;
  candidates: AuctionCandidate[];
  winner: AuctionCandidate | null;
  excluded: ExcludedCampaign[];
  source: AdRequestSource;
}

export interface ServedAd {
  requestId: string;
  servedAt: number;
  source: AdRequestSource;
  result: AuctionResult;
  clicked: boolean;
  converted: boolean;
  truePClick: number;
  revenue: number;
  modelUpdated: boolean;
}

export interface FeedEvent {
  id: string;
  requestId: string;
  at: number;
  playerId: string;
  playerName: string;
  campaignId: string | null;
  campaignName: string | null;
  advertiser: string | null;
  signal: CampaignSignal | null;
  filled: boolean;
  clicked: boolean;
  converted: boolean;
  revenue: number;
  pCTR: number;
  bidCpm: number;
  /** Request source. Older saved snapshots may omit it. */
  source?: AdRequestSource;
  /** True when this was a randomized automatic request with no signals. */
  holdout?: boolean;
}

export interface GameAd {
  campaignId: string;
  brand: string;
  product: string;
  headline: string;
  body: string;
  cta: string;
  signal: CampaignSignal;
  bidCpm: number;
  pCTR: number;
  accent: string;
  accent2: string;
  ink: string;
  motif: CreativeMotif;
}

export interface GameAdOffer {
  offerId: string;
  filled: boolean;
  playerId: string;
  playerName: string;
  ad: GameAd | null;
}

/** Frozen auction for a game offer while the game decides click or skip. */
export interface PendingGameAd {
  playerId: string;
  at: number;
  auction: AuctionResult;
  features: number[] | null;
}

export interface TrafficBucket {
  /** Start of the 5-second bucket, in epoch milliseconds. */
  t: number;
  impressions: number;
  clicks: number;
  conversions: number;
  revenue: number;
}

export interface Totals {
  requests: number;
  impressions: number;
  clicks: number;
  conversions: number;
  revenue: number;
  unfilled: number;
  predictedClickSum: number;
}

export interface StudyRow {
  signals: Signals;
  auc: number;
  logLoss: number;
  liftVsNone: number;
}

export interface SignalStudyResult {
  generatedAt: number;
  trainSize: number;
  testSize: number;
  noneAuc: number;
  fullAuc: number;
  rows: StudyRow[];
  isolated: Record<SignalKey, number>;
  incremental: Record<SignalKey, number>;
}

export type HoldoutArmKey = 'holdout' | SignalKey;

export interface HoldoutArmStats {
  impressions: number;
  clicks: number;
  conversions: number;
  revenue: number;
}

export interface HoldoutStats {
  /** Automatic requests assigned to the holdout, filled or not. */
  requests: number;
  unfilled: number;
  holdout: HoldoutArmStats;
  signals: Record<SignalKey, HoldoutArmStats>;
}

export interface HoldoutState {
  rate: number;
  rngState: number;
  stats: HoldoutStats;
}

export interface LabState {
  version: number;
  signals: Signals;
  players: Player[];
  campaigns: Campaign[];
  weights: number[];
  modelMeta: ModelMeta;
  totals: Totals;
  traffic: TrafficBucket[];
  events: FeedEvent[];
  recentAuctions: AuctionResult[];
  playerLastAd: Record<string, ServedAd>;
  rngState: number;
  onlineLearning: boolean;
  running: boolean;
  speed: number;
  selectedPlayerId: string;
  study: SignalStudyResult | null;
  holdout: HoldoutState;
}
