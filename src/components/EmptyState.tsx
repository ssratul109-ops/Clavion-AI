import {
  ArrowUpRight,
  Code2,
  Compass,
  Feather,
  Film,
  Languages,
  Sparkles,
  Volume2,
  Youtube,
} from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import type { IntelligenceMode } from '../types/clavion';
import { IntelligenceOrb } from './IntelligenceOrb';
import type { LabTab } from './WorkbenchModal';

export type ClavionPillarId = 'video' | 'youtube' | 'tts' | 'canvas';

interface QuickStarter {
  label: string;
  icon: ReactNode;
  prompt: string;
  mode: IntelligenceMode;
}

const QUICK_STARTERS: QuickStarter[] = [
  {
    label: '3D WebGL Cosmos',
    icon: <Code2 className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />,
    prompt:
      'Build an interactive 3D WebGL cosmos scene using Three.js (import * as THREE from "three" and OrbitControls from "three/addons/controls/OrbitControls.js") in one HTML file with starfield and planet orbits.',
    mode: 'expert',
  },
  {
    label: 'Live Web Research',
    icon: <Compass className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />,
    prompt:
      'Summarize the latest open-weights coding and reasoning models released recently, comparing their architecture, token efficiency, and deployment trade-offs with verified sources.',
    mode: 'research',
  },
  {
    label: 'Architecture RFC',
    icon: <Feather className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />,
    prompt:
      'Design a resilient event-driven notification service that handles 10,000 events per second with idempotency, backpressure, and dead-letter recovery.',
    mode: 'deep_think',
  },
  {
    label: 'বাংলা মোড',
    icon: <Languages className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />,
    prompt:
      'বাংলায় একটি কমপ্লিট ইউটিউব চ্যানেল গ্রোথ ব্লুপ্রিন্ট তৈরি করো—কীভাবে প্রথম ৩০ দিনে ১০০০ সাবস্ক্রাইবার ও হাই রিটেনশন শর্টস তৈরি করা যায়।',
    mode: 'expert',
  },
];

interface EmptyStateProps {
  userName?: string;
  activeMode: IntelligenceMode;
  activeMemoryCount: number;
  activeProjectName?: string;
  isTemporaryChat?: boolean;
  onSelectStarter: (prompt: string, mode: IntelligenceMode) => void;
  onSelectPillar?: (pillar: ClavionPillarId) => void;
  onOpenWorkbench?: (tab?: LabTab) => void;
}

