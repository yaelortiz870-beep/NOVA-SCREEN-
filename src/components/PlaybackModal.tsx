import { useEffect, useState } from 'react';
import { CheckCircle2, Download, FolderOpen, RotateCcw, Scissors, X } from 'lucide-react';
import { getCopy } from '../i18n';
import { formatBytes, formatShortDuration, getRecordingById } from '../lib/storage';
import type { LanguageCode, RecordingItem } from '../types';

interface PlaybackModalProps {
  item: RecordingItem | null;
  onClose: () => void;
  onEdit: (item: RecordingItem) => void;
  onDownload: (item: RecordingItem) => void;
  onRecordAgain?: () => void;
  isResultPreview?: boolean;
  isDesktop?: boolean;
  lang: LanguageCode;
}

function getBaseFilename(diskPath?: string, fallback?: string): string {
  if (!diskPath) return fallback || 'NOVA_SCREEN';
  const parts = diskPath.split(/[/\\]/);
  return parts[parts.length - 1] || fallback || 'NOVA_SCREEN';
}

export function PlaybackModal({
  item,
  onClose,
  onEdit,
  onDownload,
  onRecordAgain,
  isResultPreview = false,
  isDesktop = false,
  lang,
}: PlaybackModalProps) {
  const t = getCopy(lang);
  const isEs = lang === 'es';
  const [url, setUrl] = useState<string>('');
  const [loadError, setLoadError] = useState<string>('');

  useEffect(() => {
    if (!item) {
      setUrl('');
      return;
    }
    let objectUrl = '';
    let cancelled = false;
    setUrl('');
    setLoadError('');
    const loadPreview = async () => {
      try {
        if (isDesktop && item.diskPath && window.novaDesktop?.readRecordingFile) {
          const savedFile = await window.novaDesktop.readRecordingFile(item.diskPath);
          if (cancelled) return;
          const binary = atob(savedFile.base64);
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
          objectUrl = URL.createObjectURL(new Blob([bytes], { type: savedFile.mimeType || item.mimeType }));
          setUrl(objectUrl);
          return;
        }
        if (isDesktop && item.diskPath) {
          throw new Error('La aplicación no puede abrir el archivo físico guardado.');
        }
        const full = await getRecordingById(item.id);
        if (cancelled) return;
        if (!full) throw new Error('No se encontró el vídeo guardado para reproducirlo.');
        objectUrl = URL.createObjectURL(full.blob);
        setUrl(objectUrl);
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : String(err));
      }
    };
    void loadPreview();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [item, isDesktop]);

  if (!item) return null;

  const displayFilename = getBaseFilename(item.diskPath, item.title);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-4xl overflow-hidden rounded-2xl border border-[var(--nova-border-strong)] bg-[var(--nova-surface)] shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--nova-border)] px-5 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {isResultPreview && (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--nova-accent)]" />
              )}
              <h2 className="truncate text-sm font-semibold text-[var(--nova-text)]">
                {isResultPreview
                  ? isEs
                    ? 'Grabación lista'
                    : 'Recording ready'
                  : item.title}
              </h2>
            </div>
            <p className="truncate font-mono-tabular text-[11px] text-[var(--nova-text-muted)]">
              {displayFilename} · {formatShortDuration(item.duration)} · {formatBytes(item.size)} · {item.width}×{item.height} · {item.formatLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isEs ? 'Cerrar' : 'Close'}
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--nova-text-muted)] hover:bg-[var(--nova-panel)] hover:text-[var(--nova-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="bg-black">
          {url ? (
            <video src={url} controls autoPlay className="max-h-[62vh] aspect-video w-full object-contain" />
          ) : (
            <div className="flex aspect-video w-full items-center justify-center px-6 text-center text-xs text-white/60">
              {loadError || (isEs ? 'Cargando video…' : 'Loading video…')}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--nova-border)] px-5 py-3">
          <button
            type="button"
            onClick={() => {
              onClose();
              onEdit(item);
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--nova-border)] px-3 py-2 text-xs font-medium text-[var(--nova-text-muted)] hover:bg-[var(--nova-panel)] hover:text-[var(--nova-text)]"
          >
            <Scissors className="h-3.5 w-3.5" />
            {t.history.edit}
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onDownload(item)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--nova-border-strong)] px-3.5 py-2 text-xs font-medium text-[var(--nova-text)] hover:bg-[var(--nova-panel)]"
            >
              {isDesktop ? <FolderOpen className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
              {isDesktop
                ? isEs
                  ? 'Abrir ubicación'
                  : 'Open file location'
                : isEs
                ? 'Descargar video'
                : 'Download video'}
            </button>

            {onRecordAgain && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRecordAgain();
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--nova-accent)] px-4 py-2 text-xs font-semibold text-[var(--nova-accent-ink)] hover:opacity-90"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {isEs ? 'Volver a grabar' : 'Record again'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
