import {
  Activity,
  BarChart3,
  Bell,
  BellRing,
  Brain,
  Check,
  Database,
  Download,
  HelpCircle,
  LogIn,
  LogOut,
  Monitor,
  Palette,
  RotateCcw,
  Settings2,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserCheck,
  Volume2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import type {
  ClavionEngineId,
  ConversationRecord,
  IntelligenceMode,
  ResponseStyle,
  SearchFocus,
  TextSizePreference,
  ThemePreference,
  ThinkingEffortOption,
  VoiceCatalogItem,
} from '../types/clavion';
import { fetchVoiceCatalogCached } from '../lib/voiceCatalog';
import { PWAInstallButton } from './PWAInstallButton';
import {
  formatSeasonalTitle,
  getEventsByMonth,
  SEASONAL_EVENTS,
  type SeasonalEvent,
} from '../data/seasonalEvents';
import { SeasonalMascotSvg } from './SeasonalCompanion';
import {
  emitAppNotification,
  getBrowserNotificationPermission,
  loadNotificationPrefs,
  requestBrowserNotificationPermission,
  saveNotificationPrefs,
  type NotificationPrefs,
} from '../lib/notificationCenter';
import { CLAVION_ENGINE_CATALOG } from './ModelSelectorDropdown';
import { TEXT_SIZE_OPTIONS } from '../lib/workspaceStorage';
import {
  applyPersonaPreset,
  loadPersonalization,
  PERSONA_PROFILES,
  savePersonalization,
  type PersonalizationState,
  type UserPersonaId,
} from '../lib/personalizationStore';
import { authFetch } from '../lib/adminApi';

export type SettingsTabId =
  | 'general'
  | 'personalization'
  | 'appearance'
  | 'notifications'
  | 'voice'
  | 'data'
  | 'usage'
  | 'account';

interface QuotaStatusSnapshot {
  authenticated?: boolean;
  allowed?: boolean;
  restrictionReason?: string | null;
  quota?: {
    dailyUsed?: number;
    dailyLimit?: number;
    monthlyTokensUsed?: number;
    monthlyTokenLimit?: number;
    planId?: string;
    planName?: string;
  };
}

interface SettingsModalProps {
  open: boolean;
  initialTab?: SettingsTabId;
  onClose: () => void;
  theme: ThemePreference;
  textSize?: TextSizePreference;
  defaultMode: IntelligenceMode;
  preferredModel?: ClavionEngineId;
  thinkingEffort?: ThinkingEffortOption;
  responseStyle?: ResponseStyle;
  searchFocus?: SearchFocus;
  customInstructions: string;
  memoryEnabled: boolean;
  memoryCount?: number;
  onOpenMemory?: () => void;
  voiceName: string;
  onOpenLiveStudio?: () => void;
  globalVisualEnabled?: boolean;
  onToggleGlobalVisual?: (next: boolean) => void;
  seasonalEnabled: boolean;
  seasonalThemeId: string | null;
  autoSeasonalEvent: SeasonalEvent;
  user?: User | null;
  displayName?: string;
  signingIn?: boolean;
  onSignIn?: () => void;
  onSignOut?: () => void;
  conversations?: ConversationRecord[];
  cachedMessageCount?: number;
  projectsCount?: number;
  onExportAllChats?: (format: 'json' | 'markdown') => void;
  onRequestClearLocalHistory?: () => void;
  onOpenHelp?: () => void;
  onSave: (settings: {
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
  }) => Promise<void>;
}

const FALLBACK_VOICES: VoiceCatalogItem[] = [
  { id: 'Kore', display_name: 'Kore' },
  { id: 'Puck', display_name: 'Puck' },
  { id: 'Charon', display_name: 'Charon' },
  { id: 'Fenrir', display_name: 'Fenrir' },
  { id: 'Zephyr', display_name: 'Zephyr' },
];

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const EFFECT_LABELS: Record<SeasonalEvent['effect'], string> = {
  snowfall: 'Snowfall',
  fireworks: 'Fireworks',
  crescent_stars: 'Crescent & Stars',
  petals: 'Floating Petals',
  blossoms: 'Blossoms',
  lanterns: 'Lanterns',
  diyas: 'Golden Lights',
  rain: 'Monsoon Rain',
  leaves: 'Falling Leaves',
  fireflies: 'Fireflies',
  sparkles: 'Starlight',
};

const CATEGORIES: Array<{ id: SettingsTabId; label: string; icon: typeof Settings2 }> = [
  { id: 'general', label: 'General', icon: Settings2 },
  { id: 'personalization', label: 'Personalization', icon: SlidersHorizontal },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'voice', label: 'Voice & Speech', icon: Volume2 },
  { id: 'data', label: 'Data & Privacy', icon: Database },
  { id: 'usage', label: 'Usage', icon: BarChart3 },
  { id: 'account', label: 'Account', icon: UserCheck },
];

interface ThemeCardOption {
  id: ThemePreference;
  name: string;
  subtitle: string;
  bg: string;
  rail: string;
  surface: string;
  border: string;
  ink: string;
  muted: string;
  accent: string;
  isSplit?: boolean;
}

const THEME_PREVIEWS: ThemeCardOption[] = [
  {
    id: 'system',
    name: 'System',
    subtitle: 'Matches your OS preference automatically',
    bg: '#FFFFFF',
    rail: '#F7F7F8',
    surface: '#24252A',
    border: '#CBD5E1',
    ink: '#0D0D0D',
    muted: '#52525B',
    accent: '#2563EB',
    isSplit: true,
  },
  {
    id: 'light',
    name: 'Light',
    subtitle: 'Clean neutral studio white',
    bg: '#FFFFFF',
    rail: '#F7F7F8',
    surface: '#FFFFFF',
    border: '#E5E7EB',
    ink: '#0D0D0D',
    muted: '#52525B',
    accent: '#2563EB',
  },
  {
    id: 'dark',
    name: 'Dark',
    subtitle: 'Low-glare charcoal slate',
    bg: '#1B1C20',
    rail: '#141518',
    surface: '#24252A',
    border: '#34353C',
    ink: '#ECECEC',
    muted: '#B4B4BC',
    accent: '#3B82F6',
  },
];

