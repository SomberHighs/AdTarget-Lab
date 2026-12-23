import { extractFeatures, featureContributions } from './features';
import { predictClick } from './model';
import type {
  AuctionCandidate,
  AuctionResult,
  Campaign,
  ExclusionReason,
  ExcludedCampaign,
  Player,
  Signals,
} from './types';

interface Eligibility {
  eligible: boolean;
  reason?: ExclusionReason;
}

/**
 * Signal rules are strict gates:
 * - A campaign with a signal only bids while that signal is switched on.
 * - Contextual campaigns need a context match.
 * - First-party campaigns need an affinity above their threshold.
 * - Cross-app campaigns need consent AND a segment match.
 * - Broad campaigns skip all three gates.
 */
export function evaluateEligibility(campaign: Campaign, player: Player, signals: Signals): Eligibility {
  if (campaign.status === 'paused') return { eligible: false, reason: 'paused' };

  if (campaign.signal === 'contextual') {
    if (!signals.contextual) return { eligible: false, reason: 'signal_off' };
    if (!campaign.targeting.contextCategories?.includes(player.context.category)) {
      return { eligible: false, reason: 'no_context_match' };
    }
  }

  if (campaign.signal === 'firstParty') {
    if (!signals.firstParty) return { eligible: false, reason: 'signal_off' };
    const category = campaign.targeting.affinityCategory;
    const threshold = campaign.targeting.affinityThreshold ?? 0.5;
    if (!category || player.firstParty.affinities[category] < threshold) {
      return { eligible: false, reason: 'below_affinity' };
    }
  }

  if (campaign.signal === 'crossApp') {
    if (!signals.crossApp) return { eligible: false, reason: 'signal_off' };
    if (!player.crossApp.consented) return { eligible: false, reason: 'no_consent' };
    const targets = campaign.targeting.segments ?? [];
    const hasMatch = targets.some((segment) => player.crossApp.segments.includes(segment));
    if (!hasMatch) return { eligible: false, reason: 'no_segment_match' };
  }

  const cpmCost = campaign.bidCpm / 1000;
  if (campaign.dailyBudget - campaign.spent + 1e-9 < cpmCost) {
    return { eligible: false, reason: 'budget' };
  }

  return { eligible: true };
}


/** Run one auction. Candidates are sorted by expected value (bid × pCTR). */
export function buildAuction(
  player: Player,
  campaigns: Campaign[],
  signals: Signals,
  weights: number[],
  meta: { id: string; at: number; source: AuctionResult['source']; holdout?: boolean },
): AuctionResult {
  const candidates: AuctionCandidate[] = [];
  const excluded: ExcludedCampaign[] = [];

  for (const campaign of campaigns) {
    const eligibility = evaluateEligibility(campaign, player, signals);
    if (!eligibility.eligible) {
      excluded.push({
        campaignId: campaign.id,
        campaignName: campaign.advertiser,
        signal: campaign.signal,
        reason: eligibility.reason ?? 'signal_off',
      });
      continue;
    }

    const features = extractFeatures(player, campaign, signals);
    const pCTR = predictClick(weights, features);
    candidates.push({
      campaignId: campaign.id,
      campaignName: campaign.advertiser,
      advertiser: campaign.product,
      signal: campaign.signal,
      bidCpm: campaign.bidCpm,
      pCTR,
      score: campaign.bidCpm * pCTR,
      blocks: featureContributions(features, weights),
    });
  }

  candidates.sort((a, b) => b.score - a.score || b.bidCpm - a.bidCpm || a.campaignId.localeCompare(b.campaignId));

  return {
    id: meta.id,
    at: meta.at,
    playerId: player.id,
    signals: { ...signals },
    consented: player.crossApp.consented,
    candidates,
    winner: candidates[0] ?? null,
    excluded,
    source: meta.source,
    holdout: meta.holdout === true,
  };
}
