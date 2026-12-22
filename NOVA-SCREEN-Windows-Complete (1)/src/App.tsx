/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Copy, Minus, Square, X } from 'lucide-react';
import { CustomRegionModal } from './components/CustomRegionModal';
import { DesktopSourcePickerModal } from './components/DesktopSourcePickerModal';
import { FloatingBar } from './components/FloatingBar';
import { HistoryPanel } from './components/HistoryPanel';
import { NovaLogo } from './components/NovaLogo';
import { PlaybackModal } from './components/PlaybackModal';
import { ProjectExportModal } from './components/ProjectExportModal';
import { RecorderDeck } from './components/RecorderDeck';
import { SettingsView } from './components/SettingsView';
import { VideoEditor } from './components/VideoEditor';
import { WebcamStudioModal } from './components/WebcamStudioModal';
import { getCopy } from './i18n';
import { compositeWebcamFrame, ensurePersonSegmenter } from './lib/personSegmenter';
import {
  captureVideoThumbnail,
  drawWebcamOverlay,
  generateSampleClip,
  pickSupportedMimeType,
} from './lib/recorder';
import {
  deleteRecording,
  getRecordingById,
  listRecordings,
  loadSettings,
  loadWebcamConfig,
  persistSettings,
  persistWebcamConfig,
  safeFileName,
  saveRecording,
  triggerDownload,
} from './lib/storage';
import {
  QUALITY_BITRATE,
  RESOLUTION_MAP,
  type AppSettings,
  type AppView,
  type CaptureAreaMode,
  type CustomRegion,
  type DeviceOption,
  type RecordMode,
  type RecordingItem,
  type RecordingStatus,
  type RecordingWithBlob,
  type WebcamConfig,
} from './types';

function matchesShortcut(e: KeyboardEvent, combo: string): boolean {
  if (!combo.trim()) return false;
  const parts = combo.toLowerCase().split('+').map((p) => p.trim());
  const key = parts[parts.length - 1];
  const needCtrl = parts.includes('ctrl') || parts.includes('control');
  const needShift = parts.includes('shift');
  const needAlt = parts.includes('alt');
  if ((e.ctrlKey || e.metaKey) !== needCtrl) return false;
  if (e.shiftKey !== needShift) return false;
  if (e.altKey !== needAlt) return false;
  return e.key.toLowerCase() === key;
}

