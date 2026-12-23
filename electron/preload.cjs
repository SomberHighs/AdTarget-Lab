'use strict';

const { contextBridge, ipcRenderer } = require('electron');

// The renderer owns the engine state. The main process sends bridge calls here,
// and this preload returns the renderer's answer over IPC.
//
// The renderer returns a plain { ok, result } or { ok, error } envelope instead
// of throwing. That keeps error messages intact when they cross the isolated
// world boundary, and lets the main process keep the right HTTP status code.
let bridgeHandler = null;

function sendCallError(id, message, statusCode) {
  ipcRenderer.send('bridge:result', id, { ok: false, error: message, statusCode });
}

ipcRenderer.on('bridge:call', async (_event, call) => {
  if (!call || typeof call.id !== 'number') return;
  if (!bridgeHandler) {
    sendCallError(call.id, 'AdTarget Lab is not ready. Try again in a moment.', 503);
    return;
  }
  try {
    const reply = await bridgeHandler(call);
    if (reply && reply.ok === true) {
      ipcRenderer.send('bridge:result', call.id, { ok: true, result: reply.result });
      return;
    }
    if (reply && reply.ok === false) {
      const message =
        typeof reply.error === 'string' && reply.error
          ? reply.error
          : 'The bridge call failed in AdTarget Lab.';
      sendCallError(call.id, message, 400);
      return;
    }
    sendCallError(call.id, 'AdTarget Lab returned an invalid bridge reply.', 500);
  } catch (error) {
    const message =
      error && typeof error.message === 'string' && error.message
        ? error.message
        : 'The bridge call failed in AdTarget Lab.';
    sendCallError(call.id, message, 500);
  }
});

contextBridge.exposeInMainWorld('adtargetDesktop', {
  desktop: true,
  platform: process.platform,
  getBridgeStatus: () => ipcRenderer.invoke('bridge:status'),
  setBridgeHandler: (handler) => {
    bridgeHandler = typeof handler === 'function' ? handler : null;
  },
});
