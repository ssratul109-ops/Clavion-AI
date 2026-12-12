import { Check, Copy, Download, FileCode2, Share2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ChatMessageRecord } from '../types/clavion';

interface ShareModalProps {
  open: boolean;
  title: string;
  messages: ChatMessageRecord[];
  onClose: () => void;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildMarkdownTranscript(title: string, messages: ChatMessageRecord[]): string {
  const lines: string[] = [`# ${title}`, ''];
  for (const m of messages) {
    lines.push(`### ${m.role === 'user' ? 'User' : 'Clavion AI'}`);
    lines.push(m.content);
    if (m.citations && m.citations.length > 0) {
      lines.push('');
      lines.push('**Sources:**');
      for (const c of m.citations) {
        lines.push(`- [${c.title}](${c.url})`);
      }
    }
    lines.push('');
  }
  return lines.join('\n');
}

function buildHtmlSnapshot(title: string, messages: ChatMessageRecord[]): string {
  const safeTitle = escapeHtml(title);
  const turnsHtml = messages
    .map((m) => {
      const roleLabel = m.role === 'user' ? 'User' : 'Clavion AI';
      const cls = m.role === 'user' ? 'turn user' : 'turn assistant';
      const citesHtml =
        m.citations && m.citations.length > 0
          ? `<div class="cites"><strong>Sources:</strong><ul>${m.citations
              .map(
                (c) =>
                  `<li><a href="${escapeHtml(c.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(c.title)}</a></li>`,
              )
              .join('')}</ul></div>`
          : '';
      return `<article class="${cls}"><div class="role">${roleLabel}</div><pre class="body">${escapeHtml(m.content)}</pre>${citesHtml}</article>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${safeTitle} — Clavion AI</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; max-width: 780px; margin: 40px auto; padding: 0 20px; background: #FAF8F4; color: #191B22; line-height: 1.65; }
  header { border-bottom: 1px solid #E5E0D6; padding-bottom: 14px; margin-bottom: 24px; }
  h1 { margin: 0 0 4px; font-size: 22px; }
  .meta { font-size: 12px; color: #5C616F; }
  .turn { margin-bottom: 22px; padding: 14px 18px; border-radius: 14px; border: 1px solid #E5E0D6; background: #FFFFFF; }
  .turn.user { background: #F3F0EA; }
  .role { font-size: 12px; font-weight: 700; color: #254EDB; margin-bottom: 6px; }
  .body { white-space: pre-wrap; word-break: break-word; font-family: inherit; margin: 0; font-size: 14px; }
  .cites { margin-top: 10px; padding-top: 8px; border-top: 1px solid #E5E0D6; font-size: 12px; color: #5C616F; }
  .cites ul { margin: 4px 0 0 18px; padding: 0; }
  .cites a { color: #254EDB; }
</style>
</head>
<body>
  <header>
    <h1>${safeTitle}</h1>
    <div class="meta">Exported from Clavion AI · One AI. Infinite Possibilities.</div>
  </header>
  ${turnsHtml}
</body>
</html>`;
}

export function ShareModal({ open, title, messages, onClose }: ShareModalProps) {
  const [copied, setCopied] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const cleanTitle = title.trim() || 'Clavion Conversation';
  const slug = cleanTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 42) || 'clavion-chat';
  const markdown = buildMarkdownTranscript(cleanTitle, messages);

  const downloadBlob = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setShareNote('Clipboard copy is unavailable in this browser context.');
    }
  };

  const handleNativeShare = async () => {
    if (!navigator.share) return;
    try {
      await navigator.share({
        title: `${cleanTitle} — Clavion AI`,
        text: markdown.slice(0, 3000),
      });
    } catch {
      // Cancelled share sheet
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'var(--clavion-overlay)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
      onClick={onClose}
    >
      <div
        style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
        className="w-full max-w-md rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--clavion-border)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Share2 className="w-4 h-4 text-[var(--clavion-accent-ink)] shrink-0" />
            <div className="min-w-0">
              <h2
                id="share-modal-title"
                className="font-display text-base font-semibold text-[var(--clavion-ink)] truncate"
              >
                Share &amp; Export Conversation
              </h2>
              <p className="text-xs text-[var(--clavion-ink-muted)] truncate">
                {cleanTitle} · {messages.length} {messages.length === 1 ? 'message' : 'messages'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)] cursor-pointer"
            aria-label="Close share dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-2.5">
          <button
            type="button"
            onClick={() => void handleCopyMarkdown()}
            className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] text-left text-xs font-medium text-[var(--clavion-ink)] transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2.5">
              {copied ? (
                <Check className="w-4 h-4 text-[var(--clavion-success)]" />
              ) : (
                <Copy className="w-4 h-4 text-[var(--clavion-accent-ink)]" />
              )}
              <span>{copied ? 'Copied transcript to clipboard' : 'Copy formatted Markdown'}</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => downloadBlob(markdown, `${slug}.md`, 'text/markdown;charset=utf-8')}
            className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] text-left text-xs font-medium text-[var(--clavion-ink)] transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2.5">
              <Download className="w-4 h-4 text-[var(--clavion-ink-muted)]" />
              <span>Download Markdown (.md)</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              downloadBlob(
                buildHtmlSnapshot(cleanTitle, messages),
                `${slug}.html`,
                'text/html;charset=utf-8',
              )
            }
            className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] text-left text-xs font-medium text-[var(--clavion-ink)] transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2.5">
              <FileCode2 className="w-4 h-4 text-[var(--clavion-ink-muted)]" />
              <span>Download standalone HTML snapshot (.html)</span>
            </span>
          </button>

          {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
            <button
              type="button"
              onClick={() => void handleNativeShare()}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] text-xs font-medium transition-colors cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              <span>Share via Device Sheet</span>
            </button>
          )}

          {shareNote && (
            <p className="text-[11px] text-[var(--clavion-error-accent)] px-1">{shareNote}</p>
          )}
        </div>
      </div>
    </div>
  );
}
