import {
  Brain,
  Check,
  Cpu,
  EyeOff,
  Film,
  FlaskConical,
  FolderKanban,
  MessageSquare,
  Monitor,
  Palette,
  Plug,
  Plus,
  Radio,
  Search,
  Settings,
  Smartphone,
  Sparkles,
  Volume2,
  X,
  Youtube,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type {
  ClavionEngineId,
  ConversationRecord,
  ThemePreference,
} from '../types/clavion';
import type { LabTab } from './WorkbenchModal';

interface CommandActionItem {
  id: string;
  section: string;
  label: string;
  hint?: string;
  icon: ReactNode;
  active?: boolean;
  onExecute: () => void;
}

interface CommandPaletteModalProps {
  open: boolean;
  onClose: () => void;
  conversations: ConversationRecord[];
  activeConversationId: string | null;
  preferredModel: ClavionEngineId;
  themePref: ThemePreference;
  onNewChat: () => void;
  onStartTemporaryChat: () => void;
  onSelectConversation: (id: string) => void;
  onOpenWorkbench: (tab: LabTab) => void;
  onOpenLiveStudio: () => void;
  onOpenProjects: () => void;
  onOpenMemory: () => void;
  onOpenSettings: () => void;
  onSelectEngine: (engine: ClavionEngineId) => void;
  onSelectTheme: (theme: ThemePreference) => void;
}

const ENGINES: Array<{ id: ClavionEngineId; label: string; hint: string }> = [
  { id: 'auto', label: 'Clavion Brain (Auto)', hint: 'Smart multi-engine router' },
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen', hint: 'Flagship deep reasoning & accuracy' },
  { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash', hint: 'Fast Pro multimodal & coding' },
  { id: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash', hint: 'Balanced web search & docs' },
  { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash-Lite', hint: 'Instant ultra-fast responses' },
  { id: 'gemma-4-31b-it', label: 'Gemma 4 31B (Open)', hint: 'Open-weights reasoning model' },
];

const THEMES: Array<{ id: ThemePreference; label: string; hint: string }> = [
  { id: 'dark', label: 'Midnight Obsidian (Dark)', hint: 'High-contrast obsidian workspace' },
  { id: 'light', label: 'Classic Ivory (Light)', hint: 'Clean daylight editorial canvas' },
  { id: 'golden', label: 'Golden Parchment', hint: 'Warm amber light studio' },
  { id: 'system', label: 'Match System Theme', hint: 'Follow OS light or dark mode' },
];

export function CommandPaletteModal({
  open,
  onClose,
  conversations,
  activeConversationId,
  preferredModel,
  themePref,
  onNewChat,
  onStartTemporaryChat,
  onSelectConversation,
  onOpenWorkbench,
  onOpenLiveStudio,
  onOpenProjects,
  onOpenMemory,
  onOpenSettings,
  onSelectEngine,
  onSelectTheme,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const allItems = useMemo<CommandActionItem[]>(() => {
    const items: CommandActionItem[] = [
      {
        id: 'act_new_chat',
        section: 'Quick Actions',
        label: 'New Conversation',
        hint: 'Start a clean thread',
        icon: <Plus className="w-4 h-4 text-[var(--clavion-accent-ink)]" />,
        onExecute: onNewChat,
      },
      {
        id: 'act_temp_chat',
        section: 'Quick Actions',
        label: 'New Private Temporary Chat',
        hint: 'Not saved to history or memory',
        icon: <EyeOff className="w-4 h-4 text-[var(--clavion-ink-muted)]" />,
        onExecute: onStartTemporaryChat,
      },
      {
        id: 'studio_frontier',
        section: 'Studios & Tools',
        label: 'Open Frontier Stateful Chain',
        hint: 'Gemini 4 free-tier Interactions API with live thinking stream, Search & Python',
        icon: <Sparkles className="w-4 h-4 text-[var(--clavion-accent-ink)]" />,
        onExecute: () => onOpenWorkbench('frontier'),
      },
      {
        id: 'studio_plugins',
        section: 'Studios & Tools',
        label: 'Open Free Plugins Hub',
        hint: 'Toggle 27 free plugins: HyperFrames, Books, Python, Three.js, Maps & 50-File Reader',
        icon: <Plug className="w-4 h-4 text-[var(--clavion-accent-ink)]" />,
        onExecute: () => onOpenWorkbench('plugins'),
      },
      {
        id: 'studio_video',
        section: 'Studios & Tools',
        label: 'Open AI Video Editor (HyperFrames)',
        hint: 'Match clips, images, voiceovers & free LUT/VFX transitions',
        icon: <Film className="w-4 h-4 text-purple-600 dark:text-purple-400" />,
        onExecute: () => onOpenWorkbench('video_editor'),
      },
      {
        id: 'studio_youtube',
        section: 'Studios & Tools',
        label: 'Open YouTube Channel Cloner',
        hint: 'Clone channel DNA, find viral niches & write scripts',
        icon: <Youtube className="w-4 h-4 text-rose-600 dark:text-rose-400" />,
        onExecute: () => onOpenWorkbench('youtube'),
      },
      {
        id: 'studio_tts',
        section: 'Studios & Tools',
        label: 'Open Voice Studio (MP3)',
        hint: '2,000+ realistic voices with MP3 export',
        icon: <Volume2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
        onExecute: () => onOpenWorkbench('tts'),
      },
      {
        id: 'studio_live',
        section: 'Studios & Tools',
        label: 'Open Live Vision & Voice Studio',
        hint: 'Real-time voice conversation & camera sharing',
        icon: <Radio className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />,
        onExecute: onOpenLiveStudio,
      },
      {
        id: 'studio_apex_core',
        section: 'Studios & Tools',
        label: 'Open 8-Pillar Apex Core',
        hint: 'Parallel DAG, Synthetic/Edge, Vector Memory & Self-Healing',
        icon: <Cpu className="w-4 h-4 text-[var(--clavion-accent-ink)]" />,
        onExecute: () => onOpenWorkbench('apex_core'),
      },
      {
        id: 'studio_research',
        section: 'Studios & Tools',
        label: 'Open Intelligence Lab',
        hint: 'Deep research, structured extraction & quality audits',
        icon: <FlaskConical className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
        onExecute: () => onOpenWorkbench('deep_research'),
      },
      {
        id: 'ws_projects',
        section: 'Workspace',
        label: 'Manage Project Workspaces',
        hint: 'Group chats with custom instructions',
        icon: <FolderKanban className="w-4 h-4 text-[var(--clavion-ink-muted)]" />,
        onExecute: onOpenProjects,
      },
      {
        id: 'ws_memory',
        section: 'Workspace',
        label: 'View Persistent Memory',
        hint: 'Inspect or edit saved facts and preferences',
        icon: <Brain className="w-4 h-4 text-[var(--clavion-ink-muted)]" />,
        onExecute: onOpenMemory,
      },
      {
        id: 'ws_settings',
        section: 'Workspace',
        label: 'Install App / Download Android APK',
        hint: 'Install PWA or export signed Android APK build kit & Settings',
        icon: <Smartphone className="w-4 h-4 text-[var(--clavion-accent-ink)]" />,
        onExecute: onOpenSettings,
      },
    ];

    for (const conv of conversations.slice(0, 12)) {
      items.push({
        id: `conv_${conv.id}`,
        section: 'Conversations',
        label: conv.title || 'Untitled conversation',
        hint: conv.lastMessagePreview || 'Open conversation thread',
        active: conv.id === activeConversationId,
        icon: <MessageSquare className="w-4 h-4 text-[var(--clavion-ink-subtle)]" />,
        onExecute: () => onSelectConversation(conv.id),
      });
    }

    for (const eng of ENGINES) {
      items.push({
        id: `eng_${eng.id}`,
        section: 'Switch AI Engine',
        label: eng.label,
        hint: eng.hint,
        active: preferredModel === eng.id,
        icon: <Cpu className="w-4 h-4 text-[var(--clavion-accent-ink)]" />,
        onExecute: () => onSelectEngine(eng.id),
      });
    }

    for (const th of THEMES) {
      items.push({
        id: `theme_${th.id}`,
        section: 'Switch Theme',
        label: th.label,
        hint: th.hint,
        active: themePref === th.id,
        icon:
          th.id === 'system' ? (
            <Monitor className="w-4 h-4 text-[var(--clavion-ink-muted)]" />
          ) : (
            <Palette className="w-4 h-4 text-[var(--clavion-accent-ink)]" />
          ),
        onExecute: () => onSelectTheme(th.id),
      });
    }

    return items;
  }, [
    conversations,
    activeConversationId,
    preferredModel,
    themePref,
    onNewChat,
    onStartTemporaryChat,
    onSelectConversation,
    onOpenWorkbench,
    onOpenLiveStudio,
    onOpenProjects,
    onOpenMemory,
    onOpenSettings,
    onSelectEngine,
    onSelectTheme,
  ]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return allItems.filter(
        (item) =>
          item.section === 'Quick Actions' ||
          item.section === 'Studios & Tools' ||
          item.section === 'Conversations',
      );
    }
    return allItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.hint && item.hint.toLowerCase().includes(q)) ||
        item.section.toLowerCase().includes(q),
    );
  }, [allItems, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!open) return null;

  const grouped = new Map<string, Array<{ item: CommandActionItem; index: number }>>();
  filteredItems.forEach((item, index) => {
    const list = grouped.get(item.section) || [];
    list.push({ item, index });
    grouped.set(item.section, list);
  });

  const handleTrigger = (item: CommandActionItem) => {
    onClose();
    item.onExecute();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] sm:pt-[12vh] px-3 sm:px-4"
      style={{ backgroundColor: 'var(--clavion-overlay)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Command and quick search palette"
      onClick={onClose}
    >
      <div
        style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
        className="w-full max-w-xl rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] overflow-hidden flex flex-col max-h-[74vh]"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            setSelectedIndex((prev) => (filteredItems.length ? (prev + 1) % filteredItems.length : 0));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setSelectedIndex((prev) =>
              filteredItems.length ? (prev - 1 + filteredItems.length) % filteredItems.length : 0,
            );
          } else if (e.key === 'Enter' && filteredItems[selectedIndex]) {
            e.preventDefault();
            handleTrigger(filteredItems[selectedIndex]);
          }
        }}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[var(--clavion-border)]">
          <Search className="w-4 h-4 text-[var(--clavion-accent-ink)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search chats, studios, AI engines, themes, or actions…"
            aria-label="Command palette search"
            className="flex-1 bg-transparent text-sm text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none"
          />
          <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono-code rounded border border-[var(--clavion-border)] text-[var(--clavion-ink-subtle)]">
            ESC
          </kbd>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] sm:hidden cursor-pointer"
            aria-label="Close command palette"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-3">
          {filteredItems.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--clavion-ink-subtle)]">
              No matching chats, studios, or commands found.
            </div>
          ) : (
            Array.from(grouped.entries()).map(([section, entries]) => (
              <div key={section} className="space-y-1">
                <div className="px-2.5 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--clavion-ink-subtle)]">
                  {section}
                </div>
                <div className="space-y-0.5">
                  {entries.map(({ item, index }) => {
                    const isFocused = index === selectedIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setSelectedIndex(index)}
                        onClick={() => handleTrigger(item)}
                        className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                          isFocused
                            ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-ink)]'
                            : 'text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="shrink-0">{item.icon}</span>
                          <div className="min-w-0">
                            <div className="text-xs font-medium truncate">{item.label}</div>
                            {item.hint && (
                              <div className="text-[11px] text-[var(--clavion-ink-subtle)] truncate">
                                {item.hint}
                              </div>
                            )}
                          </div>
                        </div>
                        {item.active && (
                          <Check className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)] shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="hidden sm:flex items-center justify-between px-4 py-2 border-t border-[var(--clavion-border)] bg-[var(--clavion-rail)] text-[11px] text-[var(--clavion-ink-subtle)]">
          <span>Use ↑↓ to navigate · Enter to run</span>
          <span>Type engine, theme, video, or chat title</span>
        </div>
      </div>
    </div>
  );
}