export default function App() {
  const [view, setView] = useState<AppView>('recorder');
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [webcamConfig, setWebcamConfig] = useState<WebcamConfig>(() => loadWebcamConfig());

  const [recordMode, setRecordMode] = useState<RecordMode>('video');
  const [captureEnabled, setCaptureEnabled] = useState(true);
  const [areaMode, setAreaMode] = useState<CaptureAreaMode>('full');
  const [selectedDisplay, setSelectedDisplay] = useState('display-1');
  const [aspectLocked, setAspectLocked] = useState(true);
  const [region, setRegion] = useState<CustomRegion>({
    x: 0,
    y: 0,
    width: Math.min(1920, typeof window !== 'undefined' ? window.screen.width || 1920 : 1920),
    height: Math.min(1080, typeof window !== 'undefined' ? window.screen.height || 1080 : 1080),
  });

  const [systemSoundEnabled, setSystemSoundEnabled] = useState(settings.systemSoundDefault);
  const [systemVolume, setSystemVolume] = useState(settings.systemVolumeDefault);
  const [micEnabled, setMicEnabled] = useState(settings.micDefault);
  const [micDeviceId, setMicDeviceId] = useState(settings.defaultMicId);
  const [micVolume, setMicVolume] = useState(settings.micVolumeDefault);
  const [micLevel, setMicLevel] = useState(0);

  const [cameras, setCameras] = useState<DeviceOption[]>([]);
  const [mics, setMics] = useState<DeviceOption[]>([]);
  const [webcamStream, setWebcamStream] = useState<MediaStream | null>(null);

  const [recordingStatus, setRecordingStatus] = useState<RecordingStatus>('idle');
  const [countdown, setCountdown] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [estimatedBytes, setEstimatedBytes] = useState(0);
  const [floatingPreviewOpen, setFloatingPreviewOpen] = useState(false);

  const [recordings, setRecordings] = useState<RecordingItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [creatingSample, setCreatingSample] = useState(false);
  const [editingItem, setEditingItem] = useState<RecordingItem | null>(null);
  const [playingItem, setPlayingItem] = useState<RecordingItem | null>(null);

  const [regionModalOpen, setRegionModalOpen] = useState(false);
  const [webcamStudioOpen, setWebcamStudioOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [desktopPickerOpen, setDesktopPickerOpen] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const desktopSourceIdRef = useRef<string | null>(null);
  const isDesktopApp = typeof window !== 'undefined' && Boolean(window.novaDesktop?.isDesktop);

  // Refs for active recording session
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const bytesRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const displayStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sysGainRef = useRef<GainNode | null>(null);
  const micGainRef = useRef<GainNode | null>(null);
  const meterStreamRef = useRef<MediaStream | null>(null);
  const meterRafRef = useRef<number>(0);
  const meterCtxRef = useRef<AudioContext | null>(null);
  const compositeRafRef = useRef<number>(0);
  const demoStopFlagRef = useRef(false);
  const startTsRef = useRef(0);
  const pausedAccRef = useRef(0);
  const pauseStartRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);

  const t = getCopy(settings.language);
  const isEs = settings.language === 'es';

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3600);
  }, []);

  // Sync theme, accent, and Electron desktop protections
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'light') {
      root.classList.remove('dark', 'theme-graphite');
    } else if (settings.theme === 'graphite') {
      root.classList.add('dark', 'theme-graphite');
    } else {
      root.classList.add('dark');
      root.classList.remove('theme-graphite');
    }
    root.classList.remove('accent-neon', 'accent-turquoise', 'accent-dual');
    root.classList.add(`accent-${settings.accent}`);
    document.documentElement.lang = settings.language;
    persistSettings(settings);

    if (window.novaDesktop) {
      window.novaDesktop.setContentProtection(settings.excludeRecorderWindow).catch(() => {});
      window.novaDesktop.updateShortcuts(settings.shortcuts).catch(() => {});
    }
  }, [settings]);

  // Load real Windows default folder when running in Electron
  useEffect(() => {
    if (!window.novaDesktop) return;
    window.novaDesktop.getDefaultFolder().then((folder) => {
      if (folder) {
        setSettings((prev) => ({ ...prev, saveFolder: folder }));
      }
    }).catch(() => {});
  }, []);

  // Keep Electron window floating on top while recording
  useEffect(() => {
    if (!window.novaDesktop) return;
    const isRec = recordingStatus === 'recording' || recordingStatus === 'paused';
    window.novaDesktop.setAlwaysOnTop(isRec).catch(() => {});
  }, [recordingStatus]);

  // Track native Electron maximized window state
  useEffect(() => {
    if (!window.novaDesktop) return;
    window.novaDesktop.isWindowMaximized?.().then(setIsMaximized).catch(() => {});
    const off = window.novaDesktop.onMaximizedChange?.((max) => setIsMaximized(max));
    return () => {
      off?.();
    };
  }, []);

  useEffect(() => {
    persistWebcamConfig(webcamConfig);
  }, [webcamConfig]);

  // Load recording history from IndexedDB
  useEffect(() => {
    listRecordings().then((items) => {
      setRecordings(items);
      setHistoryLoading(false);
    });
  }, []);

  // Enumerate connected media devices
  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const cams = list
        .filter((d) => d.kind === 'videoinput')
        .map((d, i) => ({
          deviceId: d.deviceId || `cam-${i}`,
          label: d.label || `${isEs ? 'Cámara' : 'Camera'} ${i + 1}`,
        }));
      const m = list
        .filter((d) => d.kind === 'audioinput')
        .map((d, i) => ({
          deviceId: d.deviceId || `mic-${i}`,
          label: d.label || `${isEs ? 'Micrófono' : 'Microphone'} ${i + 1}`,
        }));
      setCameras(cams);
      setMics(m);
    } catch {
      // ignore
    }
  }, [isEs]);

  useEffect(() => {
    refreshDevices();
    navigator.mediaDevices?.addEventListener?.('devicechange', refreshDevices);
    return () => {
      navigator.mediaDevices?.removeEventListener?.('devicechange', refreshDevices);
    };
  }, [refreshDevices]);

  // Manage live webcam preview stream
  const stopWebcamStream = useCallback(() => {
    setWebcamStream((prev) => {
      prev?.getTracks().forEach((tr) => tr.stop());
      return null;
    });
  }, []);

  const startWebcamStream = useCallback(
    async (deviceId: string) => {
      stopWebcamStream();
      if (!navigator.mediaDevices?.getUserMedia) {
        notify(isEs ? 'Tu navegador no soporta acceso a la cámara.' : 'Webcam not supported in this browser.');
        return null;
      }
      try {
        const videoConstraints: MediaTrackConstraints =
          deviceId && deviceId !== 'default'
            ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
            : { width: { ideal: 1280 }, height: { ideal: 720 } };
        const stream = await navigator.mediaDevices.getUserMedia({ video: videoConstraints, audio: false });
        setWebcamStream(stream);
        refreshDevices();
        return stream;
      } catch {
        notify(
          isEs
            ? 'No se pudo acceder a la cámara. Verifica permisos o conecta una cámara.'
            : 'Unable to access webcam. Check permissions or connect a camera.'
        );
        setWebcamConfig((prev) => ({ ...prev, enabled: false }));
        return null;
      }
    },
    [isEs, notify, refreshDevices, stopWebcamStream]
  );

  const handleToggleWebcam = async (enabled: boolean) => {
    setWebcamConfig((prev) => ({ ...prev, enabled }));
    if (enabled) {
      await startWebcamStream(webcamConfig.deviceId);
    } else {
      stopWebcamStream();
    }
  };

  // Real microphone level meter (VU bar)
  useEffect(() => {
    let active = true;
    const stopMeter = () => {
      cancelAnimationFrame(meterRafRef.current);
      meterStreamRef.current?.getTracks().forEach((tr) => tr.stop());
      meterStreamRef.current = null;
      if (meterCtxRef.current) {
        meterCtxRef.current.close().catch(() => {});
        meterCtxRef.current = null;
      }
      setMicLevel(0);
    };

    if (!micEnabled || !navigator.mediaDevices?.getUserMedia) {
      stopMeter();
      return;
    }

    const startMeter = async () => {
      try {
        const audioConstraints: MediaTrackConstraints =
          micDeviceId && micDeviceId !== 'default'
            ? { deviceId: { exact: micDeviceId }, echoCancellation: true, noiseSuppression: true }
            : { echoCancellation: true, noiseSuppression: true };
        const stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
        if (!active) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        meterStreamRef.current = stream;
        const ctx = new AudioContext();
        meterCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          if (!active) return;
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i];
          const avg = sum / data.length / 255;
          setMicLevel(Math.min(1, avg * 2.2));
          meterRafRef.current = requestAnimationFrame(tick);
        };
        tick();
        refreshDevices();
      } catch {
        // Silent fallback if mic permission denied in preview
        setMicLevel(0);
      }
    };

    startMeter();
    return () => {
      active = false;
      stopMeter();
    };
  }, [micEnabled, micDeviceId, refreshDevices]);

  // Live gain slider updates during active recording
  useEffect(() => {
    if (sysGainRef.current) {
      sysGainRef.current.gain.value = systemSoundEnabled ? systemVolume / 100 : 0;
    }
  }, [systemSoundEnabled, systemVolume]);

  useEffect(() => {
    if (micGainRef.current) {
      micGainRef.current.gain.value = micEnabled ? micVolume / 100 : 0;
    }
  }, [micEnabled, micVolume]);

  const stopTracksCleanup = useCallback(() => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    cancelAnimationFrame(compositeRafRef.current);
    demoStopFlagRef.current = true;
    displayStreamRef.current?.getTracks().forEach((tr) => tr.stop());
    displayStreamRef.current = null;
    micStreamRef.current?.getTracks().forEach((tr) => tr.stop());
    micStreamRef.current = null;
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    sysGainRef.current = null;
    micGainRef.current = null;
  }, []);

  const stopRecording = useCallback(() => {
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      setRecordingStatus('saving');
      demoStopFlagRef.current = true;
      try {
        if (rec.state === 'recording') {
          rec.requestData();
        }
      } catch {
        // ignore if unsupported in current state
      }
      rec.stop();
    } else {
      stopTracksCleanup();
      setRecordingStatus('idle');
    }
  }, [stopTracksCleanup]);

  const pauseResume = useCallback(() => {
    const rec = recorderRef.current;
    if (!rec) return;
    if (rec.state === 'recording') {
      rec.pause();
      pauseStartRef.current = Date.now();
      setRecordingStatus('paused');
    } else if (rec.state === 'paused') {
      rec.resume();
      pausedAccRef.current += Date.now() - pauseStartRef.current;
      setRecordingStatus('recording');
    }
  }, []);

  const beginRecordingSession = useCallback(
    async (
      finalStream: MediaStream,
      width: number,
      height: number,
      fps: number,
      hasAudio: boolean,
      titlePrefix: string
    ) => {
      const picked = pickSupportedMimeType(settings.format, recordMode === 'audio');
      const bitrate = QUALITY_BITRATE[settings.quality];
      const options: MediaRecorderOptions = {};
      if (picked.mimeType) options.mimeType = picked.mimeType;
      if (recordMode !== 'audio') options.videoBitsPerSecond = bitrate;

      const recorder = new MediaRecorder(finalStream, options);
      recorderRef.current = recorder;
      chunksRef.current = [];
      bytesRef.current = 0;
      setEstimatedBytes(0);
      setElapsedSeconds(0);
      startTsRef.current = Date.now();
      pausedAccRef.current = 0;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data);
          bytesRef.current += e.data.size;
          setEstimatedBytes(bytesRef.current);
        }
      };

      recorder.onstop = async () => {
        const totalSec = Math.max(
          1,
          Math.round((Date.now() - startTsRef.current - pausedAccRef.current) / 1000)
        );
        const blob = new Blob(chunksRef.current, {
          type: picked.mimeType || (recordMode === 'audio' ? 'audio/webm' : 'video/webm'),
        });
        stopTracksCleanup();

        const thumb = recordMode === 'audio' ? '' : await captureVideoThumbnail(blob);
        const stamp = new Intl.DateTimeFormat(isEs ? 'es-ES' : 'en-US', {
          day: '2-digit',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        }).format(new Date());

        const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
        let diskPath: string | undefined;
        if (window.novaDesktop) {
          try {
            const arrBuf = await blob.arrayBuffer();
            const saved = await window.novaDesktop.saveRecording({
              buffer: arrBuf,
              filename: safeFileName(`${titlePrefix}_${Date.now()}`, ext),
              folder: settings.saveFolder,
            });
            diskPath = saved.fullPath;
          } catch {
            // still keep IndexedDB copy
          }
        }

        const item: RecordingWithBlob = {
          id: `rec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: `${titlePrefix} · ${stamp}`,
          createdAt: Date.now(),
          duration: totalSec,
          size: blob.size,
          width,
          height,
          fps,
          mimeType: blob.type,
          formatLabel: picked.formatLabel,
          thumbnailDataUrl: thumb,
          hasAudio,
          sourceFolder: settings.saveFolder,
          diskPath,
          blob,
        };

        await saveRecording(item);
        const { blob: _b, ...meta } = item;
        setRecordings((prev) => [meta, ...prev]);
        setRecordingStatus('idle');
        notify(
          diskPath
            ? isEs
              ? `Guardado automáticamente en ${diskPath}`
              : `Saved automatically to ${diskPath}`
            : isEs
            ? `Grabación guardada en Grabaciones (${picked.formatLabel}).`
            : `Recording saved to Recordings (${picked.formatLabel}).`
        );
      };

      recorder.start(500);
      setRecordingStatus('recording');

      if (timerRef.current) window.clearInterval(timerRef.current);
      timerRef.current = window.setInterval(() => {
        if (recorderRef.current?.state === 'recording') {
          const sec = Math.floor((Date.now() - startTsRef.current - pausedAccRef.current) / 1000);
          setElapsedSeconds(sec);
          if (settings.maxDurationMinutes > 0 && sec >= settings.maxDurationMinutes * 60) {
            stopRecording();
          }
        }
      }, 250);
    },
    [isEs, notify, recordMode, settings, stopRecording, stopTracksCleanup]
  );

  // Built-in Canvas + Audio Demo Recording (guaranteed working everywhere!)
  const startDemoRecording = useCallback(async () => {
    if (recordingStatus !== 'idle') return;
    const width = 1280;
    const height = 720;
    const fps = settings.fps === 60 ? 60 : 30;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    const canvasStream = canvas.captureStream(fps);
    demoStopFlagRef.current = false;

    const audioCtx = new AudioContext();
    audioCtxRef.current = audioCtx;
    const dest = audioCtx.createMediaStreamDestination();
    const sysGain = audioCtx.createGain();
    sysGain.gain.value = systemSoundEnabled ? (systemVolume / 100) * 0.08 : 0;
    sysGainRef.current = sysGain;
    const osc = audioCtx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = 261.63;
    osc.connect(sysGain);
    sysGain.connect(dest);
    osc.start();
    dest.stream.getAudioTracks().forEach((tr) => canvasStream.addTrack(tr));

    // Attach live webcam preview onto canvas if enabled
    let camVideo: HTMLVideoElement | null = null;
    let bgImg: HTMLImageElement | null = null;
    if (webcamStream && webcamConfig.enabled && webcamConfig.includeInRecording) {
      camVideo = document.createElement('video');
      camVideo.srcObject = webcamStream;
      camVideo.muted = true;
      await camVideo.play().catch(() => {});
      if (webcamConfig.bgImageUrl) {
        bgImg = new Image();
        bgImg.src = webcamConfig.bgImageUrl;
      }
    }

    const startMs = performance.now();
    const draw = () => {
      if (demoStopFlagRef.current) {
        osc.stop();
        return;
      }
      const elapsed = (performance.now() - startMs) / 1000;
      const g = ctx.createLinearGradient(0, 0, width, height);
      g.addColorStop(0, '#06090C');
      g.addColorStop(1, '#091B18');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);

      // Moving neon green / turquoise halo
      const cx = width * 0.5 + Math.cos(elapsed * 1.1) * 260;
      const cy = height * 0.5 + Math.sin(elapsed * 0.9) * 110;
      const rad = ctx.createRadialGradient(cx, cy, 10, cx, cy, 240);
      rad.addColorStop(0, 'rgba(34,255,136,0.24)');
      rad.addColorStop(1, 'rgba(0,212,200,0)');
      ctx.fillStyle = rad;
      ctx.fillRect(0, 0, width, height);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 44px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('NOVA SCREEN', 72, 120);
      ctx.fillStyle = '#8FA1B2';
      ctx.font = '500 22px "JetBrains Mono", monospace';
      ctx.fillText(
        `${isEs ? 'Grabación en vivo' : 'Live capture'} · ${width}×${height} · ${fps} FPS · ${elapsed.toFixed(1)}s`,
        72,
        164
      );

      for (let i = 0; i < 32; i++) {
        const h = Math.abs(Math.sin(elapsed * 4.5 + i * 0.35)) * 120 + 20;
        ctx.fillStyle = i % 2 === 0 ? '#22FF88' : '#00D4C8';
        ctx.beginPath();
        ctx.roundRect(72 + i * 28, height - 120 - h, 14, h, 4);
        ctx.fill();
      }

      if (camVideo) {
        drawWebcamOverlay(ctx, camVideo, width, height, webcamConfig, bgImg);
      }

      compositeRafRef.current = requestAnimationFrame(draw);
    };
    draw();

    await beginRecordingSession(canvasStream, width, height, fps, true, 'Demo');
  }, [
    beginRecordingSession,
    isEs,
    recordingStatus,
    settings.fps,
    systemSoundEnabled,
    systemVolume,
    webcamConfig,
    webcamStream,
  ]);

  // Real Screen / Webcam / Audio Recording (acquires stream IMMEDIATELY inside user gesture!)
  const runRealCapture = useCallback(async (overrideSourceId?: string) => {
    try {
      demoStopFlagRef.current = false;
      const targetRes =
        settings.resolution === 'custom'
          ? { w: region.width, h: region.height }
          : RESOLUTION_MAP[settings.resolution];
      const fps = settings.fps;

      let outVideoStream: MediaStream | null = null;
      let screenAudioTracks: MediaStreamTrack[] = [];

      if (recordMode === 'video' && captureEnabled) {
        let displayStream: MediaStream | null = null;
        const chosenSourceId = overrideSourceId || desktopSourceIdRef.current;
        desktopSourceIdRef.current = null;

        if (window.novaDesktop && chosenSourceId) {
          // 1. Primary Electron Windows path: native display media handler with loopback audio
          await window.novaDesktop.setPendingSourceId?.(chosenSourceId);
          if (typeof navigator.mediaDevices?.getDisplayMedia === 'function') {
            try {
              displayStream = await navigator.mediaDevices.getDisplayMedia({
                video: {
                  width: { ideal: targetRes.w },
                  height: { ideal: targetRes.h },
                  frameRate: { ideal: fps, max: 60 },
                },
                audio: systemSoundEnabled,
              });
            } catch {
              displayStream = null;
            }
          }

          // 2. Fallback Electron desktopCapturer getUserMedia with MATCHING chromeMediaSourceId on BOTH tracks
          if (!displayStream) {
            const videoMandatory = {
              mandatory: {
                chromeMediaSource: 'desktop',
                chromeMediaSourceId: chosenSourceId,
                maxWidth: targetRes.w,
                maxHeight: targetRes.h,
                maxFrameRate: fps,
              },
            } as unknown as MediaTrackConstraints;

            if (systemSoundEnabled) {
              try {
                displayStream = await navigator.mediaDevices.getUserMedia({
                  video: videoMandatory,
                  audio: {
                    mandatory: {
                      chromeMediaSource: 'desktop',
                      chromeMediaSourceId: chosenSourceId,
                    },
                  } as unknown as MediaTrackConstraints,
                });
              } catch {
                // Retry video-only if selected window/driver rejects desktop audio loopback
                displayStream = await navigator.mediaDevices.getUserMedia({
                  video: videoMandatory,
                  audio: false,
                });
                notify(
                  isEs
                    ? 'Audio del sistema no disponible para esta ventana; grabando video real + micrófono.'
                    : 'System audio unavailable for this window; recording real video + microphone.'
                );
              }
            } else {
              displayStream = await navigator.mediaDevices.getUserMedia({
                video: videoMandatory,
                audio: false,
              });
            }
          }
        } else if (navigator.mediaDevices?.getDisplayMedia) {
          // Pass displaySurface hint matching Panel A selector (Display / Window / Tab)
          const surfaceHint: 'monitor' | 'window' | 'browser' =
            selectedDisplay === 'window'
              ? 'window'
              : selectedDisplay === 'tab'
              ? 'browser'
              : 'monitor';
          const videoOpts = {
            frameRate: { ideal: fps, max: 60 },
            displaySurface: surfaceHint,
          } as MediaTrackConstraints;
          if (systemSoundEnabled) {
            try {
              displayStream = await navigator.mediaDevices.getDisplayMedia({
                video: videoOpts,
                audio: true,
              });
            } catch (firstErr) {
              const name = firstErr instanceof DOMException ? firstErr.name : '';
              // Do NOT retry if user explicitly cancelled or frame policy blocked display capture
              if (name === 'NotAllowedError' || name === 'AbortError') {
                throw firstErr;
              }
              // Retry video-only if audio loopback is unsupported on the chosen surface
              displayStream = await navigator.mediaDevices.getDisplayMedia({
                video: videoOpts,
                audio: false,
              });
            }
          } else {
            displayStream = await navigator.mediaDevices.getDisplayMedia({
              video: videoOpts,
              audio: false,
            });
          }
        } else {
          throw new Error(
            isEs
              ? 'Este navegador o vista previa no permite captura de pantalla (getDisplayMedia no disponible).'
              : 'This browser or preview does not support screen capture (getDisplayMedia unavailable).'
          );
        }

        if (!displayStream) {
          throw new Error(
            isEs ? 'No se recibió señal de la pantalla seleccionada.' : 'No video stream received from selected screen.'
          );
        }
        displayStreamRef.current = displayStream;
        screenAudioTracks = displayStream.getAudioTracks();

        // Automatically finish cleanly when user clicks OS "Stop sharing" button
        const vTrack = displayStream.getVideoTracks()[0];
        if (vTrack) {
          vTrack.addEventListener('ended', () => {
            if (recorderRef.current && recorderRef.current.state !== 'inactive') {
              stopRecording();
            }
          });
        }

        // Composite onto canvas when custom region OR webcam overlay is active
        const needComposite =
          areaMode === 'custom' || (webcamConfig.enabled && webcamConfig.includeInRecording && webcamStream);

        if (needComposite && vTrack) {
          const vSettings = vTrack.getSettings();
          const srcW = vSettings.width || targetRes.w;
          const srcH = vSettings.height || targetRes.h;
          const outW = areaMode === 'custom' ? Math.min(srcW, region.width) : srcW;
          const outH = areaMode === 'custom' ? Math.min(srcH, region.height) : srcH;

          const canvas = document.createElement('canvas');
          canvas.width = outW;
          canvas.height = outH;
          const ctx = canvas.getContext('2d')!;

          const srcVid = document.createElement('video');
          srcVid.srcObject = displayStream;
          srcVid.muted = true;
          await srcVid.play().catch(() => {});

          let camVid: HTMLVideoElement | null = null;
          let bgImg: HTMLImageElement | null = null;
          let camScratch: HTMLCanvasElement | null = null;
          let liveSegmenter: Awaited<ReturnType<typeof ensurePersonSegmenter>> = null;
          if (webcamConfig.enabled && webcamConfig.includeInRecording && webcamStream) {
            camVid = document.createElement('video');
            camVid.srcObject = webcamStream;
            camVid.muted = true;
            await camVid.play().catch(() => {});
            if (webcamConfig.bgImageUrl) {
              bgImg = new Image();
              bgImg.src = webcamConfig.bgImageUrl;
            }
            if (webcamConfig.bgMode !== 'none') {
              camScratch = document.createElement('canvas');
              camScratch.width = 320;
              camScratch.height = 240;
              if (webcamConfig.segmentationMethod === 'silhouette') {
                liveSegmenter = await ensurePersonSegmenter();
              }
            }
          }

          demoStopFlagRef.current = false;
          const loop = (ts: number) => {
            if (demoStopFlagRef.current) return;
            if (areaMode === 'custom') {
              const sx = Math.min(region.x, Math.max(0, srcW - outW));
              const sy = Math.min(region.y, Math.max(0, srcH - outH));
              ctx.drawImage(srcVid, sx, sy, outW, outH, 0, 0, outW, outH);
            } else {
              ctx.drawImage(srcVid, 0, 0, outW, outH);
            }
            if (camVid) {
              if (camScratch) {
                compositeWebcamFrame(camScratch, camVid, webcamConfig, bgImg, liveSegmenter, ts);
              }
              drawWebcamOverlay(ctx, camVid, outW, outH, webcamConfig, bgImg, camScratch);
            }
            compositeRafRef.current = requestAnimationFrame(loop);
          };
          compositeRafRef.current = requestAnimationFrame(loop);
          outVideoStream = canvas.captureStream(fps);
        } else {
          outVideoStream = new MediaStream(displayStream.getVideoTracks());
        }
      } else if (recordMode === 'webcam') {
        const camStream = webcamStream || (await startWebcamStream(webcamConfig.deviceId));
        if (!camStream) {
          setRecordingStatus('idle');
          return;
        }
        outVideoStream = new MediaStream(camStream.getVideoTracks());
      }

      // Mix System Audio + Microphone through Web Audio GainNodes so sliders control recorded audio
      const finalStream = new MediaStream();
      outVideoStream?.getVideoTracks().forEach((tr) => finalStream.addTrack(tr));

      let micTracks: MediaStreamTrack[] = [];
      if (micEnabled && navigator.mediaDevices?.getUserMedia) {
        try {
          const mStream = await navigator.mediaDevices.getUserMedia({
            audio:
              micDeviceId && micDeviceId !== 'default'
                ? { deviceId: { exact: micDeviceId }, echoCancellation: true, noiseSuppression: true }
                : { echoCancellation: true, noiseSuppression: true },
          });
          micStreamRef.current = mStream;
          micTracks = mStream.getAudioTracks();
        } catch {
          // continue without mic if unavailable
        }
      }

      const hasAudio = screenAudioTracks.length > 0 || micTracks.length > 0;
      if (hasAudio) {
        const ctx = new AudioContext();
        audioCtxRef.current = ctx;
        const dest = ctx.createMediaStreamDestination();

        if (screenAudioTracks.length > 0) {
          const sysSrc = ctx.createMediaStreamSource(new MediaStream(screenAudioTracks));
          const sysGain = ctx.createGain();
          sysGain.gain.value = systemSoundEnabled ? systemVolume / 100 : 0;
          sysGainRef.current = sysGain;
          sysSrc.connect(sysGain);
          sysGain.connect(dest);
        }

        if (micTracks.length > 0) {
          const micSrc = ctx.createMediaStreamSource(new MediaStream(micTracks));
          const micGain = ctx.createGain();
          micGain.gain.value = micEnabled ? micVolume / 100 : 0;
          micGainRef.current = micGain;
          micSrc.connect(micGain);
          micGain.connect(dest);
        }

        dest.stream.getAudioTracks().forEach((tr) => finalStream.addTrack(tr));
      }

      if (finalStream.getTracks().length === 0) {
        setRecordingStatus('idle');
        notify(isEs ? 'Activa pantalla, cámara o micrófono para grabar.' : 'Enable screen, webcam, or microphone.');
        return;
      }

      const label =
        recordMode === 'audio' ? 'Audio' : recordMode === 'webcam' ? (isEs ? 'Cámara' : 'Webcam') : isEs ? 'Pantalla' : 'Screen';

      // Wait for countdown AFTER acquiring the live screen stream so browser user activation is NEVER lost!
      if (settings.countdownSeconds > 0 && recordMode !== 'audio') {
        await new Promise<void>((resolve) => {
          setRecordingStatus('countdown');
          let remaining = settings.countdownSeconds;
          setCountdown(remaining);
          const id = window.setInterval(() => {
            remaining -= 1;
            if (remaining <= 0) {
              window.clearInterval(id);
              setCountdown(0);
              resolve();
            } else {
              setCountdown(remaining);
            }
          }, 1000);
        });
      }

      await beginRecordingSession(
        finalStream,
        areaMode === 'custom' ? region.width : targetRes.w,
        areaMode === 'custom' ? region.height : targetRes.h,
        fps,
        hasAudio,
        label
      );
    } catch (err) {
      stopTracksCleanup();
      setRecordingStatus('idle');
      const errName = err instanceof Error ? err.name : '';
      const errMsg = err instanceof Error ? err.message : '';
      let reason = '';
      if (errName === 'NotAllowedError') {
        const isPolicy = /permission|policy|disallowed/i.test(errMsg);
        reason = isPolicy
          ? isEs
            ? 'Esta vista previa web bloquea la captura de pantalla por estar dentro de un iframe. Ábrela en su propia pestaña o usa la aplicación de Windows.'
            : 'This embedded web preview blocks screen capture. Open it in a standalone tab or use the Windows app.'
          : isEs
          ? 'No se seleccionó ninguna pantalla o ventana (puedes pulsar "Abrir navegador" primero y volver a pulsar REC).'
          : 'No screen or window was selected (click "Open browser" first and press REC again).';
      } else if (errName === 'AbortError' || errName === 'NotFoundError') {
        reason = isEs
          ? 'No hay ninguna ventana seleccionada o disponible. Abre el navegador o elige grabar toda la pantalla.'
          : 'No window selected or available. Open your browser or choose full screen.';
      } else if (errName === 'NotReadableError') {
        reason = isEs
          ? 'Windows o el navegador no pudo leer la pantalla/ventana seleccionada (prueba otra fuente o desactiva la aceleración de hardware).'
          : 'Could not read the selected screen/window (try another source).';
      } else if (errName === 'OverconstrainedError') {
        reason = isEs
          ? 'Resolución o FPS no soportados por esta pantalla. Prueba 1080p / 30 FPS.'
          : 'Resolution or FPS not supported by this display. Try 1080p / 30 FPS.';
      } else if (errMsg) {
        reason = errMsg;
      } else {
        reason = isEs
          ? 'No se pudo iniciar la captura real de pantalla.'
          : 'Could not start real screen capture.';
      }
      notify(reason);
    }
  }, [
    areaMode,
    beginRecordingSession,
    captureEnabled,
    isEs,
    micDeviceId,
    micEnabled,
    micVolume,
    notify,
    recordMode,
    region,
    selectedDisplay,
    settings,
    startWebcamStream,
    stopRecording,
    stopTracksCleanup,
    systemSoundEnabled,
    systemVolume,
    webcamConfig,
    webcamStream,
  ]);

  const handleStartClick = useCallback(() => {
    if (recordingStatus !== 'idle') return;
    // Inside Electron desktop, open native monitor/window picker first
    if (window.novaDesktop && recordMode === 'video' && captureEnabled && !desktopSourceIdRef.current) {
      setDesktopPickerOpen(true);
      return;
    }
    // Call runRealCapture DIRECTLY inside the click handler (preserves transient user activation!)
    runRealCapture();
  }, [captureEnabled, recordMode, recordingStatus, runRealCapture]);

  const handleTakeScreenshot = useCallback(() => {
    const canvas = document.createElement('canvas');
    const sourceStream = displayStreamRef.current || webcamStream;

    if (sourceStream) {
      const video = document.createElement('video');
      video.srcObject = sourceStream;
      video.muted = true;
      video.play().then(() => {
        canvas.width = video.videoWidth || 1280;
        canvas.height = video.videoHeight || 720;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => {
          if (blob) {
            triggerDownload(blob, `NOVA_SCREEN_captura_${Date.now()}.png`);
            notify(isEs ? 'Captura PNG guardada.' : 'PNG snapshot saved.');
          }
        }, 'image/png');
      }).catch(() => {});
      return;
    }

    // Fallback instant PNG snapshot of branded card when no stream is active
    canvas.width = 1280;
    canvas.height = 720;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#06090C';
    ctx.fillRect(0, 0, 1280, 720);
    ctx.strokeStyle = '#22FF88';
    ctx.lineWidth = 4;
    ctx.strokeRect(48, 48, 1184, 624);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 42px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('NOVA SCREEN', 96, 140);
    ctx.fillStyle = '#8FA1B2';
    ctx.font = '500 22px "JetBrains Mono", monospace';
    ctx.fillText(`${new Date().toLocaleString()} · ${region.width}×${region.height}`, 96, 190);
    canvas.toBlob((blob) => {
      if (blob) {
        triggerDownload(blob, `NOVA_SCREEN_captura_${Date.now()}.png`);
        notify(isEs ? 'Captura PNG descargada.' : 'PNG snapshot downloaded.');
      }
    }, 'image/png');
  }, [isEs, notify, region.height, region.width, webcamStream]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (matchesShortcut(e, settings.shortcuts.startStop)) {
        e.preventDefault();
        if (recordingStatus === 'recording' || recordingStatus === 'paused') {
          stopRecording();
        } else {
          handleStartClick();
        }
      } else if (matchesShortcut(e, settings.shortcuts.pauseResume)) {
        e.preventDefault();
        pauseResume();
      } else if (matchesShortcut(e, settings.shortcuts.screenshot)) {
        e.preventDefault();
        handleTakeScreenshot();
      } else if (matchesShortcut(e, settings.shortcuts.toggleMic)) {
        e.preventDefault();
        setMicEnabled((v) => !v);
      } else if (matchesShortcut(e, settings.shortcuts.toggleCamera)) {
        e.preventDefault();
        handleToggleWebcam(!webcamConfig.enabled);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    const offDesktop = window.novaDesktop?.onShortcut((action) => {
      if (action === 'startStop') {
        if (recordingStatus === 'recording' || recordingStatus === 'paused') {
          stopRecording();
        } else {
          handleStartClick();
        }
      } else if (action === 'pauseResume') {
        pauseResume();
      } else if (action === 'screenshot') {
        handleTakeScreenshot();
      }
    });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      offDesktop?.();
    };
  });

  const handleCreateSample = async () => {
    if (creatingSample) return;
    setCreatingSample(true);
    try {
      const sample = await generateSampleClip(
        settings.saveFolder,
        settings.format,
        6,
        isEs ? 'Tutorial NOVA SCREEN' : 'NOVA SCREEN Sample'
      );
      await saveRecording(sample);
      const { blob: _b, ...meta } = sample;
      setRecordings((prev) => [meta, ...prev]);
      notify(isEs ? 'Clip de prueba listo en el historial.' : 'Sample clip saved to history.');
    } finally {
      setCreatingSample(false);
    }
  };

  const handleDownloadRecording = async (item: RecordingItem) => {
    if (window.novaDesktop) {
      await window.novaDesktop.showInFolder(item.diskPath || settings.saveFolder);
      notify(isEs ? 'Abriendo carpeta en el Explorador de Windows.' : 'Opening folder in Windows Explorer.');
      return;
    }
    const full = await getRecordingById(item.id);
    if (!full) return;
    const ext = full.mimeType.includes('mp4') ? 'mp4' : 'webm';
    triggerDownload(full.blob, safeFileName(full.title, ext));
    notify(`${t.history.folderToast} ${settings.saveFolder}`);
  };

  const handleDeleteRecording = async (id: string) => {
    await deleteRecording(id);
    setRecordings((prev) => prev.filter((r) => r.id !== id));
    if (editingItem?.id === id) setEditingItem(null);
    notify(isEs ? 'Grabación eliminada.' : 'Recording deleted.');
  };

  const handleEditRecording = (item: RecordingItem) => {
    setEditingItem(item);
    setView('editor');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCycleMaxDuration = () => {
    const options = [0, 5, 15, 30, 60];
    const idx = options.indexOf(settings.maxDurationMinutes);
    const next = options[(idx + 1) % options.length];
    setSettings((s) => ({ ...s, maxDurationMinutes: next }));
  };

  const showFloating =
    floatingPreviewOpen ||
    (settings.showFloatingBar && (recordingStatus === 'recording' || recordingStatus === 'paused'));

  const navItems: { id: AppView; label: string }[] = [
    { id: 'recorder', label: t.nav.recorder },
    { id: 'editor', label: t.nav.editor },
    { id: 'history', label: t.nav.history },
    { id: 'settings', label: t.nav.settings },
  ];

  return (
    <div className="min-h-screen bg-[var(--nova-bg)] text-[var(--nova-text)] transition-colors duration-200">
      {/* Integrated Desktop Title Bar & Main Menu */}
      <header className="desktop-drag sticky top-0 z-30 border-b border-[var(--nova-border)] bg-[var(--nova-surface)]/95 backdrop-blur-md">
        <div
          className={`mx-auto flex items-center justify-between gap-6 ${
            isDesktopApp ? 'h-12 px-4' : 'h-16 max-w-6xl px-4 sm:px-6'
          }`}
        >
          {/* Zone 1: Brand mark + single-line wordmark */}
          <button
            type="button"
            onClick={() => setView('recorder')}
            className="desktop-no-drag flex cursor-pointer items-center gap-2.5 whitespace-nowrap shrink-0"
          >
            <NovaLogo size={isDesktopApp ? 24 : 30} />
            <span className="text-sm font-bold tracking-tight text-[var(--nova-text)] sm:text-base">
              NOVA SCREEN
            </span>
          </button>

          {/* Zone 2: Integrated main menu (Inicio · Grabaciones · Editor · Configuración) */}
          <nav className="desktop-no-drag hidden items-center gap-6 md:flex">
            {navItems.map((nav) => (
              <button
                key={nav.id}
                type="button"
                onClick={() => setView(nav.id)}
                className={`cursor-pointer border-b-2 py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  view === nav.id
                    ? 'border-[var(--nova-accent)] text-[var(--nova-text)]'
                    : 'border-transparent text-[var(--nova-text-muted)] hover:text-[var(--nova-text)]'
                }`}
              >
                {nav.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Native Windows controls inside EXE, or Windows Installer download on web */}
          {isDesktopApp ? (
            <div className="desktop-no-drag flex items-center shrink-0">
              <button
                type="button"
                onClick={() => window.novaDesktop?.minimizeWindow()}
                title={isEs ? 'Minimizar' : 'Minimize'}
                aria-label={isEs ? 'Minimizar' : 'Minimize'}
                className="flex h-9 w-10 cursor-pointer items-center justify-center text-[var(--nova-text-muted)] transition-colors hover:bg-[var(--nova-panel)] hover:text-[var(--nova-text)]"
              >
                <Minus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => window.novaDesktop?.toggleMaximizeWindow()}
                title={isMaximized ? (isEs ? 'Restaurar' : 'Restore') : isEs ? 'Maximizar' : 'Maximize'}
                aria-label={isMaximized ? 'Restore' : 'Maximize'}
                className="flex h-9 w-10 cursor-pointer items-center justify-center text-[var(--nova-text-muted)] transition-colors hover:bg-[var(--nova-panel)] hover:text-[var(--nova-text)]"
              >
                {isMaximized ? <Copy className="h-3.5 w-3.5" /> : <Square className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => window.novaDesktop?.closeWindow()}
                title={isEs ? 'Cerrar' : 'Close'}
                aria-label={isEs ? 'Cerrar' : 'Close'}
                className="flex h-9 w-10 cursor-pointer items-center justify-center text-[var(--nova-text-muted)] transition-colors hover:bg-red-500 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setExportModalOpen(true)}
              className="desktop-no-drag cursor-pointer rounded-lg border border-[var(--nova-border-strong)] bg-[var(--nova-panel)] px-4 py-2 text-xs font-semibold text-[var(--nova-text)] transition-colors hover:border-[var(--nova-accent)] whitespace-nowrap shrink-0"
            >
              {t.nav.project}
            </button>
          )}
        </div>

        {/* Mobile single-line nav strip */}
        <nav className="flex items-center gap-4 overflow-x-auto border-t border-[var(--nova-border)] px-4 py-2 md:hidden">
          {navItems.map((nav) => (
            <button
              key={nav.id}
              type="button"
              onClick={() => setView(nav.id)}
              className={`cursor-pointer text-xs font-medium whitespace-nowrap shrink-0 ${
                view === nav.id ? 'text-[var(--nova-accent)]' : 'text-[var(--nova-text-muted)]'
              }`}
            >
              {nav.label}
            </button>
          ))}
        </nav>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 pb-24 sm:px-6 sm:py-8">
        {view === 'recorder' && (
          <>
            <RecorderDeck
              settings={settings}
              recordMode={recordMode}
              onChangeRecordMode={setRecordMode}
              captureEnabled={captureEnabled}
              onToggleCapture={setCaptureEnabled}
              areaMode={areaMode}
              onChangeAreaMode={setAreaMode}
              selectedDisplay={selectedDisplay}
              onChangeDisplay={setSelectedDisplay}
              region={region}
              onChangeRegion={setRegion}
              aspectLocked={aspectLocked}
              onToggleAspectLock={() => setAspectLocked((v) => !v)}
              onOpenRegionModal={() => setRegionModalOpen(true)}
              webcamConfig={webcamConfig}
              onToggleWebcam={handleToggleWebcam}
              onChangeWebcamDevice={async (id) => {
                setWebcamConfig((prev) => ({ ...prev, deviceId: id }));
                if (webcamConfig.enabled) await startWebcamStream(id);
              }}
              onOpenWebcamStudio={() => setWebcamStudioOpen(true)}
              webcamStream={webcamStream}
              cameras={cameras}
              mics={mics}
              systemSoundEnabled={systemSoundEnabled}
              onToggleSystemSound={setSystemSoundEnabled}
              systemVolume={systemVolume}
              onChangeSystemVolume={setSystemVolume}
              micEnabled={micEnabled}
              onToggleMic={setMicEnabled}
              micDeviceId={micDeviceId}
              onChangeMicDevice={setMicDeviceId}
              micVolume={micVolume}
              onChangeMicVolume={setMicVolume}
              micLevel={micLevel}
              recordingStatus={recordingStatus}
              countdown={countdown}
              elapsedSeconds={elapsedSeconds}
              onStartRecording={handleStartClick}
              onStartDemoRecording={startDemoRecording}
              onPauseResume={pauseResume}
              onStopRecording={stopRecording}
              onTakeScreenshot={handleTakeScreenshot}
              onToggleFloatingPreview={() => setFloatingPreviewOpen((v) => !v)}
              onOpenSettings={() => setView('settings')}
              onOpenHistory={() => {
                document.getElementById('recording-history')?.scrollIntoView({ behavior: 'smooth' });
              }}
              onCycleMaxDuration={handleCycleMaxDuration}
              onToggleExcludeWindow={() =>
                setSettings((s) => ({ ...s, excludeRecorderWindow: !s.excludeRecorderWindow }))
              }
              historyCount={recordings.length}
            />

            <HistoryPanel
              items={recordings}
              loading={historyLoading}
              lang={settings.language}
              compact
              onPlay={setPlayingItem}
              onEdit={handleEditRecording}
              onDownload={handleDownloadRecording}
              onDelete={handleDeleteRecording}
              onCreateSample={handleCreateSample}
              creatingSample={creatingSample}
            />
          </>
        )}

        {view === 'editor' && (
          <VideoEditor
            recording={editingItem || recordings[0] || null}
            settings={settings}
            onGoToHistory={() => setView('history')}
            onCreateSample={handleCreateSample}
            creatingSample={creatingSample}
            onSavedCopy={(copy) => setRecordings((prev) => [copy, ...prev])}
            onNotify={notify}
          />
        )}

        {view === 'history' && (
          <HistoryPanel
            items={recordings}
            loading={historyLoading}
            lang={settings.language}
            onPlay={setPlayingItem}
            onEdit={handleEditRecording}
            onDownload={handleDownloadRecording}
            onDelete={handleDeleteRecording}
            onCreateSample={handleCreateSample}
            creatingSample={creatingSample}
          />
        )}

        {view === 'settings' && (
          <SettingsView
            settings={settings}
            onChange={setSettings}
            webcamConfig={webcamConfig}
            onChangeWebcamConfig={setWebcamConfig}
            onOpenWebcamStudio={() => setWebcamStudioOpen(true)}
            cameras={cameras}
            mics={mics}
            micLevel={micLevel}
            onNotify={notify}
          />
        )}
      </main>

      {/* Compact Draggable Floating Recording Bar */}
      <FloatingBar
        visible={showFloating}
        onClosePreview={() => setFloatingPreviewOpen(false)}
        lang={settings.language}
        status={recordingStatus}
        elapsedSeconds={elapsedSeconds}
        estimatedBytes={estimatedBytes}
        webcamEnabled={webcamConfig.enabled}
        onToggleWebcam={() => handleToggleWebcam(!webcamConfig.enabled)}
        systemSoundEnabled={systemSoundEnabled}
        onToggleSystemSound={() => setSystemSoundEnabled((v) => !v)}
        micEnabled={micEnabled}
        onToggleMic={() => setMicEnabled((v) => !v)}
        excludeWindow={settings.excludeRecorderWindow}
        onToggleExcludeWindow={() =>
          setSettings((s) => ({ ...s, excludeRecorderWindow: !s.excludeRecorderWindow }))
        }
        onPauseResume={pauseResume}
        onStop={stopRecording}
        onStart={handleStartClick}
        onScreenshot={handleTakeScreenshot}
        onOpenSettings={() => setView('settings')}
      />

      {/* Modals */}
      <CustomRegionModal
        open={regionModalOpen}
        onClose={() => setRegionModalOpen(false)}
        region={region}
        onApply={setRegion}
        screenWidth={typeof window !== 'undefined' ? window.screen.width || 1920 : 1920}
        screenHeight={typeof window !== 'undefined' ? window.screen.height || 1080 : 1080}
        lang={settings.language}
      />

      <WebcamStudioModal
        open={webcamStudioOpen}
        onClose={() => setWebcamStudioOpen(false)}
        config={webcamConfig}
        onChange={setWebcamConfig}
        stream={webcamStream}
        lang={settings.language}
        onEnableCamera={() => handleToggleWebcam(true)}
      />

      <PlaybackModal
        item={playingItem}
        onClose={() => setPlayingItem(null)}
        onEdit={handleEditRecording}
        onDownload={handleDownloadRecording}
        lang={settings.language}
      />

      <DesktopSourcePickerModal
        open={desktopPickerOpen}
        onClose={() => setDesktopPickerOpen(false)}
        initialTab={
          selectedDisplay === 'window' || selectedDisplay === 'tab'
            ? 'window'
            : selectedDisplay === 'display-1' || selectedDisplay === 'display-2'
            ? 'screen'
            : 'all'
        }
        lang={settings.language}
        onSelect={(src) => {
          desktopSourceIdRef.current = src.id;
          setDesktopPickerOpen(false);
          // Start real capture immediately on selection click (countdown runs AFTER stream is secured!)
          runRealCapture(src.id);
        }}
      />

      <ProjectExportModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        settings={settings}
        onNotify={notify}
      />

      {/* Subtle transient notification toast */}
      {toast && (
        <div
          role="status"
          className="fixed right-4 bottom-5 z-50 max-w-sm rounded-xl border border-[var(--nova-accent)]/40 bg-[#0A1116]/95 px-4 py-2.5 text-xs font-medium text-white shadow-2xl backdrop-blur-md"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
