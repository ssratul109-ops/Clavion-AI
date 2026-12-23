import {
  AlertTriangle,
  ArrowUp,
  BookmarkPlus,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  GitCompareArrows,
  History,
  Maximize2,
  MessageSquare,
  Monitor,
  MousePointerClick,
  PenTool,
  Plus,
  Redo2,
  RotateCcw,
  Smartphone,
  Tablet,
  Undo2,
  Wrench,
  X,
} from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type {
  ArtifactItem,
  ArtifactKind,
  ArtifactTabItem,
  CanvasContextPayload,
} from '../types/clavion';
import {
  normalizeArtifactTabs,
  splitMarkdownByActiveMarker,
  stripStreamingMarkers,
} from '../lib/liveDocUtils';
import { buildHtmlPreviewDoc, CodeSandboxPanel } from './CodeSandbox';

const LazyMarkdownRenderer = lazy(() =>
  import('./MarkdownRenderer').then((mod) => ({ default: mod.MarkdownRenderer })),
);

import { SvgDesignEditor } from './SvgDesignEditor';

type ViewportMode = 'desktop' | 'tablet' | 'mobile';
type CanvasTab = 'preview' | 'design' | 'edit' | 'diff';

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
  onChangeArtifact?: (updated: ArtifactItem) => void;
  onRefineArtifact?: (instruction: string, canvasContext?: CanvasContextPayload) => void;
}

