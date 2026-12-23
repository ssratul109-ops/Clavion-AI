import {
  Copy,
  Download,
  ExternalLink,
  ImageDown,
  Layers,
  Move,
  Plus,
  Trash2,
  Type,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

interface SvgDesignEditorProps {
  svgCode: string;
  title: string;
  onChange: (updatedSvg: string) => void;
}

type EditableTag = 'text' | 'rect' | 'circle' | 'ellipse';

interface EditableLayer {
  index: number;
  tag: EditableTag;
  label: string;
  textContent: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  rx?: number;
  ry?: number;
  r?: number;
  fill: string;
  stroke: string;
  strokeWidth: number;
  fontSize: number;
  fontFamily: string;
  fontWeight: string;
  opacity: number;
  textAnchor: string;
}

interface ParsedSvgState {
  valid: boolean;
  viewBox: { x: number; y: number; w: number; h: number };
  layers: EditableLayer[];
  error?: string;
}

const FONT_FAMILIES = [
  { label: 'Arial / Sans', value: 'Arial, Helvetica, sans-serif' },
  { label: 'Plus Jakarta Sans', value: "'Plus Jakarta Sans', Arial, sans-serif" },
  { label: 'Space Grotesk', value: "'Space Grotesk', Arial, sans-serif" },
  { label: 'Playfair Display', value: "'Playfair Display', Georgia, serif" },
  { label: 'Georgia / Serif', value: 'Georgia, serif' },
  { label: 'JetBrains Mono', value: "'JetBrains Mono', monospace" },
];

const EDITABLE_SELECTOR = 'text, rect, circle, ellipse';

function parseNum(value: string | null, fallback = 0): number {
  if (!value) return fallback;
  const n = parseFloat(value);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeColor(raw: string | null, fallback: string): string {
  if (!raw || raw === 'none') return fallback;
  if (raw.startsWith('#')) {
    if (raw.length === 4) {
      return `#${raw[1]}${raw[1]}${raw[2]}${raw[2]}${raw[3]}${raw[3]}`;
    }
    return raw.slice(0, 7);
  }
  return fallback;
}

function parseSvgDocument(svgCode: string): { doc: Document | null; svgEl: SVGSVGElement | null; state: ParsedSvgState } {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgCode, 'image/svg+xml');
    const parseErr = doc.querySelector('parsererror');
    const svgEl = doc.querySelector('svg') as SVGSVGElement | null;
    if (parseErr || !svgEl) {
      return {
        doc: null,
        svgEl: null,
        state: {
          valid: false,
          viewBox: { x: 0, y: 0, w: 800, h: 600 },
          layers: [],
          error: 'Could not parse SVG markup. Switch to Edit tab to fix XML syntax.',
        },
      };
    }

    if (!svgEl.getAttribute('xmlns')) {
      svgEl.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    }

    const vbAttr = svgEl.getAttribute('viewBox');
    let viewBox = { x: 0, y: 0, w: 800, h: 600 };
    if (vbAttr) {
      const parts = vbAttr.trim().split(/[\s,]+/).map(Number);
      if (parts.length === 4 && parts.every(Number.isFinite) && parts[2] > 0 && parts[3] > 0) {
        viewBox = { x: parts[0], y: parts[1], w: parts[2], h: parts[3] };
      }
    } else {
      const w = parseNum(svgEl.getAttribute('width'), 800);
      const h = parseNum(svgEl.getAttribute('height'), 600);
      viewBox = { x: 0, y: 0, w: w > 0 ? w : 800, h: h > 0 ? h : 600 };
      svgEl.setAttribute('viewBox', `${viewBox.x} ${viewBox.y} ${viewBox.w} ${viewBox.h}`);
    }

    const nodes = Array.from(svgEl.querySelectorAll(EDITABLE_SELECTOR));
    const layers: EditableLayer[] = nodes.map((el, index) => {
      const tag = el.tagName.toLowerCase() as EditableTag;
      const isText = tag === 'text';
      const isCircle = tag === 'circle';
      const isEllipse = tag === 'ellipse';
      const textContent = isText ? (el.textContent || '').trim() : '';
      const rawFill = el.getAttribute('fill');
      const rawStroke = el.getAttribute('stroke');

      const label = isText
        ? textContent
          ? `"${textContent.slice(0, 22)}${textContent.length > 22 ? '…' : ''}"`
          : 'Text Layer'
        : isCircle
          ? `Circle ${index + 1}`
          : isEllipse
            ? `Ellipse ${index + 1}`
            : `Rect ${index + 1}`;

      return {
        index,
        tag,
        label,
        textContent,
        x: isCircle || isEllipse ? parseNum(el.getAttribute('cx')) : parseNum(el.getAttribute('x')),
        y: isCircle || isEllipse ? parseNum(el.getAttribute('cy')) : parseNum(el.getAttribute('y')),
        width: tag === 'rect' ? parseNum(el.getAttribute('width'), 120) : undefined,
        height: tag === 'rect' ? parseNum(el.getAttribute('height'), 80) : undefined,
        rx: tag === 'rect' || isEllipse ? parseNum(el.getAttribute('rx'), isEllipse ? 60 : 0) : undefined,
        ry: isEllipse ? parseNum(el.getAttribute('ry'), 40) : undefined,
        r: isCircle ? parseNum(el.getAttribute('r'), 40) : undefined,
        fill: rawFill && rawFill.startsWith('url(') ? '#2563eb' : normalizeColor(rawFill, isText ? '#111827' : '#2563eb'),
        stroke: normalizeColor(rawStroke, '#111827'),
        strokeWidth: parseNum(el.getAttribute('stroke-width'), 0),
        fontSize: parseNum(el.getAttribute('font-size'), 28),
        fontFamily: el.getAttribute('font-family') || 'Arial, Helvetica, sans-serif',
        fontWeight: el.getAttribute('font-weight') || '600',
        opacity: parseNum(el.getAttribute('opacity'), 1),
        textAnchor: el.getAttribute('text-anchor') || 'start',
      };
    });

    return {
      doc,
      svgEl,
      state: { valid: true, viewBox, layers },
    };
  } catch {
    return {
      doc: null,
      svgEl: null,
      state: {
        valid: false,
        viewBox: { x: 0, y: 0, w: 800, h: 600 },
        layers: [],
        error: 'Unable to parse SVG.',
      },
    };
  }
}

