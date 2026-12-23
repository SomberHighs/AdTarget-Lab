import { MAX_AUCTIONS, MAX_EVENTS, MAX_TRAFFIC_BUCKETS, NO_SIGNALS, TRAFFIC_BUCKET_MS } from './constants';
import { buildAuction } from './auction';
import { trueClickProbability } from './data';
import { extractFeatures } from './features';
import { addArmOutcome, assignHoldout, recordHoldoutRequest } from './holdout';
import { onlineUpdate } from './model';
import { nextRandom } from './random';
import type {
  AdRequestSource,
  AuctionCandidate,
  AuctionResult,
  Campaign,
  FeedEvent,
  GameAdOffer,
  LabState,
  PendingGameAd,
  Player,
  ServedAd,
  TrafficBucket,
} from './types';

function addTraffic(
  traffic: TrafficBucket[],
  at: number,
  delta: { impressions: number; clicks: number; conversions: number; revenue: number },
): TrafficBucket[] {
  const bucketStart = Math.floor(at / TRAFFIC_BUCKET_MS) * TRAFFIC_BUCKET_MS;
  const existingIndex = traffic.findIndex((bucket) => bucket.t === bucketStart);
  let next: TrafficBucket[];
  if (existingIndex >= 0) {
    next = traffic.slice();
    const current = next[existingIndex];
    next[existingIndex] = {
      t: current.t,
      impressions: current.impressions + delta.impressions,
      clicks: current.clicks + delta.clicks,
      conversions: current.conversions + delta.conversions,
      revenue: current.revenue + delta.revenue,
    };
  } else {
    next = [...traffic, { t: bucketStart, ...delta }];
  }
  next.sort((a, b) => a.t - b.t);
  return next.slice(-MAX_TRAFFIC_BUCKETS);
}

function updateCampaign(campaigns: Campaign[], winnerId: string, patch: Partial<Campaign>): Campaign[] {
  return campaigns.map((campaign) => (campaign.id === winnerId ? { ...campaign, ...patch } : campaign));
}

function updatePlayer(players: Player[], playerId: string, clicked: boolean): Player[] {
  return players.map((player) =>
    player.id === playerId
      ? {
          ...player,
          runtime: {
            impressions: player.runtime.impressions + 1,
            clicks: player.runtime.clicks + (clicked ? 1 : 0),
          },
        }
      : player,
  );
}

function recordUnfilledRequest(
  state: LabState,
  player: Player,
  auction: AuctionResult,
  requestNumber: number,
): LabState {
  const requestId = auction.id;
  const at = auction.at;
  const event: FeedEvent = {
    id: `event-${requestId}`,
    requestId,
    at,
    playerId: player.id,
    playerName: player.name,
    campaignId: null,
    campaignName: null,
    advertiser: null,
    signal: null,
    filled: false,
    clicked: false,
    converted: false,
    revenue: 0,
    pCTR: 0,
    bidCpm: 0,
    source: auction.source,
    holdout: auction.holdout === true,
  };
  const served: ServedAd = {
    requestId,
    servedAt: at,
    source: auction.source,
    result: auction,
    clicked: false,
    converted: false,
    truePClick: 0,
    revenue: 0,
    modelUpdated: false,
  };
  const holdoutState =
    auction.source === 'auto' && auction.holdout === true
      ? { ...state.holdout, stats: recordHoldoutRequest(state.holdout.stats, false) }
      : state.holdout;
  return {
    ...state,
    holdout: holdoutState,
    totals: { ...state.totals, requests: requestNumber, unfilled: state.totals.unfilled + 1 },
    events: [event, ...state.events].slice(0, MAX_EVENTS),
    recentAuctions: [auction, ...state.recentAuctions].slice(0, MAX_AUCTIONS),
    playerLastAd: { ...state.playerLastAd, [player.id]: served },
  };
}

