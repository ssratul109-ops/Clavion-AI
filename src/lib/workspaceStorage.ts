import type {
  ArtifactItem,
  AttachmentPayload,
  CanvasContextPayload,
  ChatMessageRecord,
  ClavionEngineId,
  IntelligenceMode,
  ResponseStyle,
  SearchFocus,
  TextSizePreference,
  ThemePreference,
  ThinkingEffortOption,
} from '../types/clavion';

export interface RetryContext {
  convId: string;
  userPrompt: string;
  historyBeforeTurn: ChatMessageRecord[];
  attachments: AttachmentPayload[];
  selectedMode: IntelligenceMode;
  existingAssistantId?: string;
  isNewConversation: boolean;
  currentMessageCount: number;
  isTemporary?: boolean;
  preSyncPromise?: Promise<void>;
  canvasContext?: CanvasContextPayload;
}

export interface LocalPrefs {
  theme: ThemePreference;
  textSize?: TextSizePreference;
  defaultMode: IntelligenceMode;
  preferredModel: ClavionEngineId;
  customInstructions: string;
  memoryEnabled: boolean;
  voiceName: string;
  thinkingEffort?: ThinkingEffortOption;
  responseStyle?: ResponseStyle;
  searchFocus?: SearchFocus;
}

export const PREFS_STORAGE_KEY = 'clavion_workspace_prefs_v1';
export const THEME_EXPLICIT_STORAGE_KEY = 'clavion_theme_explicit_v1';
export const HAUNTED_DEFAULT_MIGRATED_KEY = 'clavion_studio_light_v3_migrated';
export const GUEST_CONVS_STORAGE_KEY = 'clavion_guest_conversations_v1';
export const GUEST_MSGS_STORAGE_KEY = 'clavion_guest_messages_v1';
export const GUEST_MEMS_STORAGE_KEY = 'clavion_guest_memories_v1';
export const PROJECTS_STORAGE_KEY = 'clavion_projects_v1';
export const ACTIVE_PROJECT_STORAGE_KEY = 'clavion_active_project_v1';
export const CONV_PROJECT_MAP_STORAGE_KEY = 'clavion_conv_projects_v1';
export const YOUTUBE_CLONE_STORAGE_KEY = 'clavion_youtube_clone_v1';
export const ANSWER_VERSIONS_STORAGE_KEY = 'clavion_answer_versions_v1';
export const ANSWER_VERSION_IDX_STORAGE_KEY = 'clavion_answer_version_idx_v1';
export const MESSAGE_FEEDBACK_STORAGE_KEY = 'clavion_message_feedback_v1';
export const SIDEBAR_WIDTH_STORAGE_KEY = 'clavion_sidebar_width_v1';
export const DEFAULT_SIDEBAR_WIDTH = 260;
export const MIN_SIDEBAR_WIDTH = 220;
export const MAX_SIDEBAR_WIDTH = 440;

export function clampSidebarWidth(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num <= 0) return DEFAULT_SIDEBAR_WIDTH;
  return Math.min(MAX_SIDEBAR_WIDTH, Math.max(MIN_SIDEBAR_WIDTH, Math.round(num)));
}

export function loadSidebarWidth(): number {
  try {
    const raw = window.localStorage.getItem(SIDEBAR_WIDTH_STORAGE_KEY);
    if (!raw) return DEFAULT_SIDEBAR_WIDTH;
    return clampSidebarWidth(JSON.parse(raw));
  } catch {
    return DEFAULT_SIDEBAR_WIDTH;
  }
}

export function saveSidebarWidth(width: number): void {
  try {
    window.localStorage.setItem(SIDEBAR_WIDTH_STORAGE_KEY, JSON.stringify(clampSidebarWidth(width)));
  } catch {
    // Ignore storage quota restrictions
  }
}

export const ALLOWED_CLIENT_ENGINES = new Set<ClavionEngineId>([
  'auto',
  'gemini-helium',
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash-lite',
  'gemma-4-26b-a4b-it',
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-3.7-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash',
  'gemma-4-31b-it',
]);

export const ALLOWED_THINKING_EFFORTS = new Set<ThinkingEffortOption>([
  'auto',
  'minimal',
  'low',
  'medium',
  'high',
  'xhigh',
]);

export const ALLOWED_RESPONSE_STYLES = new Set<ResponseStyle>([
  'balanced',
  'concise',
  'explanatory',
  'formal',
  'direct',
]);

export const ALLOWED_SEARCH_FOCUSES = new Set<SearchFocus>([
  'all',
  'academic',
  'code_docs',
  'news',
]);

export const MODE_LABELS: Record<IntelligenceMode, string> = {
  auto: 'Auto',
  deep_think: 'Deep Think',
  research: 'Research',
  expert: 'Expert',
  creative: 'Creative',
  study: 'Study & Learn',
};

export const ALLOWED_TEXT_SIZES = new Set<TextSizePreference>([
  'compact',
  'comfortable',
  'large',
]);

export const TEXT_SIZE_OPTIONS: Array<{
  id: TextSizePreference;
  label: string;
  hint: string;
}> = [
  { id: 'compact', label: 'Compact', hint: 'Denser workspace & messages' },
  { id: 'comfortable', label: 'Default', hint: 'Balanced readability' },
  { id: 'large', label: 'Large', hint: 'Relaxed reading scale' },
];