function serializeSvg(svgEl: SVGSVGElement): string {
  const serializer = new XMLSerializer();
  return serializer.serializeToString(svgEl);
}

function getLayerBounds(layer: EditableLayer): { x: number; y: number; w: number; h: number } {
  if (layer.tag === 'rect') {
    return {
      x: layer.x,
      y: layer.y,
      w: Math.max(8, layer.width ?? 60),
      h: Math.max(8, layer.height ?? 40),
    };
  }
  if (layer.tag === 'circle') {
    const r = Math.max(6, layer.r ?? 30);
    return { x: layer.x - r, y: layer.y - r, w: r * 2, h: r * 2 };
  }
  if (layer.tag === 'ellipse') {
    const rx = Math.max(6, layer.rx ?? 40);
    const ry = Math.max(6, layer.ry ?? 24);
    return { x: layer.x - rx, y: layer.y - ry, w: rx * 2, h: ry * 2 };
  }
  const approxW = Math.max(40, layer.textContent.length * layer.fontSize * 0.56);
  const approxH = Math.max(18, layer.fontSize * 1.15);
  const offsetX =
    layer.textAnchor === 'middle'
      ? -approxW / 2
      : layer.textAnchor === 'end'
        ? -approxW
        : 0;
  return {
    x: layer.x + offsetX,
    y: layer.y - layer.fontSize * 0.92,
    w: approxW,
    h: approxH,
  };
}

