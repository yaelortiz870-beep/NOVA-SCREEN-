import { useRef, useState } from 'react';
import { Check, Maximize2, X } from 'lucide-react';
import type { CustomRegion, LanguageCode } from '../types';

interface CustomRegionModalProps {
  open: boolean;
  onClose: () => void;
  region: CustomRegion;
  onApply: (region: CustomRegion) => void;
  screenWidth: number;
  screenHeight: number;
  lang: LanguageCode;
}

const PRESETS = [
  { label: '16:9 HD', w: 1280, h: 720 },
  { label: '16:9 FHD', w: 1920, h: 1080 },
  { label: '1:1', w: 1080, h: 1080 },
  { label: '9:16', w: 720, h: 1280 },
  { label: '4:3', w: 1024, h: 768 },
];

export function CustomRegionModal({
  open,
  onClose,
  region,
  onApply,
  screenWidth,
  screenHeight,
  lang,
}: CustomRegionModalProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<CustomRegion>(region);
  const [dragging, setDragging] = useState<'move' | 'resize' | null>(null);
  const dragOrigin = useRef({ mx: 0, my: 0, x: 0, y: 0, w: 0, h: 0 });

  if (!open) return null;

  const isEs = lang === 'es';
  const maxW = Math.max(1280, screenWidth);
  const maxH = Math.max(720, screenHeight);

  const pctX = (draft.x / maxW) * 100;
  const pctY = (draft.y / maxH) * 100;
  const pctW = (draft.width / maxW) * 100;
  const pctH = (draft.height / maxH) * 100;

  const handlePointerDown = (mode: 'move' | 'resize', e: React.PointerEvent) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDragging(mode);
    dragOrigin.current = {
      mx: e.clientX,
      my: e.clientY,
      x: draft.x,
      y: draft.y,
      w: draft.width,
      h: draft.height,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragging || !boxRef.current) return;
    const rect = boxRef.current.getBoundingClientRect();
    const dx = ((e.clientX - dragOrigin.current.mx) / rect.width) * maxW;
    const dy = ((e.clientY - dragOrigin.current.my) / rect.height) * maxH;

    if (dragging === 'move') {
      const nx = Math.max(0, Math.min(maxW - draft.width, Math.round(dragOrigin.current.x + dx)));
      const ny = Math.max(0, Math.min(maxH - draft.height, Math.round(dragOrigin.current.y + dy)));
      setDraft((prev) => ({ ...prev, x: nx, y: ny }));
    } else {
      const nw = Math.max(320, Math.min(maxW - draft.x, Math.round(dragOrigin.current.w + dx)));
      const nh = Math.max(200, Math.min(maxH - draft.y, Math.round(dragOrigin.current.h + dy)));
      setDraft((prev) => ({ ...prev, width: nw, height: nh }));
    }
  };

  const handlePointerUp = () => {
    setDragging(null);
  };

  const applyPreset = (w: number, h: number) => {
    const cw = Math.min(w, maxW);
    const ch = Math.min(h, maxH);
    setDraft({
      x: Math.round((maxW - cw) / 2),
      y: Math.round((maxH - ch) / 2),
      width: cw,
      height: ch,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-3xl overflow-hidden rounded-2xl border border-[var(--nova-border-strong)] bg-[var(--nova-surface)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--nova-border)] px-5 py-3.5">
          <div>
            <h2 className="text-base font-semibold text-[var(--nova-text)]">
              {isEs ? 'Seleccionar zona personalizada' : 'Select custom capture region'}
            </h2>
            <p className="text-xs text-[var(--nova-text-muted)]">
              {isEs
                ? 'Arrastra el recuadro o la esquina inferior derecha para definir el área.'
                : 'Drag the frame or bottom-right handle to define the capture area.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[var(--nova-text-muted)] transition-colors hover:bg-[var(--nova-panel)] hover:text-[var(--nova-text)]"
            aria-label={isEs ? 'Cerrar' : 'Close'}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {/* Interactive screen canvas preview */}
          <div
            ref={boxRef}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            className="relative aspect-video w-full select-none overflow-hidden rounded-xl border border-[var(--nova-border-strong)] bg-[#06090C]"
            style={{
              backgroundImage:
                'linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px)',
              backgroundSize: '32px 32px',
            }}
          >
            <div className="absolute inset-0 bg-black/50" />
            <div
              onPointerDown={(e) => handlePointerDown('move', e)}
              className="absolute cursor-move border-2 border-[var(--nova-accent)] bg-[var(--nova-accent)]/10 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"
              style={{
                left: `${pctX}%`,
                top: `${pctY}%`,
                width: `${pctW}%`,
                height: `${pctH}%`,
              }}
            >
              <div className="flex h-full w-full items-center justify-center">
                <div className="rounded-md bg-black/75 px-3 py-1.5 font-mono-tabular text-xs font-semibold text-white">
                  {draft.width} × {draft.height} px
                </div>
              </div>
              <button
                type="button"
                aria-label="Resize"
                onPointerDown={(e) => handlePointerDown('resize', e)}
                className="absolute -right-2 -bottom-2 flex h-6 w-6 cursor-nwse-resize items-center justify-center rounded-md bg-[var(--nova-accent)] text-[var(--nova-accent-ink)] shadow"
              >
                <Maximize2 className="h-3 w-3" />
              </button>
            </div>
          </div>

          {/* Presets and exact inputs */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => applyPreset(p.w, p.h)}
                  className="cursor-pointer rounded-lg border border-[var(--nova-border)] bg-[var(--nova-panel)] px-2.5 py-1.5 text-xs font-medium text-[var(--nova-text)] transition-colors hover:border-[var(--nova-accent)] whitespace-nowrap shrink-0"
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 font-mono-tabular text-xs">
              <label className="flex items-center gap-1.5 text-[var(--nova-text-muted)]">
                W
                <input
                  type="number"
                  min={320}
                  max={maxW}
                  value={draft.width}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      width: Math.max(320, Math.min(maxW, Number(e.target.value) || 320)),
                    }))
                  }
                  className="w-20 rounded-md border border-[var(--nova-border-strong)] bg-[var(--nova-panel)] px-2 py-1 text-[var(--nova-text)] focus:border-[var(--nova-accent)] focus:outline-none"
                />
              </label>
              <span className="text-[var(--nova-text-muted)]">×</span>
              <label className="flex items-center gap-1.5 text-[var(--nova-text-muted)]">
                H
                <input
                  type="number"
                  min={200}
                  max={maxH}
                  value={draft.height}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      height: Math.max(200, Math.min(maxH, Number(e.target.value) || 200)),
                    }))
                  }
                  className="w-20 rounded-md border border-[var(--nova-border-strong)] bg-[var(--nova-panel)] px-2 py-1 text-[var(--nova-text)] focus:border-[var(--nova-accent)] focus:outline-none"
                />
              </label>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-[var(--nova-border)] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg border border-[var(--nova-border)] px-4 py-2 text-xs font-medium text-[var(--nova-text)] transition-colors hover:bg-[var(--nova-panel)] whitespace-nowrap shrink-0"
          >
            {isEs ? 'Cancelar' : 'Cancel'}
          </button>
          <button
            type="button"
            onClick={() => {
              onApply(draft);
              onClose();
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--nova-accent)] px-4 py-2 text-xs font-semibold text-[var(--nova-accent-ink)] transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
          >
            <Check className="h-3.5 w-3.5" />
            {isEs ? 'Aplicar zona' : 'Apply region'}
          </button>
        </div>
      </div>
    </div>
  );
}
