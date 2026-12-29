import {
  AtSign,
  Bot,
  Brain,
  Check,
  ChevronRight,
  ChevronUp,
  Compass,
  EyeOff,
  Film,
  FlaskConical,
  FolderOpen,
  HelpCircle,
  Images,
  Kanban,
  LayoutGrid,
  Library,
  Loader2,
  LogIn,
  LogOut,
  MessageCircle,
  MoreHorizontal,
  Orbit,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Pin,
  Plus,
  Radio,
  Search,
  Settings,
  Shield,
  SlidersHorizontal,
  Trash2,
  Volume2,
  X,
  Youtube,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import type { ConversationRecord, ProjectWorkspace } from '../types/clavion';
import { ClavionLogo } from './ClavionLogo';
import { SidebarSkeleton } from './SkeletonLoader';
import type { LabTab } from './WorkbenchModal';
import {
  clampSidebarWidth,
  DEFAULT_SIDEBAR_WIDTH,
  MAX_SIDEBAR_WIDTH,
  MIN_SIDEBAR_WIDTH,
} from '../lib/workspaceStorage';
import { groupConversationsByDate } from '../lib/conversationGroups';

interface SidebarProps {
  open: boolean;
  width?: number;
  onChangeWidth?: (width: number) => void;
  loadingConversations?: boolean;
  onCloseMobile: () => void;
  onCollapseDesktop: () => void;
  onExpandDesktop?: () => void;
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
  onAssignConversationProject?: (conversationId: string, projectId: string | null) => void;
  onOpenProjects?: () => void;
  onRenameConversation: (id: string, title: string) => void;
  onTogglePinConversation: (id: string, pinned: boolean) => void;
  onDeleteConversation: (id: string) => void;
  memoryCount: number;
  onOpenMemory: () => void;
  onOpenSettings: () => void;
  onOpenPersonalization?: () => void;
  onOpenHelp?: () => void;
  onOpenLiveStudio: () => void;
  onOpenWorkbench: (tab?: LabTab) => void;
  onOpenAgentWorkspace?: () => void;
  onOpenCosmicCanvas?: () => void;
  onOpenCommandPalette?: () => void;
  user: User | null;
  signingIn: boolean;
  isSuperAdmin?: boolean;
  onOpenAdmin?: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  streamingConversationId?: string | null;
}

export function Sidebar({
  open,
  width = DEFAULT_SIDEBAR_WIDTH,
  onChangeWidth,
  loadingConversations = false,
  onCloseMobile,
  onCollapseDesktop,
  onExpandDesktop,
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
  onAssignConversationProject,
  onOpenProjects,
  onRenameConversation,
  onTogglePinConversation,
  onDeleteConversation,
  memoryCount,
  onOpenMemory,
  onOpenSettings,
  onOpenPersonalization,
  onOpenHelp,
  onOpenLiveStudio,
  onOpenWorkbench,
  onOpenAgentWorkspace,
  onOpenCosmicCanvas,
  onOpenCommandPalette,
  user,
  signingIn,
  isSuperAdmin = false,
  onOpenAdmin,
  onSignIn,
  onSignOut,
  streamingConversationId = null,
}: SidebarProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [openRowMenuId, setOpenRowMenuId] = useState<string | null>(null);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const rowMenuRef = useRef<HTMLDivElement>(null);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{ startX: number; startWidth: number } | null>(null);
  const resolvedWidth = clampSidebarWidth(width);

  useEffect(() => {
    if (!isResizing) return;
    const prevCursor = document.body.style.cursor;
    const prevSelect = document.body.style.userSelect;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const handlePointerMove = (e: PointerEvent) => {
      if (!dragStateRef.current) return;
      const delta = e.clientX - dragStateRef.current.startX;
      onChangeWidth?.(clampSidebarWidth(dragStateRef.current.startWidth + delta));
    };

    const stopResizing = () => {
      dragStateRef.current = null;
      setIsResizing(false);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', stopResizing);
    window.addEventListener('pointercancel', stopResizing);

    return () => {
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevSelect;
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', stopResizing);
      window.removeEventListener('pointercancel', stopResizing);
    };
  }, [isResizing, onChangeWidth]);

  useEffect(() => {
    if (!moreOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreOpen(false);
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    window.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('mousedown', handleClickOutside);
    };
  }, [moreOpen]);

  useEffect(() => {
    if (!openRowMenuId) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenRowMenuId(null);
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (rowMenuRef.current && !rowMenuRef.current.contains(e.target as Node)) {
        setOpenRowMenuId(null);
      }
    };
    window.addEventListener('keydown', handleKey);
    window.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('mousedown', handleClickOutside);
    };
  }, [openRowMenuId]);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountMenuOpen(false);
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    window.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('mousedown', handleClickOutside);
    };
  }, [accountMenuOpen]);

  const groupedConversations = useMemo(() => {
    const byProject = activeProjectId
      ? conversations.filter((c) => convProjectMap[c.id] === activeProjectId)
      : conversations;
    const q = searchQuery.trim().toLowerCase();
    const matched = q
      ? byProject.filter(
          (c) =>
            c.title.toLowerCase().includes(q) ||
            c.lastMessagePreview.toLowerCase().includes(q),
        )
      : byProject;

    return groupConversationsByDate(matched);
  }, [conversations, searchQuery, activeProjectId, convProjectMap]);

  const commitRename = (id: string) => {
    const trimmed = editDraft.trim();
    if (trimmed) {
      onRenameConversation(id, trimmed);
    }
    setEditingId(null);
  };

  const closeAllOverlays = () => {
    setMoreOpen(false);
    setOpenRowMenuId(null);
    setAccountMenuOpen(false);
    onCloseMobile();
  };

  const moreItems: Array<{
    label: string;
    icon: typeof FlaskConical;
    onClick: () => void;
  }> = [
    {
      label: 'Voice Mode',
      icon: Radio,
      onClick: () => {
        onOpenLiveStudio();
        closeAllOverlays();
      },
    },
    {
      label: 'Deep Research',
      icon: Compass,
      onClick: () => {
        onOpenWorkbench('deep_research');
        closeAllOverlays();
      },
    },
    {
      label: 'Clavion Space',
      icon: Kanban,
      onClick: () => {
        onOpenWorkbench('clavion_space');
        closeAllOverlays();
      },
    },
    {
      label: 'Multi-AI & Factory',
      icon: FlaskConical,
      onClick: () => {
        onOpenWorkbench('autopilot');
        closeAllOverlays();
      },
    },
    {
      label: 'Video Editor',
      icon: Film,
      onClick: () => {
        onOpenWorkbench('video_editor');
        closeAllOverlays();
      },
    },
    {
      label: 'YouTube Helper',
      icon: Youtube,
      onClick: () => {
        onOpenWorkbench('youtube');
        closeAllOverlays();
      },
    },
    {
      label: 'Smart Assistant',
      icon: Brain,
      onClick: () => {
        onOpenWorkbench('frontier');
        closeAllOverlays();
      },
    },
    {
      label: 'Voice Studio',
      icon: Volume2,
      onClick: () => {
        onOpenWorkbench('tts');
        closeAllOverlays();
      },
    },
    ...(onOpenCommandPalette
      ? [
          {
            label: 'Search chats',
            icon: Search,
            onClick: () => {
              onOpenCommandPalette();
              closeAllOverlays();
            },
          },
        ]
      : []),
  ];

  const renderConversationRow = (conv: ConversationRecord) => {
    const isActive = conv.id === activeConversationId;
    const isEditing = editingId === conv.id;
    const isMenuOpen = openRowMenuId === conv.id;
    const isRowStreaming = streamingConversationId === conv.id;
    const assignedProjectId = convProjectMap[conv.id] || null;

    return (
      <div
        key={conv.id}
        ref={isMenuOpen ? rowMenuRef : undefined}
        className={`group relative flex items-center rounded-[10px] transition-colors duration-150 ${
          isActive || isMenuOpen
            ? 'bg-[var(--clavion-surface-hover)] text-[var(--clavion-ink)]'
            : 'text-[var(--clavion-ink)]/85 hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]/65'
        }`}
      >
        {isEditing ? (
          <div className="flex items-center gap-1 w-full px-2.5 py-1.5">
            <input
              type="text"
              value={editDraft}
              onChange={(e) => setEditDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitRename(conv.id);
                if (e.key === 'Escape') setEditingId(null);
              }}
              autoFocus
              aria-label="Conversation title"
              className="flex-1 min-w-0 bg-[var(--clavion-bg)] border border-[var(--clavion-border-strong)] rounded-md px-2 py-1 text-[13px] text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
            />
            <button
              type="button"
              onClick={() => commitRename(conv.id)}
              className="p-1.5 rounded-md text-[var(--clavion-success)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
              aria-label="Save title"
            >
              <Check className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setEditingId(null)}
              className="p-1.5 rounded-md text-[var(--clavion-ink-subtle)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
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
                closeAllOverlays();
              }}
              title={conv.title}
              className="flex-1 min-w-0 flex items-center gap-2 text-left px-3 py-2 min-h-[38px] rounded-[10px] focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] cursor-pointer"
            >
              <span
                className={`flex-1 min-w-0 text-[13.5px] leading-snug truncate ${
                  isActive ? 'font-medium text-[var(--clavion-ink)]' : 'font-normal text-[var(--clavion-ink)]/90'
                }`}
              >
                {conv.title}
              </span>
              {isRowStreaming ? (
                <Loader2
                  className="w-3.5 h-3.5 shrink-0 text-[var(--clavion-ink-subtle)] animate-spin"
                  aria-label="Generating reply"
                />
              ) : (
                conv.pinned && !isMenuOpen && (
                  <Pin
                    className="w-3 h-3 shrink-0 text-[var(--clavion-ink-subtle)] group-hover:hidden"
                    aria-label="Pinned"
                  />
                )
              )}
            </button>

            <div
              className={`pr-1 shrink-0 transition-opacity duration-150 ${
                isMenuOpen || isActive
                  ? 'opacity-100'
                  : 'opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100'
              }`}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setOpenRowMenuId((prev) => (prev === conv.id ? null : conv.id));
                }}
                aria-label={`Conversation options for ${conv.title}`}
                aria-haspopup="menu"
                aria-expanded={isMenuOpen}
                data-testid={`conv-menu-trigger-${conv.id}`}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-bg)]/70 transition-colors cursor-pointer"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
            </div>

            {isMenuOpen && (
              <div
                role="menu"
                aria-label="Conversation actions"
                style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
                className="absolute right-1 top-full mt-1 w-48 rounded-xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface-elevated)] p-1.5 z-50 space-y-0.5 text-[13px]"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpenRowMenuId(null);
                    onTogglePinConversation(conv.id, !conv.pinned);
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 min-h-[34px] rounded-lg text-left text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
                >
                  <Pin className="w-3.5 h-3.5 text-[var(--clavion-ink-muted)] shrink-0" />
                  <span>{conv.pinned ? 'Unpin chat' : 'Pin chat'}</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpenRowMenuId(null);
                    setEditingId(conv.id);
                    setEditDraft(conv.title);
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 min-h-[34px] rounded-lg text-left text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5 text-[var(--clavion-ink-muted)] shrink-0" />
                  <span>Rename</span>
                </button>

                {projects.length > 0 && onAssignConversationProject && (
                  <div className="pt-1 mt-1 border-t border-[var(--clavion-border)] space-y-0.5">
                    <div className="px-2.5 py-0.5 text-[11px] font-medium text-[var(--clavion-ink-subtle)]">
                      Project
                    </div>
                    {projects.slice(0, 5).map((proj) => {
                      const inProj = assignedProjectId === proj.id;
                      return (
                        <button
                          key={proj.id}
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            onAssignConversationProject(conv.id, inProj ? null : proj.id);
                            setOpenRowMenuId(null);
                          }}
                          className="w-full flex items-center justify-between gap-2 px-2.5 min-h-[32px] rounded-lg text-left text-[12.5px] text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-2 min-w-0">
                            <FolderOpen className="w-3.5 h-3.5 text-[var(--clavion-ink-muted)] shrink-0" />
                            <span className="truncate">{proj.name}</span>
                          </span>
                          {inProj && <Check className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)] shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="pt-1 mt-1 border-t border-[var(--clavion-border)]">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpenRowMenuId(null);
                      onDeleteConversation(conv.id);
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 min-h-[34px] rounded-lg text-left text-[var(--clavion-error-accent)] hover:bg-[var(--clavion-error-bg)] transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    );
  };

  const userInitial = useMemo(() => {
    const raw = (user?.displayName || '').trim();
    if (raw) {
      const parts = raw.split(/\s+/).filter(Boolean);
      if (parts.length >= 2) {
        return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
      }
      return parts[0].slice(0, 2).toUpperCase();
    }
    const email = (user?.email || '').trim();
    return email ? email.charAt(0).toUpperCase() : 'U';
  }, [user]);

  const handleExpand = () => {
    if (onExpandDesktop) onExpandDesktop();
  };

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

      {/* Collapsed desktop mini rail — instant access without expanding sidebar */}
      {!open && (
        <aside
          aria-label="Quick navigation rail"
          data-testid="collapsed-sidebar-rail"
          className="hidden lg:flex w-[56px] shrink-0 flex-col items-center justify-between py-3 border-r border-[var(--clavion-border)]/70 bg-[var(--clavion-rail)] select-none"
        >
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={handleExpand}
              aria-label="Open sidebar"
              title="Open sidebar"
              className="group relative w-10 h-10 rounded-xl flex items-center justify-center text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
            >
              <span className="flex items-center justify-center group-hover:opacity-0 transition-opacity duration-150">
                <ClavionLogo size={22} className="text-[var(--clavion-ink)]" />
              </span>
              <PanelLeftOpen className="w-[18px] h-[18px] text-[var(--clavion-ink-muted)] absolute opacity-0 group-hover:opacity-100 transition-opacity duration-150" />
            </button>

            <button
              type="button"
              onClick={onNewChat}
              aria-label="New chat"
              title="New chat (⌘⇧O)"
              className="mt-1 w-10 h-10 rounded-full flex items-center justify-center bg-[var(--clavion-surface-hover)]/85 hover:bg-[var(--clavion-surface-hover)] text-[var(--clavion-ink)] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
            >
              <Pencil className="w-[18px] h-[18px] stroke-[1.75]" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (onOpenCommandPalette) {
                  onOpenCommandPalette();
                } else {
                  handleExpand();
                }
              }}
              aria-label="Search chats"
              title="Search chats (⌘K)"
              className="w-10 h-10 rounded-xl flex items-center justify-center text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
            >
              <Search className="w-[18px] h-[18px] stroke-[1.75]" />
            </button>

            <button
              type="button"
              onClick={handleExpand}
              aria-label="Recent chats"
              title="Recent chats"
              className="w-10 h-10 rounded-xl flex items-center justify-center text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
            >
              <MessageCircle className="w-[18px] h-[18px] stroke-[1.75]" />
            </button>

            <button
              type="button"
              onClick={onOpenMemory}
              aria-label="Library & memory"
              title="Library & memory"
              className="w-10 h-10 rounded-xl flex items-center justify-center text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
            >
              <Library className="w-[18px] h-[18px] stroke-[1.75]" />
            </button>

            {onOpenAgentWorkspace && (
              <button
                type="button"
                onClick={onOpenAgentWorkspace}
                aria-label="Clavion Agent"
                title="Clavion Agent"
                className="w-10 h-10 rounded-xl flex items-center justify-center text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
              >
                <Bot className="w-[18px] h-[18px] stroke-[1.75]" />
              </button>
            )}

            {onOpenCosmicCanvas && (
              <button
                type="button"
                onClick={onOpenCosmicCanvas}
                aria-label="Cosmic Canvas"
                title="Cosmic Canvas (Alt+C)"
                className="w-10 h-10 rounded-xl flex items-center justify-center text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
              >
                <Orbit className="w-[18px] h-[18px] stroke-[1.75]" />
              </button>
            )}
          </div>

          <div className="flex flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Workspace settings"
              title="Settings"
              className="w-9 h-9 rounded-xl flex items-center justify-center text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
            >
              <Settings className="w-[17px] h-[17px]" />
            </button>
            {user ? (
              <button
                type="button"
                onClick={onOpenSettings}
                aria-label="Account and settings"
                title={user.displayName || user.email || 'Account & settings'}
                className="w-9 h-9 rounded-full overflow-hidden flex items-center justify-center bg-[var(--clavion-surface-hover)] text-[var(--clavion-ink)] hover:opacity-90 transition-opacity cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
              >
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'User avatar'}
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded-full object-cover"
                  />
                ) : (
                  <span className="text-[11.5px] font-semibold tracking-tight">
                    {userInitial}
                  </span>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                disabled={signingIn}
                aria-label="Sign in"
                title="Sign in"
                className="w-9 h-9 rounded-full flex items-center justify-center bg-[var(--clavion-surface-hover)] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] disabled:opacity-60 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
              >
                <LogIn className="w-4 h-4" />
              </button>
            )}
          </div>
        </aside>
      )}

      <aside
        style={{ ['--clavion-sidebar-w' as string]: `${resolvedWidth}px` }}
        className={`fixed lg:relative inset-y-0 left-0 z-40 w-[260px] max-w-[85vw] lg:max-w-none lg:w-[var(--clavion-sidebar-w)] shrink-0 flex flex-col border-r border-[var(--clavion-border)]/70 bg-[var(--clavion-rail)] ${
          isResizing ? 'transition-none select-none' : 'transition-transform duration-200 ease-out'
        } ${open ? 'translate-x-0' : '-translate-x-full lg:hidden'}`}
        aria-label="Conversation workspace sidebar"
      >
        {/* Clean studio header row: Brand left, Search + Collapse right */}
        <div className="flex items-center justify-between px-3.5 h-[52px] shrink-0">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              closeAllOverlays();
            }}
            className="flex items-center gap-2 text-left rounded-lg cursor-pointer min-w-0 focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
          >
            <ClavionLogo size={20} className="text-[var(--clavion-ink)] shrink-0" />
            <span className="text-[17px] font-bold tracking-[-0.025em] text-[var(--clavion-ink)] truncate">
              Clavion
            </span>
          </button>

          <div className="flex items-center gap-0.5 shrink-0">
            {onOpenCommandPalette && (
              <button
                type="button"
                onClick={() => {
                  onOpenCommandPalette();
                  closeAllOverlays();
                }}
                className="w-9 h-9 rounded-lg flex items-center justify-center text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
                aria-label="Search chats"
                title="Search chats (⌘K)"
              >
                <Search className="w-[17px] h-[17px] stroke-[1.75]" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onCollapseDesktop();
                onCloseMobile();
              }}
              className="w-9 h-9 rounded-lg flex items-center justify-center text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
            >
              <PanelLeftClose className="w-[17px] h-[17px] stroke-[1.75]" />
            </button>
          </div>
        </div>

        {/* Scrollable body: Primary nav + Projects + Date-grouped Recents */}
        <div className="flex-1 overflow-y-auto px-2.5 pb-4">
          <nav aria-label="Primary workspace navigation" className="space-y-0.5 pt-1">
            <div
              className={`group flex items-center rounded-[10px] transition-colors duration-150 ${
                !activeConversationId && !isTemporaryChat
                  ? 'bg-[var(--clavion-surface-hover)]'
                  : 'hover:bg-[var(--clavion-surface-hover)]/75'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  onNewChat();
                  closeAllOverlays();
                }}
                className="flex-1 min-w-0 flex items-center gap-3 px-3 min-h-[40px] text-[14px] font-medium text-[var(--clavion-ink)] text-left rounded-[10px] cursor-pointer whitespace-nowrap"
              >
                <Pencil className="w-[17px] h-[17px] text-[var(--clavion-ink)] shrink-0 stroke-[1.75]" />
                <span className="truncate">New chat</span>
              </button>
              {onStartTemporaryChat && (
                <button
                  type="button"
                  onClick={() => {
                    onStartTemporaryChat();
                    closeAllOverlays();
                  }}
                  aria-label="Start temporary private chat"
                  aria-pressed={isTemporaryChat}
                  title="Temporary private chat (not saved)"
                  className={`mr-1.5 w-8 h-8 rounded-lg flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                    isTemporaryChat
                      ? 'text-[var(--clavion-accent-ink)] bg-[var(--clavion-accent-soft)] opacity-100'
                      : 'text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-bg)]/70 opacity-75 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100'
                  }`}
                >
                  <EyeOff className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                onOpenWorkbench('visual_studio');
                closeAllOverlays();
              }}
              className="w-full flex items-center gap-3 px-3 min-h-[40px] rounded-[10px] text-[14px] font-normal text-[var(--clavion-ink)]/85 hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]/70 transition-colors cursor-pointer text-left whitespace-nowrap"
            >
              <Images className="w-[17px] h-[17px] text-[var(--clavion-ink-muted)] shrink-0 stroke-[1.75]" />
              <span className="truncate">Images</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onOpenMemory();
                closeAllOverlays();
              }}
              className="w-full flex items-center justify-between gap-2 px-3 min-h-[40px] rounded-[10px] text-[14px] font-normal text-[var(--clavion-ink)]/85 hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]/70 transition-colors cursor-pointer text-left whitespace-nowrap"
            >
              <span className="inline-flex items-center gap-3 min-w-0">
                <Library className="w-[17px] h-[17px] text-[var(--clavion-ink-muted)] shrink-0 stroke-[1.75]" />
                <span className="truncate">Library</span>
              </span>
              {memoryCount > 0 && (
                <span className="text-[12px] text-[var(--clavion-ink-subtle)] tabular-nums shrink-0">
                  {memoryCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                onOpenWorkbench('plugins');
                closeAllOverlays();
              }}
              className="w-full flex items-center gap-3 px-3 min-h-[40px] rounded-[10px] text-[14px] font-normal text-[var(--clavion-ink)]/85 hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]/70 transition-colors cursor-pointer text-left whitespace-nowrap"
            >
              <AtSign className="w-[17px] h-[17px] text-[var(--clavion-ink-muted)] shrink-0 stroke-[1.75]" />
              <span className="truncate">Skills &amp; Plugins</span>
            </button>

            {onOpenAgentWorkspace && (
              <button
                type="button"
                onClick={() => {
                  onOpenAgentWorkspace();
                  closeAllOverlays();
                }}
                className="w-full flex items-center gap-3 px-3 min-h-[40px] rounded-[10px] text-[14px] font-normal text-[var(--clavion-ink)]/85 hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]/70 transition-colors cursor-pointer text-left whitespace-nowrap"
              >
                <Bot className="w-[17px] h-[17px] text-[var(--clavion-ink-muted)] shrink-0 stroke-[1.75]" />
                <span className="truncate">Clavion Agent</span>
              </button>
            )}

            {onOpenCosmicCanvas && (
              <button
                type="button"
                data-testid="sidebar-cosmic-canvas-btn"
                onClick={() => {
                  onOpenCosmicCanvas();
                  closeAllOverlays();
                }}
                className="w-full flex items-center gap-3 px-3 min-h-[40px] rounded-[10px] text-[14px] font-normal text-[var(--clavion-ink)]/85 hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]/70 transition-colors cursor-pointer text-left whitespace-nowrap"
              >
                <Orbit className="w-[17px] h-[17px] text-[var(--clavion-ink-muted)] shrink-0 stroke-[1.75]" />
                <span className="truncate">Cosmic Canvas</span>
              </button>
            )}

            <div ref={moreRef} className="relative">
              <button
                type="button"
                onClick={() => setMoreOpen((prev) => !prev)}
                aria-expanded={moreOpen}
                className={`w-full flex items-center justify-between px-3 min-h-[40px] rounded-[10px] text-[14px] font-normal transition-colors cursor-pointer text-left whitespace-nowrap ${
                  moreOpen
                    ? 'bg-[var(--clavion-surface-hover)]/80 text-[var(--clavion-ink)]'
                    : 'text-[var(--clavion-ink)]/85 hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]/70'
                }`}
              >
                <span className="inline-flex items-center gap-3 min-w-0">
                  <LayoutGrid className="w-[17px] h-[17px] text-[var(--clavion-ink-muted)] shrink-0 stroke-[1.75]" />
                  <span className="truncate">Tools &amp; Studio</span>
                </span>
                <ChevronRight
                  className={`w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] transition-transform duration-150 shrink-0 ${
                    moreOpen ? 'rotate-90' : ''
                  }`}
                />
              </button>

              {moreOpen && (
                <div className="mt-1 mb-2 pl-2 pr-1 py-1 space-y-0.5 rounded-xl bg-[var(--clavion-surface)] border border-[var(--clavion-border)]">
                  {moreItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={item.onClick}
                        className="w-full flex items-center gap-2.5 px-2.5 min-h-[34px] rounded-lg text-[13px] text-[var(--clavion-ink)]/85 hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer text-left whitespace-nowrap"
                      >
                        <Icon className="w-4 h-4 text-[var(--clavion-ink-subtle)] shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </nav>

          {/* Projects section */}
          <section className="mt-6" aria-label="Projects">
            <div className="group flex items-center justify-between px-3 pb-1.5">
              <button
                type="button"
                onClick={() => {
                  if (activeProjectId && onSelectProject) {
                    onSelectProject(null);
                  } else if (onOpenProjects) {
                    onOpenProjects();
                    closeAllOverlays();
                  }
                }}
                className="text-[12px] font-medium text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] transition-colors cursor-pointer"
              >
                Projects
              </button>
              {onOpenProjects && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenProjects();
                    closeAllOverlays();
                  }}
                  aria-label="Manage projects"
                  title="New or manage projects"
                  className="p-1.5 rounded-md text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] opacity-75 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {projects.length === 0 ? (
              onOpenProjects ? (
                <button
                  type="button"
                  onClick={() => {
                    onOpenProjects();
                    closeAllOverlays();
                  }}
                  className="w-full px-3 py-1.5 text-left text-[13px] text-[var(--clavion-ink-subtle)]/80 hover:text-[var(--clavion-ink-muted)] transition-colors cursor-pointer"
                >
                  Create a project
                </button>
              ) : (
                <div className="px-3 py-1.5 text-[13px] text-[var(--clavion-ink-subtle)]/80">
                  No projects
                </div>
              )
            ) : (
              <div className="space-y-0.5">
                {projects.map((proj) => {
                  const selected = proj.id === activeProjectId;
                  return (
                    <button
                      key={proj.id}
                      type="button"
                      onClick={() => {
                        if (onSelectProject) {
                          onSelectProject(selected ? null : proj.id);
                        }
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 min-h-[36px] rounded-[10px] text-[13.5px] transition-colors cursor-pointer text-left ${
                        selected
                          ? 'bg-[var(--clavion-surface-hover)] font-medium text-[var(--clavion-ink)]'
                          : 'text-[var(--clavion-ink)]/85 hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]/65'
                      }`}
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] shrink-0" />
                      <span className="truncate flex-1">{proj.name}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Date-grouped conversation history */}
          <section className="mt-6" aria-label="Conversation history">
            <div className="group flex items-center justify-between px-3 pb-1.5">
              <span className="text-[12px] font-medium text-[var(--clavion-ink-subtle)]">
                Your chats
              </span>
              {conversations.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterOpen((prev) => {
                      if (prev) setSearchQuery('');
                      return !prev;
                    });
                  }}
                  aria-label="Filter recent chats"
                  title="Filter chats"
                  className={`p-1.5 rounded-md text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-opacity cursor-pointer ${
                    filterOpen || searchQuery
                      ? 'opacity-100 text-[var(--clavion-ink)]'
                      : 'opacity-75 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100'
                  }`}
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {filterOpen && (
              <div className="px-1.5 pb-2.5">
                <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[var(--clavion-surface)] border border-[var(--clavion-border)] focus-within:border-[var(--clavion-border-strong)] transition-colors">
                  <Search className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] shrink-0" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter chats…"
                    aria-label="Filter conversation history"
                    autoFocus
                    className="flex-1 min-w-0 bg-transparent text-[13px] text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none"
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

            {loadingConversations ? (
              <SidebarSkeleton />
            ) : groupedConversations.length === 0 ? (
              <div className="px-3 py-2 text-[13px] text-[var(--clavion-ink-subtle)]/80">
                {searchQuery ? 'No matching chats.' : 'No recent chats'}
              </div>
            ) : (
              <div className="space-y-4">
                {groupedConversations.map((group) => (
                  <div key={group.id} data-testid={`conv-group-${group.id}`} className="space-y-0.5">
                    <div className="px-3 py-1 text-[11px] font-medium text-[var(--clavion-ink-subtle)]">
                      {group.label}
                    </div>
                    <div className="space-y-0.5">
                      {group.items.map(renderConversationRow)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Account Popover Menu anchored cleanly at sidebar bottom */}
        <div
          ref={accountMenuRef}
          className="relative px-2.5 py-2.5 border-t border-[var(--clavion-border)] shrink-0"
        >
          {accountMenuOpen && (
            <div
              role="menu"
              aria-label="Account menu"
              style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
              className="absolute left-2.5 right-2.5 bottom-full mb-2 rounded-2xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface-elevated)] p-1.5 z-50 space-y-0.5 text-[13.5px]"
            >
              <div className="px-3 py-2 border-b border-[var(--clavion-border)] mb-1">
                <div className="text-[13px] font-semibold text-[var(--clavion-ink)] truncate">
                  {user ? user.displayName || 'Clavion User' : 'Local Workspace'}
                </div>
                <div className="text-[11.5px] text-[var(--clavion-ink-subtle)] truncate">
                  {user?.email || `${conversations.length} saved chats`}
                </div>
              </div>

              {onOpenPersonalization && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onOpenPersonalization();
                    closeAllOverlays();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 min-h-[38px] rounded-xl text-left text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
                >
                  <SlidersHorizontal className="w-4 h-4 text-[var(--clavion-ink-muted)] shrink-0" />
                  <span>Personalization</span>
                </button>
              )}

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onOpenSettings();
                  closeAllOverlays();
                }}
                className="w-full flex items-center gap-2.5 px-3 min-h-[38px] rounded-xl text-left text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
              >
                <Settings className="w-4 h-4 text-[var(--clavion-ink-muted)] shrink-0" />
                <span>Settings</span>
              </button>

              {onOpenHelp && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onOpenHelp();
                    closeAllOverlays();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 min-h-[38px] rounded-xl text-left text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
                >
                  <HelpCircle className="w-4 h-4 text-[var(--clavion-ink-muted)] shrink-0" />
                  <span>Help &amp; shortcuts</span>
                </button>
              )}

              {isSuperAdmin && onOpenAdmin && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onOpenAdmin();
                    closeAllOverlays();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 min-h-[38px] rounded-xl text-left text-[var(--clavion-accent-ink)] hover:bg-[var(--clavion-accent-soft)]/70 transition-colors cursor-pointer"
                >
                  <Shield className="w-4 h-4 shrink-0" />
                  <span>Admin Console</span>
                </button>
              )}

              <div className="my-1 border-t border-[var(--clavion-border)]" />

              {user ? (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    onSignOut();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 min-h-[38px] rounded-xl text-left text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4 text-[var(--clavion-ink-muted)] shrink-0" />
                  <span>Sign out</span>
                </button>
              ) : (
                <button
                  type="button"
                  role="menuitem"
                  disabled={signingIn}
                  onClick={() => {
                    setAccountMenuOpen(false);
                    onSignIn();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 min-h-[38px] rounded-xl text-left text-[var(--clavion-accent-ink)] hover:bg-[var(--clavion-accent-soft)]/70 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <LogIn className="w-4 h-4 shrink-0" />
                  <span>{signingIn ? 'Signing in…' : 'Sign in with Google'}</span>
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => setAccountMenuOpen((prev) => !prev)}
            aria-haspopup="menu"
            aria-expanded={accountMenuOpen}
            data-testid="sidebar-account-trigger"
            className={`w-full flex items-center justify-between gap-2.5 px-2 py-2 min-h-[44px] rounded-xl text-left transition-colors cursor-pointer ${
              accountMenuOpen
                ? 'bg-[var(--clavion-surface-hover)]'
                : 'hover:bg-[var(--clavion-surface-hover)]/75'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              {user ? (
                user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'User avatar'}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full object-cover ring-1 ring-[var(--clavion-border-strong)] shrink-0"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-[var(--clavion-surface-hover)] text-[var(--clavion-ink)] ring-1 ring-[var(--clavion-border)] flex items-center justify-center text-xs font-semibold shrink-0">
                    {userInitial}
                  </div>
                )
              ) : (
                <div className="w-8 h-8 rounded-full bg-[var(--clavion-surface-hover)] text-[var(--clavion-ink-muted)] ring-1 ring-[var(--clavion-border)] flex items-center justify-center text-xs font-semibold shrink-0">
                  C
                </div>
              )}
              <div className="min-w-0 leading-tight">
                <div className="text-[13.5px] font-medium text-[var(--clavion-ink)] truncate">
                  {user ? user.displayName || 'Clavion User' : 'Local Session'}
                </div>
                <div className="text-[11.5px] text-[var(--clavion-ink-subtle)] truncate">
                  {user ? user.email || 'Cloud synced' : 'Sign in to sync'}
                </div>
              </div>
            </div>
            <ChevronUp
              className={`w-4 h-4 text-[var(--clavion-ink-subtle)] shrink-0 transition-transform duration-150 ${
                accountMenuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>

        {/* Desktop horizontal drag resize handle on right border */}
        {open && onChangeWidth && (
          <div
            role="separator"
            tabIndex={0}
            aria-orientation="vertical"
            aria-label="Resize navigation sidebar"
            aria-valuemin={MIN_SIDEBAR_WIDTH}
            aria-valuemax={MAX_SIDEBAR_WIDTH}
            aria-valuenow={resolvedWidth}
            title="Drag to resize · Double-click to reset"
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.preventDefault();
              dragStateRef.current = { startX: e.clientX, startWidth: resolvedWidth };
              setIsResizing(true);
            }}
            onDoubleClick={() => onChangeWidth(DEFAULT_SIDEBAR_WIDTH)}
            onKeyDown={(e) => {
              const step = e.shiftKey ? 32 : 16;
              if (e.key === 'ArrowLeft') {
                e.preventDefault();
                onChangeWidth(clampSidebarWidth(resolvedWidth - step));
              } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                onChangeWidth(clampSidebarWidth(resolvedWidth + step));
              } else if (e.key === 'Home') {
                e.preventDefault();
                onChangeWidth(DEFAULT_SIDEBAR_WIDTH);
              }
            }}
            className="hidden lg:flex absolute top-0 -right-[5px] bottom-0 w-[10px] z-20 cursor-col-resize items-center justify-center group/resize focus-visible:outline-none"
          >
            <span
              className={`h-full transition-all duration-150 ${
                isResizing
                  ? 'w-[2px] bg-[var(--clavion-accent)] opacity-100'
                  : 'w-[2px] bg-[var(--clavion-border-strong)] opacity-0 group-hover/resize:opacity-100 group-focus-visible/resize:opacity-100 group-focus-visible/resize:bg-[var(--clavion-accent)]'
              }`}
            />
            {isResizing && (
              <span className="pointer-events-none absolute top-4 left-3 px-1.5 py-0.5 rounded-md bg-[var(--clavion-ink)] text-[var(--clavion-bg)] text-[10.5px] font-medium tabular-nums shadow-sm whitespace-nowrap">
                {resolvedWidth}px
              </span>
            )}
          </div>
        )}
      </aside>
    </>
  );
}
