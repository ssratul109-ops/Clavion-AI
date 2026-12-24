import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  GitBranch,
  Globe,
  Headphones,
  Image as ImageIcon,
  Link2,
  Loader2,
  MapPin,
  MoreHorizontal,
  PanelRightOpen,
  Pencil,
  RotateCcw,
  ShieldCheck,
  Square,
  Terminal,
  ThumbsDown,
  ThumbsUp,
  Video,
  Volume2,
  Wand2,
  Wrench,
  X,
  ZoomIn,
} from 'lucide-react';
import { lazy, memo, Suspense, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import type {
  ArtifactItem,
  ChatMessageRecord,
  DecisionAuditResult,
  IntelligenceMode,
} from '../types/clavion';
import { ActivityTimeline } from './ActivityTimeline';
import { ClavionLogo } from './ClavionLogo';
import { CompareAnswerPane } from './CompareAnswerPane';
import { FaviconStack, SourceFavicon } from './SourcesPanel';
import { authFetch } from '../lib/adminApi';
import { enrichCitationsFromCache, getCitationHost } from '../lib/citationCache';
import { extractLiveDocFromMessage, stripStreamingMarkers } from '../lib/liveDocUtils';
import { formatNotebookMathMarkdown } from '../lib/mathNotebookFormatter';
import { getAdaptiveCommandColor, hexToSoftTint, tokenizeMessageForHighlight } from '../lib/commandRegistry';
import type { IntelligentUIKind } from './IntelligentUIWidget';

const LazyMarkdownRenderer = lazy(() =>
  import('./MarkdownRenderer').then((mod) => ({ default: mod.MarkdownRenderer })),
);
const LazyIntelligentUIWidget = lazy(() =>
  import('./IntelligentUIWidget').then((mod) => ({ default: mod.IntelligentUIWidget })),
);

interface OutlineHeading {
  id: string;
  label: string;
}

function slugifyHeading(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[`*_~[\]()]/g, '')
      .trim()
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .replace(/^-+|-+$/g, '') || 'section'
  );
}

function extractAnswerOutline(markdown: string, prefix: string): OutlineHeading[] {
  const headings: OutlineHeading[] = [];
  const seen = new Map<string, number>();
  let inFence = false;
  for (const rawLine of markdown.split('\n')) {
    const line = rawLine.trim();
    if (/^(`{3,}|~{3,})/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const match = /^(#{1,3})\s+(.+?)\s*#*$/.exec(line);
    if (!match) continue;
    const level = match[1].length;
    const rawLabel = match[2]
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[`*_~]/g, '')
      .trim();
    if (!rawLabel) continue;
    const base = slugifyHeading(rawLabel);
    const count = (seen.get(base) || 0) + 1;
    seen.set(base, count);
    const id = `${prefix}-${count === 1 ? base : `${base}-${count}`}`;
    if (level === 2) {
      headings.push({ id, label: rawLabel });
    }
  }
  return headings;
}

function detectPromptWidget(prompt: string): IntelligentUIKind | null {
  const q = prompt.toLowerCase();
  if (!q.trim()) return null;
  if (/(emi|loan calc|mortgage calc|calculator|scientific calc|unit convert)/.test(q)) {
    return 'calculator';
  }
  if (/(live chart|interactive chart|build a dashboard|mrr chart|revenue dashboard|bar chart|line chart|pie chart)/.test(q)) {
    return 'dashboard';
  }
  if (/(mini game|play a game|tic[- ]?tac[- ]?toe|play game)/.test(q)) {
    return 'game';
  }
  if (/(pomodoro|focus timer|countdown timer|study timer|stopwatch)/.test(q)) {
    return 'timer';
  }
  if (/(world map|flight distance|city distance|distance between|interactive map)/.test(q)) {
    return 'map';
  }
  if (/(projectile|physics sim|trajectory|gravity sim|simulation)/.test(q)) {
    return 'simulation';
  }
  return null;
}

const MODE_LABELS: Record<IntelligenceMode, string> = {
  auto: 'Auto',
  deep_think: 'Deep Think',
  research: 'Research',
  expert: 'Expert',
  creative: 'Creative',
};

function handleSpotlightMove(e: MouseEvent<HTMLElement>) {
  const rect = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
  e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
}

function formatCitationDomain(url: string, title: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    if (host.includes('vertexaisearch.cloud.google.com')) {
      return title.includes('.') ? title : 'Verified web source';
    }
    return host;
  } catch {
    return url;
  }
}

const REFINE_ACTIONS: Array<{ id: string; label: string; buildPrompt: (content: string) => string }> = [
  {
    id: 'shorter',
    label: 'Make shorter',
    buildPrompt: () => 'Rewrite your previous answer to be much shorter and punchier—keep only the most useful points.',
  },
  {
    id: 'simpler',
    label: 'Explain simply',
    buildPrompt: () => 'Explain your previous answer again in plain, everyday language with one simple real-life example.',
  },
  {
    id: 'deeper',
    label: 'Go deeper',
    buildPrompt: () => 'Expand on your previous answer with deeper reasoning, real examples, edge cases, and clear trade-offs.',
  },
  {
    id: 'bangla',
    label: 'বাংলায় লিখো',
    buildPrompt: () => 'আগের উত্তরটি সহজ, স্বাভাবিক ও সুন্দর বাংলায় অনুবাদ ও পরিষ্কারভাবে গুছিয়ে লিখে দাও।',
  },
  {
    id: 'canvas_app',
    label: 'Turn into interactive app',
    buildPrompt: (c) =>
      `Turn the ideas from your previous answer into a clean, polished, single-file interactive HTML/CSS/JS app that I can explore live right in Canvas:\n\n${c.slice(0, 2800)}`,
  },
];

interface MessageItemProps {
  message: ChatMessageRecord;
  isStreaming?: boolean;
  streamingStage?: string;
  streamingStages?: string[];
  streamingStartedAtMs?: number;
  voiceName: string;
  onEditUserMessage?: (messageId: string, updatedContent: string) => void;
  onRegenerateAssistant?: (messageId: string) => void;
  onOpenArtifact?: (artifact: ArtifactItem) => void;
  onOpenSources?: (messageId: string) => void;
  followUps?: string[];
  onSelectFollowUp?: (prompt: string) => void;
  comparePrompt?: string;
  compareHistory?: Array<{ role: 'user' | 'assistant'; content: string }>;
  customInstructions?: string;
  onAcceptCompareAnswer?: (messageId: string, content: string, modelUsed: string) => void;
  onForkFromMessage?: (messageId: string) => void;
  versionCount?: number;
  activeVersionIdx?: number;
  onSwitchVersion?: (messageId: string, nextIdx: number) => void;
  feedback?: 'up' | 'down' | null;
  onFeedback?: (messageId: string, next: 'up' | 'down' | null) => void;
  globalVisualEnabled?: boolean;
  isDark?: boolean;
}

function MessageItemComponent({
  message,
  isStreaming = false,
  streamingStage = '',
  streamingStages = [],
  streamingStartedAtMs,
  voiceName,
  onEditUserMessage,
  onRegenerateAssistant,
  onOpenArtifact,
  onOpenSources,
  followUps,
  onSelectFollowUp,
  comparePrompt,
  compareHistory,
  customInstructions,
  onAcceptCompareAnswer,
  onForkFromMessage,
  versionCount = 1,
  activeVersionIdx = 0,
  onSwitchVersion,
  feedback = null,
  onFeedback,
  globalVisualEnabled = true,
  isDark = true,
}: MessageItemProps) {
  const [copied, setCopied] = useState(false);
  const [briefOpen, setBriefOpen] = useState(false);
  const [stepsOpen, setStepsOpen] = useState(false);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'answer' | 'links' | 'images'>('answer');
  const [docsTraceOpen, setDocsTraceOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.content);
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [podcastLoading, setPodcastLoading] = useState(false);
  const [podcastPlaying, setPodcastPlaying] = useState(false);
  const [generatedAudio, setGeneratedAudio] = useState<{
    mode: 'tts' | 'podcast';
    src: string;
    ext: 'mp3' | 'wav';
  } | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditResult, setAuditResult] = useState<DecisionAuditResult | null>(null);
  const [previewImage, setPreviewImage] = useState<{ src: string; name: string } | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!editing) {
      setDraft(message.content);
    }
  }, [message.content, editing]);

  useEffect(() => {
    if (!previewImage) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewImage(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewImage]);

  useEffect(() => {
    if (!moreOpen) return;
    const onPointerDown = (e: globalThis.MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [moreOpen]);

  useEffect(() => {
    const stopOwnAudio = () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
      setAudioPlaying(false);
      setPodcastPlaying(false);
    };
    window.addEventListener('clavion-stop-audio', stopOwnAudio);
    return () => {
      window.removeEventListener('clavion-stop-audio', stopOwnAudio);
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  useEffect(() => {
    const currentSrc = generatedAudio?.src;
    return () => {
      if (currentSrc && currentSrc.startsWith('blob:')) {
        URL.revokeObjectURL(currentSrc);
      }
    };
  }, [generatedAudio?.src]);

  const attemptAudioPlayback = async (mode: 'tts' | 'podcast') => {
    const el = audioRef.current;
    if (!el) return;
    try {
      await el.play();
      setAudioPlaying(mode === 'tts');
      setPodcastPlaying(mode === 'podcast');
    } catch (err) {
      // Mobile Safari/Chrome or headless contexts block autoplay after async fetch;
      // the inline <audio controls> player remains visible for instant 1-tap playback.
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'AbortError') {
        setAudioPlaying(false);
        setPodcastPlaying(false);
        return;
      }
      setAudioError(err instanceof Error ? err.message : 'Speech playback failed.');
    }
  };

  useEffect(() => {
    if (!generatedAudio || !audioRef.current) return;
    audioRef.current.currentTime = 0;
    void attemptAudioPlayback(generatedAudio.mode);
  }, [generatedAudio]);

  const getReadableText = () => {
    const isAssistant = message.role === 'assistant';
    const parsed = extractLiveDocFromMessage(message.content);
    if (parsed.artifact) {
      const rawArtifact = stripStreamingMarkers(parsed.artifact.content);
      const artifactText =
        isAssistant && parsed.artifact.kind === 'markdown'
          ? formatNotebookMathMarkdown(rawArtifact)
          : rawArtifact;
      const proseText = isAssistant
        ? formatNotebookMathMarkdown(parsed.proseContent)
        : parsed.proseContent;
      return [artifactText, proseText].filter(Boolean).join('\n\n');
    }
    return isAssistant ? formatNotebookMathMarkdown(message.content) : message.content;
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(getReadableText());
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleExportMarkdown = () => {
    const parts = [
      `# Clavion Response`,
      `Mode: ${MODE_LABELS[message.mode]}${message.modelUsed ? ` · Model: ${message.modelUsed}` : ''}`,
      '',
      getReadableText(),
    ];
    if (message.citations.length > 0) {
      parts.push(
        '',
        '## Sources',
        ...message.citations.map((c, idx) => `${idx + 1}. [${c.title}](${c.url})`),
      );
    }
    const blob = new Blob([parts.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `clavion-${message.id.slice(0, 12)}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleSaveEdit = () => {
    const trimmed = draft.trim();
    if (!trimmed || !onEditUserMessage) return;
    setEditing(false);
    onEditUserMessage(message.id, trimmed);
  };

  const createAudioBlobUrl = (base64: string, mimeType: string) => {
    const binary = window.atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return URL.createObjectURL(new Blob([bytes], { type: mimeType }));
  };

  const handleToggleSpeak = async () => {
    if (audioPlaying && audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setAudioPlaying(false);
      return;
    }

    if (generatedAudio?.mode === 'tts' && audioRef.current) {
      window.dispatchEvent(new CustomEvent('clavion-stop-audio'));
      setAudioError(null);
      await attemptAudioPlayback('tts');
      return;
    }

    window.dispatchEvent(new CustomEvent('clavion-stop-audio'));
    setAudioError(null);
    setAudioLoading(true);
    try {
      const response = await authFetch('/api/audio/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: getReadableText(), voiceName, format: 'mp3' }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        audioBase64?: string;
        mimeType?: string;
        format?: 'mp3' | 'wav';
        error?: string;
      };
      if (!response.ok || !data.audioBase64) {
        throw new Error(data.error || 'Unable to generate audio.');
      }
      const mimeType = data.mimeType || 'audio/mpeg';
      const ext: 'mp3' | 'wav' = data.format === 'wav' || mimeType.includes('wav') ? 'wav' : 'mp3';
      setGeneratedAudio({
        mode: 'tts',
        src: createAudioBlobUrl(data.audioBase64, mimeType),
        ext,
      });
    } catch (err) {
      setAudioError(err instanceof Error ? err.message : 'Speech playback failed.');
    } finally {
      setAudioLoading(false);
    }
  };

  const handleTogglePodcast = async () => {
    if (podcastPlaying && audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setPodcastPlaying(false);
      return;
    }

    if (generatedAudio?.mode === 'podcast' && audioRef.current) {
      window.dispatchEvent(new CustomEvent('clavion-stop-audio'));
      setAudioError(null);
      await attemptAudioPlayback('podcast');
      return;
    }

    window.dispatchEvent(new CustomEvent('clavion-stop-audio'));
    setAudioError(null);
    setPodcastLoading(true);
    try {
      const response = await authFetch('/api/audio/podcast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: message.content,
          hostVoice: 'Puck',
          coHostVoice: voiceName || 'Kore',
          format: 'mp3',
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        audioBase64?: string;
        mimeType?: string;
        format?: 'mp3' | 'wav';
        error?: string;
      };
      if (!response.ok || !data.audioBase64) {
        throw new Error(data.error || 'Unable to generate audio overview.');
      }
      const mimeType = data.mimeType || 'audio/mpeg';
      const ext: 'mp3' | 'wav' = data.format === 'wav' || mimeType.includes('wav') ? 'wav' : 'mp3';
      setGeneratedAudio({
        mode: 'podcast',
        src: createAudioBlobUrl(data.audioBase64, mimeType),
        ext,
      });
    } catch (err) {
      setAudioError(err instanceof Error ? err.message : 'Podcast generation failed.');
    } finally {
      setPodcastLoading(false);
    }
  };

  const handleRunAudit = async () => {
    if (auditResult) {
      setAuditResult(null);
      return;
    }
    setAudioError(null);
    setAuditLoading(true);
    try {
      const res = await authFetch('/api/decisions/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'response_audit', input: message.content }),
      });
      const data = (await res.json().catch(() => ({}))) as { audit?: DecisionAuditResult; error?: string };
      if (!res.ok || !data.audit) {
        throw new Error(data.error || 'Quality audit failed.');
      }
      setAuditResult(data.audit);
    } catch (err) {
      setAudioError(err instanceof Error ? err.message : 'Unable to audit response.');
    } finally {
      setAuditLoading(false);
    }
  };

  const formattedTime = new Date(message.createdAtMs || Date.now()).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  if (message.role === 'user') {
    const previewableImages = message.attachments.filter((att) => Boolean(att.previewUrl));
    const chipAttachments = message.attachments.filter((att) => !att.previewUrl);

    return (
      <div id={`turn-${message.id}`} data-turn-id={message.id} className="group flex flex-col items-end gap-2 scroll-mt-6">
        {previewableImages.length > 0 && (
          <div
            className={`grid gap-2 justify-items-end ${
              previewableImages.length === 1
                ? 'grid-cols-1 max-w-[240px]'
                : 'grid-cols-2 max-w-[360px]'
            }`}
          >
            {previewableImages.map((att, idx) => (
              <button
                key={`img_${att.name}_${idx}`}
                type="button"
                onClick={() => setPreviewImage({ src: att.previewUrl!, name: att.name })}
                className="group/msgimg relative overflow-hidden rounded-2xl bg-[var(--clavion-surface-subtle)] cursor-zoom-in text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--clavion-accent)]"
                title={`Click to view ${att.name}`}
                aria-label={`View attached image ${att.name}`}
              >
                <img
                  src={att.previewUrl}
                  alt={att.name}
                  referrerPolicy="no-referrer"
                  className={`w-full object-cover transition-transform duration-200 group-hover/msgimg:scale-[1.02] ${
                    previewableImages.length === 1 ? 'max-h-48' : 'h-32'
                  }`}
                />
                <span className="pointer-events-none absolute top-2 right-2 w-7 h-7 rounded-full bg-black/55 text-white flex items-center justify-center opacity-0 group-hover/msgimg:opacity-100 transition-opacity">
                  <ZoomIn className="w-3.5 h-3.5" />
                </span>
              </button>
            ))}
          </div>
        )}

        {(chipAttachments.length > 0 || editing || message.content.trim().length > 0) && (
          <div className="max-w-[90%] sm:max-w-[78%] rounded-[20px] border border-[var(--clavion-accent)]/12 bg-[var(--clavion-user-bubble)] px-4.5 py-2.5 text-[15px] leading-[1.58] text-[var(--clavion-user-bubble-ink)] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            {chipAttachments.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-2">
                {chipAttachments.map((att, idx) => {
                  const mime = att.mimeType?.toLowerCase() || '';
                  const ext = att.name.split('.').pop()?.toLowerCase() || '';
                  const isImg =
                    mime.startsWith('image/') ||
                    ['png', 'jpg', 'jpeg', 'jfif', 'webp', 'gif', 'avif', 'svg', 'bmp'].includes(ext);
                  const isAudio = mime.startsWith('audio/') || ['mp3', 'wav', 'aac', 'm4a', 'ogg', 'flac'].includes(ext);
                  const isVideo = mime.startsWith('video/') || ['mp4', 'webm', 'mov', 'mkv', 'avi'].includes(ext);
                  return (
                    <div
                      key={`${att.name}_${idx}`}
                      className="inline-flex items-center gap-1.5 text-xs text-[var(--clavion-ink-muted)] bg-[var(--clavion-surface)] rounded-lg px-2.5 py-1"
                    >
                      {isImg ? (
                        <ImageIcon className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                      ) : isAudio ? (
                        <Volume2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      ) : isVideo ? (
                        <Video className="w-3.5 h-3.5 text-purple-500 shrink-0" />
                      ) : (
                        <FileText className="w-3.5 h-3.5 text-[var(--clavion-ink-muted)] shrink-0" />
                      )}
                      <span className="truncate max-w-[180px] font-medium">{att.name}</span>
                    </div>
                  );
                })}
              </div>
            )}

          {editing ? (
            <div className="space-y-2.5 min-w-[240px] sm:min-w-[380px]">
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                    e.preventDefault();
                    handleSaveEdit();
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    setEditing(false);
                    setDraft(message.content);
                  }
                }}
                rows={3}
                aria-label="Edit user message"
                className="w-full rounded-xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface)] p-3 text-sm text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditing(false);
                    setDraft(message.content);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-hover)] whitespace-nowrap cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Cancel</span>
                </button>
                <button
                  type="button"
                  onClick={handleSaveEdit}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] whitespace-nowrap cursor-pointer"
                >
                  <span>Save &amp; Run</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="whitespace-pre-wrap break-words">
              {globalVisualEnabled && message.content.includes('/')
                ? tokenizeMessageForHighlight(message.content).map((seg, idx) => {
                    if (seg.type === 'command' && seg.meta) {
                      const fg = getAdaptiveCommandColor(seg.meta, isDark);
                      return (
                        <span
                          key={`cmd_${idx}`}
                          title={`${seg.meta.label} · ${seg.meta.category}`}
                          style={{
                            color: fg,
                            backgroundColor: hexToSoftTint(fg, isDark ? 0.16 : 0.11),
                          }}
                          className="rounded px-1 py-0.5 font-medium"
                        >
                          {seg.value}
                        </span>
                      );
                    }
                    return <span key={`txt_${idx}`}>{seg.value}</span>;
                  })
                : message.content}
            </div>
          )}
          </div>
        )}

        {!editing && (
          <div className="mt-1.5 flex items-center gap-2 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-150">
            <span className="text-xs text-[var(--clavion-ink-subtle)] tabular-nums">
              {formattedTime}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="p-1.5 text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] rounded-lg transition-colors cursor-pointer"
              aria-label="Copy message"
              title="Copy"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-[var(--clavion-success)]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
            {onEditUserMessage && (
              <button
                type="button"
                onClick={() => {
                  setDraft(message.content);
                  setEditing(true);
                }}
                className="p-1.5 text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] rounded-lg transition-colors cursor-pointer"
                aria-label="Edit message"
                title="Edit and resend"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {previewImage && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Image preview: ${previewImage.name}`}
            onClick={() => setPreviewImage(null)}
            className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-4xl max-h-[90vh] flex flex-col items-center gap-3"
            >
              <div className="w-full flex items-center justify-between gap-4 text-white/90 text-xs px-1">
                <span className="truncate font-medium">{previewImage.name}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={previewImage.src}
                    download={previewImage.name}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 text-white transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Save</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setPreviewImage(null)}
                    className="p-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white transition-colors cursor-pointer"
                    aria-label="Close image preview"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <img
                src={previewImage.src}
                alt={previewImage.name}
                referrerPolicy="no-referrer"
                className="max-w-full max-h-[80vh] rounded-2xl object-contain border border-white/15 shadow-2xl bg-black/40"
              />
            </div>
          </div>
        )}
      </div>
    );
  }

  const parsedLiveDoc =
    message.role === 'assistant'
      ? extractLiveDocFromMessage(message.content)
      : { artifact: null, docOps: [], proseContent: message.content };
  const docArtifact = parsedLiveDoc.artifact;
  const effectiveDocOps =
    message.docOps && message.docOps.length > 0 ? message.docOps : parsedLiveDoc.docOps;
  const effectiveProse = parsedLiveDoc.proseContent;

  const answerOutline = useMemo(
    () =>
      !isStreaming && message.role === 'assistant' && effectiveProse.length >= 240
        ? extractAnswerOutline(effectiveProse, message.id)
        : [],
    [isStreaming, message.role, effectiveProse, message.id],
  );

  const markdownFallback = (
    <div className="text-[15.5px] leading-[1.78] text-[var(--clavion-ink)]/92 dark:text-[var(--clavion-ink)] whitespace-pre-wrap break-words">
      {effectiveProse}
    </div>
  );

  const placeUrls = new Set((message.places ?? []).map((p) => p.url));
  const rawWebCitations = message.citations.filter((c) => !placeUrls.has(c.url));
  const webCitations = useMemo(
    () => enrichCitationsFromCache(rawWebCitations),
    [rawWebCitations],
  );
  const responseImages = useMemo(() => {
    const items: Array<{ src: string; title: string; sourceUrl?: string }> = [];
    const seen = new Set<string>();
    const imgRegex = /!\[([^\]]*)\]\(([^)\s]+)\)/g;
    let match: RegExpExecArray | null;
    while ((match = imgRegex.exec(effectiveProse)) !== null) {
      const src = match[2]?.trim();
      if (src && (src.startsWith('https://') || src.startsWith('/assets/aistudio/')) && !seen.has(src)) {
        seen.add(src);
        items.push({ src, title: match[1]?.trim() || 'Visual result' });
      }
    }
    for (const cit of webCitations) {
      if (cit.imageUrl && cit.imageUrl.startsWith('https://') && !seen.has(cit.imageUrl)) {
        seen.add(cit.imageUrl);
        items.push({ src: cit.imageUrl, title: cit.title, sourceUrl: cit.url });
      }
    }
    return items.slice(0, 12);
  }, [effectiveProse, webCitations]);
  const readableForMetrics = docArtifact
    ? `${stripStreamingMarkers(docArtifact.content)}\n\n${effectiveProse}`
    : message.content;
  const replyWordCount = readableForMetrics.trim()
    ? readableForMetrics.trim().split(/\s+/).length
    : 0;
  const replyReadMinutes = Math.max(1, Math.round(replyWordCount / 210));

  const handleCopyWithSources = () => {
    const sourcesBlock =
      webCitations.length > 0
        ? `\n\nSources:\n${webCitations.map((c) => `- [${c.title}](${c.url})`).join('\n')}`
        : '';
    void navigator.clipboard.writeText(`${getReadableText()}${sourcesBlock}`).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }).catch(() => {});
  };

  return (
    <article id={`turn-${message.id}`} className="group w-full min-w-0 scroll-mt-6">
      <div className="w-full min-w-0 space-y-4">

        {!isStreaming &&
          (webCitations.length > 0 || (message.places?.length ?? 0) > 0 || responseImages.length > 0) && (
            <div className="flex items-center justify-between gap-3 border-b border-[var(--clavion-border)] pb-2">
              <div className="flex items-center gap-1" role="tablist" aria-label="Response views">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'answer'}
                  onClick={() => setActiveTab('answer')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[12.5px] font-medium transition-colors cursor-pointer ${
                    activeTab === 'answer'
                      ? 'text-[var(--clavion-ink)] bg-[var(--clavion-surface-hover)]'
                      : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
                  }`}
                >
                  <ClavionLogo size={13} />
                  <span>Answer</span>
                </button>
                {webCitations.length > 0 && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'links'}
                    onClick={() => setActiveTab('links')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[12.5px] font-medium transition-colors cursor-pointer ${
                      activeTab === 'links'
                        ? 'text-[var(--clavion-ink)] bg-[var(--clavion-surface-hover)]'
                        : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
                    }`}
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>Links</span>
                    <span className="text-[11px] text-[var(--clavion-ink-subtle)] tabular-nums">
                      {webCitations.length}
                    </span>
                  </button>
                )}
                {responseImages.length > 0 && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'images'}
                    onClick={() => setActiveTab('images')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[12.5px] font-medium transition-colors cursor-pointer ${
                      activeTab === 'images'
                        ? 'text-[var(--clavion-ink)] bg-[var(--clavion-surface-hover)]'
                        : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
                    }`}
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Images</span>
                    <span className="text-[11px] text-[var(--clavion-ink-subtle)] tabular-nums">
                      {responseImages.length}
                    </span>
                  </button>
                )}
              </div>

              {onOpenSources && (webCitations.length > 0 || (message.places?.length ?? 0) > 0) && (
                <button
                  type="button"
                  onClick={() => onOpenSources(message.id)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[12px] font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer shrink-0"
                  title="Inspect all sources in side panel"
                >
                  {webCitations.length > 0 && <FaviconStack citations={webCitations} max={3} />}
                  <span className="tabular-nums">
                    {webCitations.length + (message.places?.length ?? 0)}
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)]" />
                </button>
              )}
            </div>
          )}

        {isStreaming && !message.content && (
          <ActivityTimeline
            stages={streamingStages}
            activeStage={streamingStage}
            hasStreamingText={Boolean(message.content)}
            startedAtMs={streamingStartedAtMs || message.createdAtMs}
          />
        )}

        {message.toolSteps && message.toolSteps.length > 0 && activeTab === 'answer' && (
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => setStepsOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] transition-colors cursor-pointer"
            >
              <span>
                {isStreaming
                  ? `Working · ${message.toolSteps.length} ${message.toolSteps.length === 1 ? 'step' : 'steps'}`
                  : `Finished · ${message.toolSteps.length} ${message.toolSteps.length === 1 ? 'step' : 'steps'}`}
              </span>
              {stepsOpen ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </button>
            {stepsOpen && (
              <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] divide-y divide-[var(--clavion-border)] overflow-hidden">
                {message.toolSteps.map((step, idx) => (
                  <div
                    key={`${step.name}_${idx}`}
                    className="flex items-center gap-2 px-3.5 py-2 text-xs text-[var(--clavion-ink-muted)]"
                  >
                    <Wrench className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)] shrink-0" />
                    <span className="font-mono-code font-medium text-[var(--clavion-ink)]">{step.name}</span>
                    <span className="text-[var(--clavion-ink-subtle)]" aria-hidden="true">·</span>
                    <span className="truncate">{step.summary}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'links' && (
          <div className="space-y-2">
            {webCitations.map((cit, idx) => {
              const host = getCitationHost(cit.url, cit.source);
              return (
                <a
                  key={`lnk_${cit.url}_${idx}`}
                  href={cit.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group/card block rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-border-strong)] p-3.5 transition-colors space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[11px] font-mono-code tabular-nums text-[var(--clavion-ink-subtle)]">
                        {idx + 1}.
                      </span>
                      <SourceFavicon url={cit.url} source={cit.source} size={15} />
                      <span className="text-[11.5px] font-medium text-[var(--clavion-ink-muted)] truncate">
                        {host}
                      </span>
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0 text-[var(--clavion-ink-subtle)] group-hover/card:text-[var(--clavion-ink)]" />
                  </div>
                  <div className="text-[13.5px] font-semibold text-[var(--clavion-ink)] group-hover/card:text-[var(--clavion-accent-ink)] transition-colors">
                    {cit.title}
                  </div>
                  {cit.snippet && (
                    <p className="text-[12.5px] text-[var(--clavion-ink-muted)] leading-relaxed line-clamp-3">
                      {cit.snippet}
                    </p>
                  )}
                </a>
              );
            })}
          </div>
        )}

        {activeTab === 'images' && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {responseImages.map((img, idx) => (
              <div
                key={`imgtab_${img.src}_${idx}`}
                className="group/imgcard rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] overflow-hidden flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => setPreviewImage({ src: img.src, name: img.title })}
                  className="relative aspect-[4/3] w-full overflow-hidden bg-[var(--clavion-surface-subtle)] cursor-zoom-in"
                >
                  <img
                    src={img.src}
                    alt={img.title}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      const parent = e.currentTarget.closest('.group\\/imgcard') as HTMLElement | null;
                      if (parent) parent.style.display = 'none';
                    }}
                    className="w-full h-full object-cover group-hover/imgcard:scale-[1.03] transition-transform duration-200"
                  />
                </button>
                <div className="px-2.5 py-2 flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-[var(--clavion-ink)] font-medium truncate">{img.title}</span>
                  {img.sourceUrl && (
                    <a
                      href={img.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] shrink-0"
                      title="Open image source"
                    >
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'answer' && message.codeExecutions && message.codeExecutions.length > 0 && (
          <div className="space-y-2.5">
            {message.codeExecutions.map((exec, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface-elevated)] dark:bg-[var(--clavion-rail)] overflow-hidden shadow-[inset_0_1px_0_0_var(--clavion-specular),var(--clavion-shadow)]"
              >
                <div className="flex items-center justify-between h-9 px-3.5 border-b border-[var(--clavion-border)] bg-[var(--clavion-rail)] text-xs">
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--clavion-ink-muted)]">
                    <Terminal className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />
                    <span>Code Runner</span>
                  </span>
                  {exec.outcome && (
                    <span
                      className={`text-[11px] font-medium ${
                        exec.outcome.includes('OK')
                          ? 'text-[var(--clavion-success)]'
                          : 'text-[var(--clavion-error-accent)]'
                      }`}
                    >
                      {exec.outcome.includes('OK') ? 'Finished' : exec.outcome.replace('OUTCOME_', '')}
                    </span>
                  )}
                </div>
                {exec.code && (
                  <pre className="p-3.5 text-[12.5px] font-mono-code text-[var(--clavion-ink)] overflow-x-auto leading-[1.65]">
                    {exec.code}
                  </pre>
                )}
                {exec.output && (
                  <div className="px-3.5 py-2.5 border-t border-[var(--clavion-border)] bg-[var(--clavion-rail)]/70">
                    <div className="text-[11px] font-medium text-[var(--clavion-ink-subtle)] mb-1">
                      Result
                    </div>
                    <pre className="text-xs font-mono-code text-[var(--clavion-ink-muted)] whitespace-pre-wrap break-words leading-relaxed">
                      {exec.output}
                    </pre>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {activeTab === 'answer' && message.reasoningSummary && (
          <div className="rounded-xl border border-[var(--clavion-border)] hover:border-[var(--clavion-border-strong)] bg-[var(--clavion-surface)] transition-colors shadow-[inset_0_1px_0_0_var(--clavion-specular)] overflow-hidden">
            <button
              type="button"
              onClick={() => setBriefOpen((prev) => !prev)}
              className="w-full flex items-center justify-between px-3.5 py-2.5 text-left text-xs font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] transition-colors cursor-pointer"
            >
              <span>How I thought about this</span>
              {briefOpen ? (
                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 shrink-0" />
              )}
            </button>
            {briefOpen && (
              <div className="px-4 pb-3.5 pt-2.5 border-t border-[var(--clavion-border)] text-[13.5px] leading-relaxed text-[var(--clavion-ink-muted)]">
                <Suspense fallback={<div className="whitespace-pre-wrap">{message.reasoningSummary}</div>}>
                  <LazyMarkdownRenderer content={message.reasoningSummary} />
                </Suspense>
              </div>
            )}
          </div>
        )}

        {(effectiveDocOps.length > 0 || docArtifact) && activeTab === 'answer' && (
          <div className="space-y-2.5">
            {effectiveDocOps.length > 0 && (() => {
              const runningOp = [...effectiveDocOps].reverse().find((op) => op.status === 'running');
              const totalMs = effectiveDocOps.reduce((sum, op) => sum + (op.durationMs || 0), 0);
              const isExpanded = docsTraceOpen || Boolean(isStreaming && runningOp);
              return (
                <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] overflow-hidden shadow-[inset_0_1px_0_0_var(--clavion-specular)]">
                  <button
                    type="button"
                    onClick={() => setDocsTraceOpen((prev) => !prev)}
                    className="w-full flex items-center justify-between gap-3 px-3.5 py-2 text-left text-xs hover:bg-[var(--clavion-surface-hover)]/60 transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0 font-medium text-[var(--clavion-ink)]">
                      {runningOp && isStreaming ? (
                        <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse shrink-0" />
                      ) : (
                        <FileText className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)] shrink-0" />
                      )}
                      <span>Clavion Docs</span>
                      <span className="text-[var(--clavion-ink-subtle)] font-normal truncate tabular-nums">
                        {runningOp && isStreaming
                          ? `· ${runningOp.label}`
                          : totalMs >= 1000
                            ? `· ${effectiveDocOps.length} steps (${Math.round(totalMs / 1000)}s)`
                            : `· ${effectiveDocOps.length} steps`}
                      </span>
                    </span>
                    {isExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] shrink-0" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] shrink-0" />
                    )}
                  </button>
                  {isExpanded && (
                    <div className="px-3.5 py-2 border-t border-[var(--clavion-border)] bg-[var(--clavion-rail)]/55 space-y-1.5">
                      {effectiveDocOps.map((op) => (
                        <div
                          key={op.id}
                          className="flex items-center justify-between gap-2 text-[11.5px] text-[var(--clavion-ink-muted)]"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide shrink-0 ${
                                op.action === 'create'
                                  ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                                  : op.action === 'add_tab'
                                    ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-300'
                                    : 'bg-amber-500/12 text-amber-600 dark:text-amber-300'
                              }`}
                            >
                              {op.action === 'create'
                                ? 'Create'
                                : op.action === 'add_tab'
                                  ? 'Add tab'
                                  : 'Update'}
                            </span>
                            <span className="truncate">{op.label}</span>
                          </div>
                          <span className="text-[10.5px] font-mono-code text-[var(--clavion-ink-subtle)] tabular-nums shrink-0">
                            {op.status === 'running'
                              ? 'Live…'
                              : typeof op.durationMs === 'number' && op.durationMs >= 1000
                                ? `${Math.round(op.durationMs / 1000)}s`
                                : 'Done'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}

            {docArtifact && (
              <button
                type="button"
                onClick={() =>
                  onOpenArtifact?.({
                    ...docArtifact,
                    isStreaming: Boolean(isStreaming),
                    docOps: effectiveDocOps,
                  })
                }
                className="group/doc w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] hover:bg-[var(--clavion-surface-elevated)] shadow-[inset_0_1px_0_0_var(--clavion-specular)] transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-rail)] flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4 text-[var(--clavion-accent-ink)]" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-semibold text-[var(--clavion-ink)] truncate">
                      {docArtifact.title}
                    </div>
                    <div className="text-[11.5px] text-[var(--clavion-ink-muted)] truncate tabular-nums">
                      {isStreaming
                        ? 'Streaming live in Canvas…'
                        : docArtifact.tabs && docArtifact.tabs.length > 1
                          ? `Clavion Docs · ${docArtifact.tabs.length} tabs`
                          : `${(docArtifact.language || docArtifact.kind).toUpperCase()} · Click to open`}
                    </div>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-rail)] text-[11.5px] font-medium text-[var(--clavion-ink-muted)] group-hover/doc:text-[var(--clavion-ink)] whitespace-nowrap shrink-0">
                  <PanelRightOpen className="w-3.5 h-3.5" />
                  <span>{isStreaming ? 'View live' : 'Open'}</span>
                </span>
              </button>
            )}
          </div>
        )}

        {activeTab === 'answer' && effectiveProse ? (
          <div className="space-y-3">
            {answerOutline.length >= 3 && (
              <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOutlineOpen((prev) => !prev)}
                  aria-expanded={outlineOpen}
                  className="w-full flex items-center justify-between gap-3 px-3.5 py-2 text-left text-[12px] font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]/55 transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <span>Contents</span>
                    <span className="text-[var(--clavion-ink-subtle)] font-normal tabular-nums">
                      · {answerOutline.length} sections
                    </span>
                  </span>
                  {outlineOpen ? (
                    <ChevronDown className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] shrink-0" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] shrink-0" />
                  )}
                </button>
                {outlineOpen && (
                  <nav
                    aria-label="Answer sections"
                    className="px-2 py-1.5 border-t border-[var(--clavion-border)] bg-[var(--clavion-rail)]/55 grid grid-cols-1 sm:grid-cols-2 gap-0.5"
                  >
                    {answerOutline.map((heading, idx) => (
                      <button
                        key={heading.id}
                        type="button"
                        onClick={() => {
                          const target = document.getElementById(heading.id);
                          target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }}
                        className="flex items-center gap-2 px-2 py-1.5 rounded-lg text-left text-[12.5px] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer min-w-0"
                      >
                        <span className="text-[11px] font-mono-code tabular-nums text-[var(--clavion-ink-subtle)] shrink-0">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span className="truncate">{heading.label}</span>
                      </button>
                    ))}
                  </nav>
                )}
              </div>
            )}
            <div className="space-y-1">
              <Suspense fallback={markdownFallback}>
                <LazyMarkdownRenderer
                  content={effectiveProse}
                  onOpenArtifact={onOpenArtifact}
                  headingIdPrefix={answerOutline.length >= 3 ? message.id : undefined}
                />
              </Suspense>
              {isStreaming && !docArtifact && (
                <span
                  className="inline-block w-2 h-4 align-middle rounded-[2px] bg-[var(--clavion-accent)] animate-clavion-caret"
                  aria-label="Generating response"
                />
              )}
            </div>
            {!isStreaming && comparePrompt && (() => {
              const detectedKind = detectPromptWidget(comparePrompt);
              if (!detectedKind) return null;
              return (
                <Suspense fallback={null}>
                  <LazyIntelligentUIWidget initialKind={detectedKind} compact />
                </Suspense>
              );
            })()}
          </div>
        ) : null}

        {message.places && message.places.length > 0 && (
          <div className="pt-3 border-t border-[var(--clavion-border)]">
            <div className="text-[12px] font-medium text-[var(--clavion-ink-muted)] mb-2.5 tabular-nums flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />
              <span>Nearby Places ({message.places.length})</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {message.places.map((place, idx) => (
                <a
                  key={`${place.url}_${idx}`}
                  href={place.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onMouseMove={handleSpotlightMove}
                  className="clavion-spotlight-card group/card flex flex-col justify-between gap-1.5 px-3.5 py-2.5 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-border-strong)] hover:bg-[var(--clavion-surface-elevated)] shadow-[inset_0_1px_0_0_var(--clavion-specular)] transition-colors text-xs"
                >
                  <div className="relative z-10 flex items-start justify-between gap-2">
                    <span className="font-medium text-[var(--clavion-ink)] truncate">
                      {place.title}
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0 text-[var(--clavion-ink-subtle)] group-hover/card:text-[var(--clavion-ink)] transition-colors mt-0.5" />
                  </div>
                  {place.snippets[0] && (
                    <p className="relative z-10 text-[11.5px] text-[var(--clavion-ink-muted)] line-clamp-2 leading-relaxed">
                      “{place.snippets[0]}”
                    </p>
                  )}
                </a>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'answer' && webCitations.length > 0 && (
          <div className="pt-2 flex flex-wrap items-center gap-2">
            {onOpenSources ? (
              <button
                type="button"
                onClick={() => onOpenSources(message.id)}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-border-strong)] hover:bg-[var(--clavion-surface-elevated)] text-xs font-medium text-[var(--clavion-ink)] transition-colors cursor-pointer"
              >
                <FaviconStack citations={webCitations} max={4} />
                <span className="tabular-nums">
                  {webCitations.length} {webCitations.length === 1 ? 'source' : 'sources'}
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)]" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab('links')}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-border-strong)] text-xs font-medium text-[var(--clavion-ink)] transition-colors cursor-pointer"
              >
                <FaviconStack citations={webCitations} max={4} />
                <span className="tabular-nums">
                  {webCitations.length} {webCitations.length === 1 ? 'source' : 'sources'}
                </span>
              </button>
            )}
          </div>
        )}

        {auditResult && (
          <div className="rounded-xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface)] overflow-hidden shadow-[inset_0_1px_0_0_var(--clavion-specular)] text-xs">
            <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[var(--clavion-border)] bg-[var(--clavion-rail)]">
              <span className="font-semibold text-[var(--clavion-ink)] flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />
                <span>Quick fact check</span>
              </span>
              <span className="text-[11px] text-[var(--clavion-ink-subtle)] tabular-nums">
                Source match {(auditResult.groundedness.probability * 100).toFixed(0)}%
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-[var(--clavion-border)] text-[11.5px] text-[var(--clavion-ink-muted)]">
              <div className="bg-[var(--clavion-surface)] px-3.5 py-2.5">
                <div className="font-medium text-[var(--clavion-ink)] tabular-nums">
                  Accuracy {(auditResult.factuality.normalized * 100).toFixed(0)}% · confidence{' '}
                  {(auditResult.factuality.confidence * 100).toFixed(0)}%
                </div>
                <div className="mt-0.5 truncate">{auditResult.factuality.label}</div>
              </div>
              <div className="bg-[var(--clavion-surface)] px-3.5 py-2.5">
                <div className="font-medium text-[var(--clavion-ink)] tabular-nums">
                  Coverage {(auditResult.completeness.normalized * 100).toFixed(0)}% · confidence{' '}
                  {(auditResult.completeness.confidence * 100).toFixed(0)}%
                </div>
                <div className="mt-0.5 truncate">{auditResult.completeness.label}</div>
              </div>
            </div>
          </div>
        )}

        {!isStreaming && message.content && (
          <div className="pt-1 flex flex-wrap items-center gap-0.5 text-[var(--clavion-ink-subtle)]">
            <button
              type="button"
              onClick={handleCopy}
              aria-label={copied ? 'Copied response' : 'Copy response'}
              title={copied ? 'Copied' : 'Copy'}
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg hover:bg-[var(--clavion-surface-hover)] hover:text-[var(--clavion-ink)] transition-colors cursor-pointer"
            >
              {copied ? (
                <Check className="w-4 h-4 text-[var(--clavion-success)]" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </button>

            {onFeedback && (
              <>
                <button
                  type="button"
                  onClick={() => onFeedback(message.id, feedback === 'up' ? null : 'up')}
                  aria-label="Helpful reply"
                  aria-pressed={feedback === 'up'}
                  title="Good answer"
                  className={`w-8 h-8 inline-flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                    feedback === 'up'
                      ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                      : 'hover:bg-[var(--clavion-surface-hover)] hover:text-[var(--clavion-ink)]'
                  }`}
                >
                  <ThumbsUp className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onFeedback(message.id, feedback === 'down' ? null : 'down')}
                  aria-label="Needs improvement"
                  aria-pressed={feedback === 'down'}
                  title="Could be better"
                  className={`w-8 h-8 inline-flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                    feedback === 'down'
                      ? 'bg-[var(--clavion-error-bg)] text-[var(--clavion-error-accent)]'
                      : 'hover:bg-[var(--clavion-surface-hover)] hover:text-[var(--clavion-ink)]'
                  }`}
                >
                  <ThumbsDown className="w-4 h-4" />
                </button>
              </>
            )}

            <button
              type="button"
              disabled={audioLoading || podcastLoading}
              onClick={() => void handleToggleSpeak()}
              aria-label={audioPlaying ? 'Stop audio' : 'Read aloud'}
              title={audioPlaying ? 'Stop audio' : audioLoading ? 'Preparing voice…' : 'Read aloud'}
              className={`w-8 h-8 inline-flex items-center justify-center rounded-lg transition-colors disabled:opacity-50 cursor-pointer ${
                audioPlaying
                  ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                  : 'hover:bg-[var(--clavion-surface-hover)] hover:text-[var(--clavion-ink)]'
              }`}
            >
              {audioLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : audioPlaying ? (
                <Square className="w-3.5 h-3.5 fill-current" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>

            {onRegenerateAssistant && (
              <button
                type="button"
                onClick={() => onRegenerateAssistant(message.id)}
                aria-label="Regenerate response"
                title="Try again"
                className="w-8 h-8 inline-flex items-center justify-center rounded-lg hover:bg-[var(--clavion-surface-hover)] hover:text-[var(--clavion-ink)] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}

            {versionCount > 1 && onSwitchVersion && (
              <div
                className="inline-flex items-center gap-0.5 px-1.5 h-7 rounded-lg text-[12px] font-medium text-[var(--clavion-ink-muted)] tabular-nums"
                aria-label="Answer version switcher"
              >
                <button
                  type="button"
                  disabled={activeVersionIdx <= 0}
                  onClick={() => onSwitchVersion(message.id, activeVersionIdx - 1)}
                  className="p-0.5 rounded hover:bg-[var(--clavion-surface-hover)] disabled:opacity-35 cursor-pointer disabled:cursor-default"
                  aria-label="Previous version"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="px-0.5">
                  {activeVersionIdx + 1}/{versionCount}
                </span>
                <button
                  type="button"
                  disabled={activeVersionIdx >= versionCount - 1}
                  onClick={() => onSwitchVersion(message.id, activeVersionIdx + 1)}
                  className="p-0.5 rounded hover:bg-[var(--clavion-surface-hover)] disabled:opacity-35 cursor-pointer disabled:cursor-default"
                  aria-label="Next version"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Clean More menu for Refine, Podcast, Fact Check, Canvas, Compare, Branch & Export */}
            <div className="relative" ref={moreRef}>
              <button
                type="button"
                onClick={() => setMoreOpen((prev) => !prev)}
                aria-label="More actions"
                aria-haspopup="menu"
                aria-expanded={moreOpen}
                title="More actions"
                className={`w-8 h-8 inline-flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                  moreOpen || compareOpen || podcastPlaying
                    ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                    : 'hover:bg-[var(--clavion-surface-hover)] hover:text-[var(--clavion-ink)]'
                }`}
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              {moreOpen && (
                <div
                  role="menu"
                  style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
                  className="absolute left-0 bottom-full mb-1.5 w-56 max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] p-1.5 z-40 space-y-0.5 text-[12.5px]"
                >
                  {onSelectFollowUp && (
                    <>
                      <div className="px-2.5 py-1 text-[11px] font-medium text-[var(--clavion-ink-subtle)] flex items-center gap-1.5">
                        <Wand2 className="w-3 h-3" />
                        <span>Refine response</span>
                      </div>
                      {REFINE_ACTIONS.map((act) => (
                        <button
                          key={act.id}
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMoreOpen(false);
                            onSelectFollowUp(act.buildPrompt(message.content));
                          }}
                          className="w-full text-left px-2.5 py-1.5 rounded-xl font-medium text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
                        >
                          {act.label}
                        </button>
                      ))}
                      <div className="my-1 border-t border-[var(--clavion-border)]" />
                    </>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    disabled={podcastLoading || audioLoading}
                    onClick={() => {
                      setMoreOpen(false);
                      void handleTogglePodcast();
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left font-medium text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] disabled:opacity-50 cursor-pointer"
                  >
                    {podcastPlaying ? <Square className="w-3.5 h-3.5 shrink-0" /> : <Headphones className="w-3.5 h-3.5 shrink-0" />}
                    <span>{podcastPlaying ? 'Stop podcast' : podcastLoading ? 'Making podcast…' : 'Podcast summary'}</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    disabled={auditLoading}
                    onClick={() => {
                      setMoreOpen(false);
                      void handleRunAudit();
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left font-medium text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] disabled:opacity-50 cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>{auditLoading ? 'Checking…' : auditResult ? 'Hide fact check' : 'Fact check'}</span>
                  </button>

                  <div className="my-1 border-t border-[var(--clavion-border)]" />

                  {onOpenArtifact && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMoreOpen(false);
                        onOpenArtifact(
                          docArtifact
                            ? {
                                ...docArtifact,
                                content: stripStreamingMarkers(docArtifact.content),
                                docOps: effectiveDocOps,
                              }
                            : {
                                id: `doc_${message.id}`,
                                title: 'Writing & Document Canvas',
                                kind: 'markdown',
                                content: effectiveProse,
                                language: 'markdown',
                              },
                        );
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left font-medium text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                    >
                      <PanelRightOpen className="w-3.5 h-3.5 shrink-0" />
                      <span>Open in Canvas</span>
                    </button>
                  )}

                  {comparePrompt && onAcceptCompareAnswer && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMoreOpen(false);
                        setCompareOpen((prev) => !prev);
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left font-medium text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                    >
                      <Columns2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{compareOpen ? 'Hide compare' : 'Compare models'}</span>
                    </button>
                  )}

                  {onForkFromMessage && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMoreOpen(false);
                        onForkFromMessage(message.id);
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left font-medium text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                    >
                      <GitBranch className="w-3.5 h-3.5 shrink-0" />
                      <span>Branch chat</span>
                    </button>
                  )}

                  {webCitations.length > 0 && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMoreOpen(false);
                        handleCopyWithSources();
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left font-medium text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5 shrink-0" />
                      <span>Copy with sources</span>
                    </button>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreOpen(false);
                      handleExportMarkdown();
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left font-medium text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" />
                    <span>Save note (.md)</span>
                  </button>

                  {replyWordCount >= 180 && (
                    <div className="mt-1 pt-1.5 px-2.5 pb-1 border-t border-[var(--clavion-border)] text-[11px] text-[var(--clavion-ink-subtle)] tabular-nums">
                      {replyWordCount} words · ~{replyReadMinutes} min read
                    </div>
                  )}
                </div>
              )}
            </div>

            {audioError && (
              <span className="text-[var(--clavion-error-accent)] px-2">{audioError}</span>
            )}
          </div>
        )}

        {!isStreaming && compareOpen && comparePrompt && onAcceptCompareAnswer && (
          <CompareAnswerPane
            prompt={comparePrompt}
            history={compareHistory || []}
            mode={message.mode}
            currentModel={message.modelUsed}
            customInstructions={customInstructions}
            onUseAnswer={(nextContent, nextModel) => {
              onAcceptCompareAnswer(message.id, nextContent, nextModel);
              setCompareOpen(false);
            }}
            onClose={() => setCompareOpen(false)}
          />
        )}

        {!isStreaming && generatedAudio && (
          <div
            data-testid="message-audio-player"
            className="rounded-xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface)] shadow-[inset_0_1px_0_0_var(--clavion-specular)] px-3.5 py-2.5 space-y-2"
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[var(--clavion-ink)] flex items-center gap-1.5">
                {generatedAudio.mode === 'podcast' ? (
                  <>
                    <Headphones className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />
                    <span>2-Host Audio Overview</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />
                    <span>Voice Readout</span>
                  </>
                )}
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={generatedAudio.src}
                  download={
                    generatedAudio.mode === 'podcast'
                      ? `clavion-overview.${generatedAudio.ext}`
                      : `clavion-voice.${generatedAudio.ext}`
                  }
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--clavion-accent-ink)] hover:underline"
                >
                  <Download className="w-3 h-3" />
                  <span>{generatedAudio.ext.toUpperCase()}</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    audioRef.current?.pause();
                    setAudioPlaying(false);
                    setPodcastPlaying(false);
                    setGeneratedAudio(null);
                  }}
                  aria-label="Close audio player"
                  className="p-1 rounded text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <audio
              ref={audioRef}
              controls
              src={generatedAudio.src}
              onPlay={() => {
                setAudioPlaying(generatedAudio.mode === 'tts');
                setPodcastPlaying(generatedAudio.mode === 'podcast');
              }}
              onPause={() => {
                setAudioPlaying(false);
                setPodcastPlaying(false);
              }}
              onEnded={() => {
                setAudioPlaying(false);
                setPodcastPlaying(false);
              }}
              onError={() => {
                setAudioPlaying(false);
                setPodcastPlaying(false);
                setAudioError('Audio playback failed.');
              }}
              className="w-full h-9"
            />
          </div>
        )}

        {!isStreaming && followUps && followUps.length > 0 && onSelectFollowUp && (
          <div className="pt-2.5 space-y-2">
            <div className="text-[12px] font-medium text-[var(--clavion-ink-subtle)]">
              Keep going
            </div>
            <div className="divide-y divide-[var(--clavion-border)] rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] overflow-hidden shadow-[inset_0_1px_0_0_var(--clavion-specular)]">
              {followUps.map((q, idx) => (
                <button
                  key={idx}
                  type="button"
                  onMouseMove={handleSpotlightMove}
                  onClick={() => onSelectFollowUp(q)}
                  className="clavion-spotlight-card group/next w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 text-left text-[12.5px] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]/70 transition-colors cursor-pointer"
                >
                  <span className="relative z-10 truncate">{q}</span>
                  <ArrowRight className="relative z-10 w-3.5 h-3.5 shrink-0 text-[var(--clavion-ink-subtle)] group-hover/next:text-[var(--clavion-accent-ink)] group-hover/next:translate-x-0.5 transition-all duration-150" />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </article>
  );
}

export const MessageItem = memo(MessageItemComponent, (prev, next) => {
  // If streaming status changed, must re-render
  if (prev.isStreaming !== next.isStreaming) return false;
  // If actively streaming, re-render whenever content or stage advances
  if (next.isStreaming) {
    return (
      prev.message.content === next.message.content &&
      prev.message.docOps === next.message.docOps &&
      prev.streamingStage === next.streamingStage &&
      prev.streamingStages?.length === next.streamingStages?.length
    );
  }
  // For non-streaming messages, skip re-render unless message content, status or attachments changed
  const prevAtts = prev.message.attachments || [];
  const nextAtts = next.message.attachments || [];
  const sameAttachments =
    prevAtts.length === nextAtts.length &&
    prevAtts.every((a, i) => a.name === nextAtts[i]?.name && a.previewUrl === nextAtts[i]?.previewUrl);

  return (
    prev.message.id === next.message.id &&
    prev.message.content === next.message.content &&
    prev.message.docOps === next.message.docOps &&
    prev.message.createdAtMs === next.message.createdAtMs &&
    prev.message.modelUsed === next.message.modelUsed &&
    prev.message.citations === next.message.citations &&
    sameAttachments &&
    prev.voiceName === next.voiceName &&
    prev.followUps === next.followUps &&
    prev.onEditUserMessage === next.onEditUserMessage &&
    prev.onRegenerateAssistant === next.onRegenerateAssistant &&
    prev.onOpenArtifact === next.onOpenArtifact &&
    prev.onOpenSources === next.onOpenSources &&
    prev.onSelectFollowUp === next.onSelectFollowUp &&
    prev.comparePrompt === next.comparePrompt &&
    prev.versionCount === next.versionCount &&
    prev.activeVersionIdx === next.activeVersionIdx &&
    prev.onSwitchVersion === next.onSwitchVersion &&
    prev.onAcceptCompareAnswer === next.onAcceptCompareAnswer &&
    prev.onForkFromMessage === next.onForkFromMessage &&
    prev.feedback === next.feedback &&
    prev.onFeedback === next.onFeedback
  );
});
