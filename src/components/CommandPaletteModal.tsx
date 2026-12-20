import {
  Bookmark,
  Brain,
  Check,
  Cpu,
  EyeOff,
  Film,
  FlaskConical,
  FolderKanban,
  Layers,
  MessageSquare,
  Monitor,
  Palette,
  Plug,
  Plus,
  Radio,
  Search,
  Settings,
  Share2,
  Smartphone,
  Sparkles,
  Volume2,
  X,
  Youtube,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type {
  ChatMessageRecord,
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
  messagesByConv?: Record<string, ChatMessageRecord[]>;
  activeConversationId: string | null;
  preferredModel: ClavionEngineId;
  themePref: ThemePreference;
  onNewChat: () => void;
  onStartTemporaryChat: () => void;
  onSelectConversation: (id: string) => void;
  onSelectMessageMatch?: (convId: string, messageId: string) => void;
  onOpenPrompts?: () => void;
  onOpenShare?: () => void;
  onOpenWorkbench: (tab: LabTab) => void;
  onOpenLiveStudio: () => void;
  onOpenProjects: () => void;
  onOpenMemory: () => void;
  onOpenSettings: () => void;
  onSelectEngine: (engine: ClavionEngineId) => void;
  onSelectTheme: (theme: ThemePreference) => void;
}

function renderHighlightedSnippet(text: string, query: string): ReactNode {
  const q = query.trim();
  if (q.length < 2) return text;
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)] rounded-[3px] px-0.5">
        {text.slice(idx, idx + q.length)}
      </mark>
      {text.slice(idx + q.length)}
    </>
  );
}

const ENGINES: Array<{ id: ClavionEngineId; label: string; hint: string }> = [
  { id: 'auto', label: 'Clavion (Auto)', hint: 'Picks the best model for each message' },
  { id: 'gemini-helium', label: 'Gemini Helium', hint: 'Fast Gemini 4 Flash with full thinking & tools' },
  { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash-Lite', hint: 'Fast, balanced thinking with tools' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite', hint: 'Quick replies and summaries' },
  { id: 'gemma-4-26b-a4b-it', label: 'Gemma 4 26B', hint: 'Open-weights reasoning model' },
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen', hint: 'Experimental deep model' },
];

const THEMES: Array<{ id: ThemePreference; label: string; hint: string }> = [
  { id: 'dark', label: 'Warm Dark', hint: 'Calm charcoal night look' },
  { id: 'light', label: 'Warm Paper', hint: 'Soft daylight reading look' },
  { id: 'golden', label: 'Golden Parchment', hint: 'Cozy warm amber look' },
  { id: 'system', label: 'Match Device', hint: 'Follow your system light or dark mode' },
];

