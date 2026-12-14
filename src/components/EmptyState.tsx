import { ArrowUpRight, BookOpen, Box, Code2, Compass, Cpu, Feather, Palette, RotateCcw } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { IntelligenceMode } from '../types/clavion';
import { IntelligenceOrb } from './IntelligenceOrb';

type ShortcutCategory = 'all' | 'research' | 'coding' | 'analysis' | 'writing';
export type ClavionPillarId = 'brain' | 'research' | 'studio' | 'code' | 'spatial_4d';

interface StarterPrompt {
  category: Exclude<ShortcutCategory, 'all'>;
  title: string;
  description: string;
  prompt: string;
  mode: IntelligenceMode;
}

const CATEGORY_TABS: Array<{ id: ShortcutCategory; label: string; icon: ReactNode }> = [
  { id: 'all', label: 'Suggested', icon: null },
  { id: 'research', label: 'Research', icon: <Compass className="w-3.5 h-3.5" /> },
  { id: 'coding', label: 'Coding', icon: <Code2 className="w-3.5 h-3.5" /> },
  { id: 'analysis', label: 'Analysis', icon: <BookOpen className="w-3.5 h-3.5" /> },
  { id: 'writing', label: 'Writing', icon: <Feather className="w-3.5 h-3.5" /> },
];

const STARTER_PROMPTS: StarterPrompt[] = [
  {
    category: 'analysis',
    title: 'Event-driven system architecture',
    description: 'Model throughput, idempotency, backpressure, and failure recovery.',
    prompt:
      'Design a resilient event-driven notification service that handles 10,000 events per second with idempotency, backpressure, and dead-letter recovery. Break down the architecture, assumptions, and failure modes.',
    mode: 'deep_think',
  },
  {
    category: 'research',
    title: 'Frontier reasoning model brief',
    description: 'Synthesize recent open-weights releases with verified sources.',
    prompt:
      'Summarize the latest open-weights coding and reasoning models released recently, comparing their strengths, licensing, and practical deployment trade-offs with verified sources.',
    mode: 'research',
  },
  {
    category: 'coding',
    title: 'Interactive Pomodoro Canvas app',
    description: 'Build a live keyboard-driven focus timer and task queue in Canvas.',
    prompt:
      'Build a complete interactive Pomodoro focus timer and lightweight task queue in a single self-contained HTML file with keyboard shortcuts and clean visual feedback.',
    mode: 'expert',
  },
  {
    category: 'writing',
    title: 'Executive product strategy memo',
    description: 'Craft a sharp, persuasive one-page narrative without fluff.',
    prompt:
      'Draft a crisp, persuasive one-page product strategy memo proposing a local-first AI workspace for researchers, highlighting clear differentiation without buzzwords.',
    mode: 'creative',
  },
  {
    category: 'research',
    title: 'Evaluate emerging web standards',
    description: 'Compare WebGPU, OPFS, and WebAssembly threads with official citations.',
    prompt:
      'Compare the current browser support and real-world trade-offs between WebGPU, Origin Private File System, and WebAssembly threads for local AI tooling, citing official documentation.',
    mode: 'research',
  },
  {
    category: 'coding',
    title: 'Database indexing & query tuning',
    description: 'Diagnose latency spikes and design composite index strategies.',
    prompt:
      'Walk through a systematic framework for diagnosing slow relational and document queries, covering selectivity, covering indexes, cursor pagination, and write amplification.',
    mode: 'expert',
  },
  {
    category: 'analysis',
    title: 'Decision matrix under uncertainty',
    description: 'Weigh build-vs-buy trade-offs with explicit assumptions.',
    prompt:
      'Help me evaluate whether a 6-person engineering team should build a custom billing ledger or adopt a managed provider, surfacing hidden operational risks and break-even assumptions.',
    mode: 'deep_think',
  },
  {
    category: 'writing',
    title: 'Technical RFC structure & tone',
    description: 'Turn rough engineering notes into a clear architectural proposal.',
    prompt:
      'Provide a crisp, high-signal RFC template and write an example executive summary for migrating a monolith API gateway to edge-verified authentication.',
    mode: 'creative',
  },
];

const CLAVION_PILLARS: Array<{
  id: ClavionPillarId;
  label: string;
  title: string;
  icon: typeof Cpu;
}> = [
  { id: 'brain', label: 'Clavion Brain', title: 'Intelligent multi-engine routing & deep analysis', icon: Cpu },
  { id: 'research', label: 'Clavion Research', title: 'Live Google Search & multi-wave research', icon: Compass },
  { id: 'studio', label: 'Clavion Studio', title: 'Visual generator, image enhancer & audio overview', icon: Palette },
  { id: 'code', label: 'Clavion Code', title: 'Full-stack coding & live Canvas workspace', icon: Code2 },
  { id: 'spatial_4d', label: '4D Studio', title: 'Interactive 4D Tesseract hyper-plane workspace', icon: Box },
];

interface EmptyStateProps {
  userName?: string;
  activeMode: IntelligenceMode;
  activeMemoryCount: number;
  activeProjectName?: string;
  isTemporaryChat?: boolean;
  floatingCount?: number;
  floatingVisible?: boolean;
  onCoreTap?: () => void;
  onToggleFloating?: () => void;
  onResetFloating?: () => void;
  onSelectStarter: (prompt: string, mode: IntelligenceMode) => void;
  onSelectPillar?: (pillar: ClavionPillarId) => void;
}

