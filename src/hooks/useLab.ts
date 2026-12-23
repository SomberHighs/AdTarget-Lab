import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { SIM_BASE_INTERVAL_MS } from '../engine/constants';
import {
  createFreshState,
  retrainState,
  toggleCampaignState,
  toggleConsentState,
  toggleSignalState,
} from '../engine/lab';
import { completeGameAd, executeAdRequest, prepareGameAd, simulateAutoTick } from '../engine/simulation';
import { clearSnapshot, loadSnapshot, saveSnapshot } from '../engine/storage';
import { runSignalStudy } from '../engine/study';
import type { LabState, PendingGameAd, SignalKey, SignalStudyResult } from '../engine/types';

const GAME_OFFER_TTL_MS = 15 * 60 * 1000;
const MAX_PENDING_GAME_OFFERS = 64;

function prunePendingGameOffers(offers: Map<string, PendingGameAd>, now: number) {
  for (const [offerId, pending] of offers) {
    if (now - pending.at > GAME_OFFER_TTL_MS) offers.delete(offerId);
  }
  while (offers.size >= MAX_PENDING_GAME_OFFERS) {
    const oldest = offers.keys().next().value;
    if (oldest === undefined) break;
    offers.delete(oldest);
  }
}

type Action =
  | { type: 'TICK'; now: number }
  | { type: 'TOGGLE_RUNNING' }
  | { type: 'SET_SPEED'; speed: number }
  | { type: 'TOGGLE_SIGNAL'; key: SignalKey }
  | { type: 'TOGGLE_ONLINE' }
  | { type: 'SET_HOLDOUT_RATE'; rate: number }
  | { type: 'SELECT_PLAYER'; playerId: string }
  | { type: 'SEND_REQUEST'; now: number }
  | { type: 'TOGGLE_CONSENT'; playerId: string }
  | { type: 'TOGGLE_CAMPAIGN'; campaignId: string }
  | { type: 'RETRAIN' }
  | { type: 'SET_STUDY'; study: SignalStudyResult }
  | { type: 'COMPLETE_GAME_AD'; pending: PendingGameAd; clicked: boolean }
  | { type: 'RESET' };

function reducer(state: LabState, action: Action): LabState {
  switch (action.type) {
    case 'TICK':
      return state.running ? simulateAutoTick(state, action.now) : state;
    case 'TOGGLE_RUNNING':
      return { ...state, running: !state.running };
    case 'SET_SPEED':
      return { ...state, speed: action.speed };
    case 'TOGGLE_SIGNAL':
      return toggleSignalState(state, action.key);
    case 'TOGGLE_ONLINE':
      return { ...state, onlineLearning: !state.onlineLearning };
    case 'SET_HOLDOUT_RATE':
      return {
        ...state,
        holdout: { ...state.holdout, rate: Math.min(1, Math.max(0, action.rate)) },
      };
    case 'SELECT_PLAYER':
      return { ...state, selectedPlayerId: action.playerId };
    case 'SEND_REQUEST':
      return executeAdRequest(state, state.selectedPlayerId, action.now, 'manual');
    case 'TOGGLE_CONSENT':
      return toggleConsentState(state, action.playerId);
    case 'TOGGLE_CAMPAIGN':
      return toggleCampaignState(state, action.campaignId);
    case 'RETRAIN':
      return retrainState(state);
    case 'SET_STUDY':
      return { ...state, study: action.study };
    case 'COMPLETE_GAME_AD':
      return completeGameAd(state, action.pending, action.clicked);
    case 'RESET':
      clearSnapshot();
      return createFreshState();
    default:
      return state;
  }
}

function init(): LabState {
  const saved = loadSnapshot();
  if (saved) return saved;
  return createFreshState();
}

