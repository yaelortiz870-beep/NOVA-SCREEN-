import { useRef, useState } from 'react';
import {
  Camera,
  ChevronUp,
  EyeOff,
  GripHorizontal,
  Mic,
  MicOff,
  Minimize2,
  Pause,
  Play,
  Settings2,
  Square,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { getCopy } from '../i18n';
import { formatBytes, formatDuration } from '../lib/storage';
import type { LanguageCode, RecordingStatus } from '../types';

interface FloatingBarProps {
  visible: boolean;
  onClosePreview?: () => void;
  lang: LanguageCode;
  status: RecordingStatus;
  elapsedSeconds: number;
  estimatedBytes: number;
  webcamEnabled: boolean;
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
}

export function FloatingBar({
  visible,
  onClosePreview,
  lang,
  status,
  elapsedSeconds,
  estimatedBytes,
  webcamEnabled,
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
}: FloatingBarProps) {
  const t = getCopy(lang);
  const [minimized, setMinimized] = useState(false);
  const [showQuick, setShowQuick] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const dragRef = useRef({ active: false, ox: 0, oy: 0 });

  if (!visible) return null;

  const isRec = status === 'recording' || status === 'paused';
  const isPaused = status === 'paused';

  const onPointerDown = (e: React.PointerEvent) => {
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
    if (!dragRef.current.active) return;
    const x = Math.max(8, Math.min(window.innerWidth - 120, e.clientX - dragRef.current.ox));
    const y = Math.max(8, Math.min(window.innerHeight - 56, e.clientY - dragRef.current.oy));
    setPos({ x, y });
  };

  const onPointerUp = () => {
    dragRef.current.active = false;
  };

  const style: React.CSSProperties = pos
    ? { left: `${pos.x}px`, top: `${pos.y}px`, transform: 'none' }
    : { left: '50%', bottom: '20px', transform: 'translateX(-50%)' };

  return (
    <div
      data-floating-bar
      style={style}
      className="fixed z-40 max-w-[calc(100vw-16px)] select-none"
    >
      {showQuick && !minimized && (
        <div className="mb-2 w-64 rounded-xl border border-white/15 bg-[#0A0F14]/95 p-3 text-xs text-white shadow-2xl backdrop-blur-md">
          <div className="mb-2 flex items-center justify-between font-semibold">
            <span>{t.floating.quickSettings}</span>
            <button
              type="button"
              onClick={() => setShowQuick(false)}
              className="cursor-pointer text-white/60 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="space-y-2">
            <button
              type="button"
              onClick={onToggleExcludeWindow}
              className="flex w-full cursor-pointer items-center justify-between rounded-lg bg-white/5 px-2.5 py-2 hover:bg-white/10"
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

      {minimized ? (
        <div className="flex items-center gap-2 rounded-full border border-white/15 bg-[#080C10]/94 px-3 py-1.5 text-white shadow-2xl backdrop-blur-md">
          <button
            type="button"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            className="cursor-grab text-white/50 hover:text-white active:cursor-grabbing"
            title="Mover"
          >
            <GripHorizontal className="h-3.5 w-3.5" />
          </button>
          <span className={`h-2 w-2 rounded-full ${isRec ? (isPaused ? 'bg-amber-400' : 'bg-red-500') : 'bg-[#22FF88]'}`} />
          <span className="font-mono-tabular text-xs font-semibold">{formatDuration(elapsedSeconds)}</span>
          {isRec && (
            <button
              type="button"
              onClick={onStop}
              title={t.floating.stop}
              className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-red-500 text-white hover:opacity-90"
            >
              <Square className="h-2.5 w-2.5 fill-current" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setMinimized(false)}
            title={t.floating.expand}
            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full hover:bg-white/10"
          >
            <ChevronUp className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-white/15 bg-[#080C10]/94 px-2.5 py-1.5 text-white shadow-2xl backdrop-blur-md">
          {/* Drag grip */}
          <button
            type="button"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            className="flex h-8 w-5 shrink-0 cursor-grab items-center justify-center text-white/45 hover:text-white active:cursor-grabbing"
            aria-label="Drag floating bar"
          >
            <GripHorizontal className="h-4 w-4" />
          </button>

          {/* Timer + Live file size */}
          <div className="flex shrink-0 items-center gap-2 border-r border-white/12 pr-2.5">
            <span className={`h-2 w-2 rounded-full ${isRec ? (isPaused ? 'bg-amber-400' : 'bg-red-500') : 'bg-[#22FF88]'}`} />
            <div className="leading-none">
              <div className="font-mono-tabular text-xs font-semibold">{formatDuration(elapsedSeconds)}</div>
              <div className="mt-0.5 font-mono-tabular text-[10px] text-white/55">
                {formatBytes(estimatedBytes)}
              </div>
            </div>
          </div>

          {/* Primary transport */}
          {isRec ? (
            <>
              <button
                type="button"
                onClick={onPauseResume}
                title={isPaused ? t.floating.resume : t.floating.pause}
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-white/10 text-white transition-colors hover:bg-white/20"
              >
                {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={onStop}
                title={t.floating.stop}
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-red-500 text-white transition-opacity hover:opacity-90"
              >
                <Square className="h-3 w-3 fill-current" />
              </button>
            </>
          ) : (
            onStart && (
              <button
                type="button"
                onClick={onStart}
                className="flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-[#22FF88] px-2.5 text-xs font-bold text-[#04140B] hover:opacity-90"
              >
                REC
              </button>
            )
          )}

          <span className="mx-0.5 h-5 w-px shrink-0 bg-white/12" aria-hidden="true" />

          {/* Secondary capture controls */}
          <button
            type="button"
            onClick={onScreenshot}
            title={t.floating.snapshot}
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-white/80 transition-colors hover:bg-white/10 hover:text-white"
          >
            <Camera className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onToggleWebcam}
            title={t.floating.camera}
            className={`flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg transition-colors ${
              webcamEnabled ? 'bg-[#00D4C8]/20 text-[#00D4C8]' : 'text-white/55 hover:bg-white/10 hover:text-white'
            }`}
          >
            {webcamEnabled ? <Video className="h-3.5 w-3.5" /> : <VideoOff className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={onToggleSystemSound}
            title={t.floating.systemSound}
            className={`flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg transition-colors ${
              systemSoundEnabled ? 'text-[#22FF88] hover:bg-white/10' : 'text-white/50 hover:bg-white/10'
            }`}
          >
            {systemSoundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={onToggleMic}
            title={t.floating.mic}
            className={`flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg transition-colors ${
              micEnabled ? 'text-[#22FF88] hover:bg-white/10' : 'text-white/50 hover:bg-white/10'
            }`}
          >
            {micEnabled ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={onToggleExcludeWindow}
            title={excludeWindow ? t.floating.excluded : t.floating.exclude}
            className={`flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg transition-colors ${
              excludeWindow ? 'bg-white/12 text-[#00D4C8]' : 'text-white/55 hover:bg-white/10 hover:text-white'
            }`}
          >
            <EyeOff className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setShowQuick((s) => !s)}
            title={t.floating.quickSettings}
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-white/75 transition-colors hover:bg-white/10 hover:text-white"
          >
            <Settings2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setMinimized(true)}
            title={t.floating.minimize}
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-white/75 transition-colors hover:bg-white/10 hover:text-white"
          >
            <Minimize2 className="h-3.5 w-3.5" />
          </button>

          {!isRec && onClosePreview && (
            <button
              type="button"
              onClick={onClosePreview}
              title={lang === 'es' ? 'Cerrar vista previa' : 'Close preview'}
              className="flex h-8 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-white/50 hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
