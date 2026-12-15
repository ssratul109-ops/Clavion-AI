import { ArrowUpRight, BookOpen, Code2, Compass, Cpu, Feather, Palette } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { IntelligenceMode } from '../types/clavion';
import { IntelligenceOrb } from './IntelligenceOrb';

type ShortcutCategory = 'all' | 'research' | 'coding' | 'analysis' | 'writing';
export type ClavionPillarId = 'brain' | 'research' | 'studio' | 'code';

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
  { id: 'studio', label: 'Clavion Studio', title: 'Text-to-Speech MP3 studio, visual generator & audio overview', icon: Palette },
  { id: 'code', label: 'Clavion Code', title: 'Full-stack coding & live Canvas workspace', icon: Code2 },
];

interface EmptyStateProps {
  userName?: string;
  activeMode: IntelligenceMode;
  activeMemoryCount: number;
  activeProjectName?: string;
  isTemporaryChat?: boolean;
  onSelectStarter: (prompt: string, mode: IntelligenceMode) => void;
  onSelectPillar?: (pillar: ClavionPillarId) => void;
}

export function EmptyState({
  userName,
  activeMode,
  activeMemoryCount,
  activeProjectName,
  isTemporaryChat = false,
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
      <div className="clavion-home-stack my-auto max-w-[740px] w-full mx-auto flex flex-col">
        <div className="clavion-home-hero relative flex flex-col items-center text-center">
          {/* Quiet feathered radial glow framing the eyes without geometric wireframe clutter */}
          <div
            className="pointer-events-none absolute left-1/2 top-[28%] -translate-x-1/2 -translate-y-1/2 w-[240px] h-[110px] rounded-full blur-2xl -z-10 opacity-0 dark:opacity-70"
            style={{
              background:
                'radial-gradient(ellipse at center, rgba(139, 0, 0, 0.28) 0%, rgba(118, 84, 184, 0.12) 55%, transparent 100%)',
            }}
            aria-hidden="true"
          />

          <IntelligenceOrb mode={activeMode} />

          <p className="text-[11px] font-medium tracking-[0.14em] uppercase text-[var(--clavion-accent-ink)]/90 dark:drop-shadow-[0_2px_8px_rgba(5,5,7,0.9)]">
            The Unknown · Supernatural Intelligence
          </p>

          <h1
            className="clavion-home-title font-display font-bold tracking-[0.04em] text-[var(--clavion-ink)] mx-auto max-w-2xl dark:drop-shadow-[0_4px_20px_rgba(5,5,7,0.92)]"
            style={{ textWrap: 'balance' }}
          >
            ENTER THE UNKNOWN.
          </h1>

          <p className="clavion-home-subtitle text-[var(--clavion-ink-muted)] max-w-lg mx-auto dark:drop-shadow-[0_2px_12px_rgba(5,5,7,0.95)]">
            One intelligence. Infinite dimensions. Beyond the imaginable.
          </p>

          {/* Clean single architectural segmented control bar instead of cluttered pill islands */}
          <div
            className="mt-1 inline-grid grid-cols-2 sm:inline-flex items-stretch rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)]/90 backdrop-blur-md overflow-hidden"
            aria-label="Clavion workspace pillars"
          >
            {CLAVION_PILLARS.map((pillar, idx) => {
              const Icon = pillar.icon;
              const borderClasses = [
                idx >= 2 ? 'border-t border-[var(--clavion-border)] sm:border-t-0' : '',
                idx % 2 === 1 ? 'border-l border-[var(--clavion-border)]' : '',
                idx > 0 && idx % 2 === 0 ? 'sm:border-l sm:border-[var(--clavion-border)]' : '',
              ]
                .filter(Boolean)
                .join(' ');
              return (
                <button
                  key={pillar.id}
                  type="button"
                  onClick={() => handlePillarClick(pillar.id)}
                  title={pillar.title}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-1.5 text-[11.5px] font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] ${borderClasses}`}
                >
                  <Icon className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)] shrink-0" />
                  <span>{pillar.label}</span>
                </button>
              );
            })}
          </div>

          {(firstName || isTemporaryChat || activeProjectName || activeMemoryCount > 0) && (
            <p className="pt-0.5 text-[11.5px] text-[var(--clavion-ink-subtle)] tabular-nums">
              {[
                firstName ? `Welcome back, ${firstName}` : null,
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
              className="flex items-center justify-center sm:justify-start gap-3 sm:gap-6 border-b border-[var(--clavion-border)] overflow-x-auto no-scrollbar max-w-full px-1"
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
                    className={`inline-flex items-center gap-1.5 pb-2.5 -mb-px text-[11.5px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] ${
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
                className="clavion-prompt-card group text-left rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)]/92 backdrop-blur-md hover:border-[var(--clavion-accent)] hover:bg-[var(--clavion-surface-elevated)] transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] flex flex-col justify-start cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2.5 w-full">
                  <div className="text-[13.5px] sm:text-[14px] font-medium text-[var(--clavion-ink)] group-hover:text-[var(--clavion-accent-ink)] transition-colors leading-snug">
                    {item.title}
                  </div>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] group-hover:text-[var(--clavion-accent-ink)] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 shrink-0 mt-0.5" />
                </div>
                <p className="clavion-prompt-desc text-xs text-[var(--clavion-ink-muted)] leading-relaxed line-clamp-1 sm:line-clamp-2">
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
