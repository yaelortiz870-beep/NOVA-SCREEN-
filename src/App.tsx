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
import { WebcamFloatingOverlay } from './components/WebcamFloatingOverlay';
import { WebcamStudioModal } from './components/WebcamStudioModal';
import { getCopy } from './i18n';
import { compositeWebcamFrame, ensurePersonSegmenter, loadSafeBgImage } from './lib/personSegmenter';
import {
  captureVideoThumbnail,
  drawWebcamOverlay,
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
  const [editingItem, setEditingItem] = useState<RecordingItem | null>(null);
  const [playingItem, setPlayingItem] = useState<RecordingItem | null>(null);
  const [isResultPreview, setIsResultPreview] = useState(false);

  const [regionModalOpen, setRegionModalOpen] = useState(false);
  const [webcamStudioOpen, setWebcamStudioOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [desktopPickerOpen, setDesktopPickerOpen] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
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
  const webcamConfigRef = useRef(webcamConfig);
  const webcamStreamRef = useRef<MediaStream | null>(webcamStream);
  const customWebcamPosRef = useRef<{ nx: number; ny: number } | null>(null);
  const [compactBarExpanded, setCompactBarExpanded] = useState(false);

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

  // Automatically fit Electron window height between compact recorder deck and expanded views / modals
  useEffect(() => {
    const needTall = view !== 'recorder' || Boolean(playingItem);
    window.novaDesktop?.resizeForView?.(needTall ? 'history' : 'recorder').catch(() => {});
  }, [view, playingItem]);

  // Keep live refs synced so mid-recording webcam toggle, resize, and drag burn straight into the recorded video
  useEffect(() => {
    webcamConfigRef.current = webcamConfig;
    persistWebcamConfig(webcamConfig);
  }, [webcamConfig]);

  useEffect(() => {
    webcamStreamRef.current = webcamStream;
  }, [webcamStream]);

  // Auto-collapse into compact floating bar when recording starts & auto-restore main panel when stopped
  const isActivelyRecording = recordingStatus === 'recording' || recordingStatus === 'paused';
  useEffect(() => {
    if (isActivelyRecording) {
      setCompactBarExpanded(false);
    } else {
      setCompactBarExpanded(false);
    }
    if (window.novaDesktop?.setMiniMode) {
      const wantMini = isActivelyRecording && settings.showFloatingBar;
      window.novaDesktop.setMiniMode(wantMini).catch(() => {});
    }
  }, [isActivelyRecording, settings.showFloatingBar]);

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
      recorder.onerror = (event) => {
        const mediaError = (event as Event & { error?: DOMException }).error;
        stopTracksCleanup();
        recorderRef.current = null;
        setRecordingStatus('idle');
        notify(isEs
          ? `Error de MediaRecorder: ${mediaError?.message || 'no se pudo completar la grabación.'}`
          : `MediaRecorder error: ${mediaError?.message || 'recording could not be completed.'}`);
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
        if (blob.size === 0) {
          recorderRef.current = null;
          setRecordingStatus('idle');
          notify(isEs ? 'La grabación terminó sin datos. No se creó ningún vídeo.' : 'Recording ended without data. No video was created.');
          return;
        }

        const thumb = recordMode === 'audio' ? '' : await captureVideoThumbnail(blob);
        const stamp = new Intl.DateTimeFormat(isEs ? 'es-ES' : 'en-US', {
          day: '2-digit',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        }).format(new Date());

        const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
        let diskPath: string | undefined;
        let diskSaveError = '';
        if (window.novaDesktop) {
          try {
            const arrBuf = await blob.arrayBuffer();
            const saved = await window.novaDesktop.saveRecording({
              buffer: arrBuf,
              filename: safeFileName(`${titlePrefix}_${Date.now()}`, ext),
              folder: settings.saveFolder,
              format: settings.format,
            });
            diskPath = saved.fullPath;
          } catch (saveErr) {
            diskSaveError = saveErr instanceof Error ? saveErr.message : String(saveErr || 'Error desconocido');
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
        setPlayingItem(meta);
        setIsResultPreview(true);
        if (diskPath) {
          notify(isEs ? `Vídeo guardado en ${diskPath}` : `Video saved to ${diskPath}`);
        } else if (window.novaDesktop) {
          notify(isEs
            ? `El vídeo quedó en el historial interno, pero NO se pudo guardar en la carpeta de Windows. ${diskSaveError}`
            : `Video remains in app history, but could NOT be saved to the Windows folder. ${diskSaveError}`);
        } else {
          notify(isEs ? `Grabación guardada en el historial (${picked.formatLabel}).` : `Recording saved to app history (${picked.formatLabel}).`);
        }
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

        // Always composite onto canvas when custom region OR webcam recording integration is enabled
        // so turning webcam ON/OFF, resizing (P/M/G), or moving it mid-recording updates the final video!
        const needComposite = areaMode === 'custom' || webcamConfigRef.current.includeInRecording;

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
          let attachedCamStream: MediaStream | null = null;
          let bgImg: HTMLImageElement | null = null;
          let lastBgUrl = '';
          let camScratch: HTMLCanvasElement | null = null;
          let liveSegmenter: Awaited<ReturnType<typeof ensurePersonSegmenter>> = null;
          let segmenterLoading = false;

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

            const curCfg = webcamConfigRef.current;
            const curCamStream = webcamStreamRef.current;
            if (curCfg.enabled && curCfg.includeInRecording && curCamStream) {
              if (!camVid) {
                camVid = document.createElement('video');
                camVid.muted = true;
                camVid.playsInline = true;
              }
              if (attachedCamStream !== curCamStream) {
                attachedCamStream = curCamStream;
                camVid.srcObject = curCamStream;
                camVid.play().catch(() => {});
              }
              if (!curCfg.bgImageUrl) {
                bgImg = null;
                lastBgUrl = '';
              } else if (curCfg.bgImageUrl !== lastBgUrl) {
                lastBgUrl = curCfg.bgImageUrl;
                bgImg = loadSafeBgImage(curCfg.bgImageUrl);
              }
              if (curCfg.bgMode !== 'none') {
                if (!camScratch) {
                  camScratch = document.createElement('canvas');
                }
                const cw = 320;
                const ch =
                  camVid.videoWidth > 0 && camVid.videoHeight > 0
                    ? Math.max(180, Math.round((camVid.videoHeight / camVid.videoWidth) * cw))
                    : 240;
                if (camScratch.width !== cw || camScratch.height !== ch) {
                  camScratch.width = cw;
                  camScratch.height = ch;
                }
                if (curCfg.segmentationMethod === 'silhouette' && !liveSegmenter && !segmenterLoading) {
                  segmenterLoading = true;
                  ensurePersonSegmenter()
                    .then((seg) => {
                      liveSegmenter = seg;
                      if (!seg) segmenterLoading = false;
                    })
                    .catch(() => {
                      segmenterLoading = false;
                    });
                }
                compositeWebcamFrame(camScratch, camVid, curCfg, bgImg, liveSegmenter, ts);
                drawWebcamOverlay(
                  ctx,
                  camVid,
                  outW,
                  outH,
                  curCfg,
                  bgImg,
                  camScratch,
                  customWebcamPosRef.current
                );
              } else {
                drawWebcamOverlay(
                  ctx,
                  camVid,
                  outW,
                  outH,
                  curCfg,
                  bgImg,
                  null,
                  customWebcamPosRef.current
                );
              }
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
      let micCaptureError = '';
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
          if (micTracks.length === 0) micCaptureError = isEs ? 'Windows no entregó una pista de micrófono.' : 'Windows did not provide a microphone track.';
        } catch (micErr) {
          micCaptureError = micErr instanceof Error ? micErr.message : (isEs ? 'No se pudo acceder al micrófono.' : 'Could not access the microphone.');
        }
      }

      if (recordMode === 'video' && systemSoundEnabled && screenAudioTracks.length === 0) {
        notify(isEs
          ? 'Aviso: no se recibió audio del sistema. El vídeo continuará sin ese audio.'
          : 'Warning: system audio was not received. Video will continue without system audio.');
      }
      if (micCaptureError) {
        notify(isEs ? `Aviso del micrófono: ${micCaptureError}` : `Microphone warning: ${micCaptureError}`);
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

  const handleTakeScreenshot = useCallback(async () => {
    const filename = `NOVA_SCREEN_captura_${Date.now()}.png`;
    const savePngCanvas = async (canvas: HTMLCanvasElement) => {
      if (window.novaDesktop?.saveScreenshot) {
        const dataUrl = canvas.toDataURL('image/png');
        const saved = await window.novaDesktop.saveScreenshot({
          dataUrl,
          filename,
          folder: settings.saveFolder,
        });
        notify(
          isEs ? `Captura guardada en ${saved.fullPath}` : `Screenshot saved to ${saved.fullPath}`
        );
        return;
      }
      canvas.toBlob((blob) => {
        if (blob) {
          triggerDownload(blob, filename);
          notify(isEs ? 'Captura PNG guardada.' : 'PNG snapshot saved.');
        }
      }, 'image/png');
    };

    const drawVideoFrameAndSave = async (stream: MediaStream, stopAfter: boolean) => {
      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      await video.play();
      // Wait one paint frame so videoWidth/videoHeight are populated reliably
      await new Promise((r) => window.setTimeout(r, 120));
      const srcW = video.videoWidth || 1280;
      const srcH = video.videoHeight || 720;
      const canvas = document.createElement('canvas');
      if (areaMode === 'custom') {
        const w = Math.min(srcW, region.width);
        const h = Math.min(srcH, region.height);
        const sx = Math.min(region.x, Math.max(0, srcW - w));
        const sy = Math.min(region.y, Math.max(0, srcH - h));
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d')?.drawImage(video, sx, sy, w, h, 0, 0, w, h);
      } else {
        canvas.width = srcW;
        canvas.height = srcH;
        canvas.getContext('2d')?.drawImage(video, 0, 0, srcW, srcH);
      }
      await savePngCanvas(canvas);
      if (stopAfter) {
        stream.getTracks().forEach((tr) => tr.stop());
      }
    };

    try {
      // 1) If already capturing screen or webcam, snapshot the live frame immediately
      if (displayStreamRef.current) {
        await drawVideoFrameAndSave(displayStreamRef.current, false);
        return;
      }
      if (recordMode === 'webcam' && webcamStream) {
        await drawVideoFrameAndSave(webcamStream, false);
        return;
      }

      // 2) Otherwise capture a real single still screen frame (never starts a video recording)
      if (navigator.mediaDevices?.getDisplayMedia) {
        const tempStream = await navigator.mediaDevices.getDisplayMedia({
          video: {
            displaySurface:
              selectedDisplay === 'window'
                ? 'window'
                : selectedDisplay === 'tab'
                ? 'browser'
                : 'monitor',
          } as MediaTrackConstraints,
          audio: false,
        });
        await drawVideoFrameAndSave(tempStream, true);
        return;
      }

      notify(
        isEs
          ? 'No se pudo acceder a la pantalla para tomar la captura.'
          : 'Unable to access screen for screenshot.'
      );
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'AbortError') {
        notify(
          isEs
            ? 'Captura de imagen cancelada o bloqueada por permisos.'
            : 'Screenshot cancelled or blocked by permissions.'
        );
      } else {
        notify(isEs ? 'Error al capturar la pantalla.' : 'Failed to capture screenshot.');
      }
    }
  }, [areaMode, isEs, notify, recordMode, region.height, region.width, region.x, region.y, selectedDisplay, settings.saveFolder, webcamStream]);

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

  const handleMinimizeWindow = () => {
    if (window.novaDesktop) {
      window.novaDesktop.minimizeWindow().catch(() => {});
      return;
    }
    setIsMinimized(true);
  };

  const handleToggleMaximizeWindow = () => {
    if (window.novaDesktop) {
      window.novaDesktop.toggleMaximizeWindow().catch(() => {});
      return;
    }
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
      setIsMaximized(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsMaximized(false);
    }
  };

  const handleCloseWindow = () => {
    if (window.novaDesktop) {
      window.novaDesktop.closeWindow().catch(() => {});
      return;
    }
    if (recordingStatus === 'recording' || recordingStatus === 'paused') {
      stopRecording();
    }
    setIsMinimized(true);
    notify(isEs ? 'Ventana minimizada en la vista previa web.' : 'Window minimized in web preview.');
  };

  if (isMinimized && !isDesktopApp) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--nova-bg)] p-4 text-[var(--nova-text)]">
        <button
          type="button"
          onClick={() => setIsMinimized(false)}
          className="flex cursor-pointer items-center gap-3 rounded-2xl border border-[var(--nova-border-strong)] bg-[var(--nova-surface)] px-5 py-3 shadow-2xl transition-colors hover:border-[var(--nova-accent)]"
        >
          <NovaLogo size={26} />
          <span className="text-sm font-bold tracking-tight">NOVA SCREEN</span>
          <span className="rounded-md bg-[var(--nova-accent)]/15 px-2 py-0.5 text-[11px] font-semibold text-[var(--nova-accent)]">
            {isEs ? 'Restaurar' : 'Restore'}
          </span>
        </button>
      </div>
    );
  }

  return (
    <div
      className={`min-h-screen bg-[var(--nova-bg)] text-[var(--nova-text)] transition-colors duration-200 ${
        view === 'recorder'
          ? isDesktopApp
            ? 'flex items-center justify-center p-0'
            : 'flex items-center justify-center px-3 py-4 sm:px-6'
          : ''
      }`}
    >
      {/* Show slim top header ONLY inside Editor / Grabaciones / Configuración views */}
      {view !== 'recorder' && (
        <header className="desktop-drag sticky top-0 z-30 border-b border-[var(--nova-border)] bg-[var(--nova-surface)]/95 backdrop-blur-md">
          <div className="mx-auto flex h-12 max-w-6xl items-center justify-between gap-4 px-4">
            <button
              type="button"
              onClick={() => setView('recorder')}
              className="desktop-no-drag flex cursor-pointer items-center gap-2 whitespace-nowrap shrink-0"
            >
              <NovaLogo size={24} />
              <span className="text-sm font-bold tracking-tight text-[var(--nova-text)]">
                NOVA SCREEN
              </span>
            </button>

            <nav className="desktop-no-drag flex items-center gap-1 rounded-lg border border-[var(--nova-border-strong)] bg-[var(--nova-panel)]/85 p-0.5">
              {navItems.map((nav) => (
                <button
                  key={nav.id}
                  type="button"
                  onClick={() => setView(nav.id)}
                  className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    view === nav.id
                      ? 'bg-[var(--nova-accent)]/15 text-[var(--nova-accent)] ring-1 ring-inset ring-[var(--nova-accent)]/40'
                      : 'text-[var(--nova-text-muted)] hover:bg-[var(--nova-surface)] hover:text-[var(--nova-text)]'
                  }`}
                >
                  {nav.label}
                </button>
              ))}
            </nav>

            <div className="desktop-no-drag flex items-center gap-2 shrink-0">
              {!isDesktopApp && (
                <button
                  type="button"
                  onClick={() => setExportModalOpen(true)}
                  className="hidden cursor-pointer rounded-lg border border-[var(--nova-border-strong)] bg-[var(--nova-panel)] px-3 py-1.5 text-xs font-semibold text-[var(--nova-text)] transition-colors hover:border-[var(--nova-accent)] whitespace-nowrap sm:inline-flex"
                >
                  {t.nav.project}
                </button>
              )}
              <div className="flex items-center overflow-hidden rounded-lg border border-[var(--nova-border)] bg-[var(--nova-panel)]/70">
                <button
                  type="button"
                  onClick={handleMinimizeWindow}
                  title={isEs ? 'Minimizar' : 'Minimize'}
                  aria-label={isEs ? 'Minimizar' : 'Minimize'}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center text-[var(--nova-text-muted)] transition-colors hover:bg-[var(--nova-surface)] hover:text-[var(--nova-text)]"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleToggleMaximizeWindow}
                  title={isMaximized ? (isEs ? 'Restaurar' : 'Restore') : isEs ? 'Maximizar' : 'Maximize'}
                  aria-label={isMaximized ? (isEs ? 'Restaurar' : 'Restore') : isEs ? 'Maximizar' : 'Maximize'}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center text-[var(--nova-text-muted)] transition-colors hover:bg-[var(--nova-surface)] hover:text-[var(--nova-text)]"
                >
                  {isMaximized ? <Copy className="h-3 w-3" /> : <Square className="h-3 w-3" />}
                </button>
                <button
                  type="button"
                  onClick={handleCloseWindow}
                  title={isEs ? 'Cerrar' : 'Close'}
                  aria-label={isEs ? 'Cerrar' : 'Close'}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center text-[var(--nova-text-muted)] transition-colors hover:bg-red-500 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </header>
      )}

      {/* Main Content Container (auto-collapses into compact floating bar while recording) */}
      <main
        className={
          isActivelyRecording && settings.showFloatingBar && !compactBarExpanded
            ? 'hidden'
            : view === 'recorder'
            ? isDesktopApp
              ? 'w-full'
              : 'w-full max-w-[1140px]'
            : 'mx-auto max-w-6xl space-y-6 px-4 py-6 pb-20 sm:px-6'
        }
      >
        {view === 'recorder' && (
          <RecorderDeck
            settings={settings}
            activeView={view}
            onNavigate={setView}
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
            onPauseResume={pauseResume}
            onStopRecording={stopRecording}
            onTakeScreenshot={handleTakeScreenshot}
            onToggleFloatingPreview={() => setFloatingPreviewOpen((v) => !v)}
            onOpenSettings={() => setView('settings')}
            onOpenHistory={() => setView('history')}
            onCycleMaxDuration={handleCycleMaxDuration}
            onToggleExcludeWindow={() =>
              setSettings((s) => ({ ...s, excludeRecorderWindow: !s.excludeRecorderWindow }))
            }
            historyCount={recordings.length}
            isMaximized={isMaximized}
            onMinimizeWindow={handleMinimizeWindow}
            onToggleMaximizeWindow={handleToggleMaximizeWindow}
            onCloseWindow={handleCloseWindow}
          />
        )}

        {view === 'editor' && (
          <VideoEditor
            recording={editingItem || recordings[0] || null}
            settings={settings}
            onGoToHistory={() => setView('history')}
            onSavedCopy={(copy) => setRecordings((prev) => [copy, ...prev])}
            onNotify={notify}
          />
        )}

        {view === 'history' && (
          <HistoryPanel
            items={recordings}
            loading={historyLoading}
            lang={settings.language}
            onPlay={(item) => {
              setIsResultPreview(false);
              setPlayingItem(item);
            }}
            onEdit={handleEditRecording}
            onDownload={handleDownloadRecording}
            onDelete={handleDeleteRecording}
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

      {/* Electron Desktop Mini Window: show ONLY the sleek compact bar while recording */}
      {isDesktopApp && isActivelyRecording && settings.showFloatingBar && !compactBarExpanded ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#06090C] p-1.5">
          <FloatingBar
            visible
            embedded
            lang={settings.language}
            status={recordingStatus}
            elapsedSeconds={elapsedSeconds}
            estimatedBytes={estimatedBytes}
            webcamEnabled={webcamConfig.enabled}
            webcamSize={webcamConfig.size}
            onChangeWebcamSize={(size) => setWebcamConfig((prev) => ({ ...prev, size }))}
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
            onOpenSettings={() => {
              setCompactBarExpanded(true);
              window.novaDesktop?.setMiniMode(false).catch(() => {});
              setView('settings');
            }}
            onExpandMain={() => {
              setCompactBarExpanded(true);
              window.novaDesktop?.setMiniMode(false).catch(() => {});
            }}
          />
        </div>
      ) : (
        <>
          {/* Compact Draggable Floating Recording Bar (auto-appears on REC in browser preview!) */}
          <FloatingBar
            visible={showFloating}
            onClosePreview={() => setFloatingPreviewOpen(false)}
            lang={settings.language}
            status={recordingStatus}
            elapsedSeconds={elapsedSeconds}
            estimatedBytes={estimatedBytes}
            webcamEnabled={webcamConfig.enabled}
            webcamSize={webcamConfig.size}
            onChangeWebcamSize={(size) => setWebcamConfig((prev) => ({ ...prev, size }))}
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
            onExpandMain={() => setCompactBarExpanded(true)}
          />

          {/* Live Movable & Resizable Webcam Bubble synced with the recorded video overlay */}
          <WebcamFloatingOverlay
            visible={isActivelyRecording && webcamConfig.enabled && Boolean(webcamStream)}
            stream={webcamStream}
            config={webcamConfig}
            lang={settings.language}
            onChangeSize={(size) => setWebcamConfig((prev) => ({ ...prev, size }))}
            onChangePosition={(pos) => {
              customWebcamPosRef.current = pos;
            }}
            onHide={() => handleToggleWebcam(false)}
          />
        </>
      )}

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
        onClose={() => {
          setPlayingItem(null);
          setIsResultPreview(false);
        }}
        onEdit={handleEditRecording}
        onDownload={handleDownloadRecording}
        onRecordAgain={() => {
          setView('recorder');
          setPlayingItem(null);
          setIsResultPreview(false);
        }}
        isResultPreview={isResultPreview}
        isDesktop={isDesktopApp}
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
