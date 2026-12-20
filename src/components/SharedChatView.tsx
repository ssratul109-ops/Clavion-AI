import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Printer,
} from 'lucide-react';
import { lazy, Suspense, useState, useEffect } from 'react';
import { getSharedChat, type SharedChatRecord } from '../lib/clavionStore';
import { ClavionLogo } from './ClavionLogo';

const LazyMarkdownRenderer = lazy(() =>
  import('./MarkdownRenderer').then((mod) => ({ default: mod.MarkdownRenderer })),
);

interface SharedChatViewProps {
  shareId: string;
  onStartOwnChat: () => void;
}

export function SharedChatView({ shareId, onStartOwnChat }: SharedChatViewProps) {
  const [data, setData] = useState<SharedChatRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copiedTurnIdx, setCopiedTurnIdx] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    getSharedChat(shareId)
      .then((res) => {
        if (!active) return;
        if (!res) {
          setError('This shared conversation was removed or the link is invalid.');
        } else {
          setData(res);
        }
      })
      .catch(() => {
        if (!active) return;
        setError('Unable to load this shared conversation right now.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [shareId]);

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard restrictions
    }
  };

  const handleCopyTurn = async (text: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTurnIdx(idx);
      setTimeout(() => setCopiedTurnIdx((prev) => (prev === idx ? null : prev)), 1600);
    } catch {
      // Ignore clipboard restrictions
    }
  };

  const handleDownloadMarkdown = () => {
    if (!data) return;
    const slug = data.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 42) || 'shared-chat';
    const lines = [`# ${data.title}`, ''];
    for (const t of data.turns) {
      lines.push(`### ${t.role === 'user' ? 'User' : 'Clavion AI'}`);
      lines.push(t.content);
      lines.push('');
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const totalWords = data
    ? data.turns.reduce((acc, t) => acc + (t.content.trim() ? t.content.trim().split(/\s+/).length : 0), 0)
    : 0;

  return (
    <div className="min-h-screen bg-[var(--clavion-bg)] text-[var(--clavion-ink)] flex flex-col">
      <header className="sticky top-0 z-20 h-14 px-4 sm:px-6 border-b border-[var(--clavion-border)] bg-[var(--clavion-surface-glass)] backdrop-blur-md flex items-center justify-between gap-3 print:hidden">
        <div className="flex items-center gap-2.5 min-w-0">
          <ClavionLogo size={24} />
          <div className="min-w-0">
            <div className="text-[13.5px] font-semibold truncate">
              {data?.title || 'Shared Conversation'}
            </div>
            <div className="text-[11px] text-[var(--clavion-ink-subtle)] truncate">
              Read-only link · Clavion AI
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {data && (
            <>
              <button
                type="button"
                onClick={handleDownloadMarkdown}
                className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                title="Download Markdown"
              >
                <Download className="w-3.5 h-3.5" />
                <span>.md</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                title="Print or save PDF"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => void handleCopyUrl()}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] text-xs font-medium cursor-pointer"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-[var(--clavion-success)]" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copied ? 'Link copied' : 'Copy link'}</span>
          </button>
          <button
            type="button"
            onClick={onStartOwnChat}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer whitespace-nowrap"
          >
            <ArrowUpRight className="w-3.5 h-3.5" />
            <span>Open Clavion</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[760px] mx-auto px-4 sm:px-8 py-8 sm:py-12">
        {loading ? (
          <div className="py-24 flex flex-col items-center gap-3 text-sm text-[var(--clavion-ink-muted)]">
            <Loader2 className="w-5 h-5 animate-spin text-[var(--clavion-accent-ink)]" />
            <span>Loading shared conversation…</span>
          </div>
        ) : error || !data ? (
          <div className="py-20 text-center space-y-4">
            <h1 className="font-display text-2xl font-semibold">Link unavailable</h1>
            <p className="text-sm text-[var(--clavion-ink-muted)] max-w-md mx-auto">
              {error || 'Conversation not found.'}
            </p>
            <button
              type="button"
              onClick={onStartOwnChat}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Start a new chat</span>
            </button>
          </div>
        ) : (
          <div className="space-y-9">
            <div className="pb-5 border-b border-[var(--clavion-border)] space-y-1.5">
              <h1 className="font-display text-2xl sm:text-3xl font-semibold leading-tight">
                {data.title}
              </h1>
              <p className="text-xs text-[var(--clavion-ink-subtle)] tabular-nums">
                Shared on {new Date(data.createdAtMs).toLocaleDateString()} · {data.turnCount}{' '}
                {data.turnCount === 1 ? 'message' : 'messages'}
                {totalWords > 0 ? ` · ${totalWords} words` : ''}
              </p>
            </div>

            <div className="space-y-9">
              {data.turns.map((turn, idx) =>
                turn.role === 'user' ? (
                  <div key={idx} className="flex justify-end">
                    <div className="max-w-[92%] sm:max-w-[80%] rounded-2xl bg-[var(--clavion-surface-elevated)] border border-[var(--clavion-border-strong)] px-4 sm:px-5 py-3 text-[15px] leading-relaxed whitespace-pre-wrap">
                      {turn.content}
                    </div>
                  </div>
                ) : (
                  <article key={idx} className="group flex items-start gap-3.5">
                    <div className="shrink-0 mt-0.5">
                      <ClavionLogo size={24} />
                    </div>
                    <div className="flex-1 min-w-0 space-y-2">
                      <Suspense
                        fallback={
                          <div className="text-sm leading-relaxed whitespace-pre-wrap text-[var(--clavion-ink)]">
                            {turn.content}
                          </div>
                        }
                      >
                        <LazyMarkdownRenderer content={turn.content} />
                      </Suspense>
                      <div className="pt-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity print:hidden">
                        <button
                          type="button"
                          onClick={() => void handleCopyTurn(turn.content, idx)}
                          className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11.5px] text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                        >
                          {copiedTurnIdx === idx ? (
                            <>
                              <Check className="w-3 h-3 text-[var(--clavion-success)]" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy reply</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </article>
                ),
              )}
            </div>

            <div className="pt-8 border-t border-[var(--clavion-border)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 print:hidden">
              <span className="text-xs text-[var(--clavion-ink-subtle)]">
                Read-only snapshot shared from Clavion AI.
              </span>
              <button
                type="button"
                onClick={onStartOwnChat}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] text-xs font-medium cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Start your own conversation</span>
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
