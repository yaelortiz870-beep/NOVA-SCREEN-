import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileArchive, Terminal, X } from 'lucide-react';
import { getCopy } from '../i18n';
import { downloadNovaIconSvg, downloadProjectBundleZip } from '../lib/projectZip';
import type { AppSettings } from '../types';
import { NovaLogo } from './NovaLogo';

interface ProjectExportModalProps {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  onNotify: (msg: string) => void;
}

export function ProjectExportModal({ open, onClose, settings, onNotify }: ProjectExportModalProps) {
  const t = getCopy(settings.language);
  const isEs = settings.language === 'es';
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const handleFallbackDynamicZip = async () => {
    setBusy(true);
    try {
      await downloadProjectBundleZip(settings);
      onNotify(
        isEs
          ? 'ZIP generado con tu configuración actual.'
          : 'ZIP generated with your current configuration.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[var(--nova-border-strong)] bg-[var(--nova-surface)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--nova-border)] px-5 py-4">
          <div className="flex items-center gap-3">
            <NovaLogo size={36} />
            <div>
              <h2 className="text-base font-semibold text-[var(--nova-text)]">
                {isEs ? 'Estado real y descargas (Windows)' : 'Build Status & Downloads (Windows)'}
              </h2>
              <p className="text-xs text-[var(--nova-text-muted)]">
                {isEs
                  ? 'Sin NPX, progreso real en build-windows.log, validación PE del .EXE y protección contra pantalla negra.'
                  : 'Zero NPX, live progress in build-windows.log, EXE PE verification, and black-screen protection.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--nova-text-muted)] hover:bg-[var(--nova-panel)] hover:text-[var(--nova-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {/* Primary Direct ZIP Download Card */}
          <div className="rounded-xl border border-[var(--nova-accent)]/40 bg-[var(--nova-panel)] p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--nova-text)]">
                  <FileArchive className="h-4 w-4 text-[var(--nova-accent)]" />
                  <span>NOVA-SCREEN-Windows-Complete.zip</span>
                </div>
                <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-[var(--nova-text-muted)]">
                  <span className="inline-flex items-center gap-1 text-[var(--nova-accent)]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {isEs ? 'Listo y verificado' : 'Ready & verified'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {isEs
                      ? 'Incluye src/, dist/, electron/, .ICO/.PNG/.SVG, build-windows.bat y GitHub Actions'
                      : 'Includes src/, dist/, electron/, .ICO/.PNG/.SVG, build-windows.bat & GitHub Actions'}
                  </span>
                </p>
              </div>
              <a
                href="./downloads/NOVA-SCREEN-Windows-Complete.zip"
                download="NOVA-SCREEN-Windows-Complete.zip"
                onClick={() =>
                  onNotify(
                    isEs
                      ? 'Iniciando descarga de NOVA-SCREEN-Windows-Complete.zip'
                      : 'Downloading NOVA-SCREEN-Windows-Complete.zip'
                  )
                }
                className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--nova-accent)] px-4 py-2.5 text-xs font-semibold text-[var(--nova-accent-ink)] transition-opacity hover:opacity-90 whitespace-nowrap"
              >
                <Download className="h-4 w-4" />
                {isEs ? 'Descargar ZIP' : 'Download ZIP'}
              </a>
            </div>
          </div>

          {/* Real Honest EXE Build Status Card */}
          <div className="rounded-xl border border-amber-400/35 bg-[var(--nova-panel)]/70 p-4">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div className="space-y-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold text-[var(--nova-text)]">
                    {isEs
                      ? 'NOVA SCREEN Setup.exe y Portable.exe — Pendientes de compilar en Windows'
                      : 'NOVA SCREEN Setup.exe & Portable.exe — Pending Windows build'}
                  </p>
                </div>
                <p className="leading-relaxed text-[var(--nova-text-muted)]">
                  {isEs
                    ? 'Este servidor ejecuta Linux sin Wine ni NSIS, por lo que no puede generar ni probar ejecutables .EXE de Windows aquí. El proyecto ya incluye las correcciones contra cierre inmediato, FFmpeg/FFprobe integrados (sin instalaciones externas), icono oficial fuera de app.asar y ambos objetivos (Setup.exe + Portable.exe).'
                    : 'This server runs Linux without Wine or NSIS, so it cannot build or test Windows .EXE binaries here. The project now includes instant-close crash hardening, bundled FFmpeg/FFprobe, externalized official icons, and both Setup.exe and Portable.exe targets.'}
                </p>
                <div className="space-y-1.5 rounded-lg border border-[var(--nova-border)] bg-[var(--nova-surface)] px-3 py-2.5 text-[11px] text-[var(--nova-text-muted)]">
                  <div className="flex items-start gap-2">
                    <Terminal className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--nova-accent)]" />
                    <span>
                      <strong className="text-[var(--nova-text)]">
                        {isEs ? 'Opción 1 (GitHub Actions windows-latest):' : 'Option 1 (GitHub Actions windows-latest):'}
                      </strong>{' '}
                      {isEs
                        ? 'Ejecuta "Build Windows Installer (NOVA SCREEN Setup.exe + Portable.exe)" para obtener ambos .EXE con ffmpeg.exe y ffprobe.exe incluidos y verificados.'
                        : 'Run "Build Windows Installer (NOVA SCREEN Setup.exe + Portable.exe)" to produce both verified EXEs with bundled ffmpeg.exe and ffprobe.exe.'}
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <Terminal className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--nova-accent-alt)]" />
                    <span>
                      <strong className="text-[var(--nova-text)]">
                        {isEs ? 'Opción 2 (Windows local):' : 'Option 2 (Local Windows):'}
                      </strong>{' '}
                      {isEs
                        ? 'Extrae el ZIP y ejecuta build-windows.bat. Muestra pasos [1/6]–[6/6] en vivo, guarda build-windows.log y valida tamaño y cabecera PE MZ de Setup.exe y Portable.exe.'
                        : 'Extract the ZIP and run build-windows.bat. Shows steps [1/6]–[6/6] live, writes build-windows.log, and validates PE MZ headers for both Setup.exe and Portable.exe.'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={handleFallbackDynamicZip}
              disabled={busy}
              className="cursor-pointer rounded-lg border border-[var(--nova-border)] px-3 py-2 text-xs font-medium text-[var(--nova-text-muted)] hover:border-[var(--nova-border-strong)] hover:text-[var(--nova-text)] disabled:opacity-50"
            >
              {busy
                ? t.exportModal.generating
                : isEs
                ? 'Incluir ajustes actuales en ZIP nuevo'
                : 'Generate ZIP with current settings'}
            </button>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href="./assets/nova-screen-icon.ico"
                download="nova-screen-icon.ico"
                onClick={() => onNotify('nova-screen-icon.ico')}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--nova-border-strong)] bg-[var(--nova-panel)] px-3 py-2 text-xs font-medium text-[var(--nova-text)] hover:border-[var(--nova-accent)]"
              >
                <Download className="h-3.5 w-3.5" />
                {isEs ? 'Icono .ICO' : '.ICO Icon'}
              </a>
              <button
                type="button"
                onClick={() => {
                  downloadNovaIconSvg();
                  onNotify('nova-screen-icon.svg');
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--nova-border-strong)] bg-[var(--nova-panel)] px-3 py-2 text-xs font-medium text-[var(--nova-text)] hover:border-[var(--nova-accent)]"
              >
                <Download className="h-3.5 w-3.5" />
                {t.exportModal.iconBtn}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
