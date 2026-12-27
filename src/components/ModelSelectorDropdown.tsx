import { Check, ChevronDown, Cpu, Layers, Sparkles, Zap } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import {
  CLAVION_ENGINE_CATALOG,
  fetchLiveModels,
  getEngineCatalogItem,
  type EngineCatalogItem,
} from '../lib/models';
import type { ClavionEngineId } from '../types/clavion';

export { CLAVION_ENGINE_CATALOG, getEngineCatalogItem, type EngineCatalogItem };

const ENGINE_GROUPS: Array<{
  id: EngineCatalogItem['group'];
  title: string;
  icon: typeof Sparkles;
}> = [
  { id: 'recommended', title: 'Recommended', icon: Sparkles },
  { id: 'advanced', title: 'Advanced & Thinking', icon: Layers },
  { id: 'fast', title: 'Fast Everyday', icon: Zap },
  { id: 'open', title: 'Open Models', icon: Cpu },
];

interface ModelSelectorDropdownProps {
  value: ClavionEngineId;
  onChange: (engine: ClavionEngineId) => void;
  disabled?: boolean;
  compact?: boolean;
}

export function ModelSelectorDropdown({
  value,
  onChange,
  disabled = false,
  compact = false,
}: ModelSelectorDropdownProps) {
  const [open, setOpen] = useState(false);
  const [catalog, setCatalog] = useState<EngineCatalogItem[]>(CLAVION_ENGINE_CATALOG);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const flatOptions = useMemo(() => {
    const out: EngineCatalogItem[] = [];
    for (const group of ENGINE_GROUPS) {
      for (const item of catalog) {
        if (item.group === group.id) out.push(item);
      }
    }
    return out;
  }, [catalog]);

  const activeOption = getEngineCatalogItem(value, catalog);

  useEffect(() => {
    let cancelled = false;
    if (open) {
      void fetchLiveModels().then((models) => {
        if (!cancelled) setCatalog(models);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const selectedIdx = flatOptions.findIndex((item) => item.id === value);
    setActiveIndex(selectedIdx >= 0 ? selectedIdx : 0);
  }, [open, flatOptions, value]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const closeAndSelect = (engine: ClavionEngineId) => {
    onChange(engine);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLElement>) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((idx) => (idx + 1) % Math.max(1, flatOptions.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((idx) => (idx - 1 + flatOptions.length) % Math.max(1, flatOptions.length));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActiveIndex(Math.max(0, flatOptions.length - 1));
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const target = flatOptions[activeIndex];
      if (target) closeAndSelect(target.id);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    }
  };

  const activeDescendantId = open && flatOptions[activeIndex]
    ? `clavion-model-opt-${flatOptions[activeIndex].id}`
    : undefined;

  return (
    <div ref={rootRef} className="relative" onKeyDown={handleKeyDown}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-activedescendant={activeDescendantId}
        aria-label={`Select AI model (currently ${activeOption.label})`}
        data-testid="header-model-selector-btn"
        className={`inline-flex items-center gap-1.5 rounded-xl font-medium text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]/80 active:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap ${
          compact ? 'px-2.5 min-h-[36px] text-[13.5px]' : 'px-3 min-h-[38px] text-[15px]'
        } ${open ? 'bg-[var(--clavion-surface-hover)]/90' : ''}`}
      >
        <span className="font-semibold tracking-[-0.015em] truncate max-w-[140px] sm:max-w-[220px]">
          {activeOption.label}
        </span>
        {activeOption.id !== 'auto' && (
          <span className="hidden sm:inline text-[12px] font-normal text-[var(--clavion-ink-subtle)]">
            {activeOption.badge}
          </span>
        )}
        <ChevronDown
          className={`w-4 h-4 text-[var(--clavion-ink-subtle)] transition-transform duration-150 shrink-0 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          ref={listRef}
          role="listbox"
          aria-label="Available Clavion AI models"
          style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
          className="fixed sm:absolute left-3 right-3 sm:left-0 sm:right-auto top-[58px] sm:top-full sm:mt-1.5 sm:w-[344px] max-h-[75dvh] overflow-y-auto rounded-2xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface-elevated)] p-2 z-50 space-y-2.5"
        >
          {ENGINE_GROUPS.map((group) => {
            const items = catalog.filter((item) => item.group === group.id);
            if (items.length === 0) return null;
            const GroupIcon = group.icon;
            return (
              <div key={group.id} className="space-y-1">
                <div className="px-2.5 pt-1 pb-0.5 flex items-center gap-1.5 text-[11px] font-semibold text-[var(--clavion-ink-subtle)]">
                  <GroupIcon className="w-3 h-3" />
                  <span>{group.title}</span>
                </div>
                <div className="space-y-0.5">
                  {items.map((option) => {
                    const selected = value === option.id;
                    const optionIdx = flatOptions.findIndex((o) => o.id === option.id);
                    const focused = optionIdx === activeIndex;
                    return (
                      <button
                        key={option.id}
                        id={`clavion-model-opt-${option.id}`}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        data-testid={`model-option-${option.id}`}
                        onMouseEnter={() => {
                          if (optionIdx >= 0) setActiveIndex(optionIdx);
                        }}
                        onClick={() => closeAndSelect(option.id)}
                        className={`w-full text-left px-3 py-2.5 min-h-[44px] rounded-xl flex items-start justify-between gap-3 transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[var(--clavion-accent-soft)]/70 text-[var(--clavion-ink)]'
                            : focused
                              ? 'bg-[var(--clavion-surface-hover)] text-[var(--clavion-ink)]'
                              : 'hover:bg-[var(--clavion-surface-hover)]/80 text-[var(--clavion-ink)]'
                        }`}
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="text-[13.5px] font-semibold truncate">
                              {option.label}
                            </span>
                            <span className="text-[11px] font-medium text-[var(--clavion-ink-subtle)] shrink-0">
                              {option.badge}
                            </span>
                            {option.health === 'degraded' && (
                              <span className="text-[11px] font-medium text-[var(--clavion-error-accent)] shrink-0">
                                · Busy
                              </span>
                            )}
                            {option.health === 'recovering' && (
                              <span className="text-[11px] font-medium text-[var(--clavion-warning-ink)] shrink-0">
                                · Recovering
                              </span>
                            )}
                          </div>
                          <p className="text-[12px] text-[var(--clavion-ink-muted)] leading-snug">
                            {option.description}
                          </p>
                          <div className="pt-0.5 text-[11px] text-[var(--clavion-ink-subtle)]">
                            {option.capabilities.join(' · ')}
                          </div>
                        </div>
                        <span
                          className={`mt-0.5 w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                            selected
                              ? 'bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)]'
                              : 'border border-[var(--clavion-border-strong)] opacity-40'
                          }`}
                        >
                          {selected && <Check className="w-3 h-3" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
