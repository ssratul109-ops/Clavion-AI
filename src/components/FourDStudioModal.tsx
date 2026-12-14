import { Flower2, Layers, Minus, Plus, RotateCcw, Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import type { IntelligenceMode } from '../types/clavion';
import { Tesseract4DCore } from './Tesseract4DCore';

interface FourDStudioModalProps {
  open: boolean;
  mode: IntelligenceMode;
  floatingCount: number;
  gardenVisible: boolean;
  onToggleGarden: () => void;
  onSpawnCores: (amount: number) => void;
  onResetCores: () => void;
  onClose: () => void;
}

export function FourDStudioModal({
  open,
  mode,
  floatingCount,
  gardenVisible,
  onToggleGarden,
  onSpawnCores,
  onResetCores,
  onClose,
}: FourDStudioModalProps) {
  const [xwOffset, setXwOffset] = useState(0.45);
  const [ywOffset, setYwOffset] = useState(0.25);
  const [zwOffset, setZwOffset] = useState(0.15);
  const [wDepth, setWDepth] = useState(2.65);
  const [bloomOpenness, setBloomOpenness] = useState(1.05);
  const [autoRotate, setAutoRotate] = useState(true);
  const [showCrystalCore, setShowCrystalCore] = useState(true);

  if (!open) return null;

  const resetDimensions = () => {
    setXwOffset(0.45);
    setYwOffset(0.25);
    setZwOffset(0.15);
    setWDepth(2.65);
    setBloomOpenness(1.05);
    setAutoRotate(true);
    setShowCrystalCore(true);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
      style={{ backgroundColor: 'var(--clavion-overlay)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="fourd-studio-title"
      onClick={onClose}
    >
      <div
        style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
        className="w-full sm:max-w-2xl rounded-t-3xl sm:rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] overflow-hidden flex flex-col max-h-[92dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-[var(--clavion-border)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[var(--clavion-accent-soft)] flex items-center justify-center shrink-0">
              <Flower2 className="w-4 h-4 text-[#FB7185]" />
            </div>
            <div className="min-w-0">
              <h2
                id="fourd-studio-title"
                className="font-display text-base font-semibold text-[var(--clavion-ink)] truncate"
              >
                Clavion 4D Garden Studio
              </h2>
              <p className="text-[11px] text-[var(--clavion-ink-muted)] truncate">
                4D Blossom Tesseract &amp; Sanctuary · Drag canvas to inspect in 4D
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close 4D Studio"
            className="p-2 rounded-xl text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
          <div className="aspect-square w-full max-w-[300px] mx-auto rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-2 flex items-center justify-center">
            <Tesseract4DCore
              mode={mode}
              variant="studio"
              xwOffset={xwOffset}
              ywOffset={ywOffset}
              zwOffset={zwOffset}
              wDepth={wDepth}
              bloomOpenness={bloomOpenness}
              autoRotate={autoRotate}
              showCrystalCore={showCrystalCore}
              onCoreTap={() => onSpawnCores(2)}
            />
          </div>

          <div className="space-y-4">
            <div className="space-y-3 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3.5">
              <div className="flex items-center justify-between text-xs font-medium text-[var(--clavion-ink)]">
                <span>4D Hyper-Plane &amp; Bloom Controls</span>
                <button
                  type="button"
                  onClick={resetDimensions}
                  className="inline-flex items-center gap-1 text-[11px] text-[var(--clavion-accent-ink)] hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              </div>

              <DimensionSlider
                label="XW Hyper-Fold"
                value={xwOffset}
                min={0}
                max={6.28}
                step={0.05}
                onChange={setXwOffset}
              />
              <DimensionSlider
                label="YW Axis Tilt"
                value={ywOffset}
                min={0}
                max={6.28}
                step={0.05}
                onChange={setYwOffset}
              />
              <DimensionSlider
                label="ZW Spin Plane"
                value={zwOffset}
                min={0}
                max={6.28}
                step={0.05}
                onChange={setZwOffset}
              />
              <DimensionSlider
                label="Rose Bloom Openness"
                value={bloomOpenness}
                min={0.5}
                max={1.45}
                step={0.05}
                onChange={setBloomOpenness}
              />
              <DimensionSlider
                label="4D W-Perspective"
                value={wDepth}
                min={1.85}
                max={4.2}
                step={0.05}
                onChange={setWDepth}
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onToggleGarden}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                  gardenVisible
                    ? 'border-[#FB7185]/60 bg-[#FB7185]/12 text-[#FB7185]'
                    : 'border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-ink-muted)]'
                }`}
              >
                <Flower2 className="w-3.5 h-3.5" />
                <span>{gardenVisible ? '4D Garden On' : '4D Garden Off'}</span>
              </button>

              <button
                type="button"
                onClick={() => setAutoRotate((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                  autoRotate
                    ? 'border-[var(--clavion-accent)] bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                    : 'border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-ink-muted)]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{autoRotate ? 'Auto-Fold On' : 'Auto-Fold Off'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowCrystalCore((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                  showCrystalCore
                    ? 'border-[var(--clavion-accent)] bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                    : 'border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-ink-muted)]'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>{showCrystalCore ? 'Lotus Heart On' : 'Wireframe Only'}</span>
              </button>
            </div>

            <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-[var(--clavion-ink)] tabular-nums">
                  Floating Blossoms: {floatingCount}
                </div>
                <div className="text-[11px] text-[var(--clavion-ink-muted)]">
                  Tap any floating rose, lotus, or butterfly to bloom more
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={onResetCores}
                  aria-label="Reset floating blossoms"
                  className="p-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-subtle)] hover:border-[var(--clavion-border-strong)] text-[var(--clavion-ink-muted)] cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onSpawnCores(5)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-medium bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+5 Blossoms</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function DimensionSlider({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (val: number) => void;
}) {
  return (
    <label className="block space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-[var(--clavion-ink-muted)]">{label}</span>
        <span className="font-mono-code text-[var(--clavion-ink)] tabular-nums">
          {value.toFixed(2)}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[var(--clavion-accent)] cursor-pointer"
      />
    </label>
  );
}
