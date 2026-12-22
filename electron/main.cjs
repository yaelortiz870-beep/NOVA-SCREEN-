const {
  app,
  BrowserWindow,
  Menu,
  Tray,
  desktopCapturer,
  dialog,
  globalShortcut,
  ipcMain,
  nativeImage,
  session,
  shell,
} = require('electron');
const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Resolve app paths safely AFTER Electron starts (never throw before whenReady on Windows)
let userDataDir = os.tmpdir();
let lastSavedFolder = path.join(os.homedir(), 'Videos', 'NOVA SCREEN');
let SETTINGS_FILE = path.join(userDataDir, 'nova-desktop-settings.json');
let STARTUP_LOG = path.join(os.tmpdir(), 'nova-screen-startup.log');

function writeStartupLog(msg) {
  const line = `[${new Date().toISOString()}] ${msg}\n`;
  try {
    fs.appendFileSync(STARTUP_LOG, line, 'utf8');
  } catch {
    try {
      fs.appendFileSync(path.join(os.tmpdir(), 'nova-screen-startup.log'), line, 'utf8');
    } catch {
      // ignore
    }
  }
}

function initPaths() {
  try {
    userDataDir = app.getPath('userData');
    ensureFolder(userDataDir);
  } catch {
    userDataDir = path.join(os.tmpdir(), 'NOVA SCREEN');
    ensureFolder(userDataDir);
  }
  SETTINGS_FILE = path.join(userDataDir, 'nova-desktop-settings.json');
  STARTUP_LOG = path.join(userDataDir, 'nova-startup.log');

  let baseVideos = path.join(os.homedir(), 'Videos');
  try {
    baseVideos = app.getPath('videos');
  } catch {
    try {
      baseVideos = app.getPath('documents');
    } catch {
      try {
        baseVideos = app.getPath('home');
      } catch {
        baseVideos = os.tmpdir();
      }
    }
  }
  lastSavedFolder = path.join(baseVideos, 'NOVA SCREEN');
  writeStartupLog(`Paths initialized. userData=${userDataDir} defaultVideos=${lastSavedFolder}`);
}

function reportFatalError(title, err) {
  const detail = err && err.stack ? err.stack : String(err || 'Error desconocido');
  writeStartupLog(`FATAL [${title}]: ${detail}`);
  try {
    dialog.showErrorBox(
      `NOVA SCREEN — ${title}`,
      `${err && err.message ? err.message : String(err)}\n\nRegistro de diagnóstico:\n${STARTUP_LOG}`
    );
  } catch {
    // ignore if dialog cannot open yet
  }
}

process.on('uncaughtException', (err) => {
  reportFatalError('Error inesperado al iniciar', err);
});

process.on('unhandledRejection', (reason) => {
  writeStartupLog(`Unhandled rejection: ${reason && reason.stack ? reason.stack : String(reason)}`);
});

let mainWindow = null;
let tray = null;
let normalBounds = { width: 1120, height: 390 };
let isMiniMode = false;
let pendingDisplaySourceId = null;

function ensureFolder(folderPath) {
  try {
    if (!fs.existsSync(folderPath)) {
      fs.mkdirSync(folderPath, { recursive: true });
    }
    return folderPath;
  } catch (err) {
    writeStartupLog(`ensureFolder fallback for "${folderPath}": ${err.message}`);
    const fallback = path.join(os.homedir(), 'Videos', 'NOVA SCREEN');
    try {
      if (!fs.existsSync(fallback)) fs.mkdirSync(fallback, { recursive: true });
      return fallback;
    } catch {
      const tmp = path.join(os.tmpdir(), 'NOVA SCREEN');
      if (!fs.existsSync(tmp)) fs.mkdirSync(tmp, { recursive: true });
      return tmp;
    }
  }
}

