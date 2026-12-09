import {
  AlertTriangle,
  ArrowUp,
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  Monitor,
  RotateCcw,
  Smartphone,
  Sparkles,
  Tablet,
  X,
} from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useState, type FormEvent } from 'react';
import type { ArtifactItem, ArtifactKind } from '../types/clavion';
import { buildHtmlPreviewDoc, CodeSandboxPanel } from './CodeSandbox';

const LazyMarkdownRenderer = lazy(() =>
  import('./MarkdownRenderer').then((mod) => ({ default: mod.MarkdownRenderer })),
);

type ViewportMode = 'desktop' | 'tablet' | 'mobile';
type CanvasTab = 'preview' | 'edit';

interface ArtifactDrawerProps {
  artifact: ArtifactItem;
  onClose: () => void;
  onChangeContent?: (updated: string) => void;
  onRefineArtifact?: (instruction: string) => void;
}

const QUICK_REFINEMENTS: Array<{ label: string; prompt: string }> = [
  {
    label: 'Dark Theme',
    prompt: 'Adapt the palette and contrast cleanly for a refined dark theme.',
  },
  {
    label: 'More Interactive',
    prompt: 'Add richer interactive controls, keyboard shortcuts, and live visual feedback.',
  },
  {
    label: 'Polish Layout',
    prompt: 'Refine spacing, typography hierarchy, and mobile responsiveness.',
  },
];

function getFileExtension(kind: ArtifactKind, language?: string): string {
  switch (kind) {
    case 'html':
      return 'html';
    case 'svg':
      return 'svg';
    case 'js':
      return 'js';
    case 'csv':
      return 'csv';
    case 'json':
      return 'json';
    case 'markdown':
      return 'md';
    default: {
      const lang = (language || '').trim().toLowerCase();
      if (/^[a-z0-9]{1,8}$/.test(lang)) return lang;
      return 'txt';
    }
  }
}

