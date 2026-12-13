import React, { useEffect, useRef } from 'react';
import { ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';

export const MIN_OCI_ZOOM = 0.5;
export const MAX_OCI_ZOOM = 2.5;

export function clampOciZoom(value: number): number {
  return Math.min(MAX_OCI_ZOOM, Math.max(MIN_OCI_ZOOM, Number(value.toFixed(2))));
}

interface OciZoomControlsProps {
  zoom: number;
  onChange: (nextZoom: number) => void;
}

export const OciZoomControls: React.FC<OciZoomControlsProps> = ({ zoom, onChange }) => {
  const pct = Math.round(zoom * 100);
  const decrease = () => onChange(clampOciZoom(zoom - 0.1));
  const increase = () => onChange(clampOciZoom(zoom + 0.1));
  const reset = () => onChange(1);

  return (
    <div
      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-800 px-2 py-1 text-xs"
      title="Use os controles, o slider ou Ctrl + Rolagem do mouse para ajustar o zoom (50% a 250%)"
    >
      <button
        type="button"
        onClick={decrease}
        disabled={zoom <= MIN_OCI_ZOOM}
        className="p-1 rounded hover:bg-slate-700 disabled:opacity-40 text-slate-200 transition"
        title="Diminuir zoom do documento"
        aria-label="Diminuir zoom"
      >
        <ZoomOut className="w-3.5 h-3.5" />
      </button>

      <input
        type="range"
        min={Math.round(MIN_OCI_ZOOM * 100)}
        max={Math.round(MAX_OCI_ZOOM * 100)}
        step={5}
        value={pct}
        onChange={(e) => onChange(clampOciZoom(Number(e.target.value) / 100))}
        aria-label="Controle dinâmico de zoom"
        className="w-20 sm:w-24 accent-sky-400 cursor-pointer"
      />

      <button
        type="button"
        onClick={reset}
        className="px-1.5 py-0.5 rounded hover:bg-slate-700 font-mono font-bold text-[11px] text-slate-100 min-w-[44px] text-center"
        title="Clique para restaurar 100%"
      >
        {pct}%
      </button>

      <button
        type="button"
        onClick={increase}
        disabled={zoom >= MAX_OCI_ZOOM}
        className="p-1 rounded hover:bg-slate-700 disabled:opacity-40 text-slate-200 transition"
        title="Aumentar zoom do documento"
        aria-label="Aumentar zoom"
      >
        <ZoomIn className="w-3.5 h-3.5" />
      </button>

      {zoom !== 1 && (
        <button
          type="button"
          onClick={reset}
          className="p-1 rounded hover:bg-slate-700 text-slate-300 transition"
          title="Restaurar 100%"
          aria-label="Restaurar zoom"
        >
          <RotateCcw className="w-3 h-3" />
        </button>
      )}
    </div>
  );
};

interface OciA4ZoomViewportProps {
  zoom: number;
  onZoomChange: (nextZoom: number) => void;
  css: string;
  children: React.ReactNode;
}

/**
 * Viewport A4 com escalonamento que atualiza o tamanho real de layout (width/minHeight),
 * garantindo rolagem vertical e horizontal fluida mesmo com zoom acima de 110% (até 250%),
 * além de suporte a Ctrl + Rolagem do mouse para zoom dinâmico.
 */
export const OciA4ZoomViewport: React.FC<OciA4ZoomViewportProps> = ({
  zoom,
  onZoomChange,
  css,
  children,
}) => {
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;

  useEffect(() => {
    const handleNativeWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        // passive: false é obrigatório para impedir o zoom nativo do navegador
        e.preventDefault();
        const delta = e.deltaY < 0 ? 0.1 : -0.1;
        onZoomChange(clampOciZoom(zoomRef.current + delta));
      }
    };

    const handleNativeKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      if (e.key === '+' || e.key === '=' || e.key === 'Add') {
        e.preventDefault();
        onZoomChange(clampOciZoom(zoomRef.current + 0.1));
      } else if (e.key === '-' || e.key === 'Subtract') {
        e.preventDefault();
        onZoomChange(clampOciZoom(zoomRef.current - 0.1));
      } else if (e.key === '0') {
        e.preventDefault();
        onZoomChange(1);
      }
    };

    window.addEventListener('wheel', handleNativeWheel, { passive: false });
    window.addEventListener('keydown', handleNativeKeyDown);
    return () => {
      window.removeEventListener('wheel', handleNativeWheel);
      window.removeEventListener('keydown', handleNativeKeyDown);
    };
  }, [onZoomChange]);

  return (
    <div className="flex-1 overflow-auto p-6 bg-slate-200 dark:bg-slate-900/90">
      <style>{css}</style>
      <div
        className="mx-auto"
        style={{
          width: `calc(210mm * ${zoom})`,
          minHeight: `calc(297mm * ${zoom})`,
          position: 'relative',
        }}
      >
        <div
          style={{
            width: '210mm',
            minHeight: '297mm',
            transform: `scale(${zoom})`,
            transformOrigin: 'top left',
            transition: 'transform 100ms ease-out',
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
};
