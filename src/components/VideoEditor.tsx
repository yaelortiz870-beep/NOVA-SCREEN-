import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Film,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  Scissors,
  Trash2,
  Type,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { getCopy } from '../i18n';
import { captureVideoThumbnail, pickSupportedMimeType } from '../lib/recorder';
import {
  formatBytes,
  formatShortDuration,
  getRecordingById,
  safeFileName,
  saveRecording,
  triggerDownload,
} from '../lib/storage';
import type {
  AppSettings,
  RecordingItem,
  RecordingWithBlob,
  TextOverlay,
  TimelineSegment,
} from '../types';

interface VideoEditorProps {
  recording: RecordingItem | null;
  settings: AppSettings;
  onGoToHistory: () => void;
  onCreateSample: () => void;
  creatingSample: boolean;
  onSavedCopy: (item: RecordingItem) => void;
  onNotify: (msg: string) => void;
}

export function VideoEditor({
  recording,
  settings,
  onGoToHistory,
  onCreateSample,
  creatingSample,
  onSavedCopy,
  onNotify,
}: VideoEditorProps) {
  const t = getCopy(settings.language);
  const isEs = settings.language === 'es';
  const videoRef = useRef<HTMLVideoElement>(null);

  const [fullRec, setFullRec] = useState<RecordingWithBlob | null>(null);
  const [videoUrl, setVideoUrl] = useState('');
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);

  const [segments, setSegments] = useState<TimelineSegment[]>([]);
  const [selectedSegId, setSelectedSegId] = useState<string | null>(null);
  const [overlays, setOverlays] = useState<TextOverlay[]>([]);
  const [newText, setNewText] = useState('');
  const [newTextColor, setNewTextColor] = useState('#FFFFFF');
  const [newTextPos, setNewTextPos] = useState<TextOverlay['position']>('bottom');
  const [newTextSize, setNewTextSize] = useState(34);

  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [adDismissed, setAdDismissed] = useState(false);

  const showSquareAd = settings.editorAdAvailable && !adDismissed;

  // Load real video Blob from IndexedDB
  useEffect(() => {
    let url = '';
    let cancelled = false;
    setPlaying(false);
    setCurrentTime(0);
    setOverlays([]);
    setSelectedSegId(null);

    if (!recording) {
      setFullRec(null);
      setVideoUrl('');
      setDuration(0);
      setSegments([]);
      return;
    }

    getRecordingById(recording.id).then((loaded) => {
      if (cancelled || !loaded) return;
      url = URL.createObjectURL(loaded.blob);
      setFullRec(loaded);
      setVideoUrl(url);
      const d = Math.max(0.5, loaded.duration || 5);
      setDuration(d);
      const initialSeg: TimelineSegment = {
        id: 'seg-initial',
        start: 0,
        end: d,
        deleted: false,
      };
      setSegments([initialSeg]);
      setSelectedSegId(initialSeg.id);
    });

    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [recording]);

  // Reset ad dismissed state if settings re-enables ads
  useEffect(() => {
    if (settings.editorAdAvailable) {
      setAdDismissed(false);
    }
  }, [settings.editorAdAvailable]);

  // Skip deleted segments seamlessly during live preview playback
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !playing || segments.length === 0) return;

    const currentSeg = segments.find((s) => currentTime >= s.start && currentTime < s.end - 0.05);
    if (currentSeg && currentSeg.deleted) {
      const nextActive = segments.find((s) => !s.deleted && s.start >= currentSeg.end - 0.05);
      if (nextActive) {
        v.currentTime = nextActive.start;
      } else {
        v.pause();
        setPlaying(false);
      }
    }
  }, [currentTime, playing, segments]);

  const activeOverlays = useMemo(
    () => overlays.filter((o) => currentTime >= o.startTime && currentTime <= o.endTime),
    [overlays, currentTime]
  );

  const activeDuration = useMemo(
    () => segments.filter((s) => !s.deleted).reduce((acc, s) => acc + Math.max(0, s.end - s.start), 0),
    [segments]
  );

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v || !videoUrl) return;
    if (v.paused) {
      const firstActive = segments.find((s) => !s.deleted);
      if (firstActive && (v.currentTime >= duration - 0.1 || !segments.some((s) => !s.deleted && v.currentTime >= s.start && v.currentTime < s.end))) {
        v.currentTime = firstActive.start;
      }
      v.play().catch(() => {});
      setPlaying(true);
    } else {
      v.pause();
      setPlaying(false);
    }
  };

  const handleSeek = (nextTime: number) => {
    const v = videoRef.current;
    const clamped = Math.max(0, Math.min(duration, nextTime));
    if (v) v.currentTime = clamped;
    setCurrentTime(clamped);
  };

  const handleVolumeChange = (val: number) => {
    setVolume(val);
    setMuted(val === 0);
    if (videoRef.current) {
      videoRef.current.volume = val;
      videoRef.current.muted = val === 0;
    }
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    if (videoRef.current) {
      videoRef.current.muted = next;
    }
  };

  const handleSplitAtPlayhead = () => {
    if (!duration || currentTime <= 0.1 || currentTime >= duration - 0.1) return;
    setSegments((prev) => {
      const idx = prev.findIndex((s) => currentTime > s.start + 0.08 && currentTime < s.end - 0.08);
      if (idx === -1) return prev;
      const target = prev[idx];
      const left: TimelineSegment = {
        ...target,
        id: `seg-${Date.now()}-a`,
        end: Number(currentTime.toFixed(2)),
      };
      const right: TimelineSegment = {
        ...target,
        id: `seg-${Date.now()}-b`,
        start: Number(currentTime.toFixed(2)),
      };
      setSelectedSegId(right.id);
      return [...prev.slice(0, idx), left, right, ...prev.slice(idx + 1)];
    });
  };

  const handleTrimStart = () => {
    if (currentTime <= 0.05 || currentTime >= duration - 0.2) return;
    setSegments((prev) =>
      prev.map((s) => {
        if (s.end <= currentTime) return { ...s, deleted: true };
        if (s.start < currentTime && s.end > currentTime) {
          return { ...s, start: Number(currentTime.toFixed(2)), deleted: false };
        }
        return s;
      })
    );
  };

  const handleTrimEnd = () => {
    if (currentTime <= 0.2 || currentTime >= duration - 0.05) return;
    setSegments((prev) =>
      prev.map((s) => {
        if (s.start >= currentTime) return { ...s, deleted: true };
        if (s.start < currentTime && s.end > currentTime) {
          return { ...s, end: Number(currentTime.toFixed(2)), deleted: false };
        }
        return s;
      })
    );
  };

  const handleDeleteSelectedSegment = () => {
    if (!selectedSegId) return;
    const activeCount = segments.filter((s) => !s.deleted).length;
    const target = segments.find((s) => s.id === selectedSegId);
    if (!target) return;
    if (!target.deleted && activeCount <= 1) {
      onNotify(isEs ? 'Debe quedar al menos un fragmento activo.' : 'At least one active segment is required.');
      return;
    }
    setSegments((prev) =>
      prev.map((s) => (s.id === selectedSegId ? { ...s, deleted: !s.deleted } : s))
    );
  };

  const handleRestoreAll = () => {
    const single: TimelineSegment = { id: 'seg-restored', start: 0, end: duration, deleted: false };
    setSegments([single]);
    setSelectedSegId(single.id);
  };

  const handleAddTextOverlay = () => {
    const trimmed = newText.trim();
    if (!trimmed) return;
    const start = Number(currentTime.toFixed(2));
    const end = Number(Math.min(duration, start + 3).toFixed(2));
    setOverlays((prev) => [
      ...prev,
      {
        id: `txt-${Date.now()}`,
        text: trimmed,
        startTime: start,
        endTime: Math.max(start + 0.5, end),
        color: newTextColor,
        bgColor: 'rgba(6, 9, 12, 0.72)',
        fontSize: newTextSize,
        position: newTextPos,
      },
    ]);
    setNewText('');
  };

  const exportEditedCopy = async (downloadImmediately: boolean) => {
    if (!fullRec || !videoUrl || exporting) return;
    const keepSegments = segments.filter((s) => !s.deleted && s.end > s.start + 0.05);
    if (keepSegments.length === 0) return;

    setExporting(true);
    setExportProgress(0);

    try {
      const srcVideo = document.createElement('video');
      srcVideo.src = videoUrl;
      srcVideo.playsInline = true;
      srcVideo.crossOrigin = 'anonymous';
      await new Promise<void>((res, rej) => {
        srcVideo.onloadedmetadata = () => res();
        srcVideo.onerror = () => rej(new Error('Could not load video'));
      });

      const w = srcVideo.videoWidth || fullRec.width || 1280;
      const h = srcVideo.videoHeight || fullRec.height || 720;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d')!;
      const canvasStream = canvas.captureStream(30);

      // Attach audio from hidden video element when supported
      let audioStream: MediaStream | null = null;
      const vAny = srcVideo as HTMLVideoElement & { captureStream?: () => MediaStream };
      if (typeof vAny.captureStream === 'function') {
        try {
          audioStream = vAny.captureStream();
          audioStream.getAudioTracks().forEach((track) => canvasStream.addTrack(track));
        } catch {
          // ignore if unavailable
        }
      }

      const picked = pickSupportedMimeType(settings.format, false);
      const recorder = picked.mimeType
        ? new MediaRecorder(canvasStream, { mimeType: picked.mimeType, videoBitsPerSecond: 6_000_000 })
        : new MediaRecorder(canvasStream);

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      const done = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: picked.mimeType || 'video/webm' }));
      });

      recorder.start(200);
      let renderedSec = 0;
      const totalOut = Math.max(0.5, activeDuration);

      for (const seg of keepSegments) {
        srcVideo.currentTime = seg.start;
        await new Promise<void>((res) => {
          srcVideo.onseeked = () => res();
        });
        await srcVideo.play().catch(() => {});

        await new Promise<void>((resolve) => {
          const tick = () => {
            ctx.drawImage(srcVideo, 0, 0, w, h);

            // Render matching text overlays into exported video
            const tNow = srcVideo.currentTime;
            overlays
              .filter((o) => tNow >= o.startTime && tNow <= o.endTime)
              .forEach((o) => {
                ctx.save();
                ctx.font = `700 ${Math.round((o.fontSize / 720) * h)}px "Plus Jakarta Sans", sans-serif`;
                const metrics = ctx.measureText(o.text);
                const padX = 24;
                const padY = 12;
                const boxW = metrics.width + padX * 2;
                const boxH = Math.round((o.fontSize / 720) * h) + padY * 2;
                let tx = (w - boxW) / 2;
                let ty = h - boxH - h * 0.08;
                if (o.position === 'top') ty = h * 0.08;
                else if (o.position === 'center') ty = (h - boxH) / 2;
                else if (o.position === 'top-left') {
                  tx = w * 0.05;
                  ty = h * 0.08;
                } else if (o.position === 'bottom-left') {
                  tx = w * 0.05;
                } else if (o.position === 'bottom-right') {
                  tx = w - boxW - w * 0.05;
                }
                ctx.fillStyle = o.bgColor;
                ctx.beginPath();
                ctx.roundRect(tx, ty, boxW, boxH, 12);
                ctx.fill();
                ctx.fillStyle = o.color;
                ctx.textBaseline = 'middle';
                ctx.fillText(o.text, tx + padX, ty + boxH / 2);
                ctx.restore();
              });

            const segElapsed = Math.max(0, srcVideo.currentTime - seg.start);
            setExportProgress(Math.min(99, Math.round(((renderedSec + segElapsed) / totalOut) * 100)));

            if (srcVideo.currentTime >= seg.end || srcVideo.ended) {
              srcVideo.pause();
              renderedSec += Math.max(0, seg.end - seg.start);
              resolve();
            } else {
              requestAnimationFrame(tick);
            }
          };
          requestAnimationFrame(tick);
        });
      }

      recorder.stop();
      const blob = await done;
      const thumb = await captureVideoThumbnail(blob);
      const copyTitle = `${fullRec.title} (${isEs ? 'Editado' : 'Edited'})`;

      const saved: RecordingWithBlob = {
        id: `rec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: copyTitle,
        createdAt: Date.now(),
        duration: totalOut,
        size: blob.size,
        width: w,
        height: h,
        fps: 30,
        mimeType: blob.type || picked.mimeType || 'video/webm',
        formatLabel: picked.formatLabel,
        thumbnailDataUrl: thumb,
        hasAudio: fullRec.hasAudio,
        sourceFolder: settings.saveFolder,
        isEditedCopy: true,
        parentId: fullRec.id,
        blob,
      };

      await saveRecording(saved);
      const { blob: _b, ...meta } = saved;
      onSavedCopy(meta);

      if (downloadImmediately) {
        triggerDownload(blob, safeFileName(copyTitle, picked.ext));
      }

      setExportProgress(100);
      onNotify(
        isEs
          ? 'Copia editada guardada. El video original permanece intacto.'
          : 'Edited copy saved. Original video remains untouched.'
      );
    } catch {
      onNotify(isEs ? 'No se pudo exportar el video editado.' : 'Could not export edited video.');
    } finally {
      setExporting(false);
    }
  };

  if (!recording) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--nova-border-strong)] bg-[var(--nova-surface)] px-6 py-20 text-center">
        <Film className="mb-3 h-11 w-11 text-[var(--nova-text-muted)] opacity-60" strokeWidth={1.5} />
        <h2 className="text-lg font-semibold text-[var(--nova-text)]">{t.editor.noVideoSelected}</h2>
        <p className="mt-1 max-w-md text-xs text-[var(--nova-text-muted)]">{t.editor.selectHint}</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2.5">
          <button
            type="button"
            onClick={onGoToHistory}
            className="cursor-pointer rounded-lg border border-[var(--nova-border-strong)] bg-[var(--nova-panel)] px-4 py-2 text-xs font-semibold text-[var(--nova-text)] hover:border-[var(--nova-accent)]"
          >
            {t.editor.backToHistory}
          </button>
          <button
            type="button"
            onClick={onCreateSample}
            disabled={creatingSample}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--nova-accent)] px-4 py-2 text-xs font-semibold text-[var(--nova-accent-ink)] hover:opacity-90 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            {creatingSample ? '…' : t.editor.createSample}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Editor Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--nova-border)] bg-[var(--nova-surface)] px-5 py-3">
        <div className="min-w-0">
          <h2 className="truncate text-base font-semibold text-[var(--nova-text)]">{recording.title}</h2>
          <p className="text-xs text-[var(--nova-text-muted)]">
            <span className="font-mono-tabular">{formatShortDuration(activeDuration)}</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span className="font-mono-tabular">{formatBytes(recording.size)}</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span>{t.editor.originalSafe}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!showSquareAd && settings.editorAdAvailable && (
            <button
              type="button"
              onClick={() => setAdDismissed(false)}
              className="cursor-pointer rounded-lg border border-[var(--nova-border)] px-3 py-1.5 text-[11px] font-medium text-[var(--nova-text-muted)] hover:text-[var(--nova-text)]"
            >
              {t.editor.adRestore}
            </button>
          )}
          <button
            type="button"
            onClick={() => exportEditedCopy(true)}
            disabled={exporting}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--nova-border-strong)] bg-[var(--nova-panel)] px-3.5 py-2 text-xs font-medium text-[var(--nova-text)] transition-colors hover:border-[var(--nova-accent)] disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            {t.editor.downloadOnly}
          </button>
          <button
            type="button"
            onClick={() => exportEditedCopy(false)}
            disabled={exporting}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--nova-accent)] px-4 py-2 text-xs font-semibold text-[var(--nova-accent-ink)] transition-opacity hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
          >
            {exporting ? (
              <span>
                {t.editor.exporting} {exportProgress}%
              </span>
            ) : (
              <>
                <Save className="h-3.5 w-3.5" />
                {t.editor.saveCopy}
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main Player + Optional Square Ad Slot (when closed, player expands to full 100% width!) */}
      <div
        className={`grid grid-cols-1 gap-4 items-start ${
          showSquareAd ? 'lg:grid-cols-[minmax(0,1fr)_300px]' : 'lg:grid-cols-1'
        }`}
      >
        {/* Video Player Container */}
        <div className="overflow-hidden rounded-2xl border border-[var(--nova-border-strong)] bg-[var(--nova-surface)]">
          <div className="relative flex aspect-video w-full items-center justify-center bg-black">
            {videoUrl ? (
              <video
                ref={videoRef}
                src={videoUrl}
                onLoadedMetadata={(e) => {
                  const d = e.currentTarget.duration;
                  if (Number.isFinite(d) && d > 0) {
                    setDuration(d);
                    setSegments((prev) =>
                      prev.length === 1 && prev[0].id === 'seg-initial'
                        ? [{ ...prev[0], end: d }]
                        : prev
                    );
                  }
                }}
                onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                onEnded={() => setPlaying(false)}
                onClick={togglePlay}
                className="h-full w-full cursor-pointer object-contain"
              />
            ) : (
              <span className="text-xs text-white/60">{isEs ? 'Cargando…' : 'Loading…'}</span>
            )}

            {/* Live Text Overlays preview */}
            {activeOverlays.map((o) => {
              const posClass =
                o.position === 'top'
                  ? 'top-[8%] left-1/2 -translate-x-1/2'
                  : o.position === 'center'
                  ? 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2'
                  : o.position === 'top-left'
                  ? 'top-[8%] left-[5%]'
                  : o.position === 'bottom-left'
                  ? 'bottom-[10%] left-[5%]'
                  : o.position === 'bottom-right'
                  ? 'bottom-[10%] right-[5%]'
                  : 'bottom-[10%] left-1/2 -translate-x-1/2';
              return (
                <div
                  key={o.id}
                  style={{
                    color: o.color,
                    backgroundColor: o.bgColor,
                    fontSize: `${Math.max(14, Math.round(o.fontSize * 0.6))}px`,
                  }}
                  className={`pointer-events-none absolute rounded-lg px-4 py-1.5 font-bold shadow-lg ${posClass}`}
                >
                  {o.text}
                </div>
              );
            })}
          </div>

          {/* Transport Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--nova-border)] px-4 py-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={togglePlay}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg bg-[var(--nova-accent)] text-[var(--nova-accent-ink)] hover:opacity-90"
                aria-label={playing ? t.editor.pause : t.editor.play}
              >
                {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}
              </button>
              <span className="font-mono-tabular text-xs font-medium text-[var(--nova-text)]">
                {formatShortDuration(currentTime)}{' '}
                <span className="text-[var(--nova-text-muted)]">/ {formatShortDuration(duration)}</span>
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleMute}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--nova-text-muted)] hover:bg-[var(--nova-panel)] hover:text-[var(--nova-text)]"
                aria-label="Mute"
              >
                {muted || volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                className="nova-slider w-24"
              />
            </div>
          </div>
        </div>

        {/* Square Ad Slot — strictly inside editor beside player, dismissible! */}
        {showSquareAd && (
          <aside
            aria-label={t.editor.adLabel}
            className="flex aspect-square w-full flex-col justify-between rounded-2xl border border-[var(--nova-border)] bg-[var(--nova-surface)] p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[var(--nova-text-muted)]">
                {t.editor.adLabel}
              </span>
              <button
                type="button"
                onClick={() => setAdDismissed(true)}
                title={t.editor.adClose}
                aria-label={t.editor.adClose}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-[var(--nova-border)] text-[var(--nova-text-muted)] transition-colors hover:border-[var(--nova-border-strong)] hover:text-[var(--nova-text)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="my-auto flex flex-col items-start gap-2.5">
              <div
                className="flex h-11 w-11 items-center justify-center rounded-xl"
                style={{
                  background: 'linear-gradient(135deg, rgba(34,255,136,0.18), rgba(0,212,200,0.18))',
                  border: '1px solid rgba(34,255,136,0.35)',
                }}
              >
                <CheckCircle2 className="h-5 w-5 text-[var(--nova-accent)]" />
              </div>
              <h3 className="text-base font-semibold leading-snug text-[var(--nova-text)]">
                {t.editor.adTitle}
              </h3>
              <p className="text-xs leading-relaxed text-[var(--nova-text-muted)]">
                {t.editor.adBody}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNotify(isEs ? 'Espacio publicitario cuadrado listo para tu red de anuncios (AdSense / patrocinador).' : 'Square ad slot ready for your ad network or direct sponsor.')}
              className="w-full cursor-pointer rounded-lg border border-[var(--nova-border-strong)] bg-[var(--nova-panel)] py-2 text-xs font-semibold text-[var(--nova-text)] transition-colors hover:border-[var(--nova-accent)]"
            >
              {t.editor.adCta}
            </button>
          </aside>
        )}
      </div>

      {/* Timeline & Editing Toolbar */}
      <div className="space-y-4 rounded-2xl border border-[var(--nova-border)] bg-[var(--nova-surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[var(--nova-text)]">{t.editor.timeline}</span>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleTrimStart}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--nova-border)] bg-[var(--nova-panel)] px-2.5 py-1.5 text-xs font-medium text-[var(--nova-text)] hover:border-[var(--nova-accent)]"
            >
              {t.editor.trimStart}
            </button>
            <button
              type="button"
              onClick={handleTrimEnd}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--nova-border)] bg-[var(--nova-panel)] px-2.5 py-1.5 text-xs font-medium text-[var(--nova-text)] hover:border-[var(--nova-accent)]"
            >
              {t.editor.trimEnd}
            </button>
            <button
              type="button"
              onClick={handleSplitAtPlayhead}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--nova-border)] bg-[var(--nova-panel)] px-2.5 py-1.5 text-xs font-medium text-[var(--nova-text)] hover:border-[var(--nova-accent-alt)]"
            >
              <Scissors className="h-3.5 w-3.5 text-[var(--nova-accent-alt)]" />
              {t.editor.split}
            </button>
            <button
              type="button"
              onClick={handleDeleteSelectedSegment}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--nova-border)] bg-[var(--nova-panel)] px-2.5 py-1.5 text-xs font-medium text-[var(--nova-text)] hover:border-red-500/50 hover:text-red-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {t.editor.deleteSegment}
            </button>
            <button
              type="button"
              onClick={handleRestoreAll}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--nova-border)] bg-[var(--nova-panel)] px-2.5 py-1.5 text-xs font-medium text-[var(--nova-text-muted)] hover:text-[var(--nova-text)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {t.editor.restoreAll}
            </button>
          </div>
        </div>

        {/* Multi-segment visual timeline */}
        <div
          onClick={(e) => {
            if (!duration) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            handleSeek(ratio * duration);
          }}
          className="relative h-16 w-full cursor-pointer overflow-hidden rounded-xl border border-[var(--nova-border-strong)] bg-[#070B0F]"
        >
          <div className="flex h-full w-full items-stretch gap-0.5 p-1.5">
            {segments.map((seg) => {
              const widthPct = duration > 0 ? ((seg.end - seg.start) / duration) * 100 : 100;
              const isSelected = seg.id === selectedSegId;
              return (
                <button
                  key={seg.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedSegId(seg.id);
                    handleSeek(seg.start);
                  }}
                  style={{ width: `${Math.max(2, widthPct)}%` }}
                  className={`relative flex h-full cursor-pointer items-center justify-center overflow-hidden rounded-lg border text-[11px] font-mono-tabular transition-colors ${
                    seg.deleted
                      ? 'border-red-500/40 bg-red-950/35 text-red-300/75 line-through'
                      : isSelected
                      ? 'border-[var(--nova-accent)] bg-[var(--nova-accent)]/20 text-white'
                      : 'border-[#00D4C8]/45 bg-[#00D4C8]/12 text-white/85 hover:bg-[#00D4C8]/20'
                  }`}
                >
                  <span className="truncate px-2">
                    {seg.deleted
                      ? t.editor.deletedLabel
                      : `${formatShortDuration(seg.start)}–${formatShortDuration(seg.end)}`}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Playhead */}
          {duration > 0 && (
            <div
              className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_8px_#fff]"
              style={{ left: `${(currentTime / duration) * 100}%` }}
            >
              <div className="absolute -top-0.5 -left-1.5 h-3 w-3 rounded-sm bg-white" />
            </div>
          )}
        </div>

        {/* Text Overlays bar */}
        <div className="border-t border-[var(--nova-border)] pt-4">
          <p className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--nova-text)]">
            <Type className="h-3.5 w-3.5 text-[var(--nova-accent)]" />
            {t.editor.overlays}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleAddTextOverlay();
              }}
              placeholder={t.editor.textPlaceholder}
              className="min-w-[200px] flex-1 rounded-lg border border-[var(--nova-border-strong)] bg-[var(--nova-panel)] px-3 py-2 text-xs text-[var(--nova-text)] placeholder:text-[var(--nova-text-muted)] focus:border-[var(--nova-accent)] focus:outline-none"
            />
            <select
              value={newTextPos}
              onChange={(e) => setNewTextPos(e.target.value as TextOverlay['position'])}
              className="rounded-lg border border-[var(--nova-border-strong)] bg-[var(--nova-panel)] px-2.5 py-2 text-xs text-[var(--nova-text)]"
            >
              <option value="top">{isEs ? 'Arriba' : 'Top'}</option>
              <option value="center">{isEs ? 'Centro' : 'Center'}</option>
              <option value="bottom">{isEs ? 'Abajo' : 'Bottom'}</option>
              <option value="top-left">{isEs ? 'Arriba izq.' : 'Top left'}</option>
              <option value="bottom-left">{isEs ? 'Abajo izq.' : 'Bottom left'}</option>
              <option value="bottom-right">{isEs ? 'Abajo der.' : 'Bottom right'}</option>
            </select>
            <input
              type="color"
              value={newTextColor}
              onChange={(e) => setNewTextColor(e.target.value)}
              title={isEs ? 'Color del texto' : 'Text color'}
              className="h-9 w-10 cursor-pointer rounded-lg border border-[var(--nova-border-strong)] bg-transparent p-0.5"
            />
            <select
              value={newTextSize}
              onChange={(e) => setNewTextSize(Number(e.target.value))}
              className="rounded-lg border border-[var(--nova-border-strong)] bg-[var(--nova-panel)] px-2.5 py-2 text-xs text-[var(--nova-text)]"
            >
              <option value={26}>S</option>
              <option value={34}>M</option>
              <option value={44}>L</option>
              <option value={56}>XL</option>
            </select>
            <button
              type="button"
              onClick={handleAddTextOverlay}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--nova-accent)] px-3.5 py-2 text-xs font-semibold text-[var(--nova-accent-ink)] hover:opacity-90 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              {t.editor.addText}
            </button>
          </div>

          {overlays.length > 0 && (
            <div className="mt-3 space-y-1.5">
              {overlays.map((o) => (
                <div
                  key={o.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--nova-border)] bg-[var(--nova-panel)]/55 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full border border-white/25"
                      style={{ backgroundColor: o.color }}
                    />
                    <span className="truncate font-medium text-[var(--nova-text)]">{o.text}</span>
                    <span className="font-mono-tabular text-[var(--nova-text-muted)]">
                      {formatShortDuration(o.startTime)}–{formatShortDuration(o.endTime)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOverlays((prev) => prev.filter((item) => item.id !== o.id))}
                    className="cursor-pointer text-[var(--nova-text-muted)] hover:text-red-400"
                    aria-label="Remove text"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
