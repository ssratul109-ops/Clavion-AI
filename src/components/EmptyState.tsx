import { useMemo } from 'react';
import type { ConversationRecord, IntelligenceMode } from '../types/clavion';
import type { LabTab } from './WorkbenchModal';

export type ClavionPillarId = 'video' | 'youtube' | 'tts' | 'canvas';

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

const STUDIO_LINKS: Array<{ id: LabTab; label: string; mobileLabel: string; hint: string }> = [
  { id: 'autopilot', label: 'Multi-AI & Factory', mobileLabel: 'Multi-AI', hint: 'Team & workflows' },
  { id: 'video_editor', label: 'Video Editor', mobileLabel: 'Video', hint: 'Clips & cuts' },
  { id: 'tts', label: 'Voice Studio', mobileLabel: 'Voice', hint: 'Audio & MP3' },
  { id: 'plugins', label: 'All tools', mobileLabel: 'All tools', hint: 'Docs & helpers' },
];

export function EmptyState({
  userName,
  activeProjectName,
  isTemporaryChat = false,
  onOpenWorkbench,
}: EmptyStateProps) {
  const firstName = userName?.trim().split(/\s+/)[0];

  const timeGreeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  }, []);

  const contextNote = isTemporaryChat
    ? 'Private temporary session'
    : activeProjectName
      ? activeProjectName
      : null;

  return (
    <>
      {/* Dedicated calm, airy mobile home screen (<= 639px) */}
      <div className="sm:hidden min-h-full w-full flex flex-col items-center justify-center px-6 pt-4 pb-10">
        <div className="w-full max-w-[336px] mx-auto text-center">
          {contextNote && (
            <p className="text-[12px] text-[var(--clavion-ink-subtle)] mb-3 truncate">
              {contextNote}
            </p>
          )}

          <h1
            className="clavion-hero-title font-display font-semibold tracking-[-0.025em] leading-[1.18]"
            style={{ fontSize: 'clamp(1.65rem, 7.2vw, 2.05rem)' }}
          >
            {firstName ? `${timeGreeting}, ${firstName}.` : 'What should we work on?'}
          </h1>

          {onOpenWorkbench && (
            <nav
              aria-label="Quick studios"
              className="pt-8 grid grid-cols-2 gap-2.5 text-left"
            >
              {STUDIO_LINKS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpenWorkbench(item.id)}
                  className="min-h-[60px] px-4 py-3 rounded-2xl border border-[var(--clavion-border)]/85 bg-[var(--clavion-surface)]/55 flex flex-col justify-center gap-0.5 active:scale-[0.98] transition-transform cursor-pointer"
                >
                  <span className="text-[13.5px] font-medium text-[var(--clavion-ink)] leading-tight truncate">
                    {item.mobileLabel}
                  </span>
                  <span className="text-[11.5px] text-[var(--clavion-ink-subtle)] leading-tight truncate">
                    {item.hint}
                  </span>
                </button>
              ))}
            </nav>
          )}
        </div>
      </div>

      {/* Exact original desktop home screen (>= 640px) */}
      <div className="hidden sm:flex min-h-full w-full flex-col items-center justify-center px-6 py-16">
        <div className="w-full max-w-xl mx-auto text-center space-y-5">
          {contextNote && (
            <p className="text-xs text-[var(--clavion-ink-subtle)]">{contextNote}</p>
          )}

          <h1
            className="clavion-hero-title font-display font-semibold tracking-[-0.025em] leading-[1.12]"
            style={{ fontSize: 'clamp(1.9rem, 1.4rem + 1.85vw, 2.85rem)' }}
          >
            {firstName ? `${timeGreeting}, ${firstName}.` : 'What should we work on?'}
          </h1>

          {onOpenWorkbench && (
            <nav
              aria-label="Quick studios"
              className="pt-1 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-[13px] text-[var(--clavion-ink-subtle)]"
            >
              {STUDIO_LINKS.map((item, idx) => (
                <span key={item.id} className="inline-flex items-center gap-4">
                  {idx > 0 && (
                    <span aria-hidden="true" className="hidden sm:inline opacity-35 select-none">
                      ·
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenWorkbench(item.id)}
                    className="hover:text-[var(--clavion-ink)] underline-offset-4 hover:underline transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {item.label}
                  </button>
                </span>
              ))}
            </nav>
          )}
        </div>
      </div>
    </>
  );
}
