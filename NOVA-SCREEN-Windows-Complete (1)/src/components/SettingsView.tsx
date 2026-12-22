import { useState } from 'react';
import { Camera, FolderOpen, Mic, Play, RotateCcw, Square } from 'lucide-react';
import { getCopy } from '../i18n';
import { isNativeMp4Supported } from '../lib/recorder';
import {
  DEFAULT_SETTINGS,
  RESOLUTION_MAP,
  type AccentMode,
  type AppSettings,
  type DeviceOption,
  type ThemeMode,
  type VideoQuality,
  type WebcamConfig,
} from '../types';
import { ToggleSwitch } from './ToggleSwitch';

interface SettingsViewProps {
  settings: AppSettings;
  onChange: (next: AppSettings) => void;
  webcamConfig: WebcamConfig;
  onChangeWebcamConfig: (next: WebcamConfig) => void;
  onOpenWebcamStudio: () => void;
  cameras: DeviceOption[];
  mics: DeviceOption[];
  micLevel: number;
  onNotify: (msg: string) => void;
}

export function SettingsView({
  settings,
  onChange,
  webcamConfig,
  onChangeWebcamConfig,
  onOpenWebcamStudio,
  cameras,
  mics,
  micLevel,
  onNotify,
}: SettingsViewProps) {
  const t = getCopy(settings.language);
  const isEs = settings.language === 'es';
  const mp4Ok = isNativeMp4Supported();

  const [testingMic, setTestingMic] = useState(false);
  const [testAudioUrl, setTestAudioUrl] = useState<string | null>(null);

  const update = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  const handleChooseFolder = async () => {
    // Real native Windows Explorer dialog inside Electron desktop app!
    if (window.novaDesktop) {
      const picked = await window.novaDesktop.chooseFolder(settings.saveFolder);
      if (picked) {
        update('saveFolder', picked);
        onNotify(`${t.settings.saved}: ${picked}`);
      }
      return;
    }

    const win = window as Window & {
      showDirectoryPicker?: () => Promise<{ name: string }>;
    };
    if (typeof win.showDirectoryPicker === 'function') {
      try {
        const dir = await win.showDirectoryPicker();
        if (dir?.name) {
          update('saveFolder', dir.name);
          onNotify(`${t.settings.saved}: ${dir.name}`);
        }
      } catch {
        // cancelled
      }
    } else {
      onNotify(
        isEs
          ? 'En la app de Windows (.EXE) se abre el selector real de carpetas. En navegador se usa tu carpeta de Descargas.'
          : 'The Windows desktop app opens the native folder dialog. Browsers download to your default folder.'
      );
    }
  };

  // Real 3-second microphone record & playback test
  const handleTestMicrophone = async () => {
    if (testingMic) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      onNotify(isEs ? 'Micrófono no disponible en este entorno.' : 'Microphone unavailable.');
      return;
    }
    setTestingMic(true);
    setTestAudioUrl(null);
    try {
      const constraints: MediaStreamConstraints = {
        audio:
          settings.defaultMicId && settings.defaultMicId !== 'default'
            ? { deviceId: { exact: settings.defaultMicId } }
            : true,
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      const rec = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
        const url = URL.createObjectURL(blob);
        setTestAudioUrl(url);
        setTestingMic(false);
        onNotify(isEs ? 'Prueba grabada. Pulsa reproducir para escucharte.' : 'Test recorded. Press play to listen.');
      };
      rec.start();
      window.setTimeout(() => {
        if (rec.state !== 'inactive') rec.stop();
      }, 3000);
    } catch {
      setTestingMic(false);
      onNotify(isEs ? 'No se pudo grabar la prueba del micrófono.' : 'Could not record microphone test.');
    }
  };

  const themes: { id: ThemeMode; label: string }[] = [
    { id: 'deep', label: t.settings.themeDeep },
    { id: 'graphite', label: t.settings.themeGraphite },
    { id: 'light', label: t.settings.themeLight },
  ];

  const accents: { id: AccentMode; label: string; swatch: string }[] = [
    { id: 'dual', label: t.settings.accentDual, swatch: 'linear-gradient(135deg,#22FF88,#00D4C8)' },
    { id: 'neon', label: t.settings.accentNeon, swatch: '#22FF88' },
    { id: 'turquoise', label: t.settings.accentTurquoise, swatch: '#00D4C8' },
  ];

  const qualities: { id: VideoQuality; label: string }[] = [
    { id: 'compact', label: isEs ? 'Compacta (2.5 Mbps)' : 'Compact (2.5 Mbps)' },
    { id: 'standard', label: isEs ? 'Estándar (4.5 Mbps)' : 'Standard (4.5 Mbps)' },
    { id: 'high', label: isEs ? 'Alta (8 Mbps)' : 'High (8 Mbps)' },
    { id: 'ultra', label: isEs ? 'Máxima (14 Mbps)' : 'Ultra (14 Mbps)' },
  ];

  const levelPct = Math.min(100, Math.round(micLevel * 130));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-[var(--nova-text)]">{t.settings.title}</h2>
          <p className="mt-0.5 text-xs text-[var(--nova-text-muted)]">{t.settings.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            onChange(DEFAULT_SETTINGS);
            onNotify(isEs ? 'Configuración restaurada' : 'Defaults restored');
          }}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--nova-border)] bg-[var(--nova-surface)] px-3 py-1.5 text-xs font-medium text-[var(--nova-text-muted)] hover:border-[var(--nova-border-strong)] hover:text-[var(--nova-text)]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          {t.settings.reset}
        </button>
      </div>

      {/* Main 3 Required Groups: Grabación · Audio · Cámara */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* 1. Grabación */}
        <div className="space-y-4 rounded-2xl border border-[var(--nova-border)] bg-[var(--nova-surface)] p-5">
          <h3 className="text-sm font-semibold text-[var(--nova-text)]">
            {isEs ? 'Grabación' : 'Recording'}
          </h3>

          <div>
            <label className="mb-1.5 block text-xs text-[var(--nova-text-muted)]">
              {t.settings.saveFolder}
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={settings.saveFolder}
                onChange={(e) => update('saveFolder', e.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-[var(--nova-border-strong)] bg-[var(--nova-panel)] px-3 py-2 font-mono-tabular text-xs text-[var(--nova-text)] focus:border-[var(--nova-accent)] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleChooseFolder}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--nova-border-strong)] bg-[var(--nova-panel)] px-3 py-2 text-xs font-medium text-[var(--nova-text)] hover:border-[var(--nova-accent)] whitespace-nowrap"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                {t.settings.chooseFolder}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs text-[var(--nova-text-muted)]">
                {t.settings.resolution}
              </label>
              <select
                value={settings.resolution}
                onChange={(e) => update('resolution', e.target.value as AppSettings['resolution'])}
                className="w-full rounded-lg border border-[var(--nova-border-strong)] bg-[var(--nova-panel)] px-3 py-2 text-xs text-[var(--nova-text)]"
              >
                {(Object.keys(RESOLUTION_MAP) as Array<keyof typeof RESOLUTION_MAP>).map((k) => (
                  <option key={k} value={k}>
                    {RESOLUTION_MAP[k].label}
                  </option>
                ))}
                <option value="custom">{isEs ? 'Personalizada' : 'Custom'}</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs text-[var(--nova-text-muted)]">
                {t.settings.quality}
              </label>
              <select
                value={settings.quality}
                onChange={(e) => update('quality', e.target.value as VideoQuality)}
                className="w-full rounded-lg border border-[var(--nova-border-strong)] bg-[var(--nova-panel)] px-3 py-2 text-xs text-[var(--nova-text)]"
              >
                {qualities.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs text-[var(--nova-text-muted)]">
                {t.settings.format}
              </label>
              <select
                value={settings.format}
                onChange={(e) => update('format', e.target.value as AppSettings['format'])}
                className="w-full rounded-lg border border-[var(--nova-border-strong)] bg-[var(--nova-panel)] px-3 py-2 text-xs text-[var(--nova-text)]"
              >
                <option value="mp4">MP4 {mp4Ok ? '(nativo)' : '(auto → WebM)'}</option>
                <option value="webm">WebM (VP9)</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs text-[var(--nova-text-muted)]">
                {t.settings.fps}
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {([30, 60] as const).map((fpsVal) => (
                  <button
                    key={fpsVal}
                    type="button"
                    onClick={() => update('fps', fpsVal)}
                    className={`cursor-pointer rounded-lg border py-2 font-mono-tabular text-xs font-semibold transition-colors ${
                      settings.fps === fpsVal
                        ? 'border-[var(--nova-accent)] bg-[var(--nova-accent)] text-[var(--nova-accent-ink)]'
                        : 'border-[var(--nova-border)] bg-[var(--nova-panel)] text-[var(--nova-text-muted)] hover:text-[var(--nova-text)]'
                    }`}
                  >
                    {fpsVal} FPS
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-2.5 border-t border-[var(--nova-border)] pt-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-[var(--nova-text)]">{t.settings.countdown}</span>
              <div className="flex gap-1">
                {([0, 3, 5] as const).map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => update('countdownSeconds', sec)}
                    className={`cursor-pointer rounded-md border px-2.5 py-1 font-mono-tabular text-xs font-medium ${
                      settings.countdownSeconds === sec
                        ? 'border-[var(--nova-accent)] bg-[var(--nova-accent)] text-[var(--nova-accent-ink)]'
                        : 'border-[var(--nova-border)] bg-[var(--nova-panel)] text-[var(--nova-text-muted)]'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-[var(--nova-text)]">{t.settings.showBar}</span>
              <ToggleSwitch
                checked={settings.showFloatingBar}
                onChange={(v) => update('showFloatingBar', v)}
                label={t.settings.showBar}
              />
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-[var(--nova-text)]">{t.settings.excludeWin}</span>
              <ToggleSwitch
                checked={settings.excludeRecorderWindow}
                onChange={(v) => update('excludeRecorderWindow', v)}
                label={t.settings.excludeWin}
              />
            </div>
          </div>
        </div>

        {/* 2. Audio (with real mic test!) */}
        <div className="space-y-4 rounded-2xl border border-[var(--nova-border)] bg-[var(--nova-surface)] p-5">
          <h3 className="text-sm font-semibold text-[var(--nova-text)]">Audio</h3>

          <div>
            <label className="mb-1.5 block text-xs text-[var(--nova-text-muted)]">
              {t.settings.defaultMic}
            </label>
            <select
              value={settings.defaultMicId}
              onChange={(e) => update('defaultMicId', e.target.value)}
              className="w-full rounded-lg border border-[var(--nova-border-strong)] bg-[var(--nova-panel)] px-3 py-2 text-xs text-[var(--nova-text)]"
            >
              {mics.length === 0 ? (
                <option value="default">{isEs ? 'Predeterminado del sistema' : 'System default'}</option>
              ) : (
                mics.map((m) => (
                  <option key={m.deviceId} value={m.deviceId}>
                    {m.label}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-[var(--nova-text)]">{t.settings.systemDefault}</span>
              <ToggleSwitch
                checked={settings.systemSoundDefault}
                onChange={(v) => update('systemSoundDefault', v)}
                label={t.settings.systemDefault}
              />
            </div>
            <div className="flex items-center gap-3">
              <span className="w-28 text-xs text-[var(--nova-text-muted)]">
                {isEs ? 'Vol. sistema' : 'System vol.'}
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={settings.systemVolumeDefault}
                onChange={(e) => update('systemVolumeDefault', Number(e.target.value))}
                className="nova-slider flex-1"
              />
              <span className="w-9 text-right font-mono-tabular text-xs">{settings.systemVolumeDefault}%</span>
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-xs text-[var(--nova-text)]">{t.settings.micDefault}</span>
              <ToggleSwitch
                checked={settings.micDefault}
                onChange={(v) => update('micDefault', v)}
                label={t.settings.micDefault}
              />
            </div>
            <div className="flex items-center gap-3">
              <span className="w-28 text-xs text-[var(--nova-text-muted)]">
                {isEs ? 'Vol. micrófono' : 'Mic vol.'}
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={settings.micVolumeDefault}
                onChange={(e) => update('micVolumeDefault', Number(e.target.value))}
                className="nova-slider flex-1"
              />
              <span className="w-9 text-right font-mono-tabular text-xs">{settings.micVolumeDefault}%</span>
            </div>
          </div>

          {/* Live Microphone Tester */}
          <div className="space-y-2.5 rounded-xl border border-[var(--nova-border)] bg-[var(--nova-panel)] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--nova-text)]">
                <Mic className="h-3.5 w-3.5 text-[var(--nova-accent-alt)]" />
                {isEs ? 'Probar el micrófono' : 'Test microphone'}
              </span>
              <button
                type="button"
                onClick={handleTestMicrophone}
                disabled={testingMic}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--nova-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--nova-accent-ink)] hover:opacity-90 disabled:opacity-60"
              >
                {testingMic ? <Square className="h-3 w-3 fill-current" /> : <Play className="h-3 w-3 fill-current" />}
                {testingMic
                  ? isEs ? 'Grabando 3s…' : 'Recording 3s…'
                  : isEs ? 'Grabar prueba' : 'Record test'}
              </button>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-black/35">
              <div
                className="h-full rounded-full transition-all duration-75"
                style={{
                  width: `${levelPct}%`,
                  background: 'linear-gradient(90deg, var(--nova-accent), var(--nova-accent-alt))',
                }}
              />
            </div>
            {testAudioUrl && (
              <audio src={testAudioUrl} controls className="mt-1 h-8 w-full" />
            )}
          </div>
        </div>

        {/* 3. Cámara & FONDO DE CÁMARA */}
        <div className="space-y-4 rounded-2xl border border-[var(--nova-border)] bg-[var(--nova-surface)] p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--nova-text)]">
              {isEs ? 'Cámara' : 'Camera'}
            </h3>
            <button
              type="button"
              onClick={onOpenWebcamStudio}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--nova-accent)] bg-[var(--nova-accent)]/12 px-3 py-1.5 text-xs font-semibold text-[var(--nova-text)] hover:bg-[var(--nova-accent)]/20"
            >
              <Camera className="h-3.5 w-3.5 text-[var(--nova-accent)]" />
              {isEs ? 'Abrir FONDO DE CÁMARA' : 'Open CAMERA BACKGROUND'}
            </button>
          </div>

          <div>
            <label className="mb-1.5 block text-xs text-[var(--nova-text-muted)]">
              {t.settings.defaultCam}
            </label>
            <select
              value={settings.defaultCameraId}
              onChange={(e) => {
                update('defaultCameraId', e.target.value);
                onChangeWebcamConfig({ ...webcamConfig, deviceId: e.target.value });
              }}
              className="w-full rounded-lg border border-[var(--nova-border-strong)] bg-[var(--nova-panel)] px-3 py-2 text-xs text-[var(--nova-text)]"
            >
              {cameras.length === 0 ? (
                <option value="default">{isEs ? 'Predeterminada del sistema' : 'System default'}</option>
              ) : (
                cameras.map((c) => (
                  <option key={c.deviceId} value={c.deviceId}>
                    {c.label}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs text-[var(--nova-text-muted)]">
                {t.webcam.shape}
              </label>
              <select
                value={webcamConfig.shape}
                onChange={(e) =>
                  onChangeWebcamConfig({
                    ...webcamConfig,
                    shape: e.target.value as WebcamConfig['shape'],
                  })
                }
                className="w-full rounded-lg border border-[var(--nova-border-strong)] bg-[var(--nova-panel)] px-3 py-2 text-xs text-[var(--nova-text)]"
              >
                <option value="circle">{t.webcam.shapes.circle}</option>
                <option value="rectangle">{t.webcam.shapes.rectangle}</option>
                <option value="rounded">{t.webcam.shapes.rounded}</option>
                <option value="square">{t.webcam.shapes.square}</option>
                <option value="hexagon">{t.webcam.shapes.hexagon}</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs text-[var(--nova-text-muted)]">
                {t.webcam.corner}
              </label>
              <select
                value={webcamConfig.overlayCorner}
                onChange={(e) =>
                  onChangeWebcamConfig({
                    ...webcamConfig,
                    overlayCorner: e.target.value as WebcamConfig['overlayCorner'],
                  })
                }
                className="w-full rounded-lg border border-[var(--nova-border-strong)] bg-[var(--nova-panel)] px-3 py-2 text-xs text-[var(--nova-text)]"
              >
                <option value="bottom-right">{isEs ? 'Abajo derecha' : 'Bottom right'}</option>
                <option value="bottom-left">{isEs ? 'Abajo izquierda' : 'Bottom left'}</option>
                <option value="top-right">{isEs ? 'Arriba derecha' : 'Top right'}</option>
                <option value="top-left">{isEs ? 'Arriba izquierda' : 'Top left'}</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-[var(--nova-border)] pt-3">
            <span className="text-xs text-[var(--nova-text)]">{t.webcam.includeOverlay}</span>
            <ToggleSwitch
              checked={webcamConfig.includeInRecording}
              onChange={(v) => onChangeWebcamConfig({ ...webcamConfig, includeInRecording: v })}
              label={t.webcam.includeOverlay}
            />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs text-[var(--nova-text)]">{t.settings.adToggle}</span>
            <ToggleSwitch
              checked={settings.editorAdAvailable}
              onChange={(v) => update('editorAdAvailable', v)}
              label={t.settings.adToggle}
            />
          </div>
        </div>

        {/* 4. Idioma y apariencia */}
        <div className="space-y-4 rounded-2xl border border-[var(--nova-border)] bg-[var(--nova-surface)] p-5">
          <h3 className="text-sm font-semibold text-[var(--nova-text)]">{t.settings.appearanceSection}</h3>

          <div className="grid grid-cols-2 gap-2">
            {([
              { id: 'es', label: 'Español' },
              { id: 'en', label: 'English' },
            ] as const).map((lng) => (
              <button
                key={lng.id}
                type="button"
                onClick={() => update('language', lng.id)}
                className={`cursor-pointer rounded-lg border py-2 text-xs font-semibold transition-colors ${
                  settings.language === lng.id
                    ? 'border-[var(--nova-accent)] bg-[var(--nova-accent)]/15 text-[var(--nova-text)]'
                    : 'border-[var(--nova-border)] bg-[var(--nova-panel)] text-[var(--nova-text-muted)] hover:text-[var(--nova-text)]'
                }`}
              >
                {lng.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2">
            {themes.map((th) => (
              <button
                key={th.id}
                type="button"
                onClick={() => update('theme', th.id)}
                className={`cursor-pointer rounded-lg border py-2 text-xs font-medium transition-colors ${
                  settings.theme === th.id
                    ? 'border-[var(--nova-accent)] bg-[var(--nova-accent)]/15 text-[var(--nova-text)]'
                    : 'border-[var(--nova-border)] bg-[var(--nova-panel)] text-[var(--nova-text-muted)] hover:text-[var(--nova-text)]'
                }`}
              >
                {th.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            {accents.map((ac) => (
              <button
                key={ac.id}
                type="button"
                onClick={() => update('accent', ac.id)}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                  settings.accent === ac.id
                    ? 'border-[var(--nova-accent)] bg-[var(--nova-accent)]/15 text-[var(--nova-text)]'
                    : 'border-[var(--nova-border)] bg-[var(--nova-panel)] text-[var(--nova-text-muted)] hover:text-[var(--nova-text)]'
                }`}
              >
                <span className="h-3 w-3 rounded-full" style={{ background: ac.swatch }} />
                {ac.label}
              </button>
            ))}
          </div>
        </div>

        {/* Keyboard Shortcuts */}
        <div className="rounded-2xl border border-[var(--nova-border)] bg-[var(--nova-surface)] p-5 lg:col-span-2">
          <h3 className="mb-3 text-sm font-semibold text-[var(--nova-text)]">{t.settings.shortcutsSection}</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {([
              { key: 'startStop', label: isEs ? 'Iniciar / Detener' : 'Start / Stop' },
              { key: 'pauseResume', label: isEs ? 'Pausar / Continuar' : 'Pause / Resume' },
              { key: 'screenshot', label: isEs ? 'Captura PNG' : 'PNG Snapshot' },
              { key: 'toggleMic', label: isEs ? 'Silenciar mic' : 'Toggle mic' },
              { key: 'toggleCamera', label: isEs ? 'Cámara ON/OFF' : 'Toggle camera' },
            ] as const).map((sc) => (
              <div key={sc.key} className="space-y-1">
                <label className="block text-[11px] text-[var(--nova-text-muted)]">{sc.label}</label>
                <input
                  type="text"
                  value={settings.shortcuts[sc.key]}
                  onChange={(e) =>
                    onChange({
                      ...settings,
                      shortcuts: { ...settings.shortcuts, [sc.key]: e.target.value },
                    })
                  }
                  className="w-full rounded-lg border border-[var(--nova-border-strong)] bg-[var(--nova-panel)] px-2.5 py-1.5 font-mono-tabular text-xs font-semibold text-[var(--nova-text)] focus:border-[var(--nova-accent)] focus:outline-none"
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
