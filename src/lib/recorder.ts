import type { OutputFormat, RecordingWithBlob, WebcamConfig } from '../types';
import { formatDuration } from './storage';

export function pickSupportedMimeType(preferred: OutputFormat, audioOnly = false): {
  mimeType: string;
  formatLabel: string;
  ext: string;
} {
  if (audioOnly) {
    const audioCandidates = [
      { mimeType: 'audio/webm;codecs=opus', formatLabel: 'WEBM Audio', ext: 'webm' },
      { mimeType: 'audio/mp4', formatLabel: 'MP4 Audio', ext: 'm4a' },
      { mimeType: 'audio/webm', formatLabel: 'WEBM Audio', ext: 'webm' },
    ];
    for (const c of audioCandidates) {
      if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c.mimeType)) {
        return c;
      }
    }
    return { mimeType: '', formatLabel: 'AUDIO', ext: 'webm' };
  }

  const mp4Candidates = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', formatLabel: 'MP4', ext: 'mp4' },
    { mimeType: 'video/mp4;codecs=avc1.640028,mp4a.40.2', formatLabel: 'MP4', ext: 'mp4' },
    { mimeType: 'video/mp4;codecs=avc1,mp4a', formatLabel: 'MP4', ext: 'mp4' },
    { mimeType: 'video/mp4;codecs=h264,opus', formatLabel: 'MP4', ext: 'mp4' },
    { mimeType: 'video/mp4;codecs=avc1', formatLabel: 'MP4', ext: 'mp4' },
    { mimeType: 'video/mp4', formatLabel: 'MP4', ext: 'mp4' },
  ];
  const webmCandidates = [
    { mimeType: 'video/webm;codecs=vp9,opus', formatLabel: 'WebM VP9', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', formatLabel: 'WebM VP8', ext: 'webm' },
    { mimeType: 'video/webm;codecs=h264,opus', formatLabel: 'WebM H.264', ext: 'webm' },
    { mimeType: 'video/webm', formatLabel: 'WebM', ext: 'webm' },
  ];

  const ordered = preferred === 'mp4' ? [...mp4Candidates, ...webmCandidates] : [...webmCandidates, ...mp4Candidates];
  for (const c of ordered) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c.mimeType)) {
      return c;
    }
  }
  return { mimeType: '', formatLabel: 'WebM', ext: 'webm' };
}

export function isNativeMp4Supported(): boolean {
  if (typeof MediaRecorder === 'undefined') return false;
  return (
    MediaRecorder.isTypeSupported('video/mp4') ||
    MediaRecorder.isTypeSupported('video/mp4;codecs=avc1.42E01E,mp4a.40.2') ||
    MediaRecorder.isTypeSupported('video/mp4;codecs=avc1.640028,mp4a.40.2') ||
    MediaRecorder.isTypeSupported('video/mp4;codecs=h264,opus')
  );
}

