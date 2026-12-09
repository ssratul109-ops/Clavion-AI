import hljs from 'highlight.js/lib/common';
import { Check, Copy, PanelRightOpen } from 'lucide-react';
import { Fragment, useMemo, useState, type ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { ArtifactItem, ArtifactKind } from '../types/clavion';
import { CodeSandboxPanel, isSandboxSupported, SandboxTriggerButton } from './CodeSandbox';

interface MarkdownRendererProps {
  content: string;
  onOpenArtifact?: (artifact: ArtifactItem) => void;
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

function renderHighlightedNodes(html: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const stack: Array<{ className: string; children: ReactNode[] }> = [];
  const tokenRegex = /<span class="([^"]+)">|<\/span>|([^<]+)/g;
  let match: RegExpExecArray | null;
  let keyCounter = 0;

  while ((match = tokenRegex.exec(html)) !== null) {
    if (match[1]) {
      const safeClass = match[1]
        .split(/\s+/)
        .filter((cls) => /^hljs-[a-zA-Z0-9_-]+$/.test(cls))
        .join(' ');
      stack.push({ className: safeClass, children: [] });
    } else if (match[0] === '</span>') {
      const completed = stack.pop();
      if (completed) {
        const el = (
          <span key={`tok_${keyCounter++}`} className={completed.className}>
            {completed.children}
          </span>
        );
        if (stack.length > 0) {
          stack[stack.length - 1].children.push(el);
        } else {
          nodes.push(el);
        }
      }
    } else if (match[2]) {
      const textNode = (
        <Fragment key={`txt_${keyCounter++}`}>{decodeHtmlEntities(match[2])}</Fragment>
      );
      if (stack.length > 0) {
        stack[stack.length - 1].children.push(textNode);
      } else {
        nodes.push(textNode);
      }
    }
  }

  while (stack.length > 0) {
    const leftover = stack.pop()!;
    nodes.push(
      <span key={`tok_${keyCounter++}`} className={leftover.className}>
        {leftover.children}
      </span>,
    );
  }

  return nodes;
}

function resolveArtifactKind(language: string, sandboxKind: 'html' | 'svg' | 'js' | 'csv' | null): ArtifactKind {
  if (sandboxKind) return sandboxKind;
  const lang = language.trim().toLowerCase();
  if (lang === 'json') return 'json';
  if (lang === 'md' || lang === 'markdown') return 'markdown';
  return 'code';
}

function CodeBlock({
  language,
  code,
  onOpenArtifact,
}: {
  language: string;
  code: string;
  onOpenArtifact?: (artifact: ArtifactItem) => void;
}) {
  const [copied, setCopied] = useState(false);
  const [sandboxOpen, setSandboxOpen] = useState(false);
  const sandboxKind = useMemo(() => isSandboxSupported(language, code), [language, code]);
  const showCanvasBtn = Boolean(
    onOpenArtifact && (sandboxKind || language.trim().toLowerCase() === 'json' || code.includes('\n')),
  );

  const highlightedNodes = useMemo(() => {
    try {
      const result =
        language && hljs.getLanguage(language)
          ? hljs.highlight(code, { language, ignoreIllegals: true })
          : hljs.highlightAuto(code);
      return renderHighlightedNodes(result.value);
    } catch {
      return [code];
    }
  }, [code, language]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="my-4 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-subtle)] overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2 border-b border-[var(--clavion-border)] bg-[var(--clavion-rail)]">
        <span className="text-xs font-mono-code text-[var(--clavion-ink-muted)]">
          {language || 'code'}
        </span>
        <div className="flex items-center gap-3">
          {sandboxKind && (
            <SandboxTriggerButton
              kind={sandboxKind}
              active={sandboxOpen}
              onToggle={() => setSandboxOpen((prev) => !prev)}
            />
          )}
          {showCanvasBtn && (
            <button
              type="button"
              onClick={() =>
                onOpenArtifact?.({
                  id: `art_${code.length}_${language || 'code'}`,
                  title: `${(language || 'Code').toUpperCase()} Canvas`,
                  kind: resolveArtifactKind(language, sandboxKind),
                  content: code,
                  language: language || undefined,
                })
              }
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-accent-ink)] transition-colors whitespace-nowrap cursor-pointer"
              aria-label="Open in Canvas"
            >
              <PanelRightOpen className="w-3.5 h-3.5" />
              <span>Canvas</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] transition-colors whitespace-nowrap cursor-pointer"
            aria-label="Copy code block"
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
        </div>
      </div>
      <pre className="p-4 overflow-x-auto text-[13px] leading-relaxed font-mono-code text-[var(--clavion-ink)]">
        <code>{highlightedNodes}</code>
      </pre>
      {sandboxKind && sandboxOpen && (
        <CodeSandboxPanel
          kind={sandboxKind}
          code={code}
          onClose={() => setSandboxOpen(false)}
        />
      )}
    </div>
  );
}

