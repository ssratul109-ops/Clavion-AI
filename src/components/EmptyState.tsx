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
import { useMemo, useState, type ReactNode } from 'react';
import type { IntelligenceMode } from '../types/clavion';
import { IntelligenceOrb } from './IntelligenceOrb';

export type ShortcutCategory =
  | 'all'
  | 'video'
  | 'coding'
  | 'research'
  | 'writing'
  | 'bangla';

export type ClavionPillarId = 'video' | 'youtube' | 'tts' | 'canvas';

interface StarterPrompt {
  category: Exclude<ShortcutCategory, 'all'>;
  title: string;
  description: string;
  prompt: string;
  mode: IntelligenceMode;
  tag?: string;
}

const CATEGORY_TABS: Array<{ id: ShortcutCategory; label: string; icon: ReactNode }> = [
  { id: 'all', label: 'Featured', icon: <Sparkles className="w-3.5 h-3.5" /> },
  { id: 'video', label: 'YouTube & Video', icon: <Youtube className="w-3.5 h-3.5" /> },
  { id: 'coding', label: '3D Canvas & Code', icon: <Code2 className="w-3.5 h-3.5" /> },
  { id: 'research', label: 'Web Research', icon: <Compass className="w-3.5 h-3.5" /> },
  { id: 'writing', label: 'Strategy & Writing', icon: <Feather className="w-3.5 h-3.5" /> },
  { id: 'bangla', label: 'বাংলা মোড', icon: <Languages className="w-3.5 h-3.5" /> },
];

