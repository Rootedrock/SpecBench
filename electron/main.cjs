const { app, BrowserWindow, shell } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');

const PREFERRED_PORT = Number(process.env.SMARTSPEC_PORT || 3417);
let activePort = PREFERRED_PORT;
let serverProcess = null;
let mainWindow = null;

function checkPortFree(port) {
  return new Promise((resolve) => {
    const tester = net.createServer();
    tester.once('error', () => resolve(null));
    tester.once('listening', () => {
      const address = tester.address();
      const chosen = typeof address === 'object' && address ? address.port : port;
      tester.close(() => resolve(chosen));
    });
    tester.listen(port, '127.0.0.1');
  });
}

async function findAvailablePort(preferred) {
  const first = await checkPortFree(preferred);
  if (first) return first;
  const fallback = await checkPortFree(0);
  if (!fallback) {
    throw new Error('Could not bind a local loopback port for SpecBench API.');
  }
  return fallback;
}

function migrateLegacyUserData(targetDataDir) {
  try {
    const targetDb = path.join(targetDataDir, 'smartspec.db');
    if (fs.existsSync(targetDb)) return;
    const legacyDir = path.join(app.getPath('appData'), 'SmartSpec', 'data');
    const legacyDb = path.join(legacyDir, 'smartspec.db');
    if (fs.existsSync(legacyDb)) {
      fs.mkdirSync(targetDataDir, { recursive: true });
      fs.copyFileSync(legacyDb, targetDb);
    }
  } catch {
    // Non-fatal: fresh DB will be initialized automatically
  }
}

function waitForServer(port, timeoutMs = 15000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      const req = http.get(`http://127.0.0.1:${port}/api/health`, (res) => {
        res.resume();
        if (res.statusCode === 200) {
          resolve();
        } else if (Date.now() - start > timeoutMs) {
          reject(new Error(`Server responded with ${res.statusCode}`));
        } else {
          setTimeout(check, 200);
        }
      });
      req.on('error', () => {
        if (Date.now() - start > timeoutMs) {
          reject(new Error('SpecBench local server timed out starting.'));
        } else {
          setTimeout(check, 200);
        }
      });
    };
    check();
  });
}

function stopLocalBackend() {
  if (serverProcess) {
    try {
      serverProcess.kill('SIGTERM');
    } catch {
      // ignore if already exited
    }
    serverProcess = null;
  }
}

function startLocalBackend(port) {
  const appRoot = app.isPackaged ? process.resourcesPath : path.resolve(__dirname, '..');
  const serverEntry = app.isPackaged
    ? path.join(appRoot, 'app.asar.unpacked', 'dist-server', 'server', 'index.js')
    : path.join(appRoot, 'dist-server', 'server', 'index.js');
  const distDir = app.isPackaged
    ? path.join(appRoot, 'app.asar.unpacked', 'dist')
    : path.join(appRoot, 'dist');
  const userDataDir = path.join(app.getPath('userData'), 'data');
  migrateLegacyUserData(userDataDir);

  serverProcess = spawn(process.execPath, [serverEntry], {
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      NODE_ENV: 'production',
      PORT: String(port),
      SMARTSPEC_DATA_DIR: userDataDir,
      SMARTSPEC_DIST_DIR: distDir,
    },
    stdio: 'pipe',
  });

  serverProcess.stdout.on('data', (d) => console.log(`[SpecBench API] ${d.toString().trim()}`));
  serverProcess.stderr.on('data', (d) => console.error(`[SpecBench API] ${d.toString().trim()}`));
}

async function createWindow() {
  activePort = await findAvailablePort(PREFERRED_PORT);
  startLocalBackend(activePort);
  await waitForServer(activePort);

  mainWindow = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 1024,
    minHeight: 700,
    title: 'SpecBench — Hardware & Game Optimization Workbench',
    backgroundColor: '#05070b',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        shell.openExternal(url);
      }
    } catch {
      // Ignore malformed external URLs
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(`http://127.0.0.1:${activePort}`)) {
      event.preventDefault();
    }
  });

  await mainWindow.loadURL(`http://127.0.0.1:${activePort}`);
}

app.whenReady().then(createWindow).catch((err) => {
  console.error('Failed to launch SpecBench Desktop:', err);
  stopLocalBackend();
  app.quit();
});

app.on('before-quit', () => {
  stopLocalBackend();
});

app.on('window-all-closed', () => {
  stopLocalBackend();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
