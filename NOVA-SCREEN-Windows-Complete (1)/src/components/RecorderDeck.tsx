import { useEffect, useRef } from 'react';
import {
  Camera,
  ChevronDown,
  Clock,
  Crop,
  ExternalLink,
  History,
  Link2,
  Maximize,
  Mic,
  MicOff,
  Pause,
  PictureInPicture2,
  Play,
  SlidersHorizontal,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { getCopy } from '../i18n';
import { formatDuration } from '../lib/storage';
import type {
  AppSettings,
  CaptureAreaMode,
  CustomRegion,
  DeviceOption,
  RecordMode,
  RecordingStatus,
  WebcamConfig,
} from '../types';
import { ToggleSwitch } from './ToggleSwitch';
import { getFrameStyleCss, getShapeClasses } from './WebcamStudioModal';

interface RecorderDeckProps {
  settings: AppSettings;
  recordMode: RecordMode;
  onChangeRecordMode: (m: RecordMode) => void;
  captureEnabled: boolean;
  onToggleCapture: (v: boolean) => void;
  areaMode: CaptureAreaMode;
  onChangeAreaMode: (m: CaptureAreaMode) => void;
  selectedDisplay: string;
  onChangeDisplay: (d: string) => void;
  region: CustomRegion;
  onChangeRegion: (r: CustomRegion) => void;
  aspectLocked: boolean;
  onToggleAspectLock: () => void;
  onOpenRegionModal: () => void;
  webcamConfig: WebcamConfig;
  onToggleWebcam: (v: boolean) => void;
  onChangeWebcamDevice: (id: string) => void;
  onOpenWebcamStudio: () => void;
  webcamStream: MediaStream | null;
  cameras: DeviceOption[];
  mics: DeviceOption[];
  systemSoundEnabled: boolean;
  onToggleSystemSound: (v: boolean) => void;
  systemVolume: number;
  onChangeSystemVolume: (v: number) => void;
  micEnabled: boolean;
  onToggleMic: (v: boolean) => void;
  micDeviceId: string;
  onChangeMicDevice: (id: string) => void;
  micVolume: number;
  onChangeMicVolume: (v: number) => void;
  micLevel: number; // 0..1
  recordingStatus: RecordingStatus;
  countdown: number;
  elapsedSeconds: number;
  onStartRecording: () => void;
  onStartDemoRecording: () => void;
  onPauseResume: () => void;
  onStopRecording: () => void;
  onTakeScreenshot: () => void;
  onToggleFloatingPreview: () => void;
  onOpenSettings: () => void;
  onOpenHistory: () => void;
  onCycleMaxDuration: () => void;
  onToggleExcludeWindow: () => void;
  historyCount: number;
}

export function RecorderDeck({
  settings,
  recordMode,
  onChangeRecordMode,
  captureEnabled,
  onToggleCapture,
  areaMode,
  onChangeAreaMode,
  selectedDisplay,
  onChangeDisplay,
  region,
  onChangeRegion,
  aspectLocked,
  onToggleAspectLock,
  onOpenRegionModal,
  webcamConfig,
  onToggleWebcam,
  onChangeWebcamDevice,
  onOpenWebcamStudio,
  webcamStream,
  cameras,
  mics,
  systemSoundEnabled,
  onToggleSystemSound,
  systemVolume,
  onChangeSystemVolume,
  micEnabled,
  onToggleMic,
  micDeviceId,
  onChangeMicDevice,
  micVolume,
  onChangeMicVolume,
  micLevel,
  recordingStatus,
  countdown,
  elapsedSeconds,
  onStartRecording,
  onStartDemoRecording,
  onPauseResume,
  onStopRecording,
  onTakeScreenshot,
  onToggleFloatingPreview,
  onOpenSettings,
  onOpenHistory,
  onCycleMaxDuration,
  onToggleExcludeWindow,
  historyCount,
}: RecorderDeckProps) {
  const t = getCopy(settings.language);
  const camPreviewRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (camPreviewRef.current) {
      camPreviewRef.current.srcObject = webcamStream;
      if (webcamStream) {
        camPreviewRef.current.play().catch(() => {});
      }
    }
  }, [webcamStream]);

  const isRec = recordingStatus === 'recording' || recordingStatus === 'paused';
  const isPaused = recordingStatus === 'paused';
  const isEs = settings.language === 'es';

  const handleWidthChange = (nextW: number) => {
    const w = Math.max(320, Math.min(3840, nextW || 320));
    if (aspectLocked && region.width > 0) {
      const ratio = region.height / region.width;
      onChangeRegion({ ...region, width: w, height: Math.max(200, Math.round(w * ratio)) });
    } else {
      onChangeRegion({ ...region, width: w });
    }
  };

  const handleHeightChange = (nextH: number) => {
    const h = Math.max(200, Math.min(2160, nextH || 200));
    if (aspectLocked && region.height > 0) {
      const ratio = region.width / region.height;
      onChangeRegion({ ...region, height: h, width: Math.max(320, Math.round(h * ratio)) });
    } else {
      onChangeRegion({ ...region, height: h });
    }
  };

  const levelPct = micEnabled ? Math.min(100, Math.round(micLevel * 100 * (micVolume / 100) * 1.4)) : 0;

  return (
    <section
      aria-label={isEs ? 'Panel principal de grabación' : 'Main recorder console'}
      className="overflow-hidden rounded-2xl border border-[var(--nova-border-strong)] bg-[var(--nova-surface)] shadow-xl"
    >
      {/* Compact studio sub-toolbar (mirrors reference image row directly below title bar) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--nova-border)] px-5 py-3">
        <div className="relative flex items-center gap-2">
          <select
            value={recordMode}
            onChange={(e) => onChangeRecordMode(e.target.value as RecordMode)}
            aria-label={isEs ? 'Modo de grabación' : 'Recording mode'}
            className="cursor-pointer appearance-none rounded-lg bg-transparent py-1 pr-7 pl-1 text-sm font-semibold text-[var(--nova-text)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nova-accent)]"
          >
            <option value="video" className="bg-[#0C1116] text-white">
              {t.modes.video}
            </option>
            <option value="webcam" className="bg-[#0C1116] text-white">
              {t.modes.webcam}
            </option>
            <option value="audio" className="bg-[#0C1116] text-white">
              {t.modes.audio}
            </option>
          </select>
          <ChevronDown className="pointer-events-none absolute right-1 h-4 w-4 text-[var(--nova-text-muted)]" />
        </div>

        <div className="flex items-center gap-1.5">
          {typeof window !== 'undefined' && window.novaDesktop?.openBrowser ? (
            <button
              type="button"
              onClick={() => window.novaDesktop?.openBrowser('https://www.google.com')}
              title={isEs ? 'Abrir navegador para grabarlo' : 'Open browser to record'}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--nova-border)] bg-[var(--nova-panel)] px-2.5 text-xs font-medium text-[var(--nova-text-muted)] transition-colors hover:border-[var(--nova-accent)] hover:text-[var(--nova-text)] whitespace-nowrap shrink-0"
            >
              <ExternalLink className="h-3.5 w-3.5 text-[var(--nova-accent)]" />
              <span className="hidden sm:inline">{isEs ? 'Abrir navegador' : 'Open browser'}</span>
            </button>
          ) : (
            <a
              href="https://www.google.com"
              target="_blank"
              rel="noopener noreferrer"
              title={isEs ? 'Abrir navegador para grabarlo' : 'Open browser to record'}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--nova-border)] bg-[var(--nova-panel)] px-2.5 text-xs font-medium text-[var(--nova-text-muted)] transition-colors hover:border-[var(--nova-accent)] hover:text-[var(--nova-text)] whitespace-nowrap shrink-0"
            >
              <ExternalLink className="h-3.5 w-3.5 text-[var(--nova-accent)]" />
              <span className="hidden sm:inline">{isEs ? 'Abrir navegador' : 'Open browser'}</span>
            </a>
          )}
          <button
            type="button"
            onClick={onTakeScreenshot}
            title={t.rec.screenshot}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--nova-border)] bg-[var(--nova-panel)] px-2.5 text-xs font-medium text-[var(--nova-text-muted)] transition-colors hover:border-[var(--nova-border-strong)] hover:text-[var(--nova-text)] whitespace-nowrap shrink-0"
          >
            <Camera className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t.rec.screenshot}</span>
          </button>
          <button
            type="button"
            onClick={onToggleFloatingPreview}
            title={t.rec.miniBar}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--nova-border)] bg-[var(--nova-panel)] px-2.5 text-xs font-medium text-[var(--nova-text-muted)] transition-colors hover:border-[var(--nova-border-strong)] hover:text-[var(--nova-text)] whitespace-nowrap shrink-0"
          >
            <PictureInPicture2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t.rec.miniBar}</span>
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            title={t.nav.settings}
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--nova-border)] bg-[var(--nova-panel)] text-[var(--nova-text-muted)] transition-colors hover:border-[var(--nova-border-strong)] hover:text-[var(--nova-text)]"
            aria-label={t.nav.settings}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Main 5-panel horizontal studio deck */}
      <div className="grid grid-cols-1 gap-3.5 p-5 sm:grid-cols-2 lg:grid-cols-[1.15fr_1fr_0.95fr_1.05fr_0.95fr]">
        {/* Panel A: Screen Selection */}
        <div
          className={`flex min-h-[196px] flex-col justify-between rounded-xl border p-4 transition-colors ${
            captureEnabled && recordMode === 'video'
              ? 'border-[var(--nova-border-strong)] bg-[var(--nova-panel)]'
              : 'border-[var(--nova-border)] bg-[var(--nova-panel)]/55 opacity-75'
          }`}
        >
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onChangeAreaMode('full')}
              disabled={recordMode !== 'video'}
              className={`flex h-14 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border text-xs font-semibold transition-all disabled:cursor-not-allowed ${
                areaMode === 'full' && captureEnabled && recordMode === 'video'
                  ? 'border-[var(--nova-accent)] bg-[var(--nova-accent)]/12 text-[var(--nova-text)]'
                  : 'border-[var(--nova-border-strong)] bg-black/15 text-[var(--nova-text-muted)] hover:text-[var(--nova-text)]'
              }`}
            >
              <Maximize className="h-4 w-4" />
              <span>{t.screen.full}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onChangeAreaMode('custom');
                onOpenRegionModal();
              }}
              disabled={recordMode !== 'video'}
              className={`flex h-14 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border text-xs font-semibold transition-all disabled:cursor-not-allowed ${
                areaMode === 'custom' && captureEnabled && recordMode === 'video'
                  ? 'border-[var(--nova-accent)] bg-[var(--nova-accent)]/12 text-[var(--nova-text)]'
                  : 'border-[var(--nova-border-strong)] bg-black/15 text-[var(--nova-text-muted)] hover:text-[var(--nova-text)]'
              }`}
            >
              <Crop className="h-4 w-4" />
              <span>{t.screen.custom}</span>
            </button>
          </div>

          {/* Selected dimensions */}
          <div className="my-3 flex items-center justify-between gap-1.5">
            <input
              type="number"
              min={320}
              max={3840}
              value={region.width}
              onChange={(e) => handleWidthChange(Number(e.target.value))}
              aria-label={t.screen.width}
              disabled={!captureEnabled || recordMode !== 'video'}
              className="w-full min-w-0 rounded-md border border-[var(--nova-border-strong)] bg-[var(--nova-surface)] px-2 py-1.5 text-center font-mono-tabular text-xs font-semibold text-[var(--nova-text)] focus:border-[var(--nova-accent)] focus:outline-none disabled:opacity-50"
            />
            <button
              type="button"
              onClick={onToggleAspectLock}
              title={isEs ? 'Bloquear proporción' : 'Lock aspect ratio'}
              className={`flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md transition-colors ${
                aspectLocked ? 'text-[var(--nova-accent)]' : 'text-[var(--nova-text-muted)] hover:text-[var(--nova-text)]'
              }`}
            >
              <Link2 className="h-3.5 w-3.5" />
            </button>
            <input
              type="number"
              min={200}
              max={2160}
              value={region.height}
              onChange={(e) => handleHeightChange(Number(e.target.value))}
              aria-label={t.screen.height}
              disabled={!captureEnabled || recordMode !== 'video'}
              className="w-full min-w-0 rounded-md border border-[var(--nova-border-strong)] bg-[var(--nova-surface)] px-2 py-1.5 text-center font-mono-tabular text-xs font-semibold text-[var(--nova-text)] focus:border-[var(--nova-accent)] focus:outline-none disabled:opacity-50"
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <ToggleSwitch
              checked={captureEnabled && recordMode === 'video'}
              onChange={onToggleCapture}
              label={t.screen.title}
              disabled={recordMode !== 'video'}
            />
            <div className="relative min-w-0 flex-1">
              <select
                value={selectedDisplay}
                onChange={(e) => onChangeDisplay(e.target.value)}
                aria-label={t.screen.display}
                disabled={!captureEnabled || recordMode !== 'video'}
                className="w-full cursor-pointer appearance-none truncate rounded-md bg-transparent py-1 pr-5 pl-1 text-right text-xs font-semibold text-[var(--nova-text)] focus:outline-none disabled:opacity-50"
              >
                <option value="display-1" className="bg-[#0C1116] text-white">
                  {isEs ? 'Pantalla 1' : 'Display 1'}
                </option>
                <option value="display-2" className="bg-[#0C1116] text-white">
                  {isEs ? 'Pantalla 2' : 'Display 2'}
                </option>
                <option value="window" className="bg-[#0C1116] text-white">
                  {isEs ? 'Ventana' : 'Window'}
                </option>
                <option value="tab" className="bg-[#0C1116] text-white">
                  {isEs ? 'Pestaña' : 'Browser tab'}
                </option>
              </select>
              <ChevronDown className="pointer-events-none absolute top-1.5 right-0 h-3.5 w-3.5 text-[var(--nova-text-muted)]" />
            </div>
          </div>
        </div>

        {/* Panel B: Webcam */}
        <div
          className={`flex min-h-[196px] flex-col justify-between rounded-xl border p-4 transition-colors ${
            webcamConfig.enabled
              ? 'border-[var(--nova-border-strong)] bg-[var(--nova-panel)]'
              : 'border-[var(--nova-border)] bg-[var(--nova-panel)]/55'
          }`}
        >
          <div className="flex flex-col items-center gap-2">
            <div className="flex w-full items-center justify-center gap-2">
              <button
                type="button"
                onClick={onOpenWebcamStudio}
                className="group relative flex h-16 w-16 shrink-0 cursor-pointer items-center justify-center transition-transform hover:scale-105"
                title={t.webcam.customize}
              >
                <div
                  style={webcamConfig.enabled ? getFrameStyleCss(webcamConfig.frameStyle) : undefined}
                  className={`flex h-full w-full items-center justify-center overflow-hidden ${getShapeClasses(
                    webcamConfig.shape
                  )} ${!webcamConfig.enabled ? 'border border-[var(--nova-border-strong)] bg-black/25' : ''}`}
                >
                  <div
                    className={`flex h-full w-full items-center justify-center overflow-hidden bg-[#0E1419] ${getShapeClasses(
                      webcamConfig.shape
                    )}`}
                  >
                    {webcamStream && webcamConfig.enabled ? (
                      <video
                        ref={camPreviewRef}
                        muted
                        playsInline
                        className={`h-full w-full object-cover ${webcamConfig.mirror ? '-scale-x-100' : ''}`}
                      />
                    ) : (
                      <Camera
                        className={`h-7 w-7 ${
                          webcamConfig.enabled ? 'text-[var(--nova-accent)]' : 'text-[var(--nova-text-muted)]'
                        }`}
                      />
                    )}
                  </div>
                </div>
              </button>

              <div className="relative min-w-0 flex-1">
                <select
                  value={webcamConfig.deviceId}
                  onChange={(e) => onChangeWebcamDevice(e.target.value)}
                  aria-label={t.webcam.title}
                  className="w-full cursor-pointer appearance-none truncate rounded-md border border-[var(--nova-border)] bg-[var(--nova-surface)] py-1.5 pr-6 pl-2 text-[11px] font-medium text-[var(--nova-text)] focus:border-[var(--nova-accent)] focus:outline-none"
                >
                  {cameras.length === 0 ? (
                    <option value="default">{isEs ? 'Cámara principal' : 'Default camera'}</option>
                  ) : (
                    cameras.map((cam) => (
                      <option key={cam.deviceId} value={cam.deviceId}>
                        {cam.label}
                      </option>
                    ))
                  )}
                </select>
                <ChevronDown className="pointer-events-none absolute top-2 right-1.5 h-3 w-3 text-[var(--nova-text-muted)]" />
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenWebcamStudio}
              className="w-full cursor-pointer rounded-md border border-[var(--nova-border)] bg-[var(--nova-surface)] py-1.5 text-[11px] font-medium text-[var(--nova-text-muted)] transition-colors hover:border-[var(--nova-accent)] hover:text-[var(--nova-text)]"
            >
              {t.webcam.customize}
            </button>
          </div>

          <div className="mt-2 flex items-center justify-between gap-2">
            <ToggleSwitch
              checked={webcamConfig.enabled}
              onChange={onToggleWebcam}
              label={t.webcam.title}
            />
            <span className="truncate text-xs font-medium text-[var(--nova-text)]">{t.webcam.title}</span>
          </div>
        </div>

        {/* Panel C: System Sound */}
        <div
          className={`flex min-h-[196px] flex-col justify-between rounded-xl border p-4 transition-colors ${
            systemSoundEnabled
              ? 'border-[var(--nova-border-strong)] bg-[var(--nova-panel)]'
              : 'border-[var(--nova-border)] bg-[var(--nova-panel)]/55'
          }`}
        >
          <div className="flex flex-1 flex-col items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onToggleSystemSound(!systemSoundEnabled)}
              className="cursor-pointer rounded-full p-2 transition-transform hover:scale-105"
              aria-label={t.audio.system}
            >
              {systemSoundEnabled && systemVolume > 0 ? (
                <Volume2 className="h-11 w-11 text-[var(--nova-accent)]" strokeWidth={1.6} />
              ) : (
                <VolumeX className="h-11 w-11 text-[var(--nova-text-muted)]" strokeWidth={1.6} />
              )}
            </button>

            <div className="flex w-full items-center gap-2">
              <input
                type="range"
                min={0}
                max={100}
                value={systemVolume}
                disabled={!systemSoundEnabled}
                onChange={(e) => onChangeSystemVolume(Number(e.target.value))}
                aria-label={t.audio.volume}
                className="nova-slider w-full"
              />
              <span className="w-8 text-right font-mono-tabular text-[11px] text-[var(--nova-text-muted)]">
                {systemSoundEnabled ? systemVolume : 0}
              </span>
            </div>
          </div>

          <div className="mt-2 flex items-center justify-between gap-2">
            <ToggleSwitch
              checked={systemSoundEnabled}
              onChange={onToggleSystemSound}
              label={t.audio.system}
            />
            <span className="truncate text-xs font-medium text-[var(--nova-text)]">{t.audio.system}</span>
          </div>
        </div>

        {/* Panel D: Microphone */}
        <div
          className={`flex min-h-[196px] flex-col justify-between rounded-xl border p-4 transition-colors ${
            micEnabled
              ? 'border-[var(--nova-border-strong)] bg-[var(--nova-panel)]'
              : 'border-[var(--nova-border)] bg-[var(--nova-panel)]/55'
          }`}
        >
          <div className="flex flex-1 flex-col items-center justify-center gap-2.5">
            <div className="flex w-full items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => onToggleMic(!micEnabled)}
                className="cursor-pointer rounded-full p-1 transition-transform hover:scale-105"
                aria-label={t.audio.mic}
              >
                {micEnabled ? (
                  <Mic className="h-9 w-9 text-[var(--nova-accent-alt)]" strokeWidth={1.6} />
                ) : (
                  <MicOff className="h-9 w-9 text-[var(--nova-text-muted)]" strokeWidth={1.6} />
                )}
              </button>
              <div className="relative min-w-0 flex-1">
                <select
                  value={micDeviceId}
                  onChange={(e) => onChangeMicDevice(e.target.value)}
                  aria-label={t.audio.selectMic}
                  className="w-full cursor-pointer appearance-none truncate rounded-md border border-[var(--nova-border)] bg-[var(--nova-surface)] py-1.5 pr-5 pl-2 text-[11px] font-medium text-[var(--nova-text)] focus:border-[var(--nova-accent)] focus:outline-none"
                >
                  {mics.length === 0 ? (
                    <option value="default">{isEs ? 'Micrófono principal' : 'Default mic'}</option>
                  ) : (
                    mics.map((m) => (
                      <option key={m.deviceId} value={m.deviceId}>
                        {m.label}
                      </option>
                    ))
                  )}
                </select>
                <ChevronDown className="pointer-events-none absolute top-2 right-1.5 h-3 w-3 text-[var(--nova-text-muted)]" />
              </div>
            </div>

            <div className="w-full space-y-2">
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={micVolume}
                  disabled={!micEnabled}
                  onChange={(e) => onChangeMicVolume(Number(e.target.value))}
                  aria-label={t.audio.volume}
                  className="nova-slider w-full"
                />
                <span className="w-8 text-right font-mono-tabular text-[11px] text-[var(--nova-text-muted)]">
                  {micEnabled ? micVolume : 0}
                </span>
              </div>

              {/* Real microphone input meter */}
              <div className="flex items-center gap-2">
                <div
                  className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/30"
                  title={t.audio.level}
                >
                  <div
                    className="h-full rounded-full transition-all duration-75"
                    style={{
                      width: `${levelPct}%`,
                      background:
                        levelPct > 82
                          ? '#EF4444'
                          : 'linear-gradient(90deg, var(--nova-accent), var(--nova-accent-alt))',
                    }}
                  />
                </div>
                <span className="text-[10px] font-medium text-[var(--nova-text-muted)] whitespace-nowrap">
                  {micEnabled ? (levelPct > 4 ? t.audio.live : '0 dB') : t.audio.muted}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-2 flex items-center justify-between gap-2">
            <ToggleSwitch
              checked={micEnabled}
              onChange={onToggleMic}
              label={t.audio.mic}
            />
            <span className="truncate text-xs font-medium text-[var(--nova-text)]">{t.audio.mic}</span>
          </div>
        </div>

        {/* Panel E: Big REC Button */}
        <div className="flex min-h-[196px] flex-col items-center justify-center gap-3 rounded-xl border border-[var(--nova-border)] bg-[var(--nova-panel)]/40 p-4 sm:col-span-2 lg:col-span-1">
          {!isRec ? (
            <>
              <button
                type="button"
                onClick={onStartRecording}
                disabled={recordingStatus === 'countdown' || recordingStatus === 'saving'}
                className="group relative flex h-[96px] w-[96px] cursor-pointer items-center justify-center rounded-full border-[5px] border-white/10 transition-transform duration-150 hover:scale-105 active:scale-95 disabled:cursor-wait"
                style={{
                  boxShadow: '0 0 0 1px var(--nova-border-strong), 0 12px 30px -10px var(--nova-glow)',
                }}
              >
                <span
                  className="flex h-[74px] w-[74px] items-center justify-center rounded-full text-lg font-bold tracking-wider transition-opacity group-hover:opacity-95"
                  style={{
                    background:
                      settings.accent === 'turquoise'
                        ? '#00D4C8'
                        : settings.accent === 'neon'
                        ? '#22FF88'
                        : 'linear-gradient(135deg, #22FF88 0%, #00D4C8 100%)',
                    color: '#04140B',
                  }}
                >
                  {recordingStatus === 'countdown'
                    ? countdown
                    : recordingStatus === 'saving'
                    ? '…'
                    : t.rec.start}
                </span>
              </button>

              <div className="font-mono-tabular text-xs font-medium text-[var(--nova-text-muted)]">
                {recordingStatus === 'saving' ? t.rec.saving : '00:00:00'}
              </div>

              <button
                type="button"
                onClick={onStartDemoRecording}
                disabled={recordingStatus !== 'idle'}
                className="cursor-pointer rounded-full border border-[var(--nova-border-strong)] bg-[var(--nova-surface)] px-3.5 py-1.5 text-[11px] font-medium text-[var(--nova-text-muted)] transition-colors hover:border-[var(--nova-accent)] hover:text-[var(--nova-text)] disabled:opacity-45 whitespace-nowrap"
              >
                {t.rec.demoTest}
              </button>
            </>
          ) : (
            <div className="flex flex-col items-center gap-3">
              <div className="nova-rec-active flex items-center gap-2 rounded-full border border-red-500/40 bg-red-500/15 px-3 py-1">
                <span className={`h-2 w-2 rounded-full bg-red-500 ${isPaused ? 'opacity-45' : ''}`} />
                <span className="font-mono-tabular text-sm font-semibold text-white">
                  {formatDuration(elapsedSeconds)}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onPauseResume}
                  className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--nova-border-strong)] bg-[var(--nova-surface)] px-3.5 text-xs font-semibold text-[var(--nova-text)] transition-colors hover:border-[var(--nova-accent)]"
                >
                  {isPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                  {isPaused ? t.rec.resume : t.rec.pause}
                </button>
                <button
                  type="button"
                  onClick={onStopRecording}
                  className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-red-500 px-3.5 text-xs font-semibold text-white transition-opacity hover:opacity-90"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  {t.rec.stop}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom studio bar (matches red-highlighted Recording History strip in reference image) */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--nova-border)] bg-[var(--nova-panel)]/45 px-5 py-3">
        <div className="flex flex-wrap items-center gap-5">
          <button
            type="button"
            onClick={onOpenHistory}
            className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold tracking-wide text-[var(--nova-text)] transition-colors hover:text-[var(--nova-accent)] whitespace-nowrap shrink-0"
          >
            <History className="h-4 w-4 text-[var(--nova-accent)]" />
            <span>{t.footer.history}</span>
            <span className="font-mono-tabular text-[var(--nova-text-muted)]">({historyCount})</span>
          </button>

          <span className="hidden h-4 w-px bg-[var(--nova-border-strong)] sm:inline-block" aria-hidden="true" />

          <button
            type="button"
            onClick={onCycleMaxDuration}
            className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[var(--nova-text-muted)] transition-colors hover:text-[var(--nova-text)] whitespace-nowrap shrink-0"
          >
            <Clock className="h-3.5 w-3.5" />
            <span>
              {t.footer.maxLength}:{' '}
              <strong className="font-mono-tabular font-medium text-[var(--nova-text)]">
                {settings.maxDurationMinutes > 0
                  ? `${settings.maxDurationMinutes} ${t.footer.minutes}`
                  : t.footer.off}
              </strong>
            </span>
          </button>

          <span className="hidden h-4 w-px bg-[var(--nova-border-strong)] sm:inline-block" aria-hidden="true" />

          <button
            type="button"
            onClick={onToggleExcludeWindow}
            className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[var(--nova-text-muted)] transition-colors hover:text-[var(--nova-text)] whitespace-nowrap shrink-0"
          >
            <span>
              {t.footer.excludeWindow}:{' '}
              <strong className="font-medium text-[var(--nova-text)]">
                {settings.excludeRecorderWindow ? 'ON' : t.footer.off}
              </strong>
            </span>
          </button>
        </div>

        <div className="hidden items-center gap-2 font-mono-tabular text-[11px] text-[var(--nova-text-muted)] md:flex">
          <span>{settings.format.toUpperCase()}</span>
          <span aria-hidden="true">·</span>
          <span>{settings.resolution}</span>
          <span aria-hidden="true">·</span>
          <span>{settings.fps} FPS</span>
          <span aria-hidden="true">·</span>
          <span>{settings.shortcuts.startStop}</span>
        </div>
      </div>
    </section>
  );
}
