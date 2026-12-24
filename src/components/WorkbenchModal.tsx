import {
  Atom,
  BarChart3,
  Bot,
  Brain,
  Calculator,
  Check,
  Cloud,
  Compass,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  Film,
  FlaskConical,
  Headphones,
  Image as ImageIcon,
  Kanban,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  Palette,
  PanelRightOpen,
  PenTool,
  Plug,
  Presentation,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
  Table2,
  Volume2,
  X,
  Youtube,
} from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ChangeEvent, type MouseEvent as ReactMouseEvent } from 'react';
import { authFetch } from '../lib/adminApi';
import { fetchVoiceCatalogCached } from '../lib/voiceCatalog';
import type {
  ArtifactItem,
  CitationItem,
  StreamEvent,
  VoiceCatalogItem,
  YouTubeAssistantContext,
  YouTubeChannelProfile,
  MemoryItemRecord,
} from '../types/clavion';
import type { CustomAgent } from '../lib/agentStore';
import { CodeSandboxPanel } from './CodeSandbox';

const YouTubeClonerPanel = lazy(() =>
  import('./YouTubeClonerPanel').then((m) => ({ default: m.YouTubeClonerPanel })),
);
const VideoEditorPanel = lazy(() =>
  import('./VideoEditorPanel').then((m) => ({ default: m.VideoEditorPanel })),
);
const ApexCorePanel = lazy(() =>
  import('./ApexCorePanel').then((m) => ({ default: m.ApexCorePanel })),
);
const PluginsPanel = lazy(() =>
  import('./PluginsPanel').then((m) => ({ default: m.PluginsPanel })),
);
const FrontierPanel = lazy(() =>
  import('./FrontierPanel').then((m) => ({ default: m.FrontierPanel })),
);
const AutopilotStudioPanel = lazy(() =>
  import('./AutopilotStudioPanel').then((m) => ({ default: m.AutopilotStudioPanel })),
);
const GoogleWorkspacePanel = lazy(() =>
  import('./GoogleWorkspacePanel').then((m) => ({ default: m.GoogleWorkspacePanel })),
);
const CustomAgentsPanel = lazy(() =>
  import('./CustomAgentsPanel').then((m) => ({ default: m.CustomAgentsPanel })),
);
const SlideDeckStudioPanel = lazy(() =>
  import('./SlideDeckStudioPanel').then((m) => ({ default: m.SlideDeckStudioPanel })),
);
const DataLabPanel = lazy(() =>
  import('./DataLabPanel').then((m) => ({ default: m.DataLabPanel })),
);
const IntelligentUIWidget = lazy(() =>
  import('./IntelligentUIWidget').then((m) => ({ default: m.IntelligentUIWidget })),
);
const VirtualLabPanel = lazy(() =>
  import('./VirtualLabPanel').then((m) => ({ default: m.VirtualLabPanel })),
);
const ClavionSpacePanel = lazy(() =>
  import('./ClavionSpacePanel').then((m) => ({ default: m.ClavionSpacePanel })),
);
const CreativeStudioHub = lazy(() =>
  import('./CreativeStudioHub').then((m) => ({ default: m.CreativeStudioHub })),
);
const ActionRunnerPanel = lazy(() =>
  import('./ActionRunnerPanel').then((m) => ({ default: m.ActionRunnerPanel })),
);

export type LabTab =
  | 'action_runner'
  | 'intelligent_ui'
  | 'virtual_lab'
  | 'clavion_space'
  | 'creative_studio'
  | 'workspace'
  | 'custom_agents'
  | 'slides'
  | 'data_lab'
  | 'autopilot'
  | 'frontier'
  | 'plugins'
  | 'apex_core'
  | 'youtube'
  | 'video_editor'
  | 'deep_research'
  | 'tts'
  | 'visual_studio'
  | 'structured'
  | 'decision'
  | 'podcast'
  | 'agents'
  | 'vision_ui';

type LabGroupId = 'intelligence' | 'creative' | 'voice' | 'core';

const LAB_GROUPS: Array<{
  id: LabGroupId;
  label: string;
  tabs: LabTab[];
}> = [
  { id: 'intelligence', label: 'Assistant & Research', tabs: ['clavion_space', 'action_runner', 'intelligent_ui', 'virtual_lab', 'workspace', 'custom_agents', 'autopilot', 'frontier', 'deep_research', 'agents', 'decision'] },
  { id: 'creative', label: 'Video & Design', tabs: ['creative_studio', 'slides', 'data_lab', 'youtube', 'video_editor', 'visual_studio', 'vision_ui'] },
  { id: 'voice', label: 'Voice & Audio', tabs: ['tts', 'podcast'] },
  { id: 'core', label: 'Tools & Helpers', tabs: ['plugins', 'apex_core', 'structured'] },
];

const STUDIO_TAB_META: Record<LabTab, { label: string; subtitle: string }> = {
  action_runner: {
    label: 'Action Runner',
    subtitle: 'Plan multi-step workspace actions and approve every step before Clavion executes it.',
  },
  intelligent_ui: {
    label: 'Intelligent UI',
    subtitle: 'Launch working Calculators, EMI planners, live Chart.js dashboards, mini games, and focus timers right inside Clavion.',
  },
  virtual_lab: {
    label: '3D Virtual Lab',
    subtitle: 'Explore interactive Three.js 3D models of the Solar System, Bohr Atom, Wave Interference, and DNA Helix.',
  },
  clavion_space: {
    label: 'Clavion Space',
    subtitle: 'Collaborative workspace for co-editing documents, presentations, interactive pages, Kanban tasks, and team notes.',
  },
  creative_studio: {
    label: 'Creative Studio',
    subtitle: 'Unified hub for Image, Video, Animation Lab, Voice Studio, Podcast, and Audio Step Sequencer workflows.',
  },
  workspace: {
    label: 'Google Workspace',
    subtitle: 'Search your real Google Drive, read Gmail & save draft replies, and view or create Calendar events with confirmation.',
  },
  custom_agents: {
    label: 'Custom AI Agents',
    subtitle: 'Build specialist assistants with custom roles, instructions, default modes, models, and pinned plugins.',
  },
  slides: {
    label: 'Slide Deck Studio',
    subtitle: 'Generate interactive HTML/SVG presentation decks with themes, speaker notes, inline editing, and PDF/HTML export.',
  },
  data_lab: {
    label: 'Data & CSV Lab',
    subtitle: 'Upload or paste CSV/TSV/JSON for instant profiling, anomaly detection, interactive Chart.js charts, and AI analyst insights.',
  },
  autopilot: {
    label: 'Multi-AI & Factory',
    subtitle: 'Run 3 different AI minds together with fact-checking, or turn one idea into script, film, SRT & MP3 voiceover.',
  },
  frontier: {
    label: 'Smart Assistant',
    subtitle: 'Have a deeper conversation with live web search, code checks, and maps.',
  },
  deep_research: {
    label: 'Deep Research',
    subtitle: 'Dig into any topic across multiple sources and get a clear summary.',
  },
  agents: {
    label: 'Team Review',
    subtitle: 'Get research, planning, review, and a final draft all in one go.',
  },
  decision: {
    label: 'Decision Helper',
    subtitle: 'Weigh pros, cons, and options clearly before you choose.',
  },
  youtube: {
    label: 'YouTube Helper',
    subtitle: 'Find video ideas, write scripts, and craft titles that click.',
  },
  video_editor: {
    label: 'Video Editor',
    subtitle: 'Combine clips, images, voiceover, color looks, and smooth cuts.',
  },
  visual_studio: {
    label: 'Visual Studio',
    subtitle: 'Create clean illustrations, tune photo colors, or remove backgrounds.',
  },
  vision_ui: {
    label: 'Screenshot to Code',
    subtitle: 'Turn any UI screenshot or sketch into a working web layout.',
  },
  tts: {
    label: 'Voice Studio',
    subtitle: 'Turn long or short scripts into warm, natural voices and save MP3 or WAV.',
  },
  podcast: {
    label: 'Podcast Summary',
    subtitle: 'Turn any article or set of notes into a natural two-person chat.',
  },
  plugins: {
    label: 'Free Tools',
    subtitle: 'Switch built-in helpers for search, writing, media, and documents.',
  },
  apex_core: {
    label: 'Advanced Lab',
    subtitle: 'Extra workspace tools for memory, safety checks, and fast helpers.',
  },
  structured: {
    label: 'Notes to Table',
    subtitle: 'Turn messy notes or transcripts into clean checklists, tables, or JSON.',
  },
};

const FALLBACK_STUDIO_VOICES: VoiceCatalogItem[] = [
  { id: 'kore', display_name: 'Kore', gender: 'female', language_code: 'en-US', accent: 'General American', persona: 'News & Podcast Host', description: 'Firm, direct, and authoritative voice.' },
  { id: 'puck', display_name: 'Puck', gender: 'male', language_code: 'en-US', accent: 'General American', persona: 'Upbeat Conversationalist', description: 'Lively, expressive, and clear conversational voice.' },
  { id: 'charon', display_name: 'Charon', gender: 'male', language_code: 'en-US', accent: 'General American', persona: 'Informative Narrator', description: 'Steady, deep, composed studio voice.' },
  { id: 'fenrir', display_name: 'Fenrir', gender: 'male', language_code: 'en-US', accent: 'General American', persona: 'Dramatic Storyteller', description: 'Bold, resonant, and cinematic presence.' },
  { id: 'zephyr', display_name: 'Zephyr', gender: 'female', language_code: 'en-US', accent: 'General American', persona: 'Bright Assistant', description: 'Warm, luminous, and welcoming tone.' },
  { id: 'aoede', display_name: 'Aoede', gender: 'female', language_code: 'en-US', accent: 'General American', persona: 'Breezy Presenter', description: 'Natural, smooth, and articulate delivery.' },
];

const TTS_STYLE_PRESETS: Array<{ id: string; label: string; style: string }> = [
  { id: 'studio', label: 'Natural Studio', style: 'Clear, warm, articulate studio narration' },
  { id: 'supernatural', label: 'Cinematic Mystery', style: 'Haunting, atmospheric, mysterious cinematic narrator' },
  { id: 'storyteller', label: 'Audiobook Storyteller', style: 'Expressive, immersive, nuanced storytelling voice' },
  { id: 'news', label: 'News & Documentary', style: 'Authoritative, crisp, balanced broadcast anchor' },
  { id: 'calm', label: 'Calm & Meditative', style: 'Soft, slow, tranquil, soothing voice' },
  { id: 'energetic', label: 'Energetic Presenter', style: 'Lively, enthusiastic, bright presenter voice' },
];

function createAudioBlobUrlFromBase64(base64: string, mimeType: string): string {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return URL.createObjectURL(new Blob([bytes], { type: mimeType }));
}