const STARTER_PROMPTS: StarterPrompt[] = [
  {
    category: 'video',
    title: 'High-Retention Supernatural Shorts Script',
    description: 'Hook formulas, pacing, visual cues & second-by-second tension.',
    prompt:
      'Write a 60-second high-retention supernatural YouTube Shorts script with second-by-second visual prompts, whispered suspense hook, and CTR-optimized title & tags.',
    mode: 'expert',
    tag: 'Shorts & Reels',
  },
  {
    category: 'video',
    title: 'Autonomous Multi-Track Video Edit Timeline',
    description: 'Match clips, images & voiceover with free cinematic transitions.',
    prompt:
      'I have 4 image assets and 2 video clips with voiceover audio. Build a professional edit decision list (EDL) matching scenes with whip-pan, light leak, and zoom punch transitions.',
    mode: 'expert',
    tag: 'EDL Timeline',
  },
  {
    category: 'coding',
    title: 'Interactive Three.js 3D Cosmos Scene',
    description: 'Interactive 3D WebGL scene with OrbitControls and planet orbits.',
    prompt:
      'Build an interactive 3D WebGL cosmos scene using Three.js (import * as THREE from "three" and OrbitControls from "three/addons/controls/OrbitControls.js") in one HTML file with starfield and planet orbits.',
    mode: 'expert',
    tag: '3D WebGL Canvas',
  },
  {
    category: 'coding',
    title: 'Reactive Focus Timer & Task Kanban',
    description: 'Live keyboard-driven focus timer and reactive task board in Canvas.',
    prompt:
      'Build a complete interactive Pomodoro focus timer and lightweight reactive task queue in a single self-contained HTML file with keyboard shortcuts and clean visual feedback.',
    mode: 'expert',
    tag: 'Live Web App',
  },
  {
    category: 'research',
    title: 'Frontier Reasoning Models Architecture Brief',
    description: 'Compare token efficiency, reasoning chains, and real benchmarks.',
    prompt:
      'Summarize the latest open-weights coding and reasoning models released recently, comparing their architecture, token efficiency, thinking budgets, and deployment trade-offs with verified sources.',
    mode: 'research',
    tag: 'Live Research',
  },
  {
    category: 'research',
    title: 'Evaluate Emerging Web Standards',
    description: 'Compare WebGPU, OPFS, and WebAssembly threads with official citations.',
    prompt:
      'Compare current browser support and real-world trade-offs between WebGPU, Origin Private File System, and WebAssembly threads for local AI tooling, citing official documentation.',
    mode: 'research',
    tag: 'Verified Sources',
  },
  {
    category: 'writing',
    title: 'Executive Product Strategy Memo',
    description: 'Craft a sharp, persuasive one-page narrative without AI buzzwords.',
    prompt:
      'Draft a crisp, persuasive one-page product strategy memo proposing a local-first AI workspace for researchers, highlighting clear differentiation and unit economics without buzzwords.',
    mode: 'creative',
    tag: 'Executive',
  },
  {
    category: 'writing',
    title: 'Distributed Event-Driven Architecture RFC',
    description: 'Model throughput, idempotency, backpressure, and DLQ recovery.',
    prompt:
      'Design a resilient event-driven notification service that handles 10,000 events per second with idempotency, backpressure, and dead-letter recovery. Break down the architecture, assumptions, and failure modes.',
    mode: 'deep_think',
    tag: 'Deep Architecture',
  },
  {
    category: 'bangla',
    title: 'বাংলায় ইউটিউব চ্যানেল গ্রোথ ব্লুপ্রিন্ট',
    description: 'প্রথম ৩০ দিনে ১০০০ সাবস্ক্রাইবার ও হাই রিটেনশন শর্টস তৈরির রোডম্যাপ।',
    prompt:
      'বাংলায় একটি কমপ্লিট ইউটিউব চ্যানেল গ্রোথ ব্লুপ্রিন্ট তৈরি করো—কীভাবে প্রথম ৩০ দিনে ১০০০ সাবস্ক্রাইবার ও হাই রিটেনশন ভাইরাল শর্টস তৈরি করা যায়, হুক ফর্মুলা সহ বিস্তারিত লেখো।',
    mode: 'expert',
    tag: 'ইউটিউব গ্রোথ',
  },
  {
    category: 'bangla',
    title: 'স্টার্টআপ বিজনেস পিচ ও এক্সিকিউটিভ সামারি',
    description: 'ইনভেস্টর আকর্ষক কমপ্লিট স্টার্টআপ পিচ ডেক ও মার্কেট ভ্যালিডেশন।',
    prompt:
      'বাংলায় একটি উদ্ভাবনী সফটওয়্যার স্টার্টআপের জন্য পেশাদার বিজনেস পিচ ও ইনভেস্টর এক্সিকিউটিভ সামারি তৈরি করো, যাতে মার্কেট সাইজ, বিজনেস মডেল ও প্রতিযোগিতা স্পষ্ট থাকে।',
    mode: 'creative',
    tag: 'বিজনেস প্ল্যান',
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
  onOpenWorkbench?: (
    tab?: 'plugins' | 'apex_core' | 'tts' | 'deep_research' | 'visual_studio' | 'youtube' | 'video_editor',
  ) => void;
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
  const [category, setCategory] = useState<ShortcutCategory>('all');

  const visiblePrompts = useMemo(() => {
    if (category === 'all') {
      return STARTER_PROMPTS.slice(0, 4);
    }
    return STARTER_PROMPTS.filter((item) => item.category === category);
  }, [category]);

  const firstName = userName?.trim().split(/\s+/)[0];

  const timeGreeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  }, []);

  return (
    <div className="clavion-home-shell relative z-10 min-h-full w-full flex flex-col px-5 sm:px-8 py-5 sm:py-8">
      <div className="clavion-home-stack my-auto max-w-[980px] w-full mx-auto flex flex-col space-y-6 sm:space-y-7">
        {/* Hero Section */}
        <div className="clavion-home-hero relative flex flex-col items-center text-center space-y-2.5">
          <div
            className="pointer-events-none absolute left-1/2 top-[24%] -translate-x-1/2 -translate-y-1/2 w-[300px] h-[120px] rounded-full blur-3xl -z-10 opacity-0 dark:opacity-75"
            style={{
              background:
                'radial-gradient(ellipse at center, rgba(139, 0, 0, 0.28) 0%, rgba(118, 84, 184, 0.16) 55%, transparent 100%)',
            }}
            aria-hidden="true"
          />

          <IntelligenceOrb mode={activeMode} />

          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold tracking-[0.16em] uppercase text-[var(--clavion-accent-ink)]">
              Clavion Frontier · Multimodal Intelligence
            </p>
            <h1
              className="clavion-home-title font-display font-bold tracking-[0.02em] text-[var(--clavion-ink)] mx-auto max-w-2xl leading-tight"
              style={{ textWrap: 'balance' }}
            >
              {firstName ? `${timeGreeting}, ${firstName}` : 'Where Intelligence Meets Vision'}
            </h1>
            <p className="clavion-home-subtitle text-xs sm:text-[14px] text-[var(--clavion-ink-muted)] max-w-2xl mx-auto leading-relaxed">
              Autonomous video editing, YouTube growth cloning, studio TTS, and interactive 3D Canvas — engineered without limits.
            </p>
          </div>

          {(firstName || isTemporaryChat || activeProjectName || activeMemoryCount > 0) && (
            <p className="pt-1 text-[11.5px] text-[var(--clavion-ink-subtle)] tabular-nums">
              {[
                isTemporaryChat ? 'Temporary chat · Private session' : null,
                activeProjectName ? `Workspace: ${activeProjectName}` : null,
                !isTemporaryChat && activeMemoryCount > 0 ? `Active memory (${activeMemoryCount})` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          )}
        </div>

        {/* 4 Flagship Studio Launchers Bento Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => onOpenWorkbench?.('youtube')}
            className="group flex flex-col text-left p-4 rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)]/92 hover:border-rose-500/60 hover:bg-[var(--clavion-surface-elevated)] transition-all duration-200 shadow-xs cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
          >
            <div className="flex items-center justify-between w-full mb-2.5">
              <div className="w-8 h-8 rounded-xl bg-rose-500/12 flex items-center justify-center text-rose-600 dark:text-rose-400 group-hover:scale-105 transition-transform">
                <Youtube className="w-4 h-4" />
              </div>
              <ArrowUpRight className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] group-hover:text-rose-600 dark:group-hover:text-rose-400 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
            </div>
            <div className="text-[13.5px] font-semibold text-[var(--clavion-ink)] group-hover:text-rose-600 dark:group-hover:text-rose-400 transition-colors">
              YouTube Cloner
            </div>
            <p className="text-[11.5px] text-[var(--clavion-ink-muted)] leading-relaxed line-clamp-2 mt-1">
              Clone channel DNA, extract viral niches &amp; scripts.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onOpenWorkbench?.('video_editor')}
            className="group flex flex-col text-left p-4 rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)]/92 hover:border-purple-500/60 hover:bg-[var(--clavion-surface-elevated)] transition-all duration-200 shadow-xs cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
          >
            <div className="flex items-center justify-between w-full mb-2.5">
              <div className="w-8 h-8 rounded-xl bg-purple-500/12 flex items-center justify-center text-purple-600 dark:text-purple-400 group-hover:scale-105 transition-transform">
                <Film className="w-4 h-4" />
              </div>
              <ArrowUpRight className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] group-hover:text-purple-600 dark:group-hover:text-purple-400 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
            </div>
            <div className="text-[13.5px] font-semibold text-[var(--clavion-ink)] group-hover:text-purple-600 dark:group-hover:text-purple-400 transition-colors">
              AI Video Editor
            </div>
            <p className="text-[11.5px] text-[var(--clavion-ink-muted)] leading-relaxed line-clamp-2 mt-1">
              Auto-match clips, voiceover &amp; free transitions.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onOpenWorkbench?.('tts')}
            className="group flex flex-col text-left p-4 rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)]/92 hover:border-emerald-500/60 hover:bg-[var(--clavion-surface-elevated)] transition-all duration-200 shadow-xs cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
          >
            <div className="flex items-center justify-between w-full mb-2.5">
              <div className="w-8 h-8 rounded-xl bg-emerald-500/12 flex items-center justify-center text-emerald-600 dark:text-emerald-400 group-hover:scale-105 transition-transform">
                <Volume2 className="w-4 h-4" />
              </div>
              <ArrowUpRight className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] group-hover:text-emerald-600 dark:group-hover:text-emerald-400 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
            </div>
            <div className="text-[13.5px] font-semibold text-[var(--clavion-ink)] group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
              Voice Studio
            </div>
            <p className="text-[11.5px] text-[var(--clavion-ink-muted)] leading-relaxed line-clamp-2 mt-1">
              2,000+ realistic voices &amp; instant MP3 export.
            </p>
          </button>

          <button
            type="button"
            onClick={() =>
              onSelectStarter(
                'Build an interactive 3D WebGL scene using Three.js in one self-contained HTML file for: futuristic cybernetic city with orbit controls.',
                'expert',
              )
            }
            className="group flex flex-col text-left p-4 rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)]/92 hover:border-cyan-500/60 hover:bg-[var(--clavion-surface-elevated)] transition-all duration-200 shadow-xs cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
          >
            <div className="flex items-center justify-between w-full mb-2.5">
              <div className="w-8 h-8 rounded-xl bg-cyan-500/12 flex items-center justify-center text-cyan-700 dark:text-cyan-400 group-hover:scale-105 transition-transform">
                <Code2 className="w-4 h-4" />
              </div>
              <ArrowUpRight className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] group-hover:text-cyan-700 dark:group-hover:text-cyan-400 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
            </div>
            <div className="text-[13.5px] font-semibold text-[var(--clavion-ink)] group-hover:text-cyan-700 dark:group-hover:text-cyan-400 transition-colors">
              3D Canvas &amp; Apps
            </div>
            <p className="text-[11.5px] text-[var(--clavion-ink-muted)] leading-relaxed line-clamp-2 mt-1">
              Live Three.js 3D WebGL worlds &amp; live Canvas apps.
            </p>
          </button>
        </div>

        {/* Filterable Curated Prompts */}
        <div className="space-y-4">
          <div className="flex justify-center max-w-full">
            <div
              className="flex items-center justify-start sm:justify-center gap-3 sm:gap-6 border-b border-[var(--clavion-border)]/70 overflow-x-auto no-scrollbar max-w-full px-1"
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
                    className={`inline-flex items-center gap-1.5 pb-2.5 -mb-px text-[12.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] ${
                      selected
                        ? 'text-[var(--clavion-ink)] border-[var(--clavion-accent)] font-semibold'
                        : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] border-transparent'
                    }`}
                  >
                    <span className="shrink-0">{tab.icon}</span>
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="clavion-card-grid grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
            {visiblePrompts.map((item) => (
              <button
                key={item.title}
                type="button"
                onClick={() => onSelectStarter(item.prompt, item.mode)}
                className="clavion-prompt-card group text-left rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)]/90 backdrop-blur-md p-4 hover:border-[var(--clavion-accent)] hover:bg-[var(--clavion-surface-elevated)] transition-all duration-200 focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] flex flex-col justify-between cursor-pointer shadow-xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-2.5 w-full mb-1.5">
                    <span className="text-[13.5px] font-semibold text-[var(--clavion-ink)] group-hover:text-[var(--clavion-accent-ink)] transition-colors leading-snug">
                      {item.title}
                    </span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] group-hover:text-[var(--clavion-accent-ink)] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 shrink-0 mt-0.5" />
                  </div>
                  <p className="clavion-prompt-desc text-xs text-[var(--clavion-ink-muted)] leading-relaxed line-clamp-2">
                    {item.description}
                  </p>
                </div>
                {item.tag && (
                  <div className="mt-3 text-[11px] font-medium text-[var(--clavion-ink-subtle)]">
                    {item.tag}
                  </div>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
