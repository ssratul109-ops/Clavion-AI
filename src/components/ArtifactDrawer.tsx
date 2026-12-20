import {
  AlertTriangle,
  ArrowUp,
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  GitCompareArrows,
  History,
  Maximize2,
  Minimize2,
  Monitor,
  RotateCcw,
  Smartphone,
  Tablet,
  Wrench,
  X,
} from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { ArtifactItem, ArtifactKind } from '../types/clavion';
import { buildHtmlPreviewDoc, CodeSandboxPanel } from './CodeSandbox';

const LazyMarkdownRenderer = lazy(() =>
  import('./MarkdownRenderer').then((mod) => ({ default: mod.MarkdownRenderer })),
);

type ViewportMode = 'desktop' | 'tablet' | 'mobile';
type CanvasTab = 'preview' | 'edit' | 'diff';

interface DiffLine {
  type: 'same' | 'add' | 'del';
  text: string;
}

function computeSimpleLineDiff(before: string, after: string): { lines: DiffLine[]; added: number; removed: number } {
  const a = before.split('\n');
  const b = after.split('\n');
  const maxLines = 400;
  const lines: DiffLine[] = [];
  let i = 0;
  let j = 0;
  let added = 0;
  let removed = 0;

  while ((i < a.length || j < b.length) && lines.length < maxLines) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      lines.push({ type: 'same', text: a[i] });
      i += 1;
      j += 1;
    } else if (j < b.length && a.slice(i, i + 4).indexOf(b[j]) === -1) {
      lines.push({ type: 'add', text: b[j] });
      added += 1;
      j += 1;
    } else if (i < a.length) {
      lines.push({ type: 'del', text: a[i] });
      removed += 1;
      i += 1;
    } else {
      break;
    }
  }
  return { lines, added, removed };
}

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
  const [fullscreen, setFullscreen] = useState(false);
  const [drawerWidthPct, setDrawerWidthPct] = useState(48);
  const [versions, setVersions] = useState<Array<{ label: string; content: string }>>([
    { label: 'v1', content: artifact.content },
  ]);
  const [activeVersionIdx, setActiveVersionIdx] = useState(0);
  const lastArtifactIdRef = useRef(artifact.id);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [previewTarget, setPreviewTarget] = useState<{
    selector: string;
    outerHtml: string;
    textSnippet: string;
  } | null>(null);
  const [codeSelection, setCodeSelection] = useState<{
    startLine: number;
    endLine: number;
    snippet: string;
  } | null>(null);

  useEffect(() => {
    setContent(artifact.content);
    setTab(artifact.kind === 'code' ? 'edit' : 'preview');
    setPreviewError(null);
    setPreviewTarget(null);
    setCodeSelection(null);
    if (lastArtifactIdRef.current !== artifact.id) {
      lastArtifactIdRef.current = artifact.id;
      setVersions([{ label: 'v1', content: artifact.content }]);
      setActiveVersionIdx(0);
    } else {
      setVersions((prev) => {
        if (prev.length > 0 && prev[prev.length - 1].content === artifact.content) {
          return prev;
        }
        const next = [...prev, { label: `v${prev.length + 1}`, content: artifact.content }].slice(-10);
        setActiveVersionIdx(next.length - 1);
        return next;
      });
    }
  }, [artifact.id, artifact.content, artifact.kind]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (previewTarget) {
          setPreviewTarget(null);
          iframeRef.current?.contentWindow?.postMessage({ source: 'clavion-clear-selection' }, '*');
          return;
        }
        if (fullscreen) setFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fullscreen, previewTarget]);

  const handleResizeStart = (startEvent: React.MouseEvent) => {
    startEvent.preventDefault();
    const startX = startEvent.clientX;
    const startPct = drawerWidthPct;
    const viewportW = window.innerWidth || 1440;
    const onMove = (moveEvent: MouseEvent) => {
      const deltaPct = ((startX - moveEvent.clientX) / viewportW) * 100;
      const next = Math.max(32, Math.min(72, startPct + deltaPct));
      setDrawerWidthPct(next);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const previewId = useMemo(
    () => `${artifact.id}_${content.length}`,
    [artifact.id, content.length],
  );

  useEffect(() => {
    setPreviewError(null);
    setPreviewTarget(null);
    const onMessage = (ev: MessageEvent) => {
      const data = ev.data as {
        source?: string;
        previewId?: string;
        message?: string;
        cleared?: boolean;
        selector?: string;
        outerHtml?: string;
        textSnippet?: string;
      } | null;
      if (!data || data.previewId !== previewId) {
        return;
      }
      if (data.source === 'clavion-preview-error' && data.message) {
        setPreviewError(data.message);
      } else if (data.source === 'clavion-preview-select') {
        if (data.cleared) {
          setPreviewTarget(null);
        } else if (data.selector) {
          setPreviewTarget({
            selector: data.selector,
            outerHtml: data.outerHtml || '',
            textSnippet: data.textSnippet || '',
          });
        }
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

  const captureTextareaSelection = () => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    if (end - start < 3) {
      setCodeSelection(null);
      return;
    }
    const before = content.slice(0, start);
    const startLine = before.split('\n').length;
    const selectedText = content.slice(start, end);
    const endLine = startLine + selectedText.split('\n').length - 1;
    setCodeSelection({
      startLine,
      endLine,
      snippet: selectedText.slice(0, 2400),
    });
  };

  const triggerRefine = (instruction: string) => {
    if (!onRefineArtifact || !instruction.trim()) return;
    const langTag = artifact.language || artifact.kind;
    let targetBlock = '';
    if (tab === 'preview' && previewTarget) {
      targetBlock = `\n\nTARGETED CANVAS ELEMENT (modify ONLY this selected element and its direct styling/behavior, leaving all surrounding layout, scripts, and content intact):\n- Selector: \`${previewTarget.selector}\`${
        previewTarget.textSnippet ? `\n- Visible text: "${previewTarget.textSnippet}"` : ''
      }\n- Element markup:\n\`\`\`html\n${previewTarget.outerHtml}\n\`\`\``;
    } else if (tab === 'edit' && codeSelection) {
      targetBlock = `\n\nTARGETED CODE SELECTION (modify ONLY lines ${codeSelection.startLine}–${codeSelection.endLine} below cleanly, preserving everything outside that section):\n\`\`\`${langTag}\n${codeSelection.snippet}\n\`\`\``;
    }
    onRefineArtifact(
      `Update the "${artifact.title}" (${langTag}) Canvas artifact with this instruction: ${instruction.trim()}${targetBlock}\n\nReturn the complete updated \`\`\`${langTag}\`\`\` block.\n\nCurrent code:\n\`\`\`${langTag}\n${content.slice(0, 14000)}\n\`\`\``,
    );
    setRefineInput('');
    setPreviewTarget(null);
    setCodeSelection(null);
    iframeRef.current?.contentWindow?.postMessage({ source: 'clavion-clear-selection' }, '*');
  };

  const handleRefineSubmit = (e: FormEvent) => {
    e.preventDefault();
    triggerRefine(refineInput);
  };

  const isDirty = content !== artifact.content;

  const lineCount = useMemo(() => content.split('\n').length, [content]);

  return (
    <aside
      aria-label="Clavion Interactive Canvas"
      style={
        fullscreen
          ? undefined
          : { ['--canvas-width' as string]: `${drawerWidthPct}%` }
      }
      className={
        fullscreen
          ? 'fixed inset-0 z-50 flex flex-col bg-[var(--clavion-surface)] min-h-0'
          : 'fixed inset-0 z-40 lg:relative lg:z-auto lg:w-[var(--canvas-width)] lg:min-w-[380px] lg:max-w-[74%] flex flex-col border-l border-[var(--clavion-border)] bg-[var(--clavion-surface)] min-h-0 shrink-0'
      }
    >
      {!fullscreen && (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize Canvas pane"
          onMouseDown={handleResizeStart}
          title="Drag to resize"
          className="hidden lg:block absolute left-[-4px] top-0 bottom-0 w-2 z-30 cursor-col-resize group"
        >
          <div className="mx-auto h-full w-[2px] bg-transparent group-hover:bg-[var(--clavion-accent)]/60 transition-colors" />
        </div>
      )}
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
            onClick={() => setFullscreen((prev) => !prev)}
            className="hidden sm:inline-flex p-1.5 rounded-lg text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)] cursor-pointer"
            aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen preview'}
            title={fullscreen ? 'Exit fullscreen (Esc)' : 'Expand fullscreen'}
          >
            {fullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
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
      <div className="shrink-0 px-3 sm:px-4 py-2 border-b border-[var(--clavion-border)] bg-[var(--clavion-rail)] flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-1 shrink-0">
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

          {(versions.length > 1 || isDirty) && (
            <button
              type="button"
              onClick={() => setTab('diff')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                tab === 'diff'
                  ? 'bg-[var(--clavion-surface)] text-[var(--clavion-ink)] border border-[var(--clavion-border)]'
                  : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
              }`}
              title="See what changed from the previous version"
            >
              <GitCompareArrows className="w-3.5 h-3.5" />
              <span>Diff</span>
            </button>
          )}

          {versions.length > 1 && (
            <div className="ml-2 inline-flex items-center gap-1 text-[11px] text-[var(--clavion-ink-subtle)]">
              <History className="w-3 h-3 shrink-0" />
              <select
                value={activeVersionIdx}
                onChange={(e) => {
                  const idx = Number(e.target.value);
                  const snap = versions[idx];
                  if (snap) {
                    setActiveVersionIdx(idx);
                    setContent(snap.content);
                    onChangeContent?.(snap.content);
                  }
                }}
                aria-label="Canvas version history"
                className="h-6 rounded-md border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-1.5 text-[11px] font-medium text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)] cursor-pointer"
              >
                {versions.map((v, i) => (
                  <option key={v.label + i} value={i}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
          )}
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
              <Wrench className="w-3 h-3" />
              <span>Auto-Fix Error</span>
            </button>
          )}
        </div>
      )}

      {/* Canvas Body */}
      <div className="flex-1 min-h-0 overflow-y-auto bg-[var(--clavion-bg)]">
        {tab === 'diff' ? (() => {
          const baseSnapshot =
            isDirty
              ? artifact.content
              : versions.length > 1
                ? versions[Math.max(0, activeVersionIdx - 1)].content
                : artifact.content;
          const diff = computeSimpleLineDiff(baseSnapshot, content);
          return (
            <div className="p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs px-1">
                <span className="font-medium text-[var(--clavion-ink)]">
                  Comparing {isDirty ? 'saved version' : versions[Math.max(0, activeVersionIdx - 1)]?.label || 'previous'} → current
                </span>
                <span className="tabular-nums font-mono-code text-[11px]">
                  <span className="text-emerald-600 dark:text-emerald-400">+{diff.added}</span>
                  {' / '}
                  <span className="text-rose-600 dark:text-rose-400">-{diff.removed}</span>
                </span>
              </div>
              <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] overflow-x-auto font-mono-code text-[12px] leading-relaxed">
                {diff.added === 0 && diff.removed === 0 ? (
                  <div className="p-6 text-center text-xs text-[var(--clavion-ink-muted)] font-sans">
                    No line changes yet.
                  </div>
                ) : (
                  diff.lines.map((line, i) => (
                    <div
                      key={i}
                      className={`px-3 py-0.5 whitespace-pre ${
                        line.type === 'add'
                          ? 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-300'
                          : line.type === 'del'
                            ? 'bg-rose-500/12 text-rose-800 dark:text-rose-300 line-through decoration-rose-500/50'
                            : 'text-[var(--clavion-ink-muted)]'
                      }`}
                    >
                      <span className="inline-block w-4 select-none opacity-65">
                        {line.type === 'add' ? '+' : line.type === 'del' ? '-' : ' '}
                      </span>
                      {line.text || ' '}
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })() : tab === 'edit' ? (
          <div className="h-full p-4 flex flex-col gap-2">
            <textarea
              ref={textareaRef}
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                onChangeContent?.(e.target.value);
              }}
              onSelect={captureTextareaSelection}
              onMouseUp={captureTextareaSelection}
              onKeyUp={captureTextareaSelection}
              spellCheck={false}
              aria-label="Canvas editor"
              className="flex-1 w-full min-h-[360px] rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 text-[13px] leading-relaxed font-mono-code text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)] resize-none"
            />
            <div className="flex items-center justify-between text-[11px] text-[var(--clavion-ink-subtle)] tabular-nums px-1">
              <span>{lineCount} lines · {content.length.toLocaleString()} chars</span>
              <span>{isDirty ? 'Unsaved local edit' : 'In sync'}</span>
            </div>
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
                ref={iframeRef}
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
              placeholder={
                tab === 'preview' && previewTarget
                  ? `Edit selected ${previewTarget.selector.split(' > ').pop() || 'element'}…`
                  : tab === 'edit' && codeSelection
                    ? `Edit lines ${codeSelection.startLine}–${codeSelection.endLine}…`
                    : 'Ask Clavion to refine this Canvas…'
              }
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
