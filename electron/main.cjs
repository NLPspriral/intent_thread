const { app, BrowserWindow, dialog, ipcMain, safeStorage } = require('electron');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');

const useDevServer = process.env.ELECTRON_RENDERER_MODE === 'dev-server';
const DATA_FILE = 'demands.enc';
const SETTINGS_FILE = 'settings.enc';
const AUTH_FILE = 'auth.enc';
const DEFAULT_ACCOUNT = {
  email: 'root@example',
  password: 'root',
  displayName: 'Root',
  role: 'root',
};

function getDataFilePath() {
  return path.join(app.getPath('userData'), DATA_FILE);
}

function getAuthFilePath() {
  return path.join(app.getPath('userData'), AUTH_FILE);
}

function getSettingsFilePath() {
  return path.join(app.getPath('userData'), SETTINGS_FILE);
}

function createWindow() {
  const win = new BrowserWindow({
    width: 900,
    height: 600,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs')
    }
  });

  if (useDevServer) {
    win.loadURL('http://127.0.0.1:5173');
  } else {
    win.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

async function readEncryptedJson(filePath) {
  const encrypted = await fs.readFile(filePath);

  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('Local encryption is not available on this device.');
  }

  const json = safeStorage.decryptString(encrypted);
  return JSON.parse(json);
}

async function writeEncryptedJson(filePath, payload) {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('Local encryption is not available on this device.');
  }

  const json = JSON.stringify(payload);
  const encrypted = safeStorage.encryptString(json);

  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, encrypted);
}

async function loadEncryptedDemands() {
  try {
    const filePath = getDataFilePath();
    return { ok: true, data: await readEncryptedJson(filePath) };
  } catch (error) {
    if (error && error.code === 'ENOENT') {
      return { ok: true, data: null };
    }

    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Failed to load encrypted demands.',
    };
  }
}

async function saveEncryptedDemands(_, payload) {
  try {
    const filePath = getDataFilePath();
    await writeEncryptedJson(filePath, payload);
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Failed to save encrypted demands.',
    };
  }
}

async function loadEncryptedSettings() {
  try {
    const filePath = getSettingsFilePath();
    return { ok: true, data: await readEncryptedJson(filePath) };
  } catch (error) {
    if (error && error.code === 'ENOENT') {
      return { ok: true, data: null };
    }

    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Failed to load encrypted user settings.',
    };
  }
}

async function saveEncryptedSettings(_, payload) {
  try {
    const filePath = getSettingsFilePath();
    await writeEncryptedJson(filePath, payload);
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Failed to save encrypted user settings.',
    };
  }
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const derivedKey = crypto.scryptSync(password, salt, 64);
  return {
    salt,
    hash: derivedKey.toString('hex'),
  };
}

function verifyPassword(password, account) {
  const candidateHash = crypto.scryptSync(password, account.passwordSalt, 64);
  const storedHash = Buffer.from(account.passwordHash, 'hex');
  return (
    storedHash.length === candidateHash.length &&
    crypto.timingSafeEqual(storedHash, candidateHash)
  );
}

async function loadAuthStore() {
  try {
    return await readEncryptedJson(getAuthFilePath());
  } catch (error) {
    if (error && error.code === 'ENOENT') {
      return null;
    }
    throw error;
  }
}

async function saveAuthStore(payload) {
  await writeEncryptedJson(getAuthFilePath(), payload);
}

async function ensureSeededAuthStore() {
  const existing = await loadAuthStore();
  if (existing && Array.isArray(existing.accounts) && existing.accounts.length > 0) {
    return existing;
  }

  const passwordRecord = hashPassword(DEFAULT_ACCOUNT.password);
  const seededStore = {
    accounts: [
      {
        email: DEFAULT_ACCOUNT.email,
        displayName: DEFAULT_ACCOUNT.displayName,
        role: DEFAULT_ACCOUNT.role,
        passwordSalt: passwordRecord.salt,
        passwordHash: passwordRecord.hash,
        createdAt: new Date().toISOString(),
      },
    ],
  };

  await saveAuthStore(seededStore);
  return seededStore;
}

async function loginWithPassword(_, payload) {
  try {
    const email = String(payload?.email ?? '').trim().toLowerCase();
    const password = String(payload?.password ?? '');

    if (!email || !password) {
      return { ok: false, error: '请输入邮箱和密码。' };
    }

    const authStore = await ensureSeededAuthStore();
    const account = authStore.accounts.find((item) => item.email.toLowerCase() === email);

    if (!account || !verifyPassword(password, account)) {
      return { ok: false, error: '邮箱或密码错误。' };
    }

    return {
      ok: true,
      account: {
        email: account.email,
        displayName: account.displayName,
        role: account.role,
      },
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Failed to verify credentials.',
    };
  }
}

async function pickSourcePaths() {
  try {
    const window = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0] ?? null;
    const result = await dialog.showOpenDialog(window, {
      title: '选择源数据文件',
      buttonLabel: '导入',
      properties: ['openFile', 'multiSelections'],
    });

    if (result.canceled) {
      return { ok: true, canceled: true, paths: [] };
    }

    return { ok: true, canceled: false, paths: result.filePaths };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Failed to pick source paths.',
    };
  }
}

async function readSourceFiles(_, paths) {
  try {
    const filePaths = Array.isArray(paths) ? paths : [];
    const records = await Promise.all(
      filePaths.map(async (filePath) => {
        const content = await fs.readFile(filePath);
        return {
          path: filePath,
          name: path.basename(filePath),
          size: content.byteLength,
          contentBase64: content.toString('base64'),
        };
      })
    );

    return { ok: true, files: records };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Failed to read source files.',
    };
  }
}

app.whenReady().then(() => {
  ipcMain.handle('demands:load', loadEncryptedDemands);
  ipcMain.handle('demands:save', saveEncryptedDemands);
  ipcMain.handle('settings:load', loadEncryptedSettings);
  ipcMain.handle('settings:save', saveEncryptedSettings);
  ipcMain.handle('auth:login', loginWithPassword);
  ipcMain.handle('sources:pick-paths', pickSourcePaths);
  ipcMain.handle('sources:read-files', readSourceFiles);
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('will-quit', () => {
  ipcMain.removeHandler('demands:load');
  ipcMain.removeHandler('demands:save');
  ipcMain.removeHandler('settings:load');
  ipcMain.removeHandler('settings:save');
  ipcMain.removeHandler('auth:login');
  ipcMain.removeHandler('sources:pick-paths');
  ipcMain.removeHandler('sources:read-files');
});
