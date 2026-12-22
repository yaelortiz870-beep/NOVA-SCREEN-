import bgStudioDark from './assets/images/bg_studio_dark_1797888005472.jpg';
import bgMinimalDesk from './assets/images/bg_minimal_desk_1797888005736.jpg';
import bgAbstractNova from './assets/images/bg_abstract_nova_1797888006322.jpg';

export type AppView = 'recorder' | 'editor' | 'history' | 'settings';
export type RecordMode = 'video' | 'webcam' | 'audio';
export type CaptureAreaMode = 'full' | 'custom';
export type RecordingStatus = 'idle' | 'countdown' | 'recording' | 'paused' | 'saving';

export type WebcamShape = 'circle' | 'rounded' | 'square' | 'rectangle' | 'hexagon';
export type WebcamSize = 'sm' | 'md' | 'lg' | 'xl';
export type WebcamFrameStyle =
  | 'neon'
  | 'turquoise'
  | 'dual'
  | 'white'
  | 'double'
  | 'glow'
  | 'none';
export type WebcamBgMode = 'none' | 'blur' | 'image' | 'solid' | 'gradient' | 'chroma';
export type SegmentationMethod = 'silhouette' | 'chroma';

export type LanguageCode = 'es' | 'en';
export type ThemeMode = 'deep' | 'graphite' | 'light';
export type AccentMode = 'neon' | 'turquoise' | 'dual';
export type OutputFormat = 'mp4' | 'webm';
export type VideoQuality = 'standard' | 'high' | 'ultra' | 'compact';

export interface CustomRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WebcamConfig {
  enabled: boolean;
  deviceId: string;
  shape: WebcamShape;
  size: WebcamSize;
  frameStyle: WebcamFrameStyle;
  mirror: boolean;
  bgMode: WebcamBgMode;
  segmentationMethod: SegmentationMethod;
  bgBlurAmount: number;
  bgImageUrl: string;
  bgSolidColor: string;
  bgGradientStart: string;
  bgGradientEnd: string;
  chromaColor: string;
  chromaTolerance: number;
  overlayCorner: 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';
  includeInRecording: boolean;
}

export interface RecordingItem {
  id: string;
  title: string;
  createdAt: number;
  duration: number; // seconds
  size: number; // bytes
  width: number;
  height: number;
  fps: number;
  mimeType: string;
  formatLabel: string;
  thumbnailDataUrl: string;
  hasAudio: boolean;
  sourceFolder: string;
  diskPath?: string;
  isEditedCopy?: boolean;
  parentId?: string;
}

export interface RecordingWithBlob extends RecordingItem {
  blob: Blob;
}

export interface TextOverlay {
  id: string;
  text: string;
  startTime: number;
  endTime: number;
  color: string;
  bgColor: string;
  fontSize: number;
  position: 'top' | 'center' | 'bottom' | 'top-left' | 'bottom-left' | 'bottom-right';
}

export interface TimelineSegment {
  id: string;
  start: number;
  end: number;
  deleted: boolean;
}

export interface ShortcutsConfig {
  startStop: string;
  pauseResume: string;
  screenshot: string;
  toggleMic: string;
  toggleCamera: string;
}

export interface AppSettings {
  saveFolder: string;
  format: OutputFormat;
  quality: VideoQuality;
  resolution: '720p' | '1080p' | '1440p' | '2160p' | 'custom';
  fps: 30 | 60;
  defaultCameraId: string;
  defaultMicId: string;
  systemSoundDefault: boolean;
  systemVolumeDefault: number;
  micDefault: boolean;
  micVolumeDefault: number;
  countdownSeconds: 0 | 3 | 5;
  showFloatingBar: boolean;
  excludeRecorderWindow: boolean;
  includeCursor: boolean;
  maxDurationMinutes: number; // 0 = off
  language: LanguageCode;
  theme: ThemeMode;
  accent: AccentMode;
  shortcuts: ShortcutsConfig;
  editorAdAvailable: boolean;
}

export interface DeviceOption {
  deviceId: string;
  label: string;
}