export function SvgDesignEditor({ svgCode, title, onChange }: SvgDesignEditorProps) {
  const parsed = useMemo(() => parseSvgDocument(svgCode), [svgCode]);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [exportingPng, setExportingPng] = useState(false);
  const overlayRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{
    layerIndex: number;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);

  useEffect(() => {
    if (!parsed.state.valid) return;
    if (selectedIndex === null) {
      const firstText = parsed.state.layers.find((l) => l.tag === 'text');
      if (firstText) setSelectedIndex(firstText.index);
      else if (parsed.state.layers.length > 0) setSelectedIndex(0);
    } else if (selectedIndex >= parsed.state.layers.length) {
      setSelectedIndex(parsed.state.layers.length > 0 ? parsed.state.layers.length - 1 : null);
    }
  }, [parsed.state.valid, parsed.state.layers, selectedIndex]);

  const previewDataUrl = useMemo(() => {
    if (!parsed.state.valid) return '';
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgCode)}`;
  }, [parsed.state.valid, svgCode]);

  const selectedLayer = useMemo(
    () =>
      selectedIndex !== null
        ? parsed.state.layers.find((l) => l.index === selectedIndex) || null
        : null,
    [parsed.state.layers, selectedIndex],
  );

  const mutateSvg = (mutator: (doc: Document, svgEl: SVGSVGElement) => void) => {
    const fresh = parseSvgDocument(svgCode);
    if (!fresh.doc || !fresh.svgEl) return;
    mutator(fresh.doc, fresh.svgEl);
    onChange(serializeSvg(fresh.svgEl));
  };

  const updateLayerAttr = (layerIndex: number, updates: Partial<EditableLayer>) => {
    mutateSvg((_doc, svgEl) => {
      const nodes = Array.from(svgEl.querySelectorAll(EDITABLE_SELECTOR));
      const el = nodes[layerIndex];
      if (!el) return;
      const tag = el.tagName.toLowerCase();
      const isCenter = tag === 'circle' || tag === 'ellipse';

      if (updates.textContent !== undefined && tag === 'text') {
        el.textContent = updates.textContent;
      }
      if (updates.x !== undefined) {
        el.setAttribute(isCenter ? 'cx' : 'x', String(Math.round(updates.x)));
      }
      if (updates.y !== undefined) {
        el.setAttribute(isCenter ? 'cy' : 'y', String(Math.round(updates.y)));
      }
      if (updates.width !== undefined && tag === 'rect') {
        el.setAttribute('width', String(Math.max(1, Math.round(updates.width))));
      }
      if (updates.height !== undefined && tag === 'rect') {
        el.setAttribute('height', String(Math.max(1, Math.round(updates.height))));
      }
      if (updates.rx !== undefined && (tag === 'rect' || tag === 'ellipse')) {
        el.setAttribute('rx', String(Math.max(0, Math.round(updates.rx))));
      }
      if (updates.ry !== undefined && tag === 'ellipse') {
        el.setAttribute('ry', String(Math.max(1, Math.round(updates.ry))));
      }
      if (updates.r !== undefined && tag === 'circle') {
        el.setAttribute('r', String(Math.max(1, Math.round(updates.r))));
      }
      if (updates.fill !== undefined) {
        el.setAttribute('fill', updates.fill);
      }
      if (updates.stroke !== undefined) {
        el.setAttribute('stroke', updates.stroke);
      }
      if (updates.strokeWidth !== undefined) {
        el.setAttribute('stroke-width', String(Math.max(0, updates.strokeWidth)));
      }
      if (updates.fontSize !== undefined && tag === 'text') {
        el.setAttribute('font-size', String(Math.max(8, Math.round(updates.fontSize))));
      }
      if (updates.fontFamily !== undefined && tag === 'text') {
        el.setAttribute('font-family', updates.fontFamily);
      }
      if (updates.fontWeight !== undefined && tag === 'text') {
        el.setAttribute('font-weight', updates.fontWeight);
      }
      if (updates.opacity !== undefined) {
        el.setAttribute('opacity', String(Math.max(0, Math.min(1, updates.opacity)).toFixed(2)));
      }
    });
  };

  const handleAddTextLayer = () => {
    const vb = parsed.state.viewBox;
    const nextIdx = parsed.state.layers.length;
    mutateSvg((doc, svgEl) => {
      const textEl = doc.createElementNS('http://www.w3.org/2000/svg', 'text');
      textEl.setAttribute('x', String(Math.round(vb.x + vb.w / 2)));
      textEl.setAttribute('y', String(Math.round(vb.y + vb.h / 2)));
      textEl.setAttribute('text-anchor', 'middle');
      textEl.setAttribute('font-family', 'Arial, Helvetica, sans-serif');
      textEl.setAttribute('font-size', String(Math.max(20, Math.round(vb.w * 0.055))));
      textEl.setAttribute('font-weight', '700');
      textEl.setAttribute('fill', '#111827');
      textEl.textContent = 'New Heading';
      svgEl.appendChild(textEl);
    });
    setSelectedIndex(nextIdx);
  };

  const handleDuplicateLayer = (layerIndex: number) => {
    const nextIdx = parsed.state.layers.length;
    mutateSvg((_doc, svgEl) => {
      const nodes = Array.from(svgEl.querySelectorAll(EDITABLE_SELECTOR));
      const target = nodes[layerIndex];
      if (!target || !target.parentNode) return;
      const clone = target.cloneNode(true) as Element;
      const tag = clone.tagName.toLowerCase();
      const isCenter = tag === 'circle' || tag === 'ellipse';
      const xAttr = isCenter ? 'cx' : 'x';
      const yAttr = isCenter ? 'cy' : 'y';
      clone.setAttribute(xAttr, String(Math.round(parseNum(clone.getAttribute(xAttr)) + 20)));
      clone.setAttribute(yAttr, String(Math.round(parseNum(clone.getAttribute(yAttr)) + 20)));
      target.parentNode.appendChild(clone);
    });
    setSelectedIndex(nextIdx);
  };

  const handleDeleteLayer = (layerIndex: number) => {
    mutateSvg((_doc, svgEl) => {
      const nodes = Array.from(svgEl.querySelectorAll(EDITABLE_SELECTOR));
      const target = nodes[layerIndex];
      if (target && target.parentNode) {
        target.parentNode.removeChild(target);
      }
    });
    setSelectedIndex(null);
  };

  const handleStartDrag = (e: ReactPointerEvent<SVGRectElement>, layer: EditableLayer) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setSelectedIndex(layer.index);
    dragRef.current = {
      layerIndex: layer.index,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: layer.x,
      origY: layer.y,
    };
  };

  const handleMoveDrag = (e: ReactPointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    const svgOverlay = overlayRef.current;
    if (!drag || !svgOverlay) return;
    const rect = svgOverlay.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const scaleX = parsed.state.viewBox.w / rect.width;
    const scaleY = parsed.state.viewBox.h / rect.height;
    const dx = (e.clientX - drag.startClientX) * scaleX;
    const dy = (e.clientY - drag.startClientY) * scaleY;
    updateLayerAttr(drag.layerIndex, {
      x: drag.origX + dx,
      y: drag.origY + dy,
    });
  };

  const handleEndDrag = () => {
    dragRef.current = null;
  };

  const safeSlug =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'clavion-design';

  const handleDownloadSvg = () => {
    const blob = new Blob([svgCode], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeSlug}.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleExportPng = () => {
    if (!previewDataUrl || exportingPng) return;
    setExportingPng(true);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = 2;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(parsed.state.viewBox.w * scale);
        canvas.height = Math.round(parsed.state.viewBox.h * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          canvas.toBlob((blob) => {
            if (!blob) return;
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${safeSlug}.png`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
          }, 'image/png');
        }
      } finally {
        setExportingPng(false);
      }
    };
    img.onerror = () => setExportingPng(false);
    img.src = previewDataUrl;
  };

  if (!parsed.state.valid) {
    return (
      <div className="p-6 text-center text-xs text-[var(--clavion-ink-muted)]">
        {parsed.state.error || 'SVG markup could not be opened in Design Editor.'}
      </div>
    );
  }

  const vb = parsed.state.viewBox;

  return (
    <div className="flex flex-col h-full min-h-[480px] bg-[var(--clavion-bg)]" data-testid="svg-design-editor">
      {/* Top Action Bar */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 border-b border-[var(--clavion-border)] bg-[var(--clavion-surface)]">
        <div className="flex items-center gap-2 text-[11.5px] text-[var(--clavion-ink-muted)]">
          <Move className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />
          <span>Click any text or shape to edit · drag to reposition</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleAddTextLayer}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] hover:border-[var(--clavion-accent)] text-[11.5px] font-medium text-[var(--clavion-ink)] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Text</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadSvg}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] hover:border-[var(--clavion-accent)] text-[11.5px] font-medium text-[var(--clavion-ink)] cursor-pointer"
            title="Download editable layered SVG for Canva or Figma"
          >
            <Download className="w-3.5 h-3.5" />
            <span>SVG</span>
          </button>
          <button
            type="button"
            onClick={handleExportPng}
            disabled={exportingPng}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] disabled:opacity-60 text-[var(--clavion-accent-contrast)] text-[11.5px] font-semibold cursor-pointer"
            title="Export high-resolution 2x PNG image"
          >
            <ImageDown className="w-3.5 h-3.5" />
            <span>{exportingPng ? 'Exporting…' : 'PNG 2×'}</span>
          </button>
          <a
            href="https://www.canva.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11.5px] font-medium text-[var(--clavion-accent-ink)] hover:bg-[var(--clavion-accent-soft)] transition-colors"
            title="Download the SVG first, then upload it into Canva"
          >
            <ExternalLink className="w-3 h-3" />
            <span>Canva</span>
          </a>
        </div>
      </div>

      {/* Main Artboard + Inspector */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Interactive Artboard */}
        <div className="flex-1 min-h-[260px] flex items-center justify-center p-4 bg-[var(--clavion-rail)] overflow-auto">
          <div
            className="relative w-full max-w-[680px] rounded-xl border border-[var(--clavion-border-strong)] bg-white shadow-sm overflow-hidden select-none"
            style={{ aspectRatio: `${vb.w} / ${vb.h}` }}
          >
            <img
              src={previewDataUrl}
              alt={title}
              draggable={false}
              className="w-full h-full block pointer-events-none select-none"
            />
            <svg
              ref={overlayRef}
              viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
              onPointerMove={handleMoveDrag}
              onPointerUp={handleEndDrag}
              onPointerCancel={handleEndDrag}
              onClick={() => setSelectedIndex(null)}
              className="absolute inset-0 w-full h-full touch-none"
            >
              {parsed.state.layers.map((layer) => {
                const box = getLayerBounds(layer);
                const active = layer.index === selectedIndex;
                return (
                  <rect
                    key={`${layer.tag}-${layer.index}`}
                    x={box.x}
                    y={box.y}
                    width={box.w}
                    height={box.h}
                    fill="transparent"
                    stroke={active ? '#2563EB' : 'transparent'}
                    strokeWidth={active ? Math.max(2, vb.w * 0.003) : 0}
                    strokeDasharray={active ? `${vb.w * 0.008} ${vb.w * 0.005}` : undefined}
                    className="cursor-move hover:stroke-blue-400/70"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedIndex(layer.index);
                    }}
                    onPointerDown={(e) => handleStartDrag(e, layer)}
                  />
                );
              })}
            </svg>
          </div>
        </div>

        {/* Right Controls: Inspector + Layers */}
        <div className="w-full lg:w-[270px] shrink-0 border-t lg:border-t-0 lg:border-l border-[var(--clavion-border)] bg-[var(--clavion-surface)] overflow-y-auto p-3.5 space-y-4">
          {/* Selected Layer Inspector */}
          {selectedLayer ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--clavion-ink)] truncate">
                  {selectedLayer.tag === 'text' ? (
                    <Type className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)] shrink-0" />
                  ) : (
                    <Layers className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)] shrink-0" />
                  )}
                  <span className="truncate uppercase tracking-wide text-[11px]">
                    {selectedLayer.tag}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleDuplicateLayer(selectedLayer.index)}
                    title="Duplicate layer"
                    aria-label="Duplicate layer"
                    className="p-1.5 rounded-lg text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-hover)] hover:text-[var(--clavion-ink)] cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteLayer(selectedLayer.index)}
                    title="Delete layer"
                    aria-label="Delete layer"
                    className="p-1.5 rounded-lg text-[var(--clavion-ink-muted)] hover:bg-rose-500/12 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {selectedLayer.tag === 'text' && (
                <>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-[var(--clavion-ink-muted)]">
                      Text
                    </span>
                    <input
                      type="text"
                      value={selectedLayer.textContent}
                      onChange={(e) =>
                        updateLayerAttr(selectedLayer.index, { textContent: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-[12.5px] text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-[var(--clavion-ink-muted)]">
                      Font Family
                    </span>
                    <select
                      value={selectedLayer.fontFamily}
                      onChange={(e) =>
                        updateLayerAttr(selectedLayer.index, { fontFamily: e.target.value })
                      }
                      className="w-full px-2 py-1.5 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-[12px] text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                    >
                      {!FONT_FAMILIES.some((f) => f.value === selectedLayer.fontFamily) && (
                        <option value={selectedLayer.fontFamily}>Current font</option>
                      )}
                      {FONT_FAMILIES.map((f) => (
                        <option key={f.value} value={f.value}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-[var(--clavion-ink-muted)]">
                        Size
                      </span>
                      <input
                        type="number"
                        min={8}
                        max={260}
                        value={Math.round(selectedLayer.fontSize)}
                        onChange={(e) =>
                          updateLayerAttr(selectedLayer.index, {
                            fontSize: Number(e.target.value) || 24,
                          })
                        }
                        className="w-full px-2 py-1 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-[12px] text-[var(--clavion-ink)] tabular-nums"
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-[var(--clavion-ink-muted)]">
                        Weight
                      </span>
                      <select
                        value={selectedLayer.fontWeight}
                        onChange={(e) =>
                          updateLayerAttr(selectedLayer.index, { fontWeight: e.target.value })
                        }
                        className="w-full px-2 py-1 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-[12px] text-[var(--clavion-ink)]"
                      >
                        <option value="400">Regular</option>
                        <option value="500">Medium</option>
                        <option value="600">Semibold</option>
                        <option value="700">Bold</option>
                      </select>
                    </label>
                  </div>
                </>
              )}

              {/* Fill Color */}
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[var(--clavion-ink-muted)]">
                    Color
                  </span>
                  <div className="flex items-center gap-1.5 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-1.5 py-1">
                    <input
                      type="color"
                      value={selectedLayer.fill}
                      onChange={(e) =>
                        updateLayerAttr(selectedLayer.index, { fill: e.target.value })
                      }
                      className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent p-0"
                    />
                    <span className="text-[11px] font-mono-code text-[var(--clavion-ink-muted)] uppercase truncate">
                      {selectedLayer.fill}
                    </span>
                  </div>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[var(--clavion-ink-muted)]">
                    Opacity ({Math.round(selectedLayer.opacity * 100)}%)
                  </span>
                  <input
                    type="range"
                    min={0.05}
                    max={1}
                    step={0.05}
                    value={selectedLayer.opacity}
                    onChange={(e) =>
                      updateLayerAttr(selectedLayer.index, { opacity: Number(e.target.value) })
                    }
                    className="w-full accent-[var(--clavion-accent)] mt-1.5"
                  />
                </label>
              </div>

              {/* Position X / Y */}
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[var(--clavion-ink-muted)]">
                    X Position
                  </span>
                  <input
                    type="number"
                    value={Math.round(selectedLayer.x)}
                    onChange={(e) =>
                      updateLayerAttr(selectedLayer.index, { x: Number(e.target.value) || 0 })
                    }
                    className="w-full px-2 py-1 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-[12px] text-[var(--clavion-ink)] tabular-nums"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[var(--clavion-ink-muted)]">
                    Y Position
                  </span>
                  <input
                    type="number"
                    value={Math.round(selectedLayer.y)}
                    onChange={(e) =>
                      updateLayerAttr(selectedLayer.index, { y: Number(e.target.value) || 0 })
                    }
                    className="w-full px-2 py-1 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-[12px] text-[var(--clavion-ink)] tabular-nums"
                  />
                </label>
              </div>

              {/* Shape Dimensions */}
              {selectedLayer.tag === 'rect' && (
                <div className="grid grid-cols-2 gap-2">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-[var(--clavion-ink-muted)]">
                      Width
                    </span>
                    <input
                      type="number"
                      min={1}
                      value={Math.round(selectedLayer.width ?? 100)}
                      onChange={(e) =>
                        updateLayerAttr(selectedLayer.index, {
                          width: Number(e.target.value) || 10,
                        })
                      }
                      className="w-full px-2 py-1 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-[12px] text-[var(--clavion-ink)] tabular-nums"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-[var(--clavion-ink-muted)]">
                      Height
                    </span>
                    <input
                      type="number"
                      min={1}
                      value={Math.round(selectedLayer.height ?? 60)}
                      onChange={(e) =>
                        updateLayerAttr(selectedLayer.index, {
                          height: Number(e.target.value) || 10,
                        })
                      }
                      className="w-full px-2 py-1 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-[12px] text-[var(--clavion-ink)] tabular-nums"
                    />
                  </label>
                </div>
              )}

              {selectedLayer.tag === 'circle' && (
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[var(--clavion-ink-muted)]">
                    Radius
                  </span>
                  <input
                    type="number"
                    min={1}
                    value={Math.round(selectedLayer.r ?? 30)}
                    onChange={(e) =>
                      updateLayerAttr(selectedLayer.index, { r: Number(e.target.value) || 10 })
                    }
                    className="w-full px-2 py-1 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-[12px] text-[var(--clavion-ink)] tabular-nums"
                  />
                </label>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[var(--clavion-border)] p-3 text-center text-[11.5px] text-[var(--clavion-ink-subtle)]">
              Select a layer below or click directly on the artwork to edit text, font, size, color, or position.
            </div>
          )}

          {/* Layer List */}
          <div className="space-y-1.5 pt-3 border-t border-[var(--clavion-border)]">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--clavion-ink-subtle)]">
              Layers ({parsed.state.layers.length})
            </div>
            <div className="space-y-1 max-h-52 overflow-y-auto pr-0.5">
              {parsed.state.layers.map((layer) => {
                const active = layer.index === selectedIndex;
                return (
                  <button
                    key={`${layer.tag}-${layer.index}`}
                    type="button"
                    onClick={() => setSelectedIndex(layer.index)}
                    className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-[12px] transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)] font-medium'
                        : 'text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]'
                    }`}
                  >
                    {layer.tag === 'text' ? (
                      <Type className="w-3.5 h-3.5 shrink-0 opacity-75" />
                    ) : (
                      <span
                        className="w-3 h-3 rounded-sm border border-black/15 shrink-0"
                        style={{ backgroundColor: layer.fill }}
                      />
                    )}
                    <span className="truncate">{layer.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
