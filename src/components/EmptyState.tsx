import { Globe, Image as ImageIcon, PenLine } from 'lucide-react';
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
  onOpenCommandPalette?: () => void;
  onOpenPrompts?: () => void;
  composerSlot?: ReactNode;
}

export function EmptyState({
  activeProjectName,
  isTemporaryChat = false,
  onFocusDraft,
  onOpenWorkbench,
  composerSlot,
}: EmptyStateProps) {
  const contextNote = isTemporaryChat
    ? 'Temporary Chat · Not saved to history or memory'
    : activeProjectName
      ? activeProjectName
      : null;

  return (
    <div className="min-h-full w-full flex flex-col items-center justify-center px-4 sm:px-6 pt-4 pb-10 sm:py-12">
      <div className="w-full max-w-[740px] mx-auto flex flex-col items-center">
        <div className="mb-3.5 text-[var(--clavion-ink)] opacity-90">
          <ClavionLogo size={34} />
        </div>
        {contextNote && (
          <p className="text-[12.5px] text-[var(--clavion-ink-subtle)] mb-2 text-center truncate max-w-full">
            {contextNote}
          </p>
        )}

        <h1 className="clavion-hero-title font-sans text-[26px] sm:text-[30px] font-medium tracking-[-0.025em] leading-[1.2] text-center mb-6 sm:mb-7">
          {isTemporaryChat ? 'Temporary Chat' : 'Where should we begin?'}
        </h1>

        {composerSlot && <div className="w-full">{composerSlot}</div>}

        {/* Unboxed minimal quick actions directly beneath pill composer */}
        <nav
          aria-label="Quick actions"
          className="mt-6 w-full max-w-[680px] flex flex-col items-start gap-1.5 pl-1 sm:pl-3"
        >
          {onOpenWorkbench && (
            <button
              type="button"
              onClick={() => onOpenWorkbench('visual_studio')}
              className="group inline-flex items-center gap-3 px-2.5 py-2 rounded-xl text-[14px] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]/65 transition-colors cursor-pointer"
            >
              <ImageIcon className="w-[17px] h-[17px] text-[var(--clavion-ink-subtle)] group-hover:text-[var(--clavion-ink)] transition-colors shrink-0" />
              <span>Create an image or studio visual</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onFocusDraft?.('Help me write and refine: ', 'creative')}
            className="group inline-flex items-center gap-3 px-2.5 py-2 rounded-xl text-[14px] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]/65 transition-colors cursor-pointer"
          >
            <PenLine className="w-[17px] h-[17px] text-[var(--clavion-ink-subtle)] group-hover:text-[var(--clavion-ink)] transition-colors shrink-0" />
            <span>Write or edit</span>
          </button>

          <button
            type="button"
            onClick={() => onFocusDraft?.('', 'research', 'search')}
            className="group inline-flex items-center gap-3 px-2.5 py-2 rounded-xl text-[14px] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]/65 transition-colors cursor-pointer"
          >
            <Globe className="w-[17px] h-[17px] text-[var(--clavion-ink-subtle)] group-hover:text-[var(--clavion-ink)] transition-colors shrink-0" />
            <span>Search the web</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