export function CommandPaletteModal({
  open,
  onClose,
  conversations,
  messagesByConv = {},
  activeConversationId,
  preferredModel,
  themePref,
  onNewChat,
  onStartTemporaryChat,
  onSelectConversation,
  onSelectMessageMatch,
  onOpenPrompts,
  onOpenShare,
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
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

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
      ...(onOpenPrompts
        ? [
            {
              id: 'act_prompts',
              section: 'Quick Actions',
              label: 'Saved Prompts & Workflows',
              hint: 'One-click reusable templates in English & বাংলা',
              icon: <Bookmark className="w-4 h-4 text-[var(--clavion-accent-ink)]" />,
              onExecute: onOpenPrompts,
            },
          ]
        : []),
      ...(onOpenShare
        ? [
            {
              id: 'act_share',
              section: 'Quick Actions',
              label: 'Share or Export Current Chat',
              hint: 'Create a read-only link, PDF, Markdown, or rich copy',
              icon: <Share2 className="w-4 h-4 text-[var(--clavion-accent-ink)]" />,
              onExecute: onOpenShare,
            },
          ]
        : []),
      {
        id: 'studio_autopilot',
        section: 'Studios & Tools',
        label: 'Open Multi-AI Council & Creation Factory',
        hint: 'Run 3 AI minds together or build full script, video, SRT & MP3 in 1 click',
        icon: <Layers className="w-4 h-4 text-[var(--clavion-accent-ink)]" />,
        onExecute: () => onOpenWorkbench('autopilot'),
      },
      {
        id: 'studio_frontier',
        section: 'Studios & Tools',
        label: 'Open Smart Assistant',
        hint: 'Back-and-forth thinking with web search, code & maps',
        icon: <Sparkles className="w-4 h-4 text-[var(--clavion-accent-ink)]" />,
        onExecute: () => onOpenWorkbench('frontier'),
      },
      {
        id: 'studio_plugins',
        section: 'Studios & Tools',
        label: 'Open Free Tools',
        hint: 'Browse built-in helpers for docs, books, maps & video',
        icon: <Plug className="w-4 h-4 text-[var(--clavion-accent-ink)]" />,
        onExecute: () => onOpenWorkbench('plugins'),
      },
      {
        id: 'studio_video',
        section: 'Studios & Tools',
        label: 'Open Video Editor',
        hint: 'Put together clips, images, voiceover & smooth cuts',
        icon: <Film className="w-4 h-4 text-purple-600 dark:text-purple-400" />,
        onExecute: () => onOpenWorkbench('video_editor'),
      },
      {
        id: 'studio_youtube',
        section: 'Studios & Tools',
        label: 'Open YouTube Helper',
        hint: 'Brainstorm channel ideas, scripts & titles',
        icon: <Youtube className="w-4 h-4 text-rose-600 dark:text-rose-400" />,
        onExecute: () => onOpenWorkbench('youtube'),
      },
      {
        id: 'studio_tts',
        section: 'Studios & Tools',
        label: 'Open Voice Studio',
        hint: 'Natural voices with easy MP3 download',
        icon: <Volume2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
        onExecute: () => onOpenWorkbench('tts'),
      },
      {
        id: 'studio_live',
        section: 'Studios & Tools',
        label: 'Open Live Voice & Cam',
        hint: 'Talk naturally in real time with voice & camera',
        icon: <Radio className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />,
        onExecute: onOpenLiveStudio,
      },
      {
        id: 'studio_apex_core',
        section: 'Studios & Tools',
        label: 'Open Advanced Lab',
        hint: 'Extra tools for memory, checks, and faster workflows',
        icon: <Cpu className="w-4 h-4 text-[var(--clavion-accent-ink)]" />,
        onExecute: () => onOpenWorkbench('apex_core'),
      },
      {
        id: 'studio_research',
        section: 'Studios & Tools',
        label: 'Open Tools Lab',
        hint: 'Deep research, note tables & podcast summaries',
        icon: <FlaskConical className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
        onExecute: () => onOpenWorkbench('deep_research'),
      },
      {
        id: 'ws_projects',
        section: 'Workspace',
        label: 'Folders & Projects',
        hint: 'Keep related chats organized together',
        icon: <FolderKanban className="w-4 h-4 text-[var(--clavion-ink-muted)]" />,
        onExecute: onOpenProjects,
      },
      {
        id: 'ws_memory',
        section: 'Workspace',
        label: 'Saved Notes & Preferences',
        hint: 'Review or edit what Clavion remembers about you',
        icon: <Brain className="w-4 h-4 text-[var(--clavion-ink-muted)]" />,
        onExecute: onOpenMemory,
      },
      {
        id: 'ws_settings',
        section: 'Workspace',
        label: 'Settings & App Download',
        hint: 'Preferences, voice choice, install app or Android APK',
        icon: <Smartphone className="w-4 h-4 text-[var(--clavion-accent-ink)]" />,
        onExecute: onOpenSettings,
      },
    ];

    for (const conv of conversations.slice(0, 12)) {
      items.push({
        id: `conv_${conv.id}`,
        section: 'Conversations',
        label: conv.title || 'Untitled chat',
        hint: conv.lastMessagePreview || 'Open chat',
        active: conv.id === activeConversationId,
        icon: <MessageSquare className="w-4 h-4 text-[var(--clavion-ink-subtle)]" />,
        onExecute: () => onSelectConversation(conv.id),
      });
    }

    for (const eng of ENGINES) {
      items.push({
        id: `eng_${eng.id}`,
        section: 'Change model',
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
        section: 'Change look',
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
    onOpenPrompts,
    onOpenShare,
    onOpenWorkbench,
    onOpenLiveStudio,
    onOpenProjects,
    onOpenMemory,
    onOpenSettings,
    onSelectEngine,
    onSelectTheme,
  ]);

  const messageMatches = useMemo<CommandActionItem[]>(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    const results: CommandActionItem[] = [];
    const titleByConv = new Map(conversations.map((c) => [c.id, c.title || 'Untitled chat']));
    for (const [convId, msgs] of Object.entries(messagesByConv)) {
      if (results.length >= 10) break;
      for (const m of msgs) {
        if (!m.content) continue;
        const pos = m.content.toLowerCase().indexOf(q);
        if (pos === -1) continue;
        const start = Math.max(0, pos - 28);
        const end = Math.min(m.content.length, pos + q.length + 64);
        const snippet = `${start > 0 ? '…' : ''}${m.content.slice(start, end).replace(/\s+/g, ' ').trim()}${end < m.content.length ? '…' : ''}`;
        results.push({
          id: `msg_${convId}_${m.id}`,
          section: 'Inside your chats',
          label: `${titleByConv.get(convId) || 'Saved chat'} · ${m.role === 'user' ? 'You' : 'Clavion'}`,
          hint: snippet,
          icon: <MessageSquare className="w-4 h-4 text-[var(--clavion-accent-ink)]" />,
          onExecute: () => {
            if (onSelectMessageMatch) {
              onSelectMessageMatch(convId, m.id);
            } else {
              onSelectConversation(convId);
            }
          },
        });
        if (results.length >= 10) break;
      }
    }
    return results;
  }, [query, messagesByConv, conversations, onSelectMessageMatch, onSelectConversation]);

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
    const baseMatches = allItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.hint && item.hint.toLowerCase().includes(q)) ||
        item.section.toLowerCase().includes(q),
    );
    return [...messageMatches, ...baseMatches];
  }, [allItems, messageMatches, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    itemRefs.current.length = filteredItems.length;
    itemRefs.current[selectedIndex]?.scrollIntoView({ block: 'nearest' });
  }, [open, selectedIndex, query, filteredItems.length]);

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
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] sm:pt-[12vh] px-3 sm:px-4 backdrop-blur-sm"
      style={{ backgroundColor: 'var(--clavion-overlay)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Command and quick search palette"
      onClick={onClose}
    >
      <div
        style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
        className="clavion-reveal w-full max-w-xl rounded-xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface-elevated)]/95 backdrop-blur-2xl overflow-hidden flex flex-col max-h-[74vh]"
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
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[var(--clavion-border)]">
          <Search className="w-4 h-4 text-[var(--clavion-ink-subtle)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search chats, tools, or settings…"
            aria-label="Command palette search"
            className="flex-1 bg-transparent text-sm text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none"
          />
          <kbd className="clavion-kbd hidden sm:inline-flex">ESC</kbd>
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
                <div className="px-2.5 text-[11px] font-medium text-[var(--clavion-ink-subtle)]">
                  {section}
                </div>
                <div className="space-y-0.5">
                  {entries.map(({ item, index }) => {
                    const isFocused = index === selectedIndex;
                    return (
                      <button
                        key={item.id}
                        ref={(el) => {
                          itemRefs.current[index] = el;
                        }}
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
                            <div className="text-xs font-medium truncate">
                              {renderHighlightedSnippet(item.label, query)}
                            </div>
                            {item.hint && (
                              <div className="text-[11px] text-[var(--clavion-ink-subtle)] truncate">
                                {renderHighlightedSnippet(item.hint, query)}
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
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <kbd className="clavion-kbd">↑↓</kbd>
              <span>Navigate</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <kbd className="clavion-kbd">↵</kbd>
              <span>Open</span>
            </span>
          </div>
          <span>Quick jump</span>
        </div>
      </div>
    </div>
  );
}