function loadDesktopConfig() {
  try {
    if (fs.existsSync(SETTINGS_FILE)) {
      const data = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'));
      if (data && typeof data.saveFolder === 'string' && data.saveFolder.trim()) {
        lastSavedFolder = data.saveFolder;
      }
      return data || { saveFolder: lastSavedFolder, excludeWindow: true };
    }
  } catch (err) {
    writeStartupLog(`loadDesktopConfig ignored corrupt file: ${err.message}`);
  }
  return { saveFolder: lastSavedFolder, excludeWindow: true };
}

function saveDesktopConfig(partial) {
  const current = loadDesktopConfig();
  const next = { ...current, ...partial };
  if (next.saveFolder) lastSavedFolder = next.saveFolder;
  try {
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(next, null, 2), 'utf8');
  } catch (err) {
    writeStartupLog(`saveDesktopConfig failed: ${err.message}`);
  }
  return next;
}

function sendToWindow(channel, payload) {
  try {
    if (mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents) {
      mainWindow.webContents.send(channel, payload);
    }
  } catch {
    // ignore closed webContents
  }
}

function resolveAppIconPath(preferIco = true) {
  const names = preferIco
    ? ['nova-screen-icon.ico', 'nova-screen-icon.png', 'nova-screen-icon.svg']
    : ['nova-screen-icon.png', 'nova-screen-icon.ico', 'nova-screen-icon.svg'];
  const dirs = [];
  if (process.resourcesPath) {
    dirs.push(path.join(process.resourcesPath, 'assets'));
  }
  dirs.push(path.join(__dirname, '../public/assets'));
  dirs.push(path.join(__dirname, '../dist/assets'));

  for (const dir of dirs) {
    for (const name of names) {
      const candidate = path.join(dir, name);
      try {
        if (fs.existsSync(candidate)) return candidate;
      } catch {
        // continue searching
      }
    }
  }
  return path.join(__dirname, '../public/assets/nova-screen-icon.png');
}

// Resolve bundled FFmpeg / FFprobe without requiring external installations
function resolveMediaTool(tool) {
  const isWin = process.platform === 'win32';
  const exeName = isWin ? `${tool}.exe` : tool;
  const candidates = [];

  if (process.resourcesPath) {
    candidates.push(path.join(process.resourcesPath, 'bin', exeName));
    if (tool === 'ffmpeg') {
      candidates.push(path.join(process.resourcesPath, 'app.asar.unpacked', 'node_modules', 'ffmpeg-static', exeName));
    } else {
      const arch = process.arch === 'arm64' ? 'arm64' : 'x64';
      const plat = isWin ? 'win32' : process.platform;
      candidates.push(
        path.join(process.resourcesPath, 'app.asar.unpacked', 'node_modules', 'ffprobe-static', 'bin', plat, arch, exeName)
      );
    }
  }

  try {
    if (tool === 'ffmpeg') {
      const pkgPath = require('ffmpeg-static');
      if (typeof pkgPath === 'string') {
        candidates.push(pkgPath.replace('app.asar', 'app.asar.unpacked'));
        candidates.push(pkgPath);
      }
    } else {
      const pkg = require('ffprobe-static');
      if (pkg && typeof pkg.path === 'string') {
        candidates.push(pkg.path.replace('app.asar', 'app.asar.unpacked'));
        candidates.push(pkg.path);
      }
    }
  } catch {
    // optional npm static binary may not be installed in web preview
  }

  for (const candidate of candidates) {
    try {
      if (candidate && fs.existsSync(candidate)) {
        return { path: candidate, source: 'bundled' };
      }
    } catch {
      // continue
    }
  }

  // Fallback to system PATH if available
  return { path: exeName, source: 'system' };
}

function runExecFile(bin, args, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    execFile(bin, args, { timeout: timeoutMs, windowsHide: true, maxBuffer: 8 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) {
        reject(Object.assign(err, { stdout, stderr }));
        return;
      }
      resolve({ stdout: String(stdout || ''), stderr: String(stderr || '') });
    });
  });
}

async function checkMediaTool(tool) {
  const resolved = resolveMediaTool(tool);
  try {
    const { stdout } = await runExecFile(resolved.path, ['-version'], 6000);
    const firstLine = stdout.split(/\r?\n/)[0] || '';
    return {
      available: true,
      path: resolved.path,
      source: resolved.source,
      version: firstLine.trim(),
    };
  } catch {
    return {
      available: false,
      path: resolved.path,
      source: 'missing',
      version: '',
    };
  }
}

