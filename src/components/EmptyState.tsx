import { ArrowUpRight, Bookmark, BookOpen, Clock, Compass, Languages, MessageSquare, Search, Sparkles } from 'lucide-react';
import { motion, MotionConfig } from 'motion/react';
import { useMemo, type MouseEvent, type ReactNode } from 'react';
import type { ConversationRecord, IntelligenceMode } from '../types/clavion';
import { IntelligenceOrb } from './IntelligenceOrb';
import type { LabTab } from './WorkbenchModal';

const LINEAR_EASE = [0.16, 1, 0.3, 1] as const;

export type ClavionPillarId = 'video' | 'youtube' | 'tts' | 'canvas';

interface QuickStarter {
  id: string;
  label: string;
  modeLabel: string;
  icon: ReactNode;
  prompt: string;
  mode: IntelligenceMode;
}

const QUICK_STARTERS: QuickStarter[] = [
  {
    id: 'cosmos',
    label: 'Build a tiny interactive 3D planet scene',
    modeLabel: 'Creative code · Three.js',
    icon: <Sparkles className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)] shrink-0" />,
    prompt:
      'Build an interactive 3D WebGL cosmos scene using Three.js (import * as THREE from "three" and OrbitControls from "three/addons/controls/OrbitControls.js") in one HTML file with starfield and planet orbits.',
    mode: 'expert',
  },
  {
    id: 'models',
    label: 'Compare the newest open coding models in plain English',
    modeLabel: 'Web research · With sources',
    icon: <BookOpen className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)] shrink-0" />,
    prompt:
      'Summarize the latest open-weights coding and reasoning models released recently, comparing their architecture, token efficiency, and deployment trade-offs with verified sources.',
    mode: 'research',
  },
  {
    id: 'notify',
    label: 'Help me design a reliable notification system',
    modeLabel: 'Deep thinking · Planning',
    icon: <Compass className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)] shrink-0" />,
    prompt:
      'Design a resilient event-driven notification service that handles 10,000 events per second with idempotency, backpressure, and dead-letter recovery.',
    mode: 'deep_think',
  },
  {
    id: 'bangla',
    label: 'বাংলায় ৩০ দিনের ইউটিউব চ্যানেল গ্রোথ প্ল্যান বানিয়ে দাও',
    modeLabel: 'বাংলা · সহজ গাইড',
    icon: <Languages className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)] shrink-0" />,
    prompt:
      'বাংলায় একটি কমপ্লিট ইউটিউব চ্যানেল গ্রোথ ব্লুপ্রিন্ট তৈরি করো—কীভাবে প্রথম ৩০ দিনে ১০০০ সাবস্ক্রাইবার ও হাই রিটেনশন শর্টস তৈরি করা যায়।',
    mode: 'expert',
  },
];

interface StudioCell {
  id: LabTab;
  title: string;
}

const STUDIO_CELLS: StudioCell[] = [
  { id: 'frontier', title: 'Smart Assistant' },
  { id: 'youtube', title: 'YouTube Helper' },
  { id: 'video_editor', title: 'Video Editor' },
  { id: 'tts', title: 'Voice Studio' },
];

function handleSpotlightMove(e: MouseEvent<HTMLElement>) {
  const rect = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
  e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
}

function formatRelativeShort(ms: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 172800) return 'Yesterday';
  return `${Math.floor(diffSec / 86400)}d ago`;
}

interface EmptyStateProps {
  userName?: string;
  activeMode: IntelligenceMode;
  activeMemoryCount: number;
  activeProjectName?: string;
  isTemporaryChat?: boolean;
  recentConversations?: ConversationRecord[];
  onSelectConversation?: (id: string) => void;
  onSelectStarter: (prompt: string, mode: IntelligenceMode) => void;
  onSelectPillar?: (pillar: ClavionPillarId) => void;
  onOpenWorkbench?: (tab?: LabTab) => void;
  onOpenCommandPalette?: () => void;
  onOpenPrompts?: () => void;
}

