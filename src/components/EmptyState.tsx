import { Atom, Calculator, Globe, Image as ImageIcon, Kanban, LayoutDashboard, Radio } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import type { ConversationRecord, IntelligenceMode, ToolPreset } from '../types/clavion';
import {
  loadPersonalization,
  PERSONA_PROFILES,
  savePersonalization,
  type PersonalizationState,
} from '../lib/personalizationStore';
import { AdaptiveDesktop } from './AdaptiveDesktop';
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
  recentConversations = [],
  onSelectConversation,
  onSelectStarter,
  onFocusDraft,
  onOpenWorkbench,
  onOpenLiveStudio,
  composerSlot,
}: EmptyStateProps) {
  const [personalization, setPersonalization] = useState<PersonalizationState>(() =>
    loadPersonalization(),
  );

  useEffect(() => {
    const sync = () => setPersonalization(loadPersonalization());
    window.addEventListener('clavion:personalization-updated', sync);
    return () => window.removeEventListener('clavion:personalization-updated', sync);
  }, []);

  const updatePersonalization = (next: PersonalizationState) => {
    setPersonalization(next);
    savePersonalization(next);
  };

  const profile = PERSONA_PROFILES[personalization.persona];
  const isAdaptive = personalization.layoutMode === 'adaptive' && !isTemporaryChat;

  const contextNote = isTemporaryChat
    ? 'Temporary Chat · Not saved to history or memory'
    : activeProjectName
      ? activeProjectName
      : null;

  return (
    <div
      className={`min-h-full w-full flex flex-col items-center ${
        isAdaptive ? 'justify-start pt-10 sm:pt-14 pb-24' : 'justify-center py-12 sm:py-20'
      } px-5 sm:px-8`}
    >
      <div
        className={`w-full ${
          isAdaptive ? 'max-w-[1040px]' : 'max-w-[740px]'
        } mx-auto flex flex-col items-center`}
      >
        {/* Brand emblem + refined hero title */}
        <div className="mb-5 text-[var(--clavion-ink)] opacity-90">
          <ClavionLogo size={36} />
        </div>

        {contextNote && (
          <p className="text-[12.5px] text-[var(--clavion-ink-subtle)] mb-2.5 text-center truncate max-w-full">
            {contextNote}
          </p>
        )}

        <h1 className="clavion-hero-title font-sans text-[28px] sm:text-[34px] font-medium tracking-[-0.03em] leading-[1.18] text-center mb-6 text-balance">
          {isTemporaryChat ? 'Temporary Chat' : profile.greeting}
        </h1>

        {/* Clean segmented mode switcher */}
        {!isTemporaryChat && (
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--clavion-surface-subtle)]/90 border border-[var(--clavion-border)]/70 mb-8">
            <button
              type="button"
              onClick={() =>
                updatePersonalization({ ...personalization, layoutMode: 'minimal' })
              }
              className={`px-3.5 py-1.5 rounded-lg text-[12.5px] font-medium transition-all duration-150 cursor-pointer whitespace-nowrap ${
                !isAdaptive
                  ? 'bg-[var(--clavion-surface)] text-[var(--clavion-ink)] shadow-xs'
                  : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
              }`}
            >
              Minimal chat
            </button>
            <button
              type="button"
              onClick={() =>
                updatePersonalization({ ...personalization, layoutMode: 'adaptive' })
              }
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[12.5px] font-medium transition-all duration-150 cursor-pointer whitespace-nowrap ${
                isAdaptive
                  ? 'bg-[var(--clavion-surface)] text-[var(--clavion-ink)] shadow-xs'
                  : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
              }`}
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              <span>Adaptive Desktop</span>
            </button>
          </div>
        )}

        {composerSlot && (
          <div className="w-full max-w-[740px]">{composerSlot}</div>
        )}

        {isAdaptive ? (
          <AdaptiveDesktop
            personalization={personalization}
            onUpdatePersonalization={updatePersonalization}
            recentConversations={recentConversations}
            onSelectConversation={(id) => onSelectConversation?.(id)}
            onOpenWorkbench={(tab) => onOpenWorkbench?.(tab)}
            onOpenLiveStudio={() => onOpenLiveStudio?.()}
            onSelectStarter={onSelectStarter}
          />
        ) : (
          /* Symmetric 3x2 / 2x3 unboxed quick actions with generous breathing room */
          <nav
            aria-label="Quick actions"
            className="mt-10 w-full max-w-[700px] grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-x-5 gap-y-2.5"
          >
            {onOpenWorkbench && (
              <button
                type="button"
                onClick={() => onOpenWorkbench('intelligent_ui')}
                className="group flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-[13.5px] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]/65 transition-colors cursor-pointer text-left whitespace-nowrap"
              >
                <Calculator className="w-[15px] h-[15px] text-[var(--clavion-ink-subtle)] group-hover:text-[var(--clavion-ink)] transition-colors shrink-0" />
                <span className="truncate">Intelligent UI</span>
              </button>
            )}

            {onOpenWorkbench && (
              <button
                type="button"
                onClick={() => onOpenWorkbench('clavion_space')}
                className="group flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-[13.5px] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]/65 transition-colors cursor-pointer text-left whitespace-nowrap"
              >
                <Kanban className="w-[15px] h-[15px] text-[var(--clavion-ink-subtle)] group-hover:text-[var(--clavion-ink)] transition-colors shrink-0" />
                <span className="truncate">Clavion Space</span>
              </button>
            )}

            {onOpenWorkbench && (
              <button
                type="button"
                onClick={() => onOpenWorkbench('virtual_lab')}
                className="group flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-[13.5px] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]/65 transition-colors cursor-pointer text-left whitespace-nowrap"
              >
                <Atom className="w-[15px] h-[15px] text-[var(--clavion-ink-subtle)] group-hover:text-[var(--clavion-ink)] transition-colors shrink-0" />
                <span className="truncate">3D Virtual Lab</span>
              </button>
            )}

            {onOpenWorkbench && (
              <button
                type="button"
                onClick={() => onOpenWorkbench('creative_studio')}
                className="group flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-[13.5px] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]/65 transition-colors cursor-pointer text-left whitespace-nowrap"
              >
                <ImageIcon className="w-[15px] h-[15px] text-[var(--clavion-ink-subtle)] group-hover:text-[var(--clavion-ink)] transition-colors shrink-0" />
                <span className="truncate">Creative Studio</span>
              </button>
            )}

            {onOpenLiveStudio && (
              <button
                type="button"
                onClick={onOpenLiveStudio}
                className="group flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-[13.5px] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]/65 transition-colors cursor-pointer text-left whitespace-nowrap"
              >
                <Radio className="w-[15px] h-[15px] text-[var(--clavion-ink-subtle)] group-hover:text-[var(--clavion-ink)] transition-colors shrink-0" />
                <span className="truncate">Voice & Video</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onFocusDraft?.('', 'research', 'search')}
              className="group flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-[13.5px] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]/65 transition-colors cursor-pointer text-left whitespace-nowrap"
            >
              <Globe className="w-[15px] h-[15px] text-[var(--clavion-ink-subtle)] group-hover:text-[var(--clavion-ink)] transition-colors shrink-0" />
              <span className="truncate">Search the web</span>
            </button>
          </nav>
        )}
      </div>
    </div>
  );
}
