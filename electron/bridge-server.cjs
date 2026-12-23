'use strict';

const http = require('node:http');

const DEFAULT_BRIDGE_PORT = 4317;
const MAX_BODY_BYTES = 64 * 1024;

function httpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

function contentTypeIsJson(req) {
  const raw = req.headers['content-type'];
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== 'string') return false;
  return value.split(';', 1)[0].trim().toLowerCase() === 'application/json';
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(httpError(413, 'Request body is too large.'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (size === 0) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
          reject(httpError(400, 'Send a JSON object.'));
          return;
        }
        resolve(parsed);
      } catch {
        reject(httpError(400, 'Request body is not valid JSON.'));
      }
    });
    req.on('error', reject);
  });
}

/**
 * Local HTTP bridge for the Unity test game.
 * The desktop renderer owns the engine state, so each HTTP call is passed to it
 * through callRenderer and answered over IPC.
 */
function createBridgeServer({
  callRenderer,
  info = {},
  host = '127.0.0.1',
  port = DEFAULT_BRIDGE_PORT,
} = {}) {
  if (typeof callRenderer !== 'function') throw new TypeError('callRenderer is required.');

  const state = {
    running: false,
    host,
    port,
    url: `http://${host}:${port}`,
    error: null,
  };

  const server = http.createServer(async (req, res) => {
    try {
      // Browser pages send an Origin header. Reject them so a web page cannot
      // change lab state through the local bridge. Unity and local HTTP clients
      // do not send this header.
      if (req.headers.origin) {
        sendJson(res, 403, {
          error: 'Browser-origin requests are not allowed. Call the bridge from the Unity game or a local HTTP client.',
        });
        return;
      }

      const pathname = new URL(req.url ?? '/', 'http://127.0.0.1').pathname;

      if (pathname === '/api/health') {
        if (req.method !== 'GET') {
          sendJson(res, 405, { error: 'Use GET /api/health.' });
          return;
        }
        sendJson(res, 200, { ok: true, app: 'AdTarget Lab', ...info, bridge: true });
        return;
      }

      if (pathname === '/api/ad-request') {
        if (req.method !== 'POST') {
          sendJson(res, 405, { error: 'Use POST /api/ad-request.' });
          return;
        }
        if (!contentTypeIsJson(req)) {
          sendJson(res, 415, { error: 'Set Content-Type to application/json.' });
          return;
        }
        const body = await readJsonBody(req);
        const playerId = typeof body.playerId === 'string' ? body.playerId.trim() : '';
        if (!playerId) {
          sendJson(res, 400, { error: 'Send JSON with a playerId, for example {"playerId":"maya"}.' });
          return;
        }
        const result = await callRenderer('ad-request', { playerId });
        if (!result || !result.offer) {
          sendJson(res, 500, { error: 'AdTarget Lab returned no offer.' });
          return;
        }
        sendJson(res, 200, result.offer);
        return;
      }

      if (pathname === '/api/ad-outcome') {
        if (req.method !== 'POST') {
          sendJson(res, 405, { error: 'Use POST /api/ad-outcome.' });
          return;
        }
        if (!contentTypeIsJson(req)) {
          sendJson(res, 415, { error: 'Set Content-Type to application/json.' });
          return;
        }
        const body = await readJsonBody(req);
        const offerId = typeof body.offerId === 'string' ? body.offerId.trim() : '';
        if (!offerId || typeof body.clicked !== 'boolean') {
          sendJson(res, 400, {
            error: 'Send JSON with an offerId and a boolean clicked, for example {"offerId":"game-1","clicked":true}.',
          });
          return;
        }
        await callRenderer('ad-outcome', { offerId, clicked: body.clicked });
        sendJson(res, 200, { ok: true });
        return;
      }

      sendJson(res, 404, {
        error: 'Not found. Use GET /api/health, POST /api/ad-request, or POST /api/ad-outcome.',
      });
    } catch (error) {
      const declaredCode = Number.isInteger(error?.statusCode) ? error.statusCode : 500;
      const statusCode = declaredCode >= 400 && declaredCode <= 599 ? declaredCode : 500;
      const message = error instanceof Error && error.message ? error.message : 'Bridge request failed.';
      if (!res.headersSent) sendJson(res, statusCode, { error: message });
      else res.end();
    }
  });

  const status = () => ({ ...state });

  const start = () =>
    new Promise((resolve) => {
      const onError = (error) => {
        state.running = false;
        state.error =
          error.code === 'EADDRINUSE'
            ? `Port ${port} is already in use. Set ADTARGET_BRIDGE_PORT to another port.`
            : error.message;
        resolve(status());
      };

      server.once('error', onError);
      server.listen(port, host, () => {
        server.off('error', onError);
        server.on('error', (error) => {
          state.running = false;
          state.error = error.message;
        });
        const address = server.address();
        state.running = true;
        state.error = null;
        if (address && typeof address === 'object') state.port = address.port;
        state.url = `http://${host}:${state.port}`;
        resolve(status());
      });
    });

  const stop = () =>
    new Promise((resolve) => {
      if (!server.listening) {
        state.running = false;
        resolve();
        return;
      }
      server.close(() => {
        state.running = false;
        resolve();
      });
    });

  return { start, stop, status };
}

module.exports = { createBridgeServer, DEFAULT_BRIDGE_PORT };