function formatLangLabel(code: string): string {
  const labels: Record<string, string> = {
    'bn-IN': 'Bengali (bn-IN)',
    'en-US': 'English US (en-US)',
    'en-GB': 'English UK (en-GB)',
    'en-IN': 'English India (en-IN)',
    'en-AU': 'English AU (en-AU)',
    'hi-IN': 'Hindi (hi-IN)',
    'ar-EG': 'Arabic Egypt (ar-EG)',
    'ar-001': 'Arabic Modern (ar-001)',
    'es-ES': 'Spanish (es-ES)',
    'fr-FR': 'French (fr-FR)',
    'de-DE': 'German (de-DE)',
    'ja-JP': 'Japanese (ja-JP)',
    'ko-KR': 'Korean (ko-KR)',
    'pt-BR': 'Portuguese BR (pt-BR)',
    'zh-CN': 'Chinese (zh-CN)',
  };
  return labels[code] || code;
}
type StructuredPreset = 'action_plan' | 'decision_matrix' | 'data_table' | 'code_audit';
type DecisionQuestionType = 'noul' | 'choice' | 'score';

interface WorkbenchModalProps {
  open: boolean;
  initialTab?: LabTab;
  onClose: () => void;
  onOpenArtifact?: (artifact: ArtifactItem) => void;
  clonedChannel?: YouTubeChannelProfile | null;
  youtubeAssistantActive?: boolean;
  onYouTubeChannelCloned?: (profile: YouTubeChannelProfile, activateAssistant?: boolean) => void;
  onToggleYouTubeAssistant?: (active: boolean) => void;
  onClearYouTubeChannel?: () => void;
  onSendPromptToChat?: (prompt: string) => void;
  memories?: MemoryItemRecord[];
  recentTurns?: Array<{ role: 'user' | 'assistant'; content: string }>;
  activeYoutubeContext?: YouTubeAssistantContext;
  onReconnectWorkspace?: () => Promise<string | null>;
  isConnectingWorkspace?: boolean;
  onActivateAgent?: (agent: CustomAgent, useStarterPrompt?: boolean) => void;
  onDraftPromptToChat?: (text: string) => void;
}

