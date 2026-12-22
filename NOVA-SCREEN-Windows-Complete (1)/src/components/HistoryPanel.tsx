import { useState } from 'react';
import {
  Film,
  FolderOpen,
  Play,
  Plus,
  Scissors,
  Search,
  Trash2,
} from 'lucide-react';
import { getCopy } from '../i18n';
import { formatBytes, formatShortDuration } from '../lib/storage';
import type { LanguageCode, RecordingItem } from '../types';

interface HistoryPanelProps {
  items: RecordingItem[];
  loading: boolean;
  lang: LanguageCode;
  compact?: boolean;
  onPlay: (item: RecordingItem) => void;
  onEdit: (item: RecordingItem) => void;
  onDownload: (item: RecordingItem) => void;
  onDelete: (id: string) => void;
  onCreateSample: () => void;
  creatingSample: boolean;
}

export function HistoryPanel({
  items,
  loading,
  lang,
  compact = false,
  onPlay,
  onEdit,
  onDownload,
  onDelete,
  onCreateSample,
  creatingSample,
}: HistoryPanelProps) {
  const t = getCopy(lang);
  const [query, setQuery] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const filtered = items.filter((item) =>
    item.title.toLowerCase().includes(query.trim().toLowerCase())
  );

  const formatDate = (ts: number) =>
    new Intl.DateTimeFormat(lang === 'es' ? 'es-ES' : 'en-US', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));

  return (
    <section
      id="recording-history"
      className="rounded-2xl border border-[var(--nova-border)] bg-[var(--nova-surface)] p-5"
    >
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[var(--nova-text)]">{t.history.title}</h2>
          <p className="mt-0.5 text-xs text-[var(--nova-text-muted)]">{t.history.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[var(--nova-text-muted)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.history.search}
              className="w-48 rounded-lg border border-[var(--nova-border)] bg-[var(--nova-panel)] py-1.5 pr-3 pl-8 text-xs text-[var(--nova-text)] placeholder:text-[var(--nova-text-muted)] focus:border-[var(--nova-accent)] focus:outline-none sm:w-56"
            />
          </div>
          <button
            type="button"
            onClick={onCreateSample}
            disabled={creatingSample}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--nova-border-strong)] bg-[var(--nova-panel)] px-3 py-1.5 text-xs font-medium text-[var(--nova-text)] transition-colors hover:border-[var(--nova-accent)] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5 text-[var(--nova-accent)]" />
            {creatingSample ? '…' : t.history.createSample}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-2.5">
          {[1, 2, 3].map((k) => (
            <div
              key={k}
              className="h-16 animate-pulse rounded-xl border border-[var(--nova-border)] bg-[var(--nova-panel)]"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--nova-border-strong)] px-6 py-12 text-center">
          <Film className="mb-3 h-9 w-9 text-[var(--nova-text-muted)] opacity-65" strokeWidth={1.5} />
          <p className="text-sm font-medium text-[var(--nova-text)]">{t.history.emptyTitle}</p>
          <p className="mt-1 max-w-md text-xs text-[var(--nova-text-muted)]">{t.history.emptyDesc}</p>
          <button
            type="button"
            onClick={onCreateSample}
            disabled={creatingSample}
            className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--nova-accent)] px-4 py-2 text-xs font-semibold text-[var(--nova-accent-ink)] hover:opacity-90 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            {creatingSample ? '…' : t.history.createSample}
          </button>
        </div>
      ) : (
        <div className="divide-y divide-[var(--nova-border)] overflow-hidden rounded-xl border border-[var(--nova-border)]">
          {(compact ? filtered.slice(0, 6) : filtered).map((item) => (
            <div
              key={item.id}
              className="flex flex-col gap-3 bg-[var(--nova-panel)]/35 p-3 transition-colors hover:bg-[var(--nova-panel)]/80 sm:flex-row sm:items-center sm:justify-between"
            >
              {/* Thumbnail & metadata */}
              <div className="flex min-w-0 items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => onPlay(item)}
                  className="group relative h-14 w-24 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-[var(--nova-border)] bg-[#06090C]"
                >
                  {item.thumbnailDataUrl ? (
                    <img
                      src={item.thumbnailDataUrl}
                      alt={item.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[var(--nova-text-muted)]">
                      <Film className="h-5 w-5" />
                    </div>
                  )}
                  <span className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition-opacity group-hover:opacity-100">
                    <Play className="h-5 w-5 fill-white text-white" />
                  </span>
                </button>

                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-semibold text-[var(--nova-text)]">{item.title}</p>
                    {item.isEditedCopy && (
                      <span className="text-[11px] font-medium text-[var(--nova-accent-alt)]">
                        {t.history.editedBadge}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--nova-text-muted)]">
                    <span className="font-mono-tabular">{formatShortDuration(item.duration)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">{formatBytes(item.size)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDate(item.createdAt)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">
                      {item.width}×{item.height}
                    </span>
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onPlay(item)}
                  title={t.history.play}
                  className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[var(--nova-border)] bg-[var(--nova-surface)] px-2.5 text-xs font-medium text-[var(--nova-text)] transition-colors hover:border-[var(--nova-accent)] whitespace-nowrap"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">{t.history.play}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onEdit(item)}
                  title={t.history.edit}
                  className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[var(--nova-border)] bg-[var(--nova-surface)] px-2.5 text-xs font-medium text-[var(--nova-text)] transition-colors hover:border-[var(--nova-accent-alt)] whitespace-nowrap"
                >
                  <Scissors className="h-3.5 w-3.5 text-[var(--nova-accent-alt)]" />
                  <span className="hidden md:inline">{t.history.edit}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDownload(item)}
                  title={t.history.openFolder}
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--nova-border)] bg-[var(--nova-surface)] text-[var(--nova-text-muted)] transition-colors hover:border-[var(--nova-border-strong)] hover:text-[var(--nova-text)]"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                </button>
                {confirmId === item.id ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        onDelete(item.id);
                        setConfirmId(null);
                      }}
                      className="h-8 cursor-pointer rounded-lg bg-red-500 px-2.5 text-[11px] font-semibold text-white"
                    >
                      {t.history.confirmDelete}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmId(null)}
                      className="h-8 cursor-pointer rounded-lg border border-[var(--nova-border)] px-2 text-[11px] text-[var(--nova-text-muted)]"
                    >
                      {t.history.cancel}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmId(item.id)}
                    title={t.history.delete}
                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--nova-border)] bg-[var(--nova-surface)] text-[var(--nova-text-muted)] transition-colors hover:border-red-500/50 hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
