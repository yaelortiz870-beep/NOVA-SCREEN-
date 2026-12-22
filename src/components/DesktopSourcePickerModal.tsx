import { useEffect, useState } from 'react';
import { AppWindow, ExternalLink, LayoutGrid, Monitor, RefreshCw, X } from 'lucide-react';
import type { DesktopCaptureSource } from '../types/electron';
import type { LanguageCode } from '../types';

interface DesktopSourcePickerModalProps {
  open: boolean;
  onClose: () => void;
  onSelect: (source: DesktopCaptureSource) => void;
  initialTab?: 'all' | 'screen' | 'window';
  lang: LanguageCode;
}

export function DesktopSourcePickerModal({
  open,
  onClose,
  onSelect,
  initialTab = 'all',
  lang,
}: DesktopSourcePickerModalProps) {
  const isEs = lang === 'es';
  const [sources, setSources] = useState<DesktopCaptureSource[]>([]);
  const [tab, setTab] = useState<'all' | 'screen' | 'window'>(initialTab);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [browserUrl, setBrowserUrl] = useState('https://www.google.com');

  const loadSources = async () => {
    if (!window.novaDesktop) return;
    setLoading(true);
    setLoadError(null);
    try {
      const list = await window.novaDesktop.getSources();
      setSources(list);
    } catch (err) {
      setSources([]);
      setLoadError(
        err instanceof Error && err.message
          ? err.message
          : isEs
          ? 'Windows no permitió enumerar pantallas o ventanas abiertas.'
          : 'Windows could not enumerate open screens or windows.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      loadSources();
    }
  }, [open, initialTab]);

  if (!open) return null;

  const filtered =
    tab === 'all' ? sources : sources.filter((s) => s.type === tab);

  const screenCount = sources.filter((s) => s.type === 'screen').length;
  const windowCount = sources.filter((s) => s.type === 'window').length;

  const handleOpenBrowser = async () => {
    if (!window.novaDesktop?.openBrowser) return;
    await window.novaDesktop.openBrowser(browserUrl);
    setTab('window');
    // Automatically refresh list after Windows finishes opening the browser window
    window.setTimeout(() => loadSources(), 1400);
    window.setTimeout(() => loadSources(), 3000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[var(--nova-border-strong)] bg-[var(--nova-surface)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--nova-border)] px-5 py-3.5">
          <div>
            <h2 className="text-base font-semibold text-[var(--nova-text)]">
              {isEs ? 'Elegir pantalla o ventana para grabar' : 'Choose screen or window to record'}
            </h2>
            <p className="text-xs text-[var(--nova-text-muted)]">
              {isEs
                ? 'Las ventanas minimizadas no aparecen en Windows; asegúrate de dejar visible el navegador o programa.'
                : 'Minimized windows are hidden by Windows; make sure your browser or app window is restored.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadSources}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--nova-border)] bg-[var(--nova-panel)] px-2.5 text-xs font-medium text-[var(--nova-text-muted)] hover:border-[var(--nova-accent)] hover:text-[var(--nova-text)]"
              title={isEs ? 'Actualizar lista' : 'Refresh list'}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{isEs ? 'Actualizar' : 'Refresh'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--nova-text-muted)] hover:bg-[var(--nova-panel)] hover:text-[var(--nova-text)]"
              aria-label={isEs ? 'Cerrar' : 'Close'}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Filter tabs + Open Browser launcher directly inside picker */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--nova-border)] bg-[var(--nova-panel)]/40 px-5 py-2.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTab('all')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                tab === 'all'
                  ? 'bg-[var(--nova-accent)] text-[var(--nova-accent-ink)]'
                  : 'bg-[var(--nova-surface)] text-[var(--nova-text-muted)] hover:text-[var(--nova-text)]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              {isEs ? `Todas (${sources.length})` : `All (${sources.length})`}
            </button>
            <button
              type="button"
              onClick={() => setTab('screen')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                tab === 'screen'
                  ? 'bg-[var(--nova-accent)] text-[var(--nova-accent-ink)]'
                  : 'bg-[var(--nova-surface)] text-[var(--nova-text-muted)] hover:text-[var(--nova-text)]'
              }`}
            >
              <Monitor className="h-3.5 w-3.5" />
              {isEs ? `Pantallas (${screenCount})` : `Screens (${screenCount})`}
            </button>
            <button
              type="button"
              onClick={() => setTab('window')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                tab === 'window'
                  ? 'bg-[var(--nova-accent)] text-[var(--nova-accent-ink)]'
                  : 'bg-[var(--nova-surface)] text-[var(--nova-text-muted)] hover:text-[var(--nova-text)]'
              }`}
            >
              <AppWindow className="h-3.5 w-3.5" />
              {isEs ? `Ventanas (${windowCount})` : `Windows (${windowCount})`}
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={browserUrl}
              onChange={(e) => setBrowserUrl(e.target.value)}
              placeholder="https://..."
              aria-label="URL"
              className="w-40 rounded-lg border border-[var(--nova-border-strong)] bg-[var(--nova-surface)] px-2.5 py-1.5 text-xs text-[var(--nova-text)] focus:border-[var(--nova-accent)] focus:outline-none sm:w-48"
            />
            <button
              type="button"
              onClick={handleOpenBrowser}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--nova-accent)]/50 bg-[var(--nova-accent)]/12 px-3 py-1.5 text-xs font-semibold text-[var(--nova-text)] hover:bg-[var(--nova-accent)]/20 whitespace-nowrap"
            >
              <ExternalLink className="h-3.5 w-3.5 text-[var(--nova-accent)]" />
              {isEs ? 'Abrir navegador' : 'Open browser'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 overflow-y-auto p-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.length === 0 ? (
            <div className="col-span-full flex flex-col items-center justify-center gap-3 py-12 text-center">
              <AppWindow className="h-9 w-9 text-[var(--nova-text-muted)] opacity-60" strokeWidth={1.5} />
              <div className="space-y-1">
                <p className="text-sm font-medium text-[var(--nova-text)]">
                  {loading
                    ? isEs
                      ? 'Buscando pantallas y ventanas abiertas…'
                      : 'Scanning open screens and windows…'
                    : loadError
                    ? isEs
                      ? 'Error al obtener pantallas o ventanas'
                      : 'Failed to list screens or windows'
                    : isEs
                    ? 'No se detectó ninguna ventana abierta en esta categoría'
                    : 'No open windows detected in this category'}
                </p>
                {!loading && (
                  <p className="max-w-md text-xs text-[var(--nova-text-muted)]">
                    {loadError
                      ? loadError
                      : isEs
                      ? 'Pulsa "Abrir navegador" para lanzar Chrome/Edge y luego "Actualizar", o cambia a la pestaña Pantallas para grabar toda tu pantalla.'
                      : 'Click "Open browser" to launch your browser and refresh, or switch to Screens to record the full display.'}
                  </p>
                )}
              </div>
              {!loading && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleOpenBrowser}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--nova-accent)] px-4 py-2 text-xs font-semibold text-[var(--nova-accent-ink)]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    {isEs ? 'Abrir navegador ahora' : 'Open browser now'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('screen')}
                    className="cursor-pointer rounded-lg border border-[var(--nova-border-strong)] px-4 py-2 text-xs font-medium text-[var(--nova-text)]"
                  >
                    {isEs ? 'Grabar pantalla completa' : 'Record full screen'}
                  </button>
                </div>
              )}
            </div>
          ) : (
            filtered.map((source) => (
              <button
                key={source.id}
                type="button"
                onClick={() => onSelect(source)}
                className="group overflow-hidden rounded-xl border border-[var(--nova-border)] bg-[var(--nova-panel)] text-left transition-all hover:border-[var(--nova-accent)]"
              >
                <div className="aspect-video w-full overflow-hidden bg-black">
                  <img
                    src={source.thumbnail}
                    alt={source.name}
                    className="h-full w-full object-contain transition-transform duration-150 group-hover:scale-[1.02]"
                  />
                </div>
                <div className="flex items-center gap-2 px-3 py-2.5">
                  {source.appIcon ? (
                    <img src={source.appIcon} alt="" className="h-4 w-4 shrink-0 rounded-sm" />
                  ) : source.type === 'screen' ? (
                    <Monitor className="h-4 w-4 shrink-0 text-[var(--nova-accent)]" />
                  ) : (
                    <AppWindow className="h-4 w-4 shrink-0 text-[var(--nova-accent-alt)]" />
                  )}
                  <span className="truncate text-xs font-medium text-[var(--nova-text)]">
                    {source.name}
                  </span>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