export const THEME_MENU_OPTIONS: Array<{
  id: ThemePreference;
  label: string;
  swatch: string;
}> = [
  { id: 'system', label: 'System', swatch: 'linear-gradient(135deg, #FFFFFF 50%, #1B1C20 50%)' },
  { id: 'light', label: 'Light', swatch: '#FFFFFF' },
  { id: 'dark', label: 'Dark', swatch: '#1B1C20' },
];

export function resolveIsDarkTheme(pref: ThemePreference, systemPrefersDark?: boolean): boolean {
  if (pref === 'dark') return true;
  if (pref === 'light') return false;
  if (typeof systemPrefersDark === 'boolean') return systemPrefersDark;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return false;
}

export function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeJsonStorage(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota restrictions
  }
}

export function formatUserFacingError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  if (!raw) return fallback;
  if (raw.startsWith('{') && raw.includes('"operationType"')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      const inner = (parsed.error || '').trim();
      if (/insufficient permissions|permission-denied/i.test(inner)) {
        return 'Cloud sync permission unavailable. Your messages remain saved locally on this device.';
      }
      if (inner) return inner;
    } catch {
      // Fall through to raw string handling
    }
  }
  return raw;
}

export function extractPrimaryCanvasArtifact(markdown: string, msgId: string): ArtifactItem | null {
  const regex = /```(html|htm|svg)[^\r\n]*\r?\n([\s\S]*?)(?:```|$)/gi;
  let best: { kind: 'html' | 'svg'; code: string } | null = null;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(markdown)) !== null) {
    const lang = match[1].toLowerCase();
    let code = match[2].trim();
    if (!match[0].endsWith('```') && lang !== 'svg') {
      const htmlEnd = code.toLowerCase().lastIndexOf('</html>');
      if (htmlEnd !== -1) {
        code = code.slice(0, htmlEnd + 7).trim();
      }
    }
    if (code.length < 120) continue;
    if (!best || code.length > best.code.length) {
      best = { kind: lang === 'svg' ? 'svg' : 'html', code };
    }
  }
  if (!best) return null;
  const titleMatch =
    best.kind === 'html' ? best.code.match(/<title[^>]*>([^<]{2,60})<\/title>/i) : null;
  return {
    id: `auto_${msgId}_${best.kind}`,
    title: titleMatch?.[1]?.trim() || (best.kind === 'svg' ? 'Vector Graphic' : 'Live App Preview'),
    kind: best.kind,
    language: best.kind,
    content: best.code,
  };
}

export function loadInitialPrefs(): LocalPrefs {
  const defaults: LocalPrefs = {
    theme: 'light',
    textSize: 'comfortable',
    defaultMode: 'auto',
    preferredModel: 'auto',
    customInstructions: '',
    memoryEnabled: true,
    voiceName: 'Kore',
    thinkingEffort: 'auto',
    responseStyle: 'balanced',
    searchFocus: 'all',
  };
  try {
    const migrated = window.localStorage.getItem(HAUNTED_DEFAULT_MIGRATED_KEY) === '1';
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!migrated) {
      window.localStorage.setItem(HAUNTED_DEFAULT_MIGRATED_KEY, '1');
      window.localStorage.removeItem(THEME_EXPLICIT_STORAGE_KEY);
    }
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<LocalPrefs>;
    const resolvedTheme: ThemePreference = !migrated
      ? 'light'
      : parsed.theme === 'light' || parsed.theme === 'dark' || parsed.theme === 'system'
        ? parsed.theme
        : 'light';
    return {
      theme: resolvedTheme,
      textSize:
        parsed.textSize && ALLOWED_TEXT_SIZES.has(parsed.textSize)
          ? parsed.textSize
          : 'comfortable',
      defaultMode:
        parsed.defaultMode && parsed.defaultMode in MODE_LABELS ? parsed.defaultMode : 'auto',
      preferredModel:
        parsed.preferredModel && ALLOWED_CLIENT_ENGINES.has(parsed.preferredModel)
          ? parsed.preferredModel
          : 'auto',
      customInstructions:
        typeof parsed.customInstructions === 'string'
          ? parsed.customInstructions.slice(0, 2000)
          : '',
      memoryEnabled: typeof parsed.memoryEnabled === 'boolean' ? parsed.memoryEnabled : true,
      voiceName: typeof parsed.voiceName === 'string' && parsed.voiceName ? parsed.voiceName : 'Kore',
      thinkingEffort:
        parsed.thinkingEffort && ALLOWED_THINKING_EFFORTS.has(parsed.thinkingEffort)
          ? parsed.thinkingEffort
          : 'auto',
      responseStyle:
        parsed.responseStyle && ALLOWED_RESPONSE_STYLES.has(parsed.responseStyle)
          ? parsed.responseStyle
          : 'balanced',
      searchFocus:
        parsed.searchFocus && ALLOWED_SEARCH_FOCUSES.has(parsed.searchFocus)
          ? parsed.searchFocus
          : 'all',
    };
  } catch {
    return defaults;
  }
}

export function saveLocalPrefs(prefs: LocalPrefs) {
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota / private mode restrictions
  }
}
