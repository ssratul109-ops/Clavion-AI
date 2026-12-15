import {
  Brain,
  Check,
  EyeOff,
  FlaskConical,
  FolderKanban,
  LogIn,
  LogOut,
  PanelLeftClose,
  Pencil,
  Pin,
  Plus,
  Radio,
  Search,
  Settings,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import type { ConversationRecord, IntelligenceMode, ProjectWorkspace } from '../types/clavion';
import { ClavionLogo } from './ClavionLogo';
import { SidebarSkeleton } from './SkeletonLoader';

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
  onOpenWorkbench: () => void;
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
        style={isActive ? { boxShadow: 'var(--clavion-shadow)' } : undefined}
        className={`group relative flex items-center rounded-xl transition-colors duration-150 ${
          isActive
            ? 'bg-[var(--clavion-surface)] text-[var(--clavion-ink)] border border-[var(--clavion-border)]'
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
              className="flex-1 min-w-0 text-left px-3 py-2 min-h-[42px] focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] rounded-xl cursor-pointer"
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
        <div className="flex items-center justify-between px-4 h-[52px] shrink-0 border-b border-[var(--clavion-border)]">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              onCloseMobile();
            }}
            className="flex items-center gap-2.5 text-left rounded-lg focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] cursor-pointer"
          >
            <ClavionLogo size={26} />
            <span className="font-display text-[17px] font-semibold tracking-wide text-[var(--clavion-ink)] whitespace-nowrap">
              Clavion
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onCollapseDesktop();
              onCloseMobile();
            }}
            className="p-2 rounded-lg text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 space-y-2">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              onCloseMobile();
            }}
            style={{ boxShadow: 'var(--clavion-shadow)' }}
            className="clavion-glass-card w-full flex items-center justify-between px-3.5 py-2 min-h-[40px] rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] text-[13px] font-medium text-[var(--clavion-ink)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Plus className="w-4 h-4 text-[var(--clavion-accent-ink)]" />
              <span>New chat</span>
            </span>
            <span className="text-[11px] font-mono-code text-[var(--clavion-ink-subtle)]">
              ⌘K
            </span>
          </button>

          {(onStartTemporaryChat || onOpenProjects) && (
            <div className="grid grid-cols-2 gap-1.5">
              {onStartTemporaryChat && (
                <button
                  type="button"
                  onClick={() => {
                    onStartTemporaryChat();
                    onCloseMobile();
                  }}
                  title="Start an unsaved private temporary chat (no history or memory)"
                  className={`flex items-center justify-center gap-1.5 px-2.5 py-1.5 min-h-[34px] rounded-xl border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    isTemporaryChat
                      ? 'border-[var(--clavion-accent)] bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                      : 'border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:border-[var(--clavion-border-strong)]'
                  }`}
                >
                  <EyeOff className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Temp chat</span>
                </button>
              )}

              {onOpenProjects && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenProjects();
                    onCloseMobile();
                  }}
                  title="Manage & filter Project Workspaces"
                  className={`flex items-center justify-center gap-1.5 px-2.5 py-1.5 min-h-[34px] rounded-xl border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    activeProject
                      ? 'border-[var(--clavion-accent)] bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                      : 'border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:border-[var(--clavion-border-strong)]'
                  }`}
                >
                  <FolderKanban className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {activeProject ? activeProject.name : 'Projects'}
                  </span>
                </button>
              )}
            </div>
          )}

          {activeProject && onSelectProject && (
            <div className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg bg-[var(--clavion-surface)] border border-[var(--clavion-border)] text-[11px] text-[var(--clavion-ink-muted)]">
              <span className="truncate">Workspace: {activeProject.name}</span>
              <button
                type="button"
                onClick={() => onSelectProject(null)}
                className="text-[var(--clavion-accent-ink)] hover:underline shrink-0 cursor-pointer"
              >
                All
              </button>
            </div>
          )}

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search conversations"
              aria-label="Search conversations"
              className="w-full pl-8 pr-8 py-2 text-xs rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)] transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-2.5 pb-3 space-y-4">
          {loadingConversations ? (
            <SidebarSkeleton />
          ) : (
            <>
              {pinnedList.length > 0 && (
                <div className="space-y-1">
                  <div className="px-3 text-[11px] font-medium text-[var(--clavion-ink-subtle)]">
                    Pinned
                  </div>
                  <div className="space-y-0.5">{pinnedList.map(renderConversationRow)}</div>
                </div>
              )}

              <div className="space-y-1">
                <div className="px-3 text-[11px] font-medium text-[var(--clavion-ink-subtle)]">
                  {pinnedList.length > 0 ? 'Recent' : 'Conversations'}
                </div>
                {recentList.length === 0 ? (
                  <div className="px-3 py-5 text-xs text-[var(--clavion-ink-subtle)] leading-relaxed">
                    {searchQuery
                      ? 'No conversations match that query.'
                      : 'Start a thread to build your personal intelligence archive.'}
                  </div>
                ) : (
                  <div className="space-y-0.5">{recentList.map(renderConversationRow)}</div>
                )}
              </div>
            </>
          )}
        </nav>

        <div className="p-2.5 border-t border-[var(--clavion-border)] space-y-1.5">
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => {
                onOpenLiveStudio();
                onCloseMobile();
              }}
              className="flex items-center gap-2 px-2.5 py-2 min-h-[36px] rounded-xl text-xs font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors whitespace-nowrap cursor-pointer"
              title="Live Voice, Camera Vision & Translation"
            >
              <Radio className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)] shrink-0" />
              <span className="truncate">Live Studio</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onOpenWorkbench();
                onCloseMobile();
              }}
              className="flex items-center gap-2 px-2.5 py-2 min-h-[36px] rounded-xl text-xs font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors whitespace-nowrap cursor-pointer"
              aria-label="Open Clavion Intelligence Lab"
              title="JSON Extractor, Decision Scorer & Audio Overview"
            >
              <FlaskConical className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] shrink-0" />
              <span className="truncate">Intel Lab</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onOpenMemory();
                onCloseMobile();
              }}
              className="flex items-center justify-between gap-1.5 px-2.5 py-2 min-h-[36px] rounded-xl text-xs font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors whitespace-nowrap cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <Brain className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] shrink-0" />
                <span className="truncate">Memory</span>
              </span>
              <span className="text-[11px] text-[var(--clavion-ink-subtle)] tabular-nums shrink-0">
                {memoryCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onOpenSettings();
                onCloseMobile();
              }}
              className="flex items-center gap-2 px-2.5 py-2 min-h-[36px] rounded-xl text-xs font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] shrink-0" />
              <span className="truncate">Preferences</span>
            </button>
          </div>

          {isSuperAdmin && onOpenAdmin && (
            <button
              type="button"
              onClick={() => {
                onOpenAdmin();
                onCloseMobile();
              }}
              className="w-full flex items-center gap-2 px-3 py-2 min-h-[36px] rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] text-xs font-medium text-[var(--clavion-ink)] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)] shrink-0" />
              <span className="truncate">Super Admin Console</span>
            </button>
          )}

          <div className="pt-1.5 border-t border-[var(--clavion-border)]">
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
                      Synced workspace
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
