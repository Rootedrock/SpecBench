const { app, BrowserWindow, shell } = require('electron');
const { spawn } = require('node:child_process');
const path = require('node:path');
const http = require('node:http');

const PORT = Number(process.env.SMARTSPEC_PORT || 3417);
let serverProcess = null;
let mainWindow = null;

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
          reject(new Error('SmartSpec local server timed out starting.'));
        } else {
          setTimeout(check, 200);
        }
      });
    };
    check();
  });
}

function startLocalBackend() {
  const appRoot = app.isPackaged ? process.resourcesPath : path.resolve(__dirname, '..');
  const serverEntry = app.isPackaged
    ? path.join(appRoot, 'app.asar.unpacked', 'dist-server', 'server', 'index.js')
    : path.join(appRoot, 'dist-server', 'server', 'index.js');
  const distDir = app.isPackaged
    ? path.join(appRoot, 'app.asar.unpacked', 'dist')
    : path.join(appRoot, 'dist');
  const userDataDir = path.join(app.getPath('userData'), 'data');

  serverProcess = spawn(process.execPath, [serverEntry], {
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      NODE_ENV: 'production',
      PORT: String(PORT),
      SMARTSPEC_DATA_DIR: userDataDir,
      SMARTSPEC_DIST_DIR: distDir,
    },
    stdio: 'pipe',
  });

  serverProcess.stdout.on('data', (d) => console.log(`[SmartSpec API] ${d.toString().trim()}`));
  serverProcess.stderr.on('data', (d) => console.error(`[SmartSpec API] ${d.toString().trim()}`));
}

async function createWindow() {
  startLocalBackend();
  await waitForServer(PORT);

  mainWindow = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 1024,
    minHeight: 700,
    title: 'SmartSpec — Hardware & Game Optimization Workbench',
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
    if (!url.startsWith(`http://127.0.0.1:${PORT}`)) {
      event.preventDefault();
    }
  });

  await mainWindow.loadURL(`http://127.0.0.1:${PORT}`);
}

app.whenReady().then(createWindow).catch((err) => {
  console.error('Failed to launch SmartSpec Desktop:', err);
  app.quit();
});

app.on('window-all-closed', () => {
  if (serverProcess) {
    serverProcess.kill('SIGTERM');
    serverProcess = null;
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