async function getMediaToolsStatus() {
  const [ffmpeg, ffprobe] = await Promise.all([checkMediaTool('ffmpeg'), checkMediaTool('ffprobe')]);
  return { ffmpeg, ffprobe };
}

async function probeVideoFile(filePath) {
  if (!filePath || !fs.existsSync(filePath)) {
    return { ok: false, error: 'Archivo no encontrado.' };
  }
  const ffprobe = resolveMediaTool('ffprobe');
  try {
    const { stdout } = await runExecFile(
      ffprobe.path,
      ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', filePath],
      15000
    );
    const data = JSON.parse(stdout || '{}');
    return { ok: true, data, toolPath: ffprobe.path };
  } catch (err) {
    return { ok: false, error: err.message || 'FFprobe no disponible.' };
  }
}

async function remuxOrTranscodeToMp4(inputPath, outputPath) {
  const ffmpeg = resolveMediaTool('ffmpeg');
  // 1) Try fast stream-copy remux first if input is already H.264/AAC compatible
  try {
    await runExecFile(
      ffmpeg.path,
      ['-y', '-i', inputPath, '-c', 'copy', '-movflags', '+faststart', outputPath],
      120000
    );
    if (fs.existsSync(outputPath) && fs.statSync(outputPath).size > 1024) {
      return { ok: true, mode: 'copy', outputPath };
    }
  } catch {
    // fallback to full H.264/AAC transcode
  }

  // 2) Full compatible H.264 + AAC MP4 encoding for universal Windows playback
  try {
    await runExecFile(
      ffmpeg.path,
      [
        '-y',
        '-i',
        inputPath,
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '22',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-movflags',
        '+faststart',
        outputPath,
      ],
      300000
    );
    if (fs.existsSync(outputPath) && fs.statSync(outputPath).size > 1024) {
      return { ok: true, mode: 'transcode', outputPath };
    }
    return { ok: false, error: 'El archivo MP4 generado quedó vacío.' };
  } catch (err) {
    return { ok: false, error: err.message || 'Error al convertir con FFmpeg.' };
  }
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
          if (mainWindow && !mainWindow.isDestroyed()) {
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
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.show();
        mainWindow.focus();
      }
    });
  } catch (err) {
    writeStartupLog(`Tray skipped: ${err.message}`);
  }
}