export function EmptyState({
  userName,
  activeMode,
  activeMemoryCount,
  activeProjectName,
  isTemporaryChat = false,
  floatingCount = 0,
  floatingVisible = true,
  onCoreTap,
  onToggleFloating,
  onResetFloating,
  onSelectStarter,
  onSelectPillar,
}: EmptyStateProps) {
  const [category, setCategory] = useState<ShortcutCategory>('all');

  const visiblePrompts =
    category === 'all'
      ? STARTER_PROMPTS.slice(0, 4)
      : STARTER_PROMPTS.filter((item) => item.category === category);

  const firstName = userName?.trim().split(/\s+/)[0];

  const handlePillarClick = (pillar: ClavionPillarId) => {
    if (pillar === 'research') {
      setCategory('research');
    } else if (pillar === 'code') {
      setCategory('coding');
    } else if (pillar === 'brain') {
      setCategory('analysis');
    }
    onSelectPillar?.(pillar);
  };

  return (
    <div className="clavion-home-shell relative z-10 min-h-full w-full flex flex-col px-4 sm:px-6">
      <div className="clavion-home-stack my-auto max-w-[760px] w-full mx-auto flex flex-col">
        <div className="clavion-home-hero flex flex-col items-center text-center">
          <IntelligenceOrb mode={activeMode} onCoreTap={onCoreTap} />

          <div className="text-[10.5px] sm:text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--clavion-accent-ink)]">
            Clavion 4D · One AI. Infinite Possibilities.
          </div>

          <h1
            className="clavion-home-title font-display font-semibold tracking-[-0.025em] text-[var(--clavion-ink)] mx-auto max-w-xl"
            style={{ textWrap: 'balance' }}
          >
            {firstName
              ? `What are we building, ${firstName}?`
              : 'Think, create, research & build.'}
          </h1>

          <p className="clavion-home-subtitle text-[var(--clavion-ink-muted)] max-w-xl mx-auto">
            An enchanting 4D sanctuary powered by Clavion Brain, Research, Studio, and Code.
          </p>

          <div
            className="flex flex-wrap items-center justify-center gap-1 sm:gap-1.5 pt-0.5"
            aria-label="Clavion workspace pillars"
          >
            {CLAVION_PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <button
                  key={pillar.id}
                  type="button"
                  onClick={() => handlePillarClick(pillar.id)}
                  title={pillar.title}
                  className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-lg text-[11px] sm:text-[11.5px] font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)] border border-transparent hover:border-[var(--clavion-border)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Icon className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)] shrink-0" />
                  <span>{pillar.label}</span>
                </button>
              );
            })}

            {onToggleFloating && (
              <button
                type="button"
                onClick={onToggleFloating}
                data-testid="toggle-4d-cores-btn"
                title="Toggle floating click-to-multiply Clavion 4D Cores"
                className={`hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                  floatingVisible
                    ? 'border-[var(--clavion-accent)]/40 bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                    : 'border-[var(--clavion-border)] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
                }`}
              >
                <span>{floatingVisible ? `4D ×${floatingCount}` : '4D Off'}</span>
              </button>
            )}

            {floatingVisible && floatingCount > 3 && onResetFloating && (
              <button
                type="button"
                onClick={onResetFloating}
                aria-label="Reset floating 4D cores"
                title="Reset floating 4D cores"
                className="hidden sm:inline-flex p-1 rounded-lg text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            )}
          </div>

          {(isTemporaryChat || activeProjectName || activeMemoryCount > 0) && (
            <p className="text-[11.5px] text-[var(--clavion-ink-subtle)] tabular-nums">
              {[
                isTemporaryChat ? 'Temporary chat · Not saved to history or memory' : null,
                activeProjectName ? `Project: ${activeProjectName}` : null,
                !isTemporaryChat && activeMemoryCount > 0
                  ? `Memory active (${activeMemoryCount})`
                  : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          )}
        </div>

        <div className="space-y-3">
          <div className="flex justify-center max-w-full">
            <div
              className="flex items-center justify-center sm:justify-start gap-2.5 sm:gap-6 border-b border-[var(--clavion-border)] overflow-x-auto no-scrollbar max-w-full px-1"
              role="tablist"
              aria-label="Prompt shortcut categories"
            >
              {CATEGORY_TABS.map((tab) => {
                const selected = category === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setCategory(tab.id)}
                    className={`inline-flex items-center gap-1 sm:gap-1.5 pb-2.5 -mb-px text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] ${
                      selected
                        ? 'text-[var(--clavion-ink)] border-[var(--clavion-accent)]'
                        : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] border-transparent'
                    }`}
                  >
                    <span className="hidden sm:inline-flex">{tab.icon}</span>
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="clavion-card-grid grid grid-cols-1 sm:grid-cols-2">
            {visiblePrompts.map((item) => (
              <button
                key={item.title}
                type="button"
                onClick={() => onSelectStarter(item.prompt, item.mode)}
                className="clavion-prompt-card group text-left rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] hover:bg-[var(--clavion-surface-elevated)] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] flex flex-col justify-start cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2.5 w-full">
                  <div className="text-[13.5px] sm:text-[14px] font-medium text-[var(--clavion-ink)] group-hover:text-[var(--clavion-accent-ink)] transition-colors leading-snug">
                    {item.title}
                  </div>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] group-hover:text-[var(--clavion-accent-ink)] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 shrink-0 mt-0.5" />
                </div>
                <p className="clavion-prompt-desc text-xs text-[var(--clavion-ink-muted)] leading-relaxed line-clamp-2">
                  {item.description}
                </p>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
