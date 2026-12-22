const { app, BrowserWindow, Menu, Tray, desktopCapturer, dialog, globalShortcut, ipcMain, nativeImage, session, shell } = require('electron');
const fs = require('fs');
const path = require('path');

let mainWindow = null;
let tray = null;
let normalBounds = { width: 1140, height: 700 };
let isMiniMode = false;
let pendingDisplaySourceId = null;
let lastSavedFolder = path.join(app.getPath('videos'), 'NOVA SCREEN');

const SETTINGS_FILE = path.join(app.getPath('userData'), 'nova-desktop-settings.json');

function ensureFolder(folderPath) {
  try {
    if (!fs.existsSync(folderPath)) {
      fs.mkdirSync(folderPath, { recursive: true });
    }
    return folderPath;
  } catch {
    const fallback = path.join(app.getPath('videos'), 'NOVA SCREEN');
    if (!fs.existsSync(fallback)) fs.mkdirSync(fallback, { recursive: true });
    return fallback;
  }
}

function loadDesktopConfig() {
  try {
    if (fs.existsSync(SETTINGS_FILE)) {
      const data = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'));
      if (data.saveFolder) lastSavedFolder = data.saveFolder;
      return data;
    }
  } catch {
    // ignore corrupt config
  }
  return { saveFolder: lastSavedFolder, excludeWindow: true };
}

function saveDesktopConfig(partial) {
  const current = loadDesktopConfig();
  const next = { ...current, ...partial };
  if (next.saveFolder) lastSavedFolder = next.saveFolder;
  try {
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(next, null, 2), 'utf8');
  } catch {
    // ignore
  }
  return next;
}

