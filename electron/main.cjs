'use strict';

const { app, BrowserWindow, Menu, ipcMain, shell } = require('electron');
const path = require('node:path');
const { createBridgeServer, DEFAULT_BRIDGE_PORT } = require('./bridge-server.cjs');

const APP_NAME = 'AdTarget Lab';
const DEV_URL = process.env.VITE_DEV_SERVER_URL;
const envPort = Number(process.env.ADTARGET_BRIDGE_PORT);
const BRIDGE_PORT =
  Number.isInteger(envPort) && envPort > 0 && envPort < 65536 ? envPort : DEFAULT_BRIDGE_PORT;

app.setName(APP_NAME);
if (process.platform === 'win32') app.setAppUserModelId('com.adtargetlab.desktop');

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  /** @type {BrowserWindow | null} */
  let mainWindow = null;
  /** @type {Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void; timer: NodeJS.Timeout }>} */
  const pendingCalls = new Map();
  let callSequence = 0;

  const callError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
  };

  const rejectPendingCalls = (message, statusCode = 500) => {
    for (const pending of pendingCalls.values()) {
      clearTimeout(pending.timer);
      pending.reject(callError(message, statusCode));
    }
    pendingCalls.clear();
  };

  const openExternal = (url) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
  };

  const callRenderer = (kind, payload) =>
    new Promise((resolve, reject) => {
      if (!mainWindow || mainWindow.isDestroyed() || mainWindow.webContents.isDestroyed()) {
        reject(callError('AdTarget Lab window is not ready.', 503));
        return;
      }
      callSequence += 1;
      const id = callSequence;
      const timer = setTimeout(() => {
        pendingCalls.delete(id);
        reject(callError('AdTarget Lab did not answer in time.', 504));
      }, 8000);
      pendingCalls.set(id, { resolve, reject, timer });
      try {
        mainWindow.webContents.send('bridge:call', { id, kind, payload });
      } catch {
        clearTimeout(timer);
        pendingCalls.delete(id);
        reject(callError('Could not reach the AdTarget Lab window.', 503));
      }
    });

  ipcMain.on('bridge:result', (_event, id, response) => {
    const callId = Number(id);
    const pending = pendingCalls.get(callId);
    if (!pending) return;
    clearTimeout(pending.timer);
    pendingCalls.delete(callId);
    if (response && response.ok) {
      pending.resolve(response.result);
    } else {
      const statusCode =
        Number.isInteger(response?.statusCode) && response.statusCode >= 400 && response.statusCode <= 599
          ? response.statusCode
          : 400;
      pending.reject(callError(response?.error || 'The bridge call failed in AdTarget Lab.', statusCode));
    }
  });

  const bridge = createBridgeServer({
    callRenderer,
    port: BRIDGE_PORT,
    info: { version: app.getVersion() },
  });
  ipcMain.handle('bridge:status', () => bridge.status());

  const createWindow = () => {
    mainWindow = new BrowserWindow({
      width: 1480,
      height: 980,
      minWidth: 1180,
      minHeight: 740,
      show: false,
      backgroundColor: '#F4F1E8',
      title: APP_NAME,
      icon: path.join(__dirname, 'icon.png'),
      webPreferences: {
        preload: path.join(__dirname, 'preload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: false,
      },
    });

    mainWindow.once('ready-to-show', () => mainWindow?.show());
    mainWindow.on('closed', () => {
      mainWindow = null;
      rejectPendingCalls('AdTarget Lab window closed.', 503);
    });

    // The app is fully local. Block navigation away from its own files.
    mainWindow.webContents.on('will-navigate', (event, url) => {
      const isAppFile = DEV_URL ? url.startsWith(DEV_URL) : url.startsWith('file://');
      if (!isAppFile) {
        event.preventDefault();
        openExternal(url);
      }
    });
    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
      openExternal(url);
      return { action: 'deny' };
    });

    const page = DEV_URL
      ? mainWindow.loadURL(DEV_URL)
      : mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
    page.catch((error) => {
      console.error('Could not load the AdTarget Lab page:', error);
      mainWindow?.show();
    });
  };

  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null);
    await bridge.start();
    createWindow();
  });

  app.on('will-quit', () => {
    rejectPendingCalls('AdTarget Lab is closing.', 503);
    void bridge.stop();
  });

  app.on('window-all-closed', () => {
    app.quit();
  });
}
