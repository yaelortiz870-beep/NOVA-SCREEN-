export interface DesktopCaptureSource {
  id: string;
  name: string;
  type: 'screen' | 'window';
  displayId: string;
  thumbnail: string;
  appIcon: string;
}

export interface MediaToolInfo {
  available: boolean;
  path: string;
  source: 'bundled' | 'system' | 'missing';
  version: string;
}

export interface NovaDesktopBridge {
  isDesktop: boolean;
  platform: string;
  minimizeWindow: () => Promise<void>;
  toggleMaximizeWindow: () => Promise<boolean>;
  isWindowMaximized: () => Promise<boolean>;
  closeWindow: () => Promise<void>;
  setMiniMode: (enabled: boolean) => Promise<boolean>;
  resizeForView?: (view: string) => Promise<boolean>;
  onMaximizedChange: (callback: (isMaximized: boolean) => void) => () => void;
  getSources: () => Promise<DesktopCaptureSource[]>;
  openBrowser: (url?: string) => Promise<boolean>;
  setPendingSourceId: (sourceId: string | null) => Promise<boolean>;
  chooseFolder: (currentPath?: string) => Promise<string | null>;
  getDefaultFolder: () => Promise<string>;
  saveRecording: (payload: {
    buffer: ArrayBuffer;
    filename: string;
    folder?: string;
    format?: 'mp4' | 'webm';
  }) => Promise<{ fullPath: string; folder: string; filename: string; convertedToMp4?: boolean }>;
  readRecordingFile: (filePath: string) => Promise<{ base64: string; mimeType: string; size: number }>;
  saveScreenshot: (payload: {
    dataUrl: string;
    filename: string;
    folder?: string;
  }) => Promise<{ fullPath: string; folder: string; filename: string }>;
  getMediaToolsStatus?: () => Promise<{ ffmpeg: MediaToolInfo; ffprobe: MediaToolInfo }>;
  probeVideo?: (filePath: string) => Promise<{ ok: boolean; data?: unknown; error?: string; toolPath?: string }>;
  remuxToMp4?: (inputPath: string, outputPath?: string) => Promise<{ ok: boolean; mode?: string; outputPath?: string; error?: string }>;
  showInFolder: (targetPath?: string) => Promise<boolean>;
  setContentProtection: (enabled: boolean) => Promise<boolean>;
  setAlwaysOnTop: (enabled: boolean) => Promise<boolean>;
  updateShortcuts: (shortcuts: {
    startStop?: string;
    pauseResume?: string;
    screenshot?: string;
  }) => Promise<boolean>;
  onShortcut: (callback: (action: 'startStop' | 'pauseResume' | 'screenshot') => void) => () => void;
}

declare global {
  interface Window {
    novaDesktop?: NovaDesktopBridge;
  }
}

export {};
