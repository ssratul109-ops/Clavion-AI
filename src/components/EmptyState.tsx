import {
  ArrowUpRight,
  AudioLines,
  Code2,
  Compass,
  FileSearch,
  Image as ImageIcon,
  Layers,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type { ClavionEngineId, ConversationRecord, IntelligenceMode, ToolPreset } from '../types/clavion';
import { ClavionLogo } from './ClavionLogo';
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
  onOpenAgentWorkspace?: () => void;
  onOpenLiveStudio?: () => void;
  onOpenCommandPalette?: () => void;
  onOpenPrompts?: () => void;
  composerSlot?: ReactNode;
}

function getTimeGreeting(firstName: string): string {
  const hour = new Date().getHours();
  const base =
    hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  return firstName ? `${base}, ${firstName}` : 'What are we building?';
}

export function EmptyState({
  userName,
  activeProjectName,
  isTemporaryChat = false,
  onFocusDraft,
  onOpenWorkbench,
  onOpenAgentWorkspace,
  onOpenLiveStudio,
  onOpenPrompts,
  composerSlot,
}: EmptyStateProps) {
  const firstName = userName ? userName.trim().split(/\s+/)[0] : '';

  const subtitle = isTemporaryChat
    ? 'Messages here are private and will not be saved to history or memory.'
    : activeProjectName
      ? `Working inside ${activeProjectName}`
      : 'Dual-agent Software Factory, cited live research, and multimodal analysis in one calm workspace.';

  const actions = [
    {
      id: 'factory',
      title: 'Software Factory',
      description: 'Builder writes multi-file apps while Verifier audits and repairs defects live.',
      icon: ShieldCheck,
      testId: 'empty-action-factory',
      onClick: () => {
        if (onOpenAgentWorkspace) {
          onOpenAgentWorkspace();
        } else {
          onFocusDraft?.('Build a responsive interactive web application for ', 'expert', 'auto');
        }
      },
    },
    {
      id: 'research',
      title: 'Deep Research',
      description: 'Synthesize complex questions across live web sources with verified citations.',
      icon: Compass,
      testId: 'empty-action-research',
      onClick: () => {
        if (onOpenWorkbench) {
          onOpenWorkbench('deep_research');
        } else {
          onFocusDraft?.('Research with primary citations: ', 'deep_think', 'auto');
        }
      },
    },
    {
      id: 'code',
      title: 'Architecture & Code',
      description: 'Design schemas, API contracts, algorithms, and debug tricky failure modes.',
      icon: Code2,
      testId: 'empty-starter-code',
      onClick: () =>
        onFocusDraft?.('Help me design and write clean production code for: ', 'expert', 'auto'),
    },
    {
      id: 'analyze',
      title: 'Analyze Files',
      description: 'Inspect PDFs, screenshots, spreadsheets, and multi-file codebases cleanly.',
      icon: FileSearch,
      testId: 'empty-starter-analyze',
      onClick: () =>
        onFocusDraft?.(
          'Analyze the attached file(s) and summarize key findings, risks, and next steps.',
          'auto',
          'auto',
        ),
    },
  ];

  return (
    <div className="min-h-full w-full flex flex-col items-center justify-center py-8 sm:py-14 px-4 sm:px-8">
      <div className="w-full max-w-[740px] mx-auto flex flex-col items-center">
        <div className="mb-3.5 text-[var(--clavion-ink)] opacity-90">
          <ClavionLogo size={32} />
        </div>

        <h1 className="clavion-hero-title clavion-editorial-greeting text-[30px] sm:text-[38px] leading-[1.14] text-center mb-2 text-balance">
          {isTemporaryChat ? 'Temporary Chat' : getTimeGreeting(firstName)}
        </h1>

        <p className="text-[13.5px] text-[var(--clavion-ink-muted)] mb-6 text-center max-w-[520px] leading-relaxed">
          {subtitle}
        </p>

        {composerSlot && (
          <div className="w-full max-w-[740px]">{composerSlot}</div>
        )}

        {!isTemporaryChat && (
          <div className="w-full mt-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] overflow-hidden shadow-[var(--clavion-shadow)] divide-y sm:divide-y-0">
              {actions.map((item, idx) => {
                const Icon = item.icon;
                const borderFix =
                  idx === 0
                    ? 'sm:border-b sm:border-r border-[var(--clavion-border)]'
                    : idx === 1
                      ? 'sm:border-b border-[var(--clavion-border)]'
                      : idx === 2
                        ? 'sm:border-r border-[var(--clavion-border)]'
                        : '';
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={item.testId}
                    onClick={item.onClick}
                    className={`group flex items-start justify-between gap-3 p-4 text-left hover:bg-[var(--clavion-surface-hover)]/45 transition-colors cursor-pointer ${borderFix}`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-rail)]/70 flex items-center justify-center shrink-0 text-[var(--clavion-ink-muted)] group-hover:text-[var(--clavion-accent-ink)] group-hover:border-[var(--clavion-accent)]/30 transition-colors mt-0.5">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-[13.5px] font-medium text-[var(--clavion-ink)] leading-snug">
                          {item.title}
                        </div>
                        <div className="text-[12px] text-[var(--clavion-ink-muted)] leading-relaxed line-clamp-2">
                          {item.description}
                        </div>
                      </div>
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-[var(--clavion-ink-subtle)] opacity-0 group-hover:opacity-100 group-hover:text-[var(--clavion-ink)] transition-opacity shrink-0 mt-0.5" />
                  </button>
                );
              })}
            </div>

            {(onOpenLiveStudio || onOpenWorkbench || onOpenPrompts) && (
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[12px] text-[var(--clavion-ink-subtle)]">
                {onOpenLiveStudio && (
                  <button
                    type="button"
                    onClick={onOpenLiveStudio}
                    className="inline-flex items-center gap-1.5 py-1 hover:text-[var(--clavion-ink)] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <AudioLines className="w-3.5 h-3.5 shrink-0" />
                    <span>Voice mode</span>
                  </button>
                )}
                {onOpenWorkbench && (
                  <button
                    type="button"
                    onClick={() => onOpenWorkbench('visual_studio')}
                    className="inline-flex items-center gap-1.5 py-1 hover:text-[var(--clavion-ink)] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>Create images</span>
                  </button>
                )}
                {onOpenWorkbench && (
                  <button
                    type="button"
                    onClick={() => onOpenWorkbench('clavion_space')}
                    className="inline-flex items-center gap-1.5 py-1 hover:text-[var(--clavion-ink)] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Layers className="w-3.5 h-3.5 shrink-0" />
                    <span>Clavion Space</span>
                  </button>
                )}
                {onOpenPrompts && (
                  <button
                    type="button"
                    onClick={onOpenPrompts}
                    className="inline-flex items-center gap-1.5 py-1 hover:text-[var(--clavion-ink)] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>Prompt library</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
