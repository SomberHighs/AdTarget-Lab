import { createRequire } from 'node:module';
import { afterEach, describe, expect, it } from 'vitest';

interface BridgeStatus {
  running: boolean;
  host: string;
  port: number;
  url: string;
  error: string | null;
}

type RendererCall = (kind: string, payload: Record<string, unknown>) => Promise<unknown>;

interface BridgeServer {
  start: () => Promise<BridgeStatus>;
  stop: () => Promise<void>;
  status: () => BridgeStatus;
}

const require = createRequire(import.meta.url);
const { createBridgeServer } = require('../../electron/bridge-server.cjs') as {
  createBridgeServer: (options: {
    callRenderer: RendererCall;
    info?: Record<string, unknown>;
    port?: number;
    host?: string;
  }) => BridgeServer;
};

let bridge: BridgeServer | null = null;

afterEach(async () => {
  if (bridge) {
    await bridge.stop();
    bridge = null;
  }
});

function rendererError(message: string, statusCode?: number): Error {
  const error = new Error(message) as Error & { statusCode?: number };
  if (statusCode) error.statusCode = statusCode;
  return error;
}

describe('Unity HTTP bridge', () => {
  it('answers health, ad request, and ad outcome calls through the renderer', async () => {
    const calls: Array<{ kind: string; payload: Record<string, unknown> }> = [];
    bridge = createBridgeServer({
      port: 0,
      info: { version: 'test' },
      callRenderer: async (kind, payload) => {
        calls.push({ kind, payload });
        if (kind === 'ad-request') {
          return {
            offer: {
              offerId: 'game-1',
              filled: true,
              playerId: 'maya',
              playerName: 'Maya Chen',
              ad: { brand: 'FitFuel', headline: 'Fuel the next rep.' },
            },
          };
        }
        return { accepted: true };
      },
    });

    const status = await bridge.start();
    expect(status.running).toBe(true);
    expect(status.error).toBeNull();
    expect(status.port).toBeGreaterThan(0);

    const healthRes = await fetch(`${status.url}/api/health`);
    expect(healthRes.status).toBe(200);
    expect(await healthRes.json()).toEqual({ ok: true, app: 'AdTarget Lab', version: 'test', bridge: true });

    const offerRes = await fetch(`${status.url}/api/ad-request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playerId: 'maya' }),
    });
    expect(offerRes.status).toBe(200);
    expect(await offerRes.json()).toMatchObject({ offerId: 'game-1', filled: true, playerId: 'maya' });

    const outcomeRes = await fetch(`${status.url}/api/ad-outcome`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ offerId: 'game-1', clicked: true }),
    });
    expect(outcomeRes.status).toBe(200);
    expect(await outcomeRes.json()).toEqual({ ok: true });

    expect(calls).toEqual([
      { kind: 'ad-request', payload: { playerId: 'maya' } },
      { kind: 'ad-outcome', payload: { offerId: 'game-1', clicked: true } },
    ]);
  });

  it('rejects bad input, unknown routes, and renderer errors with clear status codes', async () => {
    bridge = createBridgeServer({
      port: 0,
      callRenderer: async () => {
        throw rendererError('AdTarget Lab window is not ready.', 503);
      },
    });
    const status = await bridge.start();

    const healthPost = await fetch(`${status.url}/api/health`, { method: 'POST' });
    expect(healthPost.status).toBe(405);

    const badJson = await fetch(`${status.url}/api/ad-request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{',
    });
    expect(badJson.status).toBe(400);

    const noPlayer = await fetch(`${status.url}/api/ad-request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(noPlayer.status).toBe(400);

    const noOutcomeFields = await fetch(`${status.url}/api/ad-outcome`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ offerId: 'game-1' }),
    });
    expect(noOutcomeFields.status).toBe(400);

    const unknown = await fetch(`${status.url}/api/nope`);
    expect(unknown.status).toBe(404);
    expect(await unknown.json()).toHaveProperty('error');

    const notReady = await fetch(`${status.url}/api/ad-request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playerId: 'maya' }),
    });
    expect(notReady.status).toBe(503);
    expect(await notReady.json()).toEqual({ error: 'AdTarget Lab window is not ready.' });
  });

  it('rejects browser-origin and non-JSON requests before they reach the renderer', async () => {
    let calls = 0;
    bridge = createBridgeServer({
      port: 0,
      callRenderer: async () => {
        calls += 1;
        return { offer: { offerId: 'game-1' } };
      },
    });
    const status = await bridge.start();

    const fromBrowser = await fetch(`${status.url}/api/ad-request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://example.com' },
      body: JSON.stringify({ playerId: 'maya' }),
    });
    expect(fromBrowser.status).toBe(403);
    expect(await fromBrowser.json()).toHaveProperty('error');

    const plainText = await fetch(`${status.url}/api/ad-request`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ playerId: 'maya' }),
    });
    expect(plainText.status).toBe(415);
    expect(await plainText.json()).toEqual({ error: 'Set Content-Type to application/json.' });

    const noType = await fetch(`${status.url}/api/ad-outcome`, {
      method: 'POST',
      body: JSON.stringify({ offerId: 'game-1', clicked: true }),
    });
    expect(noType.status).toBe(415);

    expect(calls).toBe(0);
  });
});