/** Draw a clipped webcam overlay frame onto a 2D canvas context. */
export function drawWebcamOverlay(
  ctx: CanvasRenderingContext2D,
  videoEl: HTMLVideoElement,
  canvasW: number,
  canvasH: number,
  cfg: WebcamConfig,
  bgImage?: HTMLImageElement | null,
  sourceOverride?: HTMLCanvasElement | null,
  customPos?: { nx: number; ny: number } | null
) {
  if (!sourceOverride && (!videoEl.videoWidth || !videoEl.videoHeight)) return;

  const sizePx =
    cfg.size === 'sm' ? Math.round(canvasH * 0.17) :
    cfg.size === 'md' ? Math.round(canvasH * 0.23) :
    cfg.size === 'lg' ? Math.round(canvasH * 0.29) :
    Math.round(canvasH * 0.35);

  const w = cfg.shape === 'rectangle' ? Math.round(sizePx * 1.45) : sizePx;
  const h = sizePx;
  const pad = Math.round(Math.min(canvasW, canvasH) * 0.032);

  let x = canvasW - w - pad;
  let y = canvasH - h - pad;
  if (customPos) {
    x = Math.round(Math.max(0, Math.min(canvasW - w, customPos.nx * (canvasW - w))));
    y = Math.round(Math.max(0, Math.min(canvasH - h, customPos.ny * (canvasH - h))));
  } else if (cfg.overlayCorner === 'bottom-left') {
    x = pad;
    y = canvasH - h - pad;
  } else if (cfg.overlayCorner === 'top-right') {
    x = canvasW - w - pad;
    y = pad;
  } else if (cfg.overlayCorner === 'top-left') {
    x = pad;
    y = pad;
  }

  ctx.save();
  ctx.beginPath();
  if (cfg.shape === 'circle') {
    ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) / 2, 0, Math.PI * 2);
  } else if (cfg.shape === 'hexagon') {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const r = Math.min(w, h) / 2;
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 6;
      const px = cx + r * Math.cos(a);
      const py = cy + r * Math.sin(a);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else if (cfg.shape === 'rounded' || cfg.shape === 'rectangle') {
    ctx.roundRect(x, y, w, h, 20);
  } else {
    ctx.roundRect(x, y, w, h, 6);
  }
  ctx.clip();

  if (sourceOverride) {
    ctx.drawImage(sourceOverride, x, y, w, h);
  } else {
    if (cfg.bgMode === 'image' && bgImage && bgImage.complete && bgImage.naturalWidth > 0) {
      ctx.drawImage(bgImage, x, y, w, h);
    } else if (cfg.bgMode === 'solid') {
      ctx.fillStyle = cfg.bgSolidColor || '#0B1014';
      ctx.fillRect(x, y, w, h);
    } else if (cfg.bgMode === 'gradient') {
      const grad = ctx.createLinearGradient(x, y, x + w, y + h);
      grad.addColorStop(0, cfg.bgGradientStart || '#051E15');
      grad.addColorStop(1, cfg.bgGradientEnd || '#004A52');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, w, h);
    } else {
      ctx.fillStyle = '#0B1014';
      ctx.fillRect(x, y, w, h);
    }

    ctx.save();
    if (cfg.mirror) {
      ctx.translate(x + w, y);
      ctx.scale(-1, 1);
    } else {
      ctx.translate(x, y);
    }

    const vw = videoEl.videoWidth;
    const vh = videoEl.videoHeight;
    const scale = Math.max(w / vw, h / vh);
    const sw = vw * scale;
    const sh = vh * scale;
    const dx = (w - sw) / 2;
    const dy = (h - sh) / 2;

    ctx.drawImage(videoEl, dx, dy, sw, sh);
    ctx.restore();
  }
  ctx.restore();

  if (cfg.frameStyle !== 'none') {
    ctx.save();
    ctx.beginPath();
    if (cfg.shape === 'circle') {
      ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) / 2, 0, Math.PI * 2);
    } else if (cfg.shape === 'hexagon') {
      const cx = x + w / 2;
      const cy = y + h / 2;
      const r = Math.min(w, h) / 2;
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 6;
        const px = cx + r * Math.cos(a);
        const py = cy + r * Math.sin(a);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    } else if (cfg.shape === 'rounded' || cfg.shape === 'rectangle') {
      ctx.roundRect(x, y, w, h, 20);
    } else {
      ctx.roundRect(x, y, w, h, 6);
    }

    let stroke: string | CanvasGradient = '#22FF88';
    if (cfg.frameStyle === 'turquoise') stroke = '#00D4C8';
    else if (cfg.frameStyle === 'white') stroke = '#FFFFFF';
    else if (cfg.frameStyle === 'dual' || cfg.frameStyle === 'glow') {
      const grad = ctx.createLinearGradient(x, y, x + w, y + h);
      grad.addColorStop(0, '#22FF88');
      grad.addColorStop(1, '#00D4C8');
      stroke = grad;
    } else if (cfg.frameStyle === 'double') {
      stroke = '#FFFFFF';
    }

    if (cfg.frameStyle === 'glow') {
      ctx.shadowColor = '#22FF88';
      ctx.shadowBlur = 18;
    }
    ctx.lineWidth = cfg.frameStyle === 'double' ? 6 : 4;
    ctx.strokeStyle = stroke;
    ctx.stroke();

    if (cfg.frameStyle === 'double') {
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#22FF88';
      ctx.stroke();
    }
    ctx.restore();
  }
}

export async function captureVideoThumbnail(blob: Blob): Promise<string> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.src = url;

    const cleanup = () => {
      URL.revokeObjectURL(url);
    };

    const timer = setTimeout(() => {
      cleanup();
      resolve('');
    }, 3000);

    video.onloadeddata = () => {
      video.currentTime = Math.min(0.4, Math.max(0, (video.duration || 0) * 0.15));
    };

    video.onseeked = () => {
      clearTimeout(timer);
      try {
        const c = document.createElement('canvas');
        c.width = 480;
        c.height = 270;
        const ctx = c.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#06090C';
          ctx.fillRect(0, 0, c.width, c.height);
          const scale = Math.max(c.width / (video.videoWidth || 480), c.height / (video.videoHeight || 270));
          const dw = (video.videoWidth || 480) * scale;
          const dh = (video.videoHeight || 270) * scale;
          ctx.drawImage(video, (c.width - dw) / 2, (c.height - dh) / 2, dw, dh);
        }
        const dataUrl = c.toDataURL('image/jpeg', 0.78);
        cleanup();
        resolve(dataUrl);
      } catch {
        cleanup();
        resolve('');
      }
    };

    video.onerror = () => {
      clearTimeout(timer);
      cleanup();
      resolve('');
    };
  });
}

/**
 * Generates a real, playable, audible sample video clip using canvas.captureStream() + Web Audio.
 * Useful when users want to test the editor or when getDisplayMedia is restricted inside an iframe.
 */