function sendToWindow(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function resolveAppIconPath(preferIco = true) {
  const candidates = preferIco
    ? ['nova-screen-icon.ico', 'nova-screen-icon.png', 'nova-screen-icon.svg']
    : ['nova-screen-icon.png', 'nova-screen-icon.ico', 'nova-screen-icon.svg'];
  for (const name of candidates) {
    const candidate = path.join(__dirname, '../public/assets', name);
    if (fs.existsSync(candidate)) return candidate;
  }
  return path.join(__dirname, '../public/assets/nova-screen-icon.png');
}

function createTray() {
  try {
    const iconPath = resolveAppIconPath(false);
    let img = nativeImage.createFromPath(iconPath);
    if (!img.isEmpty() && process.platform === 'win32') {
      img = img.resize({ width: 16, height: 16 });
    }
    tray = new Tray(img.isEmpty() ? nativeImage.createEmpty() : img);
    tray.setToolTip('NOVA SCREEN');

    const contextMenu = Menu.buildFromTemplate([
      {
        label: 'Abrir NOVA SCREEN',
        click: () => {
          if (mainWindow) {
            mainWindow.show();
            mainWindow.focus();
          }
        },
      },
      { type: 'separator' },
      {
        label: 'Iniciar / Detener grabación (F9)',
        click: () => sendToWindow('nova:shortcut', 'startStop'),
      },
      {
        label: 'Pausar / Continuar (F10)',
        click: () => sendToWindow('nova:shortcut', 'pauseResume'),
      },
      {
        label: 'Abrir carpeta de grabaciones',
        click: () => shell.openPath(ensureFolder(lastSavedFolder)),
      },
      { type: 'separator' },
      {
        label: 'Salir',
        click: () => {
          app.isQuitting = true;
          app.quit();
        },
      },
    ]);

    tray.setContextMenu(contextMenu);
    tray.on('double-click', () => {
      if (mainWindow) {
        mainWindow.show();
        mainWindow.focus();
      }
    });
  } catch {
    // Tray optional if OS blocks it
  }
}

function createWindow() {
  const cfg = loadDesktopConfig();

  mainWindow = new BrowserWindow({
    width: 1160,
    height: 700,
    minWidth: 920,
    minHeight: 560,
    center: true,
    show: false,
    frame: false,
    backgroundColor: '#06090C',
    title: 'NOVA SCREEN',
    autoHideMenuBar: true,
    icon: resolveAppIconPath(process.platform === 'win32'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  // Remove default browser menu bar completely so it behaves strictly as a native desktop app
  Menu.setApplicationMenu(null);

  if (cfg.excludeWindow) {
    mainWindow.setContentProtection(true);
  }

  // Prevent accidentally opening webpage popups inside the recorder shell
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    mainWindow.focus();
  });

  mainWindow.on('maximize', () => sendToWindow('nova:maximized-change', true));
  mainWindow.on('unmaximize', () => sendToWindow('nova:maximized-change', false));

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function registerShortcuts(shortcuts = {}) {
  globalShortcut.unregisterAll();
  const map = {
    startStop: shortcuts.startStop || 'F9',
    pauseResume: shortcuts.pauseResume || 'F10',
    screenshot: shortcuts.screenshot || 'F8',
  };
  Object.entries(map).forEach(([action, accel]) => {
    try {
      const normalized = String(accel).replace(/Ctrl/gi, 'CommandOrControl');
      globalShortcut.register(normalized, () => {
        sendToWindow('nova:shortcut', action);
      });
    } catch {
      // ignore invalid accelerator strings
    }
  });
}

// Native frameless window controls
ipcMain.handle('nova:window-minimize', () => {
  mainWindow?.minimize();
});

ipcMain.handle('nova:window-toggle-maximize', () => {
  if (!mainWindow) return false;
  if (mainWindow.isMaximized()) {
    mainWindow.unmaximize();
    return false;
  }
  mainWindow.maximize();
  return true;
});

ipcMain.handle('nova:window-is-maximized', () => {
  return Boolean(mainWindow?.isMaximized());
});

ipcMain.handle('nova:window-close', () => {
  mainWindow?.close();
});

ipcMain.handle('nova:window-set-mini', (_e, enabled) => {
  if (!mainWindow) return false;
  const wantMini = Boolean(enabled);
  if (wantMini && !isMiniMode) {
    normalBounds = mainWindow.getBounds();
    mainWindow.setMinimumSize(460, 72);
    mainWindow.setSize(640, 78);
    mainWindow.setAlwaysOnTop(true, 'floating');
    isMiniMode = true;
  } else if (!wantMini && isMiniMode) {
    mainWindow.setMinimumSize(920, 560);
    mainWindow.setBounds(normalBounds);
    mainWindow.setAlwaysOnTop(false);
    isMiniMode = false;
  }
  return isMiniMode;
});

// IPC: Enumerate real Windows monitors and open application windows
ipcMain.handle('nova:get-sources', async () => {
  const sources = await desktopCapturer.getSources({
    types: ['screen', 'window'],
    thumbnailSize: { width: 480, height: 270 },
    fetchWindowIcons: true,
  });

  const ownTitle = 'NOVA SCREEN';
  const cleaned = sources
    .filter((s) => s.name && s.name.trim().length > 0)
    .filter((s) => !(s.id.startsWith('window:') && s.name.trim() === ownTitle))
    .map((s) => ({
      id: s.id,
      name: s.name.trim(),
      type: s.id.startsWith('screen:') ? 'screen' : 'window',
      displayId: s.display_id || '',
      thumbnail: s.thumbnail.toDataURL(),
      appIcon: s.appIcon ? s.appIcon.toDataURL() : '',
    }));

  // Screens first, then application/browser windows alphabetically
  cleaned.sort((a, b) => {
    if (a.type !== b.type) return a.type === 'screen' ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  return cleaned;
});

// IPC: Open user's default Windows browser (Chrome, Edge, Firefox, etc.) directly from NOVA SCREEN
ipcMain.handle('nova:open-browser', async (_e, targetUrl) => {
  const raw = String(targetUrl || 'https://www.google.com').trim();
  const safeUrl = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  await shell.openExternal(safeUrl);
  return true;
});

// IPC: Native Windows destination folder chooser
ipcMain.handle('nova:choose-folder', async (_e, currentPath) => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'NOVA SCREEN — Carpeta de grabaciones',
    defaultPath: currentPath && fs.existsSync(currentPath) ? currentPath : ensureFolder(lastSavedFolder),
    properties: ['openDirectory', 'createDirectory'],
  });
  if (result.canceled || !result.filePaths.length) return null;
  const chosen = result.filePaths[0];
  saveDesktopConfig({ saveFolder: chosen });
  return chosen;
});

// IPC: Get default Windows Videos\NOVA SCREEN path
ipcMain.handle('nova:get-default-folder', () => {
  return ensureFolder(loadDesktopConfig().saveFolder || lastSavedFolder);
});

// IPC: Save recorded video Buffer straight to Windows disk
ipcMain.handle('nova:save-recording', async (_e, payload) => {
  const { buffer, filename, folder } = payload || {};
  const targetDir = ensureFolder(folder || lastSavedFolder);
  const safeName = path.basename(String(filename || `NOVA_SCREEN_${Date.now()}.webm`));
  const fullPath = path.join(targetDir, safeName);
  fs.writeFileSync(fullPath, Buffer.from(buffer));
  return { fullPath, folder: targetDir, filename: safeName };
});

// IPC: Save PNG screenshot directly to disk
ipcMain.handle('nova:save-screenshot', async (_e, payload) => {
  const { dataUrl, filename, folder } = payload || {};
  const targetDir = ensureFolder(folder || lastSavedFolder);
  const base64 = String(dataUrl || '').replace(/^data:image\/png;base64,/, '');
  const safeName = path.basename(String(filename || `NOVA_SCREEN_captura_${Date.now()}.png`));
  const fullPath = path.join(targetDir, safeName);
  fs.writeFileSync(fullPath, Buffer.from(base64, 'base64'));
  return { fullPath, folder: targetDir, filename: safeName };
});

// IPC: Reveal file or folder in Windows Explorer
ipcMain.handle('nova:show-in-folder', async (_e, targetPath) => {
  if (!targetPath) {
    shell.openPath(ensureFolder(lastSavedFolder));
    return true;
  }
  if (fs.existsSync(targetPath)) {
    const stat = fs.statSync(targetPath);
    if (stat.isDirectory()) {
      await shell.openPath(targetPath);
    } else {
      shell.showItemInFolder(targetPath);
    }
    return true;
  }
  await shell.openPath(ensureFolder(lastSavedFolder));
  return true;
});

// IPC: Protect window from being captured (exclude recorder UI)
ipcMain.handle('nova:set-content-protection', (_e, enabled) => {
  saveDesktopConfig({ excludeWindow: Boolean(enabled) });
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setContentProtection(Boolean(enabled));
  }
  return Boolean(enabled);
});

// IPC: Keep compact bar floating on top during capture
ipcMain.handle('nova:set-always-on-top', (_e, enabled) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setAlwaysOnTop(Boolean(enabled), 'floating');
  }
  return Boolean(enabled);
});

