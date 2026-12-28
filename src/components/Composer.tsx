import {
  ArrowUp,
  AudioLines,
  Bookmark,
  Brain,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Cpu,
  ExternalLink,
  Feather,
  FileText,
  Filter,
  Gauge,
  Globe,
  GraduationCap,
  Layers,
  LayoutGrid,
  Loader2,
  MapPin,
  MessageSquare,
  Mic,
  Paperclip,
  Plug,
  Plus,
  Radio,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Square,
  Terminal,
  Upload,
  Video,
  Volume2,
  Wand2,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import type {
  AttachmentPayload,
  ClavionEngineId,
  IntelligenceMode,
  ResponseStyle,
  SearchFocus,
  ThinkingEffortOption,
  ToolPreset,
} from '../types/clavion';
import { authFetch } from '../lib/adminApi';
import { extractDocxText, extractXlsxText } from '../lib/documentParser';
import {
  COUNCIL_DOMAINS,
  findTrailingSlashQuery,
  getAdaptiveCommandColor,
  getCommandMetadata,
  getEnabledCommands,
  hexToSoftTint,
  tokenizeMessageForHighlight,
} from '../lib/commandRegistry';
import {
  deriveHistoryModeState,
  formatActiveModeLabel,
  type ModeSyncPayload,
  type PersistedModeSnapshot,
  type RoleCommandId,
} from '../lib/persistentMode';
import { ALL_CLAVION_PLUGINS } from '../data/freePlugins';
import { resolvePluginActionMeta } from '../data/pluginLinks';
import {
  COMPOSER_PLUGINS_UPDATED_EVENT,
  PLUGINS_UPDATED_EVENT,
  loadComposerPluginIds,
  loadEnabledPluginIds,
  pinPluginToComposer,
  unpinPluginFromComposer,
} from '../lib/pluginStore';
import {
  AGENTS_UPDATED_EVENT,
  getActiveCustomAgent,
  setActiveAgentId,
  type CustomAgent,
} from '../lib/agentStore';
import { PluginBrandLogo } from './PluginBrandLogo';
import type { LabTab } from './WorkbenchModal';
import type { SeasonalEvent } from '../data/seasonalEvents';
import { CLAVION_ENGINE_CATALOG } from '../lib/models';
import { ActionButtonSeasonalCharm, ComposerSeasonalDecor } from './SeasonalCompanion';

interface EngineOption {
  id: ClavionEngineId;
  label: string;
  shortLabel: string;
  badge: string;
  hint: string;
}

const ENGINE_OPTIONS: EngineOption[] = CLAVION_ENGINE_CATALOG.map((item) => ({
  id: item.id,
  label: item.label,
  shortLabel: item.shortLabel,
  badge: item.badge,
  hint: item.description,
}));

interface ModeOption {
  id: IntelligenceMode;
  label: string;
  hint: string;
  icon: typeof Compass;
}

const MODE_OPTIONS: ModeOption[] = [
  { id: 'auto', label: 'Auto', hint: 'Adapts automatically to each question (Alt+M)', icon: Compass },
  { id: 'deep_think', label: 'Deep Think', hint: 'Extra step-by-step reasoning and verification', icon: Brain },
  { id: 'research', label: 'Research', hint: 'Searches the web and attaches verified sources', icon: Search },
  { id: 'expert', label: 'Expert', hint: 'Principal-level depth for code, math, and strategy', icon: Layers },
  { id: 'study', label: 'Study & Learn', hint: 'Socratic step-by-step tutoring & active recall', icon: GraduationCap },
  { id: 'creative', label: 'Creative', hint: 'Warm, natural, human-sounding writing', icon: Feather },
];

const THINKING_EFFORT_OPTIONS: Array<{
  id: ThinkingEffortOption;
  label: string;
  shortLabel: string;
  hint: string;
}> = [
  { id: 'auto', label: 'Auto', shortLabel: 'Auto', hint: 'Engine-matched reasoning depth' },
  { id: 'minimal', label: 'Instant', shortLabel: 'Instant', hint: 'Minimal thinking latency for fast chat' },
  { id: 'low', label: 'Light', shortLabel: 'Light', hint: 'Quick reasoning pass' },
  { id: 'medium', label: 'Balanced', shortLabel: 'Balanced', hint: 'Steady analytical thinking' },
  { id: 'high', label: 'Deep', shortLabel: 'Deep', hint: 'Multi-step critique and verification' },
  { id: 'xhigh', label: 'Max', shortLabel: 'Max effort', hint: 'Maximum thinking budget for hard problems' },
];

const RESPONSE_STYLE_OPTIONS: Array<{
  id: ResponseStyle;
  label: string;
  hint: string;
}> = [
  { id: 'balanced', label: 'Balanced', hint: 'Natural adaptive clarity and depth' },
  { id: 'concise', label: 'Concise', hint: 'Crisp points & tight prose, zero filler' },
  { id: 'explanatory', label: 'Explanatory', hint: 'Guided examples & first-principles "why"' },
  { id: 'formal', label: 'Formal', hint: 'Executive, academic, or technical memo tone' },
  { id: 'direct', label: 'Direct', hint: 'Answer immediately on line 1, no framing' },
];

const SEARCH_FOCUS_OPTIONS: Array<{
  id: SearchFocus;
  label: string;
  shortLabel: string;
  hint: string;
}> = [
  { id: 'all', label: 'All web', shortLabel: 'All web', hint: 'Broad verified web grounding' },
  { id: 'academic', label: 'Academic', shortLabel: 'Academic', hint: 'Papers, journals, Crossref & arXiv' },
  { id: 'code_docs', label: 'Code & Docs', shortLabel: 'Docs', hint: 'Official APIs, GitHub, MDN & RFCs' },
  { id: 'news', label: 'News', shortLabel: 'News', hint: 'Primary reporting & fresh timelines' },
];

const TOOL_OPTIONS: Array<{
  id: ToolPreset;
  label: string;
  shortLabel: string;
  hint: string;
  icon: typeof Globe;
}> = [
  {
    id: 'auto',
    label: 'Auto',
    shortLabel: 'Tools',
    hint: 'Pick helpful tools only when needed',
    icon: SlidersHorizontal,
  },
  {
    id: 'search',
    label: 'Web Search',
    shortLabel: 'Web',
    hint: 'Ground answers with Google Search',
    icon: Globe,
  },
  {
    id: 'python',
    label: 'Code Runner',
    shortLabel: 'Python',
    hint: 'Run quick Python math or code checks',
    icon: Terminal,
  },
  {
    id: 'maps',
    label: 'Google Maps',
    shortLabel: 'Maps',
    hint: 'Places, routes, and local details',
    icon: MapPin,
  },
];

interface SlashCommandOption {
  cmd: string;
  label: string;
  hint: string;
  mode?: IntelligenceMode;
  tool?: ToolPreset;
  template: string;
  color?: string;
  lightColor?: string;
  darkColor?: string;
  category?: string;
  activation?: string;
  aliases?: string[];
}

const REGISTRY_MODE_HINTS: Record<string, { mode?: IntelligenceMode; tool?: ToolPreset }> = {
  godmode: { mode: 'deep_think' },
  normal: { mode: 'auto' },
  council: { mode: 'deep_think' },
  research: { mode: 'research', tool: 'search' },
  factcheck: { mode: 'research', tool: 'search' },
  crosscheck: { mode: 'research', tool: 'search' },
  expert: { mode: 'expert' },
  review: { mode: 'expert' },
  plan: { mode: 'expert' },
  autopilot: { mode: 'expert' },
  strategist: { mode: 'deep_think' },
  debate: { mode: 'deep_think' },
  deepthink: { mode: 'deep_think' },
  decision: { mode: 'deep_think' },
  metacognition: { mode: 'deep_think' },
  redteam: { mode: 'deep_think' },
  firstprinciples: { mode: 'deep_think' },
  simulation: { mode: 'deep_think' },
  blindspot: { mode: 'deep_think' },
  rootcause: { mode: 'deep_think' },
  'pre-mortem': { mode: 'deep_think' },
  evolution: { mode: 'deep_think' },
  whatif: { mode: 'deep_think' },
  autopsy: { mode: 'deep_think' },
};

const BUILTIN_TOOL_SHORTCUTS: SlashCommandOption[] = [
  {
    cmd: '/factory',
    label: '1-Click Media Factory',
    hint: 'Turn 1 topic into research, script, video, SRT & MP3 voiceover',
    template: '__OPEN_AUTOPILOT__',
    category: 'tool',
  },
  {
    cmd: '/frontier',
    label: 'Smart Assistant',
    hint: 'Open step-by-step chat with web search, code checks, and notes',
    template: '__OPEN_FRONTIER__',
    category: 'tool',
  },
  {
    cmd: '/audit',
    label: 'Code & Security Review',
    hint: 'Check your code for bugs, security risks, and weak spots',
    mode: 'expert',
    template: 'Perform a principal-engineer code, security, and failure-mode audit on:\n\n',
    category: 'tool',
  },
  {
    cmd: '/webapp',
    label: 'Interactive Web App',
    hint: 'Build a live HTML/CSS/JS app right in Canvas',
    mode: 'expert',
    template: 'Build a complete interactive web app in one HTML file for: ',
    category: 'tool',
  },
  {
    cmd: '/3d',
    label: '3D Scene',
    hint: 'Create an interactive 3D scene you can rotate and zoom',
    mode: 'expert',
    template:
      'Build an interactive 3D WebGL scene using Three.js (import * as THREE from "three" and OrbitControls from "three/addons/controls/OrbitControls.js") in one HTML file for: ',
    category: 'tool',
  },
  {
    cmd: '/deep',
    label: 'Think Deeper',
    hint: 'Take extra time to reason through a tricky question',
    mode: 'deep_think',
    template: '',
    category: 'tool',
  },
  {
    cmd: '/python',
    label: 'Code Runner',
    hint: 'Run Python to calculate, test, or double-check results',
    mode: 'auto',
    tool: 'python',
    template: '',
    category: 'tool',
  },
  {
    cmd: '/write',
    label: 'Natural Writing',
    hint: 'Write warmly and clearly without stiff clichés',
    mode: 'creative',
    template: '',
    category: 'tool',
  },
  {
    cmd: '/youtube',
    label: 'YouTube Helper',
    hint: 'Study a channel, brainstorm video ideas, scripts, and titles',
    template: '__OPEN_YOUTUBE__',
    category: 'tool',
  },
  {
    cmd: '/video',
    label: 'Video Editor',
    hint: 'Put together clips, images, voiceover, and smooth transitions',
    template: '__OPEN_VIDEO_EDITOR__',
    category: 'tool',
  },
  {
    cmd: '/skills',
    label: '500 Master Skills',
    hint: 'Browse and draft from 500 specialist skills across 20 domains',
    template: '__OPEN_SKILLS__',
    category: 'tool',
  },
  {
    cmd: '/plugins',
    label: 'Skills & Plugins',
    hint: 'Browse 500 master skills and built-in tools for video, books, code, 3D & files',
    template: '__OPEN_PLUGINS__',
    category: 'tool',
  },
  {
    cmd: '/tts',
    label: 'Voice Studio (MP3)',
    hint: 'Turn any script into natural speech with 2,000+ voices',
    template: '__OPEN_TTS__',
    category: 'tool',
  },
  {
    cmd: '/bangla',
    label: 'বাংলা মোড',
    hint: 'Respond naturally in fluent Bengali (বাংলা)',
    mode: 'auto',
    template: 'বাংলায় স্পষ্ট ও সুন্দরভাবে উত্তর দাও: ',
    category: 'tool',
  },
  {
    cmd: '/hack',
    label: 'Ethical Hacking Lab',
    hint: 'Learn ethical hacking visually with interactive terminal & network demos',
    mode: 'expert',
    template: 'আমাকে ভিজ্যুয়াল ও ইন্টারেক্টিভ সিমুলেটরসহ এথিক্যাল হ্যাকিং শেখাও: ',
    category: 'tool',
  },
  {
    cmd: '/cyber',
    label: 'Cybersecurity Guide',
    hint: 'Visual walkthrough of common security risks and how to stay safe',
    mode: 'expert',
    template: 'Teach me cybersecurity & penetration testing visually with interactive Canvas lab: ',
    category: 'tool',
  },
  {
    cmd: '/proof',
    label: 'Rigorous Math & Logic Proof',
    hint: 'Solve step by step with formal proof and counterexample check',
    mode: 'deep_think',
    template: 'Provide a complete, rigorous step-by-step proof (and check edge cases) for: ',
    category: 'tool',
  },
  {
    cmd: '/verify',
    label: 'Fact-Check & Confidence Audit',
    hint: 'Separate facts from opinions, cite sources, and state confidence %',
    mode: 'research',
    tool: 'search',
    template: 'Fact-check this carefully. Separate verified facts from assumptions, cite sources, and give confidence levels: ',
    category: 'tool',
  },
  {
    cmd: '/compare',
    label: 'Trade-Off & Option Matrix',
    hint: 'Compare options honestly with pros, cons, and a clear recommendation',
    mode: 'deep_think',
    template: 'Compare these options honestly in a structured trade-off table, including when NOT to pick each option: ',
    category: 'tool',
  },
  {
    cmd: '/eli5',
    label: 'Explain Simply',
    hint: 'Plain everyday language with one memorable real-life analogy',
    mode: 'auto',
    template: 'Explain this simply in plain everyday language with one clear real-life analogy: ',
    category: 'tool',
  },
  {
    cmd: '/summarize',
    label: 'Executive Summary',
    hint: 'Distill long notes into key facts, decisions, and action items',
    mode: 'auto',
    template: 'Summarize the following into key takeaways, open questions, and exact next actions:\n\n',
    category: 'tool',
  },
  {
    cmd: '/intellect',
    label: 'Creative Help',
    hint: 'Tackle any goal thoughtfully from scratch with fresh ideas',
    mode: 'expert',
    template: 'তোমার নিজস্ব মেধা ও ক্রিয়েটিভিটি কাজে লাগিয়ে এই কাজটি সম্পূর্ণ নিখুঁতভাবে করে দাও: ',
    category: 'tool',
  },
];

function buildSlashCommands(): SlashCommandOption[] {
  const registryItems: SlashCommandOption[] = [];
  for (const meta of getEnabledCommands()) {
    const preset = REGISTRY_MODE_HINTS[meta.command_id];
    const isExactAction = meta.command_id === 'normal';
    registryItems.push({
      cmd: meta.command_name,
      label: meta.label,
      hint: meta.description,
      mode: preset?.mode,
      tool: preset?.tool,
      template: isExactAction ? meta.command_name : `${meta.command_name} `,
      color: meta.accent_color,
      lightColor: meta.light_theme_color,
      darkColor: meta.dark_theme_color,
      category: meta.category,
      activation: meta.activation_behavior,
      aliases: meta.aliases,
    });

    if (meta.command_id === 'council') {
      for (const domain of COUNCIL_DOMAINS) {
        const cap = `${domain.charAt(0).toUpperCase()}${domain.slice(1)}`;
        registryItems.push({
          cmd: `/council ${domain}`,
          label: `Council · ${cap}`,
          hint: `6-perspective evaluation focused on ${domain}`,
          mode: 'deep_think',
          template: `/council ${domain} `,
          color: meta.accent_color,
          lightColor: meta.light_theme_color,
          darkColor: meta.dark_theme_color,
          category: 'council',
          activation: 'overlay',
        });
      }
    }

    if (meta.command_id === 'modeui') {
      const actions: Array<{ id: string; label: string; hint: string }> = [
        { id: 'on', label: 'Mode Visuals ON', hint: 'Enable global colors & highlighting for all modes' },
        { id: 'off', label: 'Mode Visuals OFF', hint: 'Monochrome UI (active modes keep working)' },
        { id: 'preview', label: 'Mode Visuals Preview', hint: 'Show all registered commands & assigned colors inline' },
        { id: 'reset', label: 'Mode Visuals Reset', hint: 'Restore default global visual system (ON)' },
      ];
      for (const act of actions) {
        registryItems.push({
          cmd: `/modeui ${act.id}`,
          label: act.label,
          hint: act.hint,
          template: `/modeui ${act.id}`,
          color: meta.accent_color,
          lightColor: meta.light_theme_color,
          darkColor: meta.dark_theme_color,
          category: 'system',
          activation: 'global_ui',
        });
      }
    }
  }

  return [...registryItems, ...BUILTIN_TOOL_SHORTCUTS];
}

const TEXT_EXTENSIONS = new Set([
  'txt',
  'md',
  'markdown',
  'csv',
  'json',
  'ts',
  'tsx',
  'js',
  'jsx',
  'py',
  'go',
  'rs',
  'java',
  'c',
  'cpp',
  'h',
  'css',
  'html',
  'xml',
  'yaml',
  'yml',
  'sql',
  'sh',
  'log',
]);

const IMAGE_EXT_TO_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  jfif: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
  heic: 'image/heic',
  heif: 'image/heif',
  tif: 'image/tiff',
  tiff: 'image/tiff',
};

