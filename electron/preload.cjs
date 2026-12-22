const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('novaDesktop', {
  isDesktop: true,
  platform: process.platform,
  minimizeWindow: () => ipcRenderer.invoke('nova:window-minimize'),
  toggleMaximizeWindow: () => ipcRenderer.invoke('nova:window-toggle-maximize'),
  isWindowMaximized: () => ipcRenderer.invoke('nova:window-is-maximized'),
  closeWindow: () => ipcRenderer.invoke('nova:window-close'),
  setMiniMode: (enabled) => ipcRenderer.invoke('nova:window-set-mini', enabled),
  resizeForView: (view) => ipcRenderer.invoke('nova:window-resize-for-view', view),
  onMaximizedChange: (callback) => {
    const handler = (_event, isMax) => callback(Boolean(isMax));
    ipcRenderer.on('nova:maximized-change', handler);
    return () => ipcRenderer.removeListener('nova:maximized-change', handler);
  },
  getSources: () => ipcRenderer.invoke('nova:get-sources'),
  openBrowser: (url) => ipcRenderer.invoke('nova:open-browser', url),
  setPendingSourceId: (sourceId) => ipcRenderer.invoke('nova:set-pending-source', sourceId),
  chooseFolder: (currentPath) => ipcRenderer.invoke('nova:choose-folder', currentPath),
  getDefaultFolder: () => ipcRenderer.invoke('nova:get-default-folder'),
  saveRecording: (payload) => ipcRenderer.invoke('nova:save-recording', payload),
  readRecordingFile: (filePath) => ipcRenderer.invoke('nova:read-recording-file', filePath),
  saveScreenshot: (payload) => ipcRenderer.invoke('nova:save-screenshot', payload),
  getMediaToolsStatus: () => ipcRenderer.invoke('nova:get-media-tools-status'),
  probeVideo: (filePath) => ipcRenderer.invoke('nova:probe-video', filePath),
  remuxToMp4: (inputPath, outputPath) => ipcRenderer.invoke('nova:remux-to-mp4', inputPath, outputPath),
  showInFolder: (targetPath) => ipcRenderer.invoke('nova:show-in-folder', targetPath),
  setContentProtection: (enabled) => ipcRenderer.invoke('nova:set-content-protection', enabled),
  setAlwaysOnTop: (enabled) => ipcRenderer.invoke('nova:set-always-on-top', enabled),
  updateShortcuts: (shortcuts) => ipcRenderer.invoke('nova:update-shortcuts', shortcuts),
  onShortcut: (callback) => {
    const handler = (_event, action) => callback(action);
    ipcRenderer.on('nova:shortcut', handler);
    return () => ipcRenderer.removeListener('nova:shortcut', handler);
  },
});