// IPC: Save pending chosen monitor/window ID for native Electron setDisplayMediaRequestHandler
ipcMain.handle('nova:set-pending-source', (_e, sourceId) => {
  pendingDisplaySourceId = sourceId || null;
  return true;
});

// IPC: Update native global shortcuts
ipcMain.handle('nova:update-shortcuts', (_e, shortcuts) => {
  registerShortcuts(shortcuts);
  return true;
});

function configureDesktopCapturePermissions() {
  const ses = session.defaultSession;

  // Allow media, camera, microphone, and display-capture inside the installed desktop app
  ses.setPermissionRequestHandler((_webContents, permission, callback) => {
    const allowed = [
      'media',
      'mediaKeySystem',
      'display-capture',
      'audioCapture',
      'videoCapture',
      'fullscreen',
      'pointerLock',
    ];
    callback(allowed.includes(permission));
  });

  ses.setPermissionCheckHandler((_webContents, permission) => {
    // Only grant permissions used by the recorder. Unknown permissions stay denied.
    return ['media', 'display-capture', 'fullscreen', 'pointerLock'].includes(permission);
  });

  // Native Electron 28+ Display Media handler (Windows desktop + loopback system audio!)
  if (typeof ses.setDisplayMediaRequestHandler === 'function') {
    ses.setDisplayMediaRequestHandler(
      async (request, callback) => {
        try {
          const sources = await desktopCapturer.getSources({
            types: ['screen', 'window'],
            thumbnailSize: { width: 0, height: 0 },
          });
          if (!sources.length) {
            callback({});
            return;
          }
          let chosen = null;
          if (pendingDisplaySourceId) {
            chosen = sources.find((s) => s.id === pendingDisplaySourceId) || null;
            pendingDisplaySourceId = null;
          }
          if (!chosen) {
            chosen = sources.find((s) => s.id.startsWith('screen:')) || sources[0];
          }
          if (request.audioRequested) {
            callback({ video: chosen, audio: 'loopback' });
          } else {
            callback({ video: chosen });
          }
        } catch {
          callback({});
        }
      },
      { useSystemPicker: false }
    );
  }
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    configureDesktopCapturePermissions();
    createWindow();
    createTray();
    registerShortcuts();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
