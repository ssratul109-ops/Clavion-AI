import {
  Check,
  Copy,
  Download,
  FileCode2,
  Link2,
  Loader2,
  Printer,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { createSharedChat, deleteSharedChat } from '../lib/clavionStore';
import type { ChatMessageRecord } from '../types/clavion';

interface ShareModalProps {
  open: boolean;
  title: string;
  messages: ChatMessageRecord[];
  userId?: string | null;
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

function formatInlineMarkdown(raw: string): string {
  let out = escapeHtml(raw);
  // Inline code first so we don't mangle content inside backticks
  const codeTokens: string[] = [];
  out = out.replace(/`([^`]+)`/g, (_m, code: string) => {
    const idx = codeTokens.length;
    codeTokens.push(`<code>${code}</code>`);
    return `\u0000CODE${idx}\u0000`;
  });
  out = out.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>',
  );
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  out = out.replace(/\u0000CODE(\d+)\u0000/g, (_m, idx: string) => codeTokens[Number(idx)] || '');
  return out;
}

function renderMarkdownToSafeHtml(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const html: string[] = [];
  let inCode = false;
  let codeLang = '';
  let codeLines: string[] = [];
  let inList: 'ul' | 'ol' | null = null;
  let inTable = false;
  let tableHeaderDone = false;

  const closeList = () => {
    if (inList) {
      html.push(`</${inList}>`);
      inList = null;
    }
  };
  const closeTable = () => {
    if (inTable) {
      html.push('</tbody></table></div>');
      inTable = false;
      tableHeaderDone = false;
    }
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.trim().startsWith('```')) {
      closeList();
      closeTable();
      if (!inCode) {
        inCode = true;
        codeLang = line.trim().slice(3).trim().slice(0, 24);
        codeLines = [];
      } else {
        const langBadge = codeLang ? `<div class="code-lang">${escapeHtml(codeLang)}</div>` : '';
        html.push(
          `<div class="code-block">${langBadge}<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre></div>`,
        );
        inCode = false;
        codeLang = '';
        codeLines = [];
      }
      continue;
    }
    if (inCode) {
      codeLines.push(line);
      continue;
    }

    const trimmed = line.trim();
    if (!trimmed) {
      closeList();
      closeTable();
      continue;
    }

    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      closeList();
      const cells = trimmed
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim());
      if (cells.every((c) => /^:?-+:?$/.test(c))) {
        continue;
      }
      if (!inTable) {
        inTable = true;
        tableHeaderDone = false;
        html.push(
          `<div class="table-wrap"><table><thead><tr>${cells.map((c) => `<th>${formatInlineMarkdown(c)}</th>`).join('')}</tr></thead><tbody>`,
        );
        tableHeaderDone = true;
      } else if (tableHeaderDone) {
        html.push(`<tr>${cells.map((c) => `<td>${formatInlineMarkdown(c)}</td>`).join('')}</tr>`);
      }
      continue;
    }
    closeTable();

    const heading = trimmed.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      closeList();
      const level = Math.min(4, heading[1].length + 1);
      html.push(`<h${level}>${formatInlineMarkdown(heading[2])}</h${level}>`);
      continue;
    }

    if (/^[-*_]{3,}$/.test(trimmed)) {
      closeList();
      html.push('<hr />');
      continue;
    }

    if (trimmed.startsWith('>')) {
      closeList();
      html.push(`<blockquote>${formatInlineMarkdown(trimmed.replace(/^>\s?/, ''))}</blockquote>`);
      continue;
    }

    const ulMatch = trimmed.match(/^[-*+]\s+(.*)$/);
    if (ulMatch) {
      if (inList !== 'ul') {
        closeList();
        inList = 'ul';
        html.push('<ul>');
      }
      html.push(`<li>${formatInlineMarkdown(ulMatch[1])}</li>`);
      continue;
    }

    const olMatch = trimmed.match(/^\d+\.\s+(.*)$/);
    if (olMatch) {
      if (inList !== 'ol') {
        closeList();
        inList = 'ol';
        html.push('<ol>');
      }
      html.push(`<li>${formatInlineMarkdown(olMatch[1])}</li>`);
      continue;
    }

    closeList();
    html.push(`<p>${formatInlineMarkdown(trimmed)}</p>`);
  }

  if (inCode) {
    html.push(`<div class="code-block"><pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre></div>`);
  }
  closeList();
  closeTable();
  return html.join('\n');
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
  const exportDate = escapeHtml(new Date().toLocaleString());
  const turnsHtml = messages
    .map((m) => {
      const roleLabel = m.role === 'user' ? 'You' : 'Clavion AI';
      const cls = m.role === 'user' ? 'turn user' : 'turn assistant';
      const rendered =
        m.role === 'assistant'
          ? renderMarkdownToSafeHtml(m.content)
          : `<p class="user-text">${escapeHtml(m.content)}</p>`;
      const citesHtml =
        m.citations && m.citations.length > 0
          ? `<div class="cites"><strong>Sources</strong><ul>${m.citations
              .map(
                (c) =>
                  `<li><a href="${escapeHtml(c.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(c.title)}</a></li>`,
              )
              .join('')}</ul></div>`
          : '';
      return `<article class="${cls}"><div class="role">${roleLabel}</div><div class="body">${rendered}</div>${citesHtml}</article>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${safeTitle} — Clavion AI</title>
