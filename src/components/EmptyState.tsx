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

const STUDIO_LINKS: Array<{ id: LabTab; label: string }> = [
  { id: 'autopilot', label: 'Multi-AI & Factory' },
  { id: 'video_editor', label: 'Video Editor' },
  { id: 'tts', label: 'Voice Studio' },
  { id: 'plugins', label: 'All tools' },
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
    <div className="min-h-full w-full flex flex-col items-center justify-center px-6 py-16">
      <div className="w-full max-w-xl mx-auto text-center space-y-6">
        {contextNote && (
          <p className="text-xs text-[var(--clavion-ink-subtle)]">{contextNote}</p>
        )}

        <h1
          className="clavion-hero-title font-display font-semibold tracking-[-0.025em] leading-[1.12]"
          style={{ fontSize: 'clamp(1.9rem, 1.4rem + 1.85vw, 2.85rem)' }}
        >
          {firstName ? `${timeGreeting}, ${firstName}.` : 'What should we work on?'}
        </h1>

        <p className="text-[14.5px] text-[var(--clavion-ink-muted)] leading-relaxed max-w-md mx-auto">
          One quiet workspace for deep thinking, verified research, code, voice, and media.
        </p>

        {onOpenWorkbench && (
          <nav
            aria-label="Quick studios"
            className="pt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-[13px] text-[var(--clavion-ink-subtle)]"
          >
            {STUDIO_LINKS.map((item, idx) => (
              <span key={item.id} className="inline-flex items-center gap-4">
                {idx > 0 && (
                  <span aria-hidden="true" className="opacity-35 select-none">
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

        <p className="pt-4 text-[11.5px] text-[var(--clavion-ink-subtle)]/75 tracking-[0.01em] select-none">
          Type <span className="font-mono-code">/</span> for commands ·{' '}
          <span className="font-mono-code">⌘K</span> to search ·{' '}
          <span className="font-mono-code">Alt+M</span> to switch mode
        </p>
      </div>
    </div>
  );
}