const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_TOTAL_BINARY_BYTES = 250 * 1024 * 1024;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function inferImageMimeType(file: File): string {
  const rawMime = file.type?.toLowerCase().trim() || '';
  if (rawMime.startsWith('image/')) return rawMime;
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (ext === 'svg') return 'image/svg+xml';
  if (IMAGE_EXT_TO_MIME[ext]) return IMAGE_EXT_TO_MIME[ext];
  return '';
}

function mimeToExtension(mimeType: string): string {
  const clean = mimeType.toLowerCase().split(';')[0].trim();
  if (clean === 'image/jpeg') return 'jpg';
  if (clean === 'image/svg+xml') return 'svg';
  if (clean.startsWith('image/')) return clean.slice(6).replace(/[^a-z0-9]/g, '') || 'png';
  return 'png';
}

function extractClipboardFiles(clipboardData: DataTransfer | null): File[] {
  if (!clipboardData) return [];
  const collected: File[] = [];
  const seenKeys = new Set<string>();
  const stamp = Date.now();

  const pushNormalized = (file: File, index: number) => {
    const inferredMime = file.type || inferImageMimeType(file) || 'application/octet-stream';
    const rawName = (file.name || '').trim();
    const isGenericPasted =
      !rawName ||
      /^image(\.[a-z0-9]+)?$/i.test(rawName) ||
      /^blob(\.[a-z0-9]+)?$/i.test(rawName);
    const ext = mimeToExtension(inferredMime);
    const finalName = isGenericPasted
      ? `pasted-image-${stamp}${index > 0 ? `-${index + 1}` : ''}.${ext}`
      : rawName;

    const dedupeKey = `${rawName}:${file.size}:${inferredMime}`;
    if (seenKeys.has(dedupeKey) && !isGenericPasted) return;
    seenKeys.add(dedupeKey);

    const normalizedFile =
      finalName !== file.name || inferredMime !== file.type
        ? new File([file], finalName, { type: inferredMime, lastModified: file.lastModified || stamp })
        : file;
    collected.push(normalizedFile);
  };

  if (clipboardData.items && clipboardData.items.length > 0) {
    let idx = 0;
    for (const item of Array.from(clipboardData.items)) {
      if (item.kind === 'file') {
        const file = item.getAsFile();
        if (file) {
          pushNormalized(file, idx);
          idx += 1;
        }
      }
    }
  }

  if (collected.length === 0 && clipboardData.files && clipboardData.files.length > 0) {
    Array.from(clipboardData.files).forEach((file, idx) => pushNormalized(file, idx));
  }

  return collected;
}

function renderAttachmentIcon(att: AttachmentPayload) {
  if (att.previewUrl) {
    return (
      <img
        src={att.previewUrl}
        alt={att.name}
        referrerPolicy="no-referrer"
        className="w-6 h-6 rounded-md object-cover shrink-0"
      />
    );
  }
  const ext = att.name.split('.').pop()?.toLowerCase() || '';
  const mime = att.mimeType?.toLowerCase() || '';
  if (mime.startsWith('audio/') || ['mp3', 'wav', 'aac', 'm4a', 'ogg', 'flac'].includes(ext)) {
    return <Volume2 className="w-4 h-4 text-emerald-500 shrink-0" />;
  }
  if (mime.startsWith('video/') || ['mp4', 'webm', 'mov', 'mkv', 'avi'].includes(ext)) {
    return <Video className="w-4 h-4 text-purple-500 shrink-0" />;
  }
  if (mime === 'application/pdf' || ext === 'pdf') {
    return <FileText className="w-4 h-4 text-rose-500 shrink-0" />;
  }
  return <FileText className="w-4 h-4 text-[var(--clavion-ink-muted)] shrink-0" />;
}

interface ComposerProps {
  mode: IntelligenceMode;
  onModeChange: (mode: IntelligenceMode) => void;
  preferredModel?: ClavionEngineId;
  onPreferredModelChange?: (engine: ClavionEngineId) => void;
  thinkingEffort?: ThinkingEffortOption;
  onThinkingEffortChange?: (effort: ThinkingEffortOption) => void;
  responseStyle?: ResponseStyle;
  onResponseStyleChange?: (style: ResponseStyle) => void;
  searchFocus?: SearchFocus;
  onSearchFocusChange?: (focus: SearchFocus) => void;
  toolPreset: ToolPreset;
  onToolPresetChange: (preset: ToolPreset) => void;
  onLocationResolved?: (loc: { latitude: number; longitude: number } | undefined) => void;
  onOpenLiveStudio: () => void;
  onOpenWorkbench: (tab?: LabTab) => void;
  onOpenPrompts?: () => void;
  externalAppendText?: { id: number; text: string } | null;
  externalDropFiles?: { id: number; files: File[] } | null;
  activeConversationId?: string | null;
  activeMessages?: Array<{ role: 'user' | 'assistant'; content: string }>;
  globalVisualEnabled?: boolean;
  isDark?: boolean;
  confirmedModeState?: ModeSyncPayload | null;
  isStreaming: boolean;
  onStopStreaming: () => void;
  onSend: (prompt: string, attachments: AttachmentPayload[]) => void;
  centeredHome?: boolean;
  seasonalEvent?: SeasonalEvent;
  seasonalEnabled?: boolean;
}