function showErrorScreen(win, title, detail, fix) {
  if (!win || win.isDestroyed()) return;
  const esc = (s) =>
    String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>NOVA SCREEN</title></head>
  <body style="margin:0;background:#06090C;color:#F2F6F8;font-family:'Segoe UI',sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px;box-sizing:border-box;">
    <div style="max-width:560px;width:100%;background:#0F151A;border:1px solid #2A3844;border-radius:16px;padding:28px;">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:16px;">
        <span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:#EF4444;"></span>
        <strong style="font-size:17px;">${esc(title)}</strong>
      </div>
      <p style="font-size:13px;line-height:1.6;color:#9BAAB8;margin:0 0 12px;">${esc(detail)}</p>
      <div style="background:#06090C;border:1px solid #1E2933;border-radius:10px;padding:12px 14px;font-size:12px;color:#22FF88;line-height:1.5;margin-bottom:16px;">
        ${esc(fix)}
      </div>
      <div style="font-size:11px;color:#64748B;">Registro: ${esc(STARTUP_LOG)}</div>
    </div>
  </body></html>`;
  win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  if (!win.isVisible()) {
    win.show();
    win.focus();
  }
}

function createWindow() {
  const cfg = loadDesktopConfig();
  const preloadPath = path.join(__dirname, 'preload.cjs');
  if (!fs.existsSync(preloadPath)) {
    reportFatalError('Falta preload.cjs', new Error(`No se encontró el archivo ${preloadPath}`));
  }

  mainWindow = new BrowserWindow({
    width: 1120,
    height: 390,
    minWidth: 920,
    minHeight: 340,
    center: true,
    show: false,
    frame: false,
    backgroundColor: '#06090C',
    title: 'NOVA SCREEN',
    autoHideMenuBar: true,
    icon: resolveAppIconPath(process.platform === 'win32'),
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  Menu.setApplicationMenu(null);

  if (cfg.excludeWindow) {
    try {
      mainWindow.setContentProtection(true);
    } catch (err) {
      writeStartupLog(`setContentProtection unsupported: ${err.message}`);
    }
  }

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  let shown = false;
  const revealWindow = () => {
    if (shown || !mainWindow || mainWindow.isDestroyed()) return;
    shown = true;
    mainWindow.show();
    mainWindow.focus();
  };

  const showTimeout = setTimeout(() => {
    writeStartupLog('Safety reveal timeout triggered after 4s');
    revealWindow();
  }, 4000);

  mainWindow.webContents.on('did-fail-load', (_e, errorCode, errorDescription, validatedURL) => {
    if (String(validatedURL || '').startsWith('data:')) return;
    clearTimeout(showTimeout);
    writeStartupLog(`did-fail-load (${errorCode}): ${errorDescription} [${validatedURL}]`);
    showErrorScreen(
      mainWindow,
      'No se pudo cargar la interfaz de NOVA SCREEN',
      `Error ${errorCode}: ${errorDescription}`,
      'Solución: reinstala usando NOVA SCREEN Setup.exe o ejecuta build-windows.bat para regenerar dist/index.html.'
    );
  });

  mainWindow.webContents.on('render-process-gone', (_e, details) => {
    clearTimeout(showTimeout);
    writeStartupLog(`render-process-gone: ${details.reason} (code ${details.exitCode})`);
    showErrorScreen(
      mainWindow,
      'La interfaz de NOVA SCREEN se detuvo inesperadamente',
      `Motivo: ${details.reason} (código ${details.exitCode})`,
      'Solución: cierra y vuelve a abrir NOVA SCREEN. Si persiste, abre la app con --disable-gpu.'
    );
  });

  mainWindow.webContents.on('did-finish-load', () => {
    writeStartupLog('Renderer finished loading cleanly');
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    writeStartupLog(`Loading dev URL: ${devUrl}`);
    mainWindow.loadURL(devUrl);
  } else {
    const distIndex = path.join(__dirname, '../dist/index.html');
    if (!fs.existsSync(distIndex)) {
      clearTimeout(showTimeout);
      writeStartupLog(`Missing dist/index.html at ${distIndex}`);
      showErrorScreen(
        mainWindow,
        'Falta la interfaz compilada (dist/index.html)',
        'No se encontró el archivo dist/index.html necesario para iniciar NOVA SCREEN.',
        'Solución: descomprime el proyecto completo y recompila con NOVA SCREEN Setup.exe / build-windows.bat.'
      );
    } else {
      writeStartupLog(`Loading production bundle: ${distIndex}`);
      mainWindow.loadFile(distIndex);
    }
  }

  mainWindow.once('ready-to-show', () => {
    clearTimeout(showTimeout);
    revealWindow();
  });

  mainWindow.on('maximize', () => sendToWindow('nova:maximized-change', true));
  mainWindow.on('unmaximize', () => sendToWindow('nova:maximized-change', false));

  mainWindow.on('closed', () => {
    clearTimeout(showTimeout);
    mainWindow = null;
  });
}

function registerShortcuts(shortcuts = {}) {
  try {
    globalShortcut.unregisterAll();
  } catch {
    // ignore
  }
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
    } catch (err) {
      writeStartupLog(`Shortcut failed (${action}=${accel}): ${err.message}`);
    }
  });
}

// Native frameless window controls
ipcMain.handle('nova:window-minimize', () => {
  mainWindow?.minimize();
});

ipcMain.handle('nova:window-toggle-maximize', () => {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  if (mainWindow.isMaximized()) {
    mainWindow.unmaximize();
    return false;
  }
  mainWindow.maximize();
  return true;
});

ipcMain.handle('nova:window-is-maximized', () => {
  return Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isMaximized());
});

ipcMain.handle('nova:window-close', () => {
  mainWindow?.close();
});

ipcMain.handle('nova:window-set-mini', (_e, enabled) => {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  const wantMini = Boolean(enabled);
  if (wantMini && !isMiniMode) {
    normalBounds = mainWindow.getBounds();
    const miniW = 590;
    const miniH = 74;
    mainWindow.setMinimumSize(460, 66);
    mainWindow.setSize(miniW, miniH);
    try {
      const { screen } = require('electron');
      const wa = screen.getPrimaryDisplay().workArea;
      const x = Math.round(wa.x + (wa.width - miniW) / 2);
      const y = Math.round(wa.y + wa.height - miniH - 22);
      mainWindow.setPosition(x, y);
    } catch {
      // keep current position if screen module unavailable
    }
    mainWindow.setAlwaysOnTop(true, 'floating');
    isMiniMode = true;
  } else if (!wantMini && isMiniMode) {
    mainWindow.setMinimumSize(920, 340);
    mainWindow.setBounds(normalBounds);
    mainWindow.setAlwaysOnTop(false);
    isMiniMode = false;
  }
  return isMiniMode;
});

ipcMain.handle('nova:window-resize-for-view', (_e, view) => {
  if (!mainWindow || mainWindow.isDestroyed() || mainWindow.isMaximized() || isMiniMode) return false;
  const targetH = view === 'recorder' ? 390 : 700;
  const targetW = view === 'recorder' ? 1120 : 1160;
  mainWindow.setMinimumSize(920, view === 'recorder' ? 340 : 520);
  mainWindow.setSize(targetW, targetH, true);
  mainWindow.center();
  return true;
});

// IPC: Enumerate real Windows monitors and open application windows
ipcMain.handle('nova:get-sources', async () => {
  try {
    const sources = await desktopCapturer.getSources({
      types: ['screen', 'window'],
      thumbnailSize: { width: 480, height: 270 },
      fetchWindowIcons: true,
    });

    const ownTitle = 'NOVA SCREEN';
    const cleaned = sources
      .filter((s) => s.name && s.name.trim().length > 0)
      .filter((s) => !(s.id.startsWith('window:') && s.name.trim() === ownTitle))
      .map((s) => {
        let thumbnail = '';
        let appIcon = '';
        try {
          thumbnail = s.thumbnail ? s.thumbnail.toDataURL() : '';
        } catch {
          thumbnail = '';
        }
        try {
          appIcon = s.appIcon ? s.appIcon.toDataURL() : '';
        } catch {
          appIcon = '';
        }
        return {
          id: s.id,
          name: s.name.trim(),
          type: s.id.startsWith('screen:') ? 'screen' : 'window',
          displayId: s.display_id || '',
          thumbnail,
          appIcon,
        };
      });

    cleaned.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'screen' ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

    return cleaned;
  } catch (err) {
    writeStartupLog(`nova:get-sources failed: ${err && err.message ? err.message : String(err)}`);
    throw new Error(
      `No se pudieron enumerar pantallas o ventanas en Windows (${err && err.message ? err.message : 'error desconocido'}).`
    );
  }
});

// IPC: Open user's default browser directly from NOVA SCREEN
ipcMain.handle('nova:open-browser', async (_e, targetUrl) => {
  const raw = String(targetUrl || 'https://www.google.com').trim();
  const safeUrl = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  await shell.openExternal(safeUrl);
  return true;
});

// IPC: Native Windows destination folder chooser
ipcMain.handle('nova:choose-folder', async (_e, currentPath) => {
  const opts = {
    title: 'NOVA SCREEN — Carpeta de grabaciones',
    defaultPath: currentPath && fs.existsSync(currentPath) ? currentPath : ensureFolder(lastSavedFolder),
    properties: ['openDirectory', 'createDirectory'],
  };
  const result = mainWindow && !mainWindow.isDestroyed()
    ? await dialog.showOpenDialog(mainWindow, opts)
    : await dialog.showOpenDialog(opts);
  if (result.canceled || !result.filePaths.length) return null;
  const chosen = result.filePaths[0];
  saveDesktopConfig({ saveFolder: chosen });
  return chosen;
});

// IPC: Get default Windows Videos\NOVA SCREEN path
ipcMain.handle('nova:get-default-folder', () => {
  return ensureFolder(loadDesktopConfig().saveFolder || lastSavedFolder);
});

// IPC: Save recorded video Buffer straight to disk + optional automatic FFmpeg MP4 conversion
ipcMain.handle('nova:save-recording', async (_e, payload) => {
  const { buffer, filename, folder, format } = payload || {};
  if (!(buffer instanceof ArrayBuffer) && !Buffer.isBuffer(buffer) && !ArrayBuffer.isView(buffer)) {
    throw new Error('No se recibió un archivo de vídeo válido para guardar.');
  }
  const bytes = Buffer.from(buffer);
  if (bytes.length === 0) throw new Error('La grabación está vacía; no se guardó ningún archivo.');
  const targetDir = ensureFolder(folder || lastSavedFolder);
  const safeName = path.basename(String(filename || `NOVA_SCREEN_${Date.now()}.webm`));
  const rawPath = path.join(targetDir, safeName);
  fs.writeFileSync(rawPath, bytes);

  let finalPath = rawPath;
  let finalName = safeName;
  let convertedToMp4 = false;

  const wantMp4 = String(format || '').toLowerCase() === 'mp4';
  const isWebm = /\.webm$/i.test(safeName);

  if (wantMp4 && isWebm) {
    const ffmpegStatus = await checkMediaTool('ffmpeg');
    if (ffmpegStatus.available) {
      const mp4Name = safeName.replace(/\.webm$/i, '.mp4');
      const mp4Path = path.join(targetDir, mp4Name);
      const res = await remuxOrTranscodeToMp4(rawPath, mp4Path);
      if (res.ok) {
        finalPath = mp4Path;
        finalName = mp4Name;
        convertedToMp4 = true;
        try {
          fs.unlinkSync(rawPath);
        } catch {
          // keep original if OS locks file
        }
      } else {
        writeStartupLog(`FFmpeg MP4 conversion failed, keeping WebM: ${res.error}`);
      }
    }
  }

  const config = loadDesktopConfig();
  const recent = Array.isArray(config.recentRecordingPaths) ? config.recentRecordingPaths : [];
  const nextRecent = [finalPath, ...recent.filter((entry) => entry !== finalPath)].slice(0, 500);
  saveDesktopConfig({ recentRecordingPaths: nextRecent });

  return { fullPath: finalPath, folder: targetDir, filename: finalName, convertedToMp4 };
});

// IPC: Read only files previously saved by NOVA SCREEN for the real-file playback preview.
ipcMain.handle('nova:read-recording-file', async (event, filePath) => {
  if (!mainWindow || event.sender !== mainWindow.webContents) {
    throw new Error('Solicitud de lectura no autorizada.');
  }
  const requested = path.resolve(String(filePath || ''));
  const config = loadDesktopConfig();
  const allowed = new Set(Array.isArray(config.recentRecordingPaths) ? config.recentRecordingPaths.map((p) => path.resolve(p)) : []);
  const configuredFolder = path.resolve(String(config.saveFolder || lastSavedFolder));
  const relativeToConfiguredFolder = path.relative(configuredFolder, requested);
  const isInsideConfiguredFolder = relativeToConfiguredFolder !== '' && !relativeToConfiguredFolder.startsWith('..') && !path.isAbsolute(relativeToConfiguredFolder);
  if (!allowed.has(requested) && !isInsideConfiguredFolder) {
    throw new Error('Este archivo no figura entre las grabaciones guardadas por NOVA SCREEN.');
  }
  const stat = await fs.promises.stat(requested).catch(() => null);
  if (!stat || !stat.isFile() || stat.size <= 0) {
    throw new Error('El archivo de vídeo guardado no existe o está vacío.');
  }
  if (stat.size > 2 * 1024 * 1024 * 1024) {
    throw new Error('El vídeo supera el límite de 2 GB para la vista previa integrada. Ábrelo desde su carpeta.');
  }
  const buffer = await fs.promises.readFile(requested);
  const ext = path.extname(requested).toLowerCase();
  const mimeType = ext === '.mp4' ? 'video/mp4' : ext === '.webm' ? 'video/webm' : 'application/octet-stream';
  return { base64: buffer.toString('base64'), mimeType, size: stat.size };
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

// IPC: FFmpeg / FFprobe status, remux, and video inspection
ipcMain.handle('nova:get-media-tools-status', () => getMediaToolsStatus());
ipcMain.handle('nova:probe-video', (_e, filePath) => probeVideoFile(filePath));
ipcMain.handle('nova:remux-to-mp4', async (_e, inputPath, outputPath) => {
  if (!inputPath || !fs.existsSync(inputPath)) {
    return { ok: false, error: 'El archivo de entrada no existe.' };
  }
  const dest = outputPath || inputPath.replace(/\.[^.]+$/, '.mp4');
  return remuxOrTranscodeToMp4(inputPath, dest);
});

// IPC: Reveal file or folder in Windows Explorer
ipcMain.handle('nova:show-in-folder', async (_e, targetPath) => {
  if (!targetPath) {
    await shell.openPath(ensureFolder(lastSavedFolder));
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

ipcMain.handle('nova:set-content-protection', (_e, enabled) => {
  saveDesktopConfig({ excludeWindow: Boolean(enabled) });
  if (mainWindow && !mainWindow.isDestroyed()) {
    try {
      mainWindow.setContentProtection(Boolean(enabled));
    } catch {
      // ignore unsupported OS
    }
  }
  return Boolean(enabled);
});

ipcMain.handle('nova:set-always-on-top', (_e, enabled) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    try {
      mainWindow.setAlwaysOnTop(Boolean(enabled), 'floating');
    } catch {
      // ignore
    }
  }
  return Boolean(enabled);
});

ipcMain.handle('nova:set-pending-source', (_e, sourceId) => {
  pendingDisplaySourceId = sourceId || null;
  return true;
});

ipcMain.handle('nova:update-shortcuts', (_e, shortcuts) => {
  registerShortcuts(shortcuts);
  return true;
});

function configureDesktopCapturePermissions() {
  const ses = session.defaultSession;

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
    // Grant only the media/capture permissions used by this desktop recorder.
    callback(allowed.includes(permission));
  });

  ses.setPermissionCheckHandler((_webContents, permission) => {
    // Do not silently approve unrelated Chromium permissions.
    return ['media', 'mediaKeySystem', 'display-capture', 'audioCapture', 'videoCapture', 'fullscreen', 'pointerLock'].includes(permission);
  });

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
            try {
              callback({ video: chosen, audio: 'loopback' });
            } catch (loopErr) {
              writeStartupLog(`loopback audio fallback to video-only: ${loopErr.message}`);
              callback({ video: chosen });
            }
          } else {
            callback({ video: chosen });
          }
        } catch (err) {
          writeStartupLog(`setDisplayMediaRequestHandler error: ${err.message}`);
          callback({});
        }
      },
      { useSystemPicker: false }
    );
  }
}

app.on('child-process-gone', (_e, details) => {
  writeStartupLog(`child-process-gone: type=${details.type} reason=${details.reason} exitCode=${details.exitCode}`);
});

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  writeStartupLog('Second instance detected — focusing existing window and exiting');
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    try {
      initPaths();
      configureDesktopCapturePermissions();
      createWindow();
      createTray();
      registerShortcuts();
    } catch (err) {
      reportFatalError('Error durante la inicialización', err);
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}

app.on('will-quit', () => {
  try {
    globalShortcut.unregisterAll();
  } catch {
    // ignore
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.isQuitting = true;
    app.quit();
  }
});
