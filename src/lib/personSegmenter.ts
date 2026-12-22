import { FilesetResolver, ImageSegmenter } from '@mediapipe/tasks-vision';
import type { WebcamConfig } from '../types';

let segmenterPromise: Promise<ImageSegmenter | null> | null = null;
let segmenterStatus: 'idle' | 'loading' | 'ready' | 'unavailable' = 'idle';

export function getSegmenterStatus() {
  return segmenterStatus;
}

/**
 * Loads MediaPipe Selfie Segmenter locally in the browser/Electron renderer
 * via WebAssembly/WebGL (100% free, zero paid API keys).
 */
export async function ensurePersonSegmenter(): Promise<ImageSegmenter | null> {
  if (segmenterPromise) return segmenterPromise;
  segmenterStatus = 'loading';

  segmenterPromise = (async () => {
    try {
      const vision = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm'
      );
      const seg = await ImageSegmenter.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath:
            'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite',
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      });
      segmenterStatus = 'ready';
      return seg;
    } catch {
      try {
        const vision = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm'
        );
        const seg = await ImageSegmenter.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite',
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          outputCategoryMask: false,
          outputConfidenceMasks: true,
        });
        segmenterStatus = 'ready';
        return seg;
      } catch {
        segmenterStatus = 'unavailable';
        segmenterPromise = null;
        return null;
      }
    }
  })();

  return segmenterPromise;
}

/**
 * Safely creates an HTMLImageElement for webcam backgrounds without triggering
 * CORS failures on data: URLs or local Electron file:// bundled images.
 */
export function loadSafeBgImage(url: string): HTMLImageElement {
  const img = new Image();
  if (/^https?:\/\//i.test(url)) {
    img.crossOrigin = 'anonymous';
  }
  img.src = url;
  return img;
}

let cachedFgCanvas: HTMLCanvasElement | null = null;
let cachedFgCtx: CanvasRenderingContext2D | null = null;

function getScratchFgCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  if (!cachedFgCanvas) {
    cachedFgCanvas = document.createElement('canvas');
    cachedFgCtx = cachedFgCanvas.getContext('2d', { willReadFrequently: true });
  }
  if (cachedFgCanvas.width !== w || cachedFgCanvas.height !== h) {
    cachedFgCanvas.width = w;
    cachedFgCanvas.height = h;
  }
  const ctx = cachedFgCtx || cachedFgCanvas.getContext('2d', { willReadFrequently: true })!;
  cachedFgCtx = ctx;
  ctx.clearRect(0, 0, w, h);
  return { canvas: cachedFgCanvas, ctx };
}

function hexToRgb(hex: string) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

/** Paint chosen background (solid, gradient, image, or blurred camera) onto a canvas. */
export function drawBackgroundLayer(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  cfg: WebcamConfig,
  video?: HTMLVideoElement | null,
  bgImage?: HTMLImageElement | null
) {
  if (cfg.bgMode === 'solid') {
    ctx.fillStyle = cfg.bgSolidColor || '#0A1014';
    ctx.fillRect(0, 0, w, h);
    return;
  }

  if (cfg.bgMode === 'gradient') {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, cfg.bgGradientStart || '#061A16');
    grad.addColorStop(1, cfg.bgGradientEnd || '#004B57');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    return;
  }

  if (cfg.bgMode === 'image' && bgImage && bgImage.complete && bgImage.naturalWidth > 0) {
    const scale = Math.max(w / bgImage.naturalWidth, h / bgImage.naturalHeight);
    const dw = bgImage.naturalWidth * scale;
    const dh = bgImage.naturalHeight * scale;
    ctx.drawImage(bgImage, (w - dw) / 2, (h - dh) / 2, dw, dh);
    return;
  }

  if (cfg.bgMode === 'blur' && video && video.readyState >= 2 && video.videoWidth > 0) {
    ctx.save();
    ctx.filter = `blur(${Math.max(4, cfg.bgBlurAmount)}px)`;
    if (cfg.mirror) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    const scale = Math.max(w / video.videoWidth, h / video.videoHeight);
    const dw = video.videoWidth * scale;
    const dh = video.videoHeight * scale;
    // Slight overscan avoids translucent dark edges from Gaussian blur
    ctx.drawImage(video, (w - dw) / 2 - 6, (h - dh) / 2 - 6, dw + 12, dh + 12);
    ctx.restore();
    return;
  }

  ctx.fillStyle = '#070B0F';
  ctx.fillRect(0, 0, w, h);
}

