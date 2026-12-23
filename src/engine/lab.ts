import { ALL_SIGNALS, INITIAL_RNG_SEED, STATE_VERSION, WARMUP_SPAN_MS, WARMUP_TICKS } from './constants';
import { FEATURE_COUNT } from './features';
import { createDefaultHoldoutState } from './holdout';
import { buildDataset, createCampaigns, createPlayers } from './data';
import { trainLinearModel } from './model';
import { runWarmup } from './simulation';
import type { LabState, ModelMeta, SignalKey, Signals } from './types';

const INITIAL_DATA_SEED = 20261200;
const BATCH_TRAIN_SIZE = 16000;
const BATCH_TEST_SIZE = 4000;
const BATCH_EPOCHS = 22;

function fitModel(seed: number, signals: Signals): { weights: number[]; modelMeta: ModelMeta } {
  const dataset = buildDataset(seed, BATCH_TRAIN_SIZE, BATCH_TEST_SIZE);
  const result = trainLinearModel(dataset.train, dataset.test, signals, {
    epochs: BATCH_EPOCHS,
    learningRate: 0.05,
    batchSize: 96,
    seed,
  });
  return {
    weights: result.weights,
    modelMeta: {
      trainedAt: Date.now(),
      trainedSignals: { ...signals },
      trainingSize: dataset.train.length,
      testSize: dataset.test.length,
      epochs: BATCH_EPOCHS,
      featureCount: FEATURE_COUNT,
      metrics: result.metrics,
      history: result.history,
      onlineUpdates: 0,
      dataSeed: seed,
    },
  };
}

export function createBaseState(): LabState {
  const trained = fitModel(INITIAL_DATA_SEED, ALL_SIGNALS);
  return {
    version: STATE_VERSION,
    signals: { ...ALL_SIGNALS },
    players: createPlayers(),
    campaigns: createCampaigns(),
    weights: trained.weights,
    modelMeta: trained.modelMeta,
    totals: {
      requests: 0,
      impressions: 0,
      clicks: 0,
      conversions: 0,
      revenue: 0,
      unfilled: 0,
      predictedClickSum: 0,
    },
    traffic: [],
    events: [],
    recentAuctions: [],
    playerLastAd: {},
    rngState: INITIAL_RNG_SEED,
    onlineLearning: true,
    running: true,
    speed: 1,
    selectedPlayerId: 'maya',
    study: null,
    holdout: createDefaultHoldoutState(),
  };
}

export function createFreshState(): LabState {
  const base = createBaseState();
  // Warm-up uses the same request density as 1x live traffic: 230 requests in 70s.
  return runWarmup(base, Date.now(), WARMUP_TICKS, WARMUP_SPAN_MS);
}

/** Refit the batch model with the active signals and a fresh historical sample. */
export function retrainState(state: LabState): LabState {
  const trained = fitModel(state.modelMeta.dataSeed + 1, state.signals);
  return { ...state, ...trained };
}

export function toggleSignalState(state: LabState, key: SignalKey): LabState {
  return { ...state, signals: { ...state.signals, [key]: !state.signals[key] } };
}

export function toggleConsentState(state: LabState, playerId: string): LabState {
  return {
    ...state,
    players: state.players.map((player) =>
      player.id === playerId
        ? { ...player, crossApp: { ...player.crossApp, consented: !player.crossApp.consented } }
        : player,
    ),
  };
}

export function toggleCampaignState(state: LabState, campaignId: string): LabState {
  return {
    ...state,
    campaigns: state.campaigns.map((campaign) =>
      campaign.id === campaignId
        ? { ...campaign, status: campaign.status === 'active' ? 'paused' : 'active' }
        : campaign,
    ),
  };
}
