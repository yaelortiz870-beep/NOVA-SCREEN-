import { useRef, useState } from 'react';
import {
  Camera,
  EyeOff,
  Maximize2,
  Mic,
  MicOff,
  Pause,
  Play,
  SlidersHorizontal,
  Square,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { getCopy } from '../i18n';
import { formatBytes, formatDuration } from '../lib/storage';
import type { LanguageCode, RecordingStatus, WebcamSize } from '../types';

interface FloatingBarProps {
  visible: boolean;
  embedded?: boolean;
  onClosePreview?: () => void;
  lang: LanguageCode;
  status: RecordingStatus;
  elapsedSeconds: number;
  estimatedBytes: number;
  webcamEnabled: boolean;
  webcamSize?: WebcamSize;
  onChangeWebcamSize?: (size: WebcamSize) => void;
  onToggleWebcam: () => void;
  systemSoundEnabled: boolean;
  onToggleSystemSound: () => void;
  micEnabled: boolean;
  onToggleMic: () => void;
  excludeWindow: boolean;
  onToggleExcludeWindow: () => void;
  onPauseResume: () => void;
  onStop: () => void;
  onStart?: () => void;
  onScreenshot: () => void;
  onOpenSettings: () => void;
  onExpandMain?: () => void;
}

export function FloatingBar({
  visible,
  embedded = false,
  onClosePreview,
  lang,
  status,
  elapsedSeconds,
  estimatedBytes,
  webcamEnabled,
  webcamSize = 'md',
  onChangeWebcamSize,
  onToggleWebcam,
  systemSoundEnabled,
  onToggleSystemSound,
  micEnabled,
  onToggleMic,
  excludeWindow,
  onToggleExcludeWindow,
  onPauseResume,
  onStop,
  onStart,
  onScreenshot,
  onOpenSettings,
  onExpandMain,
}: FloatingBarProps) {
  const t = getCopy(lang);
  const isEs = lang === 'es';
  const [showQuick, setShowQuick] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const dragRef = useRef({ active: false, ox: 0, oy: 0 });

  if (!visible) return null;

  const isRec = status === 'recording' || status === 'paused';
  const isPaused = status === 'paused';

  const onPointerDown = (e: React.PointerEvent) => {
    if (embedded) return;
    const parent = (e.currentTarget as HTMLElement).closest('[data-floating-bar]') as HTMLElement | null;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    dragRef.current = {
      active: true,
      ox: e.clientX - rect.left,
      oy: e.clientY - rect.top,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (embedded || !dragRef.current.active) return;
    const x = Math.max(8, Math.min(window.innerWidth - 160, e.clientX - dragRef.current.ox));
    const y = Math.max(8, Math.min(window.innerHeight - 64, e.clientY - dragRef.current.oy));
    setPos({ x, y });
  };

  const onPointerUp = () => {
    dragRef.current.active = false;
  };

  const wrapperStyle: React.CSSProperties | undefined = embedded
    ? undefined
    : pos
    ? { left: `${pos.x}px`, top: `${pos.y}px`, transform: 'none' }
    : { left: '50%', bottom: '28px', transform: 'translateX(-50%)' };

  const webcamSizes: { id: WebcamSize; label: string }[] = [
    { id: 'sm', label: isEs ? 'Pequeña' : 'Small' },
    { id: 'md', label: isEs ? 'Mediana' : 'Medium' },
    { id: 'lg', label: isEs ? 'Grande' : 'Large' },
  ];

  return (
    <div
      data-floating-bar
      style={wrapperStyle}
      className={
        embedded
          ? 'flex h-full w-full items-center justify-center select-none'
          : 'fixed z-50 max-w-[calc(100vw-16px)] select-none'
      }
    >
      {showQuick && !embedded && (
        <div className="mb-2.5 w-64 rounded-2xl border border-white/15 bg-[#0A0F14]/96 p-3.5 text-xs text-white shadow-2xl backdrop-blur-md">
          <div className="mb-2.5 flex items-center justify-between font-semibold">
            <span>{t.floating.quickSettings}</span>
            <button
              type="button"
              onClick={() => setShowQuick(false)}
              className="cursor-pointer text-white/60 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="space-y-2.5">
            {onChangeWebcamSize && (
              <div className="space-y-1">
                <div className="text-[11px] text-white/60">
                  {isEs ? 'Tamaño de cámara' : 'Camera size'}
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {webcamSizes.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => onChangeWebcamSize(s.id)}
                      className={`cursor-pointer rounded-lg px-2 py-1 text-[11px] font-medium transition-colors ${
                        webcamSize === s.id
                          ? 'bg-[#22FF88] text-[#04140B]'
                          : 'bg-white/8 text-white/75 hover:bg-white/15'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={onToggleExcludeWindow}
              className="flex w-full cursor-pointer items-center justify-between rounded-lg bg-white/6 px-2.5 py-2 hover:bg-white/12"
            >
              <span className="flex items-center gap-2">
                <EyeOff className="h-3.5 w-3.5 text-[#00D4C8]" />
                {t.floating.exclude}
              </span>
              <span className={excludeWindow ? 'font-semibold text-[#22FF88]' : 'text-white/50'}>
                {excludeWindow ? 'ON' : 'OFF'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowQuick(false);
                onOpenSettings();
              }}
              className="flex w-full cursor-pointer items-center justify-center rounded-lg border border-white/15 py-1.5 font-medium hover:bg-white/10"
            >
              {t.nav.settings}
            </button>
          </div>
        </div>
      )}

      {/* Exact compact pill bar matching Snapshot_261222141702_38df5316.png */}
      <div
        className={`flex items-center gap-2 rounded-full border border-white/12 bg-[#0B1014]/96 px-3.5 py-2 text-white shadow-2xl backdrop-blur-md ${
          embedded ? 'desktop-drag w-full justify-between' : ''
        }`}
      >
        {/* 6-dot drag grip */}
        <button
          type="button"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          title={isEs ? 'Mover barra' : 'Drag bar'}
          aria-label="Drag bar"
          className={`flex h-8 w-5 shrink-0 items-center justify-center text-white/45 hover:text-white ${
            embedded ? 'desktop-drag cursor-move' : 'cursor-grab active:cursor-grabbing'
          }`}
        >
          <span className="grid grid-cols-3 gap-[3px]">
            <span className="h-[3px] w-[3px] rounded-full bg-current" />
            <span className="h-[3px] w-[3px] rounded-full bg-current" />
            <span className="h-[3px] w-[3px] rounded-full bg-current" />
            <span className="h-[3px] w-[3px] rounded-full bg-current" />
            <span className="h-[3px] w-[3px] rounded-full bg-current" />
            <span className="h-[3px] w-[3px] rounded-full bg-current" />
          </span>
        </button>

        {/* Live red dot + Timer + File size */}
        <div className="desktop-no-drag flex shrink-0 items-center gap-2.5 border-r border-white/12 pr-3">
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              isRec ? (isPaused ? 'bg-amber-400' : 'bg-[#FF3B47] nova-rec-active') : 'bg-[#22FF88]'
            }`}
          />
          <div className="leading-tight">
            <div className="font-mono-tabular text-sm font-bold tracking-wide text-white">
              {formatDuration(elapsedSeconds)}
            </div>
            <div className="font-mono-tabular text-[11px] font-medium text-white/50">
              {formatBytes(estimatedBytes)}
            </div>
          </div>
        </div>

        {/* Pause & solid red square Stop buttons */}
        <div className="desktop-no-drag flex shrink-0 items-center gap-2 border-r border-white/12 pr-3">
          {isRec ? (
            <>
              <button
                type="button"
                onClick={onPauseResume}
                title={isPaused ? t.floating.resume : t.floating.pause}
                aria-label={isPaused ? t.floating.resume : t.floating.pause}
                className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl bg-white/10 text-white transition-colors hover:bg-white/18"
              >
                {isPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={onStop}
                title={t.floating.stop}
                aria-label={t.floating.stop}
                className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl bg-[#FF3B47] text-white shadow-lg shadow-red-500/25 transition-opacity hover:opacity-90"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
              </button>
            </>
          ) : (
            onStart && (
              <button
                type="button"
                onClick={onStart}
                className="flex h-10 cursor-pointer items-center gap-1 rounded-xl bg-[#22FF88] px-3.5 text-xs font-bold text-[#04140B] hover:opacity-90"
              >
                REC
              </button>
            )
          )}
        </div>

        {/* Snapshot, Webcam, System Audio, Mic, Exclude, Quick Settings, Restore/Expand */}
        <div className="desktop-no-drag flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onScreenshot}
            title={t.floating.snapshot}
            aria-label={t.floating.snapshot}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-white/80 transition-colors hover:bg-white/10 hover:text-white"
          >
            <Camera className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onToggleWebcam}
            title={t.floating.camera}
            aria-label={t.floating.camera}
            className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl transition-colors ${
              webcamEnabled
                ? 'bg-[#00D4C8]/18 text-[#00D4C8] ring-1 ring-inset ring-[#00D4C8]/30'
                : 'text-white/55 hover:bg-white/10 hover:text-white'
            }`}
          >
            {webcamEnabled ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onToggleSystemSound}
            title={t.floating.systemSound}
            aria-label={t.floating.systemSound}
            className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl transition-colors ${
              systemSoundEnabled ? 'text-[#22FF88] hover:bg-white/10' : 'text-white/45 hover:bg-white/10'
            }`}
          >
            {systemSoundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onToggleMic}
            title={t.floating.mic}
            aria-label={t.floating.mic}
            className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl transition-colors ${
              micEnabled ? 'text-[#22FF88] hover:bg-white/10' : 'text-white/45 hover:bg-white/10'
            }`}
          >
            {micEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onToggleExcludeWindow}
            title={excludeWindow ? t.floating.excluded : t.floating.exclude}
            aria-label={excludeWindow ? t.floating.excluded : t.floating.exclude}
            className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl transition-colors ${
              excludeWindow ? 'bg-white/10 text-[#00D4C8]' : 'text-white/55 hover:bg-white/10 hover:text-white'
            }`}
          >
            <EyeOff className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => (embedded ? onOpenSettings() : setShowQuick((s) => !s))}
            title={t.floating.quickSettings}
            aria-label={t.floating.quickSettings}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-white/75 transition-colors hover:bg-white/10 hover:text-white"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onExpandMain || onClosePreview}
            title={isEs ? 'Volver al panel principal' : 'Return to main panel'}
            aria-label={isEs ? 'Volver al panel principal' : 'Return to main panel'}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-white/75 transition-colors hover:bg-white/10 hover:text-white"
          >
            <Maximize2 className="h-4 w-4" />
          </button>

          {!isRec && !embedded && onClosePreview && (
            <button
              type="button"
              onClick={onClosePreview}
              title={isEs ? 'Cerrar barra' : 'Close bar'}
              className="flex h-8 w-7 cursor-pointer items-center justify-center rounded-lg text-white/45 hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
