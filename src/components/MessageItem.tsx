import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Pencil,
  RotateCcw,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { ChatMessageRecord, IntelligenceMode } from '../types/clavion';
import { ActivityTimeline } from './ActivityTimeline';
import { ClavionLogo } from './ClavionLogo';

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
}

export function MessageItem({
  message,
  isStreaming = false,
  streamingStage = '',
  streamingStages = [],
  streamingStartedAtMs,
  voiceName,
  onEditUserMessage,
  onRegenerateAssistant,
}: MessageItemProps) {
  const [copied, setCopied] = useState(false);
  const [briefOpen, setBriefOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.content);
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setDraft(message.content);
  }, [message.content]);

  useEffect(() => {
    const stopOwnAudio = () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
        setAudioPlaying(false);
      }
    };
    window.addEventListener('clavion-stop-audio', stopOwnAudio);
    return () => {
      window.removeEventListener('clavion-stop-audio', stopOwnAudio);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleSaveEdit = () => {
    const trimmed = draft.trim();
    if (!trimmed || !onEditUserMessage) return;
    setEditing(false);
    onEditUserMessage(message.id, trimmed);
  };

  const handleToggleSpeak = async () => {
    if (audioPlaying && audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setAudioPlaying(false);
      return;
    }

    window.dispatchEvent(new CustomEvent('clavion-stop-audio'));
    setAudioError(null);
    setAudioLoading(true);
    try {
      const response = await fetch('/api/audio/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: message.content, voiceName }),
      });
      const data = (await response.json()) as {
        audioBase64?: string;
        mimeType?: string;
        error?: string;
      };
      if (!response.ok || !data.audioBase64) {
        throw new Error(data.error || 'Unable to generate audio.');
      }
      const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
      audioRef.current = audio;
      audio.onended = () => setAudioPlaying(false);
      audio.onerror = () => {
        setAudioPlaying(false);
        setAudioError('Audio playback failed.');
      };
      await audio.play();
      setAudioPlaying(true);
    } catch (err) {
      setAudioError(err instanceof Error ? err.message : 'Speech playback failed.');
    } finally {
      setAudioLoading(false);
    }
  };

  const formattedTime = new Date(message.createdAtMs || Date.now()).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  if (message.role === 'user') {
    return (
      <div className="group flex flex-col items-end">
        <div className="max-w-[90%] sm:max-w-[78%] rounded-2xl bg-[var(--clavion-surface-subtle)] border border-[var(--clavion-border)] px-4 py-3 text-[15px] leading-relaxed text-[var(--clavion-ink)]">
          {message.attachments.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-2.5">
              {message.attachments.map((att, idx) => (
                <div
                  key={`${att.name}_${idx}`}
                  className="inline-flex items-center gap-1.5 text-xs text-[var(--clavion-ink-muted)] bg-[var(--clavion-surface)] border border-[var(--clavion-border)] rounded-lg px-2.5 py-1"
                >
                  {att.mimeType.startsWith('image/') ? (
                    <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <FileText className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="truncate max-w-[180px]">{att.name}</span>
                </div>
              ))}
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
                onClick={() => setEditing(true)}
                className="p-1.5 text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] rounded-lg transition-colors cursor-pointer"
                aria-label="Edit message"
                title="Edit and resend"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            )}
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

  return (
    <article className="group flex gap-3.5 sm:gap-4 items-start">
      <div className="mt-0.5 shrink-0">
        <ClavionLogo size={28} active={isStreaming} />
      </div>

      <div className="flex-1 min-w-0 space-y-3.5">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--clavion-ink-muted)]">
          <span className="font-semibold text-[var(--clavion-ink)]">Clavion</span>
          <span aria-hidden="true">·</span>
          <span>{MODE_LABELS[message.mode] || 'Auto'}</span>
          {message.detectedIntent && (
            <>
              <span aria-hidden="true">·</span>
              <span className="capitalize">{message.detectedIntent}</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span className="tabular-nums text-[var(--clavion-ink-subtle)]">{formattedTime}</span>
        </div>

        {isStreaming && !message.content && (
          <ActivityTimeline
            stages={streamingStages}
            activeStage={streamingStage}
            hasStreamingText={Boolean(message.content)}
            startedAtMs={streamingStartedAtMs || message.createdAtMs}
          />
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

        {message.content ? (
          <div className="space-y-1">
            <Suspense fallback={markdownFallback}>
              <LazyMarkdownRenderer content={message.content} />
            </Suspense>
            {isStreaming && (
              <span
                className="inline-block w-2 h-4 align-middle rounded-[2px] bg-[var(--clavion-accent)] animate-clavion-caret"
                aria-label="Generating response"
              />
            )}
          </div>
        ) : null}

        {message.citations.length > 0 && (
          <div className="pt-3 border-t border-[var(--clavion-border)]">
            <div className="text-xs font-medium text-[var(--clavion-ink-muted)] mb-2.5 tabular-nums">
              Sources ({message.citations.length})
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {message.citations.map((cit, idx) => {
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

        {!isStreaming && message.content && (
          <div className="pt-1 flex flex-wrap items-center gap-3 text-xs text-[var(--clavion-ink-subtle)]">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 py-1 hover:text-[var(--clavion-ink)] transition-colors whitespace-nowrap cursor-pointer"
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
              disabled={audioLoading}
              className="inline-flex items-center gap-1.5 py-1 hover:text-[var(--clavion-ink)] disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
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

            {onRegenerateAssistant && (
              <button
                type="button"
                onClick={() => onRegenerateAssistant(message.id)}
                className="inline-flex items-center gap-1.5 py-1 hover:text-[var(--clavion-ink)] transition-colors whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Regenerate</span>
              </button>
            )}

            {audioError && (
              <span className="text-[var(--clavion-error-accent)]">{audioError}</span>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
