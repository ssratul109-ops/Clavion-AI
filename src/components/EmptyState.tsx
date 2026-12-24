import { AudioLines, Compass, Globe, Image as ImageIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import type { ConversationRecord, IntelligenceMode, ToolPreset } from '../types/clavion';
import { ClavionLogo } from './ClavionLogo';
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
  onFocusDraft?: (draft: string, mode?: IntelligenceMode, tool?: ToolPreset) => void;
  onSelectPillar?: (pillar: ClavionPillarId) => void;
  onOpenWorkbench?: (tab?: LabTab) => void;
  onOpenLiveStudio?: () => void;
  onOpenCommandPalette?: () => void;
  onOpenPrompts?: () => void;
  composerSlot?: ReactNode;
}

export function EmptyState({
  activeProjectName,
  isTemporaryChat = false,
  onFocusDraft,
  onOpenWorkbench,
  onOpenLiveStudio,
  composerSlot,
}: EmptyStateProps) {
  const contextNote = isTemporaryChat
    ? 'Not saved to history or memory'
    : activeProjectName || null;

  return (
    <div className="min-h-full w-full flex flex-col items-center justify-center py-12 sm:py-20 px-5 sm:px-8">
      <div className="w-full max-w-[740px] mx-auto flex flex-col items-center">
        <div className="mb-5 text-[var(--clavion-ink)] opacity-90">
          <ClavionLogo size={34} />
        </div>

        <h1 className="clavion-hero-title clavion-editorial-greeting text-[32px] sm:text-[42px] leading-[1.16] text-center mb-3 text-balance">
          {isTemporaryChat ? 'Temporary Chat' : 'Where should we begin?'}
        </h1>

        {contextNote && (
          <p className="text-[12.5px] text-[var(--clavion-ink-subtle)] mb-6 text-center truncate max-w-full">
            {contextNote}
          </p>
        )}

        {!contextNote && <div className="mb-5" />}

        {composerSlot && (
          <div className="w-full max-w-[740px]">{composerSlot}</div>
        )}

        {!isTemporaryChat && (
          <nav
            aria-label="Quick actions"
            className="mt-5 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2"
          >
            {onOpenLiveStudio && (
              <button
                type="button"
                onClick={onOpenLiveStudio}
                className="group inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-[13px] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]/75 transition-colors cursor-pointer whitespace-nowrap"
              >
                <AudioLines className="w-4 h-4 text-[var(--clavion-ink-subtle)] group-hover:text-[var(--clavion-ink)] transition-colors shrink-0" />
                <span>Voice</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onFocusDraft?.('', 'research', 'search')}
              className="group inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-[13px] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]/75 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Globe className="w-4 h-4 text-[var(--clavion-ink-subtle)] group-hover:text-[var(--clavion-ink)] transition-colors shrink-0" />
              <span>Search the web</span>
            </button>

            {onOpenWorkbench && (
              <button
                type="button"
                onClick={() => onOpenWorkbench('visual_studio')}
                className="group inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-[13px] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]/75 transition-colors cursor-pointer whitespace-nowrap"
              >
                <ImageIcon className="w-4 h-4 text-[var(--clavion-ink-subtle)] group-hover:text-[var(--clavion-ink)] transition-colors shrink-0" />
                <span>Images</span>
              </button>
            )}

            {onOpenWorkbench && (
              <button
                type="button"
                onClick={() => onOpenWorkbench('deep_research')}
                className="group inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-[13px] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]/75 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Compass className="w-4 h-4 text-[var(--clavion-ink-subtle)] group-hover:text-[var(--clavion-ink)] transition-colors shrink-0" />
                <span>Deep research</span>
              </button>
            )}
          </nav>
        )}
      </div>
    </div>
  );
}