export function ArtifactDrawer({
  artifact,
  onClose,
  onChangeContent,
  onRefineArtifact,
}: ArtifactDrawerProps) {
  const [content, setContent] = useState(artifact.content);
  const [tab, setTab] = useState<CanvasTab>(artifact.kind === 'code' ? 'edit' : 'preview');
  const [viewport, setViewport] = useState<ViewportMode>('desktop');
  const [copied, setCopied] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [refineInput, setRefineInput] = useState('');

  useEffect(() => {
    setContent(artifact.content);
    setTab(artifact.kind === 'code' ? 'edit' : 'preview');
    setPreviewError(null);
  }, [artifact.id, artifact.content, artifact.kind]);

  const previewId = useMemo(
    () => `${artifact.id}_${content.length}`,
    [artifact.id, content.length],
  );

  useEffect(() => {
    setPreviewError(null);
    const onMessage = (ev: MessageEvent) => {
      const data = ev.data as {
        source?: string;
        previewId?: string;
        message?: string;
      } | null;
      if (!data || data.source !== 'clavion-preview-error' || data.previewId !== previewId) {
        return;
      }
      if (data.message) {
        setPreviewError(data.message);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [previewId]);

  const jsonFormatted = useMemo(() => {
    if (artifact.kind !== 'json') return null;
    try {
      return JSON.stringify(JSON.parse(content), null, 2);
    } catch (err) {
      return `Invalid JSON: ${err instanceof Error ? err.message : 'parse error'}`;
    }
  }, [artifact.kind, content]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownload = () => {
    const ext = getFileExtension(artifact.kind, artifact.language);
    const safeSlug =
      artifact.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40) || 'clavion-artifact';
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeSlug}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const triggerRefine = (instruction: string) => {
    if (!onRefineArtifact || !instruction.trim()) return;
    const langTag = artifact.language || artifact.kind;
    onRefineArtifact(
      `Update the "${artifact.title}" (${langTag}) Canvas artifact with this instruction: ${instruction.trim()}\n\nReturn the complete updated \`\`\`${langTag}\`\`\` block.\n\nCurrent code:\n\`\`\`${langTag}\n${content.slice(0, 14000)}\n\`\`\``,
    );
    setRefineInput('');
  };

  const handleRefineSubmit = (e: FormEvent) => {
    e.preventDefault();
    triggerRefine(refineInput);
  };

  const isDirty = content !== artifact.content;

  return (
    <aside
      aria-label="Clavion Interactive Canvas"
      className="fixed inset-0 z-40 lg:static lg:z-auto lg:w-[48%] lg:max-w-[720px] lg:min-w-[420px] flex flex-col border-l border-[var(--clavion-border)] bg-[var(--clavion-surface)] min-h-0"
    >
      {/* Top Canvas Header */}
      <div className="h-[52px] shrink-0 px-4 flex items-center justify-between gap-2 border-b border-[var(--clavion-border)] bg-[var(--clavion-bg)]">
        <div className="min-w-0 flex items-center gap-2">
          <span className="text-xs font-semibold text-[var(--clavion-ink)] truncate">
            {artifact.title}
          </span>
          <span className="text-[11px] font-mono-code text-[var(--clavion-ink-subtle)] shrink-0">
            {artifact.language || artifact.kind}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {isDirty && (
            <button
              type="button"
              onClick={() => {
                setContent(artifact.content);
                onChangeContent?.(artifact.content);
              }}
              className="p-1.5 rounded-lg text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)] cursor-pointer"
              aria-label="Reset edits"
              title="Reset to original"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)] cursor-pointer"
            aria-label="Copy canvas content"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[var(--clavion-success)]" />
                <span className="hidden sm:inline">Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Copy</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)] cursor-pointer"
            aria-label="Download artifact"
            title="Download file"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Download</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)] cursor-pointer"
            aria-label="Close canvas"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Mode Switcher + Responsive Viewport Bar */}
      <div className="shrink-0 px-4 py-2 border-b border-[var(--clavion-border)] bg-[var(--clavion-rail)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setTab('preview')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              tab === 'preview'
                ? 'bg-[var(--clavion-surface)] text-[var(--clavion-ink)] border border-[var(--clavion-border)]'
                : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Preview</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('edit')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              tab === 'edit'
                ? 'bg-[var(--clavion-surface)] text-[var(--clavion-ink)] border border-[var(--clavion-border)]'
                : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>Edit</span>
          </button>
        </div>

        {tab === 'preview' && (artifact.kind === 'html' || artifact.kind === 'svg') && (
          <div className="flex items-center gap-1">
            {(
              [
                { id: 'desktop', icon: Monitor, label: 'Desktop preview' },
                { id: 'tablet', icon: Tablet, label: 'Tablet preview' },
                { id: 'mobile', icon: Smartphone, label: 'Mobile preview' },
              ] as const
            ).map((vp) => {
              const Icon = vp.icon;
              const active = viewport === vp.id;
              return (
                <button
                  key={vp.id}
                  type="button"
                  onClick={() => setViewport(vp.id)}
                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--clavion-surface)] text-[var(--clavion-accent-ink)] border border-[var(--clavion-border)]'
                      : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
                  }`}
                  aria-label={vp.label}
                  title={vp.label}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Live Preview Error Banner + 1-Click Auto-Fix */}
      {previewError && (
        <div
          role="status"
          className="shrink-0 px-4 py-2 border-b border-[var(--clavion-error-border)] bg-[var(--clavion-error-bg)] flex items-center justify-between gap-2 text-xs text-[var(--clavion-error-ink)]"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate font-mono-code text-[11px]">{previewError}</span>
          </div>
          {onRefineArtifact && (
            <button
              type="button"
              onClick={() =>
                triggerRefine(
                  `Fix this runtime error cleanly while preserving all features: ${previewError}`,
                )
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--clavion-error)] text-[var(--clavion-accent-contrast)] font-medium text-[11px] whitespace-nowrap shrink-0 hover:opacity-90 cursor-pointer"
            >
              <Sparkles className="w-3 h-3" />
              <span>Auto-Fix Error</span>
            </button>
          )}
        </div>
      )}

      {/* Canvas Body */}
      <div className="flex-1 min-h-0 overflow-y-auto bg-[var(--clavion-bg)]">
        {tab === 'edit' ? (
          <div className="h-full p-4 flex flex-col">
            <textarea
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                onChangeContent?.(e.target.value);
              }}
              spellCheck={false}
              aria-label="Canvas editor"
              className="flex-1 w-full min-h-[360px] rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 text-[13px] leading-relaxed font-mono-code text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)] resize-none"
            />
          </div>
        ) : artifact.kind === 'html' || artifact.kind === 'svg' ? (
          <div className="h-full p-4 flex justify-center overflow-auto bg-[var(--clavion-rail)]">
            <div
              className="h-full min-h-[420px] rounded-xl border border-[var(--clavion-border)] bg-white overflow-hidden transition-all duration-200"
              style={{
                width:
                  viewport === 'mobile' ? '390px' : viewport === 'tablet' ? '768px' : '100%',
                maxWidth: '100%',
              }}
            >
              <iframe
                title={artifact.title}
                sandbox="allow-scripts"
                referrerPolicy="no-referrer"
                srcDoc={buildHtmlPreviewDoc(content, artifact.kind === 'svg', previewId)}
                className="w-full h-full min-h-[420px] border-0 bg-white"
              />
            </div>
          </div>
        ) : artifact.kind === 'js' || artifact.kind === 'csv' ? (
          <div className="p-4">
            <div className="rounded-xl border border-[var(--clavion-border)] overflow-hidden">
              <CodeSandboxPanel kind={artifact.kind} code={content} onClose={onClose} />
            </div>
          </div>
        ) : artifact.kind === 'json' ? (
          <pre className="p-4 text-[13px] leading-relaxed font-mono-code text-[var(--clavion-ink)] overflow-x-auto whitespace-pre-wrap">
            {jsonFormatted}
          </pre>
        ) : (
          <div className="p-5 sm:p-6">
            <Suspense
              fallback={
                <div className="text-xs text-[var(--clavion-ink-muted)]">Rendering document…</div>
              }
            >
              <LazyMarkdownRenderer content={content} />
            </Suspense>
          </div>
        )}
      </div>

      {/* Bottom Interactive Refinement Bar */}
      {onRefineArtifact && (
        <div className="shrink-0 border-t border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-3.5 py-2.5 space-y-2">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {QUICK_REFINEMENTS.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => triggerRefine(item.prompt)}
                className="px-2.5 py-1 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] text-[11px] font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleRefineSubmit} className="flex items-center gap-2">
            <input
              type="text"
              value={refineInput}
              onChange={(e) => setRefineInput(e.target.value)}
              placeholder="Ask Clavion to refine this Canvas…"
              aria-label="Refine canvas instruction"
              className="flex-1 min-w-0 h-9 px-3 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-xs text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
            />
            <button
              type="submit"
              disabled={!refineInput.trim()}
              aria-label="Apply canvas update"
              className="h-9 px-3 inline-flex items-center gap-1 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] disabled:bg-[var(--clavion-surface-subtle)] text-[var(--clavion-accent-contrast)] disabled:text-[var(--clavion-ink-subtle)] text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-default"
            >
              <ArrowUp className="w-3.5 h-3.5" />
              <span>Update</span>
            </button>
          </form>
        </div>
      )}
    </aside>
  );
}
