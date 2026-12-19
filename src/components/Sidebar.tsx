import {
  Brain,
  Check,
  EyeOff,
  Film,
  FlaskConical,
  FolderKanban,
  LogIn,
  LogOut,
  PanelLeftClose,
  Pencil,
  Pin,
  Plug,
  Plus,
  Radio,
  Search,
  Settings,
  Shield,
  Sparkles,
  Trash2,
  Volume2,
  X,
  Youtube,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import type { ConversationRecord, IntelligenceMode, ProjectWorkspace } from '../types/clavion';
import { ClavionLogo } from './ClavionLogo';
import { SidebarSkeleton } from './SkeletonLoader';
import type { LabTab } from './WorkbenchModal';

const MODE_LABELS: Record<IntelligenceMode, string> = {
  auto: 'Auto',
  deep_think: 'Deep Think',
  research: 'Research',
  expert: 'Expert',
  creative: 'Creative',
};

function formatRelativeDate(ms: number): string {
  const diffMin = Math.floor((Date.now() - ms) / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d`;
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

interface SidebarProps {
  open: boolean;
  loadingConversations?: boolean;
  onCloseMobile: () => void;
  onCollapseDesktop: () => void;
  conversations: ConversationRecord[];
  activeConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  isTemporaryChat?: boolean;
  onStartTemporaryChat?: () => void;
  projects?: ProjectWorkspace[];
  activeProjectId?: string | null;
  convProjectMap?: Record<string, string>;
  onSelectProject?: (id: string | null) => void;
  onOpenProjects?: () => void;
  onRenameConversation: (id: string, title: string) => void;
  onTogglePinConversation: (id: string, pinned: boolean) => void;
  onDeleteConversation: (id: string) => void;
  memoryCount: number;
  onOpenMemory: () => void;
  onOpenSettings: () => void;
  onOpenLiveStudio: () => void;
  onOpenWorkbench: (tab?: LabTab) => void;
  onOpenCommandPalette?: () => void;
  user: User | null;
  signingIn: boolean;
  isSuperAdmin?: boolean;
  onOpenAdmin?: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
}

export function Sidebar({
  open,
  loadingConversations = false,
  onCloseMobile,
  onCollapseDesktop,
  conversations,
  activeConversationId,
  onSelectConversation,
  onNewChat,
  isTemporaryChat = false,
  onStartTemporaryChat,
  projects = [],
  activeProjectId = null,
  convProjectMap = {},
  onSelectProject,
  onOpenProjects,
  onRenameConversation,
  onTogglePinConversation,
  onDeleteConversation,
  memoryCount,
  onOpenMemory,
  onOpenSettings,
  onOpenLiveStudio,
  onOpenWorkbench,
  onOpenCommandPalette,
  user,
  signingIn,
  isSuperAdmin = false,
  onOpenAdmin,
  onSignIn,
  onSignOut,
}: SidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');

  const activeProject = projects.find((p) => p.id === activeProjectId) || null;

  const filtered = useMemo(() => {
    const byProject = activeProjectId
      ? conversations.filter((c) => convProjectMap[c.id] === activeProjectId)
      : conversations;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return byProject;
    return byProject.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.lastMessagePreview.toLowerCase().includes(q),
    );
  }, [conversations, searchQuery, activeProjectId, convProjectMap]);

  const pinnedList = filtered.filter((c) => c.pinned);
  const recentList = filtered.filter((c) => !c.pinned);

  const chronologicalGroups = useMemo(() => {
    if (searchQuery.trim()) {
      return [{ label: 'Found chats', items: recentList }];
    }
    const startOfToday = new Date().setHours(0, 0, 0, 0);
    const oneDayMs = 24 * 60 * 60 * 1000;
    const startOfYesterday = startOfToday - oneDayMs;
    const startOfPrevious7Days = startOfToday - 6 * oneDayMs;

    const today: ConversationRecord[] = [];
    const yesterday: ConversationRecord[] = [];
    const previous7Days: ConversationRecord[] = [];
    const older: ConversationRecord[] = [];

    for (const c of recentList) {
      const ts = c.updatedAtMs || c.createdAtMs || 0;
      if (ts >= startOfToday) {
        today.push(c);
      } else if (ts >= startOfYesterday) {
        yesterday.push(c);
      } else if (ts >= startOfPrevious7Days) {
        previous7Days.push(c);
      } else {
        older.push(c);
      }
    }

    const groups: Array<{ label: string; items: ConversationRecord[] }> = [];
    if (today.length > 0) groups.push({ label: 'Today', items: today });
    if (yesterday.length > 0) groups.push({ label: 'Yesterday', items: yesterday });
    if (previous7Days.length > 0) groups.push({ label: 'Previous 7 Days', items: previous7Days });
    if (older.length > 0) groups.push({ label: 'Older', items: older });
    return groups;
  }, [recentList, searchQuery]);

  const commitRename = (id: string) => {
    const trimmed = editDraft.trim();
    if (trimmed) {
      onRenameConversation(id, trimmed);
    }
    setEditingId(null);
  };

  const renderConversationRow = (conv: ConversationRecord) => {
    const isActive = conv.id === activeConversationId;
    const isEditing = editingId === conv.id;

    return (
      <div
        key={conv.id}
        style={
          isActive
            ? {
                boxShadow: '0 1px 0 0 var(--clavion-specular) inset, var(--clavion-shadow)',
              }
            : undefined
        }
        className={`group relative flex items-center rounded-lg transition-colors duration-150 ${
          isActive
            ? 'bg-[var(--clavion-surface)] text-[var(--clavion-ink)] border border-[var(--clavion-border-strong)]'
            : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] border border-transparent'
        }`}
      >
        {isEditing ? (
          <div className="flex items-center gap-1.5 w-full px-2.5 py-2">
            <input
              type="text"
              value={editDraft}
              onChange={(e) => setEditDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitRename(conv.id);
                if (e.key === 'Escape') setEditingId(null);
              }}
              autoFocus
              className="flex-1 min-w-0 bg-[var(--clavion-bg)] border border-[var(--clavion-border-strong)] rounded-lg px-2.5 py-1 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
            />
            <button
              type="button"
              onClick={() => commitRename(conv.id)}
              className="p-1.5 rounded-md text-[var(--clavion-success)] hover:bg-[var(--clavion-surface-hover)]"
              aria-label="Save title"
            >
              <Check className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setEditingId(null)}
              className="p-1.5 rounded-md text-[var(--clavion-ink-subtle)] hover:bg-[var(--clavion-surface-hover)]"
              aria-label="Cancel rename"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={() => {
                onSelectConversation(conv.id);
                onCloseMobile();
              }}
              className="flex-1 min-w-0 text-left px-3 py-2.5 min-h-[44px] focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] rounded-xl cursor-pointer"
            >
              <div className="text-[13px] font-medium truncate leading-snug text-[var(--clavion-ink)]">
                {conv.title}
              </div>
              <div className="text-[11px] text-[var(--clavion-ink-subtle)] truncate mt-0.5 tabular-nums">
                {MODE_LABELS[conv.mode]} · {formatRelativeDate(conv.updatedAtMs)}
              </div>
            </button>

            <div className="flex items-center gap-0.5 pr-1.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-150">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onTogglePinConversation(conv.id, !conv.pinned);
                }}
                className={`p-1.5 rounded-lg hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer ${
                  conv.pinned ? 'text-[var(--clavion-accent-ink)]' : 'text-[var(--clavion-ink-subtle)]'
                }`}
                aria-label={conv.pinned ? 'Unpin conversation' : 'Pin conversation'}
                title={conv.pinned ? 'Unpin' : 'Pin'}
              >
                <Pin className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setEditingId(conv.id);
                  setEditDraft(conv.title);
                }}
                className="p-1.5 rounded-lg text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
                aria-label="Rename conversation"
                title="Rename"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteConversation(conv.id);
                }}
                className="p-1.5 rounded-lg text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-error-accent)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
                aria-label="Delete conversation"
                title="Delete"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </>
        )}
      </div>
    );
  };

  const userInitial = (user?.displayName || user?.email || 'U').charAt(0).toUpperCase();

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-30 lg:hidden transition-opacity"
          style={{ backgroundColor: 'var(--clavion-overlay)' }}
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`clavion-glass-card fixed lg:static inset-y-0 left-0 z-40 w-[264px] shrink-0 flex flex-col border-r border-[var(--clavion-border)] bg-[var(--clavion-rail)] transition-transform duration-200 ease-out ${
          open ? 'translate-x-0' : '-translate-x-full lg:hidden'
        }`}
        aria-label="Conversation workspace sidebar"
      >
        <div className="flex items-center justify-between px-3.5 h-[56px] shrink-0 border-b border-[var(--clavion-border)]">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              onCloseMobile();
            }}
            className="flex items-center gap-2.5 text-left rounded-lg cursor-pointer min-w-0"
          >
            <ClavionLogo size={24} className="text-[var(--clavion-accent)]" />
            <span className="font-display text-[14px] font-semibold tracking-tight text-[var(--clavion-ink)] truncate">
              Clavion
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onCollapseDesktop();
              onCloseMobile();
            }}
            className="p-1.5 rounded-lg text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer shrink-0"
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        </div>

        <div className="px-2.5 py-2.5 space-y-1 border-b border-[var(--clavion-border)]">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                onNewChat();
                onCloseMobile();
              }}
              className="flex-1 flex items-center gap-2.5 px-2.5 py-1.5 min-h-[34px] rounded-lg border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface)] hover:bg-[var(--clavion-surface-elevated)] text-xs font-medium text-[var(--clavion-ink)] transition-colors cursor-pointer text-left"
              style={{ boxShadow: '0 1px 0 0 var(--clavion-specular) inset' }}
            >
              <Plus className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)] shrink-0" />
              <span className="flex-1 font-medium">New chat</span>
              <kbd className="clavion-kbd">⌘⇧O</kbd>
            </button>
            {onStartTemporaryChat && (
              <button
                type="button"
                onClick={() => {
                  onStartTemporaryChat();
                  onCloseMobile();
                }}
                aria-label="Start temporary private chat"
                aria-pressed={isTemporaryChat}
                title="Temporary private chat (not saved to history)"
                className={`p-2 min-h-[34px] rounded-lg border transition-colors cursor-pointer shrink-0 ${
                  isTemporaryChat
                    ? 'border-[var(--clavion-accent)] bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                    : 'border-[var(--clavion-border)] text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]'
                }`}
              >
                <EyeOff className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {onOpenCommandPalette && (
            <button
              type="button"
              onClick={() => {
                onOpenCommandPalette();
                onCloseMobile();
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-1.5 min-h-[32px] rounded-lg text-xs font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer text-left"
            >
              <Search className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] shrink-0" />
              <span className="flex-1">Search</span>
              <kbd className="clavion-kbd">⌘K</kbd>
            </button>
          )}

          {onOpenProjects && (
            <button
              type="button"
              onClick={() => {
                onOpenProjects();
                onCloseMobile();
              }}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer text-left"
            >
              <FolderKanban className="w-4 h-4 text-[var(--clavion-ink-subtle)] shrink-0" />
              <span className="flex-1">Projects</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onOpenMemory();
              onCloseMobile();
            }}
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer text-left"
          >
            <span className="inline-flex items-center gap-3 min-w-0">
              <Brain className="w-4 h-4 text-[var(--clavion-ink-subtle)] shrink-0" />
              <span className="truncate">Saved notes</span>
            </span>
            <span className="text-[11px] text-[var(--clavion-ink-subtle)] tabular-nums shrink-0">
              {memoryCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenLiveStudio();
              onCloseMobile();
            }}
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer text-left"
          >
            <span className="inline-flex items-center gap-3 min-w-0">
              <Radio className="w-4 h-4 text-[var(--clavion-ink-subtle)] shrink-0" />
              <span className="truncate">Live Voice &amp; Cam</span>
            </span>
            <span className="text-[10.5px] font-medium text-[var(--clavion-ink-subtle)] shrink-0">
              Live
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenWorkbench('frontier');
              onCloseMobile();
            }}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer text-left"
          >
            <Sparkles className="w-4 h-4 text-[var(--clavion-accent-ink)] shrink-0" />
            <span className="flex-1">Smart Assistant</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenWorkbench('plugins');
              onCloseMobile();
            }}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer text-left"
          >
            <Plug className="w-4 h-4 text-[var(--clavion-ink-subtle)] shrink-0" />
            <span className="flex-1">Plugins</span>
          </button>
        </div>

        {/* Inline thread filter wired to searchQuery */}
        {conversations.length > 0 && (
          <div className="px-3 pt-2.5 pb-1">
            <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] focus-within:border-[var(--clavion-accent)] transition-colors">
              <Search className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search chats…"
                aria-label="Filter conversation history"
                className="flex-1 min-w-0 bg-transparent text-xs text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear filter"
                  className="p-0.5 text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        )}

        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-6">
          {loadingConversations ? (
            <SidebarSkeleton />
          ) : (
            <>
              {pinnedList.length > 0 && (
                <div className="space-y-2">
                  <div className="px-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--clavion-ink-subtle)]">
                    Pinned
                  </div>
                  <div className="space-y-1.5">{pinnedList.map(renderConversationRow)}</div>
                </div>
              )}

              {recentList.length === 0 ? (
                <div className="px-3 py-6 text-xs text-[var(--clavion-ink-subtle)] leading-relaxed">
                  {searchQuery
                    ? 'Nothing matched your search.'
                    : 'Your past chats will show up here whenever you need them.'}
                </div>
              ) : (
                chronologicalGroups.map((group) => (
                  <div key={group.label} className="space-y-2">
                    <div className="px-3 text-[11px] font-semibold text-[var(--clavion-ink-subtle)]">
                      {group.label}
                    </div>
                    <div className="space-y-1.5">{group.items.map(renderConversationRow)}</div>
                  </div>
                ))
              )}
            </>
          )}
        </nav>

        <div className="p-3.5 border-t border-[var(--clavion-border)] space-y-2.5">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                onOpenWorkbench('deep_research');
                onCloseMobile();
              }}
              className="flex items-center gap-2 px-2.5 py-2 min-h-[38px] rounded-xl text-xs font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors whitespace-nowrap cursor-pointer"
              aria-label="Open Clavion Tools Lab"
              title="Research, summaries & decision help"
            >
              <FlaskConical className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span className="truncate">Tools Lab</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onOpenWorkbench('youtube');
                onCloseMobile();
              }}
              className="flex items-center gap-2 px-2.5 py-2 min-h-[38px] rounded-xl text-xs font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors whitespace-nowrap cursor-pointer"
              title="YouTube ideas, scripts & titles"
            >
              <Youtube className="w-3.5 h-3.5 text-rose-500 shrink-0" />
              <span className="truncate">YouTube</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onOpenWorkbench('video_editor');
                onCloseMobile();
              }}
              className="flex items-center gap-2 px-2.5 py-2 min-h-[38px] rounded-xl text-xs font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors whitespace-nowrap cursor-pointer"
              title="Edit videos with clips, voiceover & effects"
            >
              <Film className="w-3.5 h-3.5 text-purple-500 shrink-0" />
              <span className="truncate">Video Editor</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onOpenSettings();
                onCloseMobile();
              }}
              className="flex items-center gap-2 px-2.5 py-2 min-h-[38px] rounded-xl text-xs font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors whitespace-nowrap cursor-pointer"
              title="Workspace theme, voice & custom instructions"
            >
              <Settings className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] shrink-0" />
              <span className="truncate">Settings</span>
            </button>
          </div>

          {isSuperAdmin && onOpenAdmin && (
            <button
              type="button"
              onClick={() => {
                onOpenAdmin();
                onCloseMobile();
              }}
              className="w-full flex items-center gap-2 px-3 py-2 min-h-[40px] rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] text-xs font-medium text-[var(--clavion-ink)] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)] shrink-0" />
              <span className="truncate">Super Admin Console</span>
            </button>
          )}

          <div className="pt-2 border-t border-[var(--clavion-border)]">
            {user ? (
              <div className="flex items-center justify-between gap-2.5 px-2 py-1">
                <div className="flex items-center gap-2.5 min-w-0">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'User avatar'}
                      referrerPolicy="no-referrer"
                      className="w-7 h-7 rounded-lg object-cover border border-[var(--clavion-border)] shrink-0"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-lg bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)] flex items-center justify-center text-xs font-semibold shrink-0">
                      {userInitial}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[var(--clavion-ink)] truncate">
                      {user.displayName || 'Signed in'}
                    </div>
                    <div className="text-[11px] text-[var(--clavion-ink-subtle)] truncate">
                      Saved to account
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="p-2 rounded-lg text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
                  aria-label="Sign out"
                  title="Sign out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                disabled={signingIn}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 min-h-[38px] rounded-xl bg-[var(--clavion-ink)] text-[var(--clavion-bg)] text-xs font-medium hover:opacity-90 disabled:opacity-60 transition-opacity whitespace-nowrap cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{signingIn ? 'Signing in…' : 'Sign in with Google'}</span>
              </button>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
