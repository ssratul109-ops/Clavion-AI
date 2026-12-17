import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Headphones,
  Image as ImageIcon,
  MapPin,
  PanelRightOpen,
  Pencil,
  RotateCcw,
  ShieldCheck,
  Square,
  Terminal,
  Video,
  Volume2,
  Wrench,
  X,
  ZoomIn,
} from 'lucide-react';
import { lazy, memo, Suspense, useEffect, useRef, useState } from 'react';
import type {
  ArtifactItem,
  ChatMessageRecord,
  DecisionAuditResult,
  IntelligenceMode,
} from '../types/clavion';
import { ActivityTimeline, SupernaturalThinkingSigil } from './ActivityTimeline';
import { ClavionLogo } from './ClavionLogo';
import { authFetch } from '../lib/adminApi';

const LazyMarkdownRenderer = lazy(() =>
  import('./MarkdownRenderer').then((mod) => ({ default: mod.MarkdownRenderer })),
);

const MODE_LABELS: Record<IntelligenceMode, string> = {
  auto: 'Auto',
  deep_think: 'Deep Think',
  research: 'Research',
  expert: 'Expert',
  creative: 'Creative',
};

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
  followUps?: string[];
  onSelectFollowUp?: (prompt: string) => void;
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
  followUps,
  onSelectFollowUp,
}: MessageItemProps) {
  const [copied, setCopied] = useState(false);
  const [briefOpen, setBriefOpen] = useState(false);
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
    if (!previewImage) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewImage(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewImage]);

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

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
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
      message.content,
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
    a.click();
    URL.revokeObjectURL(url);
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
        body: JSON.stringify({ text: message.content, voiceName, format: 'mp3' }),
      });
      const data = (await response.json()) as {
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
      const data = (await response.json()) as {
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
      const data = (await res.json()) as { audit?: DecisionAuditResult; error?: string };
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
      <div className="group flex flex-col items-end">
        <div className="clavion-glass-card max-w-[90%] sm:max-w-[78%] rounded-3xl bg-[var(--clavion-surface)] border border-[var(--clavion-border)] px-4.5 sm:px-5 py-3 text-[15px] leading-relaxed text-[var(--clavion-ink)] shadow-sm">
          {previewableImages.length > 0 && (
            <div
              className={`grid gap-2 mb-2.5 ${
                previewableImages.length === 1
                  ? 'grid-cols-1 max-w-[320px]'
                  : 'grid-cols-2 max-w-[440px]'
              }`}
            >
              {previewableImages.map((att, idx) => (
                <button
                  key={`img_${att.name}_${idx}`}
                  type="button"
                  onClick={() => setPreviewImage({ src: att.previewUrl!, name: att.name })}
                  className="group/msgimg relative overflow-hidden rounded-2xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface-subtle)] cursor-zoom-in text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--clavion-accent)]"
                  title={`Click to view ${att.name}`}
                  aria-label={`View attached image ${att.name}`}
                >
                  <img
                    src={att.previewUrl}
                    alt={att.name}
                    referrerPolicy="no-referrer"
                    className={`w-full object-cover transition-transform duration-200 group-hover/msgimg:scale-[1.02] ${
                      previewableImages.length === 1 ? 'max-h-64' : 'h-36'
                    }`}
                  />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-2.5 py-1.5 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-white truncate">
                      {att.name}
                    </span>
                    <ZoomIn className="w-3.5 h-3.5 text-white/90 shrink-0 opacity-80 group-hover/msgimg:opacity-100" />
                  </div>
                </button>
              ))}
            </div>
          )}

          {chipAttachments.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-2.5">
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
                    className="inline-flex items-center gap-1.5 text-xs text-[var(--clavion-ink-muted)] bg-[var(--clavion-surface)] border border-[var(--clavion-border)] rounded-lg px-2.5 py-1"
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
            <div className="whitespace-pre-wrap break-words">{message.content}</div>
          )}
        </div>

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

  const markdownFallback = (
    <div className="text-[15.5px] leading-[1.74] text-[var(--clavion-ink)] whitespace-pre-wrap break-words">
      {message.content}
    </div>
  );

  const placeUrls = new Set((message.places ?? []).map((p) => p.url));
  const webCitations = message.citations.filter((c) => !placeUrls.has(c.url));

  return (
    <article className="group flex gap-3.5 sm:gap-5 items-start">
      <div className="mt-0.5 shrink-0">
        <ClavionLogo size={28} active={isStreaming} />
      </div>

      <div className="flex-1 min-w-0 space-y-4">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--clavion-ink-muted)]">
          <span className="font-semibold text-[var(--clavion-ink)]">Clavion</span>
          {message.mode !== 'auto' && (
            <>
              <span aria-hidden="true">·</span>
              <span>{MODE_LABELS[message.mode]}</span>
            </>
          )}
          {message.modelUsed && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[var(--clavion-ink-subtle)] font-mono-code text-[11px]">
                {message.modelUsed}
              </span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span className="tabular-nums text-[var(--clavion-ink-subtle)]">{formattedTime}</span>
        </div>

        {isStreaming && !message.content && (
          streamingStages.length <= 1 ? (
            <div
              className="inline-flex items-center gap-2.5 py-1 text-xs text-[var(--clavion-ink-muted)]"
              aria-live="polite"
            >
              <SupernaturalThinkingSigil size={16} />
              <span>
                {streamingStage && streamingStage !== 'Understanding request'
                  ? streamingStage
                  : 'Channeling intelligence…'}
              </span>
            </div>
          ) : (
            <ActivityTimeline
              stages={streamingStages}
              activeStage={streamingStage}
              hasStreamingText={Boolean(message.content)}
              startedAtMs={streamingStartedAtMs || message.createdAtMs}
            />
          )
        )}

        {message.toolSteps && message.toolSteps.length > 0 && (
          <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3.5 py-2.5 space-y-1.5">
            {message.toolSteps.map((step, idx) => (
              <div
                key={`${step.name}_${idx}`}
                className="flex items-center gap-2 text-xs text-[var(--clavion-ink-muted)]"
              >
                <Wrench className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)] shrink-0" />
                <span className="font-mono-code text-[var(--clavion-ink)]">{step.name}</span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{step.summary}</span>
              </div>
            ))}
          </div>
        )}

        {message.codeExecutions && message.codeExecutions.length > 0 && (
          <div className="space-y-2.5">
            {message.codeExecutions.map((exec, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] overflow-hidden"
              >
                <div className="flex items-center justify-between px-3.5 py-2 border-b border-[var(--clavion-border)] bg-[var(--clavion-rail)] text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[var(--clavion-ink)]">
                    <Terminal className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />
                    <span>Python Sandbox</span>
                  </span>
                  {exec.outcome && (
                    <span
                      className={`text-[11px] font-mono-code ${
                        exec.outcome.includes('OK')
                          ? 'text-[var(--clavion-success)]'
                          : 'text-[var(--clavion-error-accent)]'
                      }`}
                    >
                      {exec.outcome.replace('OUTCOME_', '')}
                    </span>
                  )}
                </div>
                {exec.code && (
                  <pre className="p-3.5 text-xs font-mono-code text-[var(--clavion-ink)] overflow-x-auto leading-relaxed">
                    {exec.code}
                  </pre>
                )}
                {exec.output && (
                  <div className="px-3.5 py-2.5 border-t border-[var(--clavion-border)] bg-[var(--clavion-bg)]">
                    <div className="text-[10.5px] uppercase tracking-wider text-[var(--clavion-ink-subtle)] mb-1">
                      Execution Output
                    </div>
                    <pre className="text-xs font-mono-code text-[var(--clavion-ink-muted)] whitespace-pre-wrap break-words">
                      {exec.output}
                    </pre>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {message.reasoningSummary && (
          <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)]">
            <button
              type="button"
              onClick={() => setBriefOpen((prev) => !prev)}
              className="w-full flex items-center justify-between px-4 py-2.5 text-left text-xs font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] transition-colors cursor-pointer"
            >
              <span>Analysis brief &amp; assumptions</span>
              {briefOpen ? (
                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 shrink-0" />
              )}
            </button>
            {briefOpen && (
              <div className="px-4 pb-3.5 pt-2 border-t border-[var(--clavion-border)] text-[13.5px] leading-relaxed text-[var(--clavion-ink-muted)]">
                <Suspense fallback={<div className="whitespace-pre-wrap">{message.reasoningSummary}</div>}>
                  <LazyMarkdownRenderer content={message.reasoningSummary} />
                </Suspense>
              </div>
            )}
          </div>
        )}

        {webCitations.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--clavion-ink-muted)] tabular-nums">
              <Globe className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)] shrink-0" />
              <span>Verified Sources ({webCitations.length})</span>
            </div>
            <div className="flex items-stretch gap-2 overflow-x-auto no-scrollbar pb-0.5">
              {webCitations.slice(0, 4).map((cit, idx) => {
                const host = formatCitationDomain(cit.url, cit.title);
                return (
                  <a
                    key={`top_${cit.url}_${idx}`}
                    href={cit.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-w-[155px] max-w-[205px] shrink-0 flex flex-col justify-between gap-1 px-2.5 py-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] hover:bg-[var(--clavion-surface-elevated)] transition-colors text-xs"
                  >
                    <div className="text-[11.5px] font-medium text-[var(--clavion-ink)] line-clamp-2 leading-snug">
                      {cit.title}
                    </div>
                    <div className="text-[10.5px] text-[var(--clavion-ink-subtle)] truncate tabular-nums">
                      {idx + 1} · {host}
                    </div>
                  </a>
                );
              })}
            </div>
          </div>
        )}

        {message.content ? (
          <div className="space-y-1">
            <Suspense fallback={markdownFallback}>
              <LazyMarkdownRenderer content={message.content} onOpenArtifact={onOpenArtifact} />
            </Suspense>
            {isStreaming && (
              <span
                className="inline-block w-2 h-4 align-middle rounded-[2px] bg-[var(--clavion-accent)] animate-clavion-caret"
                aria-label="Generating response"
              />
            )}
          </div>
        ) : null}

        {message.places && message.places.length > 0 && (
          <div className="pt-3 border-t border-[var(--clavion-border)]">
            <div className="text-xs font-medium text-[var(--clavion-ink-muted)] mb-2.5 tabular-nums flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />
              <span>Google Maps Places ({message.places.length})</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {message.places.map((place, idx) => (
                <a
                  key={`${place.url}_${idx}`}
                  href={place.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex flex-col justify-between gap-1.5 px-3.5 py-2.5 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] hover:bg-[var(--clavion-surface-elevated)] transition-colors text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-medium text-[var(--clavion-ink)] truncate">
                      {place.title}
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0 text-[var(--clavion-ink-subtle)] mt-0.5" />
                  </div>
                  {place.snippets[0] && (
                    <p className="text-[11.5px] text-[var(--clavion-ink-muted)] line-clamp-2 leading-relaxed">
                      “{place.snippets[0]}”
                    </p>
                  )}
                </a>
              ))}
            </div>
          </div>
        )}

        {webCitations.length > 0 && (
          <div className="pt-3 border-t border-[var(--clavion-border)]">
            <div className="text-xs font-medium text-[var(--clavion-ink-muted)] mb-2.5 tabular-nums">
              Sources ({webCitations.length})
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {webCitations.map((cit, idx) => {
                const host = formatCitationDomain(cit.url, cit.title);
                return (
                  <a
                    key={`${cit.url}_${idx}`}
                    href={cit.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-start justify-between gap-2.5 px-3.5 py-2.5 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] hover:bg-[var(--clavion-surface-elevated)] transition-colors text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-[var(--clavion-ink)] truncate">
                        {cit.title}
                      </div>
                      <div className="text-[var(--clavion-ink-subtle)] truncate mt-0.5">
                        {host}
                      </div>
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0 text-[var(--clavion-ink-subtle)] mt-0.5" />
                  </a>
                );
              })}
            </div>
          </div>
        )}

        {auditResult && (
          <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3.5 text-xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[var(--clavion-ink)] flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />
                <span>Calibrated Quality Rubric</span>
              </span>
              <span className="text-[11px] text-[var(--clavion-ink-subtle)] tabular-nums">
                Groundedness {(auditResult.groundedness.probability * 100).toFixed(0)}%
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11.5px] text-[var(--clavion-ink-muted)]">
              <div className="rounded-lg bg-[var(--clavion-rail)] px-3 py-2">
                <div className="font-medium text-[var(--clavion-ink)]">
                  Factuality: {(auditResult.factuality.normalized * 100).toFixed(0)}% (conf{' '}
                  {(auditResult.factuality.confidence * 100).toFixed(0)}%)
                </div>
                <div className="mt-0.5 truncate">{auditResult.factuality.label}</div>
              </div>
              <div className="rounded-lg bg-[var(--clavion-rail)] px-3 py-2">
                <div className="font-medium text-[var(--clavion-ink)]">
                  Completeness: {(auditResult.completeness.normalized * 100).toFixed(0)}% (conf{' '}
                  {(auditResult.completeness.confidence * 100).toFixed(0)}%)
                </div>
                <div className="mt-0.5 truncate">{auditResult.completeness.label}</div>
              </div>
            </div>
          </div>
        )}

        {!isStreaming && message.content && (
          <div className="pt-2.5 border-t border-[var(--clavion-border)]/50 flex flex-wrap items-center gap-1.5 text-xs text-[var(--clavion-ink-subtle)]">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-2.5 min-h-[36px] rounded-lg hover:bg-[var(--clavion-surface-subtle)] hover:text-[var(--clavion-ink)] transition-colors whitespace-nowrap cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[var(--clavion-success)]" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleToggleSpeak}
              disabled={audioLoading || podcastLoading}
              className="inline-flex items-center gap-1.5 px-2.5 min-h-[34px] rounded-lg hover:bg-[var(--clavion-surface-subtle)] hover:text-[var(--clavion-ink)] disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              {audioPlaying ? (
                <>
                  <Square className="w-3.5 h-3.5" />
                  <span>Stop audio</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>{audioLoading ? 'Generating voice…' : 'Listen'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleTogglePodcast}
              disabled={podcastLoading || audioLoading}
              className="inline-flex items-center gap-1.5 px-2.5 min-h-[34px] rounded-lg hover:bg-[var(--clavion-surface-subtle)] hover:text-[var(--clavion-ink)] disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
              title="Generate a 2-speaker conversational audio overview"
            >
              {podcastPlaying ? (
                <>
                  <Square className="w-3.5 h-3.5" />
                  <span>Stop overview</span>
                </>
              ) : (
                <>
                  <Headphones className="w-3.5 h-3.5" />
                  <span>{podcastLoading ? 'Creating overview…' : 'Audio overview'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => void handleRunAudit()}
              disabled={auditLoading}
              className="inline-flex items-center gap-1.5 px-2.5 min-h-[34px] rounded-lg hover:bg-[var(--clavion-surface-subtle)] hover:text-[var(--clavion-ink)] disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
              title="Run calibrated factuality & completeness check"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{auditLoading ? 'Auditing…' : auditResult ? 'Hide verify' : 'Verify'}</span>
            </button>

            {onOpenArtifact && (
              <button
                type="button"
                onClick={() =>
                  onOpenArtifact({
                    id: `doc_${message.id}`,
                    title: 'Writing & Document Canvas',
                    kind: 'markdown',
                    content: message.content,
                    language: 'markdown',
                  })
                }
                className="inline-flex items-center gap-1.5 px-2.5 min-h-[34px] rounded-lg hover:bg-[var(--clavion-surface-subtle)] hover:text-[var(--clavion-ink)] transition-colors whitespace-nowrap cursor-pointer"
                title="Open full response in interactive Canvas to edit or download"
              >
                <PanelRightOpen className="w-3.5 h-3.5" />
                <span>Canvas</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExportMarkdown}
              className="inline-flex items-center gap-1.5 px-2.5 min-h-[34px] rounded-lg hover:bg-[var(--clavion-surface-subtle)] hover:text-[var(--clavion-ink)] transition-colors whitespace-nowrap cursor-pointer"
              title="Download answer and citations as Markdown (.md)"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export .md</span>
            </button>

            {onRegenerateAssistant && (
              <button
                type="button"
                onClick={() => onRegenerateAssistant(message.id)}
                className="inline-flex items-center gap-1.5 px-2.5 min-h-[34px] rounded-lg hover:bg-[var(--clavion-surface-subtle)] hover:text-[var(--clavion-ink)] transition-colors whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Regenerate</span>
              </button>
            )}

            {audioError && (
              <span className="text-[var(--clavion-error-accent)] px-2">{audioError}</span>
            )}
          </div>
        )}

        {!isStreaming && generatedAudio && (
          <div
            data-testid="message-audio-player"
            className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3.5 py-2.5 space-y-2"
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
          <div className="pt-2 border-t border-[var(--clavion-border)] space-y-1">
            <div className="text-[11px] font-medium text-[var(--clavion-ink-subtle)]">
              Suggested next steps
            </div>
            <div className="divide-y divide-[var(--clavion-border)] rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] overflow-hidden">
              {followUps.map((q, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onSelectFollowUp(q)}
                  className="w-full flex items-center justify-between gap-2.5 px-3.5 py-2 text-left text-xs text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)] transition-colors cursor-pointer"
                >
                  <span className="truncate">{q}</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0 text-[var(--clavion-ink-subtle)]" />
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
    prev.message.createdAtMs === next.message.createdAtMs &&
    prev.message.modelUsed === next.message.modelUsed &&
    sameAttachments &&
    prev.voiceName === next.voiceName &&
    prev.followUps === next.followUps &&
    prev.onEditUserMessage === next.onEditUserMessage &&
    prev.onRegenerateAssistant === next.onRegenerateAssistant &&
    prev.onOpenArtifact === next.onOpenArtifact &&
    prev.onSelectFollowUp === next.onSelectFollowUp
  );
});
