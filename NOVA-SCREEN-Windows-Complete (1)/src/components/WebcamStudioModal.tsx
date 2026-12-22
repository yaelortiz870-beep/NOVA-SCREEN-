import { useEffect, useRef, useState } from 'react';
import { Camera, FlipHorizontal2, ImagePlus, X } from 'lucide-react';
import type { ImageSegmenter } from '@mediapipe/tasks-vision';
import { getCopy } from '../i18n';
import { compositeWebcamFrame, ensurePersonSegmenter } from '../lib/personSegmenter';
import {
  BUILTIN_BACKGROUNDS,
  GRADIENT_BG_PRESETS,
  SOLID_BG_PRESETS,
  type LanguageCode,
  type WebcamBgMode,
  type WebcamConfig,
  type WebcamFrameStyle,
  type WebcamShape,
  type WebcamSize,
} from '../types';
import { ToggleSwitch } from './ToggleSwitch';

interface WebcamStudioModalProps {
  open: boolean;
  onClose: () => void;
  config: WebcamConfig;
  onChange: (next: WebcamConfig) => void;
  stream: MediaStream | null;
  lang: LanguageCode;
  onEnableCamera: () => void;
}

export function getShapeClasses(shape: WebcamShape): string {
  switch (shape) {
    case 'circle':
      return 'rounded-full aspect-square';
    case 'rounded':
      return 'rounded-2xl aspect-square';
    case 'square':
      return 'rounded-md aspect-square';
    case 'rectangle':
      return 'rounded-xl aspect-[16/10]';
    case 'hexagon':
      return 'aspect-square [clip-path:polygon(25%_5%,75%_5%,100%_50%,75%_95%,25%_95%,0%_50%)]';
  }
}

export function getFrameStyleCss(frame: WebcamFrameStyle): React.CSSProperties {
  switch (frame) {
    case 'neon':
      return { border: '3px solid #22FF88', boxShadow: '0 0 18px rgba(34,255,136,0.28)' };
    case 'turquoise':
      return { border: '3px solid #00D4C8', boxShadow: '0 0 18px rgba(0,212,200,0.28)' };
    case 'dual':
      return {
        padding: '3px',
        background: 'linear-gradient(135deg, #22FF88, #00D4C8)',
      };
    case 'white':
      return { border: '3px solid #FFFFFF' };
    case 'double':
      return {
        border: '3px solid #FFFFFF',
        boxShadow: '0 0 0 2px #22FF88',
      };
    case 'glow':
      return {
        border: '3px solid #22FF88',
        boxShadow: '0 0 28px rgba(34,255,136,0.55), 0 0 10px rgba(0,212,200,0.45)',
      };
    case 'none':
    default:
      return {};
  }
}

