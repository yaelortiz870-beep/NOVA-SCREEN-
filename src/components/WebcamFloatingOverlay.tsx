import { useEffect, useRef, useState } from 'react';
import { EyeOff, GripHorizontal } from 'lucide-react';
import type { ImageSegmenter } from '@mediapipe/tasks-vision';
import { compositeWebcamFrame, ensurePersonSegmenter, loadSafeBgImage } from '../lib/personSegmenter';
import type { LanguageCode, WebcamConfig, WebcamSize } from '../types';
import { getFrameStyleCss, getShapeClasses } from './WebcamStudioModal';

interface WebcamFloatingOverlayProps {
  visible: boolean;
  stream: MediaStream | null;
  config: WebcamConfig;
  lang: LanguageCode;
  onChangeSize: (size: WebcamSize) => void;
  onChangePosition: (pos: { nx: number; ny: number }) => void;
  onHide: () => void;
}

export function WebcamFloatingOverlay({
  visible,
  stream,
  config,
  lang,
  onChangeSize,
  onChangePosition,
  onHide,
}: WebcamFloatingOverlayProps) {
  const isEs = lang === 'es';
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bgImgRef = useRef<HTMLImageElement | null>(null);
  const segmenterRef = useRef<ImageSegmenter | null>(null);
  const dragRef = useRef({ active: false, ox: 0, oy: 0 });
  const [pxPos, setPxPos] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!config.bgImageUrl) {
      bgImgRef.current = null;
      return;
    }
    bgImgRef.current = loadSafeBgImage(config.bgImageUrl);
  }, [config.bgImageUrl]);

  useEffect(() => {
    if (!visible || !stream || config.bgMode === 'none' || config.segmentationMethod !== 'silhouette') return;
    if (segmenterRef.current) return;
    let cancelled = false;
    ensurePersonSegmenter().then((seg) => {
      if (!cancelled && seg) segmenterRef.current = seg;
    }).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [visible, stream, config.bgMode, config.segmentationMethod]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
      if (stream) videoRef.current.play().catch(() => {});
    }
  }, [stream, visible]);

  // Render composited background preview onto canvas when a background effect is active
  useEffect(() => {
    if (!visible || !stream || config.bgMode === 'none') return;
    let rafId = 0;
    const render = (ts: number) => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas && video.readyState >= 2 && video.videoWidth > 0) {
        const w = 280;
        const h = Math.max(158, Math.round((video.videoHeight / video.videoWidth) * w));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        compositeWebcamFrame(canvas, video, config, bgImgRef.current, segmenterRef.current, ts);
      }
      rafId = requestAnimationFrame(render);
    };
    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [visible, stream, config]);

  if (!visible || !stream) return null;

  const sizePx =
    config.size === 'sm' ? 116 : config.size === 'md' ? 160 : config.size === 'lg' ? 210 : 240;
  const widthPx = config.shape === 'rectangle' ? Math.round(sizePx * 1.45) : sizePx;
  const heightPx = sizePx;

  const onPointerDown = (e: React.PointerEvent) => {
    const el = (e.currentTarget as HTMLElement).closest('[data-cam-bubble]') as HTMLElement | null;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    dragRef.current = { active: true, ox: e.clientX - rect.left, oy: e.clientY - rect.top };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current.active) return;
    const maxX = Math.max(8, window.innerWidth - widthPx - 8);
    const maxY = Math.max(8, window.innerHeight - heightPx - 48);
    const x = Math.max(8, Math.min(maxX, e.clientX - dragRef.current.ox));
    const y = Math.max(8, Math.min(maxY, e.clientY - dragRef.current.oy));
    setPxPos({ x, y });
    onChangePosition({
      nx: maxX > 8 ? (x - 8) / (maxX - 8) : 1,
      ny: maxY > 8 ? (y - 8) / (maxY - 8) : 1,
    });
  };

  const onPointerUp = () => {
    dragRef.current.active = false;
  };

  const style: React.CSSProperties = pxPos
    ? { left: `${pxPos.x}px`, top: `${pxPos.y}px` }
    : config.overlayCorner === 'top-left'
    ? { left: '20px', top: '20px' }
    : config.overlayCorner === 'top-right'
    ? { right: '20px', top: '20px' }
    : config.overlayCorner === 'bottom-left'
    ? { left: '20px', bottom: '92px' }
    : { right: '20px', bottom: '92px' };

  const sizes: { id: WebcamSize; label: string; title: string }[] = [
    { id: 'sm', label: 'P', title: isEs ? 'Pequeña' : 'Small' },
    { id: 'md', label: 'M', title: isEs ? 'Mediana' : 'Medium' },
    { id: 'lg', label: 'G', title: isEs ? 'Grande' : 'Large' },
  ];

  return (
    <div
      data-cam-bubble
      style={style}
      className="group fixed z-40 flex flex-col items-center gap-1.5 select-none"
    >
      {/* Drag & quick resize controls shown on hover */}
      <div className="flex items-center gap-1 rounded-full border border-white/15 bg-[#080C10]/92 px-2 py-1 text-[10px] text-white opacity-90 shadow-lg backdrop-blur-md transition-opacity group-hover:opacity-100">
        <button
          type="button"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          title={isEs ? 'Mover cámara' : 'Move camera'}
          className="flex cursor-grab items-center px-0.5 text-white/60 hover:text-white active:cursor-grabbing"
        >
          <GripHorizontal className="h-3.5 w-3.5" />
        </button>
        <span className="h-3 w-px bg-white/15" aria-hidden="true" />
        {sizes.map((s) => (
          <button
            key={s.id}
            type="button"
            title={s.title}
            onClick={() => onChangeSize(s.id)}
            className={`h-4 w-4 cursor-pointer rounded-full font-semibold leading-none transition-colors ${
              config.size === s.id
                ? 'bg-[#22FF88] text-[#04140B]'
                : 'text-white/70 hover:bg-white/15 hover:text-white'
            }`}
          >
            {s.label}
          </button>
        ))}
        <span className="h-3 w-px bg-white/15" aria-hidden="true" />
        <button
          type="button"
          onClick={onHide}
          title={isEs ? 'Ocultar cámara' : 'Hide camera'}
          className="flex cursor-pointer items-center px-0.5 text-white/65 hover:text-red-400"
        >
          <EyeOff className="h-3 w-3" />
        </button>
      </div>

      {/* Live draggable camera frame */}
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        style={{
          width: `${widthPx}px`,
          height: `${heightPx}px`,
          ...(getFrameStyleCss(config.frameStyle) || {}),
        }}
        className={`cursor-grab overflow-hidden shadow-2xl active:cursor-grabbing ${getShapeClasses(
          config.shape
        )}`}
      >
        <div
          className={`h-full w-full overflow-hidden bg-[#0E1419] ${getShapeClasses(config.shape)}`}
        >
          <video
            ref={videoRef}
            muted
            playsInline
            className={
              config.bgMode !== 'none'
                ? 'hidden'
                : `h-full w-full object-cover ${config.mirror ? '-scale-x-100' : ''}`
            }
          />
          {config.bgMode !== 'none' && (
            <canvas ref={canvasRef} className="h-full w-full object-cover" />
          )}
        </div>
      </div>
    </div>
  );
}
