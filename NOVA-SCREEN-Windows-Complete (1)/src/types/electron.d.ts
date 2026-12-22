export interface DesktopCaptureSource {
  id: string;
  name: string;
  type: 'screen' | 'window';
  displayId: string;
  thumbnail: string;
  appIcon: string;
}

export interface NovaDesktopBridge {
  isDesktop: boolean;
  platform: string;
  minimizeWindow: () => Promise<void>;
  toggleMaximizeWindow: () => Promise<boolean>;
  isWindowMaximized: () => Promise<boolean>;
  closeWindow: () => Promise<void>;
  setMiniMode: (enabled: boolean) => Promise<boolean>;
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
  }) => Promise<{ fullPath: string; folder: string; filename: string }>;
  saveScreenshot: (payload: {
    dataUrl: string;
    filename: string;
    folder?: string;
  }) => Promise<{ fullPath: string; folder: string; filename: string }>;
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