const CODE_QUICK_REFINEMENTS: Array<{ label: string; prompt: string }> = [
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

const DOC_QUICK_REFINEMENTS: Array<{ label: string; prompt: string }> = [
  {
    label: 'Image Prompts Tab',
    prompt: 'Create serial visual image prompts for every part/section in a new companion tab.',
  },
  {
    label: 'Stronger Hook',
    prompt: 'Make the opening hook sharper, higher-retention, and more memorable.',
  },
  {
    label: 'Voiceover Tab',
    prompt: 'Create a clean narration-only voiceover cut in a new tab.',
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

interface CanvasVersionEntry {
  label: string;
  content: string;
  note?: string;
  savedAtMs?: number;
}

function loadSavedVersions(artifactId: string, fallbackContent: string): CanvasVersionEntry[] {
  if (typeof window === 'undefined') {
    return [{ label: 'v1', content: fallbackContent, note: 'Initial', savedAtMs: Date.now() }];
  }
  try {
    const raw = window.localStorage.getItem(`clavion_canvas_versions:${artifactId}`);
    if (raw) {
      const parsed = JSON.parse(raw) as CanvasVersionEntry[];
      if (Array.isArray(parsed) && parsed.length > 0 && typeof parsed[0].content === 'string') {
        return parsed.slice(-15);
      }
    }
  } catch {
    // ignore storage errors
  }
  return [{ label: 'v1', content: fallbackContent, note: 'Initial', savedAtMs: Date.now() }];
}

function persistSavedVersions(artifactId: string, versions: CanvasVersionEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `clavion_canvas_versions:${artifactId}`,
      JSON.stringify(versions.slice(-15)),
    );
  } catch {
    // ignore quota errors
  }
}

export function ArtifactDrawer({
  artifact,
  onClose,
  onChangeContent,
  onChangeArtifact,
  onRefineArtifact,
}: ArtifactDrawerProps) {
  const initialTabs = useMemo(() => normalizeArtifactTabs(artifact), [artifact]);
  const [tabs, setTabs] = useState<ArtifactTabItem[]>(initialTabs);
  const [activeTabId, setActiveTabId] = useState<string>(
    artifact.activeTabId || initialTabs[0].id,
  );
  const [renamingTabId, setRenamingTabId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const [content, setContent] = useState(artifact.content);
  const [tab, setTab] = useState<CanvasTab>(
    artifact.kind === 'code' ? 'edit' : artifact.kind === 'svg' && !artifact.isStreaming ? 'design' : 'preview',
  );
  const [viewport, setViewport] = useState<ViewportMode>('desktop');
  const [copied, setCopied] = useState(false);
  const [checkpointSaved, setCheckpointSaved] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [refineInput, setRefineInput] = useState('');
  const [fullscreen, setFullscreen] = useState(false);
  const [drawerWidthPct, setDrawerWidthPct] = useState(48);
  const [versions, setVersions] = useState<CanvasVersionEntry[]>(() =>
    loadSavedVersions(artifact.id, stripStreamingMarkers(artifact.content)),
  );
  const [activeVersionIdx, setActiveVersionIdx] = useState(() =>
    Math.max(0, loadSavedVersions(artifact.id, stripStreamingMarkers(artifact.content)).length - 1),
  );
  const [diffBaseIdx, setDiffBaseIdx] = useState<number>(0);
  const lastArtifactIdRef = useRef(artifact.id);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const previewDocRef = useRef<HTMLDivElement | null>(null);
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
  const [previewTextSelection, setPreviewTextSelection] = useState<{
    snippet: string;
  } | null>(null);

  const activeTabObj = useMemo(
    () => tabs.find((t) => t.id === activeTabId) || tabs[0],
    [tabs, activeTabId],
  );

  const cleanArtifactContent = useMemo(
    () => stripStreamingMarkers(artifact.content),
    [artifact.content],
  );

  useEffect(() => {
    const incomingTabs = normalizeArtifactTabs(artifact);
    const incomingActiveId = artifact.activeTabId || incomingTabs[0].id;
    setTabs(incomingTabs);
    setActiveTabId(incomingActiveId);
    const activeTabContent =
      incomingTabs.find((t) => t.id === incomingActiveId)?.content ?? artifact.content;
    setContent(activeTabContent);

    if (lastArtifactIdRef.current !== artifact.id) {
      lastArtifactIdRef.current = artifact.id;
      setTab(
        artifact.kind === 'code'
          ? 'edit'
          : artifact.kind === 'svg' && !artifact.isStreaming
            ? 'design'
            : 'preview',
      );
      setPreviewError(null);
      setPreviewTarget(null);
      setCodeSelection(null);
      setPreviewTextSelection(null);
      const cleanActive = stripStreamingMarkers(activeTabContent);
      const loaded = loadSavedVersions(artifact.id, cleanActive);
      setVersions(loaded);
      setActiveVersionIdx(Math.max(0, loaded.length - 1));
      setDiffBaseIdx(Math.max(0, loaded.length - 2));
    } else if (!artifact.isStreaming) {
      const cleanActive = stripStreamingMarkers(activeTabContent);
      if (cleanActive.trim().length > 0) {
        setVersions((prev) => {
          if (prev.length > 0 && prev[prev.length - 1].content === cleanActive) {
            return prev;
          }
          const next: CanvasVersionEntry[] = [
            ...prev,
            {
              label: `v${prev.length + 1}`,
              content: cleanActive,
              note: 'Updated',
              savedAtMs: Date.now(),
            },
          ].slice(-15);
          persistSavedVersions(artifact.id, next);
          setActiveVersionIdx(next.length - 1);
          setDiffBaseIdx(Math.max(0, next.length - 2));
          return next;
        });
      }
    }
  }, [artifact]);

  const handleSaveCheckpoint = () => {
    const cleanActive = stripStreamingMarkers(content);
    if (!cleanActive.trim()) return;
    setVersions((prev) => {
      if (prev.length > 0 && prev[prev.length - 1].content === cleanActive) {
        return prev;
      }
      const next: CanvasVersionEntry[] = [
        ...prev,
        {
          label: `v${prev.length + 1}`,
          content: cleanActive,
          note: 'Checkpoint',
          savedAtMs: Date.now(),
        },
      ].slice(-15);
      persistSavedVersions(artifact.id, next);
      setActiveVersionIdx(next.length - 1);
      setDiffBaseIdx(Math.max(0, next.length - 2));
      return next;
    });
    setCheckpointSaved(true);
    window.setTimeout(() => setCheckpointSaved(false), 1600);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (renamingTabId) {
          setRenamingTabId(null);
          return;
        }
        if (previewTarget) {
          setPreviewTarget(null);
          iframeRef.current?.contentWindow?.postMessage({ source: 'clavion-clear-selection' }, '*');
          return;
        }
        if (previewTextSelection) {
          setPreviewTextSelection(null);
          window.getSelection()?.removeAllRanges();
          return;
        }
        if (fullscreen) setFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fullscreen, previewTarget, previewTextSelection, renamingTabId]);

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
    () => `${artifact.id}_${activeTabId}_${content.length}`,
    [artifact.id, activeTabId, content.length],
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

  const cleanEditableContent = useMemo(() => stripStreamingMarkers(content), [content]);

  const jsonFormatted = useMemo(() => {
    if (artifact.kind !== 'json') return null;
    try {
      return JSON.stringify(JSON.parse(cleanEditableContent), null, 2);
    } catch (err) {
      return `Invalid JSON: ${err instanceof Error ? err.message : 'parse error'}`;
    }
  }, [artifact.kind, cleanEditableContent]);

  const syncTabsAndParent = (nextTabs: ArtifactTabItem[], nextActiveId: string, nextContent: string) => {
    setTabs(nextTabs);
    setActiveTabId(nextActiveId);
    setContent(nextContent);
    if (onChangeArtifact) {
      onChangeArtifact({
        ...artifact,
        content: nextContent,
        tabs: nextTabs,
        activeTabId: nextActiveId,
      });
    } else {
      onChangeContent?.(nextContent);
    }
  };

  const handleSelectTab = (nextId: string) => {
    if (nextId === activeTabId) return;
    const savedTabs = tabs.map((t) => (t.id === activeTabId ? { ...t, content } : t));
    const target = savedTabs.find((t) => t.id === nextId);
    if (!target) return;
    setPreviewTextSelection(null);
    setCodeSelection(null);
    syncTabsAndParent(savedTabs, nextId, target.content);
  };

  const handleAddBlankTab = () => {
    if (artifact.isStreaming) return;
    const savedTabs = tabs.map((t) => (t.id === activeTabId ? { ...t, content } : t));
    const newId = `tab_${Date.now().toString(36)}`;
    const newTitle = `Tab ${savedTabs.length + 1}`;
    const blankContent = `# ${newTitle}\n\n`;
    const nextTabs: ArtifactTabItem[] = [
      ...savedTabs,
      {
        id: newId,
        title: newTitle,
        content: blankContent,
        kind: artifact.kind,
        language: artifact.language,
      },
    ];
    syncTabsAndParent(nextTabs, newId, blankContent);
    setTab('edit');
  };

  const handleRemoveTab = (tabIdToRemove: string) => {
    if (artifact.isStreaming || tabs.length <= 1) return;
    const filtered = tabs.filter((t) => t.id !== tabIdToRemove);
    const nextActive =
      activeTabId === tabIdToRemove ? filtered[Math.max(0, filtered.length - 1)] : filtered.find((t) => t.id === activeTabId) || filtered[0];
    syncTabsAndParent(filtered, nextActive.id, nextActive.content);
  };

  const commitRenameTab = (tabId: string) => {
    const clean = renameDraft.trim().slice(0, 42);
    setRenamingTabId(null);
    if (!clean) return;
    const nextTabs = tabs.map((t) => (t.id === tabId ? { ...t, title: clean } : t));
    syncTabsAndParent(nextTabs, activeTabId, content);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(cleanEditableContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownload = () => {
    const ext = getFileExtension(artifact.kind, artifact.language);
    const titleForFile =
      tabs.length > 1 && activeTabObj?.title && activeTabObj.title !== 'Tab 1'
        ? `${artifact.title}-${activeTabObj.title}`
        : artifact.title;
    const safeSlug =
      titleForFile
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48) || 'clavion-artifact';
    const mimeType =
      ext === 'svg'
        ? 'image/svg+xml;charset=utf-8'
        : ext === 'html'
          ? 'text/html;charset=utf-8'
          : ext === 'csv'
            ? 'text/csv;charset=utf-8'
            : 'text/plain;charset=utf-8';
    const blob = new Blob([cleanEditableContent], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeSlug}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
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
    const before = cleanEditableContent.slice(0, start);
    const startLine = before.split('\n').length;
    const selectedText = cleanEditableContent.slice(start, end);
    const endLine = startLine + selectedText.split('\n').length - 1;
    setCodeSelection({
      startLine,
      endLine,
      snippet: selectedText.slice(0, 2400),
    });
  };

  const capturePreviewTextSelection = () => {
    if (artifact.isStreaming) return;
    const sel = window.getSelection();
    const text = sel?.toString().trim() || '';
    if (text.length < 6) {
      return;
    }
    setPreviewTextSelection({ snippet: text.slice(0, 2200) });
  };

  const triggerRefine = (instruction: string) => {
    if (!onRefineArtifact || !instruction.trim() || artifact.isStreaming) return;
    const langTag = artifact.language || artifact.kind;
    let targetNote = '';
    if (tab === 'preview' && previewTarget) {
      targetNote = `Modify ONLY this selected DOM element and its direct styling/behavior, leaving surrounding layout, scripts, and content intact:\n- Selector: \`${previewTarget.selector}\`${
        previewTarget.textSnippet ? `\n- Visible text: "${previewTarget.textSnippet}"` : ''
      }\n- Element markup:\n\`\`\`html\n${previewTarget.outerHtml}\n\`\`\``;
    } else if (tab === 'preview' && previewTextSelection) {
      targetNote = `Modify ONLY the section or lines corresponding to this selected excerpt cleanly, preserving all unrelated parts of this tab:\n\"\"\"\n${previewTextSelection.snippet}\n\"\"\"`;
    } else if (tab === 'edit' && codeSelection) {
      targetNote = `Modify ONLY lines ${codeSelection.startLine}–${codeSelection.endLine} below cleanly, preserving everything outside that selection:\n\`\`\`${langTag}\n${codeSelection.snippet}\n\`\`\``;
    }
    const mergedTabs = tabs.map((t) =>
      t.id === activeTabId ? { ...t, content: cleanEditableContent } : t,
    );
    onRefineArtifact(instruction.trim(), {
      artifactId: artifact.id,
      title: artifact.title,
      kind: artifact.kind,
      language: artifact.language,
      content: cleanEditableContent.slice(0, 48_000),
      targetNote: targetNote || undefined,
      activeTabId,
      activeTabTitle: activeTabObj?.title || 'Tab 1',
      tabs: mergedTabs,
    });
    setRefineInput('');
    setPreviewTarget(null);
    setCodeSelection(null);
    setPreviewTextSelection(null);
    window.getSelection()?.removeAllRanges();
    iframeRef.current?.contentWindow?.postMessage({ source: 'clavion-clear-selection' }, '*');
  };

  const handleRefineSubmit = (e: FormEvent) => {
    e.preventDefault();
    triggerRefine(refineInput);
  };

  const isDirty = cleanEditableContent !== cleanArtifactContent;

  const lineCount = useMemo(
    () => cleanEditableContent.split('\n').length,
    [cleanEditableContent],
  );

  const quickActions =
    artifact.kind === 'markdown' ? DOC_QUICK_REFINEMENTS : CODE_QUICK_REFINEMENTS;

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
          <FileText className="w-4 h-4 text-[var(--clavion-accent-ink)] shrink-0" />
          <span className="text-xs font-semibold text-[var(--clavion-ink)] truncate">
            {artifact.title}
          </span>
          {artifact.isStreaming ? (
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border border-amber-500/35 bg-amber-500/12 text-amber-600 dark:text-amber-300 text-[10.5px] font-semibold shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
              <span className="truncate max-w-[140px]">
                {artifact.activeSectionLabel || 'Updating'}
              </span>
            </span>
          ) : (
            <span className="text-[11px] font-mono-code text-[var(--clavion-ink-subtle)] shrink-0">
              {tabs.length > 1 ? `${tabs.length} tabs` : artifact.language || artifact.kind}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {isDirty && !artifact.isStreaming && (
            <button
              type="button"
              onClick={() => {
                const resetTabs = tabs.map((t) =>
                  t.id === activeTabId ? { ...t, content: cleanArtifactContent } : t,
                );
                syncTabsAndParent(resetTabs, activeTabId, cleanArtifactContent);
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
            title={artifact.kind === 'svg' ? 'Download editable .svg for Canva / Figma' : 'Download file'}
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{artifact.kind === 'svg' ? 'Download SVG' : 'Download'}</span>
          </button>

          {artifact.kind === 'svg' && (
            <a
              href="https://www.canva.com"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-accent-ink)] hover:border-[var(--clavion-accent)] transition-colors"
              title="Download the .svg first, then upload it into Canva to edit every text & shape layer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Open Canva</span>
            </a>
          )}

          <button
            type="button"
            onClick={() => setFullscreen((prev) => !prev)}
            className={`hidden sm:inline-flex items-center gap-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              fullscreen
                ? 'px-2.5 py-1.5 border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)]'
                : 'p-1.5 text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)]'
            }`}
            aria-label={fullscreen ? 'Show chat' : 'Fullscreen preview'}
            title={fullscreen ? 'Return to split chat view (Esc)' : 'Expand workspace'}
          >
            {fullscreen ? (
              <>
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Show chat</span>
              </>
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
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

      {/* Multi-Tab Strip (shown cleanly on multi-tab docs or Markdown docs like Claude Docs) */}
      {(artifact.kind === 'markdown' || tabs.length > 1) && (
        <div
          role="tablist"
          aria-label="Document tabs"
          className="shrink-0 px-3 sm:px-4 h-9 border-b border-[var(--clavion-border)] bg-[var(--clavion-bg)] flex items-center gap-1 overflow-x-auto no-scrollbar"
        >
          {tabs.map((docTab) => {
            const isActive = docTab.id === activeTabId;
            const isRenaming = renamingTabId === docTab.id;
            return (
              <div
                key={docTab.id}
                className={`group/tab inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] font-medium transition-colors shrink-0 ${
                  isActive
                    ? 'bg-[var(--clavion-surface)] text-[var(--clavion-ink)] border border-[var(--clavion-border)] shadow-2xs'
                    : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)]/70'
                }`}
              >
                {isRenaming ? (
                  <input
                    type="text"
                    autoFocus
                    value={renameDraft}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    onBlur={() => commitRenameTab(docTab.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitRenameTab(docTab.id);
                      if (e.key === 'Escape') setRenamingTabId(null);
                    }}
                    className="w-24 bg-transparent text-[11.5px] font-medium text-[var(--clavion-ink)] focus:outline-none"
                  />
                ) : (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => handleSelectTab(docTab.id)}
                    onDoubleClick={() => {
                      if (!artifact.isStreaming) {
                        setRenamingTabId(docTab.id);
                        setRenameDraft(docTab.title);
                      }
                    }}
                    title="Double-click to rename tab"
                    className="truncate max-w-[140px] cursor-pointer"
                  >
                    {docTab.title}
                  </button>
                )}
                {tabs.length > 1 && !artifact.isStreaming && (
                  <button
                    type="button"
                    onClick={() => handleRemoveTab(docTab.id)}
                    aria-label={`Close ${docTab.title}`}
                    className="opacity-50 group-hover/tab:opacity-100 hover:text-[var(--clavion-error)] cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}

          {!artifact.isStreaming && (
            <button
              type="button"
              onClick={handleAddBlankTab}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11.5px] font-medium text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)] transition-colors shrink-0 cursor-pointer"
              title="Add a blank tab"
            >
              <Plus className="w-3 h-3" />
              <span>New tab</span>
            </button>
          )}
        </div>
      )}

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
          {artifact.kind === 'svg' && (
            <button
              type="button"
              data-testid="canvas-design-tab"
              onClick={() => setTab('design')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                tab === 'design'
                  ? 'bg-[var(--clavion-surface)] text-[var(--clavion-accent-ink)] border border-[var(--clavion-border)]'
                  : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
              }`}
            >
              <PenTool className="w-3.5 h-3.5" />
              <span>Design</span>
            </button>
          )}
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

          {!artifact.isStreaming && (
            <button
              type="button"
              onClick={handleSaveCheckpoint}
              title="Save a named snapshot to version history"
              className="ml-1 inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface)] transition-colors cursor-pointer"
            >
              {checkpointSaved ? (
                <>
                  <Check className="w-3 h-3 text-emerald-500" />
                  <span>Saved</span>
                </>
              ) : (
                <>
                  <BookmarkPlus className="w-3 h-3" />
                  <span className="hidden sm:inline">Save</span>
                </>
              )}
            </button>
          )}

          {versions.length > 1 && !artifact.isStreaming && (
            <div className="ml-1 inline-flex items-center gap-1 text-[11px] text-[var(--clavion-ink-subtle)]">
              <button
                type="button"
                disabled={activeVersionIdx <= 0}
                onClick={() => {
                  const idx = Math.max(0, activeVersionIdx - 1);
                  const snap = versions[idx];
                  if (snap) {
                    setActiveVersionIdx(idx);
                    const updatedTabs = tabs.map((t) =>
                      t.id === activeTabId ? { ...t, content: snap.content } : t,
                    );
                    syncTabsAndParent(updatedTabs, activeTabId, snap.content);
                  }
                }}
                aria-label="Undo to previous version"
                title="Previous version"
                className="p-1 rounded-md hover:bg-[var(--clavion-surface)] disabled:opacity-35 cursor-pointer disabled:cursor-default"
              >
                <Undo2 className="w-3 h-3" />
              </button>
              <button
                type="button"
                disabled={activeVersionIdx >= versions.length - 1}
                onClick={() => {
                  const idx = Math.min(versions.length - 1, activeVersionIdx + 1);
                  const snap = versions[idx];
                  if (snap) {
                    setActiveVersionIdx(idx);
                    const updatedTabs = tabs.map((t) =>
                      t.id === activeTabId ? { ...t, content: snap.content } : t,
                    );
                    syncTabsAndParent(updatedTabs, activeTabId, snap.content);
                  }
                }}
                aria-label="Redo to next version"
                title="Next version"
                className="p-1 rounded-md hover:bg-[var(--clavion-surface)] disabled:opacity-35 cursor-pointer disabled:cursor-default"
              >
                <Redo2 className="w-3 h-3" />
              </button>
              <History className="w-3 h-3 shrink-0 ml-0.5" />
              <select
                value={activeVersionIdx}
                onChange={(e) => {
                  const idx = Number(e.target.value);
                  const snap = versions[idx];
                  if (snap) {
                    setActiveVersionIdx(idx);
                    const updatedTabs = tabs.map((t) =>
                      t.id === activeTabId ? { ...t, content: snap.content } : t,
                    );
                    syncTabsAndParent(updatedTabs, activeTabId, snap.content);
                  }
                }}
                aria-label="Canvas version history"
                className="h-6 rounded-md border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-1.5 text-[11px] font-medium text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)] cursor-pointer"
              >
                {versions.map((v, i) => (
                  <option key={v.label + i} value={i}>
                    {v.label}{v.note ? ` · ${v.note}` : ''}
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
          const safeBaseIdx = Math.max(0, Math.min(versions.length - 1, diffBaseIdx));
          const baseSnapshot =
            isDirty
              ? cleanArtifactContent
              : versions.length > 1
                ? versions[safeBaseIdx]?.content ?? cleanArtifactContent
                : cleanArtifactContent;
          const diff = computeSimpleLineDiff(
            stripStreamingMarkers(baseSnapshot),
            cleanEditableContent,
          );
          return (
            <div className="p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-1">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-[var(--clavion-ink)]">Compare:</span>
                  {versions.length > 1 ? (
                    <select
                      value={safeBaseIdx}
                      onChange={(e) => setDiffBaseIdx(Number(e.target.value))}
                      className="h-6 rounded-md border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-1.5 text-[11px] font-medium text-[var(--clavion-ink)]"
                    >
                      {versions.map((v, idx) => (
                        <option key={`diff-${v.label}-${idx}`} value={idx}>
                          {v.label}{v.note ? ` (${v.note})` : ''}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span>saved version</span>
                  )}
                  <span className="text-[var(--clavion-ink-subtle)]">→ current</span>
                </div>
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
              value={cleanEditableContent}
              readOnly={Boolean(artifact.isStreaming)}
              onChange={(e) => {
                const updatedText = e.target.value;
                const nextTabs = tabs.map((t) =>
                  t.id === activeTabId ? { ...t, content: updatedText } : t,
                );
                syncTabsAndParent(nextTabs, activeTabId, updatedText);
              }}
              onSelect={captureTextareaSelection}
              onMouseUp={captureTextareaSelection}
              onKeyUp={captureTextareaSelection}
              spellCheck={false}
              aria-label="Canvas editor"
              className="flex-1 w-full min-h-[360px] rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 text-[13px] leading-relaxed font-mono-code text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)] resize-none"
            />
            <div className="flex items-center justify-between text-[11px] text-[var(--clavion-ink-subtle)] tabular-nums px-1">
              <span>{lineCount} lines · {cleanEditableContent.length.toLocaleString()} chars</span>
              <span>
                {artifact.isStreaming
                  ? 'Streaming live…'
                  : isDirty
                    ? 'Edited locally'
                    : 'In sync'}
              </span>
            </div>
          </div>
        ) : tab === 'design' && artifact.kind === 'svg' ? (
          <SvgDesignEditor
            svgCode={cleanEditableContent}
            title={artifact.title}
            onChange={(updatedSvg) => {
              const nextTabs = tabs.map((t) =>
                t.id === activeTabId ? { ...t, content: updatedSvg } : t,
              );
              syncTabsAndParent(nextTabs, activeTabId, updatedSvg);
            }}
          />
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
                srcDoc={buildHtmlPreviewDoc(cleanEditableContent, artifact.kind === 'svg', previewId)}
                className="w-full h-full min-h-[420px] border-0 bg-white"
              />
            </div>
          </div>
        ) : artifact.kind === 'js' || artifact.kind === 'csv' ? (
          <div className="p-4">
            <div className="rounded-xl border border-[var(--clavion-border)] overflow-hidden">
              <CodeSandboxPanel kind={artifact.kind} code={cleanEditableContent} onClose={onClose} />
            </div>
          </div>
        ) : artifact.kind === 'json' ? (
          <pre className="p-4 text-[13px] leading-relaxed font-mono-code text-[var(--clavion-ink)] overflow-x-auto whitespace-pre-wrap">
            {jsonFormatted}
          </pre>
        ) : (
          <div
            ref={previewDocRef}
            onMouseUp={capturePreviewTextSelection}
            onKeyUp={capturePreviewTextSelection}
            className="p-5 sm:p-7 max-w-3xl mx-auto"
          >
            <Suspense
              fallback={
                <div className="text-xs text-[var(--clavion-ink-muted)]">Rendering document…</div>
              }
            >
              {(() => {
                const segments = splitMarkdownByActiveMarker(content);
                if (segments.length === 0) {
                  return <LazyMarkdownRenderer content={cleanEditableContent} />;
                }
                const hasBadge = segments.some((seg) => seg.type === 'update_badge');
                if (!hasBadge) {
                  return <LazyMarkdownRenderer content={cleanEditableContent} />;
                }
                return (
                  <div className="space-y-4">
                    {segments.map((seg, idx) =>
                      seg.type === 'update_badge' ? (
                        <div
                          key={`badge-${idx}`}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-amber-500/35 bg-amber-500/12 text-amber-600 dark:text-amber-300 text-[11px] font-semibold"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                          <span>Update</span>
                          <span className="font-normal opacity-80">· {seg.label}</span>
                        </div>
                      ) : (
                        <LazyMarkdownRenderer key={`md-${idx}`} content={seg.text} />
                      ),
                    )}
                  </div>
                );
              })()}
            </Suspense>
          </div>
        )}
      </div>

      {/* Bottom Interactive Refinement Bar */}
      {onRefineArtifact && (
        <div className="shrink-0 border-t border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-3.5 py-2.5 space-y-2">
          {tab === 'preview' && previewTarget && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-[var(--clavion-accent)]/40 bg-[var(--clavion-accent-soft)] text-[11px] text-[var(--clavion-ink)]">
              <span className="inline-flex items-center gap-1.5 min-w-0 truncate font-medium">
                <MousePointerClick className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)] shrink-0" />
                <span className="truncate">
                  Selected: {previewTarget.textSnippet ? `"${previewTarget.textSnippet.slice(0, 48)}"` : previewTarget.selector}
                </span>
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => triggerRefine('Make this selected element bigger, clearer, and more prominent.')}
                  className="px-2 py-0.5 rounded bg-[var(--clavion-surface)] border border-[var(--clavion-border)] text-[10.5px] font-medium hover:border-[var(--clavion-accent)] cursor-pointer"
                >
                  Bigger
                </button>
                <button
                  type="button"
                  onClick={() => triggerRefine('Rewrite this selected element to be shorter and punchier.')}
                  className="px-2 py-0.5 rounded bg-[var(--clavion-surface)] border border-[var(--clavion-border)] text-[10.5px] font-medium hover:border-[var(--clavion-accent)] cursor-pointer"
                >
                  Shorten
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewTarget(null);
                    iframeRef.current?.contentWindow?.postMessage({ source: 'clavion-clear-selection' }, '*');
                  }}
                  aria-label="Clear selected element"
                  className="text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] p-0.5 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}

          {tab === 'preview' && previewTextSelection && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-[var(--clavion-accent)]/35 bg-[var(--clavion-accent-soft)] text-[11px] text-[var(--clavion-ink)]">
              <span className="truncate">
                Selected: &ldquo;{previewTextSelection.snippet.slice(0, 60)}
                {previewTextSelection.snippet.length > 60 ? '…' : ''}&rdquo;
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => triggerRefine('Polish and sharpen this selected passage while keeping its meaning.')}
                  className="px-2 py-0.5 rounded bg-[var(--clavion-surface)] border border-[var(--clavion-border)] text-[10.5px] font-medium hover:border-[var(--clavion-accent)] cursor-pointer"
                >
                  Rewrite
                </button>
                <button
                  type="button"
                  onClick={() => triggerRefine('Make this selected passage much shorter and clearer.')}
                  className="px-2 py-0.5 rounded bg-[var(--clavion-surface)] border border-[var(--clavion-border)] text-[10.5px] font-medium hover:border-[var(--clavion-accent)] cursor-pointer"
                >
                  Shorten
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewTextSelection(null);
                    window.getSelection()?.removeAllRanges();
                  }}
                  aria-label="Clear selected excerpt"
                  className="text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] p-0.5 shrink-0 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {quickActions.map((item) => (
              <button
                key={item.label}
                type="button"
                disabled={Boolean(artifact.isStreaming)}
                onClick={() => triggerRefine(item.prompt)}
                className="px-2.5 py-1 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] disabled:opacity-45 text-[11px] font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-default"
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
                  : tab === 'preview' && previewTextSelection
                    ? 'Ask Clavion about the selected text…'
                    : tab === 'edit' && codeSelection
                      ? `Edit lines ${codeSelection.startLine}–${codeSelection.endLine}…`
                      : artifact.kind === 'markdown'
                        ? 'Ask Clavion to edit this tab or add a new tab…'
                        : 'Ask Clavion to refine this Canvas…'
              }
              aria-label="Refine canvas instruction"
              className="flex-1 min-w-0 h-9 px-3 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-xs text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
            />
            <button
              type="submit"
              disabled={!refineInput.trim() || Boolean(artifact.isStreaming)}
              aria-label="Apply canvas update"
              className="h-9 px-3 inline-flex items-center gap-1 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] disabled:bg-[var(--clavion-surface-subtle)] text-[var(--clavion-accent-contrast)] disabled:text-[var(--clavion-ink-subtle)] text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-default"
            >
              <ArrowUp className="w-3.5 h-3.5" />
              <span>{artifact.isStreaming ? 'Writing…' : 'Update'}</span>
            </button>
          </form>
        </div>
      )}
    </aside>
  );
}
