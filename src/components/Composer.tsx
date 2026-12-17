import {
  ArrowUp,
  Check,
  ChevronDown,
  Cpu,
  FileText,
  FlaskConical,
  Globe,
  Loader2,
  MapPin,
  Mic,
  Paperclip,
  Plug,
  Radio,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Square,
  Terminal,
  Upload,
  Video,
  Volume2,
  Wand2,
  X,
  Youtube,
  ZoomIn,
} from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import type {
  AttachmentPayload,
  ClavionEngineId,
  IntelligenceMode,
  ToolPreset,
} from '../types/clavion';
import { authFetch } from '../lib/adminApi';
import { extractDocxText, extractXlsxText } from '../lib/documentParser';
import type { LabTab } from './WorkbenchModal';

interface EngineOption {
  id: ClavionEngineId;
  label: string;
  shortLabel: string;
  badge: string;
  hint: string;
}

const ENGINE_OPTIONS: EngineOption[] = [
  {
    id: 'auto',
    label: 'Clavion Brain (Auto)',
    shortLabel: 'Brain',
    badge: 'Smart Router',
    hint: 'Routes each task automatically with zero-failover fallback',
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    shortLabel: 'Hydrogen',
    badge: 'Flagship',
    hint: 'Deepest reasoning, synthesis, and web/tool accuracy',
  },
  {
    id: 'gemini-3.8-flash',
    label: 'Gemini 3.8 Flash',
    shortLabel: '3.8 Flash',
    badge: 'Fast Pro',
    hint: 'High-speed balanced multimodal & coding engine',
  },
  {
    id: 'gemini-3.6-flash',
    label: 'Gemini 3.6 Flash',
    shortLabel: '3.6 Flash',
    badge: 'Balanced',
    hint: 'Reliable low-latency web search and document chat',
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash-Lite',
    shortLabel: 'Flash-Lite',
    badge: 'Instant',
    hint: 'Ultra-fast lightweight engine for crisp responses',
  },
  {
    id: 'gemma-4-31b-it',
    label: 'Gemma 4 31B (Open)',
    shortLabel: 'Gemma 31B',
    badge: 'Open-Source',
    hint: 'Open-weights 31B reasoning model via tool grounding',
  },
];

interface ModeOption {
  id: IntelligenceMode;
  label: string;
  hint: string;
}

const MODE_OPTIONS: ModeOption[] = [
  { id: 'auto', label: 'Auto', hint: 'Adaptive routing & depth' },
  { id: 'deep_think', label: 'Deep Think', hint: 'Extended multi-step reasoning' },
  { id: 'research', label: 'Research', hint: 'Live web search & citations' },
  { id: 'expert', label: 'Expert', hint: 'Senior technical precision' },
  { id: 'creative', label: 'Creative', hint: 'Editorial & divergent craft' },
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
    label: 'Auto routing',
    shortLabel: 'Tools',
    hint: 'Choose tools automatically per prompt',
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
    label: 'Python Sandbox',
    shortLabel: 'Python',
    hint: 'Compute and verify with live Python',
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
}