function recordFilledRequest(
  state: LabState,
  player: Player,
  campaign: Campaign,
  auction: AuctionResult,
  requestNumber: number,
  clicked: boolean,
  rngState: number,
  truePClick: number,
  features: number[],
): LabState {
  const winner = auction.winner as AuctionCandidate;
  const at = auction.at;
  const requestId = auction.id;

  let nextRngState = rngState;
  let converted = false;
  if (clicked) {
    const conversionDraw = nextRandom(nextRngState);
    nextRngState = conversionDraw.seed;
    converted = conversionDraw.value < campaign.conversionRate;
  }

  const cost = winner.bidCpm / 1000;
  const modelUpdated = state.onlineLearning;
  let weights = state.weights;
  let onlineUpdates = state.modelMeta.onlineUpdates;
  if (modelUpdated) {
    weights = onlineUpdate(weights, features, clicked ? 1 : 0);
    onlineUpdates += 1;
  }

  let holdoutStats = state.holdout.stats;
  if (auction.source === 'auto') {
    if (auction.holdout === true) {
      holdoutStats = addArmOutcome(recordHoldoutRequest(holdoutStats, true), 'holdout', clicked, converted, cost);
    } else if (winner.signal !== 'broad') {
      holdoutStats = addArmOutcome(holdoutStats, winner.signal, clicked, converted, cost);
    }
  }

  const nextCampaigns = updateCampaign(state.campaigns, campaign.id, {
    spent: campaign.spent + cost,
    impressions: campaign.impressions + 1,
    predictedClickSum: campaign.predictedClickSum + winner.pCTR,
    clicks: campaign.clicks + (clicked ? 1 : 0),
    conversions: campaign.conversions + (converted ? 1 : 0),
  });
  const nextPlayers = updatePlayer(state.players, player.id, clicked);

  const event: FeedEvent = {
    id: `event-${requestId}`,
    requestId,
    at,
    playerId: player.id,
    playerName: player.name,
    campaignId: campaign.id,
    campaignName: campaign.advertiser,
    advertiser: campaign.product,
    signal: campaign.signal,
    filled: true,
    clicked,
    converted,
    revenue: cost,
    pCTR: winner.pCTR,
    bidCpm: winner.bidCpm,
    source: auction.source,
    holdout: auction.holdout === true,
  };

  const served: ServedAd = {
    requestId,
    servedAt: at,
    source: auction.source,
    result: auction,
    clicked,
    converted,
    truePClick,
    revenue: cost,
    modelUpdated,
  };

  const traffic = addTraffic(state.traffic, at, {
    impressions: 1,
    clicks: clicked ? 1 : 0,
    conversions: converted ? 1 : 0,
    revenue: cost,
  });

  return {
    ...state,
    campaigns: nextCampaigns,
    players: nextPlayers,
    weights,
    modelMeta: { ...state.modelMeta, onlineUpdates },
    holdout: { ...state.holdout, stats: holdoutStats },
    totals: {
      requests: requestNumber,
      impressions: state.totals.impressions + 1,
      clicks: state.totals.clicks + (clicked ? 1 : 0),
      conversions: state.totals.conversions + (converted ? 1 : 0),
      revenue: state.totals.revenue + cost,
      unfilled: state.totals.unfilled,
      predictedClickSum: state.totals.predictedClickSum + winner.pCTR,
    },
    traffic,
    events: [event, ...state.events].slice(0, MAX_EVENTS),
    recentAuctions: [auction, ...state.recentAuctions].slice(0, MAX_AUCTIONS),
    playerLastAd: { ...state.playerLastAd, [player.id]: served },
    rngState: nextRngState,
  };
}

/**
 * Serve one simulated ad request end-to-end:
 * auction → impression → sampled click/conversion → online model step → logs.
 */
export function executeAdRequest(
  state: LabState,
  playerId: string,
  at: number,
  source: AdRequestSource,
): LabState {
  const player = state.players.find((item) => item.id === playerId) ?? state.players[0];
  const requestNumber = state.totals.requests + 1;
  const requestId = `${Math.floor(at).toString(36)}-${player.id}-${requestNumber}`;

  // Only automatic live traffic joins the randomized holdout. Manual and Unity
  // requests stay deterministic so the simulator and game stay inspectable.
  let requestState = state;
  let holdout = false;
  if (source === 'auto') {
    const assignment = assignHoldout(state.holdout);
    holdout = assignment.holdout;
    requestState = { ...state, holdout: { ...state.holdout, rngState: assignment.rngState } };
  }
  const auctionSignals = holdout ? NO_SIGNALS : state.signals;

  const auction = buildAuction(player, requestState.campaigns, auctionSignals, requestState.weights, {
    id: requestId,
    at,
    source,
    holdout,
  });

  const winner = auction.winner;
  if (!winner) return recordUnfilledRequest(requestState, player, auction, requestNumber);

  const campaign = state.campaigns.find((item) => item.id === winner.campaignId) as Campaign;
  const truePClick = trueClickProbability(player, campaign);
  const clickDraw = nextRandom(requestState.rngState);
  const clicked = clickDraw.value < truePClick;
  const features = extractFeatures(player, campaign, auctionSignals);

  return recordFilledRequest(
    requestState,
    player,
    campaign,
    auction,
    requestNumber,
    clicked,
    clickDraw.seed,
    truePClick,
    features,
  );
}