function isSafeHref(href?: string): boolean {
  if (!href) return false;
  try {
    const parsed = new URL(href, 'https://clavion.local');
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:';
  } catch {
    return false;
  }
}

function isSafeImageSrc(src?: string): boolean {
  if (!src) return false;
  if (src.startsWith('/assets/aistudio/') && !src.includes('..')) {
    return true;
  }
  try {
    const parsed = new URL(src);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function MarkdownRenderer({ content, onOpenArtifact }: MarkdownRendererProps) {
  return (
    <div className="text-[15.5px] leading-[1.74] text-[var(--clavion-ink)] dark:tracking-[0.008em] space-y-4 break-words">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[var(--clavion-ink)] mt-7 mb-2">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="font-display text-xl font-semibold tracking-[-0.015em] text-[var(--clavion-ink)] mt-6 mb-2">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="font-display text-[16.5px] font-semibold text-[var(--clavion-ink)] mt-5 mb-1.5">
              {children}
            </h3>
          ),
          p: ({ children }) => <p className="leading-[1.74]">{children}</p>,
          ul: ({ children }) => (
            <ul className="list-disc pl-5 space-y-1.5 marker:text-[var(--clavion-ink-subtle)]">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal pl-5 space-y-1.5 marker:text-[var(--clavion-ink-subtle)] tabular-nums">
              {children}
            </ol>
          ),
          li: ({ children }) => <li className="leading-[1.68]">{children}</li>,
          blockquote: ({ children }) => (
            <blockquote className="my-4 px-4 py-3 rounded-xl bg-[var(--clavion-surface-subtle)] border border-[var(--clavion-border)] text-[var(--clavion-ink-muted)]">
              {children}
            </blockquote>
          ),
          hr: () => <hr className="my-6 border-[var(--clavion-border)]" />,
          a: ({ href, children }) =>
            isSafeHref(href) ? (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[var(--clavion-accent-ink)] underline decoration-[var(--clavion-accent)]/35 hover:decoration-[var(--clavion-accent)] underline-offset-2 transition-colors"
              >
                {children}
              </a>
            ) : (
              <span>{children}</span>
            ),
          img: ({ src, alt }) => {
            if (!isSafeImageSrc(src)) return null;
            if (src?.includes('1778423399229_d4ce1609.png')) {
              return (
                <figure className="my-4 inline-flex flex-col overflow-hidden rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-subtle)] max-w-[260px]">
                  <img
                    src={src}
                    alt={alt || 'Ratul Sorker'}
                    loading="lazy"
                    className="w-full aspect-square object-cover"
                  />
                  <figcaption className="px-3.5 py-2.5 border-t border-[var(--clavion-border)] bg-[var(--clavion-surface)]">
                    <div className="text-[13px] font-semibold text-[var(--clavion-ink)]">
                      Ratul Sorker
                    </div>
                    <div className="text-[11.5px] text-[var(--clavion-ink-muted)]">
                      Bangladeshi Programmer · Creator of Clavion AI
                    </div>
                  </figcaption>
                </figure>
              );
            }
            return (
              <img
                src={src}
                alt={alt || 'Embedded visual'}
                loading="lazy"
                className="my-3 max-w-full rounded-xl border border-[var(--clavion-border)]"
              />
            );
          },
          table: ({ children }) => (
            <div className="my-4 overflow-x-auto rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)]">
              <table className="w-full text-left text-sm border-collapse">{children}</table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-[var(--clavion-surface-subtle)] border-b border-[var(--clavion-border)]">
              {children}
            </thead>
          ),
          th: ({ children }) => (
            <th className="px-4 py-2.5 text-xs font-semibold text-[var(--clavion-ink)]">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="px-4 py-2.5 border-t border-[var(--clavion-border)] text-[var(--clavion-ink-muted)] tabular-nums">
              {children}
            </td>
          ),
          pre: ({ children }) => <>{children}</>,
          code: ({ className, children }) => {
            const match = /language-([a-zA-Z0-9_-]+)/.exec(className || '');
            const text = String(children).replace(/\n$/, '');
            const isBlock = Boolean(match) || text.includes('\n');
            if (isBlock) {
              return (
                <CodeBlock
                  language={match?.[1] || ''}
                  code={text}
                  onOpenArtifact={onOpenArtifact}
                />
              );
            }
            return (
              <code className="px-1.5 py-0.5 rounded-md bg-[var(--clavion-surface-subtle)] border border-[var(--clavion-border)] text-[13.5px] font-mono-code text-[var(--clavion-ink)]">
                {children}
              </code>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
