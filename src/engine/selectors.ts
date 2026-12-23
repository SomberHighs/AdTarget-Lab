import { SIGNAL_KEYS, SIGNAL_META, TRAFFIC_BUCKET_MS } from './constants';
import type {
  Campaign,
  CampaignSignal,
  ExclusionReason,
  ExcludedCampaign,
  HoldoutArmStats,
  HoldoutState,
  LabState,
  SignalKey,
  Signals,
  TrafficBucket,
} from './types';

export interface SignalPerformanceRow {
  signal: CampaignSignal;
  campaigns: number;
  activeCampaigns: number;
  enabled: boolean;
  impressions: number;
  clicks: number;
  conversions: number;
  revenue: number;
  ctr: number;
  avgPredictedCtr: number;
}

const SIGNAL_ORDER: CampaignSignal[] = ['contextual', 'firstParty', 'crossApp', 'broad'];

export function aggregateSignalPerformance(campaigns: Campaign[], signals: Signals): SignalPerformanceRow[] {
  return SIGNAL_ORDER.map((signal) => {
    const rows = campaigns.filter((campaign) => campaign.signal === signal);
    const impressions = rows.reduce((sum, campaign) => sum + campaign.impressions, 0);
    const clicks = rows.reduce((sum, campaign) => sum + campaign.clicks, 0);
    const conversions = rows.reduce((sum, campaign) => sum + campaign.conversions, 0);
    const revenue = rows.reduce((sum, campaign) => sum + campaign.spent, 0);
    const predictedClicks = rows.reduce((sum, campaign) => sum + campaign.predictedClickSum, 0);
    return {
      signal,
      campaigns: rows.length,
      activeCampaigns: rows.filter((campaign) => campaign.status === 'active').length,
      enabled: signal === 'broad' ? true : signals[signal],
      impressions,
      clicks,
      conversions,
      revenue,
      ctr: impressions > 0 ? clicks / impressions : 0,
      avgPredictedCtr: impressions > 0 ? predictedClicks / impressions : 0,
    };
  });
}

export function spendSummary(campaigns: Campaign[]): { spent: number; budget: number; active: number; paused: number } {
  return campaigns.reduce(
    (acc, campaign) => ({
      spent: acc.spent + campaign.spent,
      budget: acc.budget + campaign.dailyBudget,
      active: acc.active + (campaign.status === 'active' ? 1 : 0),
      paused: acc.paused + (campaign.status === 'paused' ? 1 : 0),
    }),
    { spent: 0, budget: 0, active: 0, paused: 0 },
  );
}

export function ratesFromTotals(state: LabState): {
  ctr: number;
  cvr: number;
  cpm: number;
  predictedCtr: number;
  conversionRate: number;
} {
  const { impressions, clicks, conversions, revenue, predictedClickSum } = state.totals;
  return {
    ctr: impressions > 0 ? clicks / impressions : 0,
    cvr: impressions > 0 ? conversions / impressions : 0,
    cpm: impressions > 0 ? (revenue / impressions) * 1000 : 0,
    predictedCtr: impressions > 0 ? predictedClickSum / impressions : 0,
    conversionRate: clicks > 0 ? conversions / clicks : 0,
  };
}

export function trainedWithCurrentSignals(state: LabState): boolean {
  const trained = state.modelMeta.trainedSignals;
  return (
    trained.contextual === state.signals.contextual &&
    trained.firstParty === state.signals.firstParty &&
    trained.crossApp === state.signals.crossApp
  );
}

export interface HoldoutArmRates {
  impressions: number;
  clicks: number;
  conversions: number;
  revenue: number;
  ctr: number;
  cvr: number;
  ecpm: number;
}

export interface HoldoutLiftValue {
  absolute: number | null;
  relative: number | null;
}

export interface HoldoutSignalRow {
  signal: SignalKey;
  metrics: HoldoutArmRates;
  clickLift: HoldoutLiftValue;
  conversionLift: HoldoutLiftValue;
  revenueLift: HoldoutLiftValue;
}

export interface HoldoutSummary {
  rate: number;
  requests: number;
  unfilled: number;
  holdout: HoldoutArmRates;
  rows: HoldoutSignalRow[];
}

function holdoutArmRates(arm: HoldoutArmStats): HoldoutArmRates {
  const impressions = arm.impressions;
  return {
    impressions,
    clicks: arm.clicks,
    conversions: arm.conversions,
    revenue: arm.revenue,
    ctr: impressions > 0 ? arm.clicks / impressions : 0,
    cvr: impressions > 0 ? arm.conversions / impressions : 0,
    ecpm: impressions > 0 ? (arm.revenue / impressions) * 1000 : 0,
  };
}

function buildLift(armValue: number, baseValue: number, hasArm: boolean, hasBase: boolean): HoldoutLiftValue {
  if (!hasArm || !hasBase) return { absolute: null, relative: null };
  const absolute = armValue - baseValue;
  return { absolute, relative: baseValue > 0 ? absolute / baseValue : null };
}

/** Compare each signal arm with the randomized holdout on real outcomes. */
export function summarizeHoldout(holdout: HoldoutState): HoldoutSummary {
  const baseline = holdoutArmRates(holdout.stats.holdout);
  const hasBase = baseline.impressions > 0;
  return {
    rate: holdout.rate,
    requests: holdout.stats.requests,
    unfilled: holdout.stats.unfilled,
    holdout: baseline,
    rows: SIGNAL_KEYS.map((signal) => {
      const metrics = holdoutArmRates(holdout.stats.signals[signal]);
      const hasArm = metrics.impressions > 0;
      return {
        signal,
        metrics,
        clickLift: buildLift(metrics.ctr, baseline.ctr, hasArm, hasBase),
        conversionLift: buildLift(metrics.cvr, baseline.cvr, hasArm, hasBase),
        revenueLift: buildLift(metrics.ecpm, baseline.ecpm, hasArm, hasBase),
      };
    }),
  };
}

export function exclusionBreakdown(excluded: ExcludedCampaign[]): Array<{
  key: string;
  label: string;
  count: number;
  signal: CampaignSignal;
  reason: ExclusionReason;
}> {
  const groups = new Map<string, { key: string; label: string; count: number; signal: CampaignSignal; reason: ExclusionReason }>();
  for (const item of excluded) {
    let key: string = item.reason;
    let label: string;
    if (item.reason === 'signal_off') {
      key = `${item.reason}:${item.signal}`;
      label = `${SIGNAL_META[item.signal].short} signal off`;
    } else {
      label = {
        paused: 'Campaign paused',
        budget: 'Budget reached',
        no_context_match: 'Context mismatch',
        below_affinity: 'Affinity below threshold',
        no_consent: 'No consent',
        no_segment_match: 'No segment match',
      }[item.reason];
    }
    const existing = groups.get(key);
    if (existing) existing.count += 1;
    else groups.set(key, { key, label, count: 1, signal: item.signal, reason: item.reason });
  }
  return [...groups.values()].sort((a, b) => b.count - a.count);
}

export function bucketSeries(traffic: TrafficBucket[], now = Date.now()): Array<{
  t: number;
  label: string;
  impressions: number;
  clicks: number;
  conversions: number;
  revenue: number;
  ctr: number;
}> {
  // Keep only completed 5-second windows. A live, partially filled window
  // would otherwise make the last point of every chart dip artificially.
  return traffic
    .filter((bucket) => bucket.t + TRAFFIC_BUCKET_MS <= now)
    .map((bucket) => ({
      ...bucket,
      label: new Date(bucket.t).toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }),
      ctr: bucket.impressions > 0 ? bucket.clicks / bucket.impressions : 0,
    }));
}