/**
 * Build an ad offer for the Unity bridge from the current lab state.
 * This does not change the lab state. The game reports the click or skip later.
 */
export function prepareGameAd(
  state: LabState,
  playerId: string,
  at: number,
  offerId: string,
): { offer: GameAdOffer; pending: PendingGameAd } {
  const player = state.players.find((item) => item.id === playerId) ?? state.players[0];
  const auction = buildAuction(player, state.campaigns, state.signals, state.weights, {
    id: offerId,
    at,
    source: 'game',
    holdout: false,
  });
  const winner = auction.winner;
  const campaign = winner ? state.campaigns.find((item) => item.id === winner.campaignId) ?? null : null;
  const features = winner && campaign ? extractFeatures(player, campaign, state.signals) : null;

  const offer: GameAdOffer = {
    offerId,
    filled: Boolean(winner && campaign),
    playerId: player.id,
    playerName: player.name,
    ad:
      winner && campaign
        ? {
            campaignId: campaign.id,
            brand: campaign.advertiser,
            product: campaign.product,
            headline: campaign.headline,
            body: campaign.body,
            cta: campaign.cta,
            signal: campaign.signal,
            bidCpm: winner.bidCpm,
            pCTR: winner.pCTR,
            accent: campaign.accent,
            accent2: campaign.accent2,
            ink: campaign.ink,
            motif: campaign.motif,
          }
        : null,
  };

  return {
    offer,
    pending: {
      playerId: player.id,
      at,
      auction,
      features,
    },
  };
}

/**
 * Complete a Unity game request with the click or skip reported by the game.
 * The auction is the frozen offer from prepareGameAd.
 */
export function completeGameAd(state: LabState, pending: PendingGameAd, clicked: boolean): LabState {
  const player = state.players.find((item) => item.id === pending.playerId) ?? state.players[0];
  const requestNumber = state.totals.requests + 1;
  const requestId = `${Math.floor(pending.at).toString(36)}-${player.id}-${requestNumber}`;
  const auction: AuctionResult = { ...pending.auction, id: requestId };

  const winner = auction.winner;
  if (!winner) return recordUnfilledRequest(state, player, auction, requestNumber);

  const campaign = state.campaigns.find((item) => item.id === winner.campaignId) as Campaign;
  const features = pending.features ?? extractFeatures(player, campaign, state.signals);
  return recordFilledRequest(
    state,
    player,
    campaign,
    auction,
    requestNumber,
    clicked,
    state.rngState,
    trueClickProbability(player, campaign),
    features,
  );
}

/** Pick a random player uniformly, advancing the persistent LCG seed. */
function chooseRandomPlayer(state: LabState): { playerId: string; rngState: number } {
  const draw = nextRandom(state.rngState);
  const player = state.players[Math.floor(draw.value * state.players.length) % state.players.length];
  return { playerId: player.id, rngState: draw.seed };
}

export function simulateAutoTick(state: LabState, at: number): LabState {
  const selection = chooseRandomPlayer(state);
  return executeAdRequest({ ...state, rngState: selection.rngState }, selection.playerId, at, 'auto');
}

/** Fill the recent traffic window so the dashboard starts with a live-looking history. */
export function runWarmup(state: LabState, now: number, ticks: number, spanMs: number): LabState {
  let next = state;
  const start = now - spanMs;
  for (let i = 0; i < ticks; i += 1) {
    const at = start + ((i + 1) / ticks) * spanMs;
    next = simulateAutoTick(next, at);
  }
  return next;
}
