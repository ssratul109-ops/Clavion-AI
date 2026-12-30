import {
  ArrowDown,
  Brain,
  Check,
  ChevronDown,
  EyeOff,
  Menu,
  Pin,
  RotateCcw,
  Search,
  Share2,
  ShieldCheck,
  SquarePen,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { Composer } from './components/Composer';
import { ConfirmDialog } from './components/ConfirmDialog';
import { EmptyState, type ClavionPillarId } from './components/EmptyState';
import { HauntedWorldBackdrop } from './components/HauntedWorldBackdrop';
import { HelpShortcutsModal } from './components/HelpShortcutsModal';
import {
  SeasonalCanvas,
  useSeasonalController,
} from './components/SeasonalOverlay';
import { MessageItem } from './components/MessageItem';
import { ModelSelectorDropdown } from './components/ModelSelectorDropdown';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import type { SettingsTabId } from './components/SettingsModal';
import { Sidebar } from './components/Sidebar';
import { ThreadSkeleton } from './components/SkeletonLoader';
import { SourcesPanel } from './components/SourcesPanel';
import type { LabTab } from './components/WorkbenchModal';
import { useAuth } from './hooks/useAuth';
import { authFetch } from './lib/adminApi';
import { DEFAULT_GLOBAL_MODE_VISUAL_SYSTEM } from './lib/commandRegistry';
import { enrichCitationsFromCache, rememberCitationMetadata } from './lib/citationCache';
import type { ModeSyncPayload } from './lib/persistentMode';
import {
  loadLocalMetaRules,
  probeEdgeCapabilities,
  runEdgeLocalInference,
  upsertLocalMetaRule,
} from './lib/edgeCompute';
import {
  getActiveCustomAgent,
  setActiveAgentId,
  type CustomAgent,
} from './lib/agentStore';
import { getActivePluginDirectives, pinPluginToComposer } from './lib/pluginStore';
import { buildPersonalizationSummary, loadPersonalization } from './lib/personalizationStore';
import {
  HeaderNotificationBell,
  ScreenNotificationStack,
} from './components/NotificationCenterUI';
import { AuthRecoveryBanner } from './components/AuthRecoveryBanner';
import { emitAppNotification } from './lib/notificationCenter';
import { TurnJumpRail } from './components/TurnJumpRail';
import {
  ACTIVE_PROJECT_STORAGE_KEY,
  ANSWER_VERSION_IDX_STORAGE_KEY,
  ANSWER_VERSIONS_STORAGE_KEY,
  clampSidebarWidth,
  CONV_PROJECT_MAP_STORAGE_KEY,
  DEFAULT_SIDEBAR_WIDTH,
  extractPrimaryCanvasArtifact,
  formatUserFacingError,
  GUEST_CONVS_STORAGE_KEY,
  GUEST_MEMS_STORAGE_KEY,
  GUEST_MSGS_STORAGE_KEY,
  HAUNTED_DEFAULT_MIGRATED_KEY,
  loadInitialPrefs,
  loadSidebarWidth,
  MESSAGE_FEEDBACK_STORAGE_KEY,
  MODE_LABELS,
  PROJECTS_STORAGE_KEY,
  readJsonStorage,
  resolveIsDarkTheme,
  saveLocalPrefs,
  saveSidebarWidth,
  THEME_EXPLICIT_STORAGE_KEY,
  THEME_MENU_OPTIONS,
  writeJsonStorage,
  YOUTUBE_CLONE_STORAGE_KEY,
  type RetryContext,
} from './lib/workspaceStorage';
import {
  buildConversationsJsonExport,
  buildConversationsMarkdownExport,
} from './lib/conversationGroups';
import {
  createChatMessage,
  createConversation,
  createMemoryItem,
  deleteChatMessage,
  deleteConversation,
  deleteMemoryItem,
  deleteMessageFeedbackCloud,
  fetchAnswerVersionsCloud,
  fetchConversationMessages,
  fetchMessageFeedbackMap,
  generateRecordId,
  renameOrPinConversation,
  saveAnswerVersionStackCloud,
  saveMessageFeedbackCloud,
  subscribeConversations,
  subscribeMemories,
  subscribeMessages,
  updateChatMessage,
  updateConversationActivity,
  updateMemoryItem,
} from './lib/clavionStore';
import {
  checkMemoryConflictRemote,
  type MemoryConflictResult,
} from './lib/memoryConflict';
import {
  buildProjectBackupJson,
  buildProjectExportHtml,
  downloadTextFile,
  parseProjectBackupJson,
  triggerPrintablePdf,
} from './lib/projectBackup';
import {
  buildNotebookContextForPrompt,
  indexAttachmentPayloadIntoProjectNotebook,
  removeProjectNotebookProject,
} from './lib/projectNotebook';
import {
  detectScheduleIntentFromPrompt,
  executeScheduledAutopilotTask,
  loadAutopilotSchedules,
  upsertAutopilotSchedule,
} from './lib/autopilotScheduler';
import {
  applyLiveDocPatchToArtifact,
  normalizeArtifactTabs,
  serializeLiveDocMessage,
  stripStreamingMarkers,
} from './lib/liveDocUtils';
import type {
  ArtifactItem,
  AttachmentPayload,
  CanvasContextPayload,
  ChatMessageRecord,
  CitationItem,
  ClavionEngineId,
  CodeExecutionBlock,
  ConversationRecord,
  DocActivityOp,
  IntelligenceMode,
  MemoryCategory,
  MemoryItemRecord,
  MemorySuggestion,
  PlaceCitationItem,
  ProjectWorkspace,
  ResponseStyle,
  SearchFocus,
  StreamEvent,
  TextSizePreference,
  ThemePreference,
  ThinkingEffortOption,
  ToolExecutionStep,
  ToolPreset,
  YouTubeAssistantContext,
  YouTubeChannelProfile,
} from './types/clavion';

const LazyArtifactDrawer = lazy(() =>
  import('./components/ArtifactDrawer').then((mod) => ({ default: mod.ArtifactDrawer })),
);

const LazyMemoryModal = lazy(() =>
  import('./components/MemoryModal').then((mod) => ({ default: mod.MemoryModal })),
);
const LazySettingsModal = lazy(() =>
  import('./components/SettingsModal').then((mod) => ({ default: mod.SettingsModal })),
);
const LazyLiveStudioModal = lazy(() =>
  import('./components/LiveStudioModal').then((mod) => ({ default: mod.LiveStudioModal })),
);
const LazyWorkbenchModal = lazy(() =>
  import('./components/WorkbenchModal').then((mod) => ({ default: mod.WorkbenchModal })),
);
const LazyProjectModal = lazy(() =>
  import('./components/ProjectModal').then((mod) => ({ default: mod.ProjectModal })),
);
const LazyShareModal = lazy(() =>
  import('./components/ShareModal').then((mod) => ({ default: mod.ShareModal })),
);
const LazyPromptLibraryModal = lazy(() =>
  import('./components/PromptLibraryModal').then((mod) => ({ default: mod.PromptLibraryModal })),
);
const LazySharedChatView = lazy(() =>
  import('./components/SharedChatView').then((mod) => ({ default: mod.SharedChatView })),
);
const LazyAdminDashboard = lazy(() =>
  import('./admin/AdminDashboard').then((mod) => ({ default: mod.AdminDashboard })),
);
const LazyClavionAgentPanel = lazy(() =>
  import('./components/ClavionAgentPanel').then((mod) => ({ default: mod.ClavionAgentPanel })),
);
const LazyCosmicCanvas = lazy(() =>
  import('./components/CosmicCanvas').then((mod) => ({ default: mod.CosmicCanvas })),
);



export default function App() {
  const {
    user,
    authReady,
    profile,
    signingIn,
    authIssue,
    dismissAuthError,
    isSuperAdmin,
    signInWithGoogle,
    signInWithGoogleRedirect,
    reconnectWorkspace,
    signOutUser,
    saveProfile,
  } = useAuth();

  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/',
  );
  const [sharedViewId, setSharedViewId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const id = new URLSearchParams(window.location.search).get('share');
    return id && /^[a-zA-Z0-9_-]{1,128}$/.test(id) ? id : null;
  });

  const navigateTo = useCallback((nextPath: string) => {
    if (typeof window === 'undefined') return;
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setPathname(nextPath);
  }, []);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Support PWA launcher shortcut query parameters (?mode=research, ?studio=1)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const shortcutMode = params.get('mode');
    const openStudio = params.get('studio');
    if (shortcutMode && shortcutMode in MODE_LABELS) {
      setMode(shortcutMode as IntelligenceMode);
    }
    if (openStudio === '1') {
      setLiveStudioOpen(true);
    }
    if (shortcutMode || openStudio) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  const initialPrefs = useMemo(() => loadInitialPrefs(), []);

  // Theme & preferences (hydrated from localStorage for guests, synced with Firestore when signed in)
  const [themePref, setThemePref] = useState<ThemePreference>(initialPrefs.theme);
  const [textSizePref, setTextSizePref] = useState<TextSizePreference>(
    initialPrefs.textSize || 'comfortable',
  );
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false,
  );
  const [mode, setMode] = useState<IntelligenceMode>(initialPrefs.defaultMode);
  const [preferredModel, setPreferredModel] = useState<ClavionEngineId>(
    initialPrefs.preferredModel,
  );
  const [thinkingEffort, setThinkingEffort] = useState<ThinkingEffortOption>(
    initialPrefs.thinkingEffort || 'auto',
  );
  const [responseStyle, setResponseStyle] = useState<ResponseStyle>(
    initialPrefs.responseStyle || 'balanced',
  );
  const [searchFocus, setSearchFocus] = useState<SearchFocus>(
    initialPrefs.searchFocus || 'all',
  );
  const [customInstructions, setCustomInstructions] = useState(initialPrefs.customInstructions);
  const [memoryEnabled, setMemoryEnabled] = useState(initialPrefs.memoryEnabled);
  const [voiceName, setVoiceName] = useState(initialPrefs.voiceName);

  // Layout state
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  );
  const [sidebarWidth, setSidebarWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? loadSidebarWidth() : DEFAULT_SIDEBAR_WIDTH,
  );
  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveSidebarWidth(sidebarWidth);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [sidebarWidth]);
  const [memoryModalOpen, setMemoryModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<SettingsTabId>('general');
  const [helpModalOpen, setHelpModalOpen] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<
    | { kind: 'delete_conv'; convId: string; title: string }
    | { kind: 'clear_local_history' }
    | null
  >(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [liveStudioOpen, setLiveStudioOpen] = useState(false);
  const [sourcesPanelOpen, setSourcesPanelOpen] = useState(false);
  const [focusedSourcesMsgId, setFocusedSourcesMsgId] = useState<string | null>(null);
  const [workbenchOpen, setWorkbenchOpen] = useState(false);
  const [workbenchInitialTab, setWorkbenchInitialTab] = useState<LabTab>('deep_research');
  const [agentPanelOpen, setAgentPanelOpen] = useState(false);
  const [cosmicCanvasOpen, setCosmicCanvasOpen] = useState(false);
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [promptLibraryOpen, setPromptLibraryOpen] = useState(false);
  const closeAllWorkspaceViews = useCallback(() => {
    setMemoryModalOpen(false);
    setSettingsModalOpen(false);
    setLiveStudioOpen(false);
    setWorkbenchOpen(false);
    setAgentPanelOpen(false);
    setProjectModalOpen(false);
    setPromptLibraryOpen(false);
  }, []);
  const openWorkspaceView = useCallback(
    (
      view: 'memory' | 'settings' | 'live' | 'workbench' | 'agent' | 'projects' | 'prompts',
      opts?: { settingsTab?: SettingsTabId; workbenchTab?: LabTab },
    ) => {
      closeAllWorkspaceViews();
      if (view === 'memory') setMemoryModalOpen(true);
      else if (view === 'settings') {
        if (opts?.settingsTab) setSettingsInitialTab(opts.settingsTab);
        setSettingsModalOpen(true);
      } else if (view === 'live') setLiveStudioOpen(true);
      else if (view === 'workbench') {
        if (opts?.workbenchTab) setWorkbenchInitialTab(opts.workbenchTab);
        setWorkbenchOpen(true);
      } else if (view === 'agent') setAgentPanelOpen(true);
      else if (view === 'projects') setProjectModalOpen(true);
      else if (view === 'prompts') setPromptLibraryOpen(true);
    },
    [closeAllWorkspaceViews],
  );
  const hasActiveWorkspaceView =
    memoryModalOpen ||
    settingsModalOpen ||
    liveStudioOpen ||
    workbenchOpen ||
    agentPanelOpen ||
    projectModalOpen ||
    promptLibraryOpen;
  const [pendingScrollMessageId, setPendingScrollMessageId] = useState<string | null>(null);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [activeArtifact, setActiveArtifact] = useState<ArtifactItem | null>(null);
  const [followUpsByMsgId, setFollowUpsByMsgId] = useState<Record<string, string[]>>({});
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [titleMenuOpen, setTitleMenuOpen] = useState(false);
  const themeMenuRef = useRef<HTMLDivElement | null>(null);
  const titleMenuRef = useRef<HTMLDivElement | null>(null);
  const seasonal = useSeasonalController();

  // Projects, Workspaces & Temporary Chat state
  const [projects, setProjects] = useState<ProjectWorkspace[]>(() =>
    typeof window !== 'undefined'
      ? readJsonStorage<ProjectWorkspace[]>(PROJECTS_STORAGE_KEY, [])
      : [],
  );
  const [activeProjectId, setActiveProjectId] = useState<string | null>(() =>
    typeof window !== 'undefined'
      ? readJsonStorage<string | null>(ACTIVE_PROJECT_STORAGE_KEY, null)
      : null,
  );
  const [convProjectMap, setConvProjectMap] = useState<Record<string, string>>(() =>
    typeof window !== 'undefined'
      ? readJsonStorage<Record<string, string>>(CONV_PROJECT_MAP_STORAGE_KEY, {})
      : {},
  );
  const [isTemporaryChat, setIsTemporaryChat] = useState(false);
  const [tempMessages, setTempMessages] = useState<ChatMessageRecord[]>([]);

  // Persistent Cloned YouTube Channel Assistant
  const [youtubeCloneState, setYoutubeCloneState] = useState<{
    active: boolean;
    profile: YouTubeChannelProfile | null;
  }>(() =>
    typeof window !== 'undefined'
      ? readJsonStorage<{ active: boolean; profile: YouTubeChannelProfile | null }>(
          YOUTUBE_CLONE_STORAGE_KEY,
          { active: false, profile: null },
        )
      : { active: false, profile: null },
  );

  useEffect(() => {
    writeJsonStorage(YOUTUBE_CLONE_STORAGE_KEY, youtubeCloneState);
  }, [youtubeCloneState]);

  const activeYoutubeChannelContext: YouTubeAssistantContext | undefined = useMemo(() => {
    if (!youtubeCloneState.active || !youtubeCloneState.profile) return undefined;
    const p = youtubeCloneState.profile;
    return {
      channelTitle: p.channelTitle,
      channelUrl: p.channelUrl,
      coreNiche: p.coreNiche,
      subNiches: p.subNiches,
      detectedLanguage: p.detectedLanguage,
      audiencePersona: p.audiencePersona,
      voiceAndHookSignature: p.voiceAndHookSignature,
      winningPatterns: p.winningPatterns,
      growthBottlenecks: p.growthBottlenecks,
      topRecentTitles: p.recentVideos.slice(0, 5).map((v) => v.title),
    };
  }, [youtubeCloneState]);

  // Tool preset, geolocation, and dictation draft injection
  const [toolPreset, setToolPreset] = useState<ToolPreset>('auto');
  const [userLocation, setUserLocation] = useState<{ latitude: number; longitude: number } | undefined>(
    undefined,
  );
  const [externalDraft, setExternalDraft] = useState<{ id: number; text: string } | null>(null);
  const [externalDroppedFiles, setExternalDroppedFiles] = useState<{ id: number; files: File[] } | null>(null);
  const [workspaceDragOver, setWorkspaceDragOver] = useState(false);
  const [runtimeExtrasByMsgId, setRuntimeExtrasByMsgId] = useState<
    Record<
      string,
      {
        codeExecutions?: CodeExecutionBlock[];
        places?: PlaceCitationItem[];
        toolSteps?: ToolExecutionStep[];
        docOps?: DocActivityOp[];
        modelUsed?: string;
        attachmentPreviews?: Array<string | undefined>;
      }
    >
  >({});

  // Conversations & messages (cloud when signed in, persisted localStorage when guest + cloud optimistic fallback)
  const [cloudConversations, setCloudConversations] = useState<ConversationRecord[]>([]);
  const [pendingCloudConvs, setPendingCloudConvs] = useState<ConversationRecord[]>([]);
  const [loadingConversations, setLoadingConversations] = useState(false);
  const [localConversations, setLocalConversations] = useState<ConversationRecord[]>(() =>
    typeof window !== 'undefined' ? readJsonStorage<ConversationRecord[]>(GUEST_CONVS_STORAGE_KEY, []) : [],
  );
  const [cloudMessages, setCloudMessages] = useState<ChatMessageRecord[]>([]);
  const [pendingCloudMessages, setPendingCloudMessages] = useState<Record<string, ChatMessageRecord[]>>({});
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [localMessagesByConv, setLocalMessagesByConv] = useState<
    Record<string, ChatMessageRecord[]>
  >(() =>
    typeof window !== 'undefined'
      ? readJsonStorage<Record<string, ChatMessageRecord[]>>(GUEST_MSGS_STORAGE_KEY, {})
      : {},
  );
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [globalVisualEnabled, setGlobalVisualEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return DEFAULT_GLOBAL_MODE_VISUAL_SYSTEM;
    try {
      const saved = window.localStorage.getItem('clavion_global_mode_visual');
      if (saved === 'false') return false;
      if (saved === 'true') return true;
    } catch {
      // ignore storage error
    }
    return DEFAULT_GLOBAL_MODE_VISUAL_SYSTEM;
  });
  const [serverModeState, setServerModeState] = useState<ModeSyncPayload | null>(null);
  const [creatingCloudConvId, setCreatingCloudConvId] = useState<string | null>(null);
  const [unpersistedCloudConvIds, setUnpersistedCloudConvIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    setServerModeState(null);
  }, [activeConversationId]);

  // Memories (cloud when signed in, persisted localStorage when guest)
  const [cloudMemories, setCloudMemories] = useState<MemoryItemRecord[]>([]);
  const [localMemories, setLocalMemories] = useState<MemoryItemRecord[]>(() =>
    typeof window !== 'undefined' ? readJsonStorage<MemoryItemRecord[]>(GUEST_MEMS_STORAGE_KEY, []) : [],
  );
  const [memorySuggestion, setMemorySuggestion] = useState<MemorySuggestion | null>(null);
  const [memoryConflict, setMemoryConflict] = useState<{
    content: string;
    category: MemoryCategory;
    conflict: MemoryConflictResult;
  } | null>(null);
  const [memoryNotice, setMemoryNotice] = useState<{
    kind: 'saved' | 'forgotten';
    id?: string;
    content: string;
  } | null>(null);

  // Streaming & activity timeline state
  const [streamingMessage, setStreamingMessage] = useState<ChatMessageRecord | null>(null);
  const [streamingStage, setStreamingStage] = useState<string>('');
  const [streamingStages, setStreamingStages] = useState<string[]>([]);
  const [streamingStartedAtMs, setStreamingStartedAtMs] = useState<number>(0);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [lastRetryContext, setLastRetryContext] = useState<RetryContext | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [answerVersionsByMsgId, setAnswerVersionsByMsgId] = useState<
    Record<string, Array<{ content: string; modelUsed?: string }>>
  >(() =>
    typeof window !== 'undefined'
      ? readJsonStorage<Record<string, Array<{ content: string; modelUsed?: string }>>>(
          ANSWER_VERSIONS_STORAGE_KEY,
          {},
        )
      : {},
  );
  const [activeVersionIdxByMsgId, setActiveVersionIdxByMsgId] = useState<Record<string, number>>(() =>
    typeof window !== 'undefined'
      ? readJsonStorage<Record<string, number>>(ANSWER_VERSION_IDX_STORAGE_KEY, {})
      : {},
  );
  const [feedbackByMsgId, setFeedbackByMsgId] = useState<Record<string, 'up' | 'down'>>(() =>
    typeof window !== 'undefined'
      ? readJsonStorage<Record<string, 'up' | 'down'>>(MESSAGE_FEEDBACK_STORAGE_KEY, {})
      : {},
  );
  const [quickToast, setQuickToast] = useState<string | null>(null);

  useEffect(() => {
    // Keep only the most recent 60 versioned messages so localStorage stays compact and fast
    const entries = Object.entries(answerVersionsByMsgId).slice(-60);
    writeJsonStorage(ANSWER_VERSIONS_STORAGE_KEY, Object.fromEntries(entries));
  }, [answerVersionsByMsgId]);

  useEffect(() => {
    writeJsonStorage(ANSWER_VERSION_IDX_STORAGE_KEY, activeVersionIdxByMsgId);
  }, [activeVersionIdxByMsgId]);

  useEffect(() => {
    writeJsonStorage(MESSAGE_FEEDBACK_STORAGE_KEY, feedbackByMsgId);
  }, [feedbackByMsgId]);

  // One-time cloud hydration for answer versions & feedback when signed in (quota-friendly)
  useEffect(() => {
    if (!authReady || !user?.uid) return;
    let active = true;
    fetchAnswerVersionsCloud(user.uid)
      .then(({ versionsByMsgId, activeIdxByMsgId }) => {
        if (!active) return;
        if (Object.keys(versionsByMsgId).length > 0) {
          setAnswerVersionsByMsgId((prev) => ({ ...prev, ...versionsByMsgId }));
        }
        if (Object.keys(activeIdxByMsgId).length > 0) {
          setActiveVersionIdxByMsgId((prev) => ({ ...prev, ...activeIdxByMsgId }));
        }
      })
      .catch(() => undefined);

    fetchMessageFeedbackMap(user.uid)
      .then((cloudFeedback) => {
        if (!active || Object.keys(cloudFeedback).length === 0) return;
        setFeedbackByMsgId((prev) => ({ ...prev, ...cloudFeedback }));
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [authReady, user?.uid]);

  const showToast = useCallback((msg: string) => {
    setQuickToast(msg);
    window.setTimeout(() => {
      setQuickToast((prev) => (prev === msg ? null : prev));
    }, 2200);
  }, []);

  // Sync profile preferences when signed in (preserve haunted dark world until user explicitly picks another theme)
  useEffect(() => {
    if (profile) {
      setThemePref((prev) => {
        let explicitChoice: string | null = null;
        try {
          explicitChoice = window.localStorage.getItem(THEME_EXPLICIT_STORAGE_KEY);
        } catch {
          explicitChoice = null;
        }
        if (!explicitChoice) {
          return prev;
        }
        return profile.theme === 'light' || profile.theme === 'dark' || profile.theme === 'system'
          ? profile.theme
          : 'system';
      });
      setMode(profile.defaultMode);
      setCustomInstructions(profile.customInstructions);
      setMemoryEnabled(profile.memoryEnabled);
    }
  }, [profile]);

  // Persist local preferences & guest history mirrors
  useEffect(() => {
    saveLocalPrefs({
      theme: themePref,
      textSize: textSizePref,
      defaultMode: mode,
      preferredModel,
      customInstructions,
      memoryEnabled,
      voiceName,
      thinkingEffort,
      responseStyle,
      searchFocus,
    });
  }, [
    themePref,
    textSizePref,
    mode,
    preferredModel,
    customInstructions,
    memoryEnabled,
    voiceName,
    thinkingEffort,
    responseStyle,
    searchFocus,
  ]);

  useEffect(() => {
    writeJsonStorage(PROJECTS_STORAGE_KEY, projects.slice(0, 40));
  }, [projects]);

  useEffect(() => {
    writeJsonStorage(ACTIVE_PROJECT_STORAGE_KEY, activeProjectId);
  }, [activeProjectId]);

  useEffect(() => {
    writeJsonStorage(CONV_PROJECT_MAP_STORAGE_KEY, convProjectMap);
  }, [convProjectMap]);

  useEffect(() => {
    writeJsonStorage(GUEST_CONVS_STORAGE_KEY, localConversations.slice(0, 60));
  }, [localConversations]);

  useEffect(() => {
    writeJsonStorage(GUEST_MSGS_STORAGE_KEY, localMessagesByConv);
  }, [localMessagesByConv]);

  useEffect(() => {
    writeJsonStorage(GUEST_MEMS_STORAGE_KEY, localMemories.slice(0, 60));
  }, [localMemories]);

  // Load/save per-user local resilience cache so logged-in answers never vanish even if Firestore lags/offline
  useEffect(() => {
    if (!user) {
      setPendingCloudConvs((prev) => (prev.length === 0 ? prev : []));
      setPendingCloudMessages((prev) => (Object.keys(prev).length === 0 ? prev : {}));
      return;
    }
    const cachedConvs = readJsonStorage<ConversationRecord[]>(
      `clavion_cloud_convs_${user.uid}`,
      [],
    );
    const cachedMsgs = readJsonStorage<Record<string, ChatMessageRecord[]>>(
      `clavion_cloud_msgs_${user.uid}`,
      {},
    );
    setPendingCloudConvs(cachedConvs);
    setPendingCloudMessages(cachedMsgs);
  }, [user]);

  useEffect(() => {
    if (!user) return;
    writeJsonStorage(`clavion_cloud_convs_${user.uid}`, pendingCloudConvs.slice(0, 40));
  }, [user, pendingCloudConvs]);

  useEffect(() => {
    if (!user) return;
    writeJsonStorage(`clavion_cloud_msgs_${user.uid}`, pendingCloudMessages);
  }, [user, pendingCloudMessages]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const sync = () => setSystemPrefersDark(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const resolvedIsDark = resolveIsDarkTheme(themePref, systemPrefersDark);

  // Apply Tailwind .dark theme class and text-size attribute on <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', resolvedIsDark);
    root.classList.remove('golden');
    root.setAttribute('data-clavion-text-size', textSizePref);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', resolvedIsDark ? '#121214' : '#FFFFFF');
    }
  }, [resolvedIsDark, textSizePref]);

  // Close header popovers on outside click or Escape
  useEffect(() => {
    if (!themeMenuOpen && !titleMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (themeMenuRef.current && !themeMenuRef.current.contains(target)) {
        setThemeMenuOpen(false);
      }
      if (titleMenuRef.current && !titleMenuRef.current.contains(target)) {
        setTitleMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setThemeMenuOpen(false);
        setTitleMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [themeMenuOpen, titleMenuOpen]);

  // Power keyboard shortcuts:
  // Cmd/Ctrl + K: Command Center | Cmd/Ctrl + Shift + O: New Chat | Cmd/Ctrl + Shift + C: Copy latest reply | Esc: Stop stream
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      } else if (mod && e.shiftKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        if (abortControllerRef.current) {
          abortControllerRef.current.abort();
          abortControllerRef.current = null;
        }
        setIsTemporaryChat(false);
        setTempMessages([]);
        setStreamingMessage(null);
        setActiveArtifact(null);
        setActiveConversationId(null);
        setStreamError(null);
        setLastRetryContext(null);
        setMemorySuggestion(null);
      } else if (mod && e.shiftKey && e.key.toLowerCase() === 'c') {
        const selection = window.getSelection()?.toString();
        if (!selection) {
          const list = isTemporaryChat
            ? tempMessages
            : user
              ? pendingCloudMessages[activeConversationId || ''] || cloudMessages
              : localMessagesByConv[activeConversationId || ''] || [];
          const lastAssistant = [...list].reverse().find((m) => m.role === 'assistant' && m.content);
          if (lastAssistant) {
            e.preventDefault();
            void navigator.clipboard.writeText(lastAssistant.content).then(() => {
              showToast('Copied latest reply');
            }).catch(() => undefined);
          }
        }
      } else if (e.altKey && !mod && !e.shiftKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        setCosmicCanvasOpen((prev) => !prev);
      } else if (e.key === 'Escape' && abortControllerRef.current && !cosmicCanvasOpen && !commandPaletteOpen && !workbenchOpen && !settingsModalOpen && !memoryModalOpen && !projectModalOpen && !shareModalOpen && !liveStudioOpen && !promptLibraryOpen) {
        abortControllerRef.current.abort();
        showToast('Stopped generating');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isTemporaryChat,
    tempMessages,
    user,
    pendingCloudMessages,
    cloudMessages,
    localMessagesByConv,
    activeConversationId,
    cosmicCanvasOpen,
    commandPaletteOpen,
    workbenchOpen,
    settingsModalOpen,
    memoryModalOpen,
    projectModalOpen,
    shareModalOpen,
    liveStudioOpen,
    promptLibraryOpen,
    showToast,
  ]);

  // Subscribe to Firestore conversations & memories when signed in
  useEffect(() => {
    if (!authReady || !user) {
      setCloudConversations([]);
      setCloudMemories([]);
      setLoadingConversations(false);
      return;
    }

    setLoadingConversations(true);
    const unsubConvs = subscribeConversations(
      user.uid,
      (items) => {
        setCloudConversations(items);
        setLoadingConversations(false);
      },
      (err) => {
        setStreamError(formatUserFacingError(err, 'Unable to load cloud conversations.'));
        setLoadingConversations(false);
      },
    );
    const unsubMems = subscribeMemories(
      user.uid,
      (items) => setCloudMemories(items),
      (err) => setStreamError(formatUserFacingError(err, 'Unable to load saved memories.')),
    );

    return () => {
      unsubConvs();
      unsubMems();
    };
  }, [authReady, user]);

  // Subscribe to Firestore messages for active conversation (wait while initial cloud doc is being created)
  useEffect(() => {
    if (!authReady || !user || !activeConversationId) {
      setCloudMessages([]);
      setLoadingMessages(false);
      return;
    }
    if (
      activeConversationId === creatingCloudConvId ||
      unpersistedCloudConvIds.has(activeConversationId)
    ) {
      setLoadingMessages(false);
      return;
    }
    setLoadingMessages(true);
    const unsub = subscribeMessages(
      user.uid,
      activeConversationId,
      (items) => {
        setCloudMessages(items);
        setLoadingMessages(false);
      },
      (err) => {
        setStreamError(formatUserFacingError(err, 'Unable to sync conversation messages.'));
        setLoadingMessages(false);
      },
    );
    return unsub;
  }, [authReady, user, activeConversationId, creatingCloudConvId, unpersistedCloudConvIds]);

  // Background Scheduled Autopilot Digest Runner (executes due recurring tasks silently into Recents)
  const runningScheduleIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    let active = true;
    const checkDueSchedules = async () => {
      if (!active || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
      const now = Date.now();
      const due = loadAutopilotSchedules().filter(
        (task) => task.nextRunAtMs <= now && !runningScheduleIdsRef.current.has(task.id),
      );
      if (due.length === 0) return;
      const task = due[0];
      runningScheduleIdsRef.current.add(task.id);
      try {
        const result = await executeScheduledAutopilotTask(task);
        if (!active || !result) return;
        const ts = Date.now();
        const digestConvId = generateRecordId('conv');
        const digestTitle = `Digest · ${task.title}`.slice(0, 60);
        const userRec: ChatMessageRecord = {
          id: generateRecordId('msg_u'),
          userId: user?.uid || 'guest',
          role: 'user',
          content: task.prompt,
          mode: 'research',
          detectedIntent: 'scheduled digest',
          reasoningSummary: '',
          citations: [],
          attachments: [],
          createdAtMs: ts,
        };
        const aiRec: ChatMessageRecord = {
          id: generateRecordId('msg_a'),
          userId: user?.uid || 'guest',
          role: 'assistant',
          content: result.verdict,
          mode: 'research',
          detectedIntent: 'scheduled digest',
          reasoningSummary: '',
          citations: [],
          attachments: [],
          createdAtMs: ts + 1,
          modelUsed: result.modelUsed,
        };
        const convRec: ConversationRecord = {
          id: digestConvId,
          userId: user?.uid || 'guest',
          title: digestTitle,
          mode: 'research',
          pinned: false,
          messageCount: 2,
          lastMessagePreview: result.verdict.slice(0, 200),
          createdAtMs: ts,
          updatedAtMs: ts,
        };
        if (user) {
          setPendingCloudConvs((prev) => [convRec, ...prev]);
          setPendingCloudMessages((prev) => ({ ...prev, [digestConvId]: [userRec, aiRec] }));
          try {
            await createConversation(user.uid, digestConvId, digestTitle, 'research');
            await createChatMessage(user.uid, digestConvId, {
              id: userRec.id,
              role: 'user',
              content: userRec.content,
              mode: 'research',
              attachments: [],
            });
            await createChatMessage(user.uid, digestConvId, {
              id: aiRec.id,
              role: 'assistant',
              content: aiRec.content,
              mode: 'research',
              attachments: [],
            });
          } catch {
            // Kept locally in pending state
          }
        } else {
          setLocalConversations((prev) => [convRec, ...prev]);
          setLocalMessagesByConv((prev) => ({ ...prev, [digestConvId]: [userRec, aiRec] }));
        }
        emitAppNotification({
          title: 'Scheduled Digest Ready',
          body: task.title,
          category: 'digest',
          conversationId: digestConvId,
          alwaysShowBrowser: true,
        });
      } finally {
        runningScheduleIdsRef.current.delete(task.id);
      }
    };
    const initialTimer = window.setTimeout(() => void checkDueSchedules(), 4500);
    const interval = window.setInterval(() => void checkDueSchedules(), 60_000);
    return () => {
      active = false;
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
    };
  }, [user, showToast]);

  const conversations = useMemo(() => {
    if (!user) return localConversations;
    const byId = new Map<string, ConversationRecord>();
    for (const c of pendingCloudConvs) byId.set(c.id, c);
    for (const c of cloudConversations) byId.set(c.id, c);
    return Array.from(byId.values()).sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.updatedAtMs - a.updatedAtMs;
    });
  }, [user, localConversations, pendingCloudConvs, cloudConversations]);

  const memories = user ? cloudMemories : localMemories;
  const memoriesRef = useRef<MemoryItemRecord[]>(memories);
  memoriesRef.current = memories;
  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) || null,
    [conversations, activeConversationId],
  );

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) || null,
    [projects, activeProjectId],
  );

  const enrichMessageWithExtras = useCallback(
    (m: ChatMessageRecord): ChatMessageRecord => {
      const active = streamingMessage && m.id === streamingMessage.id ? streamingMessage : m;
      const extras = runtimeExtrasByMsgId[active.id];
      if (!extras) return active;
      const mergedAttachments =
        extras.attachmentPreviews && active.attachments.length > 0
          ? active.attachments.map((att, idx) =>
              att.previewUrl || !extras.attachmentPreviews?.[idx]
                ? att
                : { ...att, previewUrl: extras.attachmentPreviews[idx] },
            )
          : active.attachments;
      return {
        ...active,
        attachments: mergedAttachments,
        codeExecutions: active.codeExecutions ?? extras.codeExecutions,
        places: active.places ?? extras.places,
        toolSteps: active.toolSteps ?? extras.toolSteps,
        docOps: active.docOps ?? extras.docOps,
        modelUsed: active.modelUsed ?? extras.modelUsed,
      };
    },
    [streamingMessage, runtimeExtrasByMsgId],
  );

  const displayedMessages = useMemo(() => {
    if (isTemporaryChat) {
      const enriched = tempMessages.map(enrichMessageWithExtras);
      if (streamingMessage && !enriched.some((m) => m.id === streamingMessage.id)) {
        return [...enriched, streamingMessage];
      }
      return enriched;
    }

    const cloudList = user ? cloudMessages : [];
    const fallbackList = activeConversationId
      ? user
        ? pendingCloudMessages[activeConversationId] || []
        : localMessagesByConv[activeConversationId] || []
      : [];

    const mergedById = new Map<string, ChatMessageRecord>();
    for (const m of fallbackList) mergedById.set(m.id, m);
    for (const m of cloudList) mergedById.set(m.id, m);

    const base = Array.from(mergedById.values()).sort((a, b) => a.createdAtMs - b.createdAtMs);
    const enriched = base.map(enrichMessageWithExtras);
    if (streamingMessage && !enriched.some((m) => m.id === streamingMessage.id)) {
      return [...enriched, streamingMessage];
    }
    return enriched;
  }, [
    isTemporaryChat,
    tempMessages,
    user,
    cloudMessages,
    pendingCloudMessages,
    localMessagesByConv,
    activeConversationId,
    streamingMessage,
    enrichMessageWithExtras,
  ]);

  const activeSourcesContext = useMemo(() => {
    const withSources = displayedMessages.filter(
      (m) => m.role === 'assistant' && ((m.citations?.length ?? 0) > 0 || (m.places?.length ?? 0) > 0),
    );
    const chosen =
      (focusedSourcesMsgId
        ? withSources.find((m) => m.id === focusedSourcesMsgId)
        : undefined) || withSources[withSources.length - 1];
    if (!chosen) return null;
    const chosenIdx = displayedMessages.findIndex((m) => m.id === chosen.id);
    let userQuery: string | undefined;
    for (let i = chosenIdx - 1; i >= 0; i -= 1) {
      if (displayedMessages[i]?.role === 'user') {
        userQuery = displayedMessages[i].content;
        break;
      }
    }
    return {
      messageId: chosen.id,
      citations: enrichCitationsFromCache(chosen.citations || []),
      places: chosen.places || [],
      queryLabel: userQuery,
      isStreaming: streamingMessage?.id === chosen.id,
    };
  }, [displayedMessages, focusedSourcesMsgId, streamingMessage?.id]);

  useEffect(() => {
    if (pendingScrollMessageId) return;
    if (displayedMessages.length > 0 && !showScrollBottom) {
      messagesEndRef.current?.scrollIntoView({
        behavior: streamingMessage ? 'auto' : 'smooth',
        block: 'end',
      });
    }
  }, [displayedMessages.length, streamingMessage?.content, showScrollBottom, pendingScrollMessageId]);

  useEffect(() => {
    if (!pendingScrollMessageId) return;
    if (!displayedMessages.some((m) => m.id === pendingScrollMessageId)) return;
    const id = pendingScrollMessageId;
    window.setTimeout(() => {
      const el = document.getElementById(`turn-${id}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      setPendingScrollMessageId(null);
    }, 80);
  }, [pendingScrollMessageId, displayedMessages]);

  const handleMainScroll = () => {
    const el = mainScrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBottom(distanceFromBottom > 140);
  };

  const selectTheme = (next: ThemePreference) => {
    try {
      window.localStorage.setItem(HAUNTED_DEFAULT_MIGRATED_KEY, '1');
      window.localStorage.setItem(THEME_EXPLICIT_STORAGE_KEY, next);
    } catch {
      // Ignore storage restrictions
    }
    setThemePref(next);
    setThemeMenuOpen(false);
    if (user) {
      void saveProfile({ theme: next });
    }
  };

  const handleNewChat = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    closeAllWorkspaceViews();
    setIsTemporaryChat(false);
    setTempMessages([]);
    setStreamingMessage(null);
    setStreamingStage('');
    setStreamingStages([]);
    setStreamError(null);
    setLastRetryContext(null);
    setMemorySuggestion(null);
    setActiveArtifact(null);
    setFocusedSourcesMsgId(null);
    setSourcesPanelOpen(false);
    setActiveConversationId(null);
  };

  const handleStartTemporaryChat = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    closeAllWorkspaceViews();
    setIsTemporaryChat(true);
    setTempMessages([]);
    setStreamingMessage(null);
    setStreamingStage('');
    setStreamingStages([]);
    setStreamError(null);
    setLastRetryContext(null);
    setMemorySuggestion(null);
    setFocusedSourcesMsgId(null);
    setSourcesPanelOpen(false);
    setActiveConversationId(null);
  };

  const appendStage = (stageLabel: string) => {
    const clean = stageLabel.trim();
    if (!clean) return;
    setStreamingStage(clean);
    setStreamingStages((prev) => (prev[prev.length - 1] === clean ? prev : [...prev, clean]));
  };

  const persistCompletedTurn = useCallback(
    async (
      params: RetryContext,
      assistantRecord: ChatMessageRecord,
      generatedTitle?: string,
    ) => {
      if (params.isTemporary) {
        setTempMessages((prev) => {
          const exists = prev.some((m) => m.id === assistantRecord.id);
          return exists
            ? prev.map((m) => (m.id === assistantRecord.id ? assistantRecord : m))
            : [...prev, assistantRecord];
        });
        return;
      }

      if (user) {
        if (params.preSyncPromise) {
          await params.preSyncPromise;
        }
        // Always buffer locally first so completed assistant output never vanishes even if Firestore sync lags
        setPendingCloudMessages((prev) => {
          const list = prev[params.convId] || [];
          const exists = list.some((m) => m.id === assistantRecord.id);
          return {
            ...prev,
            [params.convId]: exists
              ? list.map((m) => (m.id === assistantRecord.id ? assistantRecord : m))
              : [...list, assistantRecord],
          };
        });
        setPendingCloudConvs((prev) =>
          prev.map((c) =>
            c.id === params.convId
              ? {
                  ...c,
                  title: generatedTitle || c.title,
                  messageCount: params.currentMessageCount,
                  lastMessagePreview: assistantRecord.content.slice(0, 200),
                  mode: params.selectedMode,
                  updatedAtMs: Date.now(),
                }
              : c,
          ),
        );

        try {
          if (params.existingAssistantId) {
            await updateChatMessage(params.convId, assistantRecord.id, {
              content: assistantRecord.content,
              mode: assistantRecord.mode,
              detectedIntent: assistantRecord.detectedIntent,
              reasoningSummary: assistantRecord.reasoningSummary,
              citations: assistantRecord.citations,
            });
          } else {
            await createChatMessage(user.uid, params.convId, {
              id: assistantRecord.id,
              role: 'assistant',
              content: assistantRecord.content,
              mode: assistantRecord.mode,
              detectedIntent: assistantRecord.detectedIntent,
              reasoningSummary: assistantRecord.reasoningSummary,
              citations: assistantRecord.citations,
              attachments: [],
            });
          }

          await updateConversationActivity(params.convId, {
            title: generatedTitle,
            messageCount: params.currentMessageCount,
            lastMessagePreview: assistantRecord.content.slice(0, 200),
            mode: params.selectedMode,
          });
        } catch (err) {
          console.error('Cloud sync warning (response preserved locally):', err);
        }
      } else {
        setLocalMessagesByConv((prev) => {
          const list = prev[params.convId] || [];
          const exists = list.some((m) => m.id === assistantRecord.id);
          return {
            ...prev,
            [params.convId]: exists
              ? list.map((m) => (m.id === assistantRecord.id ? assistantRecord : m))
              : [...list, assistantRecord],
          };
        });
        setLocalConversations((prev) =>
          prev.map((c) =>
            c.id === params.convId
              ? {
                  ...c,
                  title: generatedTitle || c.title,
                  messageCount: params.currentMessageCount,
                  lastMessagePreview: assistantRecord.content.slice(0, 200),
                  mode: params.selectedMode,
                  updatedAtMs: Date.now(),
                }
              : c,
          ),
        );
      }
    },
    [user],
  );

  const streamAssistantTurn = useCallback(
    async (params: RetryContext) => {
      const controller = new AbortController();
      abortControllerRef.current = controller;
      setStreamError(null);
      setLastRetryContext(params);
      setMemorySuggestion(null);
      setMemoryNotice(null);
      const savedMemoryKeysInTurn = new Set<string>();

      const startedAt = Date.now();
      setStreamingStartedAtMs(startedAt);
      const initialStages: string[] =
        params.attachments.length > 0
          ? ['Reading attached documents', 'Understanding request']
          : ['Understanding request'];
      setStreamingStages(initialStages);
      setStreamingStage(initialStages[initialStages.length - 1]);

      const assistantId = params.existingAssistantId || generateRecordId('msg');
      let accumulatedText = '';
      let briefText = '';
      let resolvedIntent = '';
      let resolvedMode: IntelligenceMode = params.selectedMode;
      let resolvedModelUsed: string | undefined;
      let citations: CitationItem[] = [];
      let places: PlaceCitationItem[] = [];
      let codeExecutions: CodeExecutionBlock[] = [];
      let toolSteps: ToolExecutionStep[] = [];
      const liveDocArtifactRef: { current: ArtifactItem | null } = { current: null };
      let liveDocOps: DocActivityOp[] = [];
      let liveArtifactShouldUpdateDrawer = false;

      const initialStreamingMsg: ChatMessageRecord = {
        id: assistantId,
        userId: user?.uid || 'guest',
        role: 'assistant',
        content: '',
        mode: params.selectedMode,
        detectedIntent: '',
        reasoningSummary: '',
        citations: [],
        attachments: [],
        createdAtMs: startedAt,
        codeExecutions: [],
        places: [],
        toolSteps: [],
        docOps: [],
      };
      setStreamingMessage(initialStreamingMsg);

      let canvasPreloadTriggered = false;
      let streamDirty = false;
      let rafScheduledId: number | null = null;

      const flushStreamingMessage = () => {
        if (rafScheduledId !== null) {
          window.cancelAnimationFrame(rafScheduledId);
          rafScheduledId = null;
        }
        if (!streamDirty) return;
        streamDirty = false;
        const currentLiveDoc = liveDocArtifactRef.current;
        const nextMsgContent = currentLiveDoc
          ? serializeLiveDocMessage(accumulatedText, currentLiveDoc, liveDocOps)
          : accumulatedText;
        if (currentLiveDoc && liveArtifactShouldUpdateDrawer) {
          const snapshot = { ...currentLiveDoc, docOps: [...liveDocOps] };
          setActiveArtifact((prev) =>
            prev && prev.id !== snapshot.id && !params.canvasContext ? prev : snapshot,
          );
        }
        setStreamingMessage((prev) =>
          prev
            ? {
                ...prev,
                content: nextMsgContent,
                reasoningSummary: briefText,
                mode: resolvedMode,
                detectedIntent: resolvedIntent,
                citations,
                places,
                codeExecutions,
                toolSteps,
                docOps: liveDocOps,
              }
            : prev,
        );
      };

      const scheduleStreamingFlush = () => {
        streamDirty = true;
        if (rafScheduledId !== null) return;
        rafScheduledId = window.requestAnimationFrame(() => {
          rafScheduledId = null;
          flushStreamingMessage();
        });
      };

      const processSseBlock = (block: string) => {
        const dataLine = block
          .split(/\r?\n/)
          .find((line) => line.startsWith('data:'));
        if (!dataLine) return;

        const payload = dataLine.slice(5).trim();
        if (!payload) return;

        let event: StreamEvent;
        try {
          event = JSON.parse(payload) as StreamEvent;
        } catch {
          return;
        }

        if (event.type === 'mode_state' && event.modeState) {
          const ms = event.modeState as ModeSyncPayload;
          if (typeof ms.global_visual_enabled === 'boolean') {
            setGlobalVisualEnabled(ms.global_visual_enabled);
            try {
              window.localStorage.setItem('clavion_global_mode_visual', String(ms.global_visual_enabled));
            } catch {
              // ignore storage error
            }
          }
          if (ms.error) {
            showToast(ms.error);
          } else {
            setServerModeState(ms);
          }
        } else if (event.type === 'stage') {
          if (event.stage) appendStage(event.stage);
          if (event.intent) resolvedIntent = event.intent;
          if (event.resolvedMode) resolvedMode = event.resolvedMode;
          scheduleStreamingFlush();
        } else if (event.type === 'brief' && event.text) {
          briefText = event.text;
          scheduleStreamingFlush();
        } else if (event.type === 'token' && event.text) {
          accumulatedText += event.text;
          if (
            !canvasPreloadTriggered &&
            (accumulatedText.includes('```html') || accumulatedText.includes('```svg'))
          ) {
            canvasPreloadTriggered = true;
            void import('./components/ArtifactDrawer');
          }
          if (accumulatedText === event.text) {
            streamDirty = true;
            flushStreamingMessage();
          } else {
            scheduleStreamingFlush();
          }
        } else if (event.type === 'citations' && event.citations) {
          citations = event.citations;
          rememberCitationMetadata(event.citations);
          scheduleStreamingFlush();
        } else if (event.type === 'places' && event.places) {
          places = event.places;
          scheduleStreamingFlush();
        } else if (event.type === 'code_exec' && event.codeExec) {
          const incoming = event.codeExec;
          const last = codeExecutions[codeExecutions.length - 1];
          if (last && (!incoming.code || incoming.code === last.code)) {
            codeExecutions = [
              ...codeExecutions.slice(0, -1),
              {
                ...last,
                outcome: incoming.outcome ?? last.outcome,
                output: incoming.output ?? last.output,
              },
            ];
          } else {
            codeExecutions = [...codeExecutions, incoming];
          }
          scheduleStreamingFlush();
        } else if (event.type === 'tool_call' && event.toolCall) {
          toolSteps = [...toolSteps, event.toolCall];
          scheduleStreamingFlush();
        } else if (event.type === 'artifact_open' && event.artifact) {
          if (!canvasPreloadTriggered) {
            canvasPreloadTriggered = true;
            void import('./components/ArtifactDrawer');
          }
          liveDocArtifactRef.current = {
            id: event.artifact.id,
            title: event.artifact.title,
            kind: event.artifact.kind,
            language: event.artifact.language,
            content: event.artifact.content || '',
            tabs: event.artifact.tabs,
            activeTabId: event.artifact.activeTabId,
            isStreaming: true,
            docOps: liveDocOps,
          };
          liveArtifactShouldUpdateDrawer =
            Boolean(params.canvasContext) ||
            (typeof window !== 'undefined' && window.innerWidth >= 1024);
          if (liveArtifactShouldUpdateDrawer) {
            setActiveArtifact({ ...liveDocArtifactRef.current });
          }
          scheduleStreamingFlush();
        } else if (event.type === 'artifact_patch' && event.artifactPatch) {
          const patch = event.artifactPatch;
          const prevDoc: ArtifactItem = liveDocArtifactRef.current ?? {
            id: patch.artifactId,
            title: 'Clavion Document',
            kind: 'markdown',
            language: 'markdown',
            content: '',
            isStreaming: true,
          };
          liveDocArtifactRef.current = applyLiveDocPatchToArtifact(prevDoc, patch);
          if (patch.opId && patch.sectionLabel) {
            const idx = liveDocOps.findIndex((o) => o.id === patch.opId);
            const nextOp: DocActivityOp = {
              id: patch.opId,
              action: patch.opAction || 'update',
              label: patch.sectionLabel,
              status: patch.opStatus || 'running',
              durationMs: patch.durationMs,
            };
            liveDocOps =
              idx === -1
                ? [...liveDocOps, nextOp]
                : liveDocOps.map((o, i) => (i === idx ? nextOp : o));
          }
          scheduleStreamingFlush();
        } else if (event.type === 'artifact_close') {
          const prevDoc = liveDocArtifactRef.current;
          if (prevDoc) {
            const rawTabs = event.artifact?.tabs || prevDoc.tabs;
            const cleanTabs = rawTabs
              ? rawTabs.map((t) => ({ ...t, content: stripStreamingMarkers(t.content) }))
              : undefined;
            const nextActiveId = event.artifact?.activeTabId || prevDoc.activeTabId;
            const finalRaw = event.artifact?.content || prevDoc.content;
            const cleanFinal = stripStreamingMarkers(finalRaw);
            const closedDoc: ArtifactItem = {
              ...prevDoc,
              content: cleanFinal,
              tabs: cleanTabs,
              activeTabId: nextActiveId,
              isStreaming: false,
              activeSectionLabel: undefined,
              docOps: liveDocOps,
            };
            liveDocArtifactRef.current = closedDoc;
            if (liveArtifactShouldUpdateDrawer) {
              setActiveArtifact({ ...closedDoc });
            }
          }
          scheduleStreamingFlush();
        } else if (event.type === 'memory_suggestion' && event.memorySuggestion) {
          const incoming = event.memorySuggestion;
          const cleanContent = incoming.content.trim();
          const normKey = cleanContent.toLowerCase();
          if (incoming.autoSave && memoryEnabled && !params.isTemporary && cleanContent.length >= 4) {
            if (!savedMemoryKeysInTurn.has(normKey)) {
              const alreadyExists = memoriesRef.current.some(
                (m) => m.content.trim().toLowerCase() === normKey,
              );
              if (!alreadyExists) {
                savedMemoryKeysInTurn.add(normKey);
                void (async () => {
                  try {
                    const check = await checkMemoryConflictRemote(
                      memoriesRef.current,
                      cleanContent,
                      incoming.category,
                      authFetch,
                    );
                    if (check.isDuplicate) {
                      return;
                    }
                    if (check.conflict) {
                      setMemoryConflict({
                        content: cleanContent,
                        category: incoming.category,
                        conflict: check.conflict,
                      });
                      return;
                    }
                    if (user) {
                      const createdId = await createMemoryItem(
                        user.uid,
                        cleanContent,
                        incoming.category,
                      );
                      setMemoryNotice({ kind: 'saved', id: createdId, content: cleanContent });
                    } else {
                      const now = Date.now();
                      const createdId = generateRecordId('mem');
                      setLocalMemories((prev) => {
                        if (prev.some((m) => m.content.trim().toLowerCase() === normKey)) {
                          return prev;
                        }
                        return [
                          {
                            id: createdId,
                            userId: 'guest',
                            content: cleanContent,
                            category: incoming.category,
                            active: true,
                            createdAtMs: now,
                            updatedAtMs: now,
                          },
                          ...prev,
                        ];
                      });
                      setMemoryNotice({ kind: 'saved', id: createdId, content: cleanContent });
                    }
                  } catch {
                    // Fallback to manual save prompt if cloud write fails transiently
                    setMemorySuggestion(incoming);
                  }
                })();
              }
            }
          } else if (!params.isTemporary) {
            setMemorySuggestion(incoming);
          }
        } else if (event.type === 'memory_forget' && event.forgetQuery) {
          if (memoryEnabled && !params.isTemporary) {
            const qLower = event.forgetQuery.trim().toLowerCase();
            if (qLower.length >= 2) {
              const forgetStopWords = new Set([
                'my', 'the', 'about', 'that', 'this', 'saved', 'memory', 'remembered', 'note',
                'name', 'city', 'channel', 'page', 'amar', 'amader', 'eta', 'eita', 'aita',
                'er', 'ta', 'te', 'ke', 'oi', 'sei', 'je', 'koro', 'আমার', 'আমাদের', 'এর',
                'টা', 'তে', 'কে', 'ওই', 'সেই', 'যে', 'নাম', 'শহর', 'এটা', 'এইটা',
              ]);
              const rawTokens = qLower.split(/\s+/).filter((t) => t.length >= 2);
              const meaningfulTokens = rawTokens.filter((t) => !forgetStopWords.has(t));
              const tokensToMatch = meaningfulTokens.length > 0 ? meaningfulTokens : rawTokens;
              const matched =
                tokensToMatch.length === 0
                  ? []
                  : memoriesRef.current.filter((m) => {
                      const text = m.content.toLowerCase();
                      if (text.includes(qLower)) return true;
                      const hitCount = tokensToMatch.filter((tok) => text.includes(tok)).length;
                      if (tokensToMatch.length === 1) return hitCount === 1;
                      return hitCount / tokensToMatch.length >= 0.6;
                    });
              if (matched.length > 0) {
                void (async () => {
                  for (const item of matched.slice(0, 5)) {
                    try {
                      if (user) {
                        await deleteMemoryItem(item.id);
                      } else {
                        setLocalMemories((prev) => prev.filter((m) => m.id !== item.id));
                      }
                    } catch {
                      // Ignore individual delete failure
                    }
                  }
                  setMemoryNotice({
                    kind: 'forgotten',
                    content: matched[0].content,
                  });
                })();
              }
            }
          }
        } else if (event.type === 'followups' && event.followUps && event.followUps.length > 0) {
          setFollowUpsByMsgId((prev) => ({
            ...prev,
            [assistantId]: event.followUps!,
          }));
        } else if (event.type === 'done') {
          if (event.intent) resolvedIntent = event.intent;
          if (event.resolvedMode) resolvedMode = event.resolvedMode;
          if (event.modelUsed) resolvedModelUsed = event.modelUsed;
          if (event.citations) citations = event.citations;
          if (event.places) places = event.places;
          flushStreamingMessage();
        } else if (event.type === 'error') {
          throw new Error(event.error || 'Streaming error occurred.');
        }
      };

      try {
        const useSavedMemory = memoryEnabled && !params.isTemporary;
        const activeMemories = useSavedMemory
          ? memories
              .filter((m) => m.active)
              .map((m) => ({ content: m.content, category: m.category }))
          : [];

        const recentThreads = params.isTemporary
          ? []
          : conversations
              .filter((c) => c.id !== params.convId && (c.title.trim() || c.lastMessagePreview.trim()))
              .slice(0, 12)
              .map((c) => {
                const cached = (user ? pendingCloudMessages[c.id] : localMessagesByConv[c.id]) || [];
                const userFirst = cached.find((m) => m.role === 'user')?.content.slice(0, 140) || '';
                const lastPreview = c.lastMessagePreview.trim() || '';
                const snippet = [userFirst, lastPreview].filter(Boolean).join(' -> ').slice(0, 320);
                return {
                  title: c.title,
                  snippet: snippet || c.title,
                  updatedAtMs: c.updatedAtMs,
                };
              });

        const edgeCaps = probeEdgeCapabilities();
        if (!edgeCaps.online) {
          const edgeRes = runEdgeLocalInference(params.userPrompt, activeMemories);
          accumulatedText = edgeRes.replyMarkdown;
          resolvedIntent = 'edge offline synthesis';
          resolvedModelUsed = edgeRes.deviceTier;
          const offlineAssistantRecord: ChatMessageRecord = {
            id: assistantId,
            userId: user?.uid || 'guest',
            role: 'assistant',
            content: accumulatedText,
            mode: params.selectedMode,
            detectedIntent: resolvedIntent,
            reasoningSummary: '',
            citations: [],
            attachments: [],
            createdAtMs: Date.now(),
            modelUsed: resolvedModelUsed,
          };
          await persistCompletedTurn(params, offlineAssistantRecord);
          return;
        }

        const notebookExcerpt = activeProject
          ? buildNotebookContextForPrompt(activeProject.id, params.userPrompt)
          : '';
        const projectParts = [
          activeProject?.instructions
            ? `Project: ${activeProject.name}${activeProject.description ? ` — ${activeProject.description}` : ''}\n${activeProject.instructions}`
            : activeProject
              ? `Project: ${activeProject.name}${activeProject.description ? ` — ${activeProject.description}` : ''}`
              : '',
          notebookExcerpt,
        ].filter(Boolean);
        const projectContext = projectParts.length > 0 ? projectParts.join('\n\n') : undefined;

        const sensorContext = {
          timezone: edgeCaps.timezone,
          locale: edgeCaps.locale,
          webGpuAvailable: edgeCaps.webGpuAvailable,
          cores: edgeCaps.hardwareConcurrency,
          online: edgeCaps.online,
        };

        const response = await authFetch('/api/chat/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            prompt: params.userPrompt,
            mode: params.selectedMode,
            preferredModel,
            thinkingOverride: thinkingEffort === 'auto' ? undefined : thinkingEffort,
            responseStyle,
            searchFocus,
            projectContext,
            toolPreset,
            userLocation,
            history: params.historyBeforeTurn.map((m) => ({
              role: m.role,
              content: m.content,
            })),
            attachments: params.attachments.map((a) => ({
              name: a.name,
              mimeType: a.mimeType,
              size: a.size,
              dataBase64: a.dataBase64,
              textContent: a.textContent,
            })),
            memories: activeMemories,
            recentThreads,
            customInstructions: (() => {
              const agent = getActiveCustomAgent();
              const adaptive = buildPersonalizationSummary(loadPersonalization());
              const parts: string[] = [];
              if (agent) {
                parts.push(`[Active Specialist Agent: ${agent.name}${agent.role ? ` — ${agent.role}` : ''}]\n${agent.instructions}`);
              }
              if (adaptive) parts.push(`[Adaptive Experience]\n${adaptive}`);
              if (customInstructions?.trim()) parts.push(`[User Custom Instructions]\n${customInstructions.trim()}`);
              return parts.join('\n\n');
            })(),
            memoryEnabled: useSavedMemory,
            youtubeChannelContext: activeYoutubeChannelContext,
            metaRules: loadLocalMetaRules(),
            sensorContext,
            activePlugins: getActivePluginDirectives(),
            canvasContext: params.canvasContext,
            conversationId: params.convId || activeConversationId || undefined,
            globalVisualEnabled,
          }),
        });

        if (!response.ok || !response.body) {
          const errBody = (await response.json().catch(() => ({}))) as { error?: string };
          throw new Error(errBody.error || `Request failed (${response.status})`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let sseBuffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          sseBuffer += decoder.decode(value, { stream: true });

          const blocks = sseBuffer.split(/\r?\n\r?\n/);
          sseBuffer = blocks.pop() || '';
          for (const block of blocks) {
            processSseBlock(block);
          }
        }

        const trailing = decoder.decode();
        if (trailing) sseBuffer += trailing;
        if (sseBuffer.trim()) {
          for (const block of sseBuffer.split(/\r?\n\r?\n/)) {
            if (block.trim()) processSseBlock(block);
          }
        }
        flushStreamingMessage();

        setLastRetryContext(null);

        const finishedLiveDoc = liveDocArtifactRef.current
          ? {
              ...liveDocArtifactRef.current,
              content: stripStreamingMarkers(liveDocArtifactRef.current.content),
              tabs: normalizeArtifactTabs(liveDocArtifactRef.current).map((t) => ({
                ...t,
                content: stripStreamingMarkers(t.content),
              })),
              isStreaming: false,
              activeSectionLabel: undefined,
              docOps: liveDocOps,
            }
          : null;
        if (finishedLiveDoc) {
          liveDocArtifactRef.current = finishedLiveDoc;
          if (liveArtifactShouldUpdateDrawer) {
            setActiveArtifact({ ...finishedLiveDoc });
          }
        }

        if (
          codeExecutions.length > 0 ||
          places.length > 0 ||
          toolSteps.length > 0 ||
          liveDocOps.length > 0 ||
          resolvedModelUsed
        ) {
          setRuntimeExtrasByMsgId((prev) => ({
            ...prev,
            [assistantId]: {
              codeExecutions,
              places,
              toolSteps,
              docOps: liveDocOps.length > 0 ? liveDocOps : undefined,
              modelUsed: resolvedModelUsed,
            },
          }));
        }

        const serializedContent = finishedLiveDoc
          ? serializeLiveDocMessage(
              accumulatedText || `Updated **${finishedLiveDoc.title}** in Canvas.`,
              finishedLiveDoc,
              liveDocOps,
            )
          : accumulatedText || 'No response was generated.';

        const finalAssistantRecord: ChatMessageRecord = {
          id: assistantId,
          userId: user?.uid || 'guest',
          role: 'assistant',
          content: serializedContent,
          mode: resolvedMode,
          detectedIntent: resolvedIntent,
          reasoningSummary: briefText,
          citations,
          attachments: [],
          createdAtMs: Date.now(),
          codeExecutions,
          places,
          toolSteps,
          docOps: liveDocOps.length > 0 ? liveDocOps : undefined,
          modelUsed: resolvedModelUsed,
        };

        let generatedTitle: string | undefined;
        if (
          !params.isTemporary &&
          params.isNewConversation &&
          serializedContent &&
          params.userPrompt.trim().length > 72
        ) {
          try {
            const titleRes = await authFetch('/api/chat/title', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                prompt: params.userPrompt,
                reply: liveDocArtifactRef.current
                  ? `${liveDocArtifactRef.current.title}\n${accumulatedText}`
                  : accumulatedText,
              }),
            });
            const titleData = (await titleRes.json().catch(() => ({}))) as { title?: string };
            if (titleData.title) generatedTitle = titleData.title;
          } catch {
            // Keep default title
          }
        }

        await persistCompletedTurn(params, finalAssistantRecord, generatedTitle);

        const cleanNotifBody = (
          liveDocArtifactRef.current?.title ||
          accumulatedText.replace(/[#*_`>\[\]]+/g, '').trim()
        ).slice(0, 115);
        emitAppNotification({
          title: generatedTitle || 'Reply ready',
          body: cleanNotifBody || 'Your response is complete.',
          category: 'reply',
          conversationId: params.isTemporary ? undefined : params.convId,
          alwaysShowBrowser: true,
        });

        if (params.existingAssistantId) {
          setAnswerVersionsByMsgId((prev) => {
            const existing = prev[assistantId] || [];
            if (existing.length === 0) return prev;
            const next = [...existing, { content: finalAssistantRecord.content, modelUsed: resolvedModelUsed }];
            const nextIdx = next.length - 1;
            setActiveVersionIdxByMsgId((idxPrev) => ({ ...idxPrev, [assistantId]: nextIdx }));
            if (user && !params.isTemporary) {
              void saveAnswerVersionStackCloud(user.uid, assistantId, next, nextIdx).catch(() => undefined);
            }
            return { ...prev, [assistantId]: next };
          });
        }

        if (!liveDocArtifactRef.current) {
          const autoCanvas = extractPrimaryCanvasArtifact(accumulatedText, assistantId);
          if (autoCanvas && typeof window !== 'undefined' && window.innerWidth >= 1024) {
            setActiveArtifact(autoCanvas);
          }
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') {
          setLastRetryContext(null);
          const abortedLiveDoc = liveDocArtifactRef.current
            ? {
                ...liveDocArtifactRef.current,
                content: stripStreamingMarkers(liveDocArtifactRef.current.content),
                tabs: normalizeArtifactTabs(liveDocArtifactRef.current).map((t) => ({
                  ...t,
                  content: stripStreamingMarkers(t.content),
                })),
                isStreaming: false,
                activeSectionLabel: undefined,
                docOps: liveDocOps,
              }
            : null;
          if (abortedLiveDoc) {
            liveDocArtifactRef.current = abortedLiveDoc;
            if (liveArtifactShouldUpdateDrawer) {
              setActiveArtifact({ ...abortedLiveDoc });
            }
          }
          if (accumulatedText.trim().length > 0 || (abortedLiveDoc && abortedLiveDoc.content.trim().length > 0)) {
            const partialContent = abortedLiveDoc
              ? serializeLiveDocMessage(accumulatedText, abortedLiveDoc, liveDocOps)
              : accumulatedText;
            const partialRecord: ChatMessageRecord = {
              id: assistantId,
              userId: user?.uid || 'guest',
              role: 'assistant',
              content: partialContent,
              mode: resolvedMode,
              detectedIntent: resolvedIntent,
              reasoningSummary: briefText,
              citations,
              attachments: [],
              createdAtMs: Date.now(),
              codeExecutions,
              places,
              toolSteps,
              docOps: liveDocOps.length > 0 ? liveDocOps : undefined,
            };
            await persistCompletedTurn(params, partialRecord).catch(() => {
              // Ignore persistence failure on user abort
            });
          }
        } else {
          const failedLiveDoc = liveDocArtifactRef.current
            ? {
                ...liveDocArtifactRef.current,
                content: stripStreamingMarkers(liveDocArtifactRef.current.content),
                tabs: normalizeArtifactTabs(liveDocArtifactRef.current).map((t) => ({
                  ...t,
                  content: stripStreamingMarkers(t.content),
                })),
                isStreaming: false,
                activeSectionLabel: undefined,
                docOps: liveDocOps,
              }
            : null;
          if (failedLiveDoc) {
            liveDocArtifactRef.current = failedLiveDoc;
            if (liveArtifactShouldUpdateDrawer) {
              setActiveArtifact({ ...failedLiveDoc });
            }
          }
          if (accumulatedText.trim().length >= 80 || (failedLiveDoc && failedLiveDoc.content.trim().length >= 80)) {
            const recoveredContent = failedLiveDoc
              ? serializeLiveDocMessage(
                  `${accumulatedText}\n\n*[Self-Healing Recovery: Preserved streamed document cleanly.]*`.trim(),
                  failedLiveDoc,
                  liveDocOps,
                )
              : `${accumulatedText}\n\n*[Self-Healing Recovery: Preserved streamed checkpoint cleanly.]*`;
            const recoveredRecord: ChatMessageRecord = {
              id: assistantId,
              userId: user?.uid || 'guest',
              role: 'assistant',
              content: recoveredContent,
              mode: resolvedMode,
              detectedIntent: resolvedIntent,
              reasoningSummary: briefText,
              citations,
              attachments: [],
              createdAtMs: Date.now(),
              codeExecutions,
              places,
              toolSteps,
              docOps: liveDocOps.length > 0 ? liveDocOps : undefined,
              modelUsed: resolvedModelUsed,
            };
            await persistCompletedTurn(params, recoveredRecord).catch(() => undefined);
          }
          setStreamError(formatUserFacingError(err, 'Unable to complete response.'));
        }
      } finally {
        if (rafScheduledId !== null) {
          window.cancelAnimationFrame(rafScheduledId);
          rafScheduledId = null;
        }
        abortControllerRef.current = null;
        setStreamingMessage(null);
        setStreamingStage('');
        setStreamingStages([]);
      }
    },
    [
      user,
      memoryEnabled,
      memories,
      conversations,
      pendingCloudMessages,
      localMessagesByConv,
      customInstructions,
      preferredModel,
      thinkingEffort,
      responseStyle,
      searchFocus,
      activeProject,
      toolPreset,
      userLocation,
      activeYoutubeChannelContext,
      activeConversationId,
      globalVisualEnabled,
      persistCompletedTurn,
      showToast,
    ],
  );

  const compactImagePreviewUrl = async (dataUrl?: string): Promise<string | undefined> => {
    if (!dataUrl) return undefined;
    if (
      !dataUrl.startsWith('data:image/') ||
      dataUrl.startsWith('data:image/svg+xml') ||
      dataUrl.length <= 120_000
    ) {
      return dataUrl;
    }
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const maxEdge = 520;
          const scale = Math.min(1, maxEdge / Math.max(img.width || 1, img.height || 1));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(dataUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          const webp = canvas.toDataURL('image/webp', 0.8);
          resolve(webp.length < dataUrl.length ? webp : canvas.toDataURL('image/jpeg', 0.82));
        } catch {
          resolve(dataUrl);
        }
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  };

  const handleSend = async (
    prompt: string,
    attachments: AttachmentPayload[],
    overrideMode?: IntelligenceMode,
    options?: { canvasContext?: CanvasContextPayload },
  ) => {
    const activeMode = overrideMode || mode;
    if (activeProjectId && attachments.length > 0) {
      for (const att of attachments.slice(0, 4)) {
        void indexAttachmentPayloadIntoProjectNotebook(activeProjectId, att);
      }
    }
    const detectedFreq = detectScheduleIntentFromPrompt(prompt);
    if (detectedFreq) {
      upsertAutopilotSchedule({
        prompt,
        frequency: detectedFreq,
        enableWebGrounding: true,
        ranJustNow: true,
      });
    }
    const attachmentMeta = attachments.map((a) => ({
      name: a.name,
      mimeType: a.mimeType,
      size: a.size,
    }));

    const fullPreviews = attachments.map((a) => a.previewUrl);
    const hasPreviews = fullPreviews.some(Boolean);
    const compactPreviews = hasPreviews
      ? await Promise.all(attachments.map((a) => compactImagePreviewUrl(a.previewUrl)))
      : [];

    const userMsgAttachments = attachments.map((a, idx) => ({
      name: a.name,
      mimeType: a.mimeType,
      size: a.size,
      ...(compactPreviews[idx] ? { previewUrl: compactPreviews[idx] } : {}),
    }));

    const userMsgId = generateRecordId('msg');
    if (hasPreviews) {
      setRuntimeExtrasByMsgId((prev) => ({
        ...prev,
        [userMsgId]: {
          ...prev[userMsgId],
          attachmentPreviews: fullPreviews,
        },
      }));
    }

    const userMsg: ChatMessageRecord = {
      id: userMsgId,
      userId: user?.uid || 'guest',
      role: 'user',
      content: prompt,
      mode: activeMode,
      detectedIntent: '',
      reasoningSummary: '',
      citations: [],
      attachments: userMsgAttachments,
      createdAtMs: Date.now(),
    };

    if (isTemporaryChat) {
      const existingTempHistory = displayedMessages;
      setTempMessages((prev) => [...prev, userMsg]);
      await streamAssistantTurn({
        convId: 'temp_session',
        userPrompt: prompt,
        historyBeforeTurn: existingTempHistory,
        attachments,
        selectedMode: activeMode,
        isNewConversation: existingTempHistory.length === 0,
        currentMessageCount: existingTempHistory.length + 2,
        isTemporary: true,
        canvasContext: options?.canvasContext,
      });
      return;
    }

    let convId = activeConversationId;
    const isNew = !convId;
    const existingHistory = isNew ? [] : displayedMessages;

    try {
      let preSyncPromise: Promise<void> | undefined;
      let newConvTitle = '';

      if (!convId) {
        convId = generateRecordId('conv');
        if (activeProjectId) {
          const targetConvId = convId;
          setConvProjectMap((prev) => ({ ...prev, [targetConvId]: activeProjectId }));
        }
        newConvTitle = prompt.slice(0, 60);
        const now = Date.now();
        const convRecord: ConversationRecord = {
          id: convId,
          userId: user ? user.uid : 'guest',
          title: newConvTitle,
          mode: activeMode,
          pinned: false,
          messageCount: 1,
          lastMessagePreview: prompt.slice(0, 200),
          createdAtMs: now,
          updatedAtMs: now,
        };

        if (user) {
          setCreatingCloudConvId(convId);
          setPendingCloudConvs((prev) => [convRecord, ...prev]);
          setActiveConversationId(convId);
        } else {
          setLocalConversations((prev) => [convRecord, ...prev]);
          setActiveConversationId(convId);
        }
      }

      if (user) {
        const targetConvId = convId!;
        setPendingCloudMessages((prev) => ({
          ...prev,
          [targetConvId]: [...(prev[targetConvId] || []), userMsg],
        }));

        // Run Firestore writes concurrently in background so /api/chat/stream starts at t=0ms
        preSyncPromise = (async () => {
          try {
            if (isNew) {
              try {
                await createConversation(user.uid, targetConvId, newConvTitle, activeMode);
              } catch (convErr) {
                setUnpersistedCloudConvIds((prev) => {
                  const next = new Set(prev);
                  next.add(targetConvId);
                  return next;
                });
                throw convErr;
              } finally {
                setCreatingCloudConvId((prev) => (prev === targetConvId ? null : prev));
              }
            }
            await createChatMessage(user.uid, targetConvId, {
              id: userMsgId,
              role: 'user',
              content: prompt,
              mode: activeMode,
              attachments: attachmentMeta,
            });
          } catch (err) {
            console.error('Cloud pre-sync warning (preserved locally):', err);
          }
        })();
      } else {
        setLocalMessagesByConv((prev) => ({
          ...prev,
          [convId!]: [...(prev[convId!] || []), userMsg],
        }));
      }

      setShowScrollBottom(false);

      await streamAssistantTurn({
        convId: convId!,
        userPrompt: prompt,
        historyBeforeTurn: existingHistory,
        attachments,
        selectedMode: activeMode,
        isNewConversation: isNew,
        currentMessageCount: existingHistory.length + 2,
        preSyncPromise,
        canvasContext: options?.canvasContext,
      });
    } catch (err) {
      setStreamError(formatUserFacingError(err, 'Unable to send message.'));
    }
  };

  const handleEditUserMessage = async (messageId: string, updatedContent: string) => {
    if (streamingMessage) return;
    const idx = displayedMessages.findIndex((m) => m.id === messageId);
    if (idx === -1) return;

    const historyBefore = displayedMessages.slice(0, idx);

    if (isTemporaryChat) {
      setTempMessages([
        ...historyBefore,
        { ...displayedMessages[idx], content: updatedContent },
      ]);
      await streamAssistantTurn({
        convId: 'temp_session',
        userPrompt: updatedContent,
        historyBeforeTurn: historyBefore,
        attachments: [],
        selectedMode: mode,
        isNewConversation: false,
        currentMessageCount: historyBefore.length + 2,
        isTemporary: true,
      });
      return;
    }

    if (!activeConversationId) return;
    const trailingMessages = displayedMessages.slice(idx + 1);

    try {
      let preSyncPromise: Promise<void> | undefined;
      if (user) {
        setPendingCloudMessages((prev) => ({
          ...prev,
          [activeConversationId]: [
            ...historyBefore,
            { ...displayedMessages[idx], content: updatedContent, mode },
          ],
        }));
        preSyncPromise = (async () => {
          try {
            await Promise.all([
              updateChatMessage(activeConversationId, messageId, {
                content: updatedContent,
                mode,
              }),
              ...trailingMessages.map((msg) => deleteChatMessage(activeConversationId, msg.id)),
            ]);
          } catch (err) {
            console.error('Edit sync warning:', err);
          }
        })();
      } else {
        setLocalMessagesByConv((prev) => ({
          ...prev,
          [activeConversationId]: [
            ...historyBefore,
            { ...displayedMessages[idx], content: updatedContent },
          ],
        }));
      }

      await streamAssistantTurn({
        convId: activeConversationId,
        userPrompt: updatedContent,
        historyBeforeTurn: historyBefore,
        attachments: [],
        selectedMode: mode,
        isNewConversation: false,
        currentMessageCount: historyBefore.length + 2,
        preSyncPromise,
      });
    } catch (err) {
      setStreamError(formatUserFacingError(err, 'Unable to re-run edited message.'));
    }
  };

  const handleRegenerateAssistant = async (assistantMessageId: string) => {
    if (streamingMessage) return;
    if (!isTemporaryChat && !activeConversationId) return;
    const idx = displayedMessages.findIndex((m) => m.id === assistantMessageId);
    if (idx <= 0) return;

    let userIdx = idx - 1;
    while (userIdx >= 0 && displayedMessages[userIdx].role !== 'user') {
      userIdx -= 1;
    }
    if (userIdx < 0) return;

    const userTurn = displayedMessages[userIdx];
    const previousDraft = displayedMessages[idx]?.content || '';
    const historyBefore = displayedMessages.slice(0, userIdx);

    if (previousDraft.trim().length >= 20 && navigator.onLine) {
      void authFetch('/api/apex/meta-learn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: userTurn.content.slice(0, 600),
          previousAnswer: previousDraft.slice(0, 400),
          feedbackNote: 'User requested regeneration: deliver stronger depth, clearer formatting, and direct actionable insight.',
        }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((rule) => {
          if (rule?.lesson) {
            upsertLocalMetaRule({
              lesson: rule.lesson,
              category: rule.category || 'reasoning',
              confidence: rule.confidence || 0.82,
            });
          }
        })
        .catch(() => undefined);
    }

    if (previousDraft.trim().length > 0) {
      setAnswerVersionsByMsgId((prev) => {
        const list = prev[assistantMessageId] || [{ content: previousDraft, modelUsed: displayedMessages[idx]?.modelUsed }];
        if (list.some((v) => v.content === previousDraft)) return { ...prev, [assistantMessageId]: list };
        return {
          ...prev,
          [assistantMessageId]: [...list, { content: previousDraft, modelUsed: displayedMessages[idx]?.modelUsed }],
        };
      });
    }

    await streamAssistantTurn({
      convId: isTemporaryChat ? 'temp_session' : activeConversationId!,
      userPrompt: userTurn.content,
      historyBeforeTurn: historyBefore,
      attachments: [],
      selectedMode: mode,
      existingAssistantId: assistantMessageId,
      isNewConversation: false,
      currentMessageCount: displayedMessages.length,
      isTemporary: isTemporaryChat,
    });
  };

  const handleSwitchVersion = useCallback(
    (assistantMessageId: string, nextIdx: number) => {
      const list = answerVersionsByMsgId[assistantMessageId];
      if (!list || !list[nextIdx]) return;
      const chosen = list[nextIdx];
      setActiveVersionIdxByMsgId((prev) => ({ ...prev, [assistantMessageId]: nextIdx }));
      if (isTemporaryChat) {
        setTempMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMessageId
              ? { ...m, content: chosen.content, modelUsed: chosen.modelUsed ?? m.modelUsed }
              : m,
          ),
        );
      } else if (activeConversationId) {
        if (user) {
          setPendingCloudMessages((prev) => ({
            ...prev,
            [activeConversationId]: (prev[activeConversationId] || []).map((m) =>
              m.id === assistantMessageId
                ? { ...m, content: chosen.content, modelUsed: chosen.modelUsed ?? m.modelUsed }
                : m,
            ),
          }));
          const targetMsg = (pendingCloudMessages[activeConversationId] || []).find(
            (m) => m.id === assistantMessageId,
          );
          void updateChatMessage(activeConversationId, assistantMessageId, {
            content: chosen.content,
            mode: targetMsg?.mode || mode,
          }).catch(() => undefined);
          void saveAnswerVersionStackCloud(user.uid, assistantMessageId, list, nextIdx).catch(
            () => undefined,
          );
        } else {
          setLocalMessagesByConv((prev) => ({
            ...prev,
            [activeConversationId]: (prev[activeConversationId] || []).map((m) =>
              m.id === assistantMessageId
                ? { ...m, content: chosen.content, modelUsed: chosen.modelUsed ?? m.modelUsed }
                : m,
            ),
          }));
        }
      }
    },
    [answerVersionsByMsgId, isTemporaryChat, activeConversationId, user, pendingCloudMessages, mode],
  );

  const handleAcceptCompareAnswer = useCallback(
    (assistantMessageId: string, nextContent: string, nextModel: string) => {
      const currentMsg = displayedMessages.find((m) => m.id === assistantMessageId);
      if (!currentMsg) return;
      const existing = answerVersionsByMsgId[assistantMessageId] || [
        { content: currentMsg.content, modelUsed: currentMsg.modelUsed },
      ];
      const updatedVersions = [...existing, { content: nextContent, modelUsed: nextModel }];
      const nextIdx = updatedVersions.length - 1;
      setAnswerVersionsByMsgId((prev) => ({ ...prev, [assistantMessageId]: updatedVersions }));
      setActiveVersionIdxByMsgId((prev) => ({ ...prev, [assistantMessageId]: nextIdx }));
      setRuntimeExtrasByMsgId((prev) => ({
        ...prev,
        [assistantMessageId]: { ...prev[assistantMessageId], modelUsed: nextModel },
      }));

      if (isTemporaryChat) {
        setTempMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMessageId ? { ...m, content: nextContent, modelUsed: nextModel } : m,
          ),
        );
      } else if (activeConversationId) {
        if (user) {
          setPendingCloudMessages((prev) => ({
            ...prev,
            [activeConversationId]: (prev[activeConversationId] || []).map((m) =>
              m.id === assistantMessageId ? { ...m, content: nextContent, modelUsed: nextModel } : m,
            ),
          }));
          void updateChatMessage(activeConversationId, assistantMessageId, {
            content: nextContent,
            mode: currentMsg.mode || mode,
          }).catch(() => undefined);
          void saveAnswerVersionStackCloud(
            user.uid,
            assistantMessageId,
            updatedVersions,
            nextIdx,
          ).catch(() => undefined);
        } else {
          setLocalMessagesByConv((prev) => ({
            ...prev,
            [activeConversationId]: (prev[activeConversationId] || []).map((m) =>
              m.id === assistantMessageId ? { ...m, content: nextContent, modelUsed: nextModel } : m,
            ),
          }));
        }
      }
      showToast('Swapped to second opinion (previous saved)');
    },
    [displayedMessages, answerVersionsByMsgId, isTemporaryChat, activeConversationId, user, mode, showToast],
  );

  const handleFeedback = useCallback(
    (messageId: string, next: 'up' | 'down' | null) => {
      setFeedbackByMsgId((prev) => {
        const copy = { ...prev };
        if (next === null) {
          delete copy[messageId];
        } else {
          copy[messageId] = next;
        }
        return copy;
      });
      if (next === 'up') {
        showToast("Thanks! We'll keep replies like this.");
      } else if (next === 'down') {
        showToast('Got it — try Refine or Compare for another take.');
      }
      if (user && activeConversationId && !isTemporaryChat) {
        if (next === null) {
          void deleteMessageFeedbackCloud(user.uid, messageId).catch(() => undefined);
        } else {
          const msg = displayedMessages.find((m) => m.id === messageId);
          void saveMessageFeedbackCloud(
            user.uid,
            activeConversationId,
            messageId,
            next,
            msg?.modelUsed,
          ).catch(() => undefined);
        }
      }
    },
    [user, activeConversationId, isTemporaryChat, displayedMessages, showToast],
  );

  const handleForkFromMessage = useCallback(
    async (assistantMessageId: string) => {
      if (streamingMessage) return;
      const idx = displayedMessages.findIndex((m) => m.id === assistantMessageId);
      if (idx === -1) return;
      const slice = displayedMessages.slice(0, idx + 1);
      const baseTitle = activeConversation?.title || slice[0]?.content.slice(0, 48) || 'Clavion Chat';
      const newConvId = generateRecordId('conv');
      const now = Date.now();
      const newTitle = `${baseTitle.slice(0, 46)} (Branch)`;
      const forkedMessages: ChatMessageRecord[] = slice.map((m, i) => ({
        ...m,
        id: generateRecordId('msg'),
        createdAtMs: now - (slice.length - i) * 1000,
      }));
      const forkedConv: ConversationRecord = {
        id: newConvId,
        userId: user?.uid || 'guest',
        title: newTitle,
        mode,
        pinned: false,
        messageCount: forkedMessages.length,
        lastMessagePreview: forkedMessages[forkedMessages.length - 1]?.content.slice(0, 200) || '',
        createdAtMs: now,
        updatedAtMs: now,
      };
      setIsTemporaryChat(false);
      setTempMessages([]);
      if (user) {
        setPendingCloudConvs((prev) => [forkedConv, ...prev]);
        setPendingCloudMessages((prev) => ({ ...prev, [newConvId]: forkedMessages }));
        setActiveConversationId(newConvId);
        try {
          await createConversation(user.uid, newConvId, newTitle, mode);
          for (const fm of forkedMessages) {
            await createChatMessage(user.uid, newConvId, {
              id: fm.id,
              role: fm.role,
              content: fm.content,
              mode: fm.mode,
              detectedIntent: fm.detectedIntent,
              reasoningSummary: fm.reasoningSummary,
              citations: fm.citations,
              attachments: [],
            });
          }
          await updateConversationActivity(newConvId, {
            title: newTitle,
            messageCount: forkedMessages.length,
            lastMessagePreview: forkedConv.lastMessagePreview,
            mode,
          });
        } catch {
          // Preserved locally in pendingCloudConvs / pendingCloudMessages
        }
      } else {
        setLocalConversations((prev) => [forkedConv, ...prev]);
        setLocalMessagesByConv((prev) => ({ ...prev, [newConvId]: forkedMessages }));
        setActiveConversationId(newConvId);
      }
      showToast('Branched into a new chat');
    },
    [streamingMessage, displayedMessages, activeConversation, user, mode, showToast],
  );

  const handleRenameConversation = async (id: string, title: string) => {
    try {
      if (user) {
        setPendingCloudConvs((prev) =>
          prev.map((c) => (c.id === id ? { ...c, title, updatedAtMs: Date.now() } : c)),
        );
        await renameOrPinConversation(id, { title });
      } else {
        setLocalConversations((prev) =>
          prev.map((c) => (c.id === id ? { ...c, title, updatedAtMs: Date.now() } : c)),
        );
      }
    } catch (err) {
      setStreamError(formatUserFacingError(err, 'Unable to rename conversation.'));
    }
  };

  const handleTogglePin = async (id: string, pinned: boolean) => {
    try {
      if (user) {
        setPendingCloudConvs((prev) =>
          prev.map((c) => (c.id === id ? { ...c, pinned } : c)),
        );
        await renameOrPinConversation(id, { pinned });
      } else {
        setLocalConversations((prev) =>
          prev.map((c) => (c.id === id ? { ...c, pinned } : c)),
        );
      }
    } catch (err) {
      setStreamError(formatUserFacingError(err, 'Unable to update pin status.'));
    }
  };

  const handleDeleteConversation = async (id: string) => {
    try {
      if (creatingCloudConvId === id) {
        setCreatingCloudConvId(null);
      }
      if (activeConversationId === id) {
        setActiveConversationId(null);
      }
      setConvProjectMap((prev) => {
        if (!(id in prev)) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
      if (user) {
        setPendingCloudConvs((prev) => prev.filter((c) => c.id !== id));
        setPendingCloudMessages((prev) => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
        await deleteConversation(user.uid, id);
      } else {
        setLocalConversations((prev) => prev.filter((c) => c.id !== id));
        setLocalMessagesByConv((prev) => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
      }
    } catch (err) {
      setStreamError(formatUserFacingError(err, 'Unable to delete conversation.'));
    }
  };

  const handleAddMemory = async (content: string, category: MemoryCategory) => {
    try {
      if (user) {
        await createMemoryItem(user.uid, content, category);
      } else {
        const now = Date.now();
        setLocalMemories((prev) => [
          {
            id: generateRecordId('mem'),
            userId: 'guest',
            content,
            category,
            active: true,
            createdAtMs: now,
            updatedAtMs: now,
          },
          ...prev,
        ]);
      }
    } catch (err) {
      setStreamError(formatUserFacingError(err, 'Unable to save memory.'));
    }
  };

  const handleUpdateMemory = async (
    id: string,
    updates: { content?: string; category?: MemoryCategory; active?: boolean },
  ) => {
    try {
      if (user) {
        await updateMemoryItem(id, updates);
      } else {
        setLocalMemories((prev) =>
          prev.map((m) => (m.id === id ? { ...m, ...updates, updatedAtMs: Date.now() } : m)),
        );
      }
    } catch (err) {
      setStreamError(formatUserFacingError(err, 'Unable to update memory.'));
    }
  };

  const handleDeleteMemory = async (id: string) => {
    try {
      if (user) {
        await deleteMemoryItem(id);
      } else {
        setLocalMemories((prev) => prev.filter((m) => m.id !== id));
      }
    } catch (err) {
      setStreamError(formatUserFacingError(err, 'Unable to delete memory.'));
    }
  };

  const handleImportMemories = async (
    items: Array<{ content: string; category: MemoryCategory; active: boolean }>,
  ): Promise<number> => {
    const existingKeys = new Set(memoriesRef.current.map((m) => m.content.trim().toLowerCase()));
    const availableSlots = Math.max(0, 120 - memoriesRef.current.length);
    const uniqueItems = items
      .filter((item) => {
        const key = item.content.trim().toLowerCase();
        if (!key || existingKeys.has(key)) return false;
        existingKeys.add(key);
        return true;
      })
      .slice(0, availableSlots);

    if (uniqueItems.length === 0) return 0;

    let added = 0;
    if (user) {
      for (const item of uniqueItems) {
        const id = await createMemoryItem(user.uid, item.content, item.category);
        if (!item.active) {
          await updateMemoryItem(id, { active: false });
        }
        added += 1;
      }
    } else {
      const now = Date.now();
      const created: MemoryItemRecord[] = uniqueItems.map((item, idx) => ({
        id: generateRecordId(`mem_${idx}`),
        userId: 'guest',
        content: item.content,
        category: item.category,
        active: item.active,
        createdAtMs: now,
        updatedAtMs: now,
      }));
      setLocalMemories((prev) => [...created, ...prev].slice(0, 120));
      added = created.length;
    }
    return added;
  };

  const handleSaveLiveTranscript = async (
    title: string,
    turns: Array<{ role: 'user' | 'assistant'; content: string }>,
  ) => {
    const cleanTurns = turns
      .map((t) => ({ role: t.role, content: t.content.trim().slice(0, 65000) }))
      .filter((t) => t.content.length > 0);
    if (cleanTurns.length === 0) return;

    const convId = generateRecordId('conv');
    const cleanTitle = title.trim().slice(0, 160) || 'Voice Conversation';
    const now = Date.now();
    const msgRecords: ChatMessageRecord[] = cleanTurns.map((turn, idx) => ({
      id: generateRecordId(`msg_${idx}`),
      userId: user?.uid || 'guest',
      role: turn.role,
      content: turn.content,
      mode: 'auto',
      detectedIntent: 'voice_transcript',
      reasoningSummary: '',
      citations: [],
      attachments: [],
      createdAtMs: now + idx,
    }));
    const convRecord: ConversationRecord = {
      id: convId,
      userId: user?.uid || 'guest',
      title: cleanTitle,
      mode: 'auto',
      pinned: false,
      messageCount: msgRecords.length,
      lastMessagePreview: msgRecords[msgRecords.length - 1].content.slice(0, 200),
      createdAtMs: now,
      updatedAtMs: now,
    };

    if (user) {
      setPendingCloudConvs((prev) => [convRecord, ...prev]);
      setPendingCloudMessages((prev) => ({ ...prev, [convId]: msgRecords }));
      try {
        await createConversation(user.uid, convId, cleanTitle, 'auto');
        for (const msg of msgRecords) {
          await createChatMessage(user.uid, convId, {
            id: msg.id,
            role: msg.role,
            content: msg.content,
            mode: 'auto',
            attachments: [],
          });
        }
        await updateConversationActivity(convId, {
          title: cleanTitle,
          messageCount: msgRecords.length,
          lastMessagePreview: convRecord.lastMessagePreview,
          mode: 'auto',
        });
      } catch {
        // Preserved locally in pendingCloudConvs / pendingCloudMessages
      }
    } else {
      setLocalConversations((prev) => [convRecord, ...prev]);
      setLocalMessagesByConv((prev) => ({ ...prev, [convId]: msgRecords }));
    }
    showToast('Voice transcript saved to Recents');
  };

  const requestDeleteConversation = (id: string) => {
    const target = conversations.find((c) => c.id === id);
    setPendingConfirm({
      kind: 'delete_conv',
      convId: id,
      title: target?.title || 'this conversation',
    });
  };

  const handleConfirmDialogAction = async () => {
    if (!pendingConfirm) return;
    setConfirmBusy(true);
    try {
      if (pendingConfirm.kind === 'delete_conv') {
        await handleDeleteConversation(pendingConfirm.convId);
        showToast('Conversation deleted');
      } else if (pendingConfirm.kind === 'clear_local_history') {
        setLocalConversations([]);
        setLocalMessagesByConv({});
        setPendingCloudConvs([]);
        setPendingCloudMessages({});
        if (!user) {
          setActiveConversationId(null);
        }
        try {
          window.localStorage.removeItem(GUEST_CONVS_STORAGE_KEY);
          window.localStorage.removeItem(GUEST_MSGS_STORAGE_KEY);
          if (user) {
            window.localStorage.removeItem(`clavion_cloud_convs_${user.uid}`);
            window.localStorage.removeItem(`clavion_cloud_msgs_${user.uid}`);
          }
        } catch {
          // Ignore storage restrictions
        }
        showToast('Local browser chat history cleared');
      }
      setPendingConfirm(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleExportAllChats = (format: 'json' | 'markdown') => {
    const messagesByConvId = user ? pendingCloudMessages : localMessagesByConv;
    if (format === 'json') {
      const content = buildConversationsJsonExport({
        conversations,
        messagesByConvId,
        userEmail: user?.email,
      });
      downloadTextFile(
        content,
        `clavion-workspace-${new Date().toISOString().slice(0, 10)}.json`,
        'application/json',
      );
    } else {
      const content = buildConversationsMarkdownExport({
        conversations,
        messagesByConvId,
      });
      downloadTextFile(
        content,
        `clavion-workspace-${new Date().toISOString().slice(0, 10)}.md`,
        'text/markdown',
      );
    }
    showToast(`Exported workspace (${format.toUpperCase()})`);
  };

  const handleSaveSettings = async (settings: {
    theme: ThemePreference;
    textSize: TextSizePreference;
    defaultMode: IntelligenceMode;
    preferredModel: ClavionEngineId;
    thinkingEffort: ThinkingEffortOption;
    responseStyle: ResponseStyle;
    searchFocus: SearchFocus;
    customInstructions: string;
    memoryEnabled: boolean;
    voiceName: string;
    seasonalEnabled: boolean;
    seasonalThemeId: string | null;
    displayName?: string;
  }) => {
    try {
      window.localStorage.setItem(HAUNTED_DEFAULT_MIGRATED_KEY, '1');
      window.localStorage.setItem(THEME_EXPLICIT_STORAGE_KEY, settings.theme);
    } catch {
      // Ignore storage restrictions
    }
    setThemePref(settings.theme);
    setTextSizePref(settings.textSize);
    setMode(settings.defaultMode);
    setPreferredModel(settings.preferredModel);
    setThinkingEffort(settings.thinkingEffort);
    setResponseStyle(settings.responseStyle);
    setSearchFocus(settings.searchFocus);
    setCustomInstructions(settings.customInstructions);
    setMemoryEnabled(settings.memoryEnabled);
    setVoiceName(settings.voiceName);
    seasonal.applySettings(settings.seasonalEnabled, settings.seasonalThemeId);
    if (user) {
      await saveProfile({
        theme: settings.theme,
        defaultMode: settings.defaultMode,
        customInstructions: settings.customInstructions,
        memoryEnabled: settings.memoryEnabled,
        ...(settings.displayName ? { displayName: settings.displayName } : {}),
      });
    }
    emitAppNotification({
      title: 'Workspace Preferences Updated',
      body: settings.seasonalEnabled
        ? 'Settings, seasonal companion, and silent alert preferences saved.'
        : 'Settings and silent alert preferences saved.',
      category: settings.seasonalEnabled ? 'seasonal' : 'workspace',
      alwaysShowBrowser: false,
    });
  };

  const activeMemoryCount = memories.filter((m) => m.active).length;

  if (sharedViewId) {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center bg-[var(--clavion-bg)] text-sm text-[var(--clavion-ink-muted)]">
            Loading shared conversation…
          </div>
        }
      >
        <LazySharedChatView
          shareId={sharedViewId}
          onStartOwnChat={() => {
            if (typeof window !== 'undefined') {
              window.history.replaceState({}, '', window.location.pathname);
            }
            setSharedViewId(null);
          }}
        />
      </Suspense>
    );
  }

  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    return (
      <Suspense
        fallback={
          <div className="min-h-dvh w-full flex items-center justify-center bg-[var(--clavion-bg)] text-xs text-[var(--clavion-ink-muted)]">
            Loading Super Admin Console…
          </div>
        }
      >
        <LazyAdminDashboard
          user={user}
          authReady={authReady}
          signingIn={signingIn}
          authIssue={authIssue}
          themePref={themePref}
          onSelectTheme={selectTheme}
          onSignIn={() => void signInWithGoogle()}
          onTryRedirectSignIn={() => void signInWithGoogleRedirect()}
          onTryPopupSignIn={() => void signInWithGoogle({ allowWebViewAttempt: true, forcePopup: true })}
          onDismissAuthIssue={dismissAuthError}
          onSignOut={() => void signOutUser()}
          onNavigateHome={() => navigateTo('/')}
        />
      </Suspense>
    );
  }

  const handleSaveProject = (proj: {
    id?: string;
    name: string;
    description: string;
    instructions: string;
  }) => {
    const now = Date.now();
    if (proj.id) {
      setProjects((prev) =>
        prev.map((p) =>
          p.id === proj.id
            ? { ...p, name: proj.name, description: proj.description, instructions: proj.instructions, updatedAtMs: now }
            : p,
        ),
      );
    } else {
      const id = generateRecordId('proj');
      const created: ProjectWorkspace = {
        id,
        name: proj.name,
        description: proj.description,
        instructions: proj.instructions,
        createdAtMs: now,
        updatedAtMs: now,
      };
      setProjects((prev) => [created, ...prev]);
      setActiveProjectId(id);
    }
  };

  const handleDeleteProject = (projectId: string) => {
    setProjects((prev) => prev.filter((p) => p.id !== projectId));
    removeProjectNotebookProject(projectId);
    if (activeProjectId === projectId) {
      setActiveProjectId(null);
    }
    setConvProjectMap((prev) => {
      const next: Record<string, string> = {};
      for (const [cid, pid] of Object.entries(prev)) {
        if (pid !== projectId) next[cid] = pid;
      }
      return next;
    });
  };

  const collectProjectBundle = async (project: ProjectWorkspace) => {
    const projectConvs = conversations.filter((c) => convProjectMap[c.id] === project.id);
    const messagesByConv: Record<string, ChatMessageRecord[]> = {};
    for (const conv of projectConvs) {
      if (user) {
        const cloud = await fetchConversationMessages(user.uid, conv.id).catch(() => []);
        if (cloud.length > 0) {
          messagesByConv[conv.id] = cloud;
        } else if (pendingCloudMessages[conv.id]?.length) {
          messagesByConv[conv.id] = pendingCloudMessages[conv.id];
        } else if (conv.id === activeConversationId) {
          messagesByConv[conv.id] = displayedMessages;
        } else {
          messagesByConv[conv.id] = [];
        }
      } else {
        messagesByConv[conv.id] = localMessagesByConv[conv.id] || [];
      }
    }
    return { projectConvs, messagesByConv };
  };

  const handleExportProjectPdf = async (project: ProjectWorkspace) => {
    const { projectConvs, messagesByConv } = await collectProjectBundle(project);
    const html = buildProjectExportHtml(project, projectConvs, messagesByConv, memories);
    const ok = triggerPrintablePdf(html);
    if (!ok) {
      throw new Error('Could not open print preview in this browser.');
    }
  };

  const handleExportProjectBackup = async (project: ProjectWorkspace) => {
    const { projectConvs, messagesByConv } = await collectProjectBundle(project);
    const json = buildProjectBackupJson(project, projectConvs, messagesByConv, memories);
    const slug =
      project.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'clavion-project';
    downloadTextFile(
      json,
      `${slug}-backup-${new Date().toISOString().slice(0, 10)}.json`,
      'application/json',
    );
  };

  const handleRestoreProjectBackup = async (file: File): Promise<string> => {
    const raw = await file.text();
    const parsed = parseProjectBackupJson(raw);
    if (!parsed.data) {
      throw new Error(parsed.error || 'Invalid project backup file.');
    }
    const now = Date.now();
    const newProjectId = generateRecordId('proj');
    const restoredProject: ProjectWorkspace = {
      id: newProjectId,
      name: parsed.data.project.name,
      description: parsed.data.project.description,
      instructions: parsed.data.project.instructions,
      createdAtMs: now,
      updatedAtMs: now,
    };
    setProjects((prev) => [restoredProject, ...prev]);
    setActiveProjectId(newProjectId);

    let restoredConvs = 0;
    const newMappings: Record<string, string> = {};
    for (const c of parsed.data.conversations) {
      const newConvId = generateRecordId('conv');
      newMappings[newConvId] = newProjectId;
      const msgRecords: ChatMessageRecord[] = c.messages.map((m, idx) => ({
        id: generateRecordId(`msg_${idx}`),
        userId: user?.uid || 'guest',
        role: m.role,
        content: m.content,
        mode: m.mode,
        detectedIntent: 'restored_backup',
        reasoningSummary: '',
        citations: [],
        attachments: [],
        createdAtMs: now + idx,
      }));
      const convRecord: ConversationRecord = {
        id: newConvId,
        userId: user?.uid || 'guest',
        title: c.title,
        mode: c.mode,
        pinned: c.pinned,
        messageCount: msgRecords.length,
        lastMessagePreview: msgRecords[msgRecords.length - 1]?.content.slice(0, 200) || '',
        createdAtMs: now,
        updatedAtMs: now,
      };
      if (user) {
        setPendingCloudConvs((prev) => [convRecord, ...prev]);
        setPendingCloudMessages((prev) => ({ ...prev, [newConvId]: msgRecords }));
        try {
          await createConversation(user.uid, newConvId, c.title, c.mode);
          for (const msg of msgRecords) {
            await createChatMessage(user.uid, newConvId, {
              id: msg.id,
              role: msg.role,
              content: msg.content,
              mode: msg.mode,
              attachments: [],
            });
          }
          await updateConversationActivity(newConvId, {
            title: c.title,
            messageCount: msgRecords.length,
            lastMessagePreview: convRecord.lastMessagePreview,
            mode: c.mode,
          });
        } catch {
          // Kept locally in pending state
        }
      } else {
        setLocalConversations((prev) => [convRecord, ...prev]);
        setLocalMessagesByConv((prev) => ({ ...prev, [newConvId]: msgRecords }));
      }
      restoredConvs += 1;
    }
    if (Object.keys(newMappings).length > 0) {
      setConvProjectMap((prev) => ({ ...prev, ...newMappings }));
    }
    const restoredMems = await handleImportMemories(parsed.data.memories);
    return `Restored "${restoredProject.name}" (${restoredConvs} chats, ${restoredMems} new memories).`;
  };

  const handleSelectPillar = (pillar: ClavionPillarId) => {
    if (pillar === 'video') {
      setWorkbenchInitialTab('video_editor');
      setWorkbenchOpen(true);
    } else if (pillar === 'youtube') {
      setWorkbenchInitialTab('youtube');
      setWorkbenchOpen(true);
    } else if (pillar === 'tts') {
      setWorkbenchInitialTab('tts');
      setWorkbenchOpen(true);
    } else if (pillar === 'canvas') {
      setMode('expert');
    }
  };

  return (
    <div className="h-dvh w-full flex overflow-hidden bg-[var(--clavion-bg)] text-[var(--clavion-ink)] clavion-safe-shell">
      <AuthRecoveryBanner
        issue={authIssue}
        signingIn={signingIn}
        onTryRedirect={() => void signInWithGoogleRedirect()}
        onTryPopup={() => void signInWithGoogle({ allowWebViewAttempt: true, forcePopup: true })}
        onDismiss={dismissAuthError}
      />
      <ScreenNotificationStack
        onSelectConversation={(convId) => {
          setIsTemporaryChat(false);
          setTempMessages([]);
          setActiveConversationId(convId);
          setStreamError(null);
          setLastRetryContext(null);
          setMemorySuggestion(null);
        }}
      />
      <Sidebar
        open={sidebarOpen}
        width={sidebarWidth}
        onChangeWidth={(nextWidth) => setSidebarWidth(clampSidebarWidth(nextWidth))}
        loadingConversations={loadingConversations}
        onCloseMobile={() => setSidebarOpen(false)}
        onCollapseDesktop={() => setSidebarOpen(false)}
        onExpandDesktop={() => setSidebarOpen(true)}
        conversations={conversations}
        activeConversationId={activeConversationId}
        onSelectConversation={(id) => {
          closeAllWorkspaceViews();
          setIsTemporaryChat(false);
          setTempMessages([]);
          setActiveConversationId(id);
          setStreamError(null);
          setLastRetryContext(null);
          setMemorySuggestion(null);
        }}
        onNewChat={handleNewChat}
        isTemporaryChat={isTemporaryChat}
        onStartTemporaryChat={handleStartTemporaryChat}
        projects={projects}
        activeProjectId={activeProjectId}
        convProjectMap={convProjectMap}
        onSelectProject={(pid) => {
          closeAllWorkspaceViews();
          setActiveProjectId(pid);
        }}
        onAssignConversationProject={(convId, pid) => {
          setConvProjectMap((prev) => {
            const next = { ...prev };
            if (pid) next[convId] = pid;
            else delete next[convId];
            return next;
          });
          showToast(pid ? 'Moved chat to project' : 'Removed from project');
        }}
        onOpenProjects={() => openWorkspaceView('projects')}
        onRenameConversation={(id, title) => void handleRenameConversation(id, title)}
        onTogglePinConversation={(id, pinned) => void handleTogglePin(id, pinned)}
        onDeleteConversation={(id) => requestDeleteConversation(id)}
        memoryCount={activeMemoryCount}
        onOpenMemory={() => openWorkspaceView('memory')}
        onOpenSettings={() => openWorkspaceView('settings', { settingsTab: 'general' })}
        onOpenPersonalization={() => openWorkspaceView('settings', { settingsTab: 'personalization' })}
        onOpenHelp={() => setHelpModalOpen(true)}
        onOpenLiveStudio={() => openWorkspaceView('live')}
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
        onOpenWorkbench={(requestedTab) =>
          openWorkspaceView('workbench', { workbenchTab: requestedTab || 'deep_research' })
        }
        onOpenAgentWorkspace={() => openWorkspaceView('agent')}
        onOpenCosmicCanvas={() => setCosmicCanvasOpen(true)}
        user={user}
        signingIn={signingIn}
        isSuperAdmin={isSuperAdmin}
        onOpenAdmin={() => navigateTo('/admin')}
        onSignIn={() => void signInWithGoogle()}
        onSignOut={() => void signOutUser()}
        streamingConversationId={streamingMessage ? activeConversationId : null}
      />

      <div className="relative flex-1 flex flex-col min-w-0 min-h-0 clavion-ambient-backdrop overflow-hidden">
        {!hasActiveWorkspaceView && (
          <>
            <HauntedWorldBackdrop dimmed={displayedMessages.length > 0} />
            <SeasonalCanvas
              event={seasonal.activeEvent}
              enabled={!seasonal.disabled}
              isDark={resolvedIsDark}
            />
          </>
        )}

        {hasActiveWorkspaceView ? (
          <div className="relative z-10 flex-1 min-h-0 min-w-0 flex flex-col bg-[var(--clavion-bg)] overflow-hidden">
            {memoryModalOpen && (
              <Suspense fallback={null}>
                <LazyMemoryModal
                  open={memoryModalOpen}
                  onClose={() => setMemoryModalOpen(false)}
                  memories={memories}
                  memoryEnabled={memoryEnabled}
                  isSignedIn={Boolean(user)}
                  onAddMemory={handleAddMemory}
                  onUpdateMemory={handleUpdateMemory}
                  onDeleteMemory={handleDeleteMemory}
                  onImportMemories={handleImportMemories}
                />
              </Suspense>
            )}

            {settingsModalOpen && (
              <Suspense fallback={null}>
                <LazySettingsModal
                  open={settingsModalOpen}
                  initialTab={settingsInitialTab}
                  onClose={() => setSettingsModalOpen(false)}
                  theme={themePref}
                  textSize={textSizePref}
                  defaultMode={mode}
                  preferredModel={preferredModel}
                  thinkingEffort={thinkingEffort}
                  responseStyle={responseStyle}
                  searchFocus={searchFocus}
                  customInstructions={customInstructions}
                  memoryEnabled={memoryEnabled}
                  memoryCount={memories.length}
                  onOpenMemory={() => openWorkspaceView('memory')}
                  voiceName={voiceName}
                  onOpenLiveStudio={() => openWorkspaceView('live')}
                  globalVisualEnabled={globalVisualEnabled}
                  onToggleGlobalVisual={(next) => {
                    setGlobalVisualEnabled(next);
                    try {
                      window.localStorage.setItem('clavion_global_mode_visual', String(next));
                    } catch {
                      // Ignore storage errors
                    }
                  }}
                  seasonalEnabled={!seasonal.disabled}
                  seasonalThemeId={seasonal.selectedThemeId}
                  autoSeasonalEvent={seasonal.autoEvent}
                  user={user}
                  displayName={profile?.displayName || user?.displayName || ''}
                  signingIn={signingIn}
                  onSignIn={() => void signInWithGoogle()}
                  onSignOut={() => void signOutUser()}
                  conversations={conversations}
                  cachedMessageCount={Object.values(
                    user ? pendingCloudMessages : localMessagesByConv,
                  ).reduce((sum, list) => sum + list.length, 0)}
                  projectsCount={projects.length}
                  onExportAllChats={handleExportAllChats}
                  onRequestClearLocalHistory={() =>
                    setPendingConfirm({ kind: 'clear_local_history' })
                  }
                  onOpenHelp={() => setHelpModalOpen(true)}
                  onSave={handleSaveSettings}
                />
              </Suspense>
            )}

            {liveStudioOpen && (
              <Suspense fallback={null}>
                <LazyLiveStudioModal
                  open={liveStudioOpen}
                  defaultVoice={voiceName}
                  onClose={() => setLiveStudioOpen(false)}
                  onInsertTranscript={(text) => {
                    closeAllWorkspaceViews();
                    setExternalDraft({ id: Date.now(), text });
                  }}
                  onSaveTranscriptToChat={(...args) => {
                    closeAllWorkspaceViews();
                    return handleSaveLiveTranscript(...args);
                  }}
                />
              </Suspense>
            )}

            {workbenchOpen && (
              <Suspense fallback={null}>
                <LazyWorkbenchModal
                  open={workbenchOpen}
                  initialTab={workbenchInitialTab}
                  onClose={() => setWorkbenchOpen(false)}
                  onOpenArtifact={(artifact) => {
                    closeAllWorkspaceViews();
                    setActiveArtifact(artifact);
                  }}
                  clonedChannel={youtubeCloneState.profile}
                  youtubeAssistantActive={youtubeCloneState.active}
                  onYouTubeChannelCloned={(profile, activateAssistant = true) =>
                    setYoutubeCloneState({ profile, active: activateAssistant })
                  }
                  onToggleYouTubeAssistant={(active) =>
                    setYoutubeCloneState((prev) => ({ ...prev, active }))
                  }
                  onClearYouTubeChannel={() =>
                    setYoutubeCloneState({ profile: null, active: false })
                  }
                  onSendPromptToChat={(chatPrompt) => {
                    closeAllWorkspaceViews();
                    void handleSend(chatPrompt, []);
                  }}
                  memories={memories}
                  recentTurns={displayedMessages.slice(-6).map((m) => ({
                    role: m.role,
                    content: m.content,
                  }))}
                  activeYoutubeContext={activeYoutubeChannelContext}
                  onReconnectWorkspace={reconnectWorkspace}
                  isConnectingWorkspace={signingIn}
                  onActivateAgent={(agent: CustomAgent, useStarterPrompt?: boolean) => {
                    setActiveAgentId(agent.id);
                    if (agent.defaultMode) setMode(agent.defaultMode);
                    if (agent.defaultModel) setPreferredModel(agent.defaultModel);
                    if (Array.isArray(agent.pinnedPluginIds)) {
                      agent.pinnedPluginIds.forEach((pid) => pinPluginToComposer(pid));
                    }
                    if (useStarterPrompt && agent.starterPrompt) {
                      closeAllWorkspaceViews();
                      setExternalDraft({ id: Date.now(), text: agent.starterPrompt });
                    }
                    showToast(`${agent.emoji || '🤖'} ${agent.name} activated`);
                  }}
                  onDraftPromptToChat={(text: string) => {
                    closeAllWorkspaceViews();
                    setExternalDraft({ id: Date.now(), text });
                  }}
                />
              </Suspense>
            )}

            {agentPanelOpen && (
              <Suspense fallback={null}>
                <LazyClavionAgentPanel
                  open={agentPanelOpen}
                  onClose={() => setAgentPanelOpen(false)}
                  user={user}
                  signingIn={signingIn}
                  onSignIn={() => void signInWithGoogle()}
                />
              </Suspense>
            )}

            {projectModalOpen && (
              <Suspense fallback={null}>
                <LazyProjectModal
                  open={projectModalOpen}
                  projects={projects}
                  activeProjectId={activeProjectId}
                  onClose={() => setProjectModalOpen(false)}
                  onSelectProject={(pid) => {
                    closeAllWorkspaceViews();
                    setActiveProjectId(pid);
                  }}
                  onSaveProject={handleSaveProject}
                  onDeleteProject={handleDeleteProject}
                  onExportProjectPdf={handleExportProjectPdf}
                  onExportProjectBackup={handleExportProjectBackup}
                  onRestoreProjectBackup={handleRestoreProjectBackup}
                />
              </Suspense>
            )}

            {promptLibraryOpen && (
              <Suspense fallback={null}>
                <LazyPromptLibraryModal
                  open={promptLibraryOpen}
                  userId={user?.uid || null}
                  onClose={() => setPromptLibraryOpen(false)}
                  onInsert={(prompt) => {
                    closeAllWorkspaceViews();
                    setExternalDraft({ id: Date.now(), text: prompt });
                  }}
                  onRunNow={(prompt) => {
                    closeAllWorkspaceViews();
                    void handleSend(prompt, []);
                  }}
                />
              </Suspense>
            )}
          </div>
        ) : (
          <>

        {/* Uncluttered studio workspace header */}
        <header
          className={`relative z-20 h-[52px] shrink-0 flex items-center justify-between gap-2 sm:gap-3 px-3 sm:px-5 transition-colors duration-200 ${
            displayedMessages.length > 0
              ? 'bg-[var(--clavion-bg)]/85 backdrop-blur-md border-b border-[var(--clavion-border)]/70'
              : ''
          }`}
        >
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden w-10 h-10 flex items-center justify-center rounded-lg text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer shrink-0"
                aria-label="Open sidebar"
              >
                <Menu className="w-[18px] h-[18px]" />
              </button>
            )}

            <ModelSelectorDropdown
              value={preferredModel}
              onChange={setPreferredModel}
              disabled={Boolean(streamingMessage)}
              compact={displayedMessages.length > 0}
            />

            {(displayedMessages.length > 0 || isTemporaryChat || Boolean(activeProject)) && (
              <div className="relative min-w-0 flex items-center gap-1.5" ref={titleMenuRef}>
                <span className="hidden sm:inline text-[var(--clavion-border-strong)] select-none" aria-hidden="true">
                  /
                </span>
                <button
                  type="button"
                  onClick={() => setTitleMenuOpen((prev) => !prev)}
                  aria-haspopup="menu"
                  aria-expanded={titleMenuOpen}
                  className="inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg hover:bg-[var(--clavion-surface-hover)] transition-colors max-w-full cursor-pointer min-w-0"
                >
                  <span className="text-[14px] font-medium tracking-tight text-[var(--clavion-ink-muted)] truncate max-w-[125px] sm:max-w-[260px]">
                    {isTemporaryChat
                      ? 'Temporary Chat'
                      : activeConversation
                        ? activeConversation.title
                        : activeProject
                          ? activeProject.name
                          : 'Clavion'}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] shrink-0" />
                </button>

                {titleMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Conversation actions"
                    style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
                    className="absolute left-0 top-full mt-1.5 w-52 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] p-1.5 z-50 space-y-0.5 text-[13px]"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setTitleMenuOpen(false);
                        handleNewChat();
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
                    >
                      <SquarePen className="w-4 h-4 text-[var(--clavion-ink-muted)] shrink-0" />
                      <span>New chat</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setTitleMenuOpen(false);
                        handleStartTemporaryChat();
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
                    >
                      <EyeOff className="w-4 h-4 text-[var(--clavion-ink-muted)] shrink-0" />
                      <span>Temporary chat</span>
                    </button>

                    {activeConversation && (
                      <>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setTitleMenuOpen(false);
                            void handleTogglePin(activeConversation.id, !activeConversation.pinned);
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
                        >
                          <Pin className="w-4 h-4 text-[var(--clavion-ink-muted)] shrink-0" />
                          <span>{activeConversation.pinned ? 'Unpin chat' : 'Pin chat'}</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setTitleMenuOpen(false);
                            setShareModalOpen(true);
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
                        >
                          <Share2 className="w-4 h-4 text-[var(--clavion-ink-muted)] shrink-0" />
                          <span>Share or export</span>
                        </button>

                        <div className="my-1 border-t border-[var(--clavion-border)]" />

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setTitleMenuOpen(false);
                            requestDeleteConversation(activeConversation.id);
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-[var(--clavion-error-accent)] hover:bg-[var(--clavion-error-bg)] transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4 shrink-0" />
                          <span>Delete chat</span>
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setAgentPanelOpen(true)}
              data-testid="header-factory-btn"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[12px] font-medium text-[var(--clavion-ink)] hover:border-[var(--clavion-border-strong)] hover:bg-[var(--clavion-surface-hover)] transition-colors shrink-0 cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
              title="Open Software Factory"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)] shrink-0" />
              <span>Software Factory</span>
            </button>

            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              data-testid="header-command-btn"
              className="hidden sm:inline-flex items-center justify-center w-8 h-8 rounded-lg text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
              aria-label="Open Command Center and quick search"
              title="Search & jump (⌘K)"
            >
              <Search className="w-4 h-4 shrink-0" />
            </button>

            <HeaderNotificationBell
              onSelectConversation={(convId) => {
                setIsTemporaryChat(false);
                setTempMessages([]);
                setActiveConversationId(convId);
                setStreamError(null);
                setLastRetryContext(null);
                setMemorySuggestion(null);
              }}
              onOpenSettings={() => setSettingsModalOpen(true)}
            />

            <PWAInstallButton variant="header" />

            <div className="relative" ref={themeMenuRef}>
              <button
                type="button"
                onClick={() => setThemeMenuOpen((prev) => !prev)}
                className="inline-flex items-center justify-center gap-1.5 w-10 h-10 sm:w-auto sm:h-auto sm:px-2.5 sm:min-h-[36px] rounded-full sm:rounded-lg text-xs font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
                aria-label="Select color theme"
                aria-haspopup="menu"
                aria-expanded={themeMenuOpen}
                title="Change workspace theme"
              >
                <span
                  className="w-3 h-3 sm:w-2.5 sm:h-2.5 rounded-full border border-[var(--clavion-border-strong)] ring-1 ring-black/10 dark:ring-white/15 shrink-0"
                  style={{
                    background:
                      THEME_MENU_OPTIONS.find((o) => o.id === themePref)?.swatch || '#FFFFFF',
                  }}
                  aria-hidden="true"
                />
                <ChevronDown className="hidden sm:inline w-3 h-3 text-[var(--clavion-ink-subtle)] shrink-0" />
              </button>

              {themeMenuOpen && (
                <div
                  role="menu"
                  aria-label="Workspace color themes"
                  style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
                  className="absolute right-0 mt-1.5 w-52 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] p-1.5 z-50 space-y-0.5"
                >
                  <div className="px-2.5 py-1 text-[11px] font-medium text-[var(--clavion-ink-subtle)]">
                    Appearance
                  </div>
                  {THEME_MENU_OPTIONS.map((option) => {
                    const selected = themePref === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={selected}
                        data-header-theme-option={option.id}
                        onClick={() => selectTheme(option.id)}
                        className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                            : 'text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-3.5 h-3.5 rounded-sm border border-[var(--clavion-border-strong)] shrink-0"
                            style={{ background: option.swatch }}
                            aria-hidden="true"
                          />
                          <span className="truncate">{option.label}</span>
                        </span>
                        {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {displayedMessages.length > 0 && (
              <button
                type="button"
                onClick={() => setShareModalOpen(true)}
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors shrink-0 cursor-pointer"
                aria-label="Share or export conversation"
                title="Share / Export (.md or .html)"
              >
                <Share2 className="w-[17px] h-[17px] stroke-[1.75]" />
              </button>
            )}

            {displayedMessages.length > 0 && (
              <button
                type="button"
                onClick={handleNewChat}
                aria-label="Start new chat"
                title="New chat"
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors shrink-0 cursor-pointer"
              >
                <SquarePen className="w-[17px] h-[17px] stroke-[1.75]" />
              </button>
            )}

          </div>
        </header>

        {/* Main Conversation + Optional Side-by-Side Interactive Canvas */}
        <div className="relative z-10 flex-1 min-h-0 flex overflow-hidden">
          <div
            onDragEnter={(e) => {
              if (e.dataTransfer?.types?.includes('Files')) {
                e.preventDefault();
                setWorkspaceDragOver(true);
              }
            }}
            onDragOver={(e) => {
              if (e.dataTransfer?.types?.includes('Files')) {
                e.preventDefault();
                setWorkspaceDragOver(true);
              }
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                setWorkspaceDragOver(false);
              }
            }}
            onDragEnd={() => setWorkspaceDragOver(false)}
            onDropCapture={() => setWorkspaceDragOver(false)}
            onDrop={(e) => {
              const dropped = e.dataTransfer?.files ? Array.from(e.dataTransfer.files) : [];
              setWorkspaceDragOver(false);
              if (dropped.length > 0) {
                e.preventDefault();
                setExternalDroppedFiles({ id: Date.now(), files: dropped });
              }
            }}
            className="relative flex-1 min-w-0 min-h-0 flex flex-col"
          >
            {workspaceDragOver && (
              <div className="pointer-events-none absolute inset-3 z-50 rounded-3xl border-2 border-dashed border-[var(--clavion-accent)] bg-[var(--clavion-surface-elevated)]/88 backdrop-blur-md flex flex-col items-center justify-center gap-2.5 shadow-2xl">
                <div className="w-12 h-12 rounded-2xl bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)] flex items-center justify-center">
                  <Upload className="w-6 h-6" />
                </div>
                <div className="text-sm font-semibold text-[var(--clavion-ink)]">
                  Drop images or files anywhere to attach
                </div>
                <div className="text-xs text-[var(--clavion-ink-muted)]">
                  Instant visual preview · PNG, JPG, WebP, SVG, PDF, Audio, Video
                </div>
              </div>
            )}
            <main
              ref={mainScrollRef}
              onScroll={handleMainScroll}
              className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain"
            >

              {isTemporaryChat && displayedMessages.length > 0 && (
                <div className="max-w-[880px] mx-auto px-5 sm:px-10 pt-6">
                  <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-xs text-[var(--clavion-ink-muted)]">
                    <span className="inline-flex items-center gap-2">
                      <EyeOff className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />
                      <span>Temporary chat active · Messages are not saved to history or memory</span>
                    </span>
                    <button
                      type="button"
                      onClick={handleNewChat}
                      className="text-[var(--clavion-accent-ink)] hover:underline shrink-0 cursor-pointer"
                    >
                      Exit
                    </button>
                  </div>
                </div>
              )}

              {loadingMessages && displayedMessages.length === 0 ? (
                <ThreadSkeleton />
              ) : displayedMessages.length === 0 ? (
                <EmptyState
                  userName={user?.displayName || undefined}
                  activeMode={mode}
                  preferredModel={preferredModel}
                  activeMemoryCount={memoryEnabled && !isTemporaryChat ? activeMemoryCount : 0}
                  activeProjectName={
                    activeProject?.name ||
                    (youtubeCloneState.active && youtubeCloneState.profile
                      ? `YouTube Assistant: ${youtubeCloneState.profile.channelTitle}`
                      : undefined)
                  }
                  isTemporaryChat={isTemporaryChat}
                  recentConversations={conversations.slice(0, 3)}
                  onSelectConversation={(id) => {
                    setIsTemporaryChat(false);
                    setTempMessages([]);
                    setActiveConversationId(id);
                    setStreamError(null);
                    setLastRetryContext(null);
                    setMemorySuggestion(null);
                  }}
                  onSelectStarter={(starterPrompt, starterMode) => {
                    setMode(starterMode);
                    void handleSend(starterPrompt, [], starterMode);
                  }}
                  onFocusDraft={(draftText, nextMode, nextTool) => {
                    if (nextMode) setMode(nextMode);
                    if (nextTool) setToolPreset(nextTool);
                    setExternalDraft({ id: Date.now(), text: draftText });
                  }}
                  onSelectPillar={handleSelectPillar}
                  onOpenWorkbench={(tab) => {
                    setWorkbenchInitialTab(tab || 'deep_research');
                    setWorkbenchOpen(true);
                  }}
                  onOpenAgentWorkspace={() => setAgentPanelOpen(true)}
                  onOpenLiveStudio={() => setLiveStudioOpen(true)}
                  onOpenCommandPalette={() => setCommandPaletteOpen(true)}
                  onOpenPrompts={() => setPromptLibraryOpen(true)}
                  composerSlot={
                    <Composer
                      centeredHome
                      mode={mode}
                      onModeChange={setMode}
                      preferredModel={preferredModel}
                      onPreferredModelChange={setPreferredModel}
                      thinkingEffort={thinkingEffort}
                      onThinkingEffortChange={setThinkingEffort}
                      responseStyle={responseStyle}
                      onResponseStyleChange={setResponseStyle}
                      searchFocus={searchFocus}
                      onSearchFocusChange={setSearchFocus}
                      toolPreset={toolPreset}
                      onToolPresetChange={setToolPreset}
                      onLocationResolved={setUserLocation}
                      onOpenLiveStudio={() => setLiveStudioOpen(true)}
                      onOpenWorkbench={(requestedTab) => {
                        setWorkbenchInitialTab(requestedTab || 'deep_research');
                        setWorkbenchOpen(true);
                      }}
                      onOpenPrompts={() => setPromptLibraryOpen(true)}
                      externalAppendText={externalDraft}
                      externalDropFiles={externalDroppedFiles}
                      activeConversationId={activeConversationId}
                      activeMessages={displayedMessages}
                      globalVisualEnabled={globalVisualEnabled}
                      isDark={resolvedIsDark}
                      confirmedModeState={serverModeState}
                      isStreaming={Boolean(streamingMessage)}
                      onStopStreaming={() => {
                        abortControllerRef.current?.abort();
                      }}
                      seasonalEvent={seasonal.activeEvent}
                      seasonalEnabled={!seasonal.disabled}
                      onSend={(prompt, attachments) => void handleSend(prompt, attachments)}
                    />
                  }
                />
              ) : (
                <div className="max-w-[760px] mx-auto px-4 sm:px-6 pt-6 pb-12 space-y-8 sm:space-y-10">
                  {displayedMessages.map((msg, msgIndex) => {
                    let comparePrompt: string | undefined;
                    let compareHistory: Array<{ role: 'user' | 'assistant'; content: string }> | undefined;
                    if (msg.role === 'assistant') {
                      let uIdx = msgIndex - 1;
                      while (uIdx >= 0 && displayedMessages[uIdx].role !== 'user') uIdx -= 1;
                      if (uIdx >= 0) {
                        comparePrompt = displayedMessages[uIdx].content;
                        compareHistory = displayedMessages.slice(0, uIdx).map((m) => ({
                          role: m.role,
                          content: m.content,
                        }));
                      }
                    }
                    const versions = answerVersionsByMsgId[msg.id];
                    const vCount = versions ? versions.length : 1;
                    const vIdx = activeVersionIdxByMsgId[msg.id] ?? vCount - 1;
                    const isLatestAssistant =
                      msg.role === 'assistant' &&
                      msgIndex === displayedMessages.length - 1 &&
                      !streamingMessage;
                    return (
                      <MessageItem
                        key={msg.id}
                        message={msg}
                        isStreaming={streamingMessage?.id === msg.id}
                        streamingStage={streamingMessage?.id === msg.id ? streamingStage : ''}
                        streamingStages={streamingMessage?.id === msg.id ? streamingStages : []}
                        streamingStartedAtMs={
                          streamingMessage?.id === msg.id ? streamingStartedAtMs : undefined
                        }
                        voiceName={voiceName}
                        globalVisualEnabled={globalVisualEnabled}
                        isDark={resolvedIsDark}
                        onEditUserMessage={
                          msg.role === 'user' ? (id, text) => void handleEditUserMessage(id, text) : undefined
                        }
                        onRegenerateAssistant={
                          msg.role === 'assistant'
                            ? (id) => void handleRegenerateAssistant(id)
                            : undefined
                        }
                        onContinueGenerating={
                          isLatestAssistant
                            ? () =>
                                void handleSend(
                                  'Continue from exactly where your previous response stopped, without repeating any earlier text.',
                                  [],
                                  mode,
                                )
                            : undefined
                        }
                        onOpenArtifact={(artifact) => setActiveArtifact(artifact)}
                        onOpenSources={(messageId) => {
                          setActiveArtifact(null);
                          setFocusedSourcesMsgId(messageId);
                          setSourcesPanelOpen(true);
                        }}
                        followUps={
                          msg.role === 'assistant' && msgIndex === displayedMessages.length - 1
                            ? followUpsByMsgId[msg.id]
                            : undefined
                        }
                        onSelectFollowUp={(q) => void handleSend(q, [])}
                        comparePrompt={comparePrompt}
                        compareHistory={compareHistory}
                        customInstructions={customInstructions}
                        onAcceptCompareAnswer={handleAcceptCompareAnswer}
                        onForkFromMessage={(id) => void handleForkFromMessage(id)}
                        versionCount={vCount}
                        activeVersionIdx={vIdx}
                        onSwitchVersion={handleSwitchVersion}
                        feedback={feedbackByMsgId[msg.id] ?? null}
                        onFeedback={msg.role === 'assistant' ? handleFeedback : undefined}
                      />
                    );
                  })}

                  {streamError && (
                    <div
                      role="alert"
                      className="rounded-xl border border-[var(--clavion-error-border)] bg-[var(--clavion-error-bg)] px-4 py-3 text-sm text-[var(--clavion-error-ink)] flex flex-wrap items-center justify-between gap-3"
                    >
                      <span className="flex-1 min-w-[200px]">{streamError}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        {lastRetryContext && (
                          <button
                            type="button"
                            onClick={() => void streamAssistantTurn(lastRetryContext)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--clavion-error)] hover:opacity-90 text-[var(--clavion-accent-contrast)] transition-opacity whitespace-nowrap cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Retry</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setStreamError(null)}
                          className="p-1.5 rounded-lg hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                          aria-label="Dismiss error"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}

                  {memoryNotice && (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-1 py-1.5 text-xs text-[var(--clavion-ink-subtle)]">
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <Brain className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)] shrink-0" />
                        <span className="truncate">
                          {memoryNotice.kind === 'saved'
                            ? `Saved permanently for all chats: ${memoryNotice.content}`
                            : `Removed from memory: ${memoryNotice.content}`}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-3 shrink-0">
                        <button
                          type="button"
                          onClick={() => setMemoryModalOpen(true)}
                          className="text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] underline underline-offset-2 cursor-pointer"
                        >
                          Manage
                        </button>
                        {memoryNotice.kind === 'saved' && memoryNotice.id && (
                          <button
                            type="button"
                            onClick={async () => {
                              const targetId = memoryNotice.id!;
                              setMemoryNotice(null);
                              await handleDeleteMemory(targetId);
                            }}
                            className="text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] cursor-pointer"
                          >
                            Undo
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setMemoryNotice(null)}
                          className="text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] cursor-pointer"
                          aria-label="Dismiss memory notice"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    </div>
                  )}

                  {memoryConflict && (
                    <div
                      role="alert"
                      className="rounded-xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface)] px-4 py-3 flex flex-col gap-2.5"
                    >
                      <div className="flex items-start gap-2.5 text-xs text-[var(--clavion-ink-muted)]">
                        <Brain className="w-4 h-4 text-[var(--clavion-accent-ink)] shrink-0 mt-0.5" />
                        <div className="space-y-1 min-w-0">
                          <div className="font-medium text-[var(--clavion-ink)]">
                            {memoryConflict.conflict.reason}
                          </div>
                          <div>
                            <span className="text-[var(--clavion-ink-subtle)]">Old:</span>{' '}
                            <span className="line-through opacity-80">
                              {memoryConflict.conflict.existing.content}
                            </span>
                          </div>
                          <div>
                            <span className="text-[var(--clavion-ink-subtle)]">New:</span>{' '}
                            <span className="text-[var(--clavion-ink)]">{memoryConflict.content}</span>
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setMemoryConflict(null)}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-subtle)] whitespace-nowrap cursor-pointer"
                        >
                          Dismiss
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const pending = memoryConflict;
                            setMemoryConflict(null);
                            await handleAddMemory(pending.content, pending.category);
                            setMemoryNotice({ kind: 'saved', content: pending.content });
                          }}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--clavion-border)] text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)] whitespace-nowrap cursor-pointer"
                        >
                          Keep both
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const pending = memoryConflict;
                            setMemoryConflict(null);
                            await handleUpdateMemory(pending.conflict.existing.id, {
                              content: pending.content,
                              category: pending.category,
                              active: true,
                            });
                            setMemoryNotice({
                              kind: 'saved',
                              id: pending.conflict.existing.id,
                              content: pending.content,
                            });
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] whitespace-nowrap cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Update old</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {memorySuggestion && (
                    <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-2.5 text-xs text-[var(--clavion-ink-muted)]">
                        <Brain className="w-4 h-4 text-[var(--clavion-accent-ink)] shrink-0 mt-0.5" />
                        <div>
                          <span className="font-medium text-[var(--clavion-ink)]">
                            Save to permanent memory?
                          </span>{' '}
                          <span>{memorySuggestion.content}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setMemorySuggestion(null)}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-subtle)] whitespace-nowrap cursor-pointer"
                        >
                          Dismiss
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const pending = memorySuggestion;
                            setMemorySuggestion(null);
                            await handleAddMemory(pending.content, pending.category);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] whitespace-nowrap cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Save</span>
                        </button>
                      </div>
                    </div>
                  )}

                  <div ref={messagesEndRef} />
                </div>
              )}
            </main>

            <TurnJumpRail
              messages={displayedMessages}
              activeArtifactOpen={Boolean(activeArtifact)}
            />

            {quickToast && (
              <div
                role="status"
                aria-live="polite"
                style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
                className="pointer-events-none fixed bottom-24 left-1/2 -translate-x-1/2 z-50 px-3.5 py-1.5 rounded-full border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface-elevated)] text-xs font-medium text-[var(--clavion-ink)]"
              >
                {quickToast}
              </div>
            )}

            {displayedMessages.length > 0 && showScrollBottom && (
              <div className="pointer-events-none sticky bottom-2 z-20 flex justify-center -mt-11 mb-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowScrollBottom(false);
                    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
                  }}
                  aria-label="Scroll to latest message"
                  title="Jump to bottom"
                  style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
                  className="pointer-events-auto w-9 h-9 rounded-full border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface-elevated)] hover:border-[var(--clavion-accent)] text-[var(--clavion-ink)] flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
                >
                  <ArrowDown className="w-4 h-4" />
                </button>
              </div>
            )}

            {(loadingMessages || displayedMessages.length > 0) && (
              <Composer
                mode={mode}
                onModeChange={setMode}
                preferredModel={preferredModel}
                onPreferredModelChange={setPreferredModel}
                thinkingEffort={thinkingEffort}
                onThinkingEffortChange={setThinkingEffort}
                responseStyle={responseStyle}
                onResponseStyleChange={setResponseStyle}
                searchFocus={searchFocus}
                onSearchFocusChange={setSearchFocus}
                toolPreset={toolPreset}
                onToolPresetChange={setToolPreset}
                onLocationResolved={setUserLocation}
                onOpenLiveStudio={() => setLiveStudioOpen(true)}
                onOpenWorkbench={(requestedTab) => {
                  setWorkbenchInitialTab(requestedTab || 'deep_research');
                  setWorkbenchOpen(true);
                }}
                onOpenPrompts={() => setPromptLibraryOpen(true)}
                externalAppendText={externalDraft}
                externalDropFiles={externalDroppedFiles}
                activeConversationId={activeConversationId}
                activeMessages={displayedMessages}
                globalVisualEnabled={globalVisualEnabled}
                isDark={resolvedIsDark}
                confirmedModeState={serverModeState}
                isStreaming={Boolean(streamingMessage)}
                onStopStreaming={() => {
                  abortControllerRef.current?.abort();
                }}
                seasonalEvent={seasonal.activeEvent}
                seasonalEnabled={!seasonal.disabled}
                onSend={(prompt, attachments) => void handleSend(prompt, attachments)}
              />
            )}
          </div>

          {!activeArtifact && activeSourcesContext && (
            <SourcesPanel
              open={sourcesPanelOpen}
              citations={activeSourcesContext.citations}
              places={activeSourcesContext.places}
              queryLabel={activeSourcesContext.queryLabel}
              isStreaming={activeSourcesContext.isStreaming}
              onExpand={() => setSourcesPanelOpen(true)}
              onCollapse={() => setSourcesPanelOpen(false)}
            />
          )}

          {activeArtifact && (
            <Suspense fallback={null}>
              <LazyArtifactDrawer
                artifact={activeArtifact}
                onClose={() => setActiveArtifact(null)}
                onChangeContent={(updated) =>
                  setActiveArtifact((prev) => (prev ? { ...prev, content: updated } : prev))
                }
                onChangeArtifact={(updatedArtifact) => setActiveArtifact(updatedArtifact)}
                onRefineArtifact={(instruction, canvasContext) =>
                  void handleSend(instruction, [], undefined, { canvasContext })
                }
              />
            </Suspense>
          )}
        </div>
          </>
        )}
      </div>

      {shareModalOpen && (
        <Suspense fallback={null}>
          <LazyShareModal
            open={shareModalOpen}
            title={
              isTemporaryChat
                ? 'Temporary Chat'
                : activeConversation?.title || 'Clavion Conversation'
            }
            messages={displayedMessages}
            userId={user?.uid || null}
            onClose={() => setShareModalOpen(false)}
          />
        </Suspense>
      )}

      <CommandPaletteModal
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        conversations={conversations}
        messagesByConv={user ? pendingCloudMessages : localMessagesByConv}
        activeConversationId={activeConversationId}
        preferredModel={preferredModel}
        themePref={themePref}
        onNewChat={handleNewChat}
        onStartTemporaryChat={handleStartTemporaryChat}
        onSelectConversation={(id) => {
          closeAllWorkspaceViews();
          setIsTemporaryChat(false);
          setTempMessages([]);
          setActiveConversationId(id);
          setStreamError(null);
          setLastRetryContext(null);
          setMemorySuggestion(null);
        }}
        onSelectMessageMatch={(convId, messageId) => {
          closeAllWorkspaceViews();
          setIsTemporaryChat(false);
          setTempMessages([]);
          setActiveConversationId(convId);
          setPendingScrollMessageId(messageId);
          setStreamError(null);
          setLastRetryContext(null);
          setMemorySuggestion(null);
        }}
        onOpenPrompts={() => openWorkspaceView('prompts')}
        onOpenShare={displayedMessages.length > 0 ? () => setShareModalOpen(true) : undefined}
        onExportChat={
          displayedMessages.length > 0
            ? () => {
                const title = isTemporaryChat
                  ? 'temporary-chat'
                  : (activeConversation?.title || 'clavion-chat')
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, '-')
                      .slice(0, 48);
                const md = displayedMessages
                  .map((m) => `### ${m.role === 'user' ? 'You' : 'Clavion'}\n\n${m.content}`)
                  .join('\n\n---\n\n');
                const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `${title || 'clavion-chat'}.md`;
                a.click();
                URL.revokeObjectURL(url);
              }
            : undefined
        }
        seasonalDisabled={seasonal.disabled}
        onToggleSeasonalEffects={() => {
          if (seasonal.disabled) seasonal.enableEffects();
          else seasonal.disableEffects();
        }}
        onActivateAgent={(agent: CustomAgent, useStarterPrompt?: boolean) => {
          setActiveAgentId(agent.id);
          if (agent.defaultMode) setMode(agent.defaultMode);
          if (agent.defaultModel) setPreferredModel(agent.defaultModel);
          if (Array.isArray(agent.pinnedPluginIds)) {
            agent.pinnedPluginIds.forEach((pid) => pinPluginToComposer(pid));
          }
          if (useStarterPrompt && agent.starterPrompt) {
            closeAllWorkspaceViews();
            setExternalDraft({ id: Date.now(), text: agent.starterPrompt });
          }
          showToast(`${agent.emoji || '🤖'} ${agent.name} activated`);
        }}
        onOpenWorkbench={(tab) => openWorkspaceView('workbench', { workbenchTab: tab })}
        onOpenLiveStudio={() => openWorkspaceView('live')}
        onOpenProjects={() => openWorkspaceView('projects')}
        onOpenMemory={() => openWorkspaceView('memory')}
        onOpenSettings={() => openWorkspaceView('settings', { settingsTab: 'general' })}
        onSelectEngine={setPreferredModel}
        onSelectTheme={selectTheme}
      />

      <ConfirmDialog
        open={Boolean(pendingConfirm)}
        title={
          pendingConfirm?.kind === 'clear_local_history'
            ? 'Clear local chat history?'
            : 'Delete conversation?'
        }
        description={
          pendingConfirm?.kind === 'clear_local_history'
            ? 'This removes cached local conversations on this device. This action cannot be undone.'
            : `Delete "${pendingConfirm?.kind === 'delete_conv' ? pendingConfirm.title : 'this chat'}" permanently?`
        }
        confirmLabel={
          pendingConfirm?.kind === 'clear_local_history' ? 'Clear local data' : 'Delete chat'
        }
        tone="danger"
        busy={confirmBusy}
        onConfirm={handleConfirmDialogAction}
        onCancel={() => {
          if (!confirmBusy) setPendingConfirm(null);
        }}
      />

      <HelpShortcutsModal
        open={helpModalOpen}
        onClose={() => setHelpModalOpen(false)}
        onOpenSettingsTab={(tab) => {
          setSettingsInitialTab(tab);
          setSettingsModalOpen(true);
        }}
      />

      <PWAInstallButton variant="banner" />
      <OfflineIndicator />

      {cosmicCanvasOpen && (
        <Suspense fallback={null}>
          <LazyCosmicCanvas
            open={cosmicCanvasOpen}
            onClose={() => setCosmicCanvasOpen(false)}
            user={user}
            preferredModel={preferredModel}
            mode={mode}
            memories={memories}
            customInstructions={customInstructions}
            onOpenAgentWorkspace={() => {
              setCosmicCanvasOpen(false);
              openWorkspaceView('agent');
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