export function useLab() {
  const [state, dispatch] = useReducer(reducer, undefined, init);
  const [training, setTraining] = useState(false);
  const [studying, setStudying] = useState(false);
  const stateRef = useRef(state);
  stateRef.current = state;
  const pendingGameOffers = useRef(new Map<string, PendingGameAd>());
  const gameOfferSequence = useRef(0);

  // Advance the live simulation. Each tick serves one ad request.
  useEffect(() => {
    if (!state.running) return;
    const intervalMs = Math.max(70, Math.round(SIM_BASE_INTERVAL_MS / Math.max(0.25, state.speed)));
    const timer = window.setInterval(() => dispatch({ type: 'TICK', now: Date.now() }), intervalMs);
    return () => window.clearInterval(timer);
  }, [state.running, state.speed]);

  // Persist a snapshot at most once per second, plus on close.
  useEffect(() => {
    const persist = () => saveSnapshot(stateRef.current);
    const timer = window.setInterval(persist, 1200);
    window.addEventListener('beforeunload', persist);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('beforeunload', persist);
      persist();
    };
  }, []);

  // Answer ad offers and outcomes that arrive through the Electron Unity bridge.
  useEffect(() => {
    const bridge = window.adtargetDesktop;
    if (!bridge) return;

    bridge.setBridgeHandler((call): DesktopBridgeReply => {
      try {
        const payload = call.payload ?? {};
        if (call.kind === 'ad-request') {
          const playerId = typeof payload.playerId === 'string' ? payload.playerId.trim() : '';
          const current = stateRef.current;
          if (!current.players.some((player) => player.id === playerId)) {
            throw new Error(`Unknown playerId "${playerId}". Use one of: ${current.players.map((player) => player.id).join(', ')}.`);
          }
          const now = Date.now();
          prunePendingGameOffers(pendingGameOffers.current, now);
          gameOfferSequence.current += 1;
          const offerId = `game-${now.toString(36)}-${gameOfferSequence.current}`;
          const { offer, pending } = prepareGameAd(current, playerId, now, offerId);
          if (offer.filled) {
            pendingGameOffers.current.set(offerId, pending);
          } else {
            dispatch({ type: 'COMPLETE_GAME_AD', pending, clicked: false });
          }
          return { ok: true, result: { offer } };
        }

        if (call.kind === 'ad-outcome') {
          const offerId = typeof payload.offerId === 'string' ? payload.offerId.trim() : '';
          const clicked = payload.clicked;
          if (typeof clicked !== 'boolean') throw new Error('clicked must be true or false.');
          const pending = pendingGameOffers.current.get(offerId);
          if (!pending) throw new Error('Unknown or expired offerId. Request a new ad.');
          if (Date.now() - pending.at > GAME_OFFER_TTL_MS) {
            pendingGameOffers.current.delete(offerId);
            throw new Error('Unknown or expired offerId. Request a new ad.');
          }
          pendingGameOffers.current.delete(offerId);
          dispatch({ type: 'COMPLETE_GAME_AD', pending, clicked });
          return { ok: true, result: { accepted: true } };
        }

        throw new Error(`Unknown bridge call: ${String(call.kind)}`);
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : 'The bridge call failed.' };
      }
    });

    return () => bridge.setBridgeHandler(null);
  }, []);

  const toggleRunning = useCallback(() => dispatch({ type: 'TOGGLE_RUNNING' }), []);
  const setSpeed = useCallback((speed: number) => dispatch({ type: 'SET_SPEED', speed }), []);
  const toggleSignal = useCallback((key: SignalKey) => dispatch({ type: 'TOGGLE_SIGNAL', key }), []);
  const toggleOnline = useCallback(() => dispatch({ type: 'TOGGLE_ONLINE' }), []);
  const setHoldoutRate = useCallback((rate: number) => dispatch({ type: 'SET_HOLDOUT_RATE', rate }), []);
  const selectPlayer = useCallback((playerId: string) => dispatch({ type: 'SELECT_PLAYER', playerId }), []);
  const sendRequest = useCallback(() => dispatch({ type: 'SEND_REQUEST', now: Date.now() }), []);
  const toggleConsent = useCallback((playerId: string) => dispatch({ type: 'TOGGLE_CONSENT', playerId }), []);
  const toggleCampaign = useCallback((campaignId: string) => dispatch({ type: 'TOGGLE_CAMPAIGN', campaignId }), []);

  const retrain = useCallback(() => {
    if (training) return;
    setTraining(true);
    window.setTimeout(() => {
      dispatch({ type: 'RETRAIN' });
      setTraining(false);
    }, 40);
  }, [training]);

  const runStudy = useCallback(() => {
    if (studying) return;
    setStudying(true);
    window.setTimeout(() => {
      dispatch({ type: 'SET_STUDY', study: runSignalStudy() });
      setStudying(false);
    }, 40);
  }, [studying]);

  const reset = useCallback(() => {
    pendingGameOffers.current.clear();
    dispatch({ type: 'RESET' });
  }, []);

  return {
    state,
    training,
    studying,
    actions: {
      toggleRunning,
      setSpeed,
      toggleSignal,
      toggleOnline,
      setHoldoutRate,
      selectPlayer,
      sendRequest,
      toggleConsent,
      toggleCampaign,
      retrain,
      runStudy,
      reset,
    },
  };
}

export type LabActions = ReturnType<typeof useLab>['actions'];
