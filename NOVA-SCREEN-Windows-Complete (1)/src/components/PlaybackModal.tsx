import { useEffect, useState } from 'react';
import { Download, Scissors, X } from 'lucide-react';
import { getCopy } from '../i18n';
import { formatBytes, formatShortDuration, getRecordingById } from '../lib/storage';
import type { LanguageCode, RecordingItem } from '../types';

interface PlaybackModalProps {
  item: RecordingItem | null;
  onClose: () => void;
  onEdit: (item: RecordingItem) => void;
  onDownload: (item: RecordingItem) => void;
  lang: LanguageCode;
}

export function PlaybackModal({ item, onClose, onEdit, onDownload, lang }: PlaybackModalProps) {
  const t = getCopy(lang);
  const [url, setUrl] = useState<string>('');

  useEffect(() => {
    if (!item) {
      setUrl('');
      return;
    }
    let objectUrl = '';
    let cancelled = false;
    getRecordingById(item.id).then((full) => {
      if (cancelled || !full) return;
      objectUrl = URL.createObjectURL(full.blob);
      setUrl(objectUrl);
    });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [item]);

  if (!item) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-4xl overflow-hidden rounded-2xl border border-[var(--nova-border-strong)] bg-[var(--nova-surface)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--nova-border)] px-5 py-3">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-[var(--nova-text)]">{item.title}</h2>
            <p className="font-mono-tabular text-[11px] text-[var(--nova-text-muted)]">
              {formatShortDuration(item.duration)} · {formatBytes(item.size)} · {item.width}×{item.height} · {item.formatLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--nova-text-muted)] hover:bg-[var(--nova-panel)] hover:text-[var(--nova-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="bg-black">
          {url ? (
            <video src={url} controls autoPlay className="aspect-video w-full object-contain" />
          ) : (
            <div className="flex aspect-video w-full items-center justify-center text-xs text-white/60">
              {lang === 'es' ? 'Cargando video…' : 'Loading video…'}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[var(--nova-border)] px-5 py-3">
          <button
            type="button"
            onClick={() => onDownload(item)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--nova-border-strong)] px-3.5 py-2 text-xs font-medium text-[var(--nova-text)] hover:bg-[var(--nova-panel)]"
          >
            <Download className="h-3.5 w-3.5" />
            {lang === 'es' ? 'Descargar' : 'Download'}
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onEdit(item);
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--nova-accent)] px-4 py-2 text-xs font-semibold text-[var(--nova-accent-ink)] hover:opacity-90"
          >
            <Scissors className="h-3.5 w-3.5" />
            {t.history.edit}
          </button>
        </div>
      </div>
    </div>
  );
}