export const BUILTIN_BACKGROUNDS = [
  {
    id: 'studio-dark',
    labelEs: 'Estudio oscuro',
    labelEn: 'Dark studio',
    url: bgStudioDark,
  },
  {
    id: 'minimal-desk',
    labelEs: 'Oficina minimal',
    labelEn: 'Minimal office',
    url: bgMinimalDesk,
  },
  {
    id: 'abstract-nova',
    labelEs: 'Cristal Nova',
    labelEn: 'Nova glass',
    url: bgAbstractNova,
  },
] as const;

export const SOLID_BG_PRESETS = [
  { id: 'obsidian', labelEs: 'Negro', labelEn: 'Black', color: '#070A0D' },
  { id: 'slate', labelEs: 'Grafito', labelEn: 'Graphite', color: '#1B222A' },
  { id: 'emerald', labelEs: 'Esmeralda', labelEn: 'Emerald', color: '#0B2F23' },
  { id: 'teal', labelEs: 'Turquesa', labelEn: 'Teal', color: '#0A363B' },
  { id: 'navy', labelEs: 'Azul noche', labelEn: 'Navy', color: '#0E1C36' },
  { id: 'white', labelEs: 'Blanco', labelEn: 'White', color: '#E8EEF2' },
] as const;

export const GRADIENT_BG_PRESETS = [
  { id: 'nova', labelEs: 'Nova Dual', labelEn: 'Nova Dual', start: '#051E15', end: '#004A52' },
  { id: 'emerald', labelEs: 'Neón oscuro', labelEn: 'Dark Neon', start: '#060D0A', end: '#0D5E3C' },
  { id: 'cyan', labelEs: 'Cian profundo', labelEn: 'Deep Cyan', start: '#05131B', end: '#006E78' },
  { id: 'graphite', labelEs: 'Titanio', labelEn: 'Titanium', start: '#0D1117', end: '#2B3540' },
  { id: 'sunset', labelEs: 'Ámbar noche', labelEn: 'Night Amber', start: '#160E18', end: '#4A2B1D' },
] as const;

export const DEFAULT_WEBCAM_CONFIG: WebcamConfig = {
  enabled: false,
  deviceId: 'default',
  shape: 'circle',
  size: 'md',
  frameStyle: 'dual',
  mirror: true,
  bgMode: 'none',
  segmentationMethod: 'silhouette',
  bgBlurAmount: 10,
  bgImageUrl: BUILTIN_BACKGROUNDS[0].url,
  bgSolidColor: SOLID_BG_PRESETS[0].color,
  bgGradientStart: GRADIENT_BG_PRESETS[0].start,
  bgGradientEnd: GRADIENT_BG_PRESETS[0].end,
  chromaColor: '#00b140',
  chromaTolerance: 65,
  overlayCorner: 'bottom-right',
  includeInRecording: true,
};

export const DEFAULT_SETTINGS: AppSettings = {
  saveFolder: 'Videos/NOVA SCREEN',
  format: 'mp4',
  quality: 'high',
  resolution: '1080p',
  fps: 60,
  defaultCameraId: 'default',
  defaultMicId: 'default',
  systemSoundDefault: true,
  systemVolumeDefault: 85,
  micDefault: true,
  micVolumeDefault: 90,
  countdownSeconds: 3,
  showFloatingBar: true,
  excludeRecorderWindow: true,
  includeCursor: true,
  maxDurationMinutes: 0,
  language: 'es',
  theme: 'deep',
  accent: 'dual',
  shortcuts: {
    startStop: 'F9',
    pauseResume: 'F10',
    screenshot: 'F8',
    toggleMic: 'Ctrl+M',
    toggleCamera: 'Ctrl+Shift+C',
  },
  editorAdAvailable: true,
};

export const RESOLUTION_MAP: Record<Exclude<AppSettings['resolution'], 'custom'>, { w: number; h: number; label: string }> = {
  '720p': { w: 1280, h: 720, label: '1280 × 720 (HD)' },
  '1080p': { w: 1920, h: 1080, label: '1920 × 1080 (Full HD)' },
  '1440p': { w: 2560, h: 1440, label: '2560 × 1440 (2K QHD)' },
  '2160p': { w: 3840, h: 2160, label: '3840 × 2160 (4K UHD)' },
};

export const QUALITY_BITRATE: Record<VideoQuality, number> = {
  compact: 2_500_000,
  standard: 4_500_000,
  high: 8_000_000,
  ultra: 14_000_000,
};
