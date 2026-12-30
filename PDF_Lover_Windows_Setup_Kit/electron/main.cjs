const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow = null;
let serverHandle = null;
let pendingFilePath = null;

function extractPdfArg(argv) {
  if (!Array.isArray(argv)) return null;
  for (const arg of argv) {
    if (
      typeof arg === 'string' &&
      !arg.startsWith('--') &&
      arg.toLowerCase().endsWith('.pdf') &&
      fs.existsSync(arg)
    ) {
      return arg;
    }
  }
  return null;
}

pendingFilePath = extractPdfArg(process.argv.slice(1));

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, commandLine) => {
    const fileArg = extractPdfArg(commandLine.slice(1));
    if (fileArg) {
      pendingFilePath = fileArg;
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('pdf-lover:open-file', fileArg);
      }
    }
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

function resolveAppAsset(...segments) {
  const packedPath = path.join(__dirname, '..', 'app', ...segments);
  const unpackedPath = packedPath.replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep);
  if (unpackedPath !== packedPath && fs.existsSync(unpackedPath)) {
    return unpackedPath;
  }
  return packedPath;
}

async function startLocalBackend() {
  process.env.NODE_ENV = 'production';
  const serverModulePath = resolveAppAsset('server.cjs');
  const distDir = resolveAppAsset('dist');
  const serverMod = require(serverModulePath);
  const startServer = serverMod.startServer || (serverMod.default && serverMod.default.startServer);
  if (typeof startServer !== 'function') {
    throw new Error('Could not find startServer export in bundled server.cjs');
  }
  serverHandle = await startServer({
    port: 0,
    host: '127.0.0.1',
    distDir,
    isProd: true,
  });
  return `http://127.0.0.1:${serverHandle.port}`;
}

function resolveIconPath() {
  const candidates = [
    resolveAppAsset('icon.ico'),
    path.join(__dirname, '..', 'public', 'icon.ico'),
    path.join(__dirname, '..', 'build', 'icon.ico'),
  ];
  return candidates.find((p) => fs.existsSync(p));
}

async function createWindow() {
  const baseUrl = await startLocalBackend();
  const iconPath = resolveIconPath();

  mainWindow = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 1024,
    minHeight: 680,
    title: 'PDF Lover',
    backgroundColor: '#123b70',
    icon: iconPath,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  await mainWindow.loadURL(baseUrl);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

ipcMain.handle('pdf-lover:get-pending-file', () => {
  const next = pendingFilePath;
  pendingFilePath = null;
  return next;
});

ipcMain.handle('pdf-lover:read-local-file', async (_event, filePath) => {
  if (typeof filePath !== 'string' || !filePath || !fs.existsSync(filePath)) {
    throw new Error('File does not exist');
  }
  const buf = await fs.promises.readFile(filePath);
  return {
    fileName: path.basename(filePath),
    bytes: new Uint8Array(buf),
  };
});

ipcMain.handle('pdf-lover:open-pdf-dialog', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Open PDF Document',
    properties: ['openFile'],
    filters: [{ name: 'PDF Documents', extensions: ['pdf'] }],
  });
  if (result.canceled || !result.filePaths.length) return null;
  const filePath = result.filePaths[0];
  const buf = await fs.promises.readFile(filePath);
  return {
    fileName: path.basename(filePath),
    bytes: new Uint8Array(buf),
  };
});

app.whenReady().then(createWindow).catch((err) => {
  console.error('Failed to launch PDF Lover Windows Desktop:', err);
  try {
    dialog.showErrorBox(
      'PDF Lover Failed to Start',
      `An error occurred while starting PDF Lover:\n\n${err && (err.stack || err.message || String(err))}`
    );
  } catch {
    // ignore dialog errors
  }
  app.quit();
});

app.on('window-all-closed', () => {
  if (serverHandle && serverHandle.server) {
    try {
      serverHandle.server.close();
    } catch {
      // ignore close errors
    }
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