export function WorkbenchModal({
  open,
  initialTab = 'deep_research',
  onClose,
  onOpenArtifact,
  clonedChannel,
  youtubeAssistantActive = false,
  onYouTubeChannelCloned,
  onToggleYouTubeAssistant,
  onClearYouTubeChannel,
  onSendPromptToChat,
  memories = [],
  recentTurns = [],
  activeYoutubeContext,
  onReconnectWorkspace,
  isConnectingWorkspace = false,
  onActivateAgent,
  onDraftPromptToChat,
}: WorkbenchModalProps) {
  const [localClonedChannel, setLocalClonedChannel] = useState<YouTubeChannelProfile | null>(null);
  const [localAssistantActive, setLocalAssistantActive] = useState(false);
  const effectiveClonedChannel =
    clonedChannel !== undefined ? clonedChannel : localClonedChannel;
  const effectiveAssistantActive = onToggleYouTubeAssistant
    ? youtubeAssistantActive
    : localAssistantActive;
  const [tab, setTab] = useState<LabTab>(initialTab);
  const [railFilter, setRailFilter] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(true);

  // Deep Research Report Pipeline state
  const [researchTopic, setResearchTopic] = useState('');
  const [researchRunning, setResearchRunning] = useState(false);
  const [researchStage, setResearchStage] = useState('');
  const [researchPlan, setResearchPlan] = useState<Array<{ angle: string; query: string }>>([]);
  const [researchFindings, setResearchFindings] = useState<Array<{ angle: string; summary: string }>>([]);
  const [researchReport, setResearchReport] = useState('');
  const [researchCitations, setResearchCitations] = useState<CitationItem[]>([]);
  const [researchCopied, setResearchCopied] = useState(false);

  // Structured Extractor state
  const [structPreset, setStructPreset] = useState<StructuredPreset>('action_plan');
  const [structInput, setStructInput] = useState('');
  const [structLoading, setStructLoading] = useState(false);
  const [structResult, setStructResult] = useState<Record<string, unknown> | null>(null);
  const [structCopied, setStructCopied] = useState(false);

  // Calibrated Decision state (gemini-decision-2)
  const [decInput, setDecInput] = useState('');
  const [decQuestion, setDecQuestion] = useState('');
  const [decType, setDecType] = useState<DecisionQuestionType>('noul');
  const [decOptionsRaw, setDecOptionsRaw] = useState('Approve, Needs review, Reject');
  const [decRubricRaw, setDecRubricRaw] = useState(
    'Weak evidence, Partial alignment, Strong evidence, Ready to execute',
  );
  const [decLoading, setDecLoading] = useState(false);
  const [decResult, setDecResult] = useState<Record<string, unknown> | null>(null);

  // Full Voice Directory + Text-to-Speech Generator state
  const [voices, setVoices] = useState<VoiceCatalogItem[]>(FALLBACK_STUDIO_VOICES);
  const [voiceLanguages, setVoiceLanguages] = useState<string[]>(['en-US', 'bn-IN']);
  const [voicesLoading, setVoicesLoading] = useState(false);

  const [ttsText, setTtsText] = useState('');
  const [ttsVoice, setTtsVoice] = useState('kore');
  const [ttsSearch, setTtsSearch] = useState('');
  const [ttsLangFilter, setTtsLangFilter] = useState<string>('all');
  const [ttsGenderFilter, setTtsGenderFilter] = useState<string>('all');
  const [ttsStylePreset, setTtsStylePreset] = useState('studio');
  const [ttsStyle, setTtsStyle] = useState(TTS_STYLE_PRESETS[0].style);
  const [ttsFormat, setTtsFormat] = useState<'mp3' | 'wav'>('mp3');
  const [ttsLoading, setTtsLoading] = useState(false);
  const [ttsProgress, setTtsProgress] = useState<{
    completed: number;
    total: number;
    percent: number;
    stage: string;
  } | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const [ttsResult, setTtsResult] = useState<{
    src: string;
    ext: 'mp3' | 'wav';
    voiceName: string;
    wordCount?: number;
  } | null>(null);

  // Podcast Audio Overview state (gemini-3.8-flash-tts)
  const [podSource, setPodSource] = useState('');
  const [podHostVoice, setPodHostVoice] = useState('puck');
  const [podCoHostVoice, setPodCoHostVoice] = useState('kore');
  const [podLoading, setPodLoading] = useState(false);
  const [podAudio, setPodAudio] = useState<{ src: string; ext: 'mp3' | 'wav' } | null>(null);
  const [podScript, setPodScript] = useState<Array<{ speaker: string; line: string }>>([]);

  // Multi-Agent Pipeline state (Pillar 3)
  const [agentGoal, setAgentGoal] = useState('');
  const [agentWebSearch, setAgentWebSearch] = useState(true);
  const [agentRunning, setAgentRunning] = useState(false);
  const [activeAgentStage, setActiveAgentStage] = useState<string>('');
  const [agentSteps, setAgentSteps] = useState<Array<{ agent: string; output: string }>>([]);
  const [agentFinalOutput, setAgentFinalOutput] = useState('');
  const [agentCitations, setAgentCitations] = useState<CitationItem[]>([]);

  // Vision UI-to-Code state (Pillar 4 + Pillar 2 Sandbox)
  const [visionImage, setVisionImage] = useState<{
    name: string;
    mimeType: string;
    size: number;
    base64: string;
    previewUrl: string;
  } | null>(null);
  const [visionPrompt, setVisionPrompt] = useState('');
  const [visionLoading, setVisionLoading] = useState(false);
  const [visionHtml, setVisionHtml] = useState('');

  // Clavion Visual Studio state (Text-to-SVG + Image Enhancer & Background Remover)
  const [studioMode, setStudioMode] = useState<'generate' | 'editor'>('generate');
  const [visualPrompt, setVisualPrompt] = useState('');
  const [visualStyle, setVisualStyle] = useState<'illustration' | 'diagram' | 'thumbnail' | 'icon' | 'poster'>('illustration');
  const [visualAspect, setVisualAspect] = useState<'16:9' | '1:1' | '4:3'>('16:9');
  const [visualLoading, setVisualLoading] = useState(false);
  const [visualSvg, setVisualSvg] = useState('');
  const [visualModelUsed, setVisualModelUsed] = useState('');

  const [editImgSrc, setEditImgSrc] = useState<string>('');
  const [editBrightness, setEditBrightness] = useState(100);
  const [editContrast, setEditContrast] = useState(100);
  const [editSaturation, setEditSaturation] = useState(100);
  const [removeBgEnabled, setRemoveBgEnabled] = useState(false);
  const [bgTolerance, setBgTolerance] = useState(34);
  const [bgSampleRgb, setBgSampleRgb] = useState<[number, number, number] | null>(null);
  const editCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedEditImageRef = useRef<HTMLImageElement | null>(null);

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setVoicesLoading(true);
    void fetchVoiceCatalogCached()
      .then((catalog) => {
        if (!active || !catalog || catalog.voices.length === 0) return;
        setVoices(catalog.voices);
        if (catalog.languages.length > 0) {
          setVoiceLanguages(catalog.languages);
        }
        setTtsVoice((prev) => {
          const found = catalog.voices.find((v) => v.id.toLowerCase() === prev.toLowerCase());
          return found ? found.id : catalog.voices[0].id;
        });
        setPodHostVoice((prev) => {
          const found = catalog.voices.find((v) => v.id.toLowerCase() === prev.toLowerCase());
          return found ? found.id : catalog.voices[0].id;
        });
        setPodCoHostVoice((prev) => {
          const found = catalog.voices.find((v) => v.id.toLowerCase() === prev.toLowerCase());
          return found ? found.id : catalog.voices[0].id;
        });
      })
      .finally(() => {
        if (active) setVoicesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open]);

  useEffect(() => {
    const src = ttsResult?.src;
    return () => {
      if (src && src.startsWith('blob:')) URL.revokeObjectURL(src);
    };
  }, [ttsResult?.src]);

  useEffect(() => {
    const src = podAudio?.src;
    return () => {
      if (src && src.startsWith('blob:')) URL.revokeObjectURL(src);
    };
  }, [podAudio?.src]);

  const filteredVoices = useMemo(() => {
    const q = ttsSearch.trim().toLowerCase();
    return voices.filter((v) => {
      if (ttsGenderFilter !== 'all' && (v.gender || '').toLowerCase() !== ttsGenderFilter) {
        return false;
      }
      if (ttsLangFilter === 'signature') {
        if (v.id.includes('-')) return false;
      } else if (ttsLangFilter !== 'all' && (v.language_code || '').toLowerCase() !== ttsLangFilter.toLowerCase()) {
        return false;
      }
      if (q) {
        const hay = `${v.id} ${v.display_name} ${v.language_code || ''} ${v.accent || ''} ${v.persona || ''} ${v.description || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [voices, ttsGenderFilter, ttsLangFilter, ttsSearch]);

  useEffect(() => {
    if (filteredVoices.length > 0 && !filteredVoices.some((v) => v.id === ttsVoice)) {
      setTtsVoice(filteredVoices[0].id);
    }
  }, [filteredVoices, ttsVoice]);

  const selectedTtsVoiceObj = useMemo(
    () => voices.find((v) => v.id === ttsVoice) || filteredVoices[0] || voices[0],
    [voices, filteredVoices, ttsVoice],
  );

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const runStructuredExtract = async () => {
    if (!structInput.trim()) return;
    setError(null);
    setStructLoading(true);
    try {
      const res = await authFetch('/api/structured', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input: structInput, preset: structPreset }),
      });
      const data = (await res.json().catch(() => ({}))) as { data?: Record<string, unknown>; error?: string };
      if (!res.ok || !data.data) {
        throw new Error(data.error || 'Structured extraction failed.');
      }
      setStructResult(data.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Structured extraction failed.');
    } finally {
      setStructLoading(false);
    }
  };

  const runDecisionAnalysis = async () => {
    if (!decInput.trim() || !decQuestion.trim()) return;
    setError(null);
    setDecLoading(true);
    try {
      const options = decOptionsRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const rubric = decRubricRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await authFetch('/api/decisions/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'custom',
          input: decInput,
          question: decQuestion,
          questionType: decType,
          options,
          rubric,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { answer?: Record<string, unknown>; error?: string };
      if (!res.ok || !data.answer) {
        throw new Error(data.error || 'Decision evaluation failed.');
      }
      setDecResult(data.answer);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Decision evaluation failed.');
    } finally {
      setDecLoading(false);
    }
  };

  const cancelTextToSpeech = () => {
    try {
      ttsAbortRef.current?.abort();
    } catch {
      // Ignore abort errors
    }
    ttsAbortRef.current = null;
    setTtsLoading(false);
    setTtsProgress(null);
  };

  const runTextToSpeech = async () => {
    if (!ttsText.trim() || ttsLoading) return;
    setError(null);
    setTtsLoading(true);
    setTtsProgress({
      completed: 0,
      total: Math.max(1, Math.ceil(ttsText.trim().length / 850)),
      percent: 2,
      stage: 'Starting speech synthesis…',
    });

    const abortController = new AbortController();
    ttsAbortRef.current = abortController;

    try {
      const res = await authFetch('/api/audio/tts/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: abortController.signal,
        body: JSON.stringify({
          text: ttsText.trim(),
          voiceName: ttsVoice,
          style: ttsStyle.trim(),
          format: ttsFormat,
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('text/event-stream') || !res.body) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || 'Speech generation failed.');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      interface TtsStreamDone {
        audioBase64?: string;
        mimeType?: string;
        format?: 'mp3' | 'wav';
        voiceName?: string;
        wordCount?: number;
      }
      let donePayload: TtsStreamDone | null = null;

      const processSseLine = (rawLine: string): TtsStreamDone | null => {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) return null;
        const jsonStr = line.slice(5).trim();
        if (!jsonStr) return null;
        let evt: TtsStreamDone & {
          type?: string;
          completed?: number;
          total?: number;
          percent?: number;
          stage?: string;
          error?: string;
        };
        try {
          evt = JSON.parse(jsonStr) as typeof evt;
        } catch {
          return null;
        }

        if (evt.type === 'progress') {
          setTtsProgress({
            completed: evt.completed ?? 0,
            total: evt.total ?? 1,
            percent: evt.percent ?? 5,
            stage: evt.stage || 'Synthesizing audio…',
          });
        } else if (evt.type === 'error') {
          throw new Error(evt.error || 'Speech generation failed.');
        } else if (evt.type === 'done') {
          return evt;
        }
        return null;
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const rawLine of lines) {
          const parsedDone = processSseLine(rawLine);
          if (parsedDone) donePayload = parsedDone;
        }
      }

      buffer += decoder.decode();
      if (buffer.trim()) {
        for (const rawLine of buffer.split('\n')) {
          const parsedDone = processSseLine(rawLine);
          if (parsedDone) donePayload = parsedDone;
        }
      }

      if (!donePayload?.audioBase64) {
        throw new Error('Speech generation ended without audio output.');
      }

      const mimeType =
        donePayload.mimeType || (ttsFormat === 'wav' ? 'audio/wav' : 'audio/mpeg');
      const ext: 'mp3' | 'wav' =
        donePayload.format === 'wav' || mimeType.includes('wav') ? 'wav' : 'mp3';
      const displayVoiceLabel = selectedTtsVoiceObj
        ? `${selectedTtsVoiceObj.display_name}${selectedTtsVoiceObj.language_code ? ` · ${selectedTtsVoiceObj.language_code}` : ''}`
        : donePayload.voiceName || ttsVoice;
      setTtsResult({
        src: createAudioBlobUrlFromBase64(donePayload.audioBase64, mimeType),
        ext,
        voiceName: displayVoiceLabel,
        wordCount: donePayload.wordCount,
      });
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        setError(err instanceof Error ? err.message : 'Speech generation failed.');
      }
    } finally {
      ttsAbortRef.current = null;
      setTtsLoading(false);
      setTtsProgress(null);
    }
  };

  const runPodcastOverview = async () => {
    if (!podSource.trim()) return;
    setError(null);
    setPodLoading(true);
    try {
      const res = await authFetch('/api/audio/podcast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: podSource,
          hostVoice: podHostVoice,
          coHostVoice: podCoHostVoice,
          format: 'mp3',
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        audioBase64?: string;
        mimeType?: string;
        format?: 'mp3' | 'wav';
        script?: Array<{ speaker: string; line: string }>;
        error?: string;
      };
      if (!res.ok || !data.audioBase64) {
        throw new Error(data.error || 'Podcast overview generation failed.');
      }
      const mimeType = data.mimeType || 'audio/mpeg';
      const ext: 'mp3' | 'wav' = data.format === 'wav' || mimeType.includes('wav') ? 'wav' : 'mp3';
      setPodAudio({
        src: createAudioBlobUrlFromBase64(data.audioBase64, mimeType),
        ext,
      });
      setPodScript(data.script ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Podcast generation failed.');
    } finally {
      setPodLoading(false);
    }
  };

  const runDeepResearch = async () => {
    if (!researchTopic.trim() || researchRunning) return;
    setError(null);
    setResearchRunning(true);
    setResearchStage('Planning parallel research waves…');
    setResearchPlan([]);
    setResearchFindings([]);
    setResearchReport('');
    setResearchCitations([]);

    try {
      const res = await authFetch('/api/research/deep', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: researchTopic.trim() }),
      });
      if (!res.ok || !res.body) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || 'Deep research pipeline failed.');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      const processBlock = (block: string) => {
        const line = block.split(/\r?\n/).find((l) => l.startsWith('data: '));
        if (!line) return;
        let ev: {
          type?: string;
          stage?: string;
          queries?: Array<{ angle: string; query: string }>;
          angle?: string;
          summary?: string;
          citations?: CitationItem[];
          reportMarkdown?: string;
          error?: string;
        };
        try {
          ev = JSON.parse(line.slice(6)) as typeof ev;
        } catch {
          return;
        }
        if (ev.type === 'research_stage' && ev.stage) {
          setResearchStage(ev.stage);
        } else if (ev.type === 'research_plan' && ev.queries) {
          setResearchPlan(ev.queries);
        } else if (ev.type === 'research_finding' && ev.angle && ev.summary) {
          setResearchFindings((prev) => [...prev, { angle: ev.angle!, summary: ev.summary! }]);
          if (ev.citations && ev.citations.length > 0) {
            setResearchCitations((prev) => {
              const seen = new Set(prev.map((c) => c.url));
              const merged = [...prev];
              for (const c of ev.citations!) {
                if (!seen.has(c.url)) {
                  seen.add(c.url);
                  merged.push(c);
                }
              }
              return merged;
            });
          }
        } else if (ev.type === 'research_done') {
          setResearchReport(ev.reportMarkdown || '');
          if (ev.citations && ev.citations.length > 0) setResearchCitations(ev.citations);
          setResearchStage('');
        } else if (ev.type === 'research_error') {
          throw new Error(ev.error || 'Deep research error.');
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const parts = buf.split(/\r?\n\r?\n/);
        buf = parts.pop() || '';
        for (const p of parts) processBlock(p);
      }
      if (buf.trim()) processBlock(buf);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Deep research pipeline failed.');
      setResearchStage('');
    } finally {
      setResearchRunning(false);
    }
  };

  const runAgentPipeline = async () => {
    if (!agentGoal.trim() || agentRunning) return;
    setError(null);
    setAgentRunning(true);
    setActiveAgentStage('Initializing agent pipeline');
    setAgentSteps([]);
    setAgentFinalOutput('');
    setAgentCitations([]);
    try {
      const res = await authFetch('/api/agent/orchestrate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goal: agentGoal.trim(),
          enableWebResearch: agentWebSearch,
        }),
      });
      if (!res.ok || !res.body) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || 'Multi-agent pipeline failed.');
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      const handleBlock = (block: string) => {
        const line = block.split(/\r?\n/).find((l) => l.startsWith('data: '));
        if (!line) return;
        let ev: {
          type?: string;
          agent?: string;
          output?: string;
          finalOutput?: string;
          citations?: CitationItem[];
          error?: string;
        };
        try {
          ev = JSON.parse(line.slice(6)) as typeof ev;
        } catch {
          return;
        }
        if (ev.type === 'agent_stage' && ev.agent) {
          setActiveAgentStage(`${ev.agent} Agent working…`);
        } else if (ev.type === 'agent_output' && ev.agent && ev.output) {
          setAgentSteps((prev) => [...prev, { agent: ev.agent!, output: ev.output! }]);
          if (ev.citations && ev.citations.length > 0) {
            setAgentCitations(ev.citations);
          }
        } else if (ev.type === 'agent_done') {
          setAgentFinalOutput(ev.finalOutput || '');
          if (ev.citations) setAgentCitations(ev.citations);
          setActiveAgentStage('');
        } else if (ev.type === 'agent_error') {
          throw new Error(ev.error || 'Agent execution failed.');
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const parts = buf.split(/\r?\n\r?\n/);
        buf = parts.pop() || '';
        for (const p of parts) handleBlock(p);
      }
      if (buf.trim()) handleBlock(buf);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Multi-agent pipeline failed.');
      setActiveAgentStage('');
    } finally {
      setAgentRunning(false);
    }
  };

  const handleVisionFileSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
      setError('Upload a PNG, JPG, or WebP UI screenshot or wireframe.');
      return;
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read image.'));
      reader.readAsDataURL(file);
    });
    setVisionImage({
      name: file.name,
      mimeType: file.type,
      size: file.size,
      base64: dataUrl.split(',')[1] || '',
      previewUrl: dataUrl,
    });
    setError(null);
  };

  const runVisionUiToCode = async () => {
    if (!visionImage || visionLoading) return;
    setError(null);
    setVisionLoading(true);
    setVisionHtml('');
    try {
      const prompt = [
        'Convert the attached UI screenshot/wireframe into a clean, responsive, self-contained HTML5 document using inline modern CSS so it renders accurately inside a browser iframe.',
        'Output ONLY one ```html fenced code block containing the complete HTML document.',
        visionPrompt.trim() ? `Additional refinements: ${visionPrompt.trim()}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      const res = await authFetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          mode: 'expert',
          attachments: [
            {
              name: visionImage.name,
              mimeType: visionImage.mimeType,
              size: visionImage.size,
              dataBase64: visionImage.base64,
            },
          ],
          history: [],
          memories: [],
          customInstructions: '',
          memoryEnabled: false,
        }),
      });
      if (!res.ok || !res.body) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || 'UI-to-Code synthesis failed.');
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      let rawText = '';
      const handleVisionBlock = (block: string) => {
        const line = block.split(/\r?\n/).find((l) => l.startsWith('data: '));
        if (!line) return;
        let ev: StreamEvent;
        try {
          ev = JSON.parse(line.slice(6)) as StreamEvent;
        } catch {
          return;
        }
        if (ev.type === 'token' && ev.text) rawText += ev.text;
        if (ev.type === 'error') throw new Error(ev.error || 'UI generation error.');
      };
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const blocks = buf.split(/\r?\n\r?\n/);
        buf = blocks.pop() || '';
        for (const block of blocks) {
          handleVisionBlock(block);
        }
      }
      buf += decoder.decode();
      if (buf.trim()) {
        handleVisionBlock(buf);
      }
      const htmlMatch = /```(?:html|htm)?\s*([\s\S]*?)```/i.exec(rawText);
      setVisionHtml((htmlMatch ? htmlMatch[1] : rawText).trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'UI-to-Code synthesis failed.');
    } finally {
      setVisionLoading(false);
    }
  };

  // Visual Studio handlers
  const runVisualGenerate = async () => {
    if (!visualPrompt.trim() || visualLoading) return;
    setError(null);
    setVisualLoading(true);
    setVisualSvg('');
    setVisualModelUsed('');
    try {
      const res = await authFetch('/api/studio/visual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: visualPrompt.trim(),
          style: visualStyle,
          aspect: visualAspect,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { svg?: string; modelUsed?: string; error?: string };
      if (!res.ok || !data.svg) {
        throw new Error(data.error || 'Visual generation failed.');
      }
      setVisualSvg(data.svg);
      setVisualModelUsed(data.modelUsed || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Visual generation failed.');
    } finally {
      setVisualLoading(false);
    }
  };

  const renderEditedCanvas = (
    img: HTMLImageElement,
    brightness: number,
    contrast: number,
    saturation: number,
    removeBg: boolean,
    tolerance: number,
    sampleRgb: [number, number, number] | null,
  ) => {
    const canvas = editCanvasRef.current;
    if (!canvas) return;
    const maxDim = 960;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const w = Math.max(1, Math.round((img.naturalWidth || 640) * scale));
    const h = Math.max(1, Math.round((img.naturalHeight || 480) * scale));
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, w, h);
    ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`;
    ctx.drawImage(img, 0, 0, w, h);
    ctx.filter = 'none';

    if (removeBg) {
      const imageData = ctx.getImageData(0, 0, w, h);
      const data = imageData.data;
      const targetR = sampleRgb ? sampleRgb[0] : data[0];
      const targetG = sampleRgb ? sampleRgb[1] : data[1];
      const targetB = sampleRgb ? sampleRgb[2] : data[2];
      const maxDist = tolerance * 2.2;
      const feather = Math.max(8, maxDist * 0.28);

      for (let i = 0; i < data.length; i += 4) {
        const dr = data[i] - targetR;
        const dg = data[i + 1] - targetG;
        const db = data[i + 2] - targetB;
        const dist = Math.sqrt(dr * dr + dg * dg + db * db);
        if (dist <= maxDist) {
          if (dist <= maxDist - feather) {
            data[i + 3] = 0;
          } else {
            const ratio = (dist - (maxDist - feather)) / feather;
            data[i + 3] = Math.round(data[i + 3] * Math.min(1, Math.max(0, ratio)));
          }
        }
      }
      ctx.putImageData(imageData, 0, 0);
    }
  };

  useEffect(() => {
    const img = loadedEditImageRef.current;
    if (!img || tab !== 'visual_studio' || studioMode !== 'editor') return;
    renderEditedCanvas(
      img,
      editBrightness,
      editContrast,
      editSaturation,
      removeBgEnabled,
      bgTolerance,
      bgSampleRgb,
    );
  }, [
    tab,
    studioMode,
    editImgSrc,
    editBrightness,
    editContrast,
    editSaturation,
    removeBgEnabled,
    bgTolerance,
    bgSampleRgb,
  ]);

  const handleEditorImageUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Upload a PNG, JPG, or WebP image to edit or remove background.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        loadedEditImageRef.current = img;
        setEditImgSrc(dataUrl);
        setBgSampleRgb(null);
        setError(null);
        renderEditedCanvas(
          img,
          editBrightness,
          editContrast,
          editSaturation,
          removeBgEnabled,
          bgTolerance,
          null,
        );
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleCanvasPickColor = (e: ReactMouseEvent<HTMLCanvasElement>) => {
    const canvas = editCanvasRef.current;
    const img = loadedEditImageRef.current;
    if (!canvas || !img) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.min(canvas.width - 1, Math.max(0, Math.floor(((e.clientX - rect.left) / rect.width) * canvas.width)));
    const y = Math.min(canvas.height - 1, Math.max(0, Math.floor(((e.clientY - rect.top) / rect.height) * canvas.height)));
    // Sample directly from unedited image coordinates so re-clicks remain accurate
    const off = document.createElement('canvas');
    off.width = canvas.width;
    off.height = canvas.height;
    const offCtx = off.getContext('2d');
    if (!offCtx) return;
    offCtx.filter = `brightness(${editBrightness}%) contrast(${editContrast}%) saturate(${editSaturation}%)`;
    offCtx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const px = offCtx.getImageData(x, y, 1, 1).data;
    setBgSampleRgb([px[0], px[1], px[2]]);
    setRemoveBgEnabled(true);
  };

  const downloadGeneratedVisualSvg = () => {
    if (!visualSvg) return;
    const blob = new Blob([visualSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'clavion-visual.svg';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const downloadGeneratedVisualPng = () => {
    if (!visualSvg) return;
    const svgDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(visualSvg)}`;
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = visualAspect === '1:1' ? 1024 : visualAspect === '4:3' ? 1200 : 1280;
      canvas.height = visualAspect === '1:1' ? 1024 : visualAspect === '4:3' ? 900 : 720;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const pngUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = pngUrl;
      a.download = 'clavion-visual.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
    };
    img.src = svgDataUrl;
  };

  const downloadEditedPng = () => {
    const canvas = editCanvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = 'clavion-edited.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const studioItems = [
    { id: 'clavion_space', label: 'Clavion Space', icon: <Kanban className="w-4 h-4 shrink-0" /> },
    { id: 'action_runner', label: 'Action Runner', icon: <ShieldCheck className="w-4 h-4 shrink-0" /> },
    { id: 'intelligent_ui', label: 'Intelligent UI', icon: <Calculator className="w-4 h-4 shrink-0" /> },
    { id: 'virtual_lab', label: '3D Virtual Lab', icon: <Atom className="w-4 h-4 shrink-0" /> },
    { id: 'creative_studio', label: 'Creative Studio', icon: <Film className="w-4 h-4 shrink-0" /> },
    { id: 'workspace', label: 'Google Workspace', icon: <Cloud className="w-4 h-4 shrink-0" /> },
    { id: 'custom_agents', label: 'Custom AI Agents', icon: <Sparkles className="w-4 h-4 shrink-0" /> },
    { id: 'slides', label: 'Slide Deck Studio', icon: <Presentation className="w-4 h-4 shrink-0" /> },
    { id: 'data_lab', label: 'Data & CSV Lab', icon: <BarChart3 className="w-4 h-4 shrink-0" /> },
    { id: 'autopilot', label: 'Multi-AI & Factory', icon: <Layers className="w-4 h-4 shrink-0" /> },
    { id: 'frontier', label: 'Smart Assistant', icon: <Brain className="w-4 h-4 shrink-0" /> },
    { id: 'deep_research', label: 'Deep Research', icon: <Compass className="w-4 h-4 shrink-0" /> },
    { id: 'agents', label: 'Team Review', icon: <Bot className="w-4 h-4 shrink-0" /> },
    { id: 'decision', label: 'Decision Helper', icon: <Scale className="w-4 h-4 shrink-0" /> },
    { id: 'youtube', label: 'YouTube Helper', icon: <Youtube className="w-4 h-4 shrink-0" /> },
    { id: 'video_editor', label: 'Video Editor', icon: <Film className="w-4 h-4 shrink-0" /> },
    { id: 'visual_studio', label: 'Visual Studio', icon: <Palette className="w-4 h-4 shrink-0" /> },
    { id: 'vision_ui', label: 'Screenshot to Code', icon: <ImageIcon className="w-4 h-4 shrink-0" /> },
    { id: 'tts', label: 'Voice Studio', icon: <Volume2 className="w-4 h-4 shrink-0" /> },
    { id: 'podcast', label: 'Podcast Summary', icon: <Headphones className="w-4 h-4 shrink-0" /> },
    { id: 'plugins', label: 'Free Tools', icon: <Plug className="w-4 h-4 shrink-0" /> },
    { id: 'apex_core', label: 'Advanced Lab', icon: <Cpu className="w-4 h-4 shrink-0" /> },
    { id: 'structured', label: 'Notes to Table', icon: <Table2 className="w-4 h-4 shrink-0" /> },
  ] as const;

  const activeTabMeta = STUDIO_TAB_META[tab];

  return (
    <div
      className={`fixed inset-0 z-50 flex backdrop-blur-md ${
        isFullscreen ? 'items-stretch justify-stretch sm:p-2.5 lg:p-3' : 'items-end sm:items-center justify-center sm:p-5'
      }`}
      style={{ backgroundColor: 'var(--clavion-overlay)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="workbench-title"
      onClick={onClose}
    >
      <div
        style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
        className={`w-full border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface-elevated)] overflow-hidden flex flex-col shadow-[inset_0_1px_0_0_var(--clavion-specular)] ${
          isFullscreen
            ? 'h-full sm:rounded-2xl'
            : 'max-w-6xl rounded-t-3xl sm:rounded-2xl h-[92vh] sm:h-[88vh]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Calm Studio Header */}
        <header className="flex items-center justify-between gap-4 px-5 sm:px-7 h-14 border-b border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)]/95 backdrop-blur-sm shrink-0">
          <div className="flex items-center gap-2.5 min-w-0 text-[13.5px]">
            <h2
              id="workbench-title"
              className="font-semibold tracking-[-0.015em] text-[var(--clavion-ink)] whitespace-nowrap shrink-0"
            >
              Clavion Studio
            </h2>
            <span className="hidden sm:inline text-[var(--clavion-ink-subtle)] shrink-0" aria-hidden="true">
              ·
            </span>
            <span className="hidden sm:inline text-xs text-[var(--clavion-ink-muted)] truncate">
              {activeTabMeta.label}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsFullscreen((prev) => !prev)}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg text-xs text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              aria-label={isFullscreen ? 'Switch to windowed view' : 'Expand to full screen'}
              title={isFullscreen ? 'Compact window' : 'Full screen workspace'}
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              <span>{isFullscreen ? 'Windowed' : 'Expand'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg text-xs font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              aria-label="Close intelligence lab"
            >
              <X className="w-4 h-4" />
              <span className="hidden sm:inline">Close</span>
            </button>
          </div>
        </header>

        {/* Compact Horizontal Studio Navigation for Mobile & Tablet */}
        <div className="lg:hidden px-4 py-2 border-b border-[var(--clavion-border)] bg-[var(--clavion-rail)] shrink-0">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {studioItems.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setError(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--clavion-surface-elevated)] text-[var(--clavion-ink)] font-semibold border border-[var(--clavion-border)] shadow-xs'
                      : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]/60 border border-transparent'
                  }`}
                >
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Main 2-Zone Studio Body: Calm Rail + Airy Canvas */}
        <div className="flex flex-1 min-h-0 overflow-hidden">
          <aside
            aria-label="Studio tools navigation"
            className="hidden lg:flex w-56 shrink-0 flex-col border-r border-[var(--clavion-border)] bg-[var(--clavion-rail)] overflow-y-auto px-3 py-4 space-y-5"
          >
            <div className="relative px-0.5">
              <Search className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={railFilter}
                onChange={(e) => setRailFilter(e.target.value)}
                placeholder="Find a tool…"
                aria-label="Filter studio tools"
                className="w-full h-8 pl-8 pr-7 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-xs text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]/60 focus:ring-2 focus:ring-[var(--clavion-accent)]/12 transition-colors"
              />
              {railFilter && (
                <button
                  type="button"
                  onClick={() => setRailFilter('')}
                  aria-label="Clear tool filter"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {LAB_GROUPS.map((grp) => {
              const q = railFilter.trim().toLowerCase();
              const visibleTabs = grp.tabs.filter((tabId) => {
                if (!q) return true;
                const item = studioItems.find((s) => s.id === tabId);
                return Boolean(item && (item.label.toLowerCase().includes(q) || STUDIO_TAB_META[tabId].subtitle.toLowerCase().includes(q)));
              });
              if (visibleTabs.length === 0) return null;
              return (
                <div key={grp.id} className="space-y-1">
                  <div className="px-2.5 pb-1 text-[11px] font-medium text-[var(--clavion-ink-subtle)]">
                    {grp.label}
                  </div>
                  <div className="space-y-0.5">
                    {visibleTabs.map((tabId) => {
                      const item = studioItems.find((s) => s.id === tabId);
                      if (!item) return null;
                      const active = tab === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          data-testid={`lab-tab-${item.id}`}
                          onClick={() => {
                            setTab(item.id);
                            setError(null);
                          }}
                          className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[12.5px] transition-colors whitespace-nowrap cursor-pointer ${
                            active
                              ? 'bg-[var(--clavion-surface-hover)] text-[var(--clavion-ink)] font-semibold'
                              : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]/60'
                          }`}
                        >
                          <span className={active ? 'text-[var(--clavion-ink)]' : 'text-[var(--clavion-ink-subtle)]'}>
                            {item.icon}
                          </span>
                          <span className="truncate">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </aside>

          <main className="relative flex-1 min-w-0 overflow-y-auto bg-[var(--clavion-bg)]">
            <div className={`${tab === 'plugins' ? 'max-w-[1380px]' : 'max-w-4xl'} mx-auto px-5 sm:px-8 lg:px-10 pt-7 pb-2 space-y-1`}>
              <h3 className="text-xl sm:text-2xl font-semibold tracking-[-0.025em] text-[var(--clavion-ink)]">
                {activeTabMeta.label}
              </h3>
              <p className="text-[13.5px] text-[var(--clavion-ink-muted)] leading-relaxed">
                {activeTabMeta.subtitle}
              </p>
            </div>

            <div className={`${tab === 'plugins' ? 'max-w-[1380px]' : tab === 'workspace' || tab === 'slides' || tab === 'data_lab' || tab === 'custom_agents' || tab === 'clavion_space' || tab === 'virtual_lab' || tab === 'creative_studio' ? 'max-w-5xl' : 'max-w-4xl'} mx-auto px-5 sm:px-8 lg:px-10 py-6 pb-14 space-y-6`}>
              {error && (
                <div className="rounded-xl border border-[var(--clavion-error-border)] bg-[var(--clavion-error-bg)] px-4 py-3 text-xs text-[var(--clavion-error-ink)]">
                  {error}
                </div>
              )}

          <Suspense
            fallback={
              <div className="py-20 flex items-center justify-center gap-2 text-xs text-[var(--clavion-ink-muted)]">
                <Loader2 className="w-4 h-4 animate-spin text-[var(--clavion-accent-ink)]" />
                <span>Loading tool…</span>
              </div>
            }
          >
          {tab === 'action_runner' && (
            <ActionRunnerPanel
              onJumpToTab={(target) => setTab(target)}
              onSendToChat={(prompt) => {
                onClose();
                if (onSendPromptToChat) {
                  onSendPromptToChat(prompt);
                } else {
                  window.setTimeout(() => {
                    window.dispatchEvent(new CustomEvent('clavion:draft-prompt', { detail: { text: prompt } }));
                  }, 40);
                }
              }}
            />
          )}

          {tab === 'intelligent_ui' && (
            <IntelligentUIWidget />
          )}

          {tab === 'virtual_lab' && (
            <VirtualLabPanel
              onAskClavion={(prompt) => {
                onClose();
                if (onSendPromptToChat) {
                  onSendPromptToChat(prompt);
                } else {
                  window.setTimeout(() => {
                    window.dispatchEvent(new CustomEvent('clavion:draft-prompt', { detail: { text: prompt } }));
                  }, 40);
                }
              }}
            />
          )}

          {tab === 'clavion_space' && (
            <ClavionSpacePanel
              onOpenSlidesStudio={() => setTab('slides')}
              onAskClavion={(prompt) => {
                onClose();
                if (onDraftPromptToChat) {
                  onDraftPromptToChat(prompt);
                } else if (onSendPromptToChat) {
                  onSendPromptToChat(prompt);
                }
              }}
            />
          )}

          {tab === 'creative_studio' && (
            <CreativeStudioHub onJumpToTab={(target) => setTab(target)} />
          )}

          {tab === 'workspace' && (
            <GoogleWorkspacePanel
              onReconnect={onReconnectWorkspace || (async () => null)}
              isConnecting={isConnectingWorkspace}
              onInsertIntoChat={(text) => {
                onClose();
                if (onDraftPromptToChat) {
                  onDraftPromptToChat(text);
                } else {
                  window.setTimeout(() => {
                    window.dispatchEvent(new CustomEvent('clavion:draft-prompt', { detail: { text } }));
                  }, 40);
                }
              }}
            />
          )}

          {tab === 'custom_agents' && (
            <CustomAgentsPanel
              onActivateAgent={(agent, useStarterPrompt) => {
                onActivateAgent?.(agent, useStarterPrompt);
                onClose();
              }}
            />
          )}

          {tab === 'slides' && (
            <SlideDeckStudioPanel
              onOpenArtifact={(title, language, content) => {
                onOpenArtifact?.({
                  id: `deck_${Date.now()}`,
                  title,
                  kind: 'html',
                  language,
                  content,
                });
                onClose();
              }}
            />
          )}

          {tab === 'data_lab' && (
            <DataLabPanel
              onOpenArtifact={(title, language, content) => {
                onOpenArtifact?.({
                  id: `data_report_${Date.now()}`,
                  title,
                  kind: language === 'markdown' ? 'markdown' : 'html',
                  language,
                  content,
                });
                onClose();
              }}
            />
          )}

          {tab === 'autopilot' && (
            <AutopilotStudioPanel
              onOpenArtifact={onOpenArtifact}
              onClose={onClose}
              onSendPromptToChat={onSendPromptToChat}
              onError={setError}
            />
          )}

          {tab === 'frontier' && (
            <FrontierPanel
              memories={memories}
              onOpenArtifact={onOpenArtifact}
              onSendPromptToChat={
                onSendPromptToChat
                  ? (chatPrompt) => {
                      onSendPromptToChat(chatPrompt);
                      onClose();
                    }
                  : undefined
              }
            />
          )}

          {tab === 'plugins' && (
            <PluginsPanel
              onSelectTab={(nextTab) => {
                setTab(nextTab);
                setError(null);
              }}
              onRunPluginPrompt={
                onSendPromptToChat
                  ? (pluginPrompt) => {
                      onSendPromptToChat(pluginPrompt);
                      onClose();
                    }
                  : undefined
              }
              onUsePluginInChat={(_pluginId, prompt) => {
                onClose();
                if (prompt) {
                  const needsUserInput = /:\s*$|\n\n$/.test(prompt);
                  if (needsUserInput || !onSendPromptToChat) {
                    window.setTimeout(() => {
                      window.dispatchEvent(
                        new CustomEvent('clavion:draft-prompt', { detail: { text: prompt } }),
                      );
                    }, 40);
                  } else {
                    onSendPromptToChat(prompt);
                  }
                } else {
                  window.setTimeout(() => {
                    window.dispatchEvent(new Event('clavion:focus-composer'));
                  }, 40);
                }
              }}
            />
          )}

          {tab === 'apex_core' && (
            <ApexCorePanel
              memories={memories}
              recentTurns={recentTurns}
              activeYoutubeContext={activeYoutubeContext}
              onSendPromptToChat={
                onSendPromptToChat
                  ? (chatPrompt) => {
                      onSendPromptToChat(chatPrompt);
                      onClose();
                    }
                  : undefined
              }
              onError={setError}
            />
          )}

          {tab === 'video_editor' && (
            <VideoEditorPanel
              onClose={onClose}
              onOpenArtifact={onOpenArtifact}
              onSendPromptToChat={
                onSendPromptToChat
                  ? (chatPrompt) => {
                      onSendPromptToChat(chatPrompt);
                      onClose();
                    }
                  : undefined
              }
            />
          )}

          {tab === 'youtube' && (
            <YouTubeClonerPanel
              clonedChannel={effectiveClonedChannel}
              assistantActive={effectiveAssistantActive}
              onChannelCloned={(prof, activate) => {
                if (onYouTubeChannelCloned) {
                  onYouTubeChannelCloned(prof, activate);
                } else {
                  setLocalClonedChannel(prof);
                  if (typeof activate === 'boolean') setLocalAssistantActive(activate);
                }
              }}
              onToggleAssistant={(active) => {
                if (onToggleYouTubeAssistant) {
                  onToggleYouTubeAssistant(active);
                } else {
                  setLocalAssistantActive(active);
                }
              }}
              onClearChannel={() => {
                if (onClearYouTubeChannel) {
                  onClearYouTubeChannel();
                } else {
                  setLocalClonedChannel(null);
                  setLocalAssistantActive(false);
                }
              }}
              onSendVoiceoverToTts={(voiceover, langHint) => {
                setTtsText(voiceover);
                if (/bengali|bangla|বাংলা/i.test(langHint)) {
                  setTtsLangFilter('bn-IN');
                }
                setError(null);
                setTab('tts');
              }}
              onSendPromptToVisualStudio={(prompt, style, aspect) => {
                setStudioMode('generate');
                setVisualPrompt(prompt);
                setVisualStyle(style);
                setVisualAspect(aspect);
                setError(null);
                setTab('visual_studio');
              }}
              onOpenArtifact={(artifact) => {
                onOpenArtifact?.(artifact);
                onClose();
              }}
              onDiscussInChat={
                onSendPromptToChat
                  ? (chatPrompt) => {
                      onSendPromptToChat(chatPrompt);
                      onClose();
                    }
                  : undefined
              }
              onError={setError}
            />
          )}
          </Suspense>

          {tab === 'tts' && (() => {
            const wordCount = ttsText.trim() ? ttsText.trim().split(/\s+/).length : 0;
            const estMinutes = Math.max(1, Math.round(wordCount / 145));
            const hasActiveVoiceFilter =
              ttsSearch.trim().length > 0 || ttsLangFilter !== 'all' || ttsGenderFilter !== 'all';

            return (
              <div
                className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
                data-testid="tts-studio-panel"
              >
                {/* Left Production Desk (Script + Live Progress + Audio Output) */}
                <div className="lg:col-span-7 space-y-4">
                  <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 sm:p-5 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--clavion-ink-muted)] tabular-nums">
                        <span className="font-semibold text-[var(--clavion-ink)]">Script</span>
                        <span aria-hidden="true">·</span>
                        <span>{wordCount.toLocaleString()} words</span>
                        {wordCount > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>~{estMinutes} min audio</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>{ttsText.length.toLocaleString()} chars</span>
                      </div>

                      <div className="flex items-center gap-3 text-xs">
                        <button
                          type="button"
                          onClick={() =>
                            setTtsText(
                              'Welcome to Clavion Studio. Where human curiosity meets crisp, expressive studio narration.',
                            )
                          }
                          className="text-[var(--clavion-accent-ink)] hover:underline cursor-pointer whitespace-nowrap"
                        >
                          English sample
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTtsLangFilter('bn-IN');
                            setTtsText(
                              'স্বাগতম ক্লাভিওন স্টুডিওতে। আপনার যেকোনো বাংলা বা ইংরেজি লেখা মুহূর্তেই বাস্তবসম্মত কণ্ঠে রূপান্তর করুন এবং এমপিথ্রি ডাউনলোড করুন।',
                            );
                          }}
                          className="text-[var(--clavion-accent-ink)] hover:underline cursor-pointer whitespace-nowrap"
                        >
                          বাংলা স্যাম্পল
                        </button>
                        {ttsText.length > 0 && !ttsLoading && (
                          <button
                            type="button"
                            onClick={() => setTtsText('')}
                            className="text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] cursor-pointer whitespace-nowrap"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>

                    <textarea
                      value={ttsText}
                      onChange={(e) => setTtsText(e.target.value)}
                      rows={11}
                      placeholder="Write or paste any length script — English, বাংলা, or multilingual (10,000+ words supported with automatic chapter chunking and seamless MP3/WAV stitching)…"
                      className="w-full min-h-[240px] rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-3.5 text-[13px] leading-relaxed text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)] resize-y"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      {ttsLoading && ttsProgress ? (
                        <div className="flex-1 min-w-[200px] space-y-1.5">
                          <div className="flex items-center justify-between text-xs text-[var(--clavion-ink-muted)] tabular-nums">
                            <span className="truncate">{ttsProgress.stage}</span>
                            <span className="font-mono-code font-medium shrink-0 ml-2">
                              {ttsProgress.percent}%
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-[var(--clavion-surface-subtle)] overflow-hidden">
                            <div
                              className="h-full bg-[var(--clavion-accent)] transition-all duration-300"
                              style={{ width: `${ttsProgress.percent}%` }}
                            />
                          </div>
                        </div>
                      ) : (
                        <span className="text-[11px] text-[var(--clavion-ink-subtle)]">
                          Unlimited length · Seamless multi-segment stitching
                        </span>
                      )}

                      <div className="flex items-center gap-2 ml-auto">
                        {ttsLoading && (
                          <button
                            type="button"
                            onClick={cancelTextToSpeech}
                            className="px-3.5 py-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-xs font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] cursor-pointer whitespace-nowrap"
                          >
                            Cancel
                          </button>
                        )}
                        <button
                          type="button"
                          data-testid="tts-generate-btn"
                          disabled={ttsLoading || !ttsText.trim()}
                          onClick={() => void runTextToSpeech()}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] disabled:opacity-50 text-[var(--clavion-accent-contrast)] text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors"
                        >
                          {ttsLoading ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Volume2 className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {ttsLoading
                              ? ttsProgress && ttsProgress.total > 1
                                ? `Part ${ttsProgress.completed}/${ttsProgress.total}…`
                                : 'Synthesizing Speech…'
                              : `Generate Speech (${ttsFormat.toUpperCase()})`}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {ttsResult && (
                    <div
                      data-testid="tts-result-card"
                      className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 sm:p-5 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="space-y-0.5 min-w-0">
                          <div className="text-xs font-semibold text-[var(--clavion-ink)] truncate">
                            {ttsResult.voiceName}
                          </div>
                          <div className="text-[11px] text-[var(--clavion-ink-muted)] tabular-nums">
                            Master Audio · {ttsResult.ext.toUpperCase()}
                            {ttsResult.wordCount ? ` · ${ttsResult.wordCount.toLocaleString()} words` : ''}
                          </div>
                        </div>
                        <a
                          data-testid="tts-download-btn"
                          href={ttsResult.src}
                          download={`clavion-tts-${ttsResult.voiceName.toLowerCase().replace(/[^a-z0-9_-]/g, '-')}.${ttsResult.ext}`}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--clavion-accent-soft)] text-xs font-semibold text-[var(--clavion-accent-ink)] hover:underline whitespace-nowrap shrink-0"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download .{ttsResult.ext.toUpperCase()}</span>
                        </a>
                      </div>
                      <audio controls src={ttsResult.src} className="w-full h-10" />
                    </div>
                  )}
                </div>

                {/* Right Casting & Delivery Panel */}
                <div className="lg:col-span-5 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 sm:p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--clavion-border)]">
                    <span className="text-xs font-semibold text-[var(--clavion-ink)]">
                      Voice Casting &amp; Delivery
                    </span>
                    <span className="text-[11px] text-[var(--clavion-ink-muted)] tabular-nums">
                      {voicesLoading
                        ? 'Loading…'
                        : `${filteredVoices.length.toLocaleString()} / ${voices.length.toLocaleString()} voices`}
                    </span>
                  </div>

                  {/* Search + Clear */}
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={ttsSearch}
                      onChange={(e) => setTtsSearch(e.target.value)}
                      placeholder="Search voice actor or language (bn-IN, en-US)…"
                      aria-label="Filter voices"
                      className="w-full pl-8 pr-8 py-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-xs text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
                    />
                    {ttsSearch && (
                      <button
                        type="button"
                        onClick={() => setTtsSearch('')}
                        aria-label="Clear voice search"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Language + Gender Segmented Filter */}
                  <div className="space-y-2.5">
                    <select
                      value={ttsLangFilter}
                      onChange={(e) => setTtsLangFilter(e.target.value)}
                      aria-label="Filter by language"
                      className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-3 py-2 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                    >
                      <option value="all">All Languages ({voices.length})</option>
                      <option value="signature">Signature Studio (Best)</option>
                      {voiceLanguages.map((lang) => (
                        <option key={lang} value={lang}>
                          {formatLangLabel(lang)}
                        </option>
                      ))}
                    </select>

                    <div
                      role="group"
                      aria-label="Filter by gender"
                      className="grid grid-cols-3 gap-1 p-1 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)]"
                    >
                      {(
                        [
                          { id: 'all', label: 'All Voices' },
                          { id: 'female', label: 'Female' },
                          { id: 'male', label: 'Male' },
                        ] as const
                      ).map((g) => {
                        const selected = ttsGenderFilter === g.id;
                        return (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() => setTtsGenderFilter(g.id)}
                            className={`py-1.5 px-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                              selected
                                ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)] font-semibold'
                                : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
                            }`}
                          >
                            {g.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Voice Actor Select */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="tts-voice-select"
                        className="text-[11px] font-medium text-[var(--clavion-ink-muted)]"
                      >
                        Voice Actor
                      </label>
                      {hasActiveVoiceFilter && (
                        <button
                          type="button"
                          onClick={() => {
                            setTtsSearch('');
                            setTtsLangFilter('all');
                            setTtsGenderFilter('all');
                          }}
                          className="text-[11px] text-[var(--clavion-accent-ink)] hover:underline cursor-pointer"
                        >
                          Reset filters
                        </button>
                      )}
                    </div>
                    <select
                      id="tts-voice-select"
                      value={ttsVoice}
                      onChange={(e) => setTtsVoice(e.target.value)}
                      className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-3 py-2 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                    >
                      {filteredVoices.length === 0 ? (
                        <option value={ttsVoice}>No matching voices — reset filters</option>
                      ) : (
                        filteredVoices.slice(0, 600).map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.display_name}
                            {v.language_code ? ` · ${v.language_code}` : ''}
                            {v.gender ? ` · ${v.gender}` : ''}
                            {v.accent ? ` (${v.accent})` : ''}
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  {/* Selected Voice Persona Spotlight */}
                  {selectedTtsVoiceObj && (
                    <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-rail)] p-3 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[var(--clavion-ink)]">
                          {selectedTtsVoiceObj.display_name}
                        </span>
                        <span className="text-[11px] font-mono-code text-[var(--clavion-ink-subtle)]">
                          {selectedTtsVoiceObj.id}
                        </span>
                      </div>
                      {(selectedTtsVoiceObj.persona || selectedTtsVoiceObj.description) && (
                        <p className="text-[11.5px] leading-relaxed text-[var(--clavion-ink-muted)]">
                          {selectedTtsVoiceObj.persona ? `${selectedTtsVoiceObj.persona} — ` : ''}
                          {selectedTtsVoiceObj.description || ''}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Output Format + Tone Preset + Delivery Direction */}
                  <div className="pt-2 border-t border-[var(--clavion-border)] space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <label
                          htmlFor="tts-format-select"
                          className="block text-[11px] font-medium text-[var(--clavion-ink-muted)]"
                        >
                          Export Format
                        </label>
                        <select
                          id="tts-format-select"
                          value={ttsFormat}
                          onChange={(e) => setTtsFormat(e.target.value as 'mp3' | 'wav')}
                          className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-3 py-2 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                        >
                          <option value="mp3">MP3 (192kbps Audio)</option>
                          <option value="wav">WAV (Lossless 24kHz)</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="block text-[11px] font-medium text-[var(--clavion-ink-muted)]">
                          Tone Preset
                        </label>
                        <select
                          value={ttsStylePreset}
                          onChange={(e) => {
                            const nextId = e.target.value;
                            setTtsStylePreset(nextId);
                            const found = TTS_STYLE_PRESETS.find((p) => p.id === nextId);
                            if (found) setTtsStyle(found.style);
                          }}
                          className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-3 py-2 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                        >
                          {TTS_STYLE_PRESETS.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-[var(--clavion-ink-muted)]">
                        Delivery Direction
                      </label>
                      <input
                        type="text"
                        value={ttsStyle}
                        onChange={(e) => setTtsStyle(e.target.value)}
                        maxLength={200}
                        placeholder="e.g. Deep cinematic narrator, warm friendly tone…"
                        className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-3 py-2 text-xs text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
                      />
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {tab === 'deep_research' && (
            <div className="space-y-3">
              <textarea
                value={researchTopic}
                onChange={(e) => setResearchTopic(e.target.value)}
                rows={3}
                placeholder="Enter any deep research topic (e.g. 'Compare PostgreSQL vs Firestore cost & latency at 10M MAU in 2026' or Bengali research questions)..."
                className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3 text-xs text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
              />

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={researchRunning || !researchTopic.trim()}
                  onClick={() => void runDeepResearch()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] disabled:opacity-50 text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer"
                >
                  {researchRunning && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {researchRunning
                      ? researchStage || 'Researching across waves…'
                      : 'Launch 3-Wave Deep Research'}
                  </span>
                </button>
              </div>

              {researchPlan.length > 0 && (
                <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3.5 space-y-2">
                  <div className="text-[11px] font-medium text-[var(--clavion-ink-subtle)]">
                    Research Plan
                  </div>
                  <div className="space-y-1.5">
                    {researchPlan.map((item, idx) => (
                      <div key={idx} className="text-xs text-[var(--clavion-ink-muted)]">
                        <span className="font-medium text-[var(--clavion-ink)]">{item.angle}:</span>{' '}
                        <span>{item.query}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {researchFindings.length > 0 && (
                <div className="space-y-2">
                  {researchFindings.map((f, i) => (
                    <details
                      key={i}
                      className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)]"
                    >
                      <summary className="px-3.5 py-2 text-xs font-medium text-[var(--clavion-ink)] cursor-pointer">
                        Track Complete: {f.angle}
                      </summary>
                      <p className="px-3.5 pb-3 pt-1 border-t border-[var(--clavion-border)] text-xs text-[var(--clavion-ink-muted)] whitespace-pre-wrap">
                        {f.summary}
                      </p>
                    </details>
                  ))}
                </div>
              )}

              {researchReport && (
                <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--clavion-ink)]">
                      Research Summary
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(researchReport).catch(() => {});
                          setResearchCopied(true);
                          setTimeout(() => setResearchCopied(false), 1600);
                        }}
                        className="inline-flex items-center gap-1 text-xs text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] cursor-pointer"
                      >
                        {researchCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{researchCopied ? 'Copied' : 'Copy'}</span>
                      </button>

                      {onOpenArtifact && (
                        <button
                          type="button"
                          onClick={() => {
                            onOpenArtifact({
                              id: `research_${Date.now()}`,
                              title: 'Deep Research Report',
                              kind: 'markdown',
                              content: researchReport,
                              language: 'markdown',
                            });
                            onClose();
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--clavion-accent-ink)] hover:underline cursor-pointer"
                        >
                          <PanelRightOpen className="w-3.5 h-3.5" />
                          <span>Open in Canvas</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="text-xs whitespace-pre-wrap leading-relaxed text-[var(--clavion-ink-muted)] max-h-64 overflow-y-auto">
                    {researchReport}
                  </div>
                  {researchCitations.length > 0 && (
                    <div className="pt-2 border-t border-[var(--clavion-border)] flex flex-wrap gap-2">
                      {researchCitations.map((c, idx) => (
                        <a
                          key={idx}
                          href={c.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-[var(--clavion-accent-ink)] hover:underline"
                        >
                          <span>{c.title}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'visual_studio' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 border-b border-[var(--clavion-border)] pb-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setStudioMode('generate');
                    setError(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    studioMode === 'generate'
                      ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                      : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
                  }`}
                >
                  <PenTool className="w-3.5 h-3.5" />
                  <span>Text-to-Visual Vector</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStudioMode('editor');
                    setError(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    studioMode === 'editor'
                      ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                      : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Image Enhancer &amp; BG Remover</span>
                </button>
              </div>

              {studioMode === 'generate' ? (
                <div className="space-y-3">
                  <textarea
                    value={visualPrompt}
                    onChange={(e) => setVisualPrompt(e.target.value)}
                    rows={3}
                    placeholder="Describe any vector illustration, YouTube thumbnail concept, architecture diagram, poster, or brand logo..."
                    className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3 text-xs text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={visualStyle}
                        onChange={(e) =>
                          setVisualStyle(
                            e.target.value as 'illustration' | 'diagram' | 'thumbnail' | 'icon' | 'poster',
                          )
                        }
                        aria-label="Visual style"
                        className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-1.5 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                      >
                        <option value="illustration">Vector Illustration</option>
                        <option value="thumbnail">YouTube Thumbnail</option>
                        <option value="diagram">System Diagram</option>
                        <option value="poster">Editorial Poster</option>
                        <option value="icon">Brand Icon / Logo</option>
                      </select>

                      <select
                        value={visualAspect}
                        onChange={(e) => setVisualAspect(e.target.value as '16:9' | '1:1' | '4:3')}
                        aria-label="Aspect ratio"
                        className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-1.5 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                      >
                        <option value="16:9">16:9 Widescreen</option>
                        <option value="1:1">1:1 Square</option>
                        <option value="4:3">4:3 Classic</option>
                      </select>
                    </div>

                    <button
                      type="button"
                      disabled={visualLoading || !visualPrompt.trim()}
                      onClick={() => void runVisualGenerate()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] disabled:opacity-50 text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer"
                    >
                      {visualLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{visualLoading ? 'Generating Artwork…' : 'Generate Visual'}</span>
                    </button>
                  </div>

                  {visualSvg && (
                    <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3.5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-[var(--clavion-ink)]">
                          Generated Graphic {visualModelUsed ? `· ${visualModelUsed}` : ''}
                        </span>
                        <div className="flex flex-wrap items-center gap-3">
                          <button
                            type="button"
                            onClick={downloadGeneratedVisualSvg}
                            className="inline-flex items-center gap-1 text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>SVG</span>
                          </button>
                          <button
                            type="button"
                            onClick={downloadGeneratedVisualPng}
                            className="inline-flex items-center gap-1 text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>PNG</span>
                          </button>
                          {onOpenArtifact && (
                            <button
                              type="button"
                              onClick={() => {
                                onOpenArtifact({
                                  id: `studio_${Date.now()}`,
                                  title: 'Clavion Visual Artwork',
                                  kind: 'svg',
                                  content: visualSvg,
                                  language: 'svg',
                                });
                                onClose();
                              }}
                              className="inline-flex items-center gap-1 font-medium text-[var(--clavion-accent-ink)] hover:underline cursor-pointer"
                            >
                              <PanelRightOpen className="w-3.5 h-3.5" />
                              <span>Open in Canvas</span>
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-2 flex items-center justify-center overflow-hidden">
                        <img
                          src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(visualSvg)}`}
                          alt="Generated Clavion Studio vector graphic"
                          className="max-h-72 w-auto object-contain"
                        />
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] text-xs font-medium cursor-pointer">
                      <ImageIcon className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />
                      <span>{editImgSrc ? 'Replace Image' : 'Upload Photo / PNG / JPG'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleEditorImageUpload}
                        className="hidden"
                      />
                    </label>

                    {editImgSrc && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditBrightness(108);
                            setEditContrast(114);
                            setEditSaturation(118);
                          }}
                          className="px-3 py-1.5 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] text-xs font-medium text-[var(--clavion-ink)] cursor-pointer"
                        >
                          Auto Enhance
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditBrightness(100);
                            setEditContrast(100);
                            setEditSaturation(100);
                            setRemoveBgEnabled(false);
                            setBgSampleRgb(null);
                          }}
                          className="px-3 py-1.5 rounded-lg text-xs text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] cursor-pointer"
                        >
                          Reset
                        </button>
                        <button
                          type="button"
                          onClick={downloadEditedPng}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Export PNG</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {editImgSrc ? (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3 text-xs">
                        <label className="space-y-1">
                          <div className="flex justify-between text-[var(--clavion-ink-muted)]">
                            <span>Brightness</span>
                            <span className="tabular-nums">{editBrightness}%</span>
                          </div>
                          <input
                            type="range"
                            min={50}
                            max={180}
                            value={editBrightness}
                            onChange={(e) => setEditBrightness(Number(e.target.value))}
                            className="w-full"
                          />
                        </label>
                        <label className="space-y-1">
                          <div className="flex justify-between text-[var(--clavion-ink-muted)]">
                            <span>Contrast</span>
                            <span className="tabular-nums">{editContrast}%</span>
                          </div>
                          <input
                            type="range"
                            min={50}
                            max={180}
                            value={editContrast}
                            onChange={(e) => setEditContrast(Number(e.target.value))}
                            className="w-full"
                          />
                        </label>
                        <label className="space-y-1">
                          <div className="flex justify-between text-[var(--clavion-ink-muted)]">
                            <span>Saturation</span>
                            <span className="tabular-nums">{editSaturation}%</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={200}
                            value={editSaturation}
                            onChange={(e) => setEditSaturation(Number(e.target.value))}
                            className="w-full"
                          />
                        </label>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3.5 py-2.5 text-xs">
                        <label className="inline-flex items-center gap-2 font-medium text-[var(--clavion-ink)] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={removeBgEnabled}
                            onChange={(e) => setRemoveBgEnabled(e.target.checked)}
                          />
                          <span>Remove Background (Click preview to sample color)</span>
                        </label>
                        {removeBgEnabled && (
                          <label className="inline-flex items-center gap-2 text-[var(--clavion-ink-muted)]">
                            <span>Tolerance: {bgTolerance}</span>
                            <input
                              type="range"
                              min={6}
                              max={110}
                              value={bgTolerance}
                              onChange={(e) => setBgTolerance(Number(e.target.value))}
                            />
                          </label>
                        )}
                      </div>

                      <div
                        className="rounded-xl border border-[var(--clavion-border)] p-2 flex items-center justify-center overflow-hidden"
                        style={{
                          backgroundImage:
                            'repeating-conic-gradient(rgba(128,128,128,0.14) 0% 25%, transparent 0% 50%)',
                          backgroundSize: '16px 16px',
                        }}
                      >
                        <canvas
                          ref={editCanvasRef}
                          onClick={handleCanvasPickColor}
                          title="Click any pixel to target its background color for removal"
                          className="max-h-72 max-w-full w-auto h-auto cursor-crosshair rounded"
                        />
                      </div>
                    </>
                  ) : (
                    <div className="rounded-xl border border-dashed border-[var(--clavion-border-strong)] bg-[var(--clavion-surface)] px-4 py-8 text-center text-xs text-[var(--clavion-ink-muted)]">
                      Upload an image to adjust brightness/contrast/saturation or remove solid/studio backgrounds with instant transparent PNG export.
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'structured' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-6 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 sm:p-5 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[var(--clavion-ink)]">
                    What to pull out
                  </label>
                  <select
                    value={structPreset}
                    onChange={(e) => setStructPreset(e.target.value as StructuredPreset)}
                    className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-3 py-1.5 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                  >
                    <option value="action_plan">Action Plan &amp; Risks</option>
                    <option value="decision_matrix">Pros &amp; Cons List</option>
                    <option value="data_table">Structured Data Table</option>
                    <option value="code_audit">Code Security &amp; Quality Audit</option>
                  </select>
                </div>

                <textarea
                  value={structInput}
                  onChange={(e) => setStructInput(e.target.value)}
                  rows={10}
                  placeholder="Paste raw notes, meeting transcript, code snippet, or include a webpage URL (https://...) to extract structured JSON…"
                  className="w-full min-h-[220px] rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-3.5 text-xs leading-relaxed text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
                />

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={structLoading || !structInput.trim()}
                    onClick={() => void runStructuredExtract()}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] disabled:opacity-50 text-[var(--clavion-accent-contrast)] text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    {structLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{structLoading ? 'Extracting…' : 'Extract Structured JSON'}</span>
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6">
                {structResult ? (
                  <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] overflow-hidden">
                    <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--clavion-border)] text-xs">
                      <span className="font-semibold text-[var(--clavion-ink)]">
                        Structured Output · {structPreset}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(JSON.stringify(structResult, null, 2)).catch(() => {});
                          setStructCopied(true);
                          setTimeout(() => setStructCopied(false), 1600);
                        }}
                        className="inline-flex items-center gap-1 text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] cursor-pointer"
                      >
                        {structCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{structCopied ? 'Copied JSON' : 'Copy JSON'}</span>
                      </button>
                    </div>
                    <pre className="p-4 text-xs font-mono-code text-[var(--clavion-ink)] overflow-x-auto max-h-[420px]">
                      {JSON.stringify(structResult, null, 2)}
                    </pre>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-[var(--clavion-border-strong)] bg-[var(--clavion-surface)] p-8 text-center space-y-1.5">
                    <div className="text-xs font-semibold text-[var(--clavion-ink)]">
                      Structured JSON Inspector
                    </div>
                    <p className="text-xs text-[var(--clavion-ink-muted)] leading-relaxed">
                      Schema-validated output will appear here once extracted.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'decision' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-6 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 sm:p-5 space-y-3.5">
                <textarea
                  value={decInput}
                  onChange={(e) => setDecInput(e.target.value)}
                  rows={7}
                  placeholder="Paste context, proposal, policy text, or customer scenario to evaluate…"
                  className="w-full min-h-[160px] rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-3.5 text-xs leading-relaxed text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
                />

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    value={decQuestion}
                    onChange={(e) => setDecQuestion(e.target.value)}
                    placeholder="Evaluation question…"
                    className="sm:col-span-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-3 py-2 text-xs text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
                  />
                  <select
                    value={decType}
                    onChange={(e) => setDecType(e.target.value as DecisionQuestionType)}
                    className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-3 py-2 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                  >
                    <option value="noul">Yes / No Probability</option>
                    <option value="choice">Pick Best Option</option>
                    <option value="score">Ordered Rubric Score</option>
                  </select>
                </div>

                {decType === 'choice' && (
                  <input
                    type="text"
                    value={decOptionsRaw}
                    onChange={(e) => setDecOptionsRaw(e.target.value)}
                    placeholder="Comma-separated options (e.g. Approve, Escalate, Reject)"
                    className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-3 py-2 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                  />
                )}

                {decType === 'score' && (
                  <input
                    type="text"
                    value={decRubricRaw}
                    onChange={(e) => setDecRubricRaw(e.target.value)}
                    placeholder="Comma-separated rubric levels (lowest to highest)"
                    className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-3 py-2 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                  />
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={decLoading || !decInput.trim() || !decQuestion.trim()}
                    onClick={() => void runDecisionAnalysis()}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] disabled:opacity-50 text-[var(--clavion-accent-contrast)] text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    {decLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{decLoading ? 'Scoring…' : 'Score this option'}</span>
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6">
                {decResult ? (
                  <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 sm:p-5 space-y-2.5 text-xs">
                    <div className="font-semibold text-[var(--clavion-ink)]">
                      Decision Summary
                    </div>
                    <pre className="font-mono-code text-[var(--clavion-ink-muted)] overflow-x-auto max-h-[380px]">
                      {JSON.stringify(decResult, null, 2)}
                    </pre>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-[var(--clavion-border-strong)] bg-[var(--clavion-surface)] p-8 text-center space-y-1.5">
                    <div className="text-xs font-semibold text-[var(--clavion-ink)]">
                      Your Score Breakdown
                    </div>
                    <p className="text-xs text-[var(--clavion-ink-muted)] leading-relaxed">
                      Scores and clear pros and cons appear here once evaluated.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'podcast' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 sm:p-5 space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-[var(--clavion-ink-muted)]">
                      Host Alex Voice ({voices.length})
                    </label>
                    <select
                      value={podHostVoice}
                      onChange={(e) => setPodHostVoice(e.target.value)}
                      className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-3 py-2 text-xs text-[var(--clavion-ink)]"
                    >
                      {voices.slice(0, 300).map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.display_name}
                          {v.language_code ? ` · ${v.language_code}` : ''}
                          {v.gender ? ` · ${v.gender}` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-[var(--clavion-ink-muted)]">
                      Co-Host Sam Voice ({voices.length})
                    </label>
                    <select
                      value={podCoHostVoice}
                      onChange={(e) => setPodCoHostVoice(e.target.value)}
                      className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-3 py-2 text-xs text-[var(--clavion-ink)]"
                    >
                      {voices.slice(0, 300).map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.display_name}
                          {v.language_code ? ` · ${v.language_code}` : ''}
                          {v.gender ? ` · ${v.gender}` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <textarea
                  value={podSource}
                  onChange={(e) => setPodSource(e.target.value)}
                  rows={8}
                  placeholder="Paste any article, research brief, or study notes to turn into a 2-speaker conversational podcast overview…"
                  className="w-full min-h-[190px] rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-3.5 text-xs leading-relaxed text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
                />

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={podLoading || !podSource.trim()}
                    onClick={() => void runPodcastOverview()}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] disabled:opacity-50 text-[var(--clavion-accent-contrast)] text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    {podLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{podLoading ? 'Synthesizing Hosts…' : 'Generate 2-Host Audio Overview (MP3)'}</span>
                  </button>
                </div>
              </div>

              <div className="lg:col-span-5">
                {podAudio ? (
                  <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 sm:p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--clavion-ink)]">
                        Audio Overview Ready ({podAudio.ext.toUpperCase()})
                      </span>
                      <a
                        href={podAudio.src}
                        download={`clavion-audio-overview.${podAudio.ext}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--clavion-accent-soft)] text-xs font-semibold text-[var(--clavion-accent-ink)] hover:underline whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download .{podAudio.ext.toUpperCase()}</span>
                      </a>
                    </div>
                    <audio
                      controls
                      src={podAudio.src}
                      className="w-full h-10"
                    />
                    {podScript.length > 0 && (
                      <div className="space-y-2 pt-3 border-t border-[var(--clavion-border)] max-h-64 overflow-y-auto">
                        {podScript.map((turn, idx) => (
                          <div key={idx} className="text-xs text-[var(--clavion-ink-muted)] leading-relaxed">
                            <span className="font-semibold text-[var(--clavion-ink)] mr-1.5">
                              {turn.speaker}:
                            </span>
                            <span>{turn.line}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-[var(--clavion-border-strong)] bg-[var(--clavion-surface)] p-8 text-center space-y-1.5">
                    <div className="text-xs font-semibold text-[var(--clavion-ink)]">
                      Two-Host Broadcast Output
                    </div>
                    <p className="text-xs text-[var(--clavion-ink-muted)] leading-relaxed">
                      Generated MP3 dialogue &amp; transcript between Alex and Sam will appear here.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'agents' && (
            <div className="space-y-3">
              <textarea
                value={agentGoal}
                onChange={(e) => setAgentGoal(e.target.value)}
                rows={3}
                placeholder="Describe a complex engineering, research, or product task for the 4-agent pipeline (Researcher -> Architect -> Reviewer -> Synthesizer)..."
                className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3 text-xs text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs text-[var(--clavion-ink-muted)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={agentWebSearch}
                    onChange={(e) => setAgentWebSearch(e.target.checked)}
                    className="rounded border-[var(--clavion-border)]"
                  />
                  <span>Enable live Google Search for Researcher Agent</span>
                </label>

                <button
                  type="button"
                  disabled={agentRunning || !agentGoal.trim()}
                  onClick={() => void runAgentPipeline()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] disabled:opacity-50 text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer"
                >
                  {agentRunning && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{agentRunning ? activeAgentStage || 'Reviewing…' : 'Start Team Review'}</span>
                </button>
              </div>

              {agentSteps.length > 0 && (
                <div className="space-y-2">
                  {agentSteps.map((step, i) => (
                    <details
                      key={`${step.agent}_${i}`}
                      className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)]"
                    >
                      <summary className="px-3.5 py-2.5 text-xs font-semibold text-[var(--clavion-ink)] cursor-pointer">
                        {step.agent} Agent Output
                      </summary>
                      <pre className="px-3.5 pb-3 pt-1 border-t border-[var(--clavion-border)] text-xs whitespace-pre-wrap font-sans text-[var(--clavion-ink-muted)]">
                        {step.output}
                      </pre>
                    </details>
                  ))}
                </div>
              )}

              {agentFinalOutput && (
                <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-[var(--clavion-ink)]">
                      Synthesizer Final Verified Deliverable
                    </div>
                    {onOpenArtifact && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenArtifact({
                            id: `agent_${Date.now()}`,
                            title: 'Multi-Agent Deliverable',
                            kind: 'markdown',
                            content: agentFinalOutput,
                            language: 'markdown',
                          });
                          onClose();
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--clavion-accent-ink)] hover:underline cursor-pointer"
                      >
                        <PanelRightOpen className="w-3.5 h-3.5" />
                        <span>Open in Canvas</span>
                      </button>
                    )}
                  </div>
                  <div className="text-xs whitespace-pre-wrap leading-relaxed text-[var(--clavion-ink-muted)]">
                    {agentFinalOutput}
                  </div>
                  {agentCitations.length > 0 && (
                    <div className="pt-2 border-t border-[var(--clavion-border)] flex flex-wrap gap-2">
                      {agentCitations.map((c, idx) => (
                        <a
                          key={idx}
                          href={c.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-[var(--clavion-accent-ink)] hover:underline"
                        >
                          <span>{c.title}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'vision_ui' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] text-xs font-medium cursor-pointer">
                  <ImageIcon className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />
                  <span>{visionImage ? 'Change Screenshot' : 'Upload Wireframe / Screenshot'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => void handleVisionFileSelect(e)}
                    className="hidden"
                  />
                </label>
                {visionImage && (
                  <span className="text-xs text-[var(--clavion-ink-muted)] truncate max-w-[260px]">
                    {visionImage.name}
                  </span>
                )}
              </div>

              {visionImage && (
                <img
                  src={visionImage.previewUrl}
                  alt="Uploaded wireframe preview"
                  referrerPolicy="no-referrer"
                  className="max-h-40 rounded-xl border border-[var(--clavion-border)] object-contain bg-[var(--clavion-bg)]"
                />
              )}

              <input
                type="text"
                value={visionPrompt}
                onChange={(e) => setVisionPrompt(e.target.value)}
                placeholder="Optional style or interactive instructions (e.g. 'Use dark slate cards and responsive grid')"
                className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2 text-xs text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
              />

              <div className="flex flex-wrap justify-end gap-2">
                {visionHtml && onOpenArtifact && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenArtifact({
                        id: `vision_${Date.now()}`,
                        title: 'UI-to-Code Canvas',
                        kind: 'html',
                        content: visionHtml,
                        language: 'html',
                      });
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] text-xs font-medium text-[var(--clavion-ink)] cursor-pointer"
                  >
                    <PanelRightOpen className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />
                    <span>Open in Canvas</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={!visionImage || visionLoading}
                  onClick={() => void runVisionUiToCode()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] disabled:opacity-50 text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer"
                >
                  {visionLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{visionLoading ? 'Synthesizing UI…' : 'Generate & Preview Live UI'}</span>
                </button>
              </div>

              {visionHtml && (
                <div className="rounded-xl border border-[var(--clavion-border)] overflow-hidden">
                  <CodeSandboxPanel
                    kind="html"
                    code={visionHtml}
                    onClose={() => setVisionHtml('')}
                  />
                </div>
              )}
            </div>
          )}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