export function WebcamStudioModal({
  open,
  onClose,
  config,
  onChange,
  stream,
  lang,
  onEnableCamera,
}: WebcamStudioModalProps) {
  const t = getCopy(lang);
  const isEs = lang === 'es';
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bgImgRef = useRef<HTMLImageElement | null>(null);
  const segmenterRef = useRef<ImageSegmenter | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [aiStatus, setAiStatus] = useState<'idle' | 'loading' | 'ready' | 'fallback'>('idle');

  useEffect(() => {
    if (!config.bgImageUrl) {
      bgImgRef.current = null;
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = config.bgImageUrl;
    bgImgRef.current = img;
  }, [config.bgImageUrl]);

  useEffect(() => {
    if (!open || !videoRef.current) return;
    const v = videoRef.current;
    v.srcObject = stream;
    if (stream) {
      v.play().catch(() => {});
    }
  }, [open, stream]);

  // Load free local MediaPipe person-silhouette segmenter on demand
  useEffect(() => {
    if (!open || config.bgMode === 'none' || config.segmentationMethod !== 'silhouette') return;
    if (segmenterRef.current) {
      setAiStatus('ready');
      return;
    }
    let cancelled = false;
    setAiStatus('loading');
    ensurePersonSegmenter().then((seg) => {
      if (cancelled) return;
      if (seg) {
        segmenterRef.current = seg;
        setAiStatus('ready');
      } else {
        setAiStatus('fallback');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [open, config.bgMode, config.segmentationMethod]);

  // Real-time composite preview loop
  useEffect(() => {
    if (!open) return;
    let rafId = 0;

    const render = (ts: number) => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas && stream && video.readyState >= 2) {
        const w = 360;
        const h = Math.round((video.videoHeight / (video.videoWidth || 1)) * w) || 270;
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
  }, [open, stream, config]);

  if (!open) return null;

  const shapes: WebcamShape[] = ['circle', 'rounded', 'square', 'rectangle', 'hexagon'];
  const sizes: { id: WebcamSize; label: string }[] = [
    { id: 'sm', label: 'S' },
    { id: 'md', label: 'M' },
    { id: 'lg', label: 'L' },
    { id: 'xl', label: 'XL' },
  ];
  const frames: { id: WebcamFrameStyle; label: string; swatch: string }[] = [
    { id: 'dual', label: 'Dual', swatch: 'linear-gradient(135deg,#22FF88,#00D4C8)' },
    { id: 'neon', label: 'Neón', swatch: '#22FF88' },
    { id: 'turquoise', label: 'Turquesa', swatch: '#00D4C8' },
    { id: 'white', label: isEs ? 'Blanco' : 'White', swatch: '#FFFFFF' },
    { id: 'double', label: isEs ? 'Doble' : 'Double', swatch: 'linear-gradient(90deg,#fff,#22FF88)' },
    { id: 'glow', label: 'Halo', swatch: 'radial-gradient(#22FF88,#00D4C8)' },
    { id: 'none', label: isEs ? 'Sin marco' : 'None', swatch: 'transparent' },
  ];
  const bgModes: WebcamBgMode[] = ['none', 'blur', 'image', 'solid', 'gradient', 'chroma'];

  const handleUploadBg = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChange({ ...config, bgMode: 'image', bgImageUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  const previewSizePx =
    config.size === 'sm' ? 128 : config.size === 'md' ? 168 : config.size === 'lg' ? 204 : 236;

  const previewBackdropStyle: React.CSSProperties =
    config.bgMode === 'solid'
      ? { backgroundColor: config.bgSolidColor }
      : config.bgMode === 'gradient'
      ? { backgroundImage: `linear-gradient(135deg, ${config.bgGradientStart}, ${config.bgGradientEnd})` }
      : { backgroundColor: '#06090C' };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[var(--nova-border-strong)] bg-[var(--nova-surface)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--nova-border)] px-5 py-3.5">
          <div>
            <h2 className="text-base font-semibold text-[var(--nova-text)]">
              {isEs ? 'FONDO DE CÁMARA y estilos' : 'CAMERA BACKGROUND & styles'}
            </h2>
            <p className="text-xs text-[var(--nova-text-muted)]">
              {isEs
                ? 'Recorte de silueta local gratuito (sin APIs de pago), galería de fondos, colores sólidos, degradados e imágenes propias.'
                : 'Free local person-silhouette removal (no paid APIs), background gallery, solid colors, gradients, and custom images.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[var(--nova-text-muted)] hover:bg-[var(--nova-panel)] hover:text-[var(--nova-text)]"
            aria-label={isEs ? 'Cerrar' : 'Close'}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-6 overflow-y-auto p-5 md:grid-cols-12">
          {/* Left live preview */}
          <div
            style={previewBackdropStyle}
            className="relative flex flex-col items-center justify-between overflow-hidden rounded-xl border border-[var(--nova-border)] p-6 md:col-span-5"
          >
            {config.bgMode === 'image' && config.bgImageUrl && (
              <img
                src={config.bgImageUrl}
                alt=""
                referrerPolicy="no-referrer"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-50"
              />
            )}

            <div className="relative z-10 flex w-full items-center justify-between text-[11px] text-white/75">
              <span>{t.webcam.preview}</span>
              {config.bgMode !== 'none' && (
                <span>
                  {config.segmentationMethod === 'silhouette'
                    ? aiStatus === 'ready'
                      ? isEs ? 'Silueta local activa' : 'Local silhouette ready'
                      : aiStatus === 'loading'
                      ? isEs ? 'Cargando modelo local…' : 'Loading local model…'
                      : isEs ? 'Modo chroma/suave' : 'Chroma/soft fallback'
                    : 'Chroma Key'}
                </span>
              )}
            </div>

            <div className="relative z-10 my-6 flex min-h-[250px] w-full items-center justify-center">
              <div
                style={{
                  width:
                    config.shape === 'rectangle'
                      ? Math.min(280, Math.round(previewSizePx * 1.38))
                      : previewSizePx,
                  ...getFrameStyleCss(config.frameStyle),
                }}
                className={`overflow-hidden transition-all duration-200 ${getShapeClasses(config.shape)}`}
              >
                <div
                  className={`relative h-full w-full overflow-hidden bg-[#10181F] ${getShapeClasses(
                    config.shape
                  )}`}
                >
                  <video ref={videoRef} muted playsInline className="hidden" />
                  {stream ? (
                    <canvas ref={canvasRef} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-3 text-center text-[#8FA1B2]">
                      <Camera className="h-7 w-7 opacity-70" />
                      <span className="text-[11px]">{t.webcam.noCamera}</span>
                      <button
                        type="button"
                        onClick={onEnableCamera}
                        className="mt-1 cursor-pointer rounded-md bg-[var(--nova-accent)] px-2.5 py-1 text-[11px] font-semibold text-[var(--nova-accent-ink)]"
                      >
                        {isEs ? 'Activar cámara' : 'Enable webcam'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="relative z-10 flex w-full items-center justify-between border-t border-white/15 pt-3 text-xs text-white/80">
              <button
                type="button"
                onClick={() => onChange({ ...config, mirror: !config.mirror })}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 transition-colors ${
                  config.mirror ? 'bg-white/15 text-white' : 'hover:bg-white/10'
                }`}
              >
                <FlipHorizontal2 className="h-3.5 w-3.5" />
                {t.webcam.mirror}
              </button>
              <span className="font-mono-tabular">
                {t.webcam.shapes[config.shape]} · {config.size.toUpperCase()}
              </span>
            </div>
          </div>

          {/* Right controls */}
          <div className="space-y-5 md:col-span-7">
            {/* Segmentation Method */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--nova-border)] bg-[var(--nova-panel)] p-3">
              <span className="text-xs font-semibold text-[var(--nova-text)]">
                {isEs ? 'Método de recorte' : 'Removal method'}
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => onChange({ ...config, segmentationMethod: 'silhouette' })}
                  className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    config.segmentationMethod === 'silhouette'
                      ? 'bg-[var(--nova-accent)] text-[var(--nova-accent-ink)]'
                      : 'bg-[var(--nova-surface)] text-[var(--nova-text-muted)] hover:text-[var(--nova-text)]'
                  }`}
                >
                  {isEs ? 'Silueta IA local (gratis)' : 'Local AI silhouette (free)'}
                </button>
                <button
                  type="button"
                  onClick={() => onChange({ ...config, segmentationMethod: 'chroma' })}
                  className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    config.segmentationMethod === 'chroma'
                      ? 'bg-[var(--nova-accent)] text-[var(--nova-accent-ink)]'
                      : 'bg-[var(--nova-surface)] text-[var(--nova-text-muted)] hover:text-[var(--nova-text)]'
                  }`}
                >
                  {isEs ? 'Color sólido (Chroma)' : 'Solid color (Chroma)'}
                </button>
              </div>
            </div>

            {/* Background Gallery */}
            <div>
              <p className="mb-2 text-xs font-semibold text-[var(--nova-text-muted)]">
                {isEs ? 'FONDO DE CÁMARA' : 'CAMERA BACKGROUND'}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {bgModes.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onChange({ ...config, bgMode: m })}
                    className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      config.bgMode === m
                        ? 'border-[var(--nova-accent)] bg-[var(--nova-accent)]/12 text-[var(--nova-text)]'
                        : 'border-[var(--nova-border)] bg-[var(--nova-panel)] text-[var(--nova-text-muted)] hover:text-[var(--nova-text)]'
                    }`}
                  >
                    {t.webcam.bgModes[m]}
                  </button>
                ))}
              </div>

              {config.bgMode === 'blur' && (
                <div className="mt-3 flex items-center gap-3 rounded-xl border border-[var(--nova-border)] bg-[var(--nova-panel)] p-3">
                  <span className="text-xs text-[var(--nova-text-muted)] whitespace-nowrap">
                    {t.webcam.blurAmount}
                  </span>
                  <input
                    type="range"
                    min={4}
                    max={28}
                    value={config.bgBlurAmount}
                    onChange={(e) => onChange({ ...config, bgBlurAmount: Number(e.target.value) })}
                    className="nova-slider flex-1"
                  />
                  <span className="w-8 text-right font-mono-tabular text-xs">{config.bgBlurAmount}</span>
                </div>
              )}

              {config.bgMode === 'image' && (
                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {BUILTIN_BACKGROUNDS.map((bg) => (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() => onChange({ ...config, bgImageUrl: bg.url })}
                      className={`group relative aspect-video cursor-pointer overflow-hidden rounded-lg border-2 transition-all ${
                        config.bgImageUrl === bg.url
                          ? 'border-[var(--nova-accent)]'
                          : 'border-transparent hover:border-white/30'
                      }`}
                    >
                      <img
                        src={bg.url}
                        alt={isEs ? bg.labelEs : bg.labelEn}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute inset-x-0 bottom-0 bg-black/65 px-2 py-0.5 text-left text-[10px] text-white">
                        {isEs ? bg.labelEs : bg.labelEn}
                      </span>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex aspect-video cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-[var(--nova-border-strong)] bg-[var(--nova-panel)] text-[11px] font-medium text-[var(--nova-text-muted)] transition-colors hover:border-[var(--nova-accent)] hover:text-[var(--nova-text)]"
                  >
                    <ImagePlus className="h-4 w-4" />
                    <span>{t.webcam.uploadBg}</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleUploadBg}
                  />
                </div>
              )}

              {config.bgMode === 'solid' && (
                <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-[var(--nova-border)] bg-[var(--nova-panel)] p-3">
                  {SOLID_BG_PRESETS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => onChange({ ...config, bgSolidColor: s.color })}
                      className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                        config.bgSolidColor === s.color
                          ? 'border-[var(--nova-accent)] text-[var(--nova-text)]'
                          : 'border-[var(--nova-border)] text-[var(--nova-text-muted)]'
                      }`}
                    >
                      <span
                        className="h-4 w-4 rounded-full border border-white/25"
                        style={{ backgroundColor: s.color }}
                      />
                      {isEs ? s.labelEs : s.labelEn}
                    </button>
                  ))}
                  <label className="ml-auto flex items-center gap-2 text-xs text-[var(--nova-text-muted)]">
                    {isEs ? 'Otro:' : 'Custom:'}
                    <input
                      type="color"
                      value={config.bgSolidColor}
                      onChange={(e) => onChange({ ...config, bgSolidColor: e.target.value })}
                      className="h-7 w-9 cursor-pointer rounded border border-[var(--nova-border)] bg-transparent"
                    />
                  </label>
                </div>
              )}

              {config.bgMode === 'gradient' && (
                <div className="mt-3 space-y-2.5 rounded-xl border border-[var(--nova-border)] bg-[var(--nova-panel)] p-3">
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                    {GRADIENT_BG_PRESETS.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() =>
                          onChange({ ...config, bgGradientStart: g.start, bgGradientEnd: g.end })
                        }
                        className={`relative h-12 cursor-pointer overflow-hidden rounded-lg border-2 ${
                          config.bgGradientStart === g.start && config.bgGradientEnd === g.end
                            ? 'border-[var(--nova-accent)]'
                            : 'border-transparent hover:border-white/30'
                        }`}
                        style={{
                          backgroundImage: `linear-gradient(135deg, ${g.start}, ${g.end})`,
                        }}
                      >
                        <span className="absolute inset-x-0 bottom-0 bg-black/45 px-1 py-0.5 text-[10px] text-white">
                          {isEs ? g.labelEs : g.labelEn}
                        </span>
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--nova-text-muted)]">
                    <label className="flex items-center gap-2">
                      {isEs ? 'Inicio' : 'Start'}
                      <input
                        type="color"
                        value={config.bgGradientStart}
                        onChange={(e) => onChange({ ...config, bgGradientStart: e.target.value })}
                        className="h-7 w-9 cursor-pointer rounded border border-[var(--nova-border)] bg-transparent"
                      />
                    </label>
                    <label className="flex items-center gap-2">
                      {isEs ? 'Fin' : 'End'}
                      <input
                        type="color"
                        value={config.bgGradientEnd}
                        onChange={(e) => onChange({ ...config, bgGradientEnd: e.target.value })}
                        className="h-7 w-9 cursor-pointer rounded border border-[var(--nova-border)] bg-transparent"
                      />
                    </label>
                  </div>
                </div>
              )}

              {(config.bgMode === 'chroma' || config.segmentationMethod === 'chroma') &&
                config.bgMode !== 'none' && (
                  <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-[var(--nova-border)] bg-[var(--nova-panel)] p-3">
                    <label className="flex items-center gap-2 text-xs text-[var(--nova-text-muted)]">
                      {t.webcam.chromaColor}
                      <input
                        type="color"
                        value={config.chromaColor}
                        onChange={(e) => onChange({ ...config, chromaColor: e.target.value })}
                        className="h-7 w-9 cursor-pointer rounded border border-[var(--nova-border)] bg-transparent"
                      />
                    </label>
                    <div className="flex flex-1 items-center gap-2">
                      <span className="text-xs text-[var(--nova-text-muted)] whitespace-nowrap">
                        {t.webcam.chromaTolerance}
                      </span>
                      <input
                        type="range"
                        min={20}
                        max={160}
                        value={config.chromaTolerance}
                        onChange={(e) =>
                          onChange({ ...config, chromaTolerance: Number(e.target.value) })
                        }
                        className="nova-slider flex-1"
                      />
                      <span className="w-8 text-right font-mono-tabular text-xs">
                        {config.chromaTolerance}
                      </span>
                    </div>
                  </div>
                )}
            </div>

            {/* Shape, Size & Corner */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <p className="mb-2 text-xs font-semibold text-[var(--nova-text-muted)]">{t.webcam.shape}</p>
                <div className="flex flex-wrap gap-1.5">
                  {shapes.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => onChange({ ...config, shape: s })}
                      className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        config.shape === s
                          ? 'border-[var(--nova-accent)] bg-[var(--nova-accent)]/12 text-[var(--nova-text)]'
                          : 'border-[var(--nova-border)] bg-[var(--nova-panel)] text-[var(--nova-text-muted)] hover:text-[var(--nova-text)]'
                      }`}
                    >
                      {t.webcam.shapes[s]}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold text-[var(--nova-text-muted)]">{t.webcam.size}</p>
                <div className="flex gap-1">
                  {sizes.map((sz) => (
                    <button
                      key={sz.id}
                      type="button"
                      onClick={() => onChange({ ...config, size: sz.id })}
                      className={`flex-1 cursor-pointer rounded-lg border py-1.5 text-xs font-semibold ${
                        config.size === sz.id
                          ? 'border-[var(--nova-accent)] bg-[var(--nova-accent)] text-[var(--nova-accent-ink)]'
                          : 'border-[var(--nova-border)] bg-[var(--nova-panel)] text-[var(--nova-text-muted)]'
                      }`}
                    >
                      {sz.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Frame Style & Position */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <p className="mb-2 text-xs font-semibold text-[var(--nova-text-muted)]">{t.webcam.frame}</p>
                <div className="flex flex-wrap gap-1.5">
                  {frames.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => onChange({ ...config, frameStyle: f.id })}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                        config.frameStyle === f.id
                          ? 'border-[var(--nova-accent)] bg-[var(--nova-accent)]/12 text-[var(--nova-text)]'
                          : 'border-[var(--nova-border)] bg-[var(--nova-panel)] text-[var(--nova-text-muted)]'
                      }`}
                    >
                      <span
                        className="h-3 w-3 rounded-full border border-white/25"
                        style={{ background: f.swatch }}
                      />
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold text-[var(--nova-text-muted)]">{t.webcam.corner}</p>
                <select
                  value={config.overlayCorner}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      overlayCorner: e.target.value as WebcamConfig['overlayCorner'],
                    })
                  }
                  className="w-full rounded-lg border border-[var(--nova-border-strong)] bg-[var(--nova-panel)] px-2.5 py-1.5 text-xs text-[var(--nova-text)]"
                >
                  <option value="bottom-right">{isEs ? 'Abajo derecha' : 'Bottom right'}</option>
                  <option value="bottom-left">{isEs ? 'Abajo izquierda' : 'Bottom left'}</option>
                  <option value="top-right">{isEs ? 'Arriba derecha' : 'Top right'}</option>
                  <option value="top-left">{isEs ? 'Arriba izquierda' : 'Top left'}</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-[var(--nova-border)] pt-4">
              <span className="text-xs font-medium text-[var(--nova-text)]">{t.webcam.includeOverlay}</span>
              <ToggleSwitch
                checked={config.includeInRecording}
                onChange={(v) => onChange({ ...config, includeInRecording: v })}
                label={t.webcam.includeOverlay}
              />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[var(--nova-border)] px-5 py-3">
          {config.bgMode !== 'none' ? (
            <button
              type="button"
              onClick={() => onChange({ ...config, bgMode: 'none' })}
              className="cursor-pointer rounded-lg border border-[var(--nova-border)] px-3.5 py-2 text-xs font-medium text-[var(--nova-text-muted)] hover:text-[var(--nova-text)]"
            >
              {isEs ? 'Volver al fondo original' : 'Restore original background'}
            </button>
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg bg-[var(--nova-accent)] px-5 py-2 text-xs font-semibold text-[var(--nova-accent-ink)] hover:opacity-90"
          >
            {isEs ? 'Aplicar y cerrar' : 'Apply & close'}
          </button>
        </div>
      </div>
    </div>
  );
}
