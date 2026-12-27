import {
  AudioLines,
  BookOpen,
  Code2,
  Compass,
  FileSearch,
  Image as ImageIcon,
  Lightbulb,
  PenLine,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type { ClavionEngineId, ConversationRecord, IntelligenceMode, ToolPreset } from '../types/clavion';
import { ClavionLogo } from './ClavionLogo';
import { getEngineCatalogItem } from './ModelSelectorDropdown';
import type { LabTab } from './WorkbenchModal';

export type ClavionPillarId = 'video' | 'youtube' | 'tts' | 'canvas';

interface EmptyStateProps {
  userName?: string;
  activeMode: IntelligenceMode;
  preferredModel?: ClavionEngineId;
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

const SUGGESTED_STARTERS: Array<{
  id: string;
  label: string;
  draft: string;
  mode: IntelligenceMode;
  tool: ToolPreset;
  icon: typeof BookOpen;
}> = [
  {
    id: 'explain',
    label: 'Explain a complex topic',
    draft: 'Explain clearly with first principles and a real example: ',
    mode: 'deep_think',
    tool: 'auto',
    icon: BookOpen,
  },
  {
    id: 'write',
    label: 'Help me write',
    draft: 'Help me write a clear, natural ',
    mode: 'creative',
    tool: 'auto',
    icon: PenLine,
  },
  {
    id: 'analyze',
    label: 'Analyze a document',
    draft: 'Analyze the attached file and summarize key findings, risks, and next steps.',
    mode: 'auto',
    tool: 'auto',
    icon: FileSearch,
  },
  {
    id: 'idea',
    label: 'Generate an idea',
    draft: 'Brainstorm 5 distinct, practical ideas for ',
    mode: 'creative',
    tool: 'auto',
    icon: Lightbulb,
  },
  {
    id: 'code',
    label: 'Help me write code',
    draft: 'Help me design and write clean code for: ',
    mode: 'expert',
    tool: 'auto',
    icon: Code2,
  },
];

export function EmptyState({
  userName,
  preferredModel = 'auto',
  activeMemoryCount,
  activeProjectName,
  isTemporaryChat = false,
  onFocusDraft,
  onOpenWorkbench,
  onOpenLiveStudio,
  composerSlot,
}: EmptyStateProps) {
  const firstName = userName ? userName.trim().split(/\s+/)[0] : '';
  const engineItem = getEngineCatalogItem(preferredModel);

  const subtitle = isTemporaryChat
    ? 'Messages here are private and will not be saved to your history or memory.'
    : activeProjectName
      ? `Working inside ${activeProjectName}`
      : 'Ask anything, analyze files, search the live web, or build with code.';

  return (
    <div className="min-h-full w-full flex flex-col items-center justify-center py-10 sm:py-16 px-4 sm:px-8">
      <div className="w-full max-w-[740px] mx-auto flex flex-col items-center">
        <div className="mb-4 text-[var(--clavion-ink)] opacity-90">
          <ClavionLogo size={34} />
        </div>

        <h1 className="clavion-hero-title clavion-editorial-greeting text-[30px] sm:text-[40px] leading-[1.16] text-center mb-2 text-balance">
          {isTemporaryChat
            ? 'Temporary Chat'
            : firstName
              ? `Ready when you are, ${firstName}`
              : 'Where should we begin?'}
        </h1>

        <p className="text-[13.5px] text-[var(--clavion-ink-muted)] mb-6 text-center max-w-[520px] leading-relaxed">
          {subtitle}
        </p>

        {composerSlot && (
          <div className="w-full max-w-[740px]">{composerSlot}</div>
        )}

        {!isTemporaryChat && (
          <div className="w-full mt-5 space-y-3">
            <nav
              aria-label="Suggested starting prompts"
              className="flex flex-wrap items-center justify-center gap-2"
            >
              {SUGGESTED_STARTERS.map((starter) => {
                const Icon = starter.icon;
                return (
                  <button
                    key={starter.id}
                    type="button"
                    data-testid={`empty-starter-${starter.id}`}
                    onClick={() => onFocusDraft?.(starter.draft, starter.mode, starter.tool)}
                    className="group inline-flex items-center gap-2 px-3.5 min-h-[38px] rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-border-strong)] hover:bg-[var(--clavion-surface-hover)]/80 text-[13px] text-[var(--clavion-ink)] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Icon className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] group-hover:text-[var(--clavion-accent-ink)] transition-colors shrink-0" />
                    <span>{starter.label}</span>
                  </button>
                );
              })}
            </nav>

            {(onOpenLiveStudio || onOpenWorkbench) && (
              <div className="flex flex-wrap items-center justify-center gap-1 sm:gap-2 pt-0.5 text-[12.5px] text-[var(--clavion-ink-subtle)]">
                {onOpenLiveStudio && (
                  <button
                    type="button"
                    onClick={onOpenLiveStudio}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]/65 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <AudioLines className="w-3.5 h-3.5 shrink-0" />
                    <span>Voice mode</span>
                  </button>
                )}
                {onOpenWorkbench && (
                  <button
                    type="button"
                    onClick={() => onOpenWorkbench('visual_studio')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]/65 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>Create images</span>
                  </button>
                )}
                {onOpenWorkbench && (
                  <button
                    type="button"
                    onClick={() => onOpenWorkbench('deep_research')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]/65 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Compass className="w-3.5 h-3.5 shrink-0" />
                    <span>Deep research</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        <div className="mt-4 text-[11.5px] text-[var(--clavion-ink-subtle)] text-center">
          Using <span className="font-medium text-[var(--clavion-ink-muted)]">{engineItem.label}</span>
          {activeMemoryCount > 0 && !isTemporaryChat && (
            <span> · {activeMemoryCount} saved memories active</span>
          )}
        </div>
      </div>
    </div>
  );
}