const SLASH_COMMANDS: SlashCommandOption[] = [
  {
    cmd: '/frontier',
    label: 'Frontier Chain Studio',
    hint: 'Open stateful Gemini 4 Interactions chain (Search, Python & live thought trace)',
    template: '__OPEN_FRONTIER__',
  },
  {
    cmd: '/audit',
    label: 'Principal Security & Code Audit',
    hint: 'Run deterministic security check + architectural failure-mode stress-test',
    mode: 'expert',
    template: 'Perform a principal-engineer code, security, and failure-mode audit on:\n\n',
  },
  {
    cmd: '/webapp',
    label: 'Interactive Web App',
    hint: 'Build a live HTML/CSS/JS app right in Canvas',
    mode: 'expert',
    template: 'Build a complete interactive web app in one HTML file for: ',
  },
  {
    cmd: '/3d',
    label: '3D WebGL Scene',
    hint: 'Build an interactive 3D Three.js scene with OrbitControls',
    mode: 'expert',
    template:
      'Build an interactive 3D WebGL scene using Three.js (import * as THREE from "three" and OrbitControls from "three/addons/controls/OrbitControls.js") in one HTML file for: ',
  },
  {
    cmd: '/deep',
    label: 'Deep Think',
    hint: 'Switch to extended multi-step reasoning',
    mode: 'deep_think',
    template: '',
  },
  {
    cmd: '/research',
    label: 'Web Research',
    hint: 'Switch to Research with live Google Search citations',
    mode: 'research',
    tool: 'search',
    template: '',
  },
  {
    cmd: '/python',
    label: 'Python Sandbox',
    hint: 'Enable live Python compute & verification',
    mode: 'auto',
    tool: 'python',
    template: '',
  },
  {
    cmd: '/write',
    label: 'Editorial Writing',
    hint: 'Switch to Creative mode without AI clichés',
    mode: 'creative',
    template: '',
  },
  {
    cmd: '/youtube',
    label: 'YouTube Channel Cloner',
    hint: 'Clone a YouTube channel, find viral topics, scripts, prompts & SEO',
    template: '__OPEN_YOUTUBE__',
  },
  {
    cmd: '/video',
    label: 'AI Video Editor',
    hint: 'Edit videos with matching images, video clips, voiceover & transitions',
    template: '__OPEN_VIDEO_EDITOR__',
  },
  {
    cmd: '/plugins',
    label: 'Free Plugins Hub',
    hint: 'Toggle 27 free plugins: HyperFrames, Books, Python, Three.js, Maps & 50-File Reader',
    template: '__OPEN_PLUGINS__',
  },
  {
    cmd: '/tts',
    label: 'Text to Speech (MP3)',
    hint: 'Open Voice Studio with 2,000+ voices and MP3 download',
    template: '__OPEN_TTS__',
  },
  {
    cmd: '/bangla',
    label: 'বাংলা মোড',
    hint: 'Respond naturally in fluent Bengali (বাংলা)',
    mode: 'auto',
    template: 'বাংলায় স্পষ্ট ও সুন্দরভাবে উত্তর দাও: ',
  },
  {
    cmd: '/hack',
    label: 'Ethical Hacking Lab',
    hint: 'Learn ethical hacking visually with interactive Kali terminal & network simulators',
    mode: 'expert',
    template: 'আমাকে ভিজ্যুয়াল ও ইন্টারেক্টিভ সিমুলেটরসহ এথিক্যাল হ্যাকিং শেখাও: ',
  },
  {
    cmd: '/cyber',
    label: 'Cybersecurity Visual Academy',
    hint: 'Visual deep-dive into OWASP Top 10, penetration testing & defensive blueprints',
    mode: 'expert',
    template: 'Teach me cybersecurity & penetration testing visually with interactive Canvas lab: ',
  },
  {
    cmd: '/intellect',
    label: 'Autonomous Intellect & Creative Agency',
    hint: 'Execute any task autonomously with innate intellect, first-principles logic & creativity',
    mode: 'expert',
    template: 'তোমার নিজস্ব মেধা ও ক্রিয়েটিভিটি কাজে লাগিয়ে এই কাজটি সম্পূর্ণ নিখুঁতভাবে করে দাও: ',
  },
];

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
  toolPreset: ToolPreset;
  onToolPresetChange: (preset: ToolPreset) => void;
  onLocationResolved?: (loc: { latitude: number; longitude: number } | undefined) => void;
  onOpenLiveStudio: () => void;
  onOpenWorkbench: (tab?: LabTab) => void;
  externalAppendText?: { id: number; text: string } | null;
  externalDropFiles?: { id: number; files: File[] } | null;
  isStreaming: boolean;
  onStopStreaming: () => void;
  onSend: (prompt: string, attachments: AttachmentPayload[]) => void;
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
  toolPreset,
  onToolPresetChange,
  onLocationResolved,
  onOpenLiveStudio,
  onOpenWorkbench,
  externalAppendText,
  externalDropFiles,
  isStreaming,
  onStopStreaming,
  onSend,
}: ComposerProps) {
  const [text, setText] = useState('');
  const [attachments, setAttachments] = useState<AttachmentPayload[]>([]);
  const [attachError, setAttachError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [lightboxAtt, setLightboxAtt] = useState<AttachmentPayload | null>(null);

  const [engineMenuOpen, setEngineMenuOpen] = useState(false);
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const engineMenuRef = useRef<HTMLDivElement | null>(null);
  const modeMenuRef = useRef<HTMLDivElement | null>(null);
  const toolsMenuRef = useRef<HTMLDivElement | null>(null);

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
  const lastAppendIdRef = useRef<number>(0);
  const lastDropIdRef = useRef<number>(0);

  useEffect(() => {
    if (externalDropFiles && externalDropFiles.id !== lastDropIdRef.current) {
      lastDropIdRef.current = externalDropFiles.id;
      void processFiles(externalDropFiles.files);
      textareaRef.current?.focus();
    }
  });

  const isSlashQuery = /^\/[a-z0-9]*$/i.test(text) && !isStreaming && !transcribing;
  const filteredSlashCommands = isSlashQuery
    ? SLASH_COMMANDS.filter((c) => c.cmd.startsWith(text.toLowerCase()))
    : [];
  const slashMenuOpen = isSlashQuery && !slashDismissed && filteredSlashCommands.length > 0;

  const applySlashCommand = (item: SlashCommandOption) => {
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
    setText(item.template);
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
      const data = (await res.json()) as { enhancedPrompt?: string; error?: string };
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
      setText((prev) =>
        prev ? `${prev.trimEnd()} ${externalAppendText.text}` : externalAppendText.text,
      );
      textareaRef.current?.focus();
    }
  }, [externalAppendText]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [text]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  useEffect(() => {
    if (!engineMenuOpen && !modeMenuOpen && !toolsMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (engineMenuRef.current && !engineMenuRef.current.contains(target)) {
        setEngineMenuOpen(false);
      }
      if (modeMenuRef.current && !modeMenuRef.current.contains(target)) {
        setModeMenuOpen(false);
      }
      if (toolsMenuRef.current && !toolsMenuRef.current.contains(target)) {
        setToolsMenuOpen(false);
      }
    };
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEngineMenuOpen(false);
        setModeMenuOpen(false);
        setToolsMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [engineMenuOpen, modeMenuOpen, toolsMenuOpen]);

  const handleSelectTool = (next: ToolPreset) => {
    onToolPresetChange(next);
    setToolsMenuOpen(false);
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
        void processFiles(pastedFiles);
        textareaRef.current?.focus();
      }
    };
    window.addEventListener('paste', onWindowPaste);
    return () => window.removeEventListener('paste', onWindowPaste);
  });

  const processFiles = async (fileList: FileList | File[] | null | undefined) => {
    if (!fileList || fileList.length === 0) return;
    setAttachError(null);
    const remainingSlots = 50 - attachments.length;
    if (remainingSlots <= 0) {
      setAttachError('Maximum 50 attachments per message.');
      return;
    }

    const allIncoming = Array.isArray(fileList) ? fileList : Array.from(fileList);
    if (allIncoming.length > remainingSlots) {
      setAttachError(`Attached first ${remainingSlots} file(s); maximum 50 per message.`);
    }
    const incomingFiles = allIncoming.slice(0, remainingSlots);

    let runningBinaryBytes = attachments.reduce(
      (sum, att) => sum + (att.dataBase64 ? att.size : 0),
      0,
    );

    const added: AttachmentPayload[] = [];
    for (const file of incomingFiles) {
      if (file.size > MAX_FILE_BYTES) {
        setAttachError(`${file.name} exceeds the 25 MB file limit.`);
        continue;
      }
      try {
        const parsed = await readFileAsAttachment(file);
        if (parsed.dataBase64) {
          if (runningBinaryBytes + parsed.size > MAX_TOTAL_BINARY_BYTES) {
            setAttachError('Total binary attachments exceed 250 MB limit for one message.');
            continue;
          }
          runningBinaryBytes += parsed.size;
        }
        added.push(parsed);
      } catch (err) {
        setAttachError(err instanceof Error ? err.message : 'Unable to attach file.');
      }
    }
    if (added.length > 0) {
      setAttachments((prev) => [...prev, ...added].slice(0, 50));
    }
  };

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
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        setRecording(false);
        setRecordSeconds(0);

        const blob = new Blob(chunksRef.current, { type: mimeType });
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
            body: JSON.stringify({ audioBase64, mimeType }),
          });
          const payload = (await res.json()) as { text?: string; error?: string };
          if (!res.ok) {
            throw new Error(payload.error || 'Transcription failed.');
          }
          if (payload.text) {
            setText((prev) => (prev ? `${prev.trimEnd()} ${payload.text}` : payload.text || ''));
            textareaRef.current?.focus();
          }
        } catch (err) {
          setAttachError(err instanceof Error ? err.message : 'Voice transcription failed.');
        } finally {
          setTranscribing(false);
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
  const activeToolObj = TOOL_OPTIONS.find((t) => t.id === toolPreset) || TOOL_OPTIONS[0];
  const ActiveToolIcon = activeToolObj.icon;

  return (
    <div className="relative z-10 shrink-0 px-4 sm:px-10 pb-4 sm:pb-6 pt-3 bg-transparent">
      <div className="max-w-[880px] mx-auto space-y-2.5">
        <div className="relative group rounded-[20px] p-[1.5px] google-animated-border shadow-[0_10px_36px_rgba(66,133,244,0.16)] transition-all duration-300 hover:shadow-[0_14px_44px_rgba(66,133,244,0.24)] focus-within:shadow-[0_16px_52px_rgba(66,133,244,0.3)]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[1px] -z-10 rounded-[21px] google-animated-glow blur-md opacity-30 transition-opacity duration-300 group-hover:opacity-50 group-focus-within:opacity-70"
          />
          <div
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
            className="clavion-glass-card relative rounded-[18.5px] border-0 transition-all duration-300 bg-[var(--clavion-surface)]"
          >
          {dragging && (
            <div className="absolute inset-0 z-10 rounded-[18.5px] flex items-center justify-center gap-2 bg-[var(--clavion-surface-elevated)] text-sm font-medium text-[var(--clavion-accent-ink)] pointer-events-none border-2 border-dashed border-[var(--clavion-accent)]">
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
              className="absolute left-3 right-3 sm:right-auto sm:w-80 bottom-full mb-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] p-1.5 z-40 space-y-0.5"
            >
              {filteredSlashCommands.map((item, idx) => {
                const active = idx === slashIndex;
                return (
                  <button
                    key={item.cmd}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onMouseEnter={() => setSlashIndex(idx)}
                    onClick={() => applySlashCommand(item)}
                    className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                        : 'text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium leading-tight">{item.label}</div>
                      <div className="text-[11px] text-[var(--clavion-ink-subtle)] truncate mt-0.5">
                        {item.hint}
                      </div>
                    </div>
                    <span className="text-[11px] font-mono-code text-[var(--clavion-ink-subtle)] shrink-0">
                      {item.cmd}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="px-5 sm:px-6 pt-4 pb-2.5">
            <textarea
              ref={textareaRef}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setSlashDismissed(false);
                setSlashIndex(0);
              }}
              onKeyDown={handleKeyDown}
              placeholder={
                transcribing
                  ? 'Transcribing voice input…'
                  : toolPreset === 'python'
                    ? 'Ask Clavion to compute or verify with Python…'
                    : toolPreset === 'maps'
                      ? 'Ask about places, routes, or local spots…'
                      : 'Ask Clavion anything, paste (Ctrl+V) or drop images, or type /…'
              }
              rows={1}
              disabled={transcribing}
              aria-label="Message input"
              className="w-full resize-none bg-transparent text-[14.5px] sm:text-[15px] leading-relaxed text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none max-h-[200px]"
            />
          </div>

          <div
            data-testid="composer-toolbar"
            className="flex items-center justify-between gap-2 px-4 sm:px-5 pb-3.5 pt-1.5"
          >
            {/* Left controls: Attach + Brain Engine + Mode selector + Tools selector */}
            <div className="flex items-center gap-1 min-w-0">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="*"
                onChange={handleFileChange}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="p-2 min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-subtle)] hover:text-[var(--clavion-ink)] transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
                aria-label="Attach files (Universal: MP3, MP4, images, docs, up to 50 files)"
                title="Attach files (Universal: Audio, Video, Images, Docs, Code — up to 50 files)"
              >
                <Paperclip className="w-4 h-4" />
              </button>

              {onPreferredModelChange && (
                <div className="relative" ref={engineMenuRef}>
                  <button
                    type="button"
                    data-testid="engine-menu-btn"
                    onClick={() => {
                      setEngineMenuOpen((prev) => !prev);
                      setModeMenuOpen(false);
                      setToolsMenuOpen(false);
                    }}
                    aria-haspopup="menu"
                    aria-expanded={engineMenuOpen}
                    aria-label="Select AI engine"
                    title={`${activeEngineObj.label} — ${activeEngineObj.hint}`}
                    className={`inline-flex items-center gap-1.5 px-2 sm:px-2.5 min-w-[34px] min-h-[34px] rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] ${
                      preferredModel !== 'auto'
                        ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                        : 'text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-subtle)] hover:text-[var(--clavion-ink)]'
                    }`}
                  >
                    <Cpu className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">{activeEngineObj.shortLabel}</span>
                    <ChevronDown className="w-3 h-3 opacity-70 shrink-0 hidden sm:inline" />
                  </button>

                  {engineMenuOpen && (
                    <div
                      role="menu"
                      aria-label="Clavion Brain AI Engines"
                      style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
                      className="absolute left-0 bottom-full mb-2 w-72 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] p-1.5 z-40 space-y-0.5"
                    >
                      <div className="px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--clavion-ink-subtle)]">
                        Clavion Brain · Multi-Engine Router
                      </div>
                      {ENGINE_OPTIONS.map((option) => {
                        const active = preferredModel === option.id;
                        return (
                          <button
                            key={option.id}
                            type="button"
                            role="menuitemradio"
                            aria-checked={active}
                            data-engine-option={option.id}
                            onClick={() => {
                              onPreferredModelChange(option.id);
                              setEngineMenuOpen(false);
                            }}
                            className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                              active
                                ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                                : 'text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)]'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 text-xs font-medium leading-tight">
                                <span className="truncate">{option.label}</span>
                                <span className="text-[10px] text-[var(--clavion-ink-subtle)] shrink-0">
                                  · {option.badge}
                                </span>
                              </div>
                              <div className="text-[11px] text-[var(--clavion-ink-subtle)] truncate mt-0.5">
                                {option.hint}
                              </div>
                            </div>
                            {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Unified Mode Popover */}
              <div className="relative" ref={modeMenuRef}>
                <button
                  type="button"
                  data-testid="mode-menu-btn"
                  onClick={() => {
                    setModeMenuOpen((prev) => !prev);
                    setEngineMenuOpen(false);
                    setToolsMenuOpen(false);
                  }}
                  aria-haspopup="menu"
                  aria-expanded={modeMenuOpen}
                  aria-label="Select intelligence mode"
                  title={activeModeObj.hint}
                  className={`inline-flex items-center gap-1.5 px-2 sm:px-2.5 min-h-[34px] rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] ${
                    mode !== 'auto'
                      ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                      : 'text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-subtle)] hover:text-[var(--clavion-ink)]'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>{activeModeObj.label}</span>
                  <ChevronDown className="w-3 h-3 opacity-70 shrink-0" />
                </button>

                {modeMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Intelligence modes"
                    style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
                    className="absolute left-0 bottom-full mb-2 w-60 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] p-1.5 z-40 space-y-0.5"
                  >
                    {MODE_OPTIONS.map((option) => {
                      const active = mode === option.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          role="menuitemradio"
                          aria-checked={active}
                          data-mode-option={option.id}
                          onClick={() => {
                            onModeChange(option.id);
                            setModeMenuOpen(false);
                          }}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                            active
                              ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                              : 'text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-medium leading-tight">{option.label}</div>
                            <div className="text-[11px] text-[var(--clavion-ink-subtle)] truncate mt-0.5">
                              {option.hint}
                            </div>
                          </div>
                          {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Unified Tools Popover */}
              <div className="relative flex items-center" ref={toolsMenuRef}>
                <button
                  type="button"
                  data-testid="tools-menu-btn"
                  onClick={() => {
                    setToolsMenuOpen((prev) => !prev);
                    setEngineMenuOpen(false);
                    setModeMenuOpen(false);
                  }}
                  aria-haspopup="menu"
                  aria-expanded={toolsMenuOpen}
                  aria-label="Select workspace tools"
                  title={activeToolObj.hint}
                  className={`inline-flex items-center gap-1.5 px-2 sm:px-2.5 min-h-[34px] rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] ${
                    toolPreset !== 'auto'
                      ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                      : 'text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-subtle)] hover:text-[var(--clavion-ink)]'
                  }`}
                >
                  <ActiveToolIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>{activeToolObj.shortLabel}</span>
                  <ChevronDown className="w-3 h-3 opacity-70 shrink-0" />
                </button>

                {toolPreset !== 'auto' && (
                  <button
                    type="button"
                    onClick={() => handleSelectTool('auto')}
                    className="ml-0.5 p-1 rounded-lg text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)] cursor-pointer"
                    aria-label="Clear tool preset"
                    title="Reset tool to Auto"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}

                {toolsMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Workspace tools"
                    style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
                    className="absolute left-0 bottom-full mb-2 w-64 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] p-1.5 z-40 space-y-0.5"
                  >
                    {TOOL_OPTIONS.map((tool) => {
                      const Icon = tool.icon;
                      const active = toolPreset === tool.id;
                      return (
                        <button
                          key={tool.id}
                          type="button"
                          role="menuitemradio"
                          aria-checked={active}
                          data-tool-option={tool.id}
                          onClick={() => handleSelectTool(tool.id)}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                            active
                              ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                              : 'text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)]'
                          }`}
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <Icon className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <div className="min-w-0">
                              <div className="text-xs font-medium leading-tight">{tool.label}</div>
                              <div className="text-[11px] text-[var(--clavion-ink-subtle)] truncate mt-0.5">
                                {tool.hint}
                              </div>
                            </div>
                          </div>
                          {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                      );
                    })}

                    <div className="my-1 border-t border-[var(--clavion-border)]" />

                    <button
                      type="button"
                      role="menuitem"
                      data-testid="tools-open-youtube"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        onOpenWorkbench('youtube');
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)] transition-colors cursor-pointer"
                    >
                      <Youtube className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-medium leading-tight">YouTube Cloner</div>
                        <div className="text-[11px] text-[var(--clavion-ink-subtle)] truncate mt-0.5">
                          Clone channel DNA, scripts, prompts &amp; SEO
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      data-testid="tools-open-video-editor"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        onOpenWorkbench('video_editor');
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)] transition-colors cursor-pointer"
                    >
                      <Video className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-medium leading-tight">AI Video Editor</div>
                        <div className="text-[11px] text-[var(--clavion-ink-subtle)] truncate mt-0.5">
                          Match clips, images, voiceover &amp; free transitions
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      data-testid="tools-open-tts"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        onOpenWorkbench('tts');
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)] transition-colors cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-medium leading-tight">Text to Speech (MP3)</div>
                        <div className="text-[11px] text-[var(--clavion-ink-subtle)] truncate mt-0.5">
                          2,000+ studio voices &amp; MP3 export
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      data-testid="tools-open-plugins"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        onOpenWorkbench('plugins');
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)] transition-colors cursor-pointer"
                    >
                      <Plug className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-medium leading-tight">Free Plugins Hub</div>
                        <div className="text-[11px] text-[var(--clavion-ink-subtle)] truncate mt-0.5">
                          27 free tools: HyperFrames, Books, 3D &amp; Docs
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      data-testid="tools-open-lab"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        onOpenWorkbench('deep_research');
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)] transition-colors cursor-pointer"
                    >
                      <FlaskConical className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-medium leading-tight">Intelligence Lab</div>
                        <div className="text-[11px] text-[var(--clavion-ink-subtle)] truncate mt-0.5">
                          JSON extractor, scoring &amp; audio overview
                        </div>
                      </div>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Right controls: Enhance + Live Studio + Voice Dictation + Send */}
            <div className="flex items-center gap-1 shrink-0">
              {enhancedUndoText !== null && !enhancing && (
                <button
                  type="button"
                  onClick={() => {
                    setText(enhancedUndoText);
                    setEnhancedUndoText(null);
                  }}
                  className="inline-flex items-center gap-1 px-2 min-w-[34px] min-h-[34px] rounded-xl text-xs font-medium text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-subtle)] hover:text-[var(--clavion-ink)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  aria-label="Undo prompt enhancement"
                  title="Restore original prompt"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden md:inline">Undo</span>
                </button>
              )}

              {text.trim().length >= 8 && !isStreaming && !recording && (
                <button
                  type="button"
                  onClick={() => void handleEnhancePrompt()}
                  disabled={enhancing || transcribing}
                  className="inline-flex items-center gap-1 px-2 min-w-[34px] min-h-[34px] rounded-xl text-xs font-medium text-[var(--clavion-accent-ink)] hover:bg-[var(--clavion-accent-soft)] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
                  aria-label="Enhance prompt with AI"
                  title="Upgrade prompt clarity & structure"
                >
                  {enhancing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : (
                    <Wand2 className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="hidden md:inline">{enhancing ? 'Enhancing…' : 'Enhance'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={onOpenLiveStudio}
                className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 min-w-[34px] min-h-[34px] rounded-xl text-xs font-medium text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-subtle)] hover:text-[var(--clavion-accent-ink)] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
                aria-label="Open Clavion Live Studio"
                title="Live Voice, Camera Vision & Translation"
              >
                <Radio className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Live</span>
              </button>

              <button
                type="button"
                onClick={recording ? stopRecording : startRecording}
                disabled={transcribing}
                className={`inline-flex items-center justify-center gap-1.5 px-2 min-w-[34px] min-h-[34px] rounded-xl text-xs font-medium transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] ${
                  recording
                    ? 'bg-[var(--clavion-error-bg)] text-[var(--clavion-error-accent)]'
                    : 'text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-subtle)] hover:text-[var(--clavion-ink)]'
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
                  <Mic className="w-4 h-4" />
                )}
              </button>

              {isStreaming ? (
                <button
                  type="button"
                  onClick={onStopStreaming}
                  className="p-2 min-w-[34px] min-h-[34px] flex items-center justify-center rounded-xl bg-[var(--clavion-ink)] text-[var(--clavion-bg)] hover:opacity-90 transition-opacity cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
                  aria-label="Stop generating"
                  title="Stop generating"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={(!text.trim() && attachments.length === 0) || transcribing}
                  className="p-2 min-w-[34px] min-h-[34px] flex items-center justify-center rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] disabled:bg-[var(--clavion-surface-subtle)] text-[var(--clavion-accent-contrast)] disabled:text-[var(--clavion-ink-subtle)] transition-colors cursor-pointer disabled:cursor-default focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
                  aria-label="Send message"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

        <div className="px-1.5 text-center text-[11px] text-[var(--clavion-ink-subtle)]">
          {attachError ? (
            <span className="text-[var(--clavion-error-accent)]">{attachError}</span>
          ) : (
            <span className="hidden sm:inline">Enter to send · Shift+Enter for new line · Paste (Ctrl+V) or drop images</span>
          )}
        </div>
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
    </div>
  );
}
