import { ArrowUpRight, BookOpen, Code2, Compass, Feather } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { IntelligenceMode } from '../types/clavion';
import { IntelligenceOrb } from './IntelligenceOrb';

type ShortcutCategory = 'all' | 'research' | 'coding' | 'analysis' | 'writing';

interface StarterPrompt {
  category: Exclude<ShortcutCategory, 'all'>;
  title: string;
  description: string;
  modeLabel: string;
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
    modeLabel: 'Deep Think',
    prompt:
      'Design a resilient event-driven notification service that handles 10,000 events per second with idempotency, backpressure, and dead-letter recovery. Break down the architecture, assumptions, and failure modes.',
    mode: 'deep_think',
  },
  {
    category: 'research',
    title: 'Frontier reasoning model brief',
    description: 'Synthesize recent open-weights releases with verified sources.',
    modeLabel: 'Research',
    prompt:
      'Summarize the latest open-weights coding and reasoning models released recently, comparing their strengths, licensing, and practical deployment trade-offs with verified sources.',
    mode: 'research',
  },
  {
    category: 'coding',
    title: 'Zero-allocation streaming ring buffer',
    description: 'Implement low-latency audio buffering with boundary edge cases.',
    modeLabel: 'Expert',
    prompt:
      'Explain how to design a zero-allocation ring buffer in TypeScript or Rust for streaming audio chunks, including edge cases and concrete code.',
    mode: 'expert',
  },
  {
    category: 'writing',
    title: 'Executive product strategy memo',
    description: 'Craft a sharp, persuasive one-page narrative without fluff.',
    modeLabel: 'Creative',
    prompt:
      'Draft a crisp, persuasive one-page product strategy memo proposing a local-first AI workspace for researchers, highlighting clear differentiation without buzzwords.',
    mode: 'creative',
  },
  {
    category: 'research',
    title: 'Evaluate emerging web standards',
    description: 'Compare WebGPU, OPFS, and WebAssembly threads with official citations.',
    modeLabel: 'Research',
    prompt:
      'Compare the current browser support and real-world trade-offs between WebGPU, Origin Private File System, and WebAssembly threads for local AI tooling, citing official documentation.',
    mode: 'research',
  },
  {
    category: 'coding',
    title: 'Database indexing & query tuning',
    description: 'Diagnose latency spikes and design composite index strategies.',
    modeLabel: 'Expert',
    prompt:
      'Walk through a systematic framework for diagnosing slow relational and document queries, covering selectivity, covering indexes, cursor pagination, and write amplification.',
    mode: 'expert',
  },
  {
    category: 'analysis',
    title: 'Decision matrix under uncertainty',
    description: 'Weigh build-vs-buy trade-offs with explicit assumptions.',
    modeLabel: 'Deep Think',
    prompt:
      'Help me evaluate whether a 6-person engineering team should build a custom billing ledger or adopt a managed provider, surfacing hidden operational risks and break-even assumptions.',
    mode: 'deep_think',
  },
  {
    category: 'writing',
    title: 'Technical RFC structure & tone',
    description: 'Turn rough engineering notes into a clear architectural proposal.',
    modeLabel: 'Creative',
    prompt:
      'Provide a crisp, high-signal RFC template and write an example executive summary for migrating a monolith API gateway to edge-verified authentication.',
    mode: 'creative',
  },
];

interface EmptyStateProps {
  userName?: string;
  activeMode: IntelligenceMode;
  activeMemoryCount: number;
  onSelectStarter: (prompt: string, mode: IntelligenceMode) => void;
}

export function EmptyState({
  userName,
  activeMode,
  activeMemoryCount,
  onSelectStarter,
}: EmptyStateProps) {
  const [category, setCategory] = useState<ShortcutCategory>('all');

  const visiblePrompts =
    category === 'all'
      ? STARTER_PROMPTS.slice(0, 4)
      : STARTER_PROMPTS.filter((item) => item.category === category);

  const firstName = userName?.trim().split(/\s+/)[0];

  return (
    <div className="clavion-home-shell min-h-full w-full flex flex-col px-4 sm:px-6">
      <div className="clavion-home-stack my-auto max-w-[760px] w-full mx-auto flex flex-col">
        <div className="clavion-home-hero flex flex-col items-center text-center">
          <IntelligenceOrb mode={activeMode} />

          <h1
            className="clavion-home-title font-display font-semibold tracking-[-0.025em] text-[var(--clavion-ink)] mx-auto max-w-xl"
            style={{ textWrap: 'balance' }}
          >
            {firstName ? `What are we thinking through, ${firstName}?` : 'Clarity for complex work.'}
          </h1>

          <p className="clavion-home-subtitle text-[var(--clavion-ink-muted)] max-w-lg mx-auto">
            Structured analysis, live web research, document review, and voice collaboration in one quiet workspace.
          </p>

          {activeMemoryCount > 0 && (
            <p className="text-xs text-[var(--clavion-ink-subtle)] tabular-nums">
              Long-term memory active · {activeMemoryCount} saved {activeMemoryCount === 1 ? 'context' : 'contexts'}
            </p>
          )}
        </div>

        <div className="space-y-2.5 sm:space-y-3">
          <div className="flex justify-center max-w-full">
            <div
              className="flex items-center justify-start gap-1 p-1 rounded-xl bg-[var(--clavion-rail)] border border-[var(--clavion-border)] overflow-x-auto no-scrollbar max-w-full"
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
                    className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                      selected
                        ? 'bg-[var(--clavion-surface)] text-[var(--clavion-ink)] border-[var(--clavion-border)]'
                        : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] border-transparent'
                    }`}
                  >
                    {tab.icon}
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
                className="clavion-prompt-card group text-left rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] hover:bg-[var(--clavion-surface-elevated)] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] flex flex-col justify-between cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="text-[13.5px] sm:text-[14px] font-medium text-[var(--clavion-ink)] group-hover:text-[var(--clavion-accent-ink)] transition-colors leading-snug">
                    {item.title}
                  </div>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] group-hover:text-[var(--clavion-accent-ink)] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 shrink-0 mt-0.5" />
                </div>
                <p className="clavion-prompt-desc text-xs text-[var(--clavion-ink-muted)] leading-relaxed">
                  {item.description}
                </p>
                <div className="text-[11px] text-[var(--clavion-ink-subtle)] capitalize">
                  {item.modeLabel} · {item.category}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