export function SettingsModal({
  open,
  initialTab = 'general',
  onClose,
  theme,
  textSize = 'comfortable',
  defaultMode,
  preferredModel = 'auto',
  thinkingEffort = 'auto',
  responseStyle = 'balanced',
  searchFocus = 'all',
  customInstructions,
  memoryEnabled,
  memoryCount = 0,
  onOpenMemory,
  voiceName,
  onOpenLiveStudio,
  globalVisualEnabled = true,
  onToggleGlobalVisual,
  seasonalEnabled,
  seasonalThemeId,
  autoSeasonalEvent,
  user = null,
  displayName,
  signingIn = false,
  onSignIn,
  onSignOut,
  conversations = [],
  cachedMessageCount = 0,
  projectsCount = 0,
  onExportAllChats,
  onRequestClearLocalHistory,
  onOpenHelp,
  onSave,
}: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState<SettingsTabId>(initialTab);
  const [draftTheme, setDraftTheme] = useState<ThemePreference>(theme);
  const [draftTextSize, setDraftTextSize] = useState<TextSizePreference>(textSize);
  const [draftMode, setDraftMode] = useState<IntelligenceMode>(defaultMode);
  const [draftModel, setDraftModel] = useState<ClavionEngineId>(preferredModel);
  const [draftThinking, setDraftThinking] = useState<ThinkingEffortOption>(thinkingEffort);
  const [draftStyle, setDraftStyle] = useState<ResponseStyle>(responseStyle);
  const [draftSearchFocus, setDraftSearchFocus] = useState<SearchFocus>(searchFocus);
  const [draftDisplayName, setDraftDisplayName] = useState<string>(displayName || user?.displayName || '');
  const [draftInstructions, setDraftInstructions] = useState(customInstructions);
  const [draftMemoryEnabled, setDraftMemoryEnabled] = useState(memoryEnabled);
  const [draftVoice, setDraftVoice] = useState(voiceName);
  const [draftSeasonalEnabled, setDraftSeasonalEnabled] = useState(seasonalEnabled);
  const [draftSeasonalThemeId, setDraftSeasonalThemeId] = useState<string | null>(seasonalThemeId);
  const [draftPersonalization, setDraftPersonalization] = useState<PersonalizationState>(() =>
    loadPersonalization(),
  );
  const [draftNotifPrefs, setDraftNotifPrefs] = useState<NotificationPrefs>(() => loadNotificationPrefs());
  const [browserPermission, setBrowserPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    getBrowserNotificationPermission(),
  );
  const [selectedMonth, setSelectedMonth] = useState<number>(() => {
    const initialEv = seasonalThemeId
      ? SEASONAL_EVENTS.find((ev) => ev.id === seasonalThemeId)
      : autoSeasonalEvent;
    return initialEv?.month || autoSeasonalEvent.month || 12;
  });
  const [voices, setVoices] = useState<VoiceCatalogItem[]>(FALLBACK_VOICES);
  const [quotaLoading, setQuotaLoading] = useState(false);
  const [quotaStatus, setQuotaStatus] = useState<QuotaStatusSnapshot | null>(null);
  const [quotaError, setQuotaError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const monthGroups = useMemo(() => getEventsByMonth(), []);

  const wasOpenRef = useRef(false);
  const autoSeasonalMonth = autoSeasonalEvent.month || 12;

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!open || !justOpened) return;

    setActiveTab(initialTab);
    setDraftTheme(theme);
    setDraftTextSize(textSize);
    setDraftMode(defaultMode);
    setDraftModel(preferredModel);
    setDraftThinking(thinkingEffort);
    setDraftStyle(responseStyle);
    setDraftSearchFocus(searchFocus);
    setDraftDisplayName(displayName || user?.displayName || '');
    setDraftInstructions(customInstructions);
    setDraftMemoryEnabled(memoryEnabled);
    setDraftVoice(voiceName);
    setDraftSeasonalEnabled(seasonalEnabled);
    setDraftSeasonalThemeId(seasonalThemeId);
    setDraftPersonalization(loadPersonalization());
    setDraftNotifPrefs(loadNotificationPrefs());
    setBrowserPermission(getBrowserNotificationPermission());
    const activeEv = seasonalThemeId
      ? SEASONAL_EVENTS.find((ev) => ev.id === seasonalThemeId)
      : undefined;
    setSelectedMonth(activeEv?.month || autoSeasonalMonth);
    setSaveError(null);

    let active = true;
    void fetchVoiceCatalogCached().then((catalog) => {
      if (!active || !catalog) return;
      setVoices(catalog.voices);
      setDraftVoice((current) => {
        const matched = catalog.voices.find(
          (v) => v.id.toLowerCase() === current.toLowerCase(),
        );
        return matched ? matched.id : current;
      });
    });

    setQuotaLoading(true);
    setQuotaError(null);
    void authFetch('/api/session/quota')
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as QuotaStatusSnapshot;
      })
      .then((data) => {
        if (active) setQuotaStatus(data);
      })
      .catch(() => {
        if (active) setQuotaError('Unable to reach server quota status right now.');
      })
      .finally(() => {
        if (active) setQuotaLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    open,
    initialTab,
    theme,
    textSize,
    defaultMode,
    preferredModel,
    thinkingEffort,
    responseStyle,
    searchFocus,
    displayName,
    user?.displayName,
    customInstructions,
    memoryEnabled,
    voiceName,
    seasonalEnabled,
    seasonalThemeId,
    autoSeasonalMonth,
  ]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const activeMonthGroup =
    monthGroups.find((m) => m.month === selectedMonth) || monthGroups[monthGroups.length - 1];
  const resolvedDraftTheme =
    (draftSeasonalThemeId && SEASONAL_EVENTS.find((ev) => ev.id === draftSeasonalThemeId)) ||
    autoSeasonalEvent;

  const systemDarkNow =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;

  const handleToggleBrowserAlerts = async () => {
    const nextVal = !draftNotifPrefs.browserEnabled;
    const updated = { ...draftNotifPrefs, browserEnabled: nextVal };
    setDraftNotifPrefs(updated);
    saveNotificationPrefs(updated);
    if (nextVal) {
      const perm = await requestBrowserNotificationPermission();
      setBrowserPermission(perm);
    }
  };

  const handleRequestAndTestNotifications = async () => {
    const updated: NotificationPrefs = {
      screenEnabled: true,
      appEnabled: true,
      browserEnabled: true,
    };
    setDraftNotifPrefs(updated);
    saveNotificationPrefs(updated);
    const perm = await requestBrowserNotificationPermission();
    setBrowserPermission(perm);
    emitAppNotification({
      title: 'All Notifications Enabled',
      body: 'Silent notifications are active across Screen, App Inbox, and Browser.',
      category: 'system',
      alwaysShowBrowser: true,
    });
  };

  const handleSubmit = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      saveNotificationPrefs(draftNotifPrefs);
      savePersonalization(draftPersonalization);
      await onSave({
        theme: draftTheme,
        textSize: draftTextSize,
        defaultMode: draftMode,
        preferredModel: draftModel,
        thinkingEffort: draftThinking,
        responseStyle: draftStyle,
        searchFocus: draftSearchFocus,
        customInstructions: draftInstructions.slice(0, 2000),
        memoryEnabled: draftMemoryEnabled,
        voiceName: draftVoice,
        seasonalEnabled: draftSeasonalEnabled,
        seasonalThemeId: draftSeasonalThemeId,
        displayName: draftDisplayName.trim() ? draftDisplayName.trim().slice(0, 100) : undefined,
      });
      onClose();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to save settings right now.');
    } finally {
      setSaving(false);
    }
  };

  const activeCategoryLabel = CATEGORIES.find((c) => c.id === activeTab)?.label || 'Settings';

  return (
    <section
      className="flex-1 min-h-0 min-w-0 w-full flex flex-col bg-[var(--clavion-bg)] overflow-hidden"
      aria-labelledby="settings-modal-title"
    >
      <div className="flex-1 min-h-0 w-full flex flex-col overflow-hidden">
        {/* Top bar */}
        <div className="flex items-center justify-between px-4 sm:px-6 h-[52px] border-b border-[var(--clavion-border)] shrink-0">
          <div className="min-w-0 flex items-baseline gap-2">
            <h2
              id="settings-modal-title"
              className="text-[15px] font-semibold text-[var(--clavion-ink)] tracking-tight"
            >
              Settings
            </h2>
            <p className="text-[12px] text-[var(--clavion-ink-subtle)] sm:hidden">
              {activeCategoryLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-2.5 h-9 rounded-lg text-[13px] font-medium text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
            aria-label="Close settings"
          >
            <X className="w-4 h-4" />
            <span className="hidden sm:inline">Close</span>
          </button>
        </div>

        {/* Mobile horizontal category tabs */}
        <nav
          aria-label="Settings sections"
          className="flex sm:hidden items-center gap-1 px-3 py-2 border-b border-[var(--clavion-border)] bg-[var(--clavion-rail)]/60 overflow-x-auto no-scrollbar shrink-0"
        >
          {CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const active = activeTab === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                data-testid={`settings-tab-${cat.id}`}
                onClick={() => setActiveTab(cat.id)}
                className={`inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-lg text-[12.5px] font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                  active
                    ? 'bg-[var(--clavion-surface)] text-[var(--clavion-ink)] border border-[var(--clavion-border-strong)] shadow-xs'
                    : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{cat.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Body: Desktop Left Category Rail + Right Content Pane */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          <aside
            aria-label="Settings categories"
            className="hidden sm:flex w-[210px] shrink-0 flex-col gap-0.5 p-3 border-r border-[var(--clavion-border)] bg-[var(--clavion-rail)]/55 overflow-y-auto"
          >
            {CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const active = activeTab === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  data-testid={`settings-tab-${cat.id}`}
                  onClick={() => setActiveTab(cat.id)}
                  className={`w-full flex items-center gap-2.5 px-3 min-h-[38px] rounded-xl text-[13.5px] text-left transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[var(--clavion-surface-hover)] font-medium text-[var(--clavion-ink)]'
                      : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]/60'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{cat.label}</span>
                </button>
              );
            })}
          </aside>

          <div className="flex-1 min-w-0 overflow-y-auto px-6 sm:px-10 py-8 space-y-8">
            {activeTab === 'general' && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-[15px] font-semibold text-[var(--clavion-ink)]">General defaults</h3>
                  <p className="text-[12.5px] text-[var(--clavion-ink-muted)] mt-0.5">
                    Configure default model routing, intelligence mode, and response discipline.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="default-model-select"
                      className="block text-xs font-medium text-[var(--clavion-ink-muted)]"
                    >
                      Default AI Model
                    </label>
                    <select
                      id="default-model-select"
                      value={draftModel}
                      onChange={(e) => setDraftModel(e.target.value as ClavionEngineId)}
                      className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2.5 text-sm text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                    >
                      {CLAVION_ENGINE_CATALOG.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label} · {m.badge}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="default-mode-select"
                      className="block text-xs font-medium text-[var(--clavion-ink-muted)]"
                    >
                      Default Intelligence Mode
                    </label>
                    <select
                      id="default-mode-select"
                      value={draftMode}
                      onChange={(e) => setDraftMode(e.target.value as IntelligenceMode)}
                      className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2.5 text-sm text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                    >
                      <option value="auto">Auto</option>
                      <option value="deep_think">Deep Think</option>
                      <option value="research">Research</option>
                      <option value="expert">Expert</option>
                      <option value="creative">Creative</option>
                      <option value="study">Study &amp; Learn</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="default-thinking-select"
                      className="block text-xs font-medium text-[var(--clavion-ink-muted)]"
                    >
                      Reasoning Effort
                    </label>
                    <select
                      id="default-thinking-select"
                      value={draftThinking}
                      onChange={(e) => setDraftThinking(e.target.value as ThinkingEffortOption)}
                      className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2.5 text-sm text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                    >
                      <option value="auto">Auto</option>
                      <option value="minimal">Instant (Minimal)</option>
                      <option value="low">Light</option>
                      <option value="medium">Balanced</option>
                      <option value="high">Deep</option>
                      <option value="xhigh">Max Effort</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="default-style-select"
                      className="block text-xs font-medium text-[var(--clavion-ink-muted)]"
                    >
                      Response Style
                    </label>
                    <select
                      id="default-style-select"
                      value={draftStyle}
                      onChange={(e) => setDraftStyle(e.target.value as ResponseStyle)}
                      className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2.5 text-sm text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                    >
                      <option value="balanced">Balanced</option>
                      <option value="concise">Concise</option>
                      <option value="explanatory">Explanatory</option>
                      <option value="formal">Formal</option>
                      <option value="direct">Direct</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5 max-w-xs">
                  <label
                    htmlFor="default-search-focus"
                    className="block text-xs font-medium text-[var(--clavion-ink-muted)]"
                  >
                    Web Search Source Focus
                  </label>
                  <select
                    id="default-search-focus"
                    value={draftSearchFocus}
                    onChange={(e) => setDraftSearchFocus(e.target.value as SearchFocus)}
                    className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2.5 text-sm text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                  >
                    <option value="all">All web sources</option>
                    <option value="academic">Academic &amp; research papers</option>
                    <option value="code_docs">Code &amp; technical docs</option>
                    <option value="news">Fresh news &amp; reporting</option>
                  </select>
                </div>


              </div>
            )}

            {activeTab === 'personalization' && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-[15px] font-semibold text-[var(--clavion-ink)]">Personalization</h3>
                  <p className="text-[12.5px] text-[var(--clavion-ink-muted)] mt-0.5">
                    Tailor how Clavion addresses you, adapts to your role, and remembers context.
                  </p>
                </div>

                {user && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="profile-display-name"
                      className="block text-xs font-medium text-[var(--clavion-ink-muted)]"
                    >
                      Display Name
                    </label>
                    <input
                      id="profile-display-name"
                      type="text"
                      maxLength={100}
                      value={draftDisplayName}
                      onChange={(e) => setDraftDisplayName(e.target.value)}
                      placeholder="How Clavion addresses you"
                      className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3.5 py-2.5 text-sm text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="persona-preset-select"
                      className="block text-xs font-medium text-[var(--clavion-ink-muted)]"
                    >
                      Workspace Persona
                    </label>
                    <select
                      id="persona-preset-select"
                      value={draftPersonalization.persona}
                      onChange={(e) =>
                        setDraftPersonalization((prev) =>
                          applyPersonaPreset(prev, e.target.value as UserPersonaId),
                        )
                      }
                      className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2.5 text-sm text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                    >
                      {Object.values(PERSONA_PROFILES).map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="persona-tone-select"
                      className="block text-xs font-medium text-[var(--clavion-ink-muted)]"
                    >
                      Adaptive Tone
                    </label>
                    <select
                      id="persona-tone-select"
                      value={draftPersonalization.responseTone}
                      onChange={(e) =>
                        setDraftPersonalization((prev) => ({
                          ...prev,
                          responseTone: e.target.value as PersonalizationState['responseTone'],
                        }))
                      }
                      className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2.5 text-sm text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                    >
                      <option value="concise">Concise</option>
                      <option value="warm">Warm</option>
                      <option value="analytical">Analytical</option>
                      <option value="creative">Creative</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 py-3.5 border-y border-[var(--clavion-border)]">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-medium text-[var(--clavion-ink)]">
                      <Brain className="w-4 h-4 text-[var(--clavion-ink-muted)]" />
                      <span>Long-Term Memory</span>
                    </div>
                    <div className="text-xs text-[var(--clavion-ink-muted)] mt-0.5">
                      Include approved memories and suggest helpful facts across sessions.
                    </div>
                    {onOpenMemory && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenMemory();
                        }}
                        className="mt-2 text-xs font-medium text-[var(--clavion-accent-ink)] hover:underline cursor-pointer"
                      >
                        Manage saved memories ({memoryCount})
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={draftMemoryEnabled}
                    aria-label="Toggle long-term memory"
                    onClick={() => setDraftMemoryEnabled((prev) => !prev)}
                    className={`relative w-11 h-6 rounded-full transition-colors shrink-0 cursor-pointer ${
                      draftMemoryEnabled ? 'bg-[var(--clavion-accent)]' : 'bg-[var(--clavion-border-strong)]'
                    }`}
                  >
                    <span
                      className={`block w-4 h-4 rounded-full bg-[var(--clavion-accent-contrast)] transition-transform ${
                        draftMemoryEnabled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="custom-instructions"
                    className="block text-xs font-medium text-[var(--clavion-ink-muted)]"
                  >
                    Custom Instructions
                  </label>
                  <textarea
                    id="custom-instructions"
                    value={draftInstructions}
                    onChange={(e) => setDraftInstructions(e.target.value)}
                    maxLength={2000}
                    rows={5}
                    placeholder="Describe your preferred tone, domain expertise, formatting rules, or constraints..."
                    className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3 text-sm text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
                  />
                  <div className="text-right text-[11px] text-[var(--clavion-ink-subtle)] tabular-nums">
                    {draftInstructions.length} / 2000
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'appearance' && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-[15px] font-semibold text-[var(--clavion-ink)]">Appearance</h3>
                  <p className="text-[12.5px] text-[var(--clavion-ink-muted)] mt-0.5">
                    Switch between System, Light, and Dark modes and adjust interface text density.
                  </p>
                </div>

                <div className="space-y-2.5">
                  <label className="block text-xs font-medium text-[var(--clavion-ink-muted)]">
                    Color Theme
                  </label>
                  <div
                    className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
                    role="radiogroup"
                    aria-label="Color theme options"
                  >
                    {THEME_PREVIEWS.map((opt) => {
                      const selected = draftTheme === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          data-theme-option={opt.id}
                          onClick={() => setDraftTheme(opt.id)}
                          className={`group text-left rounded-xl p-2.5 border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] ${
                            selected
                              ? 'border-[var(--clavion-accent)] bg-[var(--clavion-accent-soft)]'
                              : 'border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-border-strong)]'
                          }`}
                        >
                          {opt.isSplit ? (
                            <div
                              className="h-14 w-full rounded-lg border overflow-hidden flex mb-2.5"
                              style={{ borderColor: opt.border }}
                              aria-hidden="true"
                            >
                              <div className="w-1/2 h-full bg-white p-1.5 flex flex-col justify-between">
                                <div className="h-1.5 w-8 rounded-xs bg-[#0D0D0D]" />
                                <div className="h-3 w-full rounded border border-[#E5E7EB] bg-[#F7F7F8]" />
                              </div>
                              <div className="w-1/2 h-full bg-[#1B1C20] p-1.5 flex flex-col justify-between border-l border-white/10">
                                <div className="h-1.5 w-8 rounded-xs bg-[#ECECEC]" />
                                <div className="h-3 w-full rounded border border-white/10 bg-[#24252A]" />
                              </div>
                            </div>
                          ) : (
                            <div
                              className="h-14 w-full rounded-lg border overflow-hidden flex mb-2.5"
                              style={{ backgroundColor: opt.bg, borderColor: opt.border }}
                              aria-hidden="true"
                            >
                              <div
                                className="w-5 h-full border-r flex flex-col gap-1 p-1"
                                style={{ backgroundColor: opt.rail, borderColor: opt.border }}
                              >
                                <div className="h-1 w-full rounded-xs" style={{ backgroundColor: opt.ink, opacity: 0.65 }} />
                                <div className="h-1 w-2.5 rounded-xs" style={{ backgroundColor: opt.muted, opacity: 0.55 }} />
                              </div>
                              <div className="flex-1 p-1.5 flex flex-col justify-between">
                                <div className="space-y-1">
                                  <div className="h-1.5 w-10 rounded-xs" style={{ backgroundColor: opt.ink }} />
                                  <div className="h-1 w-14 rounded-xs" style={{ backgroundColor: opt.muted, opacity: 0.7 }} />
                                </div>
                                <div
                                  className="h-4 w-full rounded border flex items-center justify-between px-1.5"
                                  style={{ backgroundColor: opt.surface, borderColor: opt.border }}
                                >
                                  <div className="h-1 w-7 rounded-xs" style={{ backgroundColor: opt.muted, opacity: 0.65 }} />
                                  <div className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: opt.accent }} />
                                </div>
                              </div>
                            </div>
                          )}

                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-xs font-semibold text-[var(--clavion-ink)] truncate inline-flex items-center gap-1.5">
                              {opt.id === 'system' && <Monitor className="w-3.5 h-3.5" />}
                              <span>{opt.name}</span>
                            </span>
                            {selected && (
                              <Check className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)] shrink-0" />
                            )}
                          </div>
                          <div className="text-[11px] text-[var(--clavion-ink-muted)] truncate mt-0.5">
                            {opt.id === 'system'
                              ? `Currently ${systemDarkNow ? 'Dark' : 'Light'} on your device`
                              : opt.subtitle}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2.5">
                  <label className="block text-xs font-medium text-[var(--clavion-ink-muted)]">
                    Interface Text Size
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5" role="radiogroup" aria-label="Text size options">
                    {TEXT_SIZE_OPTIONS.map((opt) => {
                      const active = draftTextSize === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          data-testid={`settings-text-size-${opt.id}`}
                          onClick={() => setDraftTextSize(opt.id)}
                          className={`text-left rounded-xl p-3 border transition-colors cursor-pointer ${
                            active
                              ? 'border-[var(--clavion-accent)] bg-[var(--clavion-accent-soft)]'
                              : 'border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-border-strong)]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[var(--clavion-ink)]">
                              {opt.label}
                            </span>
                            {active && <Check className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />}
                          </div>
                          <div className="text-[11px] text-[var(--clavion-ink-muted)] mt-0.5">
                            {opt.hint}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {onToggleGlobalVisual && (
                  <div className="flex items-center justify-between gap-4 py-3.5 border-t border-[var(--clavion-border)]">
                    <div>
                      <div className="text-sm font-medium text-[var(--clavion-ink)]">
                        Slash Command Color Syntax
                      </div>
                      <div className="text-xs text-[var(--clavion-ink-muted)] mt-0.5">
                        Subtly highlight active slash commands like /deepthink or /research in the composer.
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={globalVisualEnabled}
                      onClick={() => onToggleGlobalVisual(!globalVisualEnabled)}
                      className={`relative w-11 h-6 rounded-full transition-colors shrink-0 cursor-pointer ${
                        globalVisualEnabled ? 'bg-[var(--clavion-accent)]' : 'bg-[var(--clavion-border-strong)]'
                      }`}
                    >
                      <span
                        className={`block w-4 h-4 rounded-full bg-[var(--clavion-accent-contrast)] transition-transform ${
                          globalVisualEnabled ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                )}

                {/* Preserved Seasonal Companion & 36 Themes across 12 Months */}
                <div
                  data-testid="settings-seasonal-section"
                  className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-3.5"
                >
                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-sm font-semibold text-[var(--clavion-ink)]">
                        <Sparkles className="w-4 h-4 text-[var(--clavion-accent-ink)] shrink-0" />
                        <span>Seasonal Companion &amp; Animations</span>
                      </div>
                      <div className="text-xs text-[var(--clavion-ink-muted)] mt-0.5">
                        36 animated themes across 12 months · Snowfall, petals, rain, fireflies &amp; peeking companion.
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      data-testid="settings-seasonal-switch"
                      aria-checked={draftSeasonalEnabled}
                      aria-label="Enable seasonal animations and companion"
                      onClick={() => setDraftSeasonalEnabled((prev) => !prev)}
                      className={`relative w-11 h-6 rounded-full transition-colors shrink-0 cursor-pointer ${
                        draftSeasonalEnabled ? 'bg-[var(--clavion-accent)]' : 'bg-[var(--clavion-border-strong)]'
                      }`}
                    >
                      <span
                        className={`block w-4 h-4 rounded-full bg-[var(--clavion-accent-contrast)] transition-transform ${
                          draftSeasonalEnabled ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  {draftSeasonalEnabled && (
                    <div className="space-y-3 pt-2 border-t border-[var(--clavion-border)]">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="text-[var(--clavion-ink-muted)] truncate">
                          Active:{' '}
                          <span className="font-medium text-[var(--clavion-ink)]">
                            {formatSeasonalTitle(resolvedDraftTheme)}
                          </span>{' '}
                          <span className="text-[var(--clavion-ink-subtle)]">
                            ({draftSeasonalThemeId ? 'Manual choice' : 'Auto by calendar date'})
                          </span>
                        </div>
                        {draftSeasonalThemeId && (
                          <button
                            type="button"
                            onClick={() => {
                              setDraftSeasonalThemeId(null);
                              setSelectedMonth(autoSeasonalEvent.month);
                            }}
                            className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--clavion-accent-ink)] hover:underline cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Use auto ({autoSeasonalEvent.shortLabel})</span>
                          </button>
                        )}
                      </div>

                      <div
                        role="tablist"
                        aria-label="Select month (36 seasonal themes)"
                        className="grid grid-cols-6 sm:grid-cols-12 gap-1"
                      >
                        {SHORT_MONTHS.map((mLabel, idx) => {
                          const mNum = idx + 1;
                          const active = selectedMonth === mNum;
                          const isCurrentMonth = autoSeasonalEvent.month === mNum;
                          return (
                            <button
                              key={mLabel}
                              type="button"
                              role="tab"
                              aria-selected={active}
                              data-testid={`seasonal-month-tab-${mNum}`}
                              onClick={() => setSelectedMonth(mNum)}
                              className={`relative py-1.5 rounded-lg text-[11.5px] font-medium transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)]'
                                  : 'bg-[var(--clavion-surface-subtle)] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]'
                              }`}
                            >
                              {mLabel}
                              {isCurrentMonth && !active && (
                                <span
                                  className="absolute top-1 right-1 w-1 h-1 rounded-full bg-[var(--clavion-accent)]"
                                  aria-hidden="true"
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        {activeMonthGroup.events.map((ev) => {
                          const isSelected = resolvedDraftTheme.id === ev.id;
                          return (
                            <button
                              key={ev.id}
                              type="button"
                              data-testid={`seasonal-theme-card-${ev.id}`}
                              onClick={() => {
                                setDraftSeasonalEnabled(true);
                                setDraftSeasonalThemeId(ev.id === autoSeasonalEvent.id ? null : ev.id);
                              }}
                              className={`group text-left rounded-xl p-2.5 border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] ${
                                isSelected
                                  ? 'border-[var(--clavion-accent)] bg-[var(--clavion-accent-soft)]'
                                  : 'border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] hover:border-[var(--clavion-border-strong)]'
                              }`}
                            >
                              <div
                                className="h-14 w-full rounded-lg border border-black/5 dark:border-white/10 flex items-end justify-center overflow-hidden mb-2 relative"
                                style={{
                                  background: `linear-gradient(180deg, ${ev.accent}1a 0%, ${ev.accentSecondary}10 100%)`,
                                }}
                              >
                                <div className="clavion-pet-breathe pb-0.5">
                                  <SeasonalMascotSvg
                                    mascot={ev.mascot}
                                    accent={ev.accent}
                                    accentSecondary={ev.accentSecondary}
                                    className="w-11 h-10"
                                  />
                                </div>
                                {isSelected && (
                                  <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] flex items-center justify-center">
                                    <Check className="w-2.5 h-2.5" />
                                  </span>
                                )}
                              </div>
                              <div className="text-xs font-semibold text-[var(--clavion-ink)] truncate">
                                {ev.shortLabel}
                              </div>
                              <div className="text-[11px] text-[var(--clavion-ink-muted)] truncate mt-0.5">
                                {ev.mascotLabel} · {EFFECT_LABELS[ev.effect]}
                              </div>
                              <div className="text-[10.5px] text-[var(--clavion-ink-subtle)] truncate mt-0.5">
                                {ev.dateLabel}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'notifications' && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-[15px] font-semibold text-[var(--clavion-ink)]">
                    Silent Notifications
                  </h3>
                  <p className="text-[12.5px] text-[var(--clavion-ink-muted)] mt-0.5">
                    Visual alerts across Screen, App Inbox, and Browser OS — always silent with zero sound effects.
                  </p>
                </div>

                <div
                  data-testid="settings-notifications-section"
                  className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-sm font-semibold text-[var(--clavion-ink)]">
                        <Bell className="w-4 h-4 text-[var(--clavion-accent-ink)] shrink-0" />
                        <span>Channel controls (Screen · App · Browser)</span>
                      </div>
                      <div className="text-xs text-[var(--clavion-ink-muted)] mt-0.5">
                        Get notified when long replies, research tasks, or scheduled digests complete.
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid="settings-notifications-test-btn"
                      onClick={() => void handleRequestAndTestNotifications()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] text-xs font-medium shrink-0 transition-colors cursor-pointer"
                    >
                      <BellRing className="w-3.5 h-3.5" />
                      <span>{browserPermission === 'granted' ? 'Test Alerts' : 'Activate All'}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-[var(--clavion-border)]">
                    <button
                      type="button"
                      role="switch"
                      data-testid="notif-switch-screen"
                      aria-checked={draftNotifPrefs.screenEnabled}
                      onClick={() => {
                        const next = { ...draftNotifPrefs, screenEnabled: !draftNotifPrefs.screenEnabled };
                        setDraftNotifPrefs(next);
                        saveNotificationPrefs(next);
                      }}
                      className={`text-left rounded-xl p-3 border transition-colors cursor-pointer ${
                        draftNotifPrefs.screenEnabled
                          ? 'border-[var(--clavion-accent)] bg-[var(--clavion-accent-soft)]'
                          : 'border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--clavion-ink)]">Screen</span>
                        <span
                          className={`w-2 h-2 rounded-full ${
                            draftNotifPrefs.screenEnabled ? 'bg-[var(--clavion-accent)]' : 'bg-[var(--clavion-border-strong)]'
                          }`}
                        />
                      </div>
                      <div className="text-[11px] text-[var(--clavion-ink-muted)] mt-0.5">
                        On-screen banner cards
                      </div>
                    </button>

                    <button
                      type="button"
                      role="switch"
                      data-testid="notif-switch-app"
                      aria-checked={draftNotifPrefs.appEnabled}
                      onClick={() => {
                        const next = { ...draftNotifPrefs, appEnabled: !draftNotifPrefs.appEnabled };
                        setDraftNotifPrefs(next);
                        saveNotificationPrefs(next);
                      }}
                      className={`text-left rounded-xl p-3 border transition-colors cursor-pointer ${
                        draftNotifPrefs.appEnabled
                          ? 'border-[var(--clavion-accent)] bg-[var(--clavion-accent-soft)]'
                          : 'border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--clavion-ink)]">App Inbox</span>
                        <span
                          className={`w-2 h-2 rounded-full ${
                            draftNotifPrefs.appEnabled ? 'bg-[var(--clavion-accent)]' : 'bg-[var(--clavion-border-strong)]'
                          }`}
                        />
                      </div>
                      <div className="text-[11px] text-[var(--clavion-ink-muted)] mt-0.5">
                        Header bell history
                      </div>
                    </button>

                    <button
                      type="button"
                      role="switch"
                      data-testid="notif-switch-browser"
                      aria-checked={draftNotifPrefs.browserEnabled && browserPermission !== 'denied'}
                      onClick={() => void handleToggleBrowserAlerts()}
                      className={`text-left rounded-xl p-3 border transition-colors cursor-pointer ${
                        draftNotifPrefs.browserEnabled && browserPermission !== 'denied'
                          ? 'border-[var(--clavion-accent)] bg-[var(--clavion-accent-soft)]'
                          : 'border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--clavion-ink)]">Browser / OS</span>
                        <span
                          className={`w-2 h-2 rounded-full ${
                            draftNotifPrefs.browserEnabled && browserPermission === 'granted'
                              ? 'bg-emerald-500'
                              : draftNotifPrefs.browserEnabled
                                ? 'bg-[var(--clavion-accent)]'
                                : 'bg-[var(--clavion-border-strong)]'
                          }`}
                        />
                      </div>
                      <div className="text-[11px] text-[var(--clavion-ink-muted)] mt-0.5">
                        {browserPermission === 'granted'
                          ? 'System permission granted'
                          : browserPermission === 'denied'
                            ? 'Blocked in site settings'
                            : 'Click to grant permission'}
                      </div>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'voice' && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-[15px] font-semibold text-[var(--clavion-ink)]">Voice &amp; Speech</h3>
                  <p className="text-[12.5px] text-[var(--clavion-ink-muted)] mt-0.5">
                    Select the voice used for Read-Aloud playback and Live Voice Mode conversations.
                  </p>
                </div>

                <div className="space-y-1.5 max-w-md">
                  <label
                    htmlFor="voice-select"
                    className="block text-xs font-medium text-[var(--clavion-ink-muted)]"
                  >
                    Read-Aloud &amp; Live Voice ({voices.length} available)
                  </label>
                  <select
                    id="voice-select"
                    value={draftVoice}
                    onChange={(e) => setDraftVoice(e.target.value)}
                    className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2.5 text-sm text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                  >
                    {voices.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.display_name}
                        {v.gender ? ` · ${v.gender}` : ''}
                        {v.accent ? ` (${v.accent})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {onOpenLiveStudio && (
                  <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium text-[var(--clavion-ink)]">
                        Interactive Voice Mode
                      </div>
                      <div className="text-xs text-[var(--clavion-ink-muted)] mt-0.5">
                        Start a live spoken conversation with real-time transcription and transcript saving.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenLiveStudio();
                      }}
                      className="px-3.5 min-h-[38px] rounded-xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface-subtle)] hover:bg-[var(--clavion-surface-hover)] text-xs font-medium text-[var(--clavion-ink)] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Open Voice Mode
                    </button>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'data' && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-[15px] font-semibold text-[var(--clavion-ink)]">
                    Data &amp; Privacy Controls
                  </h3>
                  <p className="text-[12.5px] text-[var(--clavion-ink-muted)] mt-0.5">
                    Export your workspace conversations or clear cached local history from this browser.
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium text-[var(--clavion-ink)]">
                        Export Conversations
                      </div>
                      <div className="text-xs text-[var(--clavion-ink-muted)] mt-0.5">
                        Download your {conversations.length} conversations as portable JSON or Markdown.
                      </div>
                    </div>
                    {onExportAllChats && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onExportAllChats('json')}
                          className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-xl border border-[var(--clavion-border-strong)] hover:bg-[var(--clavion-surface-hover)] text-xs font-medium text-[var(--clavion-ink)] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Export JSON</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onExportAllChats('markdown')}
                          className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-xl border border-[var(--clavion-border-strong)] hover:bg-[var(--clavion-surface-hover)] text-xs font-medium text-[var(--clavion-ink)] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Export .md</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {onRequestClearLocalHistory && (
                  <div className="rounded-xl border border-[var(--clavion-error-border)] bg-[var(--clavion-error-bg)]/45 p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium text-[var(--clavion-ink)]">
                        Clear Local Browser History
                      </div>
                      <div className="text-xs text-[var(--clavion-ink-muted)] mt-0.5">
                        Removes locally stored conversations and offline cache from this device.
                        {user ? ' Cloud-synced Firebase threads remain intact until deleted individually.' : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onRequestClearLocalHistory();
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 min-h-[36px] rounded-xl bg-[var(--clavion-error)] hover:opacity-90 text-xs font-medium text-white transition-opacity cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear local data</span>
                    </button>
                  </div>
                )}

                <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-subtle)]/50 p-4 flex items-start gap-3">
                  <ShieldAlert className="w-4 h-4 text-[var(--clavion-ink-muted)] shrink-0 mt-0.5" />
                  <div className="text-xs text-[var(--clavion-ink-muted)] leading-relaxed">
                    <span className="font-medium text-[var(--clavion-ink)]">Cloud &amp; Temporary Chat notice:</span>{' '}
                    Temporary chats never write to sidebar history, Firestore, or long-term memory. Full server-side
                    one-click Firebase account deletion is not exposed yet; individual chats and memories can be
                    deleted directly inside the workspace.
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'usage' && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-[15px] font-semibold text-[var(--clavion-ink)]">
                    Usage &amp; Workspace Metrics
                  </h3>
                  <p className="text-[12.5px] text-[var(--clavion-ink-muted)] mt-0.5">
                    Real-time session quota status reported by the backend alongside your workspace counts.
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3.5">
                    <div className="text-[11.5px] text-[var(--clavion-ink-subtle)]">Saved Chats</div>
                    <div className="mt-1 text-xl font-semibold text-[var(--clavion-ink)] tabular-nums">
                      {conversations.length}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3.5">
                    <div className="text-[11.5px] text-[var(--clavion-ink-subtle)]">Cached Messages</div>
                    <div className="mt-1 text-xl font-semibold text-[var(--clavion-ink)] tabular-nums">
                      {cachedMessageCount}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3.5">
                    <div className="text-[11.5px] text-[var(--clavion-ink-subtle)]">Active Memories</div>
                    <div className="mt-1 text-xl font-semibold text-[var(--clavion-ink)] tabular-nums">
                      {memoryCount}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3.5">
                    <div className="text-[11.5px] text-[var(--clavion-ink-subtle)]">Projects</div>
                    <div className="mt-1 text-xl font-semibold text-[var(--clavion-ink)] tabular-nums">
                      {projectsCount}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-sm font-medium text-[var(--clavion-ink)]">
                      <Activity className="w-4 h-4 text-[var(--clavion-accent-ink)]" />
                      <span>Backend Quota Status</span>
                    </span>
                    <span className="text-[11.5px] text-[var(--clavion-ink-subtle)]">
                      {quotaLoading ? 'Checking…' : quotaStatus?.allowed ? 'Active' : quotaError ? 'Unavailable' : 'Checked'}
                    </span>
                  </div>

                  {quotaError ? (
                    <p className="text-xs text-[var(--clavion-ink-muted)]">{quotaError}</p>
                  ) : quotaStatus?.quota ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="p-2.5 rounded-lg bg-[var(--clavion-surface-subtle)]/70">
                        <div className="text-[var(--clavion-ink-subtle)]">Tier</div>
                        <div className="font-medium text-[var(--clavion-ink)] mt-0.5">
                          {quotaStatus.quota.planName || quotaStatus.quota.planId || 'Standard'}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-[var(--clavion-surface-subtle)]/70">
                        <div className="text-[var(--clavion-ink-subtle)]">Daily requests</div>
                        <div className="font-medium text-[var(--clavion-ink)] mt-0.5 tabular-nums">
                          {quotaStatus.quota.dailyUsed ?? 0} / {quotaStatus.quota.dailyLimit ?? 'Unlimited'}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-[var(--clavion-ink-muted)]">
                      {quotaStatus?.authenticated
                        ? quotaStatus.restrictionReason || 'Workspace session verified cleanly with standard rate limits.'
                        : 'Sign in with Google to view cloud-tracked usage quotas.'}
                    </p>
                  )}

                  <div className="pt-2 border-t border-[var(--clavion-border)] text-[11.5px] text-[var(--clavion-ink-subtle)]">
                    Self-serve subscription billing &amp; plan upgrades are not currently enabled in this workspace.
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'account' && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-[15px] font-semibold text-[var(--clavion-ink)]">Account</h3>
                  <p className="text-[12.5px] text-[var(--clavion-ink-muted)] mt-0.5">
                    Authentication status, cross-device Firebase sync, and installed app options.
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    {user?.photoURL ? (
                      <img
                        src={user.photoURL}
                        alt={user.displayName || 'User avatar'}
                        referrerPolicy="no-referrer"
                        className="w-11 h-11 rounded-full object-cover ring-1 ring-[var(--clavion-border-strong)] shrink-0"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-full bg-[var(--clavion-surface-hover)] text-[var(--clavion-ink)] flex items-center justify-center text-sm font-semibold shrink-0">
                        {(user?.displayName || user?.email || 'C').charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--clavion-ink)] truncate">
                        {user ? user.displayName || 'Clavion User' : 'Local Guest Session'}
                      </div>
                      <div className="text-xs text-[var(--clavion-ink-muted)] truncate">
                        {user
                          ? `${user.email || 'Signed in'}${user.emailVerified ? ' · Verified' : ''}`
                          : 'Stored locally in this browser only'}
                      </div>
                    </div>
                  </div>

                  {user
                    ? onSignOut && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onSignOut();
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-xl border border-[var(--clavion-border-strong)] hover:bg-[var(--clavion-surface-hover)] text-xs font-medium text-[var(--clavion-ink)] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>Sign out</span>
                        </button>
                      )
                    : onSignIn && (
                        <button
                          type="button"
                          disabled={signingIn}
                          onClick={() => {
                            onClose();
                            onSignIn();
                          }}
                          className="inline-flex items-center gap-1.5 px-4 min-h-[38px] rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-xs font-medium text-[var(--clavion-accent-contrast)] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <LogIn className="w-3.5 h-3.5" />
                          <span>{signingIn ? 'Signing in…' : 'Sign in with Google'}</span>
                        </button>
                      )}
                </div>

                <PWAInstallButton variant="settings" />

                {onOpenHelp && (
                  <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium text-[var(--clavion-ink)]">
                        Help &amp; Keyboard Shortcuts
                      </div>
                      <div className="text-xs text-[var(--clavion-ink-muted)] mt-0.5">
                        Review workspace shortcuts, temporary chat privacy, and storage behavior.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenHelp();
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 min-h-[36px] rounded-xl border border-[var(--clavion-border-strong)] hover:bg-[var(--clavion-surface-hover)] text-xs font-medium text-[var(--clavion-ink)] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                      <span>Open help</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {saveError && (
              <div className="rounded-xl border border-[var(--clavion-error-border)] bg-[var(--clavion-error-bg)] px-3.5 py-2.5 text-xs text-[var(--clavion-error-ink)]">
                {saveError}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-[var(--clavion-border)] bg-[var(--clavion-rail)]/60 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 min-h-[38px] rounded-xl text-sm font-medium text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-subtle)] whitespace-nowrap transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={saving}
            data-testid="settings-save-btn"
            className="px-4 min-h-[38px] rounded-xl text-sm font-medium bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] disabled:opacity-60 whitespace-nowrap transition-colors cursor-pointer"
          >
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </div>
    </section>
  );
}
