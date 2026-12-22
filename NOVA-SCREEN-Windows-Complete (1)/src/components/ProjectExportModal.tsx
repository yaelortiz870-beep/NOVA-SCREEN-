import { useState } from 'react';
import { CheckCircle2, Download, FileArchive, Monitor, Terminal, X } from 'lucide-react';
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
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-[var(--nova-border-strong)] bg-[var(--nova-surface)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--nova-border)] px-5 py-4">
          <div className="flex items-center gap-3">
            <NovaLogo size={36} />
            <div>
              <h2 className="text-base font-semibold text-[var(--nova-text)]">
                {isEs ? 'Descargas de NOVA SCREEN (Windows)' : 'NOVA SCREEN Downloads (Windows)'}
              </h2>
              <p className="text-xs text-[var(--nova-text-muted)]">
                {isEs
                  ? 'Proyecto completo sin NPX, con iconos oficiales .ICO/.PNG/.SVG y configuración de Electron Builder.'
                  : 'Complete npx-free project with official .ICO/.PNG/.SVG icons and Electron Builder config.'}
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
                    {isEs ? 'Sin NPX · Listo para descargar' : 'No NPX · Ready to download'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {isEs
                      ? 'Incluye src/, dist/, electron/, fondos, icono .ICO/.PNG/.SVG y Electron Builder'
                      : 'Includes src/, dist/, electron/, backgrounds, .ICO/.PNG/.SVG icon & Electron Builder'}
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

          {/* Honest Windows EXE Status Card */}
          <div className="rounded-xl border border-[var(--nova-border)] bg-[var(--nova-panel)]/65 p-4">
            <div className="flex items-start gap-2.5">
              <Monitor className="mt-0.5 h-4 w-4 shrink-0 text-[var(--nova-accent-alt)]" />
              <div className="space-y-1.5 text-xs">
                <p className="font-semibold text-[var(--nova-text)]">
                  {isEs
                    ? 'NOVA SCREEN Setup.exe (Instalador independiente sin Node.js)'
                    : 'NOVA SCREEN Setup.exe (Standalone installer, no Node.js required)'}
                </p>
                <p className="leading-relaxed text-[var(--nova-text-muted)]">
                  {isEs
                    ? 'Este entorno ejecuta Linux sin Wine ni NSIS, por lo que no puede compilar un binario ejecutable .EXE de Windows aquí. Ya se eliminó NPX por completo y se integró el icono oficial real (.ico). El instalador final NOVA SCREEN Setup.exe se compila en un servidor Windows real (sin necesitar Node.js en el equipo del usuario final).'
                    : 'This environment runs Linux without Wine/NSIS, so it cannot compile a native Windows .EXE binary here. All NPX calls have been removed and the real official .ico icon is configured. The final NOVA SCREEN Setup.exe compiles on a real Windows runner and requires no Node.js for end users.'}
                </p>
                <div className="flex items-start gap-2 rounded-lg border border-[var(--nova-border)] bg-[var(--nova-surface)] px-3 py-2 text-[11px] text-[var(--nova-text-muted)]">
                  <Terminal className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--nova-accent)]" />
                  <span>
                    {isEs
                      ? 'Sube la carpeta del ZIP a GitHub y ejecuta "Build Windows Installer" (.github/workflows/build-windows.yml) para descargar NOVA SCREEN Setup.exe ya compilado, o ejecuta build-windows.bat una vez en Windows.'
                      : 'Upload the ZIP folder to GitHub and run "Build Windows Installer" (.github/workflows/build-windows.yml) to download NOVA SCREEN Setup.exe, or run build-windows.bat once on Windows.'}
                  </span>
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