async function readFileAsAttachment(file: File): Promise<AttachmentPayload> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const inferredImageMime = inferImageMimeType(file);
  const effectiveMime = file.type || inferredImageMime || 'application/octet-stream';
  const isSvg = effectiveMime === 'image/svg+xml' || ext === 'svg';
  const isPdf = effectiveMime === 'application/pdf' || ext === 'pdf';
  const isDocx =
    ext === 'docx' ||
    effectiveMime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const isXlsx =
    ext === 'xlsx' ||
    effectiveMime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const isText =
    effectiveMime.startsWith('text/') ||
    effectiveMime === 'application/json' ||
    isSvg ||
    TEXT_EXTENSIONS.has(ext);

  if (isDocx) {
    const textContent = await extractDocxText(file);
    return {
      name: file.name,
      mimeType: 'text/markdown',
      size: file.size,
      textContent,
    };
  }

  if (isXlsx) {
    const textContent = await extractXlsxText(file);
    return {
      name: file.name,
      mimeType: 'text/markdown',
      size: file.size,
      textContent,
    };
  }

  if (isText && !isPdf) {
    const textContent = await file.text();
    return {
      name: file.name,
      mimeType: effectiveMime || 'text/plain',
      size: file.size,
      textContent: textContent.slice(0, 50000),
      previewUrl: isSvg
        ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(textContent.slice(0, 120000))}`
        : undefined,
    };
  }

  // Support any file format (Images, Audio MP3/WAV, Video MP4/WebM, PDFs, Documents, Code)
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
  const base64 = rawDataUrl.split(',')[1] || '';
  const isRasterImage = Boolean(inferredImageMime && !isSvg);
  const previewUrl = isRasterImage
    ? rawDataUrl.startsWith('data:image/')
      ? rawDataUrl
      : `data:${inferredImageMime};base64,${base64}`
    : undefined;

  return {
    name: file.name,
    mimeType: isRasterImage ? inferredImageMime : effectiveMime,
    size: file.size,
    dataBase64: base64,
    previewUrl,
  };
}

export function Composer({
  mode,
  onModeChange,
  preferredModel = 'auto',
  onPreferredModelChange,
  thinkingEffort = 'auto',
  onThinkingEffortChange,
  responseStyle = 'balanced',
  onResponseStyleChange,
  searchFocus = 'all',
  onSearchFocusChange,
  toolPreset,
  onToolPresetChange,
  onLocationResolved,
  onOpenLiveStudio,
  onOpenWorkbench,
  onOpenPrompts,
  externalAppendText,
  externalDropFiles,
  activeConversationId,
  activeMessages,
  globalVisualEnabled = true,
  isDark = true,
  confirmedModeState,
  isStreaming,
  onStopStreaming,
  onSend,
  centeredHome = false,
  seasonalEvent,
  seasonalEnabled = false,
}: ComposerProps) {
  const draftStorageKey = `clavion_composer_draft_${activeConversationId || 'new'}`;
  const [text, setText] = useState(() => {
    if (typeof window === 'undefined') return '';
    try {
      return window.sessionStorage.getItem(draftStorageKey) || '';
    } catch {
      return '';
    }
  });
  const [attachments, setAttachments] = useState<AttachmentPayload[]>([]);
  const [attachError, setAttachError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [lightboxAtt, setLightboxAtt] = useState<AttachmentPayload | null>(null);

  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [plusSection, setPlusSection] = useState<
    'main' | 'mode' | 'effort' | 'style' | 'tools' | 'model' | 'plugins'
  >('main');
  const [engineMenuOpen, setEngineMenuOpen] = useState(false);
  const [openPluginPopoverId, setOpenPluginPopoverId] = useState<string | null>(null);
  const [enabledPluginIds, setEnabledPluginIds] = useState<string[]>(() => loadEnabledPluginIds());
  const [pinnedPluginIds, setPinnedPluginIds] = useState<string[]>(() => loadComposerPluginIds());
  const [activeAgent, setActiveAgent] = useState<CustomAgent | null>(() => getActiveCustomAgent());
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 639px)').matches : false,
  );
  const plusMenuRef = useRef<HTMLDivElement | null>(null);
  const engineMenuRef = useRef<HTMLDivElement | null>(null);
  const pluginBarRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 639px)');
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (!mobileSheetOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileSheetOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileSheetOpen]);

  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [enhancing, setEnhancing] = useState(false);
  const [enhancedUndoText, setEnhancedUndoText] = useState<string | null>(null);
  const [slashIndex, setSlashIndex] = useState(0);
  const [slashDismissed, setSlashDismissed] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const highlightBackdropRef = useRef<HTMLDivElement | null>(null);
  const slashOptionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const lastAppendIdRef = useRef<number>(0);
  const lastDropIdRef = useRef<number>(0);
  const unmountedRef = useRef(false);
  const processFilesRef = useRef<(files: FileList | File[] | null | undefined) => Promise<void>>(
    async () => {},
  );

  useEffect(() => {
    if (externalDropFiles && externalDropFiles.id !== lastDropIdRef.current) {
      lastDropIdRef.current = externalDropFiles.id;
      void processFilesRef.current(externalDropFiles.files);
      textareaRef.current?.focus();
    }
  }, [externalDropFiles]);

  const persistentModeState: PersistedModeSnapshot = useMemo(() => {
    if (
      confirmedModeState &&
      !confirmedModeState.error &&
      (!confirmedModeState.conversation_id ||
        !activeConversationId ||
        confirmedModeState.conversation_id === activeConversationId)
    ) {
      const secondaryRole = (confirmedModeState.active_secondary_modes[0] ||
        'normal') as RoleCommandId;
      return {
        godmodeActive: confirmedModeState.active_primary_mode === 'godmode',
        role: secondaryRole,
        ...(secondaryRole === 'council' && confirmedModeState.active_domain
          ? { domain: confirmedModeState.active_domain }
          : {}),
      };
    }

    const storageKey = activeConversationId
      ? `clavion_thread_mode:${activeConversationId}`
      : null;

    if (activeMessages && activeMessages.length > 0) {
      return deriveHistoryModeState(activeMessages);
    }

    if (storageKey) {
      try {
        const raw = window.localStorage.getItem(storageKey);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<PersistedModeSnapshot>;
          if (typeof parsed.godmodeActive === 'boolean' && typeof parsed.role === 'string') {
            return {
              godmodeActive: parsed.godmodeActive,
              role: parsed.role as PersistedModeSnapshot['role'],
              ...(parsed.domain ? { domain: parsed.domain } : {}),
            };
          }
        }
      } catch {
        // ignore storage errors
      }
    }

    return { godmodeActive: false, role: 'normal' };
  }, [activeConversationId, activeMessages, confirmedModeState]);

  useEffect(() => {
    if (!activeConversationId) return;
    if (!confirmedModeState && (!activeMessages || activeMessages.length === 0)) return;
    try {
      const storageKey = `clavion_thread_mode:${activeConversationId}`;
      if (!persistentModeState.godmodeActive && persistentModeState.role === 'normal') {
        window.localStorage.removeItem(storageKey);
      } else {
        window.localStorage.setItem(storageKey, JSON.stringify(persistentModeState));
      }
    } catch {
      // ignore storage errors
    }
  }, [activeConversationId, activeMessages, confirmedModeState, persistentModeState]);

  const activeModeLabel = formatActiveModeLabel(persistentModeState);
  const activeRoleMeta =
    persistentModeState.role !== 'normal'
      ? getCommandMetadata(persistentModeState.role)
      : undefined;
  const godmodeMeta = getCommandMetadata('godmode');

  const slashCommands = useMemo(() => buildSlashCommands(), []);
  const trailingSlash = useMemo(() => {
    if (isStreaming || transcribing) return null;
    return findTrailingSlashQuery(text);
  }, [isStreaming, text, transcribing]);

  const filteredSlashCommands = useMemo(() => {
    if (!trailingSlash) return [];
    const q = trailingSlash.query.toLowerCase();
    return slashCommands.filter((c) => {
      if (trailingSlash.prefix && (c.category === 'tool' || c.category === 'system')) {
        return false;
      }
      return (
        c.cmd.toLowerCase().startsWith(q) ||
        (c.aliases?.some((a) => a.toLowerCase().startsWith(q)) ?? false)
      );
    });
  }, [slashCommands, trailingSlash]);
  const slashMenuOpen = Boolean(trailingSlash) && !slashDismissed && filteredSlashCommands.length > 0;

  useEffect(() => {
    if (!slashMenuOpen) return;
    const target = slashOptionRefs.current[slashIndex];
    target?.scrollIntoView({ block: 'nearest' });
  }, [slashIndex, slashMenuOpen]);

  const highlightSegments = useMemo(
    () => (globalVisualEnabled && text.includes('/') ? tokenizeMessageForHighlight(text) : []),
    [globalVisualEnabled, text],
  );
  const hasCommandToken = highlightSegments.some((s) => s.type === 'command');

  const applySlashCommand = (item: SlashCommandOption) => {
    if (item.template === '__OPEN_AUTOPILOT__') {
      setText('');
      setSlashDismissed(false);
      setSlashIndex(0);
      onOpenWorkbench('autopilot');
      return;
    }
    if (item.template === '__OPEN_FRONTIER__') {
      setText('');
      setSlashDismissed(false);
      setSlashIndex(0);
      onOpenWorkbench('frontier');
      return;
    }
    if (item.template === '__OPEN_TTS__') {
      setText('');
      setSlashDismissed(false);
      setSlashIndex(0);
      onOpenWorkbench('tts');
      return;
    }
    if (item.template === '__OPEN_YOUTUBE__') {
      setText('');
      setSlashDismissed(false);
      setSlashIndex(0);
      onOpenWorkbench('youtube');
      return;
    }
    if (item.template === '__OPEN_SKILLS__') {
      setText('');
      setSlashDismissed(false);
      setSlashIndex(0);
      onOpenWorkbench('plugins');
      window.setTimeout(() => window.dispatchEvent(new Event('clavion:open-skills-tab')), 40);
      return;
    }
    if (item.template === '__OPEN_PLUGINS__') {
      setText('');
      setSlashDismissed(false);
      setSlashIndex(0);
      onOpenWorkbench('plugins');
      return;
    }
    if (item.template === '__OPEN_VIDEO_EDITOR__') {
      setText('');
      setSlashDismissed(false);
      setSlashIndex(0);
      onOpenWorkbench('video_editor');
      return;
    }
    if (item.mode) onModeChange(item.mode);
    if (item.tool) onToolPresetChange(item.tool);
    const nextText = trailingSlash?.prefix
      ? `${trailingSlash.prefix}${item.template}`
      : item.template;
    setText(nextText);
    setSlashDismissed(false);
    setSlashIndex(0);
    textareaRef.current?.focus();
  };

  const handleEnhancePrompt = async () => {
    const trimmed = text.trim();
    if (trimmed.length < 8 || enhancing || isStreaming) return;
    setEnhancing(true);
    setAttachError(null);
    const previousText = text;
    try {
      const res = await authFetch('/api/prompt/enhance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: trimmed, mode }),
      });
      const data = (await res.json().catch(() => ({}))) as { enhancedPrompt?: string; error?: string };
      if (!res.ok || !data.enhancedPrompt) {
        throw new Error(data.error || 'Unable to enhance prompt.');
      }
      setEnhancedUndoText(previousText);
      setText(data.enhancedPrompt);
      textareaRef.current?.focus();
    } catch (err) {
      setAttachError(err instanceof Error ? err.message : 'Unable to enhance prompt.');
    } finally {
      setEnhancing(false);
    }
  };

  useEffect(() => {
    if (externalAppendText && externalAppendText.id !== lastAppendIdRef.current) {
      lastAppendIdRef.current = externalAppendText.id;
      if (externalAppendText.text) {
        setText((prev) =>
          prev ? `${prev.trimEnd()} ${externalAppendText.text}` : externalAppendText.text,
        );
      }
      window.requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (!el) return;
        el.focus();
        const len = el.value.length;
        el.setSelectionRange(len, len);
      });
    }
  }, [externalAppendText]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const saved = window.sessionStorage.getItem(draftStorageKey) || '';
      setText(saved);
    } catch {
      // Ignore storage errors
    }
  }, [draftStorageKey]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      if (text) {
        window.sessionStorage.setItem(draftStorageKey, text);
      } else {
        window.sessionStorage.removeItem(draftStorageKey);
      }
    } catch {
      // Ignore storage errors
    }
  }, [draftStorageKey, text]);

  useEffect(() => {
    if (!centeredHome || typeof window === 'undefined') return;
    if (window.innerWidth < 1024) return;
    const raf = window.requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [centeredHome]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
    if (highlightBackdropRef.current) {
      highlightBackdropRef.current.scrollTop = el.scrollTop;
    }
  }, [text]);

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.onstop = () => {
          mediaRecorderRef.current?.stream?.getTracks().forEach((track) => track.stop());
        };
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore recorder stop errors on unmount
        }
      }
    };
  }, []);

  useEffect(() => {
    const syncPlugins = () => {
      setEnabledPluginIds(loadEnabledPluginIds());
      setPinnedPluginIds(loadComposerPluginIds());
    };
    const onFocusRequest = () => {
      window.requestAnimationFrame(() => {
        textareaRef.current?.focus();
      });
    };
    const onDraftRequest = (e: Event) => {
      const custom = e as CustomEvent<{ text?: string }>;
      const draft = custom.detail?.text;
      if (typeof draft === 'string' && draft.length > 0) {
        setText(draft);
        window.requestAnimationFrame(() => {
          const el = textareaRef.current;
          if (!el) return;
          el.focus();
          el.setSelectionRange(el.value.length, el.value.length);
        });
      }
    };
    const syncAgent = () => setActiveAgent(getActiveCustomAgent());
    window.addEventListener(PLUGINS_UPDATED_EVENT, syncPlugins);
    window.addEventListener(COMPOSER_PLUGINS_UPDATED_EVENT, syncPlugins);
    window.addEventListener(AGENTS_UPDATED_EVENT, syncAgent);
    window.addEventListener('storage', syncPlugins);
    window.addEventListener('storage', syncAgent);
    window.addEventListener('clavion:focus-composer', onFocusRequest);
    window.addEventListener('clavion:draft-prompt', onDraftRequest as EventListener);
    return () => {
      window.removeEventListener(PLUGINS_UPDATED_EVENT, syncPlugins);
      window.removeEventListener(COMPOSER_PLUGINS_UPDATED_EVENT, syncPlugins);
      window.removeEventListener(AGENTS_UPDATED_EVENT, syncAgent);
      window.removeEventListener('storage', syncPlugins);
      window.removeEventListener('storage', syncAgent);
      window.removeEventListener('clavion:focus-composer', onFocusRequest);
      window.removeEventListener('clavion:draft-prompt', onDraftRequest as EventListener);
    };
  }, []);

  const pinnedPlugins = useMemo(() => {
    const byId = new Map(ALL_CLAVION_PLUGINS.map((p) => [p.id, p]));
    return pinnedPluginIds
      .map((id) => byId.get(id))
      .filter((p): p is NonNullable<typeof p> => Boolean(p));
  }, [pinnedPluginIds]);

  const pickerPlugins = useMemo(() => {
    const enabledSet = new Set(enabledPluginIds);
    const pinnedSet = new Set(pinnedPluginIds);
    const eco = ALL_CLAVION_PLUGINS.filter(
      (p) => p.sourceGroup === 'ecosystem' && enabledSet.has(p.id),
    );
    const priorityIds = ['eco_canva', 'eco_google_drive', 'eco_gmail', 'eco_google_calendar', 'eco_figma', 'eco_github', 'eco_notion'];
    const byId = new Map(ALL_CLAVION_PLUGINS.map((p) => [p.id, p]));
    const recommended = priorityIds
      .map((id) => byId.get(id))
      .filter((p): p is NonNullable<typeof p> => Boolean(p && !enabledSet.has(p.id)));
    return {
      enabledEco: eco.sort((a, b) => Number(pinnedSet.has(b.id)) - Number(pinnedSet.has(a.id))),
      recommended: recommended.slice(0, 5),
      pinnedSet,
    };
  }, [enabledPluginIds, pinnedPluginIds]);

  const applyPluginPromptToComposer = (pluginId: string, prompt: string) => {
    pinPluginToComposer(pluginId);
    setOpenPluginPopoverId(null);
    setPlusMenuOpen(false);
    setPlusSection('main');
    setText(prompt);
    window.requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    });
  };

  useEffect(() => {
    if (!plusMenuOpen && !openPluginPopoverId && !engineMenuOpen) {
      return;
    }
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (plusMenuRef.current && !plusMenuRef.current.contains(target)) {
        setPlusMenuOpen(false);
        setPlusSection('main');
      }
      if (engineMenuRef.current && !engineMenuRef.current.contains(target)) {
        setEngineMenuOpen(false);
      }
      if (pluginBarRef.current && !pluginBarRef.current.contains(target)) {
        setOpenPluginPopoverId(null);
      }
    };
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPlusMenuOpen(false);
        setPlusSection('main');
        setEngineMenuOpen(false);
        setOpenPluginPopoverId(null);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [plusMenuOpen, openPluginPopoverId, engineMenuOpen]);

  const handleSelectTool = (next: ToolPreset) => {
    onToolPresetChange(next);
    setPlusMenuOpen(false);
    setPlusSection('main');
    if (next === 'maps' && 'geolocation' in navigator && onLocationResolved) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          onLocationResolved({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
          });
        },
        () => {
          onLocationResolved(undefined);
        },
        { enableHighAccuracy: false, timeout: 4000, maximumAge: 300_000 },
      );
    }
  };

  useEffect(() => {
    const onCycleModeShortcut = (e: globalThis.KeyboardEvent) => {
      if (e.altKey && !e.metaKey && !e.ctrlKey && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        const currentIndex = MODE_OPTIONS.findIndex((o) => o.id === mode);
        const nextIndex = (currentIndex + 1) % MODE_OPTIONS.length;
        onModeChange(MODE_OPTIONS[nextIndex].id);
      }
    };
    window.addEventListener('keydown', onCycleModeShortcut);
    return () => window.removeEventListener('keydown', onCycleModeShortcut);
  }, [mode, onModeChange]);

  useEffect(() => {
    if (!lightboxAtt) return;
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxAtt(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxAtt]);

  useEffect(() => {
    const onWindowPaste = (e: globalThis.ClipboardEvent) => {
      if (e.defaultPrevented) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        target !== textareaRef.current &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      const pastedFiles = extractClipboardFiles(e.clipboardData);
      if (pastedFiles.length > 0) {
        e.preventDefault();
        void processFilesRef.current(pastedFiles);
        textareaRef.current?.focus();
      }
    };
    window.addEventListener('paste', onWindowPaste);
    return () => window.removeEventListener('paste', onWindowPaste);
  }, []);

  const processFiles = async (fileList: FileList | File[] | null | undefined) => {
    if (!fileList || fileList.length === 0) return;
    setAttachError(null);
    const allIncoming = Array.isArray(fileList) ? fileList : Array.from(fileList);
    const incomingFiles = allIncoming.slice(0, 50);

    const added: AttachmentPayload[] = [];
    for (const file of incomingFiles) {
      if (file.size > MAX_FILE_BYTES) {
        setAttachError(`${file.name} exceeds the 25 MB file limit.`);
        continue;
      }
      try {
        const parsed = await readFileAsAttachment(file);
        added.push(parsed);
      } catch (err) {
        setAttachError(err instanceof Error ? err.message : 'Unable to attach file.');
      }
    }
    if (added.length === 0 || unmountedRef.current) return;

    let pendingError: string | null = null;
    setAttachments((prev) => {
      if (prev.length >= 50) {
        pendingError = 'Maximum 50 attachments per message.';
        return prev;
      }
      let runningBinaryBytes = prev.reduce(
        (sum, att) => sum + (att.dataBase64 ? att.size : 0),
        0,
      );
      const accepted: AttachmentPayload[] = [];
      let truncatedByCount = allIncoming.length > 50 - prev.length;
      let truncatedByBytes = false;

      for (const att of added) {
        if (prev.length + accepted.length >= 50) {
          truncatedByCount = true;
          break;
        }
        if (att.dataBase64) {
          if (runningBinaryBytes + att.size > MAX_TOTAL_BINARY_BYTES) {
            truncatedByBytes = true;
            continue;
          }
          runningBinaryBytes += att.size;
        }
        accepted.push(att);
      }

      if (truncatedByBytes) {
        pendingError = 'Total binary attachments exceed 250 MB limit for one message.';
      } else if (truncatedByCount) {
        pendingError = 'Maximum 50 attachments per message.';
      }
      return accepted.length > 0 ? [...prev, ...accepted] : prev;
    });
    queueMicrotask(() => {
      if (pendingError && !unmountedRef.current) {
        setAttachError(pendingError);
      }
    });
  };
  processFilesRef.current = processFiles;

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    void processFiles(e.target.files);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    void processFiles(e.dataTransfer?.files);
  };

  const handlePaste = (e: ClipboardEvent<HTMLElement>) => {
    const pastedFiles = extractClipboardFiles(e.clipboardData);
    if (pastedFiles.length > 0) {
      e.preventDefault();
      e.stopPropagation();
      void processFiles(pastedFiles);
      return;
    }

    // Fallback: if clipboard contains HTML <img src="data:image/..."> (some browsers/apps)
    const html = e.clipboardData?.getData('text/html') || '';
    const dataImgMatch = html.match(/<img[^>]+src=["'](data:image\/[^"']+)["']/i);
    if (dataImgMatch && dataImgMatch[1]) {
      const dataUrl = dataImgMatch[1];
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx > 0) {
        e.preventDefault();
        e.stopPropagation();
        const header = dataUrl.slice(5, commaIdx);
        const mimeType = header.split(';')[0] || 'image/png';
        const base64 = dataUrl.slice(commaIdx + 1);
        try {
          const bin = window.atob(base64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
          const ext = mimeToExtension(mimeType);
          const file = new File([bytes], `pasted-image-${Date.now()}.${ext}`, { type: mimeType });
          void processFiles([file]);
        } catch {
          // Ignore malformed inline image HTML and allow default paste
        }
      }
    }
  };

  const handleSubmit = () => {
    if (isStreaming || transcribing) return;
    const trimmed = text.trim();
    if (!trimmed && attachments.length === 0) return;
    const finalPrompt = trimmed || 'Analyze the attached file(s) thoroughly.';
    onSend(finalPrompt, attachments);
    setText('');
    try {
      window.sessionStorage.removeItem(draftStorageKey);
    } catch {
      // Ignore storage errors
    }
    setEnhancedUndoText(null);
    setAttachments([]);
    setAttachError(null);
  };

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) {
      return;
    }
    if (slashMenuOpen) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashIndex((i) => (i + 1) % filteredSlashCommands.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashIndex((i) => (i - 1 + filteredSlashCommands.length) % filteredSlashCommands.length);
        return;
      }
      if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) {
        e.preventDefault();
        const chosen = filteredSlashCommands[slashIndex] || filteredSlashCommands[0];
        if (chosen) applySlashCommand(chosen);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setSlashDismissed(true);
        return;
      }
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    } else if (e.key === 'Escape' && attachError) {
      setAttachError(null);
    }
  };

  const startRecording = async () => {
    setAttachError(null);
    let stream: MediaStream | null = null;
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
        setAttachError('Voice recording is not supported in this browser.');
        return;
      }
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime =
        ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((candidate) => {
          try {
            return MediaRecorder.isTypeSupported(candidate);
          } catch {
            return false;
          }
        }) || '';
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);
      const effectiveMime = (recorder.mimeType || preferredMime || 'audio/webm').split(';')[0];
      const activeStream = stream;
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        activeStream.getTracks().forEach((track) => track.stop());
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        if (unmountedRef.current) return;
        setRecording(false);
        setRecordSeconds(0);

        const blob = new Blob(chunksRef.current, { type: effectiveMime });
        if (blob.size < 200) return;
        setTranscribing(true);
        try {
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => reject(new Error('Failed to encode audio.'));
            reader.readAsDataURL(blob);
          });
          const audioBase64 = dataUrl.split(',')[1] || '';
          const res = await authFetch('/api/audio/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64, mimeType: effectiveMime }),
          });
          const payload = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
          if (!res.ok) {
            throw new Error(payload.error || 'Transcription failed.');
          }
          if (payload.text && !unmountedRef.current) {
            setText((prev) => (prev ? `${prev.trimEnd()} ${payload.text}` : payload.text || ''));
            textareaRef.current?.focus();
          }
        } catch (err) {
          if (!unmountedRef.current) {
            setAttachError(err instanceof Error ? err.message : 'Voice transcription failed.');
          }
        } finally {
          if (!unmountedRef.current) {
            setTranscribing(false);
          }
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      stream?.getTracks().forEach((track) => track.stop());
      setAttachError('Microphone access was denied or is unavailable.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const activeEngineObj =
    ENGINE_OPTIONS.find((e) => e.id === preferredModel) || ENGINE_OPTIONS[0];
  const activeModeObj = MODE_OPTIONS.find((m) => m.id === mode) || MODE_OPTIONS[0];
  const ActiveModeIcon = activeModeObj.icon;
  const activeEffortObj =
    THINKING_EFFORT_OPTIONS.find((e) => e.id === thinkingEffort) || THINKING_EFFORT_OPTIONS[0];
  const activeStyleObj =
    RESPONSE_STYLE_OPTIONS.find((s) => s.id === responseStyle) || RESPONSE_STYLE_OPTIONS[0];
  const activeSearchFocusObj =
    SEARCH_FOCUS_OPTIONS.find((f) => f.id === searchFocus) || SEARCH_FOCUS_OPTIONS[0];
  const activeToolObj = TOOL_OPTIONS.find((t) => t.id === toolPreset) || TOOL_OPTIONS[0];
  const ActiveToolIcon = activeToolObj.icon;

  const hasCustomSelection =
    mode !== 'auto' ||
    toolPreset !== 'auto' ||
    preferredModel !== 'auto' ||
    thinkingEffort !== 'auto' ||
    responseStyle !== 'balanced' ||
    searchFocus !== 'all';
  const mobileActiveLabel =
    toolPreset !== 'auto'
      ? activeToolObj.shortLabel
      : mode !== 'auto'
        ? activeModeObj.label
        : thinkingEffort !== 'auto'
          ? activeEffortObj.shortLabel
          : responseStyle !== 'balanced'
            ? activeStyleObj.label
            : searchFocus !== 'all'
              ? activeSearchFocusObj.shortLabel
              : preferredModel !== 'auto'
                ? activeEngineObj.shortLabel
                : null;
  const mobileActiveCount =
    (mode !== 'auto' ? 1 : 0) +
    (toolPreset !== 'auto' ? 1 : 0) +
    (preferredModel !== 'auto' ? 1 : 0) +
    (thinkingEffort !== 'auto' ? 1 : 0) +
    (responseStyle !== 'balanced' ? 1 : 0) +
    (searchFocus !== 'all' ? 1 : 0);

  return (
    <div
      className={`${
        centeredHome
          ? 'relative z-10 w-full bg-transparent'
          : 'relative z-10 shrink-0 px-3 sm:px-6 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-5 pt-1.5 sm:pt-2 bg-transparent'
      } ${seasonalEnabled && seasonalEvent ? 'pt-7 sm:pt-8' : ''}`}
    >
      <div className={centeredHome ? 'w-full max-w-[740px] mx-auto space-y-2' : 'max-w-[740px] mx-auto space-y-1.5'}>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="*"
          onChange={handleFileChange}
          className="hidden"
        />

        <div
          data-testid="composer-form"
          onDragEnter={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setDragging(true);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
              setDragging(false);
            }
          }}
          onDrop={handleDrop}
          onPaste={handlePaste}
          className="clavion-composer-shell"
        >
          {seasonalEnabled && seasonalEvent && (
            <ComposerSeasonalDecor
              event={seasonalEvent}
              enabled={seasonalEnabled}
              isDark={isDark}
            />
          )}
          {dragging && (
            <div className="absolute inset-0 z-10 rounded-[28px] flex items-center justify-center gap-2 bg-[var(--clavion-surface-elevated)]/95 text-sm font-medium text-[var(--clavion-accent-ink)] pointer-events-none border border-dashed border-[var(--clavion-accent)]">
              <Upload className="w-4 h-4" />
              <span>Drop images or files here (also supports Ctrl+V paste)</span>
            </div>
          )}

          {attachments.length > 0 && (
            <div className="px-3.5 pt-3 pb-2.5 border-b border-[var(--clavion-border)]/50">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11.5px] font-semibold text-[var(--clavion-ink-muted)] flex items-center gap-1.5">
                  <Paperclip className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />
                  Attached ({attachments.length}/50)
                </span>
                {attachments.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setAttachments([])}
                    className="text-[11px] font-medium text-[var(--clavion-ink-subtle)] hover:text-rose-500 transition-colors cursor-pointer"
                  >
                    Clear all ({attachments.length})
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2.5 max-h-56 overflow-y-auto pr-1 pt-1">
                {attachments.map((att, idx) =>
                  att.previewUrl ? (
                    <div
                      key={`${att.name}_${idx}`}
                      className="group/thumb relative w-22 h-22 rounded-xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface-subtle)] overflow-hidden shadow-sm shrink-0"
                    >
                      <button
                        type="button"
                        onClick={() => setLightboxAtt(att)}
                        className="w-full h-full block cursor-zoom-in focus:outline-none"
                        title={`Preview ${att.name} (${formatBytes(att.size)})`}
                        aria-label={`Preview ${att.name}`}
                      >
                        <img
                          src={att.previewUrl}
                          alt={att.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover transition-transform duration-200 group-hover/thumb:scale-105"
                        />
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/20 opacity-85 group-hover/thumb:opacity-100 transition-opacity" />
                        <span className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 group-hover/thumb:opacity-100 transition-opacity">
                          <span className="w-7 h-7 rounded-full bg-black/60 text-white flex items-center justify-center backdrop-blur-xs">
                            <ZoomIn className="w-3.5 h-3.5" />
                          </span>
                        </span>
                        <div className="pointer-events-none absolute bottom-1 left-1.5 right-1.5 text-left">
                          <div className="text-[10px] font-medium text-white truncate leading-tight">
                            {att.name}
                          </div>
                          <div className="text-[9px] text-white/80 tabular-nums">
                            {formatBytes(att.size)}
                          </div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setAttachments((prev) => prev.filter((_, i) => i !== idx));
                        }}
                        className="absolute top-1 right-1 z-10 w-5 h-5 rounded-full bg-black/70 text-white hover:bg-rose-600 flex items-center justify-center cursor-pointer transition-colors shadow-xs"
                        aria-label={`Remove ${att.name}`}
                        title="Remove image"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <div
                      key={`${att.name}_${idx}`}
                      className="inline-flex items-center gap-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-subtle)] px-2.5 py-1.5 text-xs shadow-xs"
                    >
                      {renderAttachmentIcon(att)}
                      <div className="min-w-0">
                        <div className="max-w-[140px] truncate text-[var(--clavion-ink)] font-medium leading-tight">
                          {att.name}
                        </div>
                        <div className="text-[10px] text-[var(--clavion-ink-subtle)] tabular-nums">
                          {formatBytes(att.size)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setAttachments((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="p-1 rounded text-[var(--clavion-ink-subtle)] hover:text-rose-500 cursor-pointer transition-colors"
                        aria-label={`Remove ${att.name}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ),
                )}
              </div>
            </div>
          )}

          {slashMenuOpen && (
            <div
              role="listbox"
              aria-label="Slash commands"
              style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
              className="absolute left-3 right-3 sm:right-auto sm:w-96 bottom-full mb-2 max-h-72 overflow-y-auto rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] p-1.5 z-40 space-y-0.5"
            >
              {filteredSlashCommands.map((item, idx) => {
                const active = idx === slashIndex;
                const accentColor = globalVisualEnabled
                  ? isDark
                    ? item.darkColor || item.color
                    : item.lightColor || item.color
                  : undefined;
                return (
                  <button
                    key={item.cmd}
                    ref={(el) => {
                      slashOptionRefs.current[idx] = el;
                    }}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onMouseEnter={() => setSlashIndex(idx)}
                    onClick={() => applySlashCommand(item)}
                    className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-lg text-left transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--clavion-accent)] cursor-pointer ${
                      active
                        ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                        : 'text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)]'
                    }`}
                  >
                    <div className="min-w-0 flex items-start gap-2">
                      {accentColor && (
                        <span
                          className="w-2 h-2 rounded-full shrink-0 mt-1"
                          style={{ backgroundColor: accentColor }}
                          aria-hidden="true"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-medium leading-tight flex items-center gap-1.5">
                          <span>{item.label}</span>
                          {item.category && (
                            <span className="text-[10px] font-normal uppercase tracking-wide text-[var(--clavion-ink-subtle)]">
                              {item.category}
                              {item.activation === 'persistent' ? ' · persistent' : ''}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[var(--clavion-ink-subtle)] truncate mt-0.5">
                          {item.hint}
                        </div>
                      </div>
                    </div>
                    <span
                      className="text-[11px] font-mono-code shrink-0 font-medium"
                      style={accentColor ? { color: accentColor } : undefined}
                    >
                      {item.cmd}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {activeModeLabel && (
            <div
              data-testid="active-mode-bar"
              className="flex items-center justify-between gap-2 px-4 sm:px-6 pt-2.5 pb-0 text-[11px] text-[var(--clavion-ink-subtle)]"
            >
              <div className="flex items-center flex-wrap gap-2.5 min-w-0">
                {persistentModeState.godmodeActive && (
                  <span
                    className="inline-flex items-center gap-1.5 font-medium transition-colors motion-reduce:transition-none"
                    style={
                      globalVisualEnabled && godmodeMeta
                        ? { color: getAdaptiveCommandColor(godmodeMeta, isDark) }
                        : undefined
                    }
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{
                        backgroundColor:
                          globalVisualEnabled && godmodeMeta
                            ? getAdaptiveCommandColor(godmodeMeta, isDark)
                            : 'var(--clavion-ink-subtle)',
                      }}
                      aria-hidden="true"
                    />
                    GODMODE
                  </span>
                )}
                {persistentModeState.godmodeActive && persistentModeState.role !== 'normal' && (
                  <span className="text-[var(--clavion-ink-subtle)] select-none" aria-hidden="true">
                    ·
                  </span>
                )}
                {persistentModeState.role !== 'normal' && (
                  <span
                    className="inline-flex items-center gap-1.5 font-medium transition-colors motion-reduce:transition-none"
                    style={
                      globalVisualEnabled && activeRoleMeta
                        ? { color: getAdaptiveCommandColor(activeRoleMeta, isDark) }
                        : undefined
                    }
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{
                        backgroundColor:
                          globalVisualEnabled && activeRoleMeta
                            ? getAdaptiveCommandColor(activeRoleMeta, isDark)
                            : 'var(--clavion-ink-subtle)',
                      }}
                      aria-hidden="true"
                    />
                    {formatActiveModeLabel({
                      godmodeActive: false,
                      role: persistentModeState.role,
                      ...(persistentModeState.domain ? { domain: persistentModeState.domain } : {}),
                    })}
                  </span>
                )}
              </div>
              <button
                type="button"
                disabled={isStreaming}
                onClick={() => onSend('/normal', [])}
                className="text-[11px] text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] rounded px-1 py-0.5 transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--clavion-accent)] cursor-pointer disabled:opacity-40 shrink-0"
                title="Reset persistent mode (/normal)"
              >
                Reset
              </button>
            </div>
          )}

          {/* Pinned Active Plugin, Custom Agent & Override Chip Bar inside Composer */}
          {(pinnedPlugins.length > 0 || hasCustomSelection || Boolean(activeAgent)) && (
            <div
              ref={pluginBarRef}
              data-testid="composer-active-plugins"
              className="relative flex flex-wrap items-center gap-1.5 px-3 sm:px-4 pt-2.5 pb-0.5"
            >
              {activeAgent && (
                <div
                  data-testid="composer-active-agent"
                  className="inline-flex items-center gap-1 pl-2 pr-1 h-7 rounded-full border border-[var(--clavion-accent)]/40 bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)] text-[12px] font-medium"
                  title={activeAgent.role || activeAgent.name}
                >
                  <button
                    type="button"
                    onClick={() => onOpenWorkbench('custom_agents')}
                    className="inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>{activeAgent.emoji || '🤖'}</span>
                    <span className="max-w-[130px] truncate">{activeAgent.name}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveAgentId(null)}
                    aria-label={`Deactivate ${activeAgent.name}`}
                    title="Deactivate agent"
                    className="w-4.5 h-4.5 rounded-full flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </div>
              )}
              {pinnedPlugins.map((plugin) => {
                const isOpen = openPluginPopoverId === plugin.id;
                const meta = resolvePluginActionMeta(plugin);
                return (
                  <div key={plugin.id} className="sm:relative">
                    <div
                      className={`inline-flex items-center gap-1 pl-1.5 pr-1 h-7 rounded-full border text-[12px] font-medium transition-colors ${
                        isOpen
                          ? 'border-[var(--clavion-accent)] bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                          : 'border-[var(--clavion-border-strong)] bg-[var(--clavion-surface)] text-[var(--clavion-ink)] hover:border-[var(--clavion-accent)]/60'
                      }`}
                    >
                      <button
                        type="button"
                        data-testid={`composer-plugin-chip-${plugin.id}`}
                        onClick={() => {
                          setOpenPluginPopoverId((prev) => (prev === plugin.id ? null : plugin.id));
                          setPlusMenuOpen(false);
                          setPlusSection('main');
                        }}
                        className="inline-flex items-center gap-1.5 cursor-pointer"
                        title={`${plugin.name} — ${meta.statusLabel}`}
                      >
                        <PluginBrandLogo plugin={plugin} size="xs" />
                        <span className="max-w-[120px] truncate">{plugin.name}</span>
                        <ChevronDown
                          className={`w-3 h-3 opacity-65 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          unpinPluginFromComposer(plugin.id);
                          if (openPluginPopoverId === plugin.id) setOpenPluginPopoverId(null);
                        }}
                        aria-label={`Remove ${plugin.name} from chat box`}
                        title="Remove from chat box"
                        className="w-4.5 h-4.5 rounded-full flex items-center justify-center text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </div>

                    {isOpen && (
                      <div
                        role="dialog"
                        aria-label={`${plugin.name} actions`}
                        data-testid={`composer-plugin-popover-${plugin.id}`}
                        style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
                        className="absolute left-0 right-0 sm:right-auto bottom-full mb-2 sm:w-80 mx-2 sm:mx-0 max-w-full rounded-2xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface-elevated)] p-3.5 z-50 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <PluginBrandLogo plugin={plugin} size="sm" />
                            <div className="min-w-0">
                              <div className="text-[13.5px] font-semibold text-[var(--clavion-ink)] truncate leading-tight">
                                {plugin.name}
                              </div>
                              <div className="mt-0.5 inline-flex items-center gap-1 text-[10.5px] font-medium text-[var(--clavion-ink-muted)]">
                                <span
                                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                    meta.connectMode === 'builtin_live'
                                      ? 'bg-emerald-500'
                                      : meta.connectMode === 'google_workspace'
                                        ? 'bg-amber-500'
                                        : 'bg-sky-500'
                                  }`}
                                />
                                <span className="truncate">{meta.statusLabel}</span>
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setOpenPluginPopoverId(null)}
                            aria-label="Close popup"
                            className="w-6 h-6 rounded-full flex items-center justify-center text-[var(--clavion-ink-subtle)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {meta.handoffHint ? (
                          <p className="text-[11.5px] text-[var(--clavion-ink-muted)] leading-snug bg-[var(--clavion-surface-subtle)] border border-[var(--clavion-border)] rounded-xl px-2.5 py-2">
                            {meta.handoffHint}
                          </p>
                        ) : (
                          <p className="text-[11.5px] text-[var(--clavion-ink-muted)] leading-snug">
                            {plugin.tagline}. Ask Clavion directly below to use this workflow.
                          </p>
                        )}

                        {meta.quickActions.length > 0 && (
                          <div className="space-y-1">
                            {meta.quickActions.slice(0, 3).map((act) => (
                              <button
                                key={act.label}
                                type="button"
                                onClick={() => applyPluginPromptToComposer(plugin.id, act.prompt)}
                                className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)]/60 hover:bg-[var(--clavion-accent-soft)]/50 text-left text-[12px] font-medium text-[var(--clavion-ink)] transition-colors cursor-pointer"
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <Sparkles className="w-3 h-3 text-[var(--clavion-accent-ink)] shrink-0" />
                                  <span className="truncate">{act.label}</span>
                                </span>
                                <ChevronRight className="w-3 h-3 text-[var(--clavion-ink-subtle)] shrink-0" />
                              </button>
                            ))}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--clavion-border)]/70">
                          {(plugin.id === 'eco_google_drive' ||
                            plugin.id === 'eco_gmail' ||
                            plugin.id === 'eco_google_calendar') && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenPluginPopoverId(null);
                                onOpenWorkbench('workspace');
                              }}
                              className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11.5px] font-semibold transition-colors cursor-pointer"
                            >
                              <Sparkles className="w-3 h-3" />
                              <span className="truncate">Live Workspace</span>
                            </button>
                          )}
                          {meta.appUrl && (
                            <a
                              href={meta.appUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] text-[11.5px] font-semibold transition-colors"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span className="truncate">{meta.openLabel || `Open ${plugin.name}`}</span>
                            </a>
                          )}
                          {meta.secondaryUrl && meta.secondaryLabel && (
                            <a
                              href={meta.secondaryUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] text-[var(--clavion-ink)] text-[11.5px] font-medium transition-colors whitespace-nowrap"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>{meta.secondaryLabel}</span>
                            </a>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {mode !== 'auto' && (
                <button
                  type="button"
                  onClick={() => onModeChange('auto')}
                  title="Reset thinking mode to Auto"
                  className="hidden sm:inline-flex items-center gap-1.5 px-2.5 h-7 rounded-full bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)] text-[12px] font-medium cursor-pointer hover:opacity-90 transition-opacity whitespace-nowrap"
                >
                  <ActiveModeIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>{activeModeObj.label}</span>
                  <X className="w-3 h-3 opacity-70 shrink-0" />
                </button>
              )}

              {thinkingEffort !== 'auto' && onThinkingEffortChange && (
                <button
                  type="button"
                  onClick={() => onThinkingEffortChange('auto')}
                  title="Reset reasoning effort to Auto"
                  className="hidden sm:inline-flex items-center gap-1.5 px-2.5 h-7 rounded-full bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)] text-[12px] font-medium cursor-pointer hover:opacity-90 transition-opacity whitespace-nowrap"
                >
                  <Gauge className="w-3.5 h-3.5 shrink-0" />
                  <span>Effort: {activeEffortObj.label}</span>
                  <X className="w-3 h-3 opacity-70 shrink-0" />
                </button>
              )}

              {responseStyle !== 'balanced' && onResponseStyleChange && (
                <button
                  type="button"
                  onClick={() => onResponseStyleChange('balanced')}
                  title="Reset response style to Balanced"
                  className="hidden sm:inline-flex items-center gap-1.5 px-2.5 h-7 rounded-full bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)] text-[12px] font-medium cursor-pointer hover:opacity-90 transition-opacity whitespace-nowrap"
                >
                  <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                  <span>Style: {activeStyleObj.label}</span>
                  <X className="w-3 h-3 opacity-70 shrink-0" />
                </button>
              )}

              {toolPreset !== 'auto' && (
                <button
                  type="button"
                  onClick={() => handleSelectTool('auto')}
                  title="Reset tool to Auto"
                  className="hidden sm:inline-flex items-center gap-1.5 px-2.5 h-7 rounded-full bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)] text-[12px] font-medium cursor-pointer hover:opacity-90 transition-opacity whitespace-nowrap"
                >
                  <ActiveToolIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>{activeToolObj.shortLabel}</span>
                  <X className="w-3 h-3 opacity-70 shrink-0" />
                </button>
              )}

              {searchFocus !== 'all' && onSearchFocusChange && (
                <button
                  type="button"
                  onClick={() => onSearchFocusChange('all')}
                  title="Reset web source focus to All web"
                  className="hidden sm:inline-flex items-center gap-1.5 px-2.5 h-7 rounded-full bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)] text-[12px] font-medium cursor-pointer hover:opacity-90 transition-opacity whitespace-nowrap"
                >
                  <Filter className="w-3.5 h-3.5 shrink-0" />
                  <span>Source: {activeSearchFocusObj.shortLabel}</span>
                  <X className="w-3 h-3 opacity-70 shrink-0" />
                </button>
              )}

              {preferredModel !== 'auto' && onPreferredModelChange && (
                <button
                  type="button"
                  onClick={() => onPreferredModelChange('auto')}
                  title="Reset AI model to Auto"
                  className="hidden sm:inline-flex items-center gap-1.5 px-2.5 h-7 rounded-full bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)] text-[12px] font-medium cursor-pointer hover:opacity-90 transition-opacity whitespace-nowrap"
                >
                  <Cpu className="w-3.5 h-3.5 shrink-0" />
                  <span>{activeEngineObj.shortLabel}</span>
                  <X className="w-3 h-3 opacity-70 shrink-0" />
                </button>
              )}
            </div>
          )}

          {/* Mobile active override chip (only when non-auto preset is selected) */}
          {mobileActiveLabel && !recording && (
            <div
              data-testid="mobile-composer-toolbar"
              className="flex sm:hidden items-center gap-1.5 px-3.5 pt-2.5 pb-0"
            >
              <button
                type="button"
                onClick={() => {
                  if (toolPreset !== 'auto') handleSelectTool('auto');
                  else if (mode !== 'auto') onModeChange('auto');
                  else if (thinkingEffort !== 'auto' && onThinkingEffortChange) {
                    onThinkingEffortChange('auto');
                  } else if (responseStyle !== 'balanced' && onResponseStyleChange) {
                    onResponseStyleChange('balanced');
                  } else if (searchFocus !== 'all' && onSearchFocusChange) {
                    onSearchFocusChange('all');
                  } else if (preferredModel !== 'auto' && onPreferredModelChange) {
                    onPreferredModelChange('auto');
                  }
                }}
                className="inline-flex items-center gap-1 px-2.5 h-7 rounded-full text-[11.5px] font-medium text-[var(--clavion-accent-ink)] bg-[var(--clavion-accent-soft)] cursor-pointer active:scale-95 transition-transform"
                aria-label={`Active ${mobileActiveLabel}. Tap to reset`}
              >
                <span className="truncate">
                  {mobileActiveLabel}
                  {mobileActiveCount > 1 ? ` +${mobileActiveCount - 1}` : ''}
                </span>
                <X className="w-3 h-3 opacity-75 shrink-0" />
              </button>
            </div>
          )}

          {/* Clean Single-Row Pill Input & Inline Controls */}
          <div className="flex items-end gap-1.5 px-2.5 sm:px-3 py-2">
            {/* Mobile + Sheet trigger */}
            <button
              type="button"
              data-testid="mobile-plus-btn"
              onClick={() => setMobileSheetOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={mobileSheetOpen}
              aria-label="Open attachments, models, modes, and tools"
              className={`sm:hidden w-9 h-9 rounded-full flex items-center justify-center transition-colors shrink-0 active:scale-95 cursor-pointer ${
                hasCustomSelection
                  ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                  : 'text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]'
              }`}
            >
              <Plus className="w-5 h-5" strokeWidth={1.9} />
            </button>

            {/* Desktop + Unified Drilldown Popover */}
            <div className="hidden sm:block relative shrink-0" ref={plusMenuRef}>
              <button
                type="button"
                data-testid="plus-menu-btn"
                onClick={() => {
                  setPlusMenuOpen((prev) => {
                    const next = !prev;
                    if (!next) setPlusSection('main');
                    return next;
                  });
                  setEngineMenuOpen(false);
                  setOpenPluginPopoverId(null);
                }}
                aria-haspopup="menu"
                aria-expanded={plusMenuOpen}
                aria-label="Add files, choose mode, tools, model, or plugins"
                title="Add files, tools & mode"
                className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] ${
                  plusMenuOpen
                    ? 'bg-[var(--clavion-surface-hover)] text-[var(--clavion-ink)]'
                    : 'text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]'
                }`}
              >
                <Plus className={`w-[19px] h-[19px] transition-transform duration-150 ${plusMenuOpen ? 'rotate-45' : ''}`} strokeWidth={1.9} />
              </button>

              {plusMenuOpen && (
                <div
                  role="menu"
                  aria-label="Composer options"
                  style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
                  className="absolute left-0 bottom-full mb-2.5 w-[276px] max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] p-1.5 z-40"
                >
                  {plusSection === 'main' && (
                    <div className="space-y-0.5">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setPlusMenuOpen(false);
                          setPlusSection('main');
                          fileInputRef.current?.click();
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
                      >
                        <Paperclip className="w-4 h-4 text-[var(--clavion-ink-muted)] shrink-0" />
                        <div className="min-w-0">
                          <div className="text-[13px] font-medium leading-tight">Add photos &amp; files</div>
                          <div className="text-[11px] text-[var(--clavion-ink-subtle)] truncate">
                            Images, PDFs, audio, video &amp; code
                          </div>
                        </div>
                      </button>

                      {onOpenPrompts && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setPlusMenuOpen(false);
                            setPlusSection('main');
                            onOpenPrompts();
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
                        >
                          <Bookmark className="w-4 h-4 text-[var(--clavion-ink-muted)] shrink-0" />
                          <div className="min-w-0">
                            <div className="text-[13px] font-medium leading-tight">Saved prompts</div>
                            <div className="text-[11px] text-[var(--clavion-ink-subtle)] truncate">
                              Reusable instructions &amp; templates
                            </div>
                          </div>
                        </button>
                      )}

                      <div className="my-1 border-t border-[var(--clavion-border)]/70" />

                      <button
                        type="button"
                        role="menuitem"
                        data-testid="mode-menu-btn"
                        onClick={() => setPlusSection('mode')}
                        className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-[13px] text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <ActiveModeIcon className="w-4 h-4 text-[var(--clavion-ink-muted)] shrink-0" />
                          <span className="font-medium truncate">Thinking mode</span>
                        </span>
                        <span className="flex items-center gap-1 text-[11.5px] text-[var(--clavion-ink-subtle)] shrink-0">
                          <span className={mode !== 'auto' ? 'text-[var(--clavion-ink)] font-medium' : ''}>
                            {activeModeObj.label}
                          </span>
                          <ChevronRight className="w-3.5 h-3.5 opacity-70" />
                        </span>
                      </button>

                      {onThinkingEffortChange && (
                        <button
                          type="button"
                          role="menuitem"
                          data-testid="effort-menu-btn"
                          onClick={() => setPlusSection('effort')}
                          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-[13px] text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <Gauge className="w-4 h-4 text-[var(--clavion-ink-muted)] shrink-0" />
                            <span className="font-medium truncate">Reasoning effort</span>
                          </span>
                          <span className="flex items-center gap-1 text-[11.5px] text-[var(--clavion-ink-subtle)] shrink-0">
                            <span className={thinkingEffort !== 'auto' ? 'text-[var(--clavion-ink)] font-medium' : ''}>
                              {activeEffortObj.label}
                            </span>
                            <ChevronRight className="w-3.5 h-3.5 opacity-70" />
                          </span>
                        </button>
                      )}

                      {onResponseStyleChange && (
                        <button
                          type="button"
                          role="menuitem"
                          data-testid="style-menu-btn"
                          onClick={() => setPlusSection('style')}
                          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-[13px] text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <MessageSquare className="w-4 h-4 text-[var(--clavion-ink-muted)] shrink-0" />
                            <span className="font-medium truncate">Response style</span>
                          </span>
                          <span className="flex items-center gap-1 text-[11.5px] text-[var(--clavion-ink-subtle)] shrink-0">
                            <span className={responseStyle !== 'balanced' ? 'text-[var(--clavion-ink)] font-medium' : ''}>
                              {activeStyleObj.label}
                            </span>
                            <ChevronRight className="w-3.5 h-3.5 opacity-70" />
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        role="menuitem"
                        data-testid="tools-menu-btn"
                        onClick={() => setPlusSection('tools')}
                        className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-[13px] text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <ActiveToolIcon className="w-4 h-4 text-[var(--clavion-ink-muted)] shrink-0" />
                          <span className="font-medium truncate">Web &amp; tools</span>
                        </span>
                        <span className="flex items-center gap-1 text-[11.5px] text-[var(--clavion-ink-subtle)] shrink-0">
                          <span className={toolPreset !== 'auto' || searchFocus !== 'all' ? 'text-[var(--clavion-ink)] font-medium' : ''}>
                            {toolPreset !== 'auto'
                              ? activeToolObj.shortLabel
                              : searchFocus !== 'all'
                                ? activeSearchFocusObj.shortLabel
                                : 'Auto'}
                          </span>
                          <ChevronRight className="w-3.5 h-3.5 opacity-70" />
                        </span>
                      </button>

                      {onPreferredModelChange && (
                        <button
                          type="button"
                          role="menuitem"
                          data-testid="engine-menu-btn"
                          onClick={() => setPlusSection('model')}
                          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-[13px] text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <Cpu className="w-4 h-4 text-[var(--clavion-ink-muted)] shrink-0" />
                            <span className="font-medium truncate">AI model</span>
                          </span>
                          <span className="flex items-center gap-1 text-[11.5px] text-[var(--clavion-ink-subtle)] shrink-0">
                            <span className={preferredModel !== 'auto' ? 'text-[var(--clavion-ink)] font-medium' : ''}>
                              {preferredModel === 'auto' ? 'Auto' : activeEngineObj.shortLabel}
                            </span>
                            <ChevronRight className="w-3.5 h-3.5 opacity-70" />
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        role="menuitem"
                        data-testid="composer-plugins-btn"
                        onClick={() => setPlusSection('plugins')}
                        className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-[13px] text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Plug className="w-4 h-4 text-[var(--clavion-ink-muted)] shrink-0" />
                          <span className="font-medium truncate">Plugins</span>
                        </span>
                        <span className="flex items-center gap-1 text-[11.5px] text-[var(--clavion-ink-subtle)] shrink-0">
                          {pinnedPlugins.length > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-[var(--clavion-surface-subtle)] text-[var(--clavion-ink)] text-[10.5px] font-semibold tabular-nums leading-none">
                              {pinnedPlugins.length}
                            </span>
                          )}
                          <ChevronRight className="w-3.5 h-3.5 opacity-70" />
                        </span>
                      </button>

                      <div className="my-1 border-t border-[var(--clavion-border)]/70" />

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setPlusMenuOpen(false);
                          setPlusSection('main');
                          onOpenWorkbench('frontier');
                        }}
                        className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <LayoutGrid className="w-4 h-4 text-[var(--clavion-ink-muted)] shrink-0" />
                          <div className="min-w-0">
                            <div className="text-[13px] font-medium leading-tight">Clavion Studio</div>
                            <div className="text-[11px] text-[var(--clavion-ink-subtle)] truncate">
                              Workspace, slides, research &amp; media
                            </div>
                          </div>
                        </span>
                        <ChevronRight className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] shrink-0" />
                      </button>
                    </div>
                  )}

                  {plusSection === 'mode' && (
                    <div className="space-y-0.5">
                      <button
                        type="button"
                        onClick={() => setPlusSection('main')}
                        className="w-full flex items-center gap-1.5 px-2 py-1.5 mb-0.5 rounded-xl text-[12px] font-semibold text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>Thinking mode</span>
                      </button>
                      <div className="border-t border-[var(--clavion-border)]/70 mb-1" />
                      {MODE_OPTIONS.map((option) => {
                        const Icon = option.icon;
                        const active = mode === option.id;
                        return (
                          <button
                            key={option.id}
                            type="button"
                            role="menuitemradio"
                            aria-checked={active}
                            data-testid="mode-option"
                            onClick={() => {
                              onModeChange(option.id);
                              setPlusMenuOpen(false);
                              setPlusSection('main');
                            }}
                            className={`w-full flex items-start justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                              active
                                ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                                : 'text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]'
                            }`}
                          >
                            <div className="flex items-start gap-2.5 min-w-0">
                              <Icon className="w-4 h-4 mt-0.5 shrink-0 opacity-85" />
                              <div className="min-w-0">
                                <div className="text-[13px] font-medium leading-tight">{option.label}</div>
                                <div className="text-[11px] text-[var(--clavion-ink-subtle)] leading-snug mt-0.5">
                                  {option.hint}
                                </div>
                              </div>
                            </div>
                            {active && <Check className="w-4 h-4 mt-0.5 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {plusSection === 'effort' && onThinkingEffortChange && (
                    <div className="space-y-0.5">
                      <button
                        type="button"
                        onClick={() => setPlusSection('main')}
                        className="w-full flex items-center gap-1.5 px-2 py-1.5 mb-0.5 rounded-xl text-[12px] font-semibold text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>Reasoning effort</span>
                      </button>
                      <div className="border-t border-[var(--clavion-border)]/70 mb-1" />
                      {THINKING_EFFORT_OPTIONS.map((option) => {
                        const active = thinkingEffort === option.id;
                        return (
                          <button
                            key={option.id}
                            type="button"
                            role="menuitemradio"
                            aria-checked={active}
                            data-testid="effort-option"
                            onClick={() => {
                              onThinkingEffortChange(option.id);
                              setPlusMenuOpen(false);
                              setPlusSection('main');
                            }}
                            className={`w-full flex items-start justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                              active
                                ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                                : 'text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-[13px] font-medium leading-tight">{option.label}</div>
                              <div className="text-[11px] text-[var(--clavion-ink-subtle)] leading-snug mt-0.5">
                                {option.hint}
                              </div>
                            </div>
                            {active && <Check className="w-4 h-4 mt-0.5 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {plusSection === 'style' && onResponseStyleChange && (
                    <div className="space-y-0.5">
                      <button
                        type="button"
                        onClick={() => setPlusSection('main')}
                        className="w-full flex items-center gap-1.5 px-2 py-1.5 mb-0.5 rounded-xl text-[12px] font-semibold text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>Response style</span>
                      </button>
                      <div className="border-t border-[var(--clavion-border)]/70 mb-1" />
                      {RESPONSE_STYLE_OPTIONS.map((option) => {
                        const active = responseStyle === option.id;
                        return (
                          <button
                            key={option.id}
                            type="button"
                            role="menuitemradio"
                            aria-checked={active}
                            data-testid="style-option"
                            onClick={() => {
                              onResponseStyleChange(option.id);
                              setPlusMenuOpen(false);
                              setPlusSection('main');
                            }}
                            className={`w-full flex items-start justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                              active
                                ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                                : 'text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-[13px] font-medium leading-tight">{option.label}</div>
                              <div className="text-[11px] text-[var(--clavion-ink-subtle)] leading-snug mt-0.5">
                                {option.hint}
                              </div>
                            </div>
                            {active && <Check className="w-4 h-4 mt-0.5 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {plusSection === 'tools' && (
                    <div className="space-y-0.5">
                      <button
                        type="button"
                        onClick={() => setPlusSection('main')}
                        className="w-full flex items-center gap-1.5 px-2 py-1.5 mb-0.5 rounded-xl text-[12px] font-semibold text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>Web &amp; tools</span>
                      </button>
                      <div className="border-t border-[var(--clavion-border)]/70 mb-1" />
                      {TOOL_OPTIONS.map((tool) => {
                        const Icon = tool.icon;
                        const active = toolPreset === tool.id;
                        return (
                          <button
                            key={tool.id}
                            type="button"
                            role="menuitemradio"
                            aria-checked={active}
                            data-testid="tool-option"
                            onClick={() => handleSelectTool(tool.id)}
                            className={`w-full flex items-start justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                              active
                                ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                                : 'text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]'
                            }`}
                          >
                            <div className="flex items-start gap-2.5 min-w-0">
                              <Icon className="w-4 h-4 mt-0.5 shrink-0 opacity-85" />
                              <div className="min-w-0">
                                <div className="text-[13px] font-medium leading-tight">{tool.label}</div>
                                <div className="text-[11px] text-[var(--clavion-ink-subtle)] leading-snug mt-0.5">
                                  {tool.hint}
                                </div>
                              </div>
                            </div>
                            {active && <Check className="w-4 h-4 mt-0.5 shrink-0" />}
                          </button>
                        );
                      })}
                      {onSearchFocusChange && (
                        <>
                          <div className="my-1 border-t border-[var(--clavion-border)]/70" />
                          <div className="px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wide text-[var(--clavion-ink-subtle)]">
                            Source focus
                          </div>
                          <div className="grid grid-cols-2 gap-1 px-1 pb-1">
                            {SEARCH_FOCUS_OPTIONS.map((focus) => {
                              const active = searchFocus === focus.id;
                              return (
                                <button
                                  key={focus.id}
                                  type="button"
                                  role="menuitemradio"
                                  aria-checked={active}
                                  onClick={() => {
                                    onSearchFocusChange(focus.id);
                                    if (focus.id !== 'all' && toolPreset === 'auto') {
                                      handleSelectTool('search');
                                    } else {
                                      setPlusMenuOpen(false);
                                      setPlusSection('main');
                                    }
                                  }}
                                  title={focus.hint}
                                  className={`px-2 py-1.5 rounded-lg text-[11.5px] font-medium text-left transition-colors cursor-pointer whitespace-nowrap truncate ${
                                    active
                                      ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                                      : 'text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-hover)] hover:text-[var(--clavion-ink)]'
                                  }`}
                                >
                                  {focus.label}
                                </button>
                              );
                            })}
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  {plusSection === 'model' && onPreferredModelChange && (
                    <div className="space-y-0.5">
                      <button
                        type="button"
                        onClick={() => setPlusSection('main')}
                        className="w-full flex items-center gap-1.5 px-2 py-1.5 mb-0.5 rounded-xl text-[12px] font-semibold text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>AI model</span>
                      </button>
                      <div className="border-t border-[var(--clavion-border)]/70 mb-1" />
                      <div className="max-h-72 overflow-y-auto space-y-0.5 pr-0.5">
                        {ENGINE_OPTIONS.map((option) => {
                          const active = preferredModel === option.id;
                          return (
                            <button
                              key={option.id}
                              type="button"
                              role="menuitemradio"
                              aria-checked={active}
                              data-testid="engine-option"
                              onClick={() => {
                                onPreferredModelChange(option.id);
                                setPlusMenuOpen(false);
                                setPlusSection('main');
                              }}
                              className={`w-full flex items-start justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                                  : 'text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-[13px] font-medium leading-tight">{option.label}</span>
                                  <span className="text-[11px] font-normal text-[var(--clavion-ink-subtle)] leading-none">
                                    · {option.badge}
                                  </span>
                                </div>
                                <div className="text-[11px] text-[var(--clavion-ink-subtle)] leading-snug mt-0.5">
                                  {option.hint}
                                </div>
                              </div>
                              {active && <Check className="w-4 h-4 mt-0.5 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {plusSection === 'plugins' && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 px-1 py-1">
                        <button
                          type="button"
                          onClick={() => setPlusSection('main')}
                          className="flex items-center gap-1.5 px-1 py-0.5 rounded-lg text-[12px] font-semibold text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                          <span>Plugins</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPlusMenuOpen(false);
                            setPlusSection('main');
                            onOpenWorkbench('plugins');
                          }}
                          className="px-2 py-0.5 rounded-lg text-[11.5px] font-medium text-[var(--clavion-accent-ink)] hover:bg-[var(--clavion-accent-soft)] transition-colors cursor-pointer"
                        >
                          Browse all
                        </button>
                      </div>
                      <div className="border-t border-[var(--clavion-border)]/70" />
                      <div className="max-h-72 overflow-y-auto space-y-0.5 pr-0.5 pt-0.5">
                        {pickerPlugins.enabledEco.map((plugin) => {
                          const isPinned = pickerPlugins.pinnedSet.has(plugin.id);
                          return (
                            <button
                              key={plugin.id}
                              type="button"
                              onClick={() => {
                                if (isPinned) {
                                  unpinPluginFromComposer(plugin.id);
                                } else {
                                  pinPluginToComposer(plugin.id);
                                  setOpenPluginPopoverId(plugin.id);
                                }
                                setPlusMenuOpen(false);
                                setPlusSection('main');
                              }}
                              className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                                isPinned
                                  ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                                  : 'text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]'
                              }`}
                            >
                              <span className="flex items-center gap-2.5 min-w-0">
                                <PluginBrandLogo plugin={plugin} size="xs" />
                                <span className="text-[13px] font-medium truncate">{plugin.name}</span>
                              </span>
                              {isPinned ? (
                                <Check className="w-3.5 h-3.5 shrink-0" />
                              ) : (
                                <Plus className="w-3.5 h-3.5 opacity-60 shrink-0" />
                              )}
                            </button>
                          );
                        })}

                        {pickerPlugins.recommended.length > 0 && (
                          <>
                            <div className="px-2.5 pt-2 pb-1 text-[10.5px] font-semibold uppercase tracking-wide text-[var(--clavion-ink-subtle)]">
                              Quick Add
                            </div>
                            {pickerPlugins.recommended.map((plugin) => (
                              <button
                                key={plugin.id}
                                type="button"
                                onClick={() => {
                                  pinPluginToComposer(plugin.id);
                                  setOpenPluginPopoverId(plugin.id);
                                  setPlusMenuOpen(false);
                                  setPlusSection('main');
                                }}
                                className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
                              >
                                <span className="flex items-center gap-2.5 min-w-0">
                                  <PluginBrandLogo plugin={plugin} size="xs" />
                                  <span className="text-[13px] font-medium truncate">{plugin.name}</span>
                                </span>
                                <Plus className="w-3.5 h-3.5 opacity-60 shrink-0" />
                              </button>
                            ))}
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Center expandable textarea with slash-command syntax highlighting */}
            <div className="relative flex-1 min-w-0 py-1.5 px-1">
              {globalVisualEnabled && hasCommandToken && (
                <div
                  ref={highlightBackdropRef}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-1 inset-y-1.5 overflow-hidden whitespace-pre-wrap break-words text-[16px] sm:text-[15px] leading-[1.45] sm:leading-[1.5] text-[var(--clavion-ink)] max-h-[168px] sm:max-h-[200px]"
                >
                  {highlightSegments.map((seg, i) => {
                    if (seg.type === 'command' && seg.meta) {
                      const fg = getAdaptiveCommandColor(seg.meta, isDark);
                      return (
                        <span
                          key={`${i}-${seg.value}`}
                          style={{
                            color: fg,
                            backgroundColor: hexToSoftTint(fg, isDark ? 0.17 : 0.12),
                            borderRadius: '3px',
                          }}
                        >
                          {seg.value}
                        </span>
                      );
                    }
                    return <span key={`${i}-t`}>{seg.value}</span>;
                  })}
                  {text.endsWith('\n') ? '\n' : ''}
                </div>
              )}
              <textarea
                ref={textareaRef}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setSlashDismissed(false);
                  setSlashIndex(0);
                }}
                onScroll={(e) => {
                  if (highlightBackdropRef.current) {
                    highlightBackdropRef.current.scrollTop = e.currentTarget.scrollTop;
                  }
                }}
                onKeyDown={handleKeyDown}
                placeholder={
                  transcribing
                    ? 'Turning your voice into text…'
                    : toolPreset === 'python'
                      ? 'Ask a code or math question…'
                      : toolPreset === 'maps'
                        ? 'Ask about places or routes…'
                        : toolPreset === 'search'
                          ? 'Search the web with Clavion…'
                          : isMobileViewport
                            ? 'Ask Clavion'
                            : 'Ask Clavion'
                }
                rows={1}
                disabled={transcribing}
                aria-label="Message input"
                className={`relative w-full min-h-[24px] resize-none bg-transparent text-[16px] sm:text-[15px] leading-[1.45] sm:leading-[1.5] placeholder:text-[var(--clavion-ink-muted)]/65 focus:outline-none max-h-[168px] sm:max-h-[200px] ${
                  globalVisualEnabled && hasCommandToken
                    ? 'text-transparent caret-[var(--clavion-ink)] selection:bg-[var(--clavion-accent-soft)] selection:text-transparent'
                    : 'text-[var(--clavion-ink)]'
                }`}
              />
            </div>

            {/* Right inline action cluster */}
            <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
              {/* Contextual prompt enhance controls (shown only when typing >= 8 chars) */}
              <div
                data-testid="composer-toolbar"
                className="hidden sm:flex items-center gap-0.5 shrink-0"
              >
                {enhancedUndoText !== null && !enhancing && (
                  <button
                    type="button"
                    onClick={() => {
                      setText(enhancedUndoText);
                      setEnhancedUndoText(null);
                    }}
                    className="inline-flex items-center justify-center w-8 h-9 rounded-full text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-hover)] hover:text-[var(--clavion-ink)] transition-colors cursor-pointer"
                    aria-label="Undo prompt enhancement"
                    title="Restore original prompt"
                  >
                    <RotateCcw className="w-4 h-4 shrink-0" />
                  </button>
                )}

                {text.trim().length >= 8 && !isStreaming && !recording && (
                  <button
                    type="button"
                    onClick={() => void handleEnhancePrompt()}
                    disabled={enhancing || transcribing}
                    className="inline-flex items-center justify-center w-8 h-9 rounded-full text-[var(--clavion-accent-ink)] hover:bg-[var(--clavion-accent-soft)] disabled:opacity-50 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
                    aria-label="Enhance prompt with AI"
                    title="Upgrade prompt clarity & structure"
                  >
                    {enhancing ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    ) : (
                      <Wand2 className="w-4 h-4 shrink-0" />
                    )}
                  </button>
                )}
              </div>

              {/* Claude-style compact inline Model selector */}
              {onPreferredModelChange && (
                <div className="hidden sm:block relative shrink-0" ref={engineMenuRef}>
                  <button
                    type="button"
                    data-testid="inline-engine-btn"
                    onClick={() => {
                      setEngineMenuOpen((prev) => !prev);
                      setPlusMenuOpen(false);
                      setPlusSection('main');
                      setOpenPluginPopoverId(null);
                    }}
                    aria-haspopup="menu"
                    aria-expanded={engineMenuOpen}
                    aria-label="Choose AI model"
                    title={`Model: ${activeEngineObj.label}`}
                    className="inline-flex items-center gap-1 h-9 px-2.5 rounded-full text-[12.5px] font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>{activeEngineObj.shortLabel}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 opacity-65 transition-transform duration-150 ${
                        engineMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {engineMenuOpen && (
                    <div
                      role="menu"
                      aria-label="Select AI model"
                      style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
                      className="absolute right-0 bottom-full mb-2.5 w-[272px] max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] p-1.5 z-50 space-y-0.5"
                    >
                      <div className="px-2.5 py-1 text-[11px] font-medium text-[var(--clavion-ink-subtle)]">
                        Model
                      </div>
                      {ENGINE_OPTIONS.map((option) => {
                        const active = preferredModel === option.id;
                        return (
                          <button
                            key={option.id}
                            type="button"
                            role="menuitemradio"
                            aria-checked={active}
                            onClick={() => {
                              onPreferredModelChange(option.id);
                              setEngineMenuOpen(false);
                            }}
                            className={`w-full flex items-start justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                              active
                                ? 'bg-[var(--clavion-surface-hover)] text-[var(--clavion-ink)]'
                                : 'text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[13px] font-medium leading-tight">{option.label}</span>
                                <span className="text-[10.5px] text-[var(--clavion-ink-subtle)] leading-none">
                                  {option.badge}
                                </span>
                              </div>
                              <div className="text-[11px] text-[var(--clavion-ink-subtle)] leading-snug mt-0.5">
                                {option.hint}
                              </div>
                            </div>
                            {active && <Check className="w-4 h-4 mt-0.5 shrink-0 text-[var(--clavion-ink)]" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Voice dictation */}
              <button
                type="button"
                onClick={recording ? stopRecording : startRecording}
                disabled={transcribing}
                className={`inline-flex items-center justify-center gap-1.5 h-9 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] ${
                  recording
                    ? 'px-3 bg-[var(--clavion-error-bg)] text-[var(--clavion-error-accent)]'
                    : 'w-9 text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-hover)] hover:text-[var(--clavion-ink)]'
                }`}
                aria-label={recording ? 'Stop voice recording' : 'Start voice input'}
                title={recording ? 'Stop recording' : 'Voice dictation'}
              >
                {recording ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span className="tabular-nums">{recordSeconds}s</span>
                  </>
                ) : (
                  <Mic className="w-[18px] h-[18px] stroke-[1.75]" />
                )}
              </button>

              {/* Monochrome ChatGPT-style Action Circle with seasonal corner charm */}
              <div className="relative group/action-btn shrink-0">
                {seasonalEnabled && seasonalEvent && (
                  <ActionButtonSeasonalCharm
                    charm={seasonalEvent.buttonCharm}
                    accent={seasonalEvent.accent}
                    accentSecondary={seasonalEvent.accentSecondary}
                  />
                )}
                {isStreaming ? (
                  <button
                    type="button"
                    onClick={onStopStreaming}
                    className="w-9 h-9 flex items-center justify-center rounded-full bg-[var(--clavion-ink)] hover:opacity-85 text-[var(--clavion-bg)] active:scale-95 transition-all cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
                    aria-label="Stop generating"
                    title="Stop generating"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                  </button>
                ) : text.trim() || attachments.length > 0 ? (
                  <button
                    type="button"
                    onClick={handleSubmit}
                    disabled={transcribing}
                    className="w-9 h-9 flex items-center justify-center rounded-full bg-[var(--clavion-ink)] hover:opacity-85 text-[var(--clavion-bg)] disabled:opacity-45 active:scale-95 transition-all cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
                    aria-label="Send message"
                  >
                    <ArrowUp className="w-[18px] h-[18px]" strokeWidth={2.2} />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenLiveStudio}
                    className="w-9 h-9 flex items-center justify-center rounded-full bg-[var(--clavion-ink)] hover:opacity-85 text-[var(--clavion-bg)] active:scale-95 transition-all cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
                    aria-label="Open Clavion Voice Mode"
                    title="Voice Mode"
                  >
                    <AudioLines className="w-[18px] h-[18px]" strokeWidth={2} />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {attachError && (
          <div className="px-2 pt-1 text-center text-[11.5px] text-[var(--clavion-error-accent)]">
            {attachError}
          </div>
        )}
      </div>

      {lightboxAtt && lightboxAtt.previewUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Image preview: ${lightboxAtt.name}`}
          onClick={() => setLightboxAtt(null)}
          className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl max-h-[90vh] flex flex-col items-center gap-3"
          >
            <div className="w-full flex items-center justify-between gap-4 text-white/90 text-xs px-1">
              <div className="truncate font-medium">
                {lightboxAtt.name}{' '}
                <span className="text-white/60 tabular-nums">({formatBytes(lightboxAtt.size)})</span>
              </div>
              <button
                type="button"
                onClick={() => setLightboxAtt(null)}
                className="p-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white transition-colors cursor-pointer"
                aria-label="Close image preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={lightboxAtt.previewUrl}
              alt={lightboxAtt.name}
              referrerPolicy="no-referrer"
              className="max-w-full max-h-[80vh] rounded-2xl object-contain border border-white/15 shadow-2xl bg-black/40"
            />
          </div>
        </div>
      )}

      {mobileSheetOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Composer options"
            data-testid="mobile-composer-sheet"
            onClick={() => setMobileSheetOpen(false)}
            className="sm:hidden fixed inset-0 z-[90] flex items-end justify-center clavion-overlay-enter"
            style={{ backgroundColor: 'var(--clavion-overlay)', backdropFilter: 'blur(4px)' }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
              className="w-full max-h-[84dvh] flex flex-col rounded-t-[28px] border-t border-[var(--clavion-border-strong)] bg-[var(--clavion-surface-elevated)] clavion-sheet-enter"
            >
              <div className="shrink-0 pt-2.5 pb-1 px-5">
                <div className="w-9 h-1 rounded-full bg-[var(--clavion-border-strong)] mx-auto mb-3" />
                <div className="flex items-center justify-between">
                  <h2 className="text-[15px] font-semibold tracking-tight text-[var(--clavion-ink)]">
                    Add &amp; Customize
                  </h2>
                  <button
                    type="button"
                    onClick={() => setMobileSheetOpen(false)}
                    aria-label="Close options"
                    className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-subtle)] hover:text-[var(--clavion-ink)] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto overscroll-y-contain px-5 pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-6">
                {/* Quick Actions */}
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileSheetOpen(false);
                      fileInputRef.current?.click();
                    }}
                    className="min-h-[68px] rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-subtle)]/65 px-3.5 py-3 flex flex-col items-start justify-center gap-1.5 text-left active:scale-[0.98] transition-transform cursor-pointer"
                  >
                    <Paperclip className="w-[18px] h-[18px] text-[var(--clavion-accent-ink)]" />
                    <span className="text-[13px] font-medium text-[var(--clavion-ink)]">
                      Attach files
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMobileSheetOpen(false);
                      onOpenLiveStudio();
                    }}
                    className="min-h-[68px] rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-subtle)]/65 px-3.5 py-3 flex flex-col items-start justify-center gap-1.5 text-left active:scale-[0.98] transition-transform cursor-pointer"
                  >
                    <Radio className="w-[18px] h-[18px] text-[var(--clavion-accent-ink)]" />
                    <span className="text-[13px] font-medium text-[var(--clavion-ink)]">
                      Live studio
                    </span>
                  </button>
                </div>

                {/* Contextual prompt helpers */}
                {(onOpenPrompts || text.trim().length >= 8 || enhancedUndoText !== null) && (
                  <div className="rounded-2xl border border-[var(--clavion-border)] divide-y divide-[var(--clavion-border)]/70 overflow-hidden">
                    {text.trim().length >= 8 && !isStreaming && !recording && (
                      <button
                        type="button"
                        disabled={enhancing || transcribing}
                        onClick={() => {
                          setMobileSheetOpen(false);
                          void handleEnhancePrompt();
                        }}
                        className="w-full min-h-[50px] px-4 flex items-center justify-between text-left active:bg-[var(--clavion-surface-subtle)] disabled:opacity-50 cursor-pointer"
                      >
                        <span className="flex items-center gap-3 text-[13.5px] font-medium text-[var(--clavion-accent-ink)]">
                          {enhancing ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Wand2 className="w-4 h-4" />
                          )}
                          <span>{enhancing ? 'Enhancing prompt…' : 'Enhance prompt'}</span>
                        </span>
                        <ChevronRight className="w-4 h-4 text-[var(--clavion-ink-subtle)]" />
                      </button>
                    )}

                    {enhancedUndoText !== null && !enhancing && (
                      <button
                        type="button"
                        onClick={() => {
                          setText(enhancedUndoText);
                          setEnhancedUndoText(null);
                          setMobileSheetOpen(false);
                        }}
                        className="w-full min-h-[50px] px-4 flex items-center justify-between text-left active:bg-[var(--clavion-surface-subtle)] cursor-pointer"
                      >
                        <span className="flex items-center gap-3 text-[13.5px] font-medium text-[var(--clavion-ink)]">
                          <RotateCcw className="w-4 h-4 text-[var(--clavion-ink-muted)]" />
                          <span>Restore original prompt</span>
                        </span>
                      </button>
                    )}

                    {onOpenPrompts && (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileSheetOpen(false);
                          onOpenPrompts();
                        }}
                        className="w-full min-h-[50px] px-4 flex items-center justify-between text-left active:bg-[var(--clavion-surface-subtle)] cursor-pointer"
                      >
                        <span className="flex items-center gap-3 text-[13.5px] font-medium text-[var(--clavion-ink)]">
                          <Bookmark className="w-4 h-4 text-[var(--clavion-ink-muted)]" />
                          <span>Saved prompts</span>
                        </span>
                        <ChevronRight className="w-4 h-4 text-[var(--clavion-ink-subtle)]" />
                      </button>
                    )}
                  </div>
                )}

                {/* Mode selector */}
                <section className="space-y-2.5">
                  <div className="text-[11.5px] font-medium text-[var(--clavion-ink-subtle)] px-0.5">
                    Thinking Mode
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {MODE_OPTIONS.map((option) => {
                      const active = mode === option.id;
                      const OptionIcon = option.icon;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => {
                            onModeChange(option.id);
                            setMobileSheetOpen(false);
                          }}
                          className={`min-h-[46px] px-3.5 rounded-2xl border flex items-center justify-between gap-2 text-left transition-colors active:scale-[0.98] cursor-pointer ${
                            active
                              ? 'border-[var(--clavion-accent)]/40 bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                              : 'border-[var(--clavion-border)] bg-transparent text-[var(--clavion-ink)]'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <OptionIcon className="w-3.5 h-3.5 shrink-0 opacity-85" />
                            <span className="text-[13px] font-medium truncate">{option.label}</span>
                          </span>
                          {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Built-in tools */}
                <section className="space-y-2.5">
                  <div className="text-[11.5px] font-medium text-[var(--clavion-ink-subtle)] px-0.5">
                    Web &amp; Utilities
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {TOOL_OPTIONS.map((tool) => {
                      const Icon = tool.icon;
                      const active = toolPreset === tool.id;
                      return (
                        <button
                          key={tool.id}
                          type="button"
                          onClick={() => {
                            handleSelectTool(tool.id);
                            setMobileSheetOpen(false);
                          }}
                          className={`min-h-[46px] px-3.5 rounded-2xl border flex items-center justify-between gap-2 text-left transition-colors active:scale-[0.98] cursor-pointer ${
                            active
                              ? 'border-[var(--clavion-accent)]/40 bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                              : 'border-[var(--clavion-border)] bg-transparent text-[var(--clavion-ink)]'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <Icon className="w-3.5 h-3.5 shrink-0 opacity-85" />
                            <span className="text-[13px] font-medium truncate">{tool.label}</span>
                          </span>
                          {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Reasoning Effort */}
                {onThinkingEffortChange && (
                  <section className="space-y-2.5">
                    <div className="text-[11.5px] font-medium text-[var(--clavion-ink-subtle)] px-0.5">
                      Reasoning Effort
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {THINKING_EFFORT_OPTIONS.map((option) => {
                        const active = thinkingEffort === option.id;
                        return (
                          <button
                            key={option.id}
                            type="button"
                            onClick={() => {
                              onThinkingEffortChange(option.id);
                              setMobileSheetOpen(false);
                            }}
                            className={`min-h-[44px] px-2.5 rounded-2xl border flex items-center justify-between gap-1 text-left transition-colors active:scale-[0.98] cursor-pointer ${
                              active
                                ? 'border-[var(--clavion-accent)]/40 bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                                : 'border-[var(--clavion-border)] bg-transparent text-[var(--clavion-ink)]'
                            }`}
                          >
                            <span className="text-[12.5px] font-medium truncate">{option.label}</span>
                            {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* Response Style */}
                {onResponseStyleChange && (
                  <section className="space-y-2.5">
                    <div className="text-[11.5px] font-medium text-[var(--clavion-ink-subtle)] px-0.5">
                      Response Style
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {RESPONSE_STYLE_OPTIONS.map((option) => {
                        const active = responseStyle === option.id;
                        return (
                          <button
                            key={option.id}
                            type="button"
                            onClick={() => {
                              onResponseStyleChange(option.id);
                              setMobileSheetOpen(false);
                            }}
                            className={`min-h-[44px] px-3.5 rounded-2xl border flex items-center justify-between gap-2 text-left transition-colors active:scale-[0.98] cursor-pointer ${
                              active
                                ? 'border-[var(--clavion-accent)]/40 bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                                : 'border-[var(--clavion-border)] bg-transparent text-[var(--clavion-ink)]'
                            }`}
                          >
                            <span className="text-[13px] font-medium truncate">{option.label}</span>
                            {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* Search Focus */}
                {onSearchFocusChange && (
                  <section className="space-y-2.5">
                    <div className="text-[11.5px] font-medium text-[var(--clavion-ink-subtle)] px-0.5">
                      Web Source Focus
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {SEARCH_FOCUS_OPTIONS.map((option) => {
                        const active = searchFocus === option.id;
                        return (
                          <button
                            key={option.id}
                            type="button"
                            onClick={() => {
                              onSearchFocusChange(option.id);
                              if (option.id !== 'all' && toolPreset === 'auto') {
                                handleSelectTool('search');
                              }
                              setMobileSheetOpen(false);
                            }}
                            className={`min-h-[44px] px-3.5 rounded-2xl border flex items-center justify-between gap-2 text-left transition-colors active:scale-[0.98] cursor-pointer ${
                              active
                                ? 'border-[var(--clavion-accent)]/40 bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                                : 'border-[var(--clavion-border)] bg-transparent text-[var(--clavion-ink)]'
                            }`}
                          >
                            <span className="text-[13px] font-medium truncate">{option.label}</span>
                            {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* AI Model selector */}
                {onPreferredModelChange && (
                  <section className="space-y-2.5">
                    <div className="text-[11.5px] font-medium text-[var(--clavion-ink-subtle)] px-0.5">
                      AI Model
                    </div>
                    <div className="rounded-2xl border border-[var(--clavion-border)] divide-y divide-[var(--clavion-border)]/70 overflow-hidden">
                      {ENGINE_OPTIONS.map((option) => {
                        const active = preferredModel === option.id;
                        return (
                          <button
                            key={option.id}
                            type="button"
                            onClick={() => {
                              onPreferredModelChange(option.id);
                              setMobileSheetOpen(false);
                            }}
                            className={`w-full min-h-[54px] px-4 py-2.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                              active
                                ? 'bg-[var(--clavion-accent-soft)]/70 text-[var(--clavion-accent-ink)]'
                                : 'text-[var(--clavion-ink)] active:bg-[var(--clavion-surface-subtle)]'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 text-[13px] font-medium">
                                <span className="truncate">{option.label}</span>
                                <span className="text-[11px] text-[var(--clavion-ink-subtle)] shrink-0">
                                  {option.badge}
                                </span>
                              </div>
                              <div className="text-[11.5px] text-[var(--clavion-ink-subtle)] truncate mt-0.5">
                                {option.hint}
                              </div>
                            </div>
                            {active && <Check className="w-4 h-4 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* Mobile Plugins quick-picker */}
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between px-0.5">
                    <span className="text-[11.5px] font-medium text-[var(--clavion-ink-subtle)]">
                      Plugins
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileSheetOpen(false);
                        onOpenWorkbench('plugins');
                      }}
                      className="text-[11.5px] font-medium text-[var(--clavion-accent-ink)] cursor-pointer"
                    >
                      Browse all
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {[...pickerPlugins.enabledEco.slice(0, 4), ...pickerPlugins.recommended]
                      .slice(0, 6)
                      .map((plugin) => {
                        const isPinned = pickerPlugins.pinnedSet.has(plugin.id);
                        return (
                          <button
                            key={plugin.id}
                            type="button"
                            onClick={() => {
                              if (isPinned) {
                                unpinPluginFromComposer(plugin.id);
                              } else {
                                pinPluginToComposer(plugin.id);
                                setOpenPluginPopoverId(plugin.id);
                              }
                              setMobileSheetOpen(false);
                            }}
                            className={`min-h-[46px] px-2.5 rounded-2xl border flex items-center justify-between gap-2 text-left transition-colors active:scale-[0.98] cursor-pointer ${
                              isPinned
                                ? 'border-[var(--clavion-accent)]/45 bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                                : 'border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-ink)]'
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <PluginBrandLogo plugin={plugin} size="xs" />
                              <span className="text-[12.5px] font-medium truncate">
                                {plugin.name}
                              </span>
                            </span>
                            {isPinned ? (
                              <Check className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <Plus className="w-3.5 h-3.5 opacity-60 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                  </div>
                </section>

                {/* Clean Studio Access */}
                <section className="space-y-2.5">
                  <div className="text-[11.5px] font-medium text-[var(--clavion-ink-subtle)] px-0.5">
                    Workspace
                  </div>
                  <div className="rounded-2xl border border-[var(--clavion-border)] divide-y divide-[var(--clavion-border)]/70 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => {
                        setMobileSheetOpen(false);
                        onOpenWorkbench('frontier');
                      }}
                      className="w-full min-h-[54px] px-4 py-2.5 flex items-center justify-between gap-3 text-left text-[var(--clavion-ink)] active:bg-[var(--clavion-surface-subtle)] cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <LayoutGrid className="w-[18px] h-[18px] text-[var(--clavion-ink-muted)] shrink-0" />
                        <div className="min-w-0">
                          <div className="text-[13px] font-medium leading-tight">Clavion Studio</div>
                          <div className="text-[11.5px] text-[var(--clavion-ink-subtle)] truncate mt-0.5">
                            Workspace, slides, data, research &amp; media
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[var(--clavion-ink-subtle)] shrink-0" />
                    </button>
                  </div>
                </section>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