<style>
  @page { margin: 18mm 16mm; }
  * { box-sizing: border-box; }
  body {
    font-family: "Inter", "Noto Sans Bengali", system-ui, -apple-system, sans-serif;
    max-width: 780px;
    margin: 36px auto;
    padding: 0 20px;
    background: #FAF9F6;
    color: #1A1916;
    line-height: 1.7;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  header { border-bottom: 1px solid #E5E0D6; padding-bottom: 16px; margin-bottom: 26px; }
  h1 { margin: 0 0 6px; font-size: 24px; line-height: 1.25; }
  .meta { font-size: 12px; color: #6B655D; }
  .turn { margin-bottom: 22px; padding: 16px 20px; border-radius: 14px; border: 1px solid #E5E0D6; background: #FFFFFF; break-inside: avoid-page; }
  .turn.user { background: #F2EFE9; border-color: #DFD9CE; }
  .role { font-size: 11px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; color: #2D5BE3; margin-bottom: 8px; }
  .body p { margin: 0 0 10px; font-size: 14.5px; }
  .body p:last-child { margin-bottom: 0; }
  .user-text { white-space: pre-wrap; word-break: break-word; }
  .body h2, .body h3, .body h4, .body h5 { margin: 14px 0 6px; line-height: 1.3; }
  .body h2 { font-size: 18px; } .body h3 { font-size: 16px; } .body h4 { font-size: 14.5px; }
  .body ul, .body ol { margin: 6px 0 12px 20px; padding: 0; }
  .body li { margin-bottom: 4px; font-size: 14.5px; }
  .body blockquote { margin: 10px 0; padding: 8px 14px; border-left: 3px solid #2D5BE3; background: #F6F4EF; color: #4A4640; border-radius: 0 8px 8px 0; }
  .body hr { border: 0; border-top: 1px solid #E5E0D6; margin: 14px 0; }
  .body code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12.5px; background: #F0EDE6; padding: 1px 5px; border-radius: 4px; }
  .code-block { margin: 10px 0; border-radius: 10px; border: 1px solid #2B2A27; background: #141413; color: #F5F2EB; overflow: hidden; }
  .code-lang { font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.06em; padding: 6px 12px; color: #A69F93; border-bottom: 1px solid #2B2A27; }
  .code-block pre { margin: 0; padding: 12px 14px; overflow-x: auto; font-size: 12.5px; line-height: 1.55; }
  .code-block code { background: transparent; padding: 0; color: inherit; }
  .table-wrap { overflow-x: auto; margin: 12px 0; }
  table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
  th, td { border: 1px solid #E5E0D6; padding: 7px 10px; text-align: left; }
  th { background: #F2EFE9; font-weight: 600; }
  .body a { color: #2D5BE3; text-decoration: none; border-bottom: 1px solid rgba(45,91,227,0.3); }
  .cites { margin-top: 12px; padding-top: 10px; border-top: 1px solid #E5E0D6; font-size: 12px; color: #6B655D; }
  .cites ul { margin: 4px 0 0 18px; padding: 0; }
  .cites a { color: #2D5BE3; }
  @media print {
    body { margin: 0; max-width: 100%; background: #FFFFFF; }
    .turn { box-shadow: none; }
  }
</style>
</head>
<body>
  <header>
    <h1>${safeTitle}</h1>
    <div class="meta">Exported from Clavion AI · ${exportDate} · ${messages.length} messages</div>
  </header>
  ${turnsHtml}
</body>
</html>`;
}

export function ShareModal({ open, title, messages, userId, onClose }: ShareModalProps) {
  const [copied, setCopied] = useState(false);
  const [richCopied, setRichCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [creatingLink, setCreatingLink] = useState(false);
  const [revokingLink, setRevokingLink] = useState(false);
  const [shareLink, setShareLink] = useState<{ shareId: string; url: string } | null>(null);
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
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const totalWords = messages.reduce(
    (sum, m) => sum + (m.content.trim() ? m.content.trim().split(/\s+/).length : 0),
    0,
  );
  const readMinutes = Math.max(1, Math.round(totalWords / 210));

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setShareNote('Clipboard copy is unavailable in this browser context.');
    }
  };

  const handleCopyRichText = async () => {
    try {
      const richBody = messages
        .map((m) => {
          const heading = m.role === 'user' ? 'You' : 'Clavion AI';
          const body =
            m.role === 'assistant'
              ? renderMarkdownToSafeHtml(m.content)
              : `<p>${escapeHtml(m.content).replace(/\n/g, '<br/>')}</p>`;
          return `<h3>${heading}</h3>${body}`;
        })
        .join('\n<hr />\n');
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        const htmlBlob = new Blob([`<div>${richBody}</div>`], { type: 'text/html' });
        const textBlob = new Blob([markdown], { type: 'text/plain' });
        await navigator.clipboard.write([
          new ClipboardItem({ 'text/html': htmlBlob, 'text/plain': textBlob }),
        ]);
      } else {
        await navigator.clipboard.writeText(markdown);
      }
      setRichCopied(true);
      setTimeout(() => setRichCopied(false), 1800);
    } catch {
      try {
        await navigator.clipboard.writeText(markdown);
        setRichCopied(true);
        setTimeout(() => setRichCopied(false), 1800);
      } catch {
        setShareNote('Clipboard copy is unavailable in this browser context.');
      }
    }
  };

  const handleExportPdf = () => {
    setShareNote(null);
    const html = buildHtmlSnapshot(cleanTitle, messages);
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.setAttribute('aria-hidden', 'true');
    iframe.srcdoc = html;
    document.body.appendChild(iframe);
    iframe.onload = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        setShareNote('Print dialog blocked here. Try downloading the rich HTML report instead.');
      } finally {
        window.setTimeout(() => iframe.remove(), 1200);
      }
    };
  };

  const handleCreateShareLink = async () => {
    if (!userId) {
      setShareNote('Sign in with Google to publish a live read-only share link.');
      return;
    }
    setShareNote(null);
    setCreatingLink(true);
    try {
      const created = await createSharedChat(userId, cleanTitle, messages);
      setShareLink(created);
      try {
        await navigator.clipboard.writeText(created.url);
        setLinkCopied(true);
        setTimeout(() => setLinkCopied(false), 2000);
      } catch {
        // User can copy manually
      }
    } catch (err) {
      setShareNote(
        err instanceof Error ? err.message : 'Could not publish link. Please try again.',
      );
    } finally {
      setCreatingLink(false);
    }
  };

  const handleRevokeShareLink = async () => {
    if (!shareLink) return;
    setRevokingLink(true);
    setShareNote(null);
    try {
      await deleteSharedChat(shareLink.shareId);
      setShareLink(null);
      setLinkCopied(false);
    } catch {
      setShareNote('Could not remove the shared link right now.');
    } finally {
      setRevokingLink(false);
    }
  };

  const handleCopyShareUrl = async () => {
    if (!shareLink) return;
    try {
      await navigator.clipboard.writeText(shareLink.url);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 1800);
    } catch {
      setShareNote('Clipboard copy is unavailable in this browser context.');
    }
  };

  const handleNativeShare = async () => {
    if (!navigator.share) return;
    try {
      await navigator.share({
        title: `${cleanTitle} — Clavion AI`,
        text: shareLink ? undefined : markdown.slice(0, 3000),
        url: shareLink?.url,
      });
    } catch {
      // Cancelled share sheet
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 backdrop-blur-sm"
      style={{ backgroundColor: 'var(--clavion-overlay)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
      onClick={onClose}
    >
      <div
        style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
        className="w-full max-w-md rounded-2xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface-elevated)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-[var(--clavion-border)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Share2 className="w-4 h-4 text-[var(--clavion-accent-ink)] shrink-0" />
            <div className="min-w-0">
              <h2
                id="share-modal-title"
                className="font-display text-base font-semibold text-[var(--clavion-ink)] truncate"
              >
                Share &amp; Export
              </h2>
              <p className="text-xs text-[var(--clavion-ink-muted)] truncate tabular-nums">
                {cleanTitle} · {messages.length} {messages.length === 1 ? 'message' : 'messages'}
                {totalWords > 0 ? ` · ${totalWords} words · ~${readMinutes} min read` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
            aria-label="Close share dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-2.5">
          {/* Live read-only shareable link */}
          <div className="rounded-xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface)] p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--clavion-ink)]">
                <Link2 className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)] shrink-0" />
                <span>Read-only public link</span>
              </div>
              {shareLink && (
                <button
                  type="button"
                  disabled={revokingLink}
                  onClick={() => void handleRevokeShareLink()}
                  className="inline-flex items-center gap-1 text-[11px] text-[var(--clavion-error-accent)] hover:underline disabled:opacity-50 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>{revokingLink ? 'Removing…' : 'Revoke'}</span>
                </button>
              )}
            </div>

            {shareLink ? (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={shareLink.url}
                  aria-label="Shareable link URL"
                  className="flex-1 min-w-0 h-9 px-2.5 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-[11.5px] text-[var(--clavion-ink-muted)] truncate focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleCopyShareUrl()}
                  className="h-9 px-3 rounded-lg bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] text-xs font-medium inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  {linkCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{linkCopied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={creatingLink || messages.length === 0}
                onClick={() => void handleCreateShareLink()}
                className="w-full h-9 px-3 rounded-lg bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] disabled:opacity-50 text-[var(--clavion-accent-contrast)] text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                {creatingLink ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Publishing link…</span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-3.5 h-3.5" />
                    <span>{userId ? 'Create shareable link' : 'Sign in to create live link'}</span>
                  </>
                )}
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleExportPdf}
            disabled={messages.length === 0}
            className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] disabled:opacity-50 text-left text-xs font-medium text-[var(--clavion-ink)] transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2.5">
              <Printer className="w-4 h-4 text-[var(--clavion-accent-ink)]" />
              <span>Export formatted PDF / Print</span>
            </span>
          </button>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void handleCopyRichText()}
              className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] text-xs font-medium text-[var(--clavion-ink)] transition-colors cursor-pointer"
            >
              {richCopied ? (
                <Check className="w-3.5 h-3.5 text-[var(--clavion-success)]" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />
              )}
              <span>{richCopied ? 'Copied rich text' : 'Copy for Docs / Mail'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopyMarkdown()}
              className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] text-xs font-medium text-[var(--clavion-ink)] transition-colors cursor-pointer"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-[var(--clavion-success)]" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-[var(--clavion-ink-muted)]" />
              )}
              <span>{copied ? 'Copied Markdown' : 'Copy Markdown'}</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => downloadBlob(markdown, `${slug}.md`, 'text/markdown;charset=utf-8')}
              className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] text-xs font-medium text-[var(--clavion-ink)] transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[var(--clavion-ink-muted)]" />
              <span>Markdown (.md)</span>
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
              className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] text-xs font-medium text-[var(--clavion-ink)] transition-colors cursor-pointer"
            >
              <FileCode2 className="w-3.5 h-3.5 text-[var(--clavion-ink-muted)]" />
              <span>Rich HTML (.html)</span>
            </button>
          </div>

          {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
            <button
              type="button"
              onClick={() => void handleNativeShare()}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-bg)] hover:border-[var(--clavion-accent)] text-[var(--clavion-ink)] text-xs font-medium transition-colors cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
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