export function EmptyState({
  userName,
  activeMode,
  activeMemoryCount,
  activeProjectName,
  isTemporaryChat = false,
  recentConversations = [],
  onSelectConversation,
  onSelectStarter,
  onOpenWorkbench,
  onOpenCommandPalette,
  onOpenPrompts,
}: EmptyStateProps) {
  const firstName = userName?.trim().split(/\s+/)[0];

  const timeGreeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  }, []);

  const metaParts = [
    isTemporaryChat ? 'Temporary private session' : null,
    activeProjectName ? `Workspace: ${activeProjectName}` : null,
    !isTemporaryChat && activeMemoryCount > 0 ? `${activeMemoryCount} memories active` : null,
  ].filter(Boolean);

  return (
    <MotionConfig reducedMotion="user">
      <div className="clavion-home-shell relative z-10 min-h-full w-full flex flex-col px-5 sm:px-10 py-6 sm:py-10">
        {/* Vercel Architectural Hairline Coordinate Grid */}
        <div
          className="clavion-vercel-grid pointer-events-none absolute inset-0 -z-10"
          aria-hidden="true"
        />

        <div className="clavion-home-stack my-auto max-w-[1040px] w-full mx-auto flex flex-col gap-9 sm:gap-11">
          {/* Linear × Stripe Precision Hero */}
          <section className="clavion-home-hero relative flex flex-col items-center text-center gap-3.5 pt-2">
            <div
              className="pointer-events-none absolute left-1/2 top-[16%] -translate-x-1/2 -translate-y-1/2 w-[380px] h-[140px] rounded-full blur-3xl -z-10 opacity-45 dark:opacity-75"
              style={{
                background:
                  'radial-gradient(ellipse at center, var(--clavion-spotlight) 0%, transparent 72%)',
              }}
              aria-hidden="true"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.48, ease: LINEAR_EASE }}
            >
              <IntelligenceOrb mode={activeMode} />
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.06, ease: LINEAR_EASE }}
              className="space-y-3 pt-1 max-w-2xl"
            >
              <h1
                className="clavion-hero-title font-display font-semibold tracking-[-0.02em] leading-[1.12]"
                style={{ fontSize: 'clamp(1.95rem, 1.38rem + 2vw, 3rem)' }}
              >
                {firstName ? `${timeGreeting}, ${firstName}.` : 'What can we make together?'}
              </h1>
              <p className="text-[14.5px] sm:text-[16px] text-[var(--clavion-ink-muted)] max-w-lg mx-auto leading-relaxed">
                Ask anything, write naturally, edit videos, or turn scripts into warm, lifelike voices — all in one calm space.
              </p>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.46, delay: 0.12, ease: LINEAR_EASE }}
              className="flex flex-wrap items-center justify-center gap-3 pt-1 text-xs text-[var(--clavion-ink-subtle)]"
            >
              {onOpenCommandPalette && (
                <button
                  type="button"
                  onClick={onOpenCommandPalette}
                  className="group inline-flex items-center gap-2.5 px-4 py-2 rounded-xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0"
                  style={{ boxShadow: '0 1px 0 0 var(--clavion-specular) inset' }}
                >
                  <Search className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] group-hover:text-[var(--clavion-accent-ink)] transition-colors" />
                  <span>Search chats or open a tool</span>
                  <kbd className="clavion-kbd ml-0.5">⌘K</kbd>
                </button>
              )}
              {onOpenPrompts && (
                <button
                  type="button"
                  onClick={onOpenPrompts}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Bookmark className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />
                  <span>Saved prompts</span>
                </button>
              )}
              {metaParts.length > 0 && (
                <span className="tabular-nums whitespace-nowrap">{metaParts.join(' · ')}</span>
              )}
            </motion.div>
          </section>

          {/* Continue Where You Left Off */}
          {!isTemporaryChat && recentConversations.length > 0 && onSelectConversation && (
            <motion.section
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.14, ease: LINEAR_EASE }}
              className="space-y-2.5"
            >
              <div className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--clavion-ink-subtle)] px-1">
                <Clock className="w-3.5 h-3.5" />
                <span>Pick up where you left off</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                {recentConversations.slice(0, 3).map((conv) => (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => onSelectConversation(conv.id)}
                    className="group flex flex-col justify-between gap-2 text-left p-3.5 rounded-2xl border border-[var(--clavion-border)] hover:border-[var(--clavion-border-strong)] bg-[var(--clavion-surface)] hover:bg-[var(--clavion-surface-elevated)] transition-colors cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 min-w-0 text-[13px] font-semibold text-[var(--clavion-ink)] group-hover:text-[var(--clavion-accent-ink)] transition-colors">
                        <MessageSquare className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] shrink-0" />
                        <span className="truncate">{conv.title || 'Untitled chat'}</span>
                      </span>
                      <span className="text-[11px] text-[var(--clavion-ink-subtle)] tabular-nums shrink-0">
                        {formatRelativeShort(conv.updatedAtMs)}
                      </span>
                    </div>
                    {conv.lastMessagePreview && (
                      <p className="text-[12px] text-[var(--clavion-ink-muted)] line-clamp-1 leading-snug">
                        {conv.lastMessagePreview}
                      </p>
                    )}
                  </button>
                ))}
              </div>
            </motion.section>
          )}

          {/* Quiet Studio Shortcut Row */}
          {onOpenWorkbench && (
            <motion.nav
              aria-label="Studio shortcuts"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.44, delay: 0.16, ease: LINEAR_EASE }}
              className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[13px]"
            >
              {STUDIO_CELLS.map((cell, idx) => (
                <div key={cell.id} className="inline-flex items-center gap-5">
                  {idx > 0 && (
                    <span aria-hidden="true" className="hidden sm:inline text-[var(--clavion-border-strong)] select-none">
                      ·
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenWorkbench(cell.id)}
                    className="group inline-flex items-center gap-1 font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:underline underline-offset-4 decoration-[var(--clavion-border-strong)] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>{cell.title}</span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] group-hover:text-[var(--clavion-accent-ink)] transition-colors" />
                  </button>
                </div>
              ))}
            </motion.nav>
          )}

          {/* Friendly Idea Starters */}
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.48, delay: 0.22, ease: LINEAR_EASE }}
            className="grid grid-cols-1 md:grid-cols-2 border-t border-[var(--clavion-border)]"
          >
            {QUICK_STARTERS.map((starter, idx) => (
              <button
                key={starter.id}
                type="button"
                onMouseMove={handleSpotlightMove}
                onClick={() => onSelectStarter(starter.prompt, starter.mode)}
                className={`clavion-spotlight-card group flex items-center justify-between gap-4 px-4 py-4 text-left border-b border-[var(--clavion-border)] ${
                  idx % 2 === 0 ? 'md:border-r md:border-[var(--clavion-border)]' : ''
                } hover:bg-[var(--clavion-surface-hover)] transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--clavion-accent)]`}
              >
                <div className="relative z-10 flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[var(--clavion-accent-soft)] flex items-center justify-center shrink-0">
                    {starter.icon}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-medium text-[var(--clavion-ink)] truncate group-hover:text-[var(--clavion-accent-ink)] transition-colors">
                      {starter.label}
                    </div>
                    <div className="text-[12px] text-[var(--clavion-ink-subtle)] truncate mt-0.5">
                      {starter.modeLabel}
                    </div>
                  </div>
                </div>
                <ArrowUpRight className="relative z-10 w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all duration-150 shrink-0" />
              </button>
            ))}
          </motion.section>
        </div>
      </div>
    </MotionConfig>
  );
}