export function EmptyState({
  userName,
  activeMode,
  activeMemoryCount,
  activeProjectName,
  isTemporaryChat = false,
  onSelectStarter,
  onOpenWorkbench,
}: EmptyStateProps) {
  const firstName = userName?.trim().split(/\s+/)[0];

  const timeGreeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  }, []);

  return (
    <div className="clavion-home-shell relative z-10 min-h-full w-full flex flex-col px-6 sm:px-12 py-8 sm:py-12">
      <div className="clavion-home-stack my-auto max-w-[960px] w-full mx-auto flex flex-col space-y-10 sm:space-y-12">
        {/* Serene Hero Section */}
        <section className="clavion-home-hero relative flex flex-col items-center text-center space-y-3.5 pt-2">
          <div
            className="pointer-events-none absolute left-1/2 top-[24%] -translate-x-1/2 -translate-y-1/2 w-[300px] h-[120px] rounded-full blur-3xl -z-10 opacity-0 dark:opacity-70"
            style={{
              background:
                'radial-gradient(ellipse at center, rgba(139, 0, 0, 0.25) 0%, rgba(118, 84, 184, 0.14) 55%, transparent 100%)',
            }}
            aria-hidden="true"
          />

          <IntelligenceOrb mode={activeMode} />

          <div className="space-y-2.5 pt-1">
            <p className="text-[11px] font-semibold tracking-[0.18em] uppercase text-[var(--clavion-accent-ink)]">
              Clavion Frontier
            </p>
            <h1
              className="clavion-home-title font-display font-bold tracking-[0.02em] text-[var(--clavion-ink)] mx-auto max-w-2xl leading-tight"
              style={{ textWrap: 'balance' }}
            >
              {firstName ? `${timeGreeting}, ${firstName}` : 'Where Intelligence Meets Vision'}
            </h1>
            <p className="clavion-home-subtitle text-sm text-[var(--clavion-ink-muted)] max-w-xl mx-auto leading-relaxed">
              Stateful reasoning, autonomous video editing, YouTube cloning &amp; 3D Canvas.
            </p>
          </div>

          {(isTemporaryChat || activeProjectName || activeMemoryCount > 0) && (
            <p className="pt-0.5 text-xs text-[var(--clavion-ink-subtle)] tabular-nums">
              {[
                isTemporaryChat ? 'Temporary chat · Private session' : null,
                activeProjectName ? `Workspace: ${activeProjectName}` : null,
                !isTemporaryChat && activeMemoryCount > 0 ? `Memory (${activeMemoryCount})` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          )}
        </section>

        {/* Single Clean Row of 4 Studios */}
        <section className="clavion-reveal space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
            <button
              type="button"
              onClick={() => onOpenWorkbench?.('frontier')}
              className="group flex flex-col justify-between text-left p-4.5 rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)]/85 backdrop-blur-md hover:border-[var(--clavion-accent)] hover:bg-[var(--clavion-surface-elevated)] transition-all duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] min-h-[122px]"
            >
              <div className="flex items-center justify-between w-full mb-3">
                <div className="w-8 h-8 rounded-xl bg-[var(--clavion-accent-soft)] flex items-center justify-center text-[var(--clavion-accent-ink)]">
                  <Sparkles className="w-4 h-4" />
                </div>
                <ArrowUpRight className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] group-hover:text-[var(--clavion-accent-ink)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </div>
              <div>
                <div className="text-[13.5px] font-semibold text-[var(--clavion-ink)] group-hover:text-[var(--clavion-accent-ink)] transition-colors">
                  Frontier Chain
                </div>
                <p className="text-[11.5px] text-[var(--clavion-ink-muted)] line-clamp-1 mt-1">
                  Stateful reasoning, Python &amp; tools
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenWorkbench?.('youtube')}
              className="group flex flex-col justify-between text-left p-4.5 rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)]/85 backdrop-blur-md hover:border-rose-500/60 hover:bg-[var(--clavion-surface-elevated)] transition-all duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] min-h-[122px]"
            >
              <div className="flex items-center justify-between w-full mb-3">
                <div className="w-8 h-8 rounded-xl bg-rose-500/12 flex items-center justify-center text-rose-600 dark:text-rose-400">
                  <Youtube className="w-4 h-4" />
                </div>
                <ArrowUpRight className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] group-hover:text-rose-600 dark:group-hover:text-rose-400 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </div>
              <div>
                <div className="text-[13.5px] font-semibold text-[var(--clavion-ink)] group-hover:text-rose-600 dark:group-hover:text-rose-400 transition-colors">
                  YouTube Cloner
                </div>
                <p className="text-[11.5px] text-[var(--clavion-ink-muted)] line-clamp-1 mt-1">
                  Channel DNA &amp; viral scripts
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenWorkbench?.('video_editor')}
              className="group flex flex-col justify-between text-left p-4.5 rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)]/85 backdrop-blur-md hover:border-purple-500/60 hover:bg-[var(--clavion-surface-elevated)] transition-all duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] min-h-[122px]"
            >
              <div className="flex items-center justify-between w-full mb-3">
                <div className="w-8 h-8 rounded-xl bg-purple-500/12 flex items-center justify-center text-purple-600 dark:text-purple-400">
                  <Film className="w-4 h-4" />
                </div>
                <ArrowUpRight className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] group-hover:text-purple-600 dark:group-hover:text-purple-400 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </div>
              <div>
                <div className="text-[13.5px] font-semibold text-[var(--clavion-ink)] group-hover:text-purple-600 dark:group-hover:text-purple-400 transition-colors">
                  AI Video Editor
                </div>
                <p className="text-[11.5px] text-[var(--clavion-ink-muted)] line-clamp-1 mt-1">
                  Auto-matched timeline &amp; VFX
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenWorkbench?.('tts')}
              className="group flex flex-col justify-between text-left p-4.5 rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)]/85 backdrop-blur-md hover:border-emerald-500/60 hover:bg-[var(--clavion-surface-elevated)] transition-all duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] min-h-[122px]"
            >
              <div className="flex items-center justify-between w-full mb-3">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/12 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                  <Volume2 className="w-4 h-4" />
                </div>
                <ArrowUpRight className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] group-hover:text-emerald-600 dark:group-hover:text-emerald-400 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </div>
              <div>
                <div className="text-[13.5px] font-semibold text-[var(--clavion-ink)] group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                  Voice Studio
                </div>
                <p className="text-[11.5px] text-[var(--clavion-ink-muted)] line-clamp-1 mt-1">
                  2,000+ voices &amp; MP3 export
                </p>
              </div>
            </button>
          </div>

          {/* Quiet Single-Line Quick Starters */}
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            {QUICK_STARTERS.map((starter) => (
              <button
                key={starter.label}
                type="button"
                onClick={() => onSelectStarter(starter.prompt, starter.mode)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)]/75 hover:border-[var(--clavion-accent)] hover:bg-[var(--clavion-surface-elevated)] text-xs font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] transition-colors cursor-pointer"
              >
                {starter.icon}
                <span>{starter.label}</span>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