/**
 * Composites a webcam frame onto target canvas using free local MediaPipe person segmentation
 * or Chroma Key color removal fallback when configured or offline.
 */
export function compositeWebcamFrame(
  targetCanvas: HTMLCanvasElement,
  video: HTMLVideoElement,
  cfg: WebcamConfig,
  bgImage: HTMLImageElement | null,
  segmenter: ImageSegmenter | null,
  timestampMs: number
): void {
  if (!video.videoWidth || !video.videoHeight) return;
  const w = targetCanvas.width;
  const h = targetCanvas.height;
  const ctx = targetCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;

  // Original background (no processing needed)
  if (cfg.bgMode === 'none') {
    ctx.save();
    if (cfg.mirror) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    const scale = Math.max(w / video.videoWidth, h / video.videoHeight);
    const sw = video.videoWidth * scale;
    const sh = video.videoHeight * scale;
    ctx.drawImage(video, (w - sw) / 2, (h - sh) / 2, sw, sh);
    ctx.restore();
    return;
  }

  // Draw foreground video into a reused scratch canvas (zero per-frame GC allocation)
  const { canvas: fgCanvas, ctx: fctx } = getScratchFgCanvas(w, h);
  fctx.save();
  if (cfg.mirror) {
    fctx.translate(w, 0);
    fctx.scale(-1, 1);
  }
  const scale = Math.max(w / video.videoWidth, h / video.videoHeight);
  const sw = video.videoWidth * scale;
  const sh = video.videoHeight * scale;
  fctx.drawImage(video, (w - sw) / 2, (h - sh) / 2, sw, sh);
  fctx.restore();

  // Draw background layer first on target
  drawBackgroundLayer(ctx, w, h, cfg, video, bgImage);

  // Method A: Local AI silhouette segmentation via MediaPipe (free, zero API keys!)
  if (cfg.segmentationMethod === 'silhouette' && segmenter) {
    try {
      const result = segmenter.segmentForVideo(fgCanvas, timestampMs);
      const mask = result.confidenceMasks?.[0];
      if (mask) {
        const maskData = mask.getAsFloat32Array();
        const fgData = fctx.getImageData(0, 0, w, h);
        const bgData = ctx.getImageData(0, 0, w, h);
        const fp = fgData.data;
        const bp = bgData.data;
        const edge = 0.35;
        const feather = 0.25;

        for (let i = 0; i < maskData.length; i++) {
          const conf = maskData[i];
          const alpha = Math.max(0, Math.min(1, (conf - edge) / feather));
          const p = i * 4;
          bp[p] = fp[p] * alpha + bp[p] * (1 - alpha);
          bp[p + 1] = fp[p + 1] * alpha + bp[p + 1] * (1 - alpha);
          bp[p + 2] = fp[p + 2] * alpha + bp[p + 2] * (1 - alpha);
          bp[p + 3] = 255;
        }
        ctx.putImageData(bgData, 0, 0);
        return;
      }
    } catch {
      // fall through cleanly to chroma / ellipse fallback
    }
  }

  // Method B: Fast local Chroma Key color removal (or clean elliptical portrait mask for blur fallback)
  if (cfg.segmentationMethod === 'chroma' || cfg.bgMode === 'chroma') {
    const fgData = fctx.getImageData(0, 0, w, h);
    const bgData = ctx.getImageData(0, 0, w, h);
    const fp = fgData.data;
    const bp = bgData.data;
    const target = hexToRgb(cfg.chromaColor);
    const tol = cfg.chromaTolerance;
    const soft = 26;

    for (let i = 0; i < fp.length; i += 4) {
      const dr = fp[i] - target.r;
      const dg = fp[i + 1] - target.g;
      const db = fp[i + 2] - target.b;
      const dist = Math.sqrt(dr * dr + dg * dg + db * db);
      if (dist < tol) {
        continue;
      } else if (dist < tol + soft) {
        const a = (dist - tol) / soft;
        bp[i] = fp[i] * a + bp[i] * (1 - a);
        bp[i + 1] = fp[i + 1] * a + bp[i + 1] * (1 - a);
        bp[i + 2] = fp[i + 2] * a + bp[i + 2] * (1 - a);
      } else {
        bp[i] = fp[i];
        bp[i + 1] = fp[i + 1];
        bp[i + 2] = fp[i + 2];
      }
    }
    ctx.putImageData(bgData, 0, 0);
    return;
  }

  // Graceful soft portrait ellipse fallback if local AI model is still loading or offline
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(w / 2, h * 0.54, w * 0.34, h * 0.46, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(fgCanvas, 0, 0, w, h);
  ctx.restore();
}
