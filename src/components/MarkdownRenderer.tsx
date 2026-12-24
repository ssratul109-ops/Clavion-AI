import hljs from 'highlight.js/lib/common';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Info,
  Lightbulb,
  PanelRightOpen,
  WrapText,
} from 'lucide-react';
import { Fragment, isValidElement, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { ArtifactItem, ArtifactKind } from '../types/clavion';
import { CodeSandboxPanel, isSandboxSupported, SandboxTriggerButton } from './CodeSandbox';
import { formatNotebookMathMarkdown } from '../lib/mathNotebookFormatter';

interface MarkdownRendererProps {
  content: string;
  onOpenArtifact?: (artifact: ArtifactItem) => void;
  headingIdPrefix?: string;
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
  const [wrapLines, setWrapLines] = useState(false);
  const lineCount = useMemo(() => code.split('\n').length, [code]);
  const isLong = lineCount > 28;
  const sandboxKind = useMemo(() => isSandboxSupported(language, code), [language, code]);
  const isSvgBlock = sandboxKind === 'svg';
  const [collapsed, setCollapsed] = useState(() => isSvgBlock);
  const [sandboxOpen, setSandboxOpen] = useState(() => isSvgBlock);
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

  const handleDownloadSvg = () => {
    const blob = new Blob([code], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `clavion-artwork-${Date.now()}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPng = () => {
    const svgBlob = new Blob([code], { type: 'image/svg+xml;charset=utf-8' });
    const svgUrl = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || 1280;
      const h = img.naturalHeight || 720;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob((pngBlob) => {
          if (pngBlob) {
            const pngUrl = URL.createObjectURL(pngBlob);
            const a = document.createElement('a');
            a.href = pngUrl;
            a.download = `clavion-image-${Date.now()}.png`;
            a.click();
            URL.revokeObjectURL(pngUrl);
          }
        }, 'image/png');
      }
      URL.revokeObjectURL(svgUrl);
    };
    img.onerror = () => {
      URL.revokeObjectURL(svgUrl);
      handleDownloadSvg();
    };
    img.src = svgUrl;
  };

  return (
    <div className="my-5 rounded-xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface-elevated)] dark:bg-[var(--clavion-rail)] overflow-hidden shadow-[inset_0_1px_0_0_var(--clavion-specular),var(--clavion-shadow)]">
      <div className="flex items-center justify-between gap-2 min-h-9 px-3 sm:px-3.5 py-1.5 border-b border-[var(--clavion-border)] bg-[var(--clavion-rail)] dark:bg-[var(--clavion-surface)]/65">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <span className="text-[12px] font-medium text-[var(--clavion-ink-muted)] truncate">
            {language || 'Code'}
          </span>
          {lineCount > 1 && (
            <>
              <span className="hidden sm:inline text-[var(--clavion-ink-subtle)]/60 text-[10px]" aria-hidden="true">·</span>
              <span className="hidden sm:inline text-[11px] text-[var(--clavion-ink-subtle)] tabular-nums shrink-0">
                {lineCount} lines
              </span>
            </>
          )}
        </div>
        <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
          {sandboxKind && (
            <SandboxTriggerButton
              kind={sandboxKind}
              active={sandboxOpen}
              onToggle={() => setSandboxOpen((prev) => !prev)}
            />
          )}
          {isSvgBlock && (
            <button
              type="button"
              onClick={handleDownloadPng}
              className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-1 rounded-md text-[11.5px] font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors whitespace-nowrap cursor-pointer"
              title="Download PNG image"
              aria-label="Download PNG image"
            >
              <Download className="w-3.5 h-3.5" />
              <span>PNG</span>
            </button>
          )}
          {(isLong || isSvgBlock) && (
            <button
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              className="inline-flex items-center gap-1 px-1.5 py-1 rounded-md text-[11.5px] font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors whitespace-nowrap cursor-pointer"
              title={collapsed ? 'View code' : 'Hide code'}
              aria-label={collapsed ? 'View code' : 'Hide code'}
            >
              {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            </button>
          )}
          <button
            type="button"
            onClick={() => setWrapLines((prev) => !prev)}
            className={`inline-flex items-center gap-1 px-1.5 py-1 rounded-md text-[11.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
              wrapLines
                ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]'
            }`}
            title={wrapLines ? 'Disable word wrap' : 'Wrap long lines'}
            aria-label={wrapLines ? 'Disable word wrap' : 'Wrap long lines'}
          >
            <WrapText className="w-3.5 h-3.5" />
          </button>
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
              className="inline-flex items-center gap-1.5 px-1.5 sm:px-2 py-1 rounded-md text-[11.5px] font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors whitespace-nowrap cursor-pointer"
              aria-label="Open in Canvas"
              title="Open in Canvas"
            >
              <PanelRightOpen className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Canvas</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11.5px] font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors whitespace-nowrap cursor-pointer"
            aria-label="Copy code block"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[var(--clavion-success)]" />
                <span className="hidden sm:inline text-[var(--clavion-ink)]">Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Copy</span>
              </>
            )}
          </button>
        </div>
      </div>
      {!collapsed && (
        <pre
          className={`p-4 text-[12.5px] sm:text-[13px] leading-[1.68] font-mono-code text-[var(--clavion-ink)] ${
            wrapLines ? 'whitespace-pre-wrap break-words' : 'overflow-x-auto'
          }`}
        >
          <code>{highlightedNodes}</code>
        </pre>
      )}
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

function ExportableTable({ children }: { children: ReactNode }) {
  const tableRef = useRef<HTMLTableElement | null>(null);
  const [downloaded, setDownloaded] = useState(false);
  const [rowCount, setRowCount] = useState(0);

  useEffect(() => {
    const tbody = tableRef.current?.querySelector('tbody');
    setRowCount(tbody ? tbody.querySelectorAll('tr').length : 0);
  }, [children]);

  const handleExportCsv = () => {
    const table = tableRef.current;
    if (!table) return;
    const rows = Array.from(table.querySelectorAll('tr'));
    const csvLines = rows.map((row) => {
      const cells = Array.from(row.querySelectorAll('th, td'));
      return cells
        .map((cell) => {
          const text = (cell.textContent || '').replace(/\s+/g, ' ').trim();
          const escaped = text.replace(/"/g, '""');
          return /[",\n]/.test(escaped) ? `"${escaped}"` : escaped;
        })
        .join(',');
    });
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'clavion-table.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 1800);
  };

  return (
    <div className="group/tbl my-5 overflow-hidden rounded-xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface)] shadow-[inset_0_1px_0_0_var(--clavion-specular)]">
      <div className="flex items-center justify-between gap-2 px-3.5 py-1.5 border-b border-[var(--clavion-border)] bg-[var(--clavion-rail)]/75">
        <span className="text-[11px] font-medium text-[var(--clavion-ink-subtle)] tabular-nums">
          {rowCount > 0 ? `${rowCount} ${rowCount === 1 ? 'row' : 'rows'}` : 'Table'}
        </span>
        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
          title="Download table as CSV"
        >
          {downloaded ? (
            <>
              <Check className="w-3 h-3 text-[var(--clavion-success)]" />
              <span className="text-[var(--clavion-ink)]">Saved CSV</span>
            </>
          ) : (
            <>
              <Download className="w-3 h-3" />
              <span>Export CSV</span>
            </>
          )}
        </button>
      </div>
      <div className="overflow-x-auto">
        <table
          ref={tableRef}
          className="w-full text-left text-[13.5px] border-collapse [&_tbody_tr]:transition-colors [&_tbody_tr:hover]:bg-[var(--clavion-surface-hover)]/55"
        >
          {children}
        </table>
      </div>
    </div>
  );
}

type CalloutKind = 'tip' | 'warn' | 'info' | 'quote';

function extractPlainText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractPlainText).join('');
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return extractPlainText(node.props.children);
  }
  return '';
}

function detectCalloutKind(children: ReactNode): CalloutKind {
  const sample = extractPlainText(children).trim().slice(0, 48).toLowerCase();
  if (/^(watch out|warning|caution|risk|avoid|danger)[:\-—]/.test(sample)) return 'warn';
  if (/^(pro tip|tip|shortcut|best practice|recommendation)[:\-—]/.test(sample)) return 'tip';
  if (/^(key takeaway|bottom line|tl;dr|summary|note|important|verdict)[:\-—]/.test(sample)) return 'info';
  return 'quote';
}

function EditorialBlockquote({ children }: { children: ReactNode }) {
  const kind = useMemo(() => detectCalloutKind(children), [children]);

  if (kind === 'warn') {
    return (
      <blockquote className="my-5 flex items-start gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/[0.07] dark:bg-amber-500/[0.08] px-4 py-3 text-[14.5px] leading-[1.68] text-[var(--clavion-ink)]">
        <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-1" />
        <div className="min-w-0 flex-1 space-y-2">{children}</div>
      </blockquote>
    );
  }

  if (kind === 'tip') {
    return (
      <blockquote className="my-5 flex items-start gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] dark:bg-emerald-500/[0.08] px-4 py-3 text-[14.5px] leading-[1.68] text-[var(--clavion-ink)]">
        <Lightbulb className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-1" />
        <div className="min-w-0 flex-1 space-y-2">{children}</div>
      </blockquote>
    );
  }

  if (kind === 'info') {
    return (
      <blockquote className="my-5 flex items-start gap-2.5 rounded-xl border border-[var(--clavion-accent)]/25 bg-[var(--clavion-accent-soft)]/55 px-4 py-3 text-[14.5px] leading-[1.68] text-[var(--clavion-ink)]">
        <Info className="w-4 h-4 text-[var(--clavion-accent-ink)] shrink-0 mt-1" />
        <div className="min-w-0 flex-1 space-y-2">{children}</div>
      </blockquote>
    );
  }

  return (
    <blockquote className="my-5 pl-4 pr-3 py-1.5 border-l-2 border-[var(--clavion-border-strong)] text-[15px] leading-[1.72] text-[var(--clavion-ink-muted)] italic">
      {children}
    </blockquote>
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

export function MarkdownRenderer({ content, onOpenArtifact, headingIdPrefix }: MarkdownRendererProps) {
  const displayContent = useMemo(
    () => formatNotebookMathMarkdown(content, { hardBreaks: true }),
    [content],
  );
  const headingSeen = new Map<string, number>();
  const getHeadingId = (children: ReactNode): string | undefined => {
    if (!headingIdPrefix) return undefined;
    const base = slugifyHeading(extractPlainText(children));
    const count = (headingSeen.get(base) || 0) + 1;
    headingSeen.set(base, count);
    return `${headingIdPrefix}-${count === 1 ? base : `${base}-${count}`}`;
  };
  return (
    <div className="text-[15.5px] leading-[1.78] text-[var(--clavion-ink)]/92 dark:text-[var(--clavion-ink)] dark:tracking-[0.006em] space-y-4 break-words">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1
              id={getHeadingId(children)}
              className="font-display text-[1.5rem] leading-[1.25] font-semibold tracking-[-0.025em] text-[var(--clavion-ink)] text-balance scroll-mt-20 mt-7 mb-2.5"
            >
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2
              id={getHeadingId(children)}
              className="font-display text-[1.2rem] leading-[1.32] font-semibold tracking-[-0.02em] text-[var(--clavion-ink)] text-balance scroll-mt-20 mt-7 mb-2.5 pb-2 border-b border-[var(--clavion-border)]"
            >
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3
              id={getHeadingId(children)}
              className="font-display text-[1.02rem] leading-[1.4] font-semibold tracking-[-0.015em] text-[var(--clavion-ink)] scroll-mt-20 mt-5 mb-1.5"
            >
              {children}
            </h3>
          ),
          p: ({ children }) => <p className="leading-[1.78]">{children}</p>,
          strong: ({ children }) => (
            <strong className="font-semibold text-[var(--clavion-ink)]">{children}</strong>
          ),
          ul: ({ children }) => (
            <ul className="list-disc pl-5 space-y-2 marker:text-[var(--clavion-ink-subtle)]">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal pl-5 space-y-2 marker:text-[var(--clavion-ink-subtle)] marker:font-medium tabular-nums">
              {children}
            </ol>
          ),
          li: ({ children }) => <li className="leading-[1.72] pl-0.5">{children}</li>,
          blockquote: ({ children }) => <EditorialBlockquote>{children}</EditorialBlockquote>,
          hr: () => <hr className="my-7 border-[var(--clavion-border)]" />,
          a: ({ href, children }) =>
            isSafeHref(href) ? (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[var(--clavion-accent-ink)] underline decoration-[var(--clavion-accent)]/35 hover:decoration-[var(--clavion-accent)] underline-offset-[3px] transition-colors"
              >
                {children}
              </a>
            ) : (
              <span>{children}</span>
            ),
          img: ({ src, alt }) => {
            if (!isSafeImageSrc(src)) return null;
            if (src?.includes('image_d6f89691.png') || src?.includes('1778423399229_d4ce1609.png')) {
              return (
                <figure className="my-4 inline-flex flex-col overflow-hidden rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-subtle)] max-w-[260px]">
                  <img
                    src={src}
                    alt={alt || 'Ratul Sorker'}
                    loading="eager"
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
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                }}
                className="my-3 max-w-full max-h-[420px] object-contain rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-subtle)]"
              />
            );
          },
          table: ({ children }) => <ExportableTable>{children}</ExportableTable>,
          thead: ({ children }) => (
            <thead className="bg-[var(--clavion-rail)] border-b border-[var(--clavion-border)]">
              {children}
            </thead>
          ),
          th: ({ children }) => (
            <th className="px-4 py-3 text-[12px] font-semibold text-[var(--clavion-ink)] whitespace-nowrap">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="px-4 py-3 border-t border-[var(--clavion-border)] text-[var(--clavion-ink-muted)] tabular-nums align-top leading-relaxed">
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
              <code className="px-1.5 py-[1.5px] rounded-[5px] bg-[var(--clavion-surface-subtle)] border border-[var(--clavion-border)] text-[12.5px] font-mono-code text-[var(--clavion-ink)]">
                {children}
              </code>
            );
          },
        }}
      >
        {displayContent}
      </ReactMarkdown>
    </div>
  );
}