export async function generateSampleClip(
  sourceFolder: string,
  preferredFormat: OutputFormat = 'mp4',
  durationSec = 5,
  title = 'Demo NOVA SCREEN'
): Promise<RecordingWithBlob> {
  const width = 1280;
  const height = 720;
  const fps = 30;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const stream = canvas.captureStream(fps);

  let audioCtx: AudioContext | null = null;
  try {
    audioCtx = new AudioContext();
    const dest = audioCtx.createMediaStreamDestination();
    const gain = audioCtx.createGain();
    gain.gain.value = 0.08;
    const osc = audioCtx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(440, audioCtx.currentTime + durationSec * 0.5);
    osc.frequency.exponentialRampToValueAtTime(330, audioCtx.currentTime + durationSec);
    osc.connect(gain);
    gain.connect(dest);
    osc.start();
    osc.stop(audioCtx.currentTime + durationSec + 0.1);
    dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
  } catch {
    // audio optional
  }

  const picked = pickSupportedMimeType(preferredFormat, false);
  const recorder = picked.mimeType
    ? new MediaRecorder(stream, { mimeType: picked.mimeType, videoBitsPerSecond: 3_000_000 })
    : new MediaRecorder(stream);

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const done = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: picked.mimeType || 'video/webm' }));
  });

  recorder.start(250);
  const start = performance.now();

  await new Promise<void>((resolve) => {
    const step = () => {
      const elapsed = (performance.now() - start) / 1000;
      const p = Math.min(1, elapsed / durationSec);

      // Clean dark studio background
      const grad = ctx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, '#06090C');
      grad.addColorStop(0.55, '#0C161D');
      grad.addColorStop(1, '#071612');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // Subtle architectural grid
      ctx.strokeStyle = 'rgba(255,255,255,0.04)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx < width; gx += 64) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, height);
        ctx.stroke();
      }
      for (let gy = 0; gy < height; gy += 64) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(width, gy);
        ctx.stroke();
      }

      // Moving turquoise / neon green orbit accent
      const ox = width * (0.22 + 0.56 * p);
      const oy = height * 0.5 + Math.sin(elapsed * 2.2) * 70;
      const orb = ctx.createRadialGradient(ox, oy, 10, ox, oy, 220);
      orb.addColorStop(0, 'rgba(34, 255, 136, 0.25)');
      orb.addColorStop(0.45, 'rgba(0, 212, 200, 0.12)');
      orb.addColorStop(1, 'rgba(0, 212, 200, 0)');
      ctx.fillStyle = orb;
      ctx.fillRect(0, 0, width, height);

      // Center mock studio window
      ctx.fillStyle = 'rgba(18, 25, 32, 0.9)';
      ctx.strokeStyle = 'rgba(34, 255, 136, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(140, 110, width - 280, height - 220, 24);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#22FF88';
      ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('NOVA SCREEN', 196, 178);

      ctx.fillStyle = '#F2F6F8';
      ctx.font = '700 48px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(title, 196, 252);

      ctx.fillStyle = '#8FA1B2';
      ctx.font = '500 22px "JetBrains Mono", monospace';
      ctx.fillText(`${formatDuration(elapsed)} / ${formatDuration(durationSec)}  ·  ${width}×${height}  ·  ${fps} FPS`, 196, 308);

      // Animated equalizer bars representing real audio track
      for (let i = 0; i < 28; i++) {
        const amp = Math.abs(Math.sin(elapsed * 5 + i * 0.45)) * 68 + 14;
        ctx.fillStyle = i % 2 === 0 ? '#22FF88' : '#00D4C8';
        ctx.beginPath();
        ctx.roundRect(196 + i * 26, 480 - amp, 14, amp, 4);
        ctx.fill();
      }

      // Progress bar
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.roundRect(196, 520, width - 392, 10, 5);
      ctx.fill();
      const barGrad = ctx.createLinearGradient(196, 0, width - 196, 0);
      barGrad.addColorStop(0, '#22FF88');
      barGrad.addColorStop(1, '#00D4C8');
      ctx.fillStyle = barGrad;
      ctx.beginPath();
      ctx.roundRect(196, 520, (width - 392) * p, 10, 5);
      ctx.fill();

      // Circular webcam frame preview corner
      ctx.save();
      ctx.beginPath();
      ctx.arc(width - 210, height - 180, 58, 0, Math.PI * 2);
      ctx.fillStyle = '#0D181B';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#00D4C8';
      ctx.stroke();
      ctx.fillStyle = '#8FA1B2';
      ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('CAM', width - 210, height - 175);
      ctx.restore();

      if (elapsed < durationSec) {
        requestAnimationFrame(step);
      } else {
        resolve();
      }
    };
    requestAnimationFrame(step);
  });

  recorder.stop();
  const blob = await done;
  if (audioCtx) {
    try {
      await audioCtx.close();
    } catch {
      // ignore
    }
  }
  const thumbnailDataUrl = await captureVideoThumbnail(blob);

  return {
    id: `rec-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title,
    createdAt: Date.now(),
    duration: durationSec,
    size: blob.size,
    width,
    height,
    fps,
    mimeType: blob.type || picked.mimeType || 'video/webm',
    formatLabel: picked.formatLabel,
    thumbnailDataUrl,
    hasAudio: true,
    sourceFolder,
    blob,
  };
}
