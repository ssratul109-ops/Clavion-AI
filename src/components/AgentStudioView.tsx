import {
  AlertTriangle,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileCode2,
  FileText,
  FolderPlus,
  Loader2,
  Maximize2,
  Minimize2,
  Monitor,
  Paperclip,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Smartphone,
  Square,
  Tablet,
  Terminal,
  Trash2,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent as ReactClipboardEvent,
  type DragEvent as ReactDragEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  AGENT_FILE_ACCEPT,
  AGENT_MAX_ATTACHMENTS,
  formatAttachmentSize,
  readAgentFiles,
  sanitizeStudioAssetPath,
  toAttachmentMetaList,
} from '../lib/agentAttachments';
import type { AttachmentPayload } from '../types/clavion';
import {
  composePreviewHtml,
  createEmptyProject,
  deleteStudioFile,
  exportProjectAsZip,
  loadStudioProjectAssets,
  loadStudioProjects,
  normalizeStudioPath,
  saveStudioProjectAssets,
  saveStudioProjects,
  upsertStudioFile,
  type StudioCitation,
  type StudioConsoleEntry,
  type StudioFactoryCheck,
  type StudioFactoryReview,
  type StudioMessage,
  type StudioPlanStep,
  type StudioProject,
  type StudioToolTrace,
} from '../lib/agentStudioFs';
import { MarkdownRenderer } from './MarkdownRenderer';

type WorkbenchTab = 'preview' | 'code' | 'console';
type ViewportSize = 'desktop' | 'tablet' | 'mobile';
type MobilePane = 'chat' | 'preview' | 'code' | 'console';

interface AttachedPreviewContext {
  kind: 'error' | 'element';
  label: string;
  detail: string;
}

interface AgentStudioViewProps {
  onQueueBackgroundTask?: (objective: string) => void;
  canQueueTask?: boolean;
}

const STUDIO_STARTERS = [
  {
    title: 'SaaS analytics dashboard',
    detail: 'Interactive revenue charts, KPI summary cards, searchable table, and dark mode.',
    prompt:
      'Build a polished SaaS analytics dashboard web app using index.html, styles.css, and app.js with realistic metrics, an interactive Chart.js revenue trend chart, date-range filter buttons, a searchable customer transactions table with status sorting, and a crisp Light/Dark mode toggle.',
  },
  {
    title: 'Expense tracker & budgeter',
    detail: 'Add, filter, and categorize expenses with live totals, CSV export, and persistence.',
    prompt:
      'Build a sleek personal expense tracker app (index.html, styles.css, app.js) with add/edit/delete transactions, category budget bars, monthly Chart.js breakdown, search & filter, CSV export button, and localStorage persistence.',
  },
  {
    title: 'Focus Pomodoro studio',
    detail: 'Circular countdown timer, session log, customizable intervals, and gentle chime.',
    prompt:
      'Build a calm minimalist Pomodoro focus studio (index.html, styles.css, app.js) featuring a smooth SVG circular timer, Focus / Short Break / Long Break modes, task checklist with completion tracking, Web Audio completion chime, and localStorage session history.',
  },
  {
    title: '3D solar system explorer',
    detail: 'Interactive Three.js orbital simulation with planet info panel and speed control.',
    prompt:
      'Build an interactive 3D Solar System explorer (index.html, styles.css, app.js) using Three.js ES module imports ("three" and "three/addons/controls/OrbitControls.js") with orbiting planets, subtle starfield, pause/play and orbit speed controls, and a clean click-to-inspect planet info drawer.',
  },
];

function extractHost(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return rawUrl;
  }
}

export function AgentStudioView({
  onQueueBackgroundTask,
  canQueueTask = false,
}: AgentStudioViewProps) {
  const [projects, setProjects] = useState<StudioProject[]>(() => loadStudioProjects());
  const [activeProjectId, setActiveProjectId] = useState<string>(() => {
    const initial = loadStudioProjects();
    return initial[0]?.id || '';
  });
  const [projectMenuOpen, setProjectMenuOpen] = useState(false);
  const [renamingProject, setRenamingProject] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteProjectId, setConfirmDeleteProjectId] = useState<string | null>(null);

  // Split pane & workbench state
  const [splitPercent, setSplitPercent] = useState(43);
  const [workbenchTab, setWorkbenchTab] = useState<WorkbenchTab>('preview');
  const [mobilePane, setMobilePane] = useState<MobilePane>('chat');
  const [viewport, setViewport] = useState<ViewportSize>('desktop');
  const [previewExpanded, setPreviewExpanded] = useState(false);
  const [previewRevision, setPreviewRevision] = useState(0);

  // Code editor state
  const [selectedFilePath, setSelectedFilePath] = useState<string | null>(null);
  const [editorDraft, setEditorDraft] = useState('');
  const [editorDirty, setEditorDirty] = useState(false);
  const [newFileOpen, setNewFileOpen] = useState(false);
  const [newFileDraft, setNewFileDraft] = useState('');
  const [copiedFile, setCopiedFile] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  // Live preview console & attached context
  const [consoleLogs, setConsoleLogs] = useState<StudioConsoleEntry[]>([]);
  const [lastPreviewError, setLastPreviewError] = useState<string | null>(null);
  const [attachedCtx, setAttachedCtx] = useState<AttachedPreviewContext | null>(null);
  const [exportingZip, setExportingZip] = useState(false);

  // Chat composer, attachments & streaming
  const [promptDraft, setPromptDraft] = useState('');
  const [attachedFiles, setAttachedFiles] = useState<AttachmentPayload[]>([]);
  const [attachError, setAttachError] = useState<string | null>(null);
  const [projectAssets, setProjectAssets] = useState<Record<string, Record<string, string>>>({});
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [running, setRunning] = useState(false);
  const [liveStatus, setLiveStatus] = useState<string>('');
  const [softwareFactoryEnabled, setSoftwareFactoryEnabled] = useState(true);
  const [collapsedPlans, setCollapsedPlans] = useState<Record<string, boolean>>({});
  const [collapsedReviews, setCollapsedReviews] = useState<Record<string, boolean>>({});
  const abortRef = useRef<AbortController | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragDepthRef = useRef(0);
  const draggingSplitRef = useRef(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const activeProject = useMemo(() => {
    return projects.find((p) => p.id === activeProjectId) || projects[0];
  }, [projects, activeProjectId]);

  const previewId = activeProject?.id || 'studio';

  // Persist projects to localStorage safely
  useEffect(() => {
    saveStudioProjects(projects);
  }, [projects]);

  // Load persisted image assets for the active project from IndexedDB
  useEffect(() => {
    if (!activeProjectId) return;
    let cancelled = false;
    void loadStudioProjectAssets(activeProjectId).then((loaded) => {
      if (cancelled || Object.keys(loaded).length === 0) return;
      setProjectAssets((prev) => ({
        ...prev,
        [activeProjectId]: {
          ...loaded,
          ...(prev[activeProjectId] || {}),
        },
      }));
    });
    return () => {
      cancelled = true;
    };
  }, [activeProjectId]);

  // Keep selectedFilePath valid when files change or project switches
  useEffect(() => {
    if (!activeProject) return;
    if (activeProject.files.length === 0) {
      setSelectedFilePath(null);
      setEditorDraft('');
      setEditorDirty(false);
      return;
    }
    const stillExists =
      selectedFilePath && activeProject.files.some((f) => f.path === selectedFilePath);
    if (!stillExists) {
      const preferred =
        activeProject.files.find((f) => f.path === 'index.html') || activeProject.files[0];
      setSelectedFilePath(preferred.path);
      setEditorDraft(preferred.content);
      setEditorDirty(false);
    }
  }, [activeProject, selectedFilePath]);

  // Sync editor content when user switches selected file or agent updates the open file
  useEffect(() => {
    if (!activeProject || !selectedFilePath || editorDirty) return;
    const match = activeProject.files.find((f) => f.path === selectedFilePath);
    if (match && match.content !== editorDraft) {
      setEditorDraft(match.content);
    }
  }, [activeProject, selectedFilePath, editorDirty, editorDraft]);

  // Listen to preview iframe runtime errors, console logs, and Alt/Right-click element selections
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const data = e.data as Record<string, unknown> | null;
      if (!data || typeof data !== 'object') return;
      if (data.previewId !== previewId) return;

      if (data.source === 'clavion-preview-error') {
        const msg = String(data.message || 'Runtime error');
        setLastPreviewError(msg);
        setConsoleLogs((prev) => [
          ...prev.slice(-149),
          {
            id: `err_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            level: 'error',
            message: msg,
            timestampMs: Date.now(),
          },
        ]);
      } else if (data.source === 'clavion-studio-console') {
        const lvl =
          data.level === 'error' ? 'error' : data.level === 'warn' ? 'warn' : 'log';
        const msg = String(data.message || '');
        if (lvl === 'error') setLastPreviewError(msg);
        setConsoleLogs((prev) => [
          ...prev.slice(-149),
          {
            id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            level: lvl,
            message: msg,
            timestampMs: Date.now(),
          },
        ]);
      } else if (data.source === 'clavion-preview-select') {
        if (data.cleared) {
          setAttachedCtx((prev) => (prev?.kind === 'element' ? null : prev));
          return;
        }
        const selector = String(data.selector || 'element');
        const snippet = String(data.textSnippet || '').trim();
        const outerHtml = String(data.outerHtml || '').slice(0, 1200);
        setAttachedCtx({
          kind: 'element',
          label: `Selected ${selector}${snippet ? ` — "${snippet.slice(0, 40)}"` : ''}`,
          detail: `Selector: ${selector}\nHTML:\n${outerHtml}`,
        });
        setMobilePane('chat');
        window.setTimeout(() => textareaRef.current?.focus(), 60);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [previewId]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeProject?.messages.length, running]);

  // Drag split-pane resizer
  const handleSplitPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    draggingSplitRef.current = true;
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
  };

  const handleSplitPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingSplitRef.current || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const pct = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
    setSplitPercent(Math.max(28, Math.min(64, pct)));
  };

  const handleSplitPointerUp = () => {
    draggingSplitRef.current = false;
  };

  const updateProjectById = useCallback(
    (projectId: string, updater: (prev: StudioProject) => StudioProject) => {
      setProjects((prev) =>
        prev.map((p) => (p.id === projectId ? updater(p) : p)),
      );
    },
    [],
  );

  const previewHtml = useMemo(() => {
    if (!activeProject || activeProject.files.length === 0) return '';
    return composePreviewHtml(activeProject.files, previewId, projectAssets[activeProject.id] || {});
  }, [activeProject, previewId, projectAssets]);

  const errorCount = useMemo(
    () => consoleLogs.filter((l) => l.level === 'error').length,
    [consoleLogs],
  );

  const activeFile = useMemo(() => {
    if (!activeProject || !selectedFilePath) return null;
    return activeProject.files.find((f) => f.path === selectedFilePath) || null;
  }, [activeProject, selectedFilePath]);

  const openFileInEditor = (path: string) => {
    if (!activeProject) return;
    const found = activeProject.files.find((f) => f.path === path);
    if (!found) return;
    setSelectedFilePath(found.path);
    setEditorDraft(found.content);
    setEditorDirty(false);
    setWorkbenchTab('code');
    setMobilePane('code');
  };

  const handleSaveEditor = () => {
    if (!activeProject || !selectedFilePath) return;
    const updated = upsertStudioFile(activeProject.files, selectedFilePath, editorDraft);
    if (!updated) return;
    updateProjectById(activeProject.id, (p) => ({
      ...p,
      files: updated.files,
      updatedAtMs: Date.now(),
    }));
    setEditorDirty(false);
    setLastPreviewError(null);
    setPreviewRevision((r) => r + 1);
  };

  const handleCreateFile = () => {
    if (!activeProject) return;
    const normalized = normalizeStudioPath(newFileDraft);
    if (!normalized) return;
    const updated = upsertStudioFile(activeProject.files, normalized, '');
    if (!updated) return;
    updateProjectById(activeProject.id, (p) => ({
      ...p,
      files: updated.files,
      updatedAtMs: Date.now(),
    }));
    setSelectedFilePath(updated.path);
    setEditorDraft('');
    setEditorDirty(false);
    setNewFileDraft('');
    setNewFileOpen(false);
  };

  const handleDeleteFile = (path: string) => {
    if (!activeProject) return;
    const remaining = deleteStudioFile(activeProject.files, path);
    updateProjectById(activeProject.id, (p) => ({
      ...p,
      files: remaining,
      updatedAtMs: Date.now(),
    }));
    if (selectedFilePath === path) {
      setSelectedFilePath(remaining[0]?.path || null);
      setEditorDraft(remaining[0]?.content || '');
      setEditorDirty(false);
    }
    setPreviewRevision((r) => r + 1);
  };

  const handleNewProject = () => {
    abortRef.current?.abort();
    setRunning(false);
    const created = createEmptyProject(`Project ${projects.length + 1}`);
    setProjects((prev) => [created, ...prev]);
    setActiveProjectId(created.id);
    setSelectedFilePath(null);
    setEditorDraft('');
    setEditorDirty(false);
    setConsoleLogs([]);
    setLastPreviewError(null);
    setAttachedCtx(null);
    setProjectMenuOpen(false);
    setMobilePane('chat');
  };

  const handleDeleteProject = (id: string) => {
    const next = projects.filter((p) => p.id !== id);
    if (next.length === 0) {
      const fresh = createEmptyProject('My First Project');
      setProjects([fresh]);
      setActiveProjectId(fresh.id);
    } else {
      setProjects(next);
      if (activeProjectId === id) setActiveProjectId(next[0].id);
    }
    setConfirmDeleteProjectId(null);
    setProjectMenuOpen(false);
    setConsoleLogs([]);
    setLastPreviewError(null);
  };

  const handleDownloadZip = async () => {
    if (!activeProject || activeProject.files.length === 0 || exportingZip) return;
    setExportingZip(true);
    try {
      await exportProjectAsZip(activeProject, projectAssets[activeProject.id] || {});
    } finally {
      setExportingZip(false);
    }
  };

  const handleDownloadSingleFile = () => {
    if (!activeFile) return;
    const blob = new Blob([editorDirty ? editorDraft : activeFile.content], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFile.path.split('/').pop() || 'file.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleCopyText = async (key: string, text: string, isFile = false) => {
    try {
      await navigator.clipboard.writeText(text);
      if (isFile) {
        setCopiedFile(true);
        window.setTimeout(() => setCopiedFile(false), 1600);
      } else {
        setCopiedMsgId(key);
        window.setTimeout(() => setCopiedMsgId((curr) => (curr === key ? null : curr)), 1600);
      }
    } catch {
      // Clipboard unavailable
    }
  };

  const handleAddFiles = useCallback(
    async (fileList: File[] | FileList | null) => {
      if (!fileList || fileList.length === 0) return;
      const currentBytes = attachedFiles.reduce((sum, f) => sum + (f.size || 0), 0);
      const { added, errors } = await readAgentFiles(fileList, attachedFiles.length, currentBytes);
      if (added.length > 0) {
        setAttachedFiles((prev) => [...prev, ...added]);
      }
      setAttachError(errors.length > 0 ? errors.join(' ') : null);
    },
    [attachedFiles],
  );

  const handleRemoveAttachment = useCallback((idx: number) => {
    setAttachedFiles((prev) => prev.filter((_, i) => i !== idx));
    setAttachError(null);
  }, []);

  const handlePaste = useCallback(
    (e: ReactClipboardEvent<HTMLTextAreaElement>) => {
      const files = Array.from(e.clipboardData?.files || []);
      if (files.length > 0) {
        e.preventDefault();
        void handleAddFiles(files);
      }
    },
    [handleAddFiles],
  );

  const handleDragEnter = useCallback((e: ReactDragEvent<HTMLElement>) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    setIsDraggingFile(true);
  }, []);

  const handleDragOver = useCallback((e: ReactDragEvent<HTMLElement>) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  }, []);

  const handleDragLeave = useCallback((e: ReactDragEvent<HTMLElement>) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setIsDraggingFile(false);
  }, []);

  const handleDrop = useCallback(
    (e: ReactDragEvent<HTMLElement>) => {
      if (!e.dataTransfer?.files || e.dataTransfer.files.length === 0) return;
      e.preventDefault();
      dragDepthRef.current = 0;
      setIsDraggingFile(false);
      void handleAddFiles(e.dataTransfer.files);
    },
    [handleAddFiles],
  );

  const runAgent = async (overridePrompt?: string, overrideContext?: AttachedPreviewContext | null) => {
    if (!activeProject || running) return;
    const rawPrompt = (overridePrompt ?? promptDraft).trim();
    const attachmentsToSend = overridePrompt !== undefined ? [] : attachedFiles;
    if (!rawPrompt && attachmentsToSend.length === 0) return;

    const prompt = rawPrompt || 'Analyze the attached file(s) and help me with them.';
    const projectId = activeProject.id;
    const ctxToSend = overrideContext !== undefined ? overrideContext : attachedCtx;
    setPromptDraft('');
    setAttachedCtx(null);
    if (overridePrompt === undefined) {
      setAttachedFiles([]);
      setAttachError(null);
    }
    setLastPreviewError(null);
    if (textareaRef.current) textareaRef.current.style.height = 'auto';

    // Auto-title empty untitled projects from first prompt or filename
    const shouldRetitle =
      activeProject.messages.length === 0 &&
      /^(My First Project|Untitled Project|Project \d+)$/i.test(activeProject.name);
    const titleSeed = rawPrompt || attachmentsToSend[0]?.name || 'Attached files';
    const derivedName = shouldRetitle
      ? titleSeed.replace(/\s+/g, ' ').slice(0, 42) + (titleSeed.length > 42 ? '…' : '')
      : activeProject.name;

    const userMsg: StudioMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: rawPrompt || (attachmentsToSend.length > 0 ? '' : prompt),
      attachments:
        attachmentsToSend.length > 0 ? toAttachmentMetaList(attachmentsToSend) : undefined,
      createdAtMs: Date.now(),
    };
    const assistantId = `a_${Date.now() + 1}`;
    const assistantMsg: StudioMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      plan: [],
      toolCalls: [],
      citations: [],
      factoryReviews: [],
      activeFactoryRole: softwareFactoryEnabled ? 'builder' : undefined,
      createdAtMs: Date.now(),
    };

    const historyPayload = activeProject.messages
      .filter((m) => m.content.trim())
      .slice(-10)
      .map((m) => ({ role: m.role, content: m.content }));

    const filesSnapshot = activeProject.files.map((f) => ({
      path: f.path,
      content: f.content,
    }));

    const existingMounted = projectAssets[projectId] || {};
    const mountedMap: Record<string, string> = { ...existingMounted };
    const usedAssetSet = new Set(Object.keys(mountedMap).map((k) => k.toLowerCase()));
    let mountedNewAssets = false;

    const attachmentsPayload = attachmentsToSend.map(
      ({ name, mimeType, size, dataBase64, textContent }) => {
        let assetPath: string | undefined;
        if (dataBase64 && mimeType.startsWith('image/')) {
          assetPath = sanitizeStudioAssetPath(name, usedAssetSet);
          mountedMap[assetPath] = `data:${mimeType};base64,${dataBase64}`;
          mountedNewAssets = true;
        }
        return {
          name,
          assetPath,
          mimeType,
          size,
          dataBase64,
          textContent,
        };
      },
    );

    if (mountedNewAssets) {
      setProjectAssets((prev) => ({
        ...prev,
        [projectId]: mountedMap,
      }));
      void saveStudioProjectAssets(projectId, mountedMap);
    }

    updateProjectById(projectId, (p) => ({
      ...p,
      name: derivedName,
      messages: [...p.messages, userMsg, assistantMsg],
      updatedAtMs: Date.now(),
    }));

    setRunning(true);
    setLiveStatus('Planning your build…');
    const controller = new AbortController();
    abortRef.current = controller;

    let wroteAnyFile = false;
    let gotOutputOrError = false;

    const processSseChunk = (chunk: string) => {
      const line = chunk.trim();
      if (!line.startsWith('data:')) return;
      const rawJson = line.slice(5).trim();
      if (!rawJson || rawJson === '[DONE]') return;
      let ev: Record<string, unknown>;
      try {
        ev = JSON.parse(rawJson) as Record<string, unknown>;
      } catch {
        return;
      }

      if (ev.type === 'plan' && Array.isArray(ev.steps)) {
        const steps = ev.steps as StudioPlanStep[];
        updateProjectById(projectId, (p) => ({
          ...p,
          messages: p.messages.map((m) =>
            m.id === assistantId ? { ...m, plan: steps } : m,
          ),
        }));
      } else if (ev.type === 'status' && typeof ev.text === 'string' && ev.text.trim()) {
        setLiveStatus(ev.text.trim());
      } else if (ev.type === 'factory_phase') {
        const role = ev.role === 'verifier' ? 'verifier' : 'builder';
        const status =
          ev.status === 'approved'
            ? 'approved'
            : ev.status === 'issues_found'
              ? 'issues_found'
              : 'running';
        const roundNum = typeof ev.round === 'number' ? ev.round : 1;
        const summary = typeof ev.summary === 'string' ? ev.summary : '';
        const model = typeof ev.model === 'string' ? ev.model : undefined;
        const checks = Array.isArray(ev.checks) ? (ev.checks as StudioFactoryCheck[]) : [];

        if (summary) setLiveStatus(summary);
        gotOutputOrError = true;

        updateProjectById(projectId, (p) => ({
          ...p,
          messages: p.messages.map((m) => {
            if (m.id !== assistantId) return m;
            if (role !== 'verifier') {
              return { ...m, activeFactoryRole: role };
            }
            const nextReview: StudioFactoryReview = {
              round: roundNum,
              role,
              status,
              summary,
              model,
              checks,
            };
            const existing = m.factoryReviews || [];
            const idx = existing.findIndex((r) => r.round === roundNum && r.role === 'verifier');
            const updatedReviews =
              idx >= 0
                ? existing.map((r, i) => (i === idx ? nextReview : r))
                : [...existing, nextReview];
            return {
              ...m,
              activeFactoryRole: role,
              factoryReviews: updatedReviews,
            };
          }),
        }));
      } else if (ev.type === 'tool_start') {
        const toolName = String(ev.name || 'tool');
        const toolSummary = String(ev.summary || '');
        setLiveStatus(toolSummary ? `${toolName} · ${toolSummary}` : toolName);
        const trace: StudioToolTrace = {
          id: String(ev.id || `tc_${Date.now()}`),
          name: toolName,
          summary: toolSummary,
          filePath: typeof ev.filePath === 'string' ? ev.filePath : undefined,
          status: 'running',
        };
        updateProjectById(projectId, (p) => ({
          ...p,
          messages: p.messages.map((m) =>
            m.id === assistantId
              ? { ...m, toolCalls: [...(m.toolCalls || []), trace] }
              : m,
          ),
        }));
      } else if (ev.type === 'tool_end') {
        const id = String(ev.id || '');
        const status = ev.status === 'error' ? 'error' : 'done';
        const summary = String(ev.summary || '');
        updateProjectById(projectId, (p) => ({
          ...p,
          messages: p.messages.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  toolCalls: (m.toolCalls || []).map((tc) =>
                    tc.id === id
                      ? {
                          ...tc,
                          status,
                          summary: summary || tc.summary,
                          filePath:
                            typeof ev.filePath === 'string' ? ev.filePath : tc.filePath,
                        }
                      : tc,
                  ),
                }
              : m,
          ),
        }));
      } else if (ev.type === 'file_write' && typeof ev.path === 'string' && typeof ev.content === 'string') {
        const filePath = ev.path;
        const content = ev.content;
        wroteAnyFile = true;
        gotOutputOrError = true;
        updateProjectById(projectId, (p) => {
          const resFile = upsertStudioFile(p.files, filePath, content);
          if (!resFile) return p;
          return { ...p, files: resFile.files, updatedAtMs: Date.now() };
        });
        setSelectedFilePath((curr) => curr || filePath);
        setConsoleLogs([]);
        setLastPreviewError(null);
        setPreviewRevision((r) => r + 1);
      } else if (ev.type === 'file_delete' && typeof ev.path === 'string') {
        const filePath = ev.path;
        updateProjectById(projectId, (p) => ({
          ...p,
          files: deleteStudioFile(p.files, filePath),
          updatedAtMs: Date.now(),
        }));
        setPreviewRevision((r) => r + 1);
      } else if (ev.type === 'token' && typeof ev.text === 'string') {
        const textChunk = ev.text;
        gotOutputOrError = true;
        updateProjectById(projectId, (p) => ({
          ...p,
          messages: p.messages.map((m) =>
            m.id === assistantId ? { ...m, content: m.content + textChunk } : m,
          ),
        }));
      } else if (ev.type === 'citations' && Array.isArray(ev.citations)) {
        const cites = ev.citations as StudioCitation[];
        updateProjectById(projectId, (p) => ({
          ...p,
          messages: p.messages.map((m) =>
            m.id === assistantId ? { ...m, citations: cites } : m,
          ),
        }));
      } else if (ev.type === 'error') {
        gotOutputOrError = true;
        const errMsg = String(ev.error || 'Agent encountered an error.');
        updateProjectById(projectId, (p) => ({
          ...p,
          messages: p.messages.map((m) =>
            m.id === assistantId ? { ...m, error: errMsg } : m,
          ),
        }));
      } else if (ev.type === 'done') {
        gotOutputOrError = true;
      }
    };

    try {
      const mountedAssetPaths = Object.keys(mountedMap);
      const res = await fetch('/api/agent-studio/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          projectName: derivedName,
          files: filesSnapshot,
          history: historyPayload,
          attachedContext: ctxToSend?.detail || undefined,
          attachments: attachmentsPayload.length > 0 ? attachmentsPayload : undefined,
          mountedAssetPaths: mountedAssetPaths.length > 0 ? mountedAssetPaths : undefined,
          softwareFactory: softwareFactoryEnabled,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const rawErrText = await res.text().catch(() => '');
        let parsedErr = '';
        if (rawErrText) {
          try {
            const errJson = JSON.parse(rawErrText) as { error?: string };
            parsedErr = typeof errJson.error === 'string' ? errJson.error : '';
          } catch {
            // Non-JSON proxy error page (e.g., 413 / 502)
          }
        }
        if (res.status === 413) {
          throw new Error(
            parsedErr ||
              'The attached batch exceeds the request size limit. Try sending fewer images at once or smaller files.',
          );
        }
        throw new Error(parsedErr || `Agent Studio error (${res.status}). Please try again.`);
      }
      if (!res.body) {
        throw new Error('No stream returned from Agent Studio.');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const chunks = buffer.split('\n\n');
        buffer = chunks.pop() || '';
        for (const chunk of chunks) {
          processSseChunk(chunk);
        }
      }
      if (buffer.trim()) {
        processSseChunk(buffer);
      }

      if (!gotOutputOrError && !controller.signal.aborted) {
        updateProjectById(projectId, (p) => ({
          ...p,
          messages: p.messages.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  error: 'The agent connection closed before responding. Please try sending your message again.',
                }
              : m,
          ),
        }));
      }

      if (wroteAnyFile) {
        setWorkbenchTab('preview');
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        const msg = err instanceof Error ? err.message : 'Unable to reach Agent Studio.';
        updateProjectById(projectId, (p) => ({
          ...p,
          messages: p.messages.map((m) =>
            m.id === assistantId ? { ...m, error: msg } : m,
          ),
        }));
      }
    } finally {
      abortRef.current = null;
      setRunning(false);
      setLiveStatus('');
    }
  };

  const handleFixPreviewError = (errorText: string) => {
    const errCtx: AttachedPreviewContext = {
      kind: 'error',
      label: 'Runtime error from Preview',
      detail: `Runtime error observed in live Preview:\n${errorText}`,
    };
    setMobilePane('chat');
    void runAgent('Fix this runtime error in the live preview and verify the code.', errCtx);
  };

  const viewportWidthClass =
    viewport === 'mobile'
      ? 'w-[390px] max-w-full shadow-lg rounded-xl border border-[var(--clavion-border)]'
      : viewport === 'tablet'
        ? 'w-[768px] max-w-full shadow-md rounded-xl border border-[var(--clavion-border)]'
        : 'w-full h-full';

  if (!activeProject) return null;

  return (
    <div
      ref={containerRef}
      data-testid="agent-studio-view"
      onPointerMove={handleSplitPointerMove}
      onPointerUp={handleSplitPointerUp}
      onPointerCancel={handleSplitPointerUp}
      className="flex-1 min-h-0 min-w-0 flex flex-col bg-[var(--clavion-bg)] text-[var(--clavion-ink)] overflow-hidden"
    >
      {/* Mobile pane switch (< lg) */}
      <div className="lg:hidden flex items-center gap-1 px-3 py-2 border-b border-[var(--clavion-border)] bg-[var(--clavion-rail)]/45 shrink-0">
        {(
          [
            { id: 'chat', label: 'Chat' },
            { id: 'preview', label: 'Preview' },
            { id: 'code', label: `Code${activeProject.files.length ? ` · ${activeProject.files.length}` : ''}` },
            { id: 'console', label: `Console${errorCount ? ` · ${errorCount}` : ''}` },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setMobilePane(item.id);
              if (item.id !== 'chat') setWorkbenchTab(item.id);
            }}
            className={`flex-1 py-1.5 px-2 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
              mobilePane === item.id
                ? 'bg-[var(--clavion-surface-elevated)] text-[var(--clavion-ink)] shadow-sm'
                : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Main Split-Pane Workspace */}
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        {/* LEFT PANE — Agent Execution Thread */}
        {!previewExpanded && (
          <aside
            onDragEnter={handleDragEnter}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`relative min-h-0 min-w-0 flex flex-col border-r border-[var(--clavion-border)] bg-[var(--clavion-bg)] ${
              mobilePane === 'chat' ? 'flex w-full' : 'hidden'
            } lg:flex lg:w-[var(--studio-split)]`}
            style={{ ['--studio-split' as string]: `${splitPercent}%` }}
          >
            {isDraggingFile && (
              <div className="pointer-events-none absolute inset-2 z-30 rounded-xl border-2 border-dashed border-[var(--clavion-accent-ink)]/65 bg-[var(--clavion-bg)]/90 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2 text-center px-4">
                <Paperclip className="w-5 h-5 text-[var(--clavion-accent-ink)]" />
                <div className="text-[13.5px] font-medium text-[var(--clavion-ink)]">
                  Drop images, PDFs, audio, or code files
                </div>
                <div className="text-[12px] text-[var(--clavion-ink-muted)]">
                  Up to {AGENT_MAX_ATTACHMENTS} files per message
                </div>
              </div>
            )}
            {/* Project Switcher Sub-Header */}
            <div className="flex items-center justify-between gap-2 px-3.5 h-[44px] border-b border-[var(--clavion-border)] shrink-0 relative">
              <div className="flex items-center gap-1.5 min-w-0">
                {renamingProject ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const clean = renameDraft.trim().slice(0, 80);
                      if (clean) {
                        updateProjectById(activeProject.id, (p) => ({
                          ...p,
                          name: clean,
                          updatedAtMs: Date.now(),
                        }));
                      }
                      setRenamingProject(false);
                    }}
                    className="flex items-center gap-1"
                  >
                    <input
                      autoFocus
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onBlur={() => setRenamingProject(false)}
                      className="px-2 py-1 text-[13px] font-medium rounded-md border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface)] focus:outline-none w-48"
                    />
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => setProjectMenuOpen((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-2 py-1 -ml-2 rounded-md text-[13px] font-medium text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors min-w-0 max-w-[260px] cursor-pointer"
                  >
                    <span className="truncate">{activeProject.name}</span>
                    <ChevronDown className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] shrink-0" />
                  </button>
                )}

                <span className="text-[11.5px] text-[var(--clavion-ink-subtle)] hidden sm:inline whitespace-nowrap tabular-nums">
                  {activeProject.files.length} {activeProject.files.length === 1 ? 'file' : 'files'}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  role="switch"
                  aria-checked={softwareFactoryEnabled}
                  data-testid="software-factory-toggle"
                  onClick={() => setSoftwareFactoryEnabled((v) => !v)}
                  title={
                    softwareFactoryEnabled
                      ? 'Software Factory active: Builder Agent writes code and Verifier Agent audits it automatically'
                      : 'Enable Verifier Agent to review every build automatically'
                  }
                  className={`inline-flex items-center gap-1.5 px-2 h-7 rounded-md border text-[11.5px] font-medium transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                    softwareFactoryEnabled
                      ? 'border-[var(--clavion-accent)]/35 bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                      : 'border-[var(--clavion-border)] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Factory QA</span>
                </button>

                <button
                  type="button"
                  onClick={handleNewProject}
                  className="inline-flex items-center gap-1 px-2.5 h-7 rounded-md text-[12px] font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New</span>
                </button>
              </div>

              {projectMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => {
                      setProjectMenuOpen(false);
                      setConfirmDeleteProjectId(null);
                    }}
                  />
                  <div className="absolute left-3 top-[42px] z-30 w-72 rounded-xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface-elevated)] shadow-lg overflow-hidden">
                    <div className="px-3 py-2 border-b border-[var(--clavion-border)] flex items-center justify-between text-[11.5px] font-medium text-[var(--clavion-ink-subtle)]">
                      <span>Saved projects</span>
                      <button
                        type="button"
                        onClick={() => {
                          setRenameDraft(activeProject.name);
                          setRenamingProject(true);
                          setProjectMenuOpen(false);
                        }}
                        className="hover:text-[var(--clavion-ink)] cursor-pointer"
                      >
                        Rename current
                      </button>
                    </div>
                    <div className="max-h-60 overflow-y-auto divide-y divide-[var(--clavion-border)]/60">
                      {projects.map((p) => (
                        <div
                          key={p.id}
                          className={`flex items-center justify-between gap-2 px-3 py-2 text-[13px] ${
                            p.id === activeProject.id
                              ? 'bg-[var(--clavion-surface-hover)]/70'
                              : 'hover:bg-[var(--clavion-surface-hover)]/40'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setActiveProjectId(p.id);
                              setProjectMenuOpen(false);
                              setConsoleLogs([]);
                              setLastPreviewError(null);
                              setConfirmDeleteProjectId(null);
                            }}
                            className="flex-1 min-w-0 text-left cursor-pointer"
                          >
                            <div className="truncate font-medium text-[var(--clavion-ink)]">
                              {p.name}
                            </div>
                            <div className="text-[11px] text-[var(--clavion-ink-subtle)] tabular-nums">
                              {p.files.length} files · {p.messages.length} msgs
                            </div>
                          </button>

                          {confirmDeleteProjectId === p.id ? (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleDeleteProject(p.id)}
                                className="text-[11px] font-medium text-red-600 dark:text-red-400 px-1.5 py-0.5 rounded hover:bg-red-500/10 cursor-pointer"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteProjectId(null)}
                                className="text-[11px] text-[var(--clavion-ink-subtle)] px-1 cursor-pointer"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteProjectId(p.id)}
                              aria-label={`Delete ${p.name}`}
                              className="p-1 text-[var(--clavion-ink-subtle)] hover:text-red-600 dark:hover:text-red-400 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Messages / Empty State */}
            <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-5 space-y-6">
              {activeProject.messages.length === 0 ? (
                <div className="min-h-full flex flex-col justify-center gap-6 py-4 max-w-lg mx-auto">
                  <div className="space-y-2">
                    <div className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[var(--clavion-accent-ink)] tracking-wide uppercase">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Software Factory</span>
                    </div>
                    <h3 className="clavion-editorial-greeting text-[24px] sm:text-[30px] text-[var(--clavion-ink)] leading-[1.16] text-balance">
                      Build &amp; verify live with two AI agents
                    </h3>
                    <p className="text-[13.5px] text-[var(--clavion-ink-muted)] leading-relaxed">
                      Builder Agent architects and writes your app while an independent Verifier Agent audits requirements, assets, DOM wiring, and fixes defects before preview.
                    </p>
                  </div>

                  <div className="divide-y divide-[var(--clavion-border)] border-y border-[var(--clavion-border)]">
                    {STUDIO_STARTERS.map((s) => (
                      <button
                        key={s.title}
                        type="button"
                        onClick={() => void runAgent(s.prompt)}
                        className="group w-full flex items-center justify-between gap-3 py-3.5 px-1 text-left hover:bg-[var(--clavion-surface-hover)]/45 transition-colors cursor-pointer"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-[13.5px] font-medium text-[var(--clavion-ink)]">
                            {s.title}
                          </div>
                          <div className="text-[12.5px] text-[var(--clavion-ink-muted)] leading-snug">
                            {s.detail}
                          </div>
                        </div>
                        <ArrowUpRight className="w-4 h-4 text-[var(--clavion-ink-subtle)] group-hover:text-[var(--clavion-ink)] shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                activeProject.messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={msg.role === 'user' ? 'flex justify-end' : 'flex flex-col gap-3'}
                  >
                    {msg.role === 'user' ? (
                      <div className="max-w-[88%] flex flex-col items-end gap-1.5">
                        {msg.attachments && msg.attachments.length > 0 && (
                          <div className="flex flex-wrap justify-end gap-1.5 max-h-[120px] overflow-y-auto pr-0.5">
                            {msg.attachments.map((att, idx) => (
                              <div
                                key={`${msg.id}-att-${idx}`}
                                className="inline-flex items-center gap-2 max-w-[220px] rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-2 py-1 text-[11.5px] text-[var(--clavion-ink)]"
                              >
                                {att.previewUrl && att.mimeType.startsWith('image/') ? (
                                  <img
                                    src={att.previewUrl}
                                    alt={att.name}
                                    className="w-6 h-6 rounded object-cover shrink-0 border border-[var(--clavion-border)]"
                                  />
                                ) : (
                                  <FileText className="w-3.5 h-3.5 text-[var(--clavion-ink-muted)] shrink-0" />
                                )}
                                <span className="truncate font-medium">{att.name}</span>
                                <span className="text-[10.5px] text-[var(--clavion-ink-subtle)] tabular-nums shrink-0">
                                  {formatAttachmentSize(att.size)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                        {msg.content && (
                          <div className="rounded-2xl px-3.5 py-2.5 bg-[var(--clavion-user-bubble)] text-[var(--clavion-user-bubble-ink)] text-[13.5px] leading-relaxed whitespace-pre-wrap">
                            {msg.content}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="w-full space-y-3 text-[14px] leading-relaxed">
                        {/* Software Factory Dual-Agent Pipeline Header */}
                        {(msg.activeFactoryRole || (msg.factoryReviews && msg.factoryReviews.length > 0)) && (() => {
                          const latestReview =
                            msg.factoryReviews && msg.factoryReviews.length > 0
                              ? msg.factoryReviews[msg.factoryReviews.length - 1]
                              : null;
                          const isCurrentRun =
                            running &&
                            msg.id === activeProject.messages[activeProject.messages.length - 1]?.id;
                          const verifierActive =
                            (isCurrentRun && msg.activeFactoryRole === 'verifier') ||
                            latestReview?.status === 'running';
                          const verifierApproved = latestReview?.status === 'approved';
                          const verifierHasIssues = latestReview?.status === 'issues_found';

                          return (
                            <div
                              data-testid="factory-pipeline-bar"
                              className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[12px]"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="inline-flex items-center gap-1.5 font-medium text-[var(--clavion-ink)] whitespace-nowrap">
                                  {isCurrentRun && msg.activeFactoryRole === 'builder' ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--clavion-accent-ink)] shrink-0" />
                                  ) : (
                                    <Bot className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                  )}
                                  <span>Builder</span>
                                </span>
                                <ArrowRight className="w-3 h-3 text-[var(--clavion-ink-subtle)] shrink-0" />
                                <span
                                  className={`inline-flex items-center gap-1.5 font-medium whitespace-nowrap ${
                                    verifierActive || verifierApproved || verifierHasIssues
                                      ? 'text-[var(--clavion-ink)]'
                                      : 'text-[var(--clavion-ink-subtle)]'
                                  }`}
                                >
                                  {verifierActive ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--clavion-accent-ink)] shrink-0" />
                                  ) : verifierApproved ? (
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                  ) : verifierHasIssues ? (
                                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                                  ) : (
                                    <ShieldCheck className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] shrink-0" />
                                  )}
                                  <span>Verifier</span>
                                </span>
                              </div>
                              <span className="text-[11.5px] text-[var(--clavion-ink-muted)] truncate">
                                {verifierActive
                                  ? 'Auditing build…'
                                  : verifierApproved
                                    ? 'QA verified'
                                    : verifierHasIssues
                                      ? 'Repairing issues'
                                      : isCurrentRun
                                        ? 'Writing code'
                                        : 'Completed'}
                              </span>
                            </div>
                          );
                        })()}

                        {/* Live Step Checklist */}
                        {msg.plan && msg.plan.length > 0 && (
                          <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-rail)]/45 overflow-hidden">
                            <button
                              type="button"
                              onClick={() =>
                                setCollapsedPlans((prev) => ({
                                  ...prev,
                                  [msg.id]: !prev[msg.id],
                                }))
                              }
                              className="w-full flex items-center justify-between px-3 py-2 text-[12px] font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] cursor-pointer"
                            >
                              <span>
                                Plan · {msg.plan.filter((s) => s.status === 'done').length}/{msg.plan.length} done
                              </span>
                              <ChevronDown
                                className={`w-3.5 h-3.5 transition-transform ${
                                  collapsedPlans[msg.id] ? '-rotate-90' : ''
                                }`}
                              />
                            </button>
                            {!collapsedPlans[msg.id] && (
                              <ul className="px-3 pb-2.5 space-y-1.5 border-t border-[var(--clavion-border)]/70 pt-2">
                                {msg.plan.map((step, i) => (
                                  <li
                                    key={`${msg.id}-step-${i}`}
                                    className="flex items-center gap-2 text-[12.5px]"
                                  >
                                    {step.status === 'done' ? (
                                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                    ) : step.status === 'in_progress' ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--clavion-accent-ink)] shrink-0" />
                                    ) : step.status === 'failed' ? (
                                      <XCircle className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" />
                                    ) : (
                                      <Circle className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] shrink-0" />
                                    )}
                                    <span
                                      className={
                                        step.status === 'done'
                                          ? 'text-[var(--clavion-ink-muted)]'
                                          : 'text-[var(--clavion-ink)]'
                                      }
                                    >
                                      {step.title}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        )}

                        {/* Live Tool Execution Log */}
                        {msg.toolCalls && msg.toolCalls.length > 0 && (
                          <div className="space-y-1">
                            {msg.toolCalls.map((tc) => {
                              const clickable = Boolean(tc.filePath);
                              return (
                                <button
                                  key={tc.id}
                                  type="button"
                                  disabled={!clickable}
                                  onClick={() => tc.filePath && openFileInEditor(tc.filePath)}
                                  className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[12px] text-left transition-colors ${
                                    clickable
                                      ? 'hover:bg-[var(--clavion-surface-hover)] cursor-pointer'
                                      : 'cursor-default'
                                  }`}
                                >
                                  {tc.status === 'running' ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--clavion-accent-ink)] shrink-0" />
                                  ) : tc.status === 'error' ? (
                                    <XCircle className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" />
                                  ) : tc.filePath ? (
                                    <FileCode2 className="w-3.5 h-3.5 text-[var(--clavion-ink-muted)] shrink-0" />
                                  ) : (
                                    <Wrench className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] shrink-0" />
                                  )}
                                  <span className="font-mono text-[11.5px] text-[var(--clavion-ink)] shrink-0">
                                    {tc.name}
                                  </span>
                                  {tc.summary && (
                                    <span className="truncate text-[var(--clavion-ink-subtle)]">
                                      {tc.summary}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {/* Independent Verifier Agent QA Review Cards */}
                        {msg.factoryReviews && msg.factoryReviews.length > 0 && (
                          <div className="space-y-2">
                            {msg.factoryReviews.map((review) => {
                              const rKey = `${msg.id}-rev-${review.round}`;
                              const isCollapsed = Boolean(collapsedReviews[rKey]);
                              return (
                                <div
                                  key={rKey}
                                  data-testid="verifier-review-card"
                                  className={`rounded-xl border overflow-hidden ${
                                    review.status === 'approved'
                                      ? 'border-emerald-500/25 bg-emerald-500/[0.04]'
                                      : review.status === 'issues_found'
                                        ? 'border-amber-500/30 bg-amber-500/[0.05]'
                                        : 'border-[var(--clavion-border)] bg-[var(--clavion-rail)]/45'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setCollapsedReviews((prev) => ({
                                        ...prev,
                                        [rKey]: !prev[rKey],
                                      }))
                                    }
                                    className="w-full flex items-center justify-between gap-2 px-3 py-2 text-[12px] font-medium cursor-pointer text-left"
                                  >
                                    <span className="inline-flex items-center gap-2 min-w-0">
                                      {review.status === 'running' ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--clavion-accent-ink)] shrink-0" />
                                      ) : review.status === 'approved' ? (
                                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                      ) : (
                                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                                      )}
                                      <span className="truncate text-[var(--clavion-ink)]">
                                        Verifier QA · Pass {review.round}
                                      </span>
                                      {review.model && (
                                        <span className="hidden sm:inline text-[11px] font-normal text-[var(--clavion-ink-subtle)] truncate">
                                          {review.model}
                                        </span>
                                      )}
                                    </span>
                                    <ChevronDown
                                      className={`w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] shrink-0 transition-transform ${
                                        isCollapsed ? '-rotate-90' : ''
                                      }`}
                                    />
                                  </button>
                                  {!isCollapsed && (
                                    <div className="px-3 pb-2.5 pt-1.5 border-t border-[var(--clavion-border)]/60 space-y-2">
                                      {review.summary && (
                                        <p className="text-[12.5px] text-[var(--clavion-ink-muted)] leading-snug">
                                          {review.summary}
                                        </p>
                                      )}
                                      {review.checks.length > 0 && (
                                        <ul className="space-y-1.5">
                                          {review.checks.map((chk, ci) => (
                                            <li
                                              key={`${rKey}-chk-${ci}`}
                                              className="flex items-start gap-2 text-[12px] leading-snug"
                                            >
                                              {chk.status === 'pass' ? (
                                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                                              ) : (
                                                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                                              )}
                                              <div className="min-w-0">
                                                <span className="font-medium text-[var(--clavion-ink)]">
                                                  {chk.area}:{' '}
                                                </span>
                                                <span className="text-[var(--clavion-ink-muted)]">
                                                  {chk.detail}
                                                </span>
                                              </div>
                                            </li>
                                          ))}
                                        </ul>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* Working indicator before first text */}
                        {running &&
                          msg.id === activeProject.messages[activeProject.messages.length - 1]?.id &&
                          !msg.content &&
                          !msg.error && (
                            <div className="inline-flex items-center gap-2 text-[12.5px] text-[var(--clavion-ink-muted)] max-w-full">
                              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                              <span className="truncate">{liveStatus || 'Working on your project…'}</span>
                            </div>
                          )}

                        {/* Assistant Markdown text */}
                        {msg.content && (
                          <div className="prose-clavion text-[14px]">
                            <MarkdownRenderer content={msg.content} headingIdPrefix={`studio-${msg.id}`} />
                          </div>
                        )}

                        {/* Error banner */}
                        {msg.error && (
                          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-[12.5px] text-red-700 dark:text-red-300">
                            {msg.error}
                          </div>
                        )}

                        {/* Safeguard so older incomplete runs never render an invisible blank bubble */}
                        {!(
                          running &&
                          msg.id === activeProject.messages[activeProject.messages.length - 1]?.id
                        ) &&
                          !msg.content &&
                          !msg.error &&
                          (!msg.toolCalls || msg.toolCalls.length === 0) &&
                          (!msg.factoryReviews || msg.factoryReviews.length === 0) &&
                          (!msg.plan || msg.plan.length === 0) && (
                            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-[12.5px] text-amber-800 dark:text-amber-300">
                              No response completed for this turn (for example if the request was interrupted or too large). Try sending your request again.
                            </div>
                          )}

                        {/* Verified Citations */}
                        {msg.citations && msg.citations.length > 0 && (
                          <div className="pt-2 border-t border-[var(--clavion-border)] space-y-1">
                            <div className="text-[11.5px] font-medium text-[var(--clavion-ink-subtle)]">
                              Sources
                            </div>
                            <div className="flex flex-wrap gap-x-3 gap-y-1">
                              {msg.citations.slice(0, 6).map((c, idx) => (
                                <a
                                  key={`${c.url}-${idx}`}
                                  href={c.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[12px] text-[var(--clavion-accent-ink)] hover:underline"
                                >
                                  <span className="max-w-[180px] truncate">
                                    {c.title || extractHost(c.url)}
                                  </span>
                                  <ExternalLink className="w-3 h-3 shrink-0" />
                                </a>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Copy action */}
                        {msg.content && (
                          <div className="flex items-center gap-1 pt-0.5">
                            <button
                              type="button"
                              onClick={() => void handleCopyText(msg.id, msg.content)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11.5px] text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                            >
                              {copiedMsgId === msg.id ? (
                                <Check className="w-3 h-3" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              <span>{copiedMsgId === msg.id ? 'Copied' : 'Copy'}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Composer */}
            <div className="px-3.5 pb-3.5 pt-2 shrink-0 border-t border-[var(--clavion-border)]/70">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={AGENT_FILE_ACCEPT}
                aria-label="Attach files to Studio"
                data-testid="studio-file-input"
                className="hidden"
                onChange={(e) => {
                  void handleAddFiles(e.target.files);
                  e.target.value = '';
                }}
              />

              {attachError && (
                <div className="mb-2 flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border border-red-500/30 bg-red-500/10 text-[12px] text-red-700 dark:text-red-300">
                  <span className="min-w-0">{attachError}</span>
                  <button
                    type="button"
                    onClick={() => setAttachError(null)}
                    aria-label="Dismiss attachment warning"
                    className="shrink-0 opacity-80 hover:opacity-100 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {attachedCtx && (
                <div className="mb-2 flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border border-[var(--clavion-border-strong)] bg-[var(--clavion-rail)] text-[12px]">
                  <span className="truncate text-[var(--clavion-ink-muted)]">
                    {attachedCtx.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => setAttachedCtx(null)}
                    aria-label="Remove attached context"
                    className="text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {attachedFiles.length > 0 && (
                <div className="mb-2 space-y-1.5">
                  {attachedFiles.length > 1 && (
                    <div className="flex items-center justify-between text-[11px] text-[var(--clavion-ink-muted)] px-0.5">
                      <span className="tabular-nums font-medium">
                        {attachedFiles.length} / {AGENT_MAX_ATTACHMENTS} files attached
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setAttachedFiles([]);
                          setAttachError(null);
                        }}
                        className="text-[11px] hover:text-[var(--clavion-ink)] underline cursor-pointer"
                      >
                        Clear all
                      </button>
                    </div>
                  )}
                  <div
                    data-testid="studio-attachment-list"
                    className="flex flex-wrap gap-1.5 max-h-[124px] overflow-y-auto pr-0.5"
                  >
                    {attachedFiles.map((file, idx) => (
                      <div
                        key={`${file.name}-${idx}`}
                        className="inline-flex items-center gap-2 max-w-full rounded-lg border border-[var(--clavion-border-strong)] bg-[var(--clavion-rail)]/70 pl-2 pr-1 py-1 text-[12px]"
                      >
                        {file.previewUrl && file.mimeType.startsWith('image/') ? (
                          <img
                            src={file.previewUrl}
                            alt={file.name}
                            className="w-7 h-7 rounded object-cover shrink-0 border border-[var(--clavion-border)]"
                          />
                        ) : (
                          <FileText className="w-3.5 h-3.5 text-[var(--clavion-ink-muted)] shrink-0" />
                        )}
                        <div className="min-w-0 max-w-[160px]">
                          <div className="truncate font-medium text-[var(--clavion-ink)] leading-tight">
                            {file.name}
                          </div>
                          <div className="text-[10.5px] text-[var(--clavion-ink-subtle)] tabular-nums leading-tight">
                            {formatAttachmentSize(file.size)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveAttachment(idx)}
                          aria-label={`Remove ${file.name}`}
                          className="p-1 rounded text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface)] px-2.5 py-2 flex items-end gap-1.5 focus-within:border-[var(--clavion-ink)]/45 transition-colors">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={running}
                  aria-label="Attach files"
                  title={`Attach up to ${AGENT_MAX_ATTACHMENTS} files (images, PDFs, audio, or code)`}
                  data-testid="studio-attach-btn"
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors shrink-0 cursor-pointer disabled:opacity-35"
                >
                  <Paperclip className="w-4 h-4" />
                </button>

                <textarea
                  ref={textareaRef}
                  rows={1}
                  value={promptDraft}
                  onPaste={handlePaste}
                  onChange={(e) => {
                    setPromptDraft(e.target.value);
                    e.target.style.height = 'auto';
                    e.target.style.height = `${Math.min(160, e.target.scrollHeight)}px`;
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void runAgent();
                    }
                  }}
                  placeholder={
                    attachedFiles.length > 0
                      ? 'Ask what to do with the attached file(s)…'
                      : activeProject.files.length > 0
                        ? 'Ask Agent to edit, add features, or fix bugs…'
                        : 'Describe the app or task to build…'
                  }
                  className="flex-1 min-w-0 resize-none bg-transparent text-[13.5px] leading-relaxed focus:outline-none max-h-[160px] py-1 placeholder:text-[var(--clavion-ink-subtle)]"
                />

                {canQueueTask && onQueueBackgroundTask && promptDraft.trim().length >= 4 && !running && (
                  <button
                    type="button"
                    onClick={() => {
                      onQueueBackgroundTask(promptDraft.trim());
                      setPromptDraft('');
                    }}
                    title="Queue as background task"
                    className="hidden sm:inline-flex items-center px-2 h-8 rounded-lg border border-[var(--clavion-border)] text-[11.5px] font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Queue
                  </button>
                )}

                {running ? (
                  <button
                    type="button"
                    onClick={() => {
                      abortRef.current?.abort();
                      abortRef.current = null;
                      setRunning(false);
                    }}
                    aria-label="Stop agent"
                    className="w-8 h-8 rounded-lg bg-[var(--clavion-ink)] text-[var(--clavion-bg)] flex items-center justify-center shrink-0 cursor-pointer hover:opacity-90"
                  >
                    <Square className="w-3 h-3 fill-current" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void runAgent()}
                    disabled={!promptDraft.trim() && attachedFiles.length === 0}
                    aria-label="Send to Clavion Agent Studio"
                    data-testid="studio-send-btn"
                    className="w-8 h-8 rounded-lg bg-[var(--clavion-ink)] text-[var(--clavion-bg)] flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-25 hover:opacity-90 transition-opacity"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </aside>
        )}

        {/* Draggable Desktop Split Handle */}
        {!previewExpanded && (
          <div
            onPointerDown={handleSplitPointerDown}
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize workspace panes"
            className="hidden lg:flex w-[5px] -ml-[2px] z-10 cursor-col-resize items-center justify-center hover:bg-[var(--clavion-accent)]/25 transition-colors"
          />
        )}

        {/* RIGHT PANE — Live Project Workbench (Preview / Code / Console) */}
        <section
          className={`min-h-0 min-w-0 flex-1 flex flex-col bg-[var(--clavion-rail)]/35 overflow-hidden ${
            mobilePane === 'chat' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* Workbench Toolbar */}
          <div className="flex items-center justify-between gap-2 px-3 h-[44px] border-b border-[var(--clavion-border)] bg-[var(--clavion-bg)] shrink-0">
            {/* Desktop Segmented Mode Tabs (mobile uses top switch) */}
            <div className="hidden lg:flex items-center gap-0.5 p-0.5 rounded-lg bg-[var(--clavion-rail)] border border-[var(--clavion-border)]">
              <button
                type="button"
                onClick={() => setWorkbenchTab('preview')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  workbenchTab === 'preview'
                    ? 'bg-[var(--clavion-surface-elevated)] text-[var(--clavion-ink)] shadow-sm'
                    : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Preview</span>
              </button>
              <button
                type="button"
                onClick={() => setWorkbenchTab('code')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  workbenchTab === 'code'
                    ? 'bg-[var(--clavion-surface-elevated)] text-[var(--clavion-ink)] shadow-sm'
                    : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>Code</span>
              </button>
              <button
                type="button"
                onClick={() => setWorkbenchTab('console')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  workbenchTab === 'console'
                    ? 'bg-[var(--clavion-surface-elevated)] text-[var(--clavion-ink)] shadow-sm'
                    : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
                }`}
              >
                <Terminal className="w-3.5 h-3.5" />
                <span>Console</span>
                {errorCount > 0 && (
                  <span className="text-[11px] font-semibold text-red-600 dark:text-red-400 tabular-nums">
                    {errorCount}
                  </span>
                )}
              </button>
            </div>

            <span className="lg:hidden text-[12px] font-medium text-[var(--clavion-ink-muted)] truncate">
              {workbenchTab === 'preview' ? 'Live preview' : workbenchTab === 'code' ? 'Project files' : 'Runtime console'}
            </span>
            {/* Right Controls */}
            <div className="flex items-center gap-1 shrink-0">
              {workbenchTab === 'preview' && (
                <>
                  <div className="hidden md:flex items-center gap-0.5 mr-1">
                    {(
                      [
                        { id: 'desktop', Icon: Monitor, label: 'Desktop preview' },
                        { id: 'tablet', Icon: Tablet, label: 'Tablet preview' },
                        { id: 'mobile', Icon: Smartphone, label: 'Mobile preview' },
                      ] as const
                    ).map(({ id, Icon, label }) => (
                      <button
                        key={id}
                        type="button"
                        aria-label={label}
                        onClick={() => setViewport(id)}
                        className={`w-7 h-7 rounded-md flex items-center justify-center cursor-pointer transition-colors ${
                          viewport === id
                            ? 'bg-[var(--clavion-surface-hover)] text-[var(--clavion-ink)]'
                            : 'text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    aria-label="Reload preview"
                    onClick={() => {
                      setLastPreviewError(null);
                      setPreviewRevision((r) => r + 1);
                    }}
                    className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={previewExpanded ? 'Exit fullscreen preview' : 'Expand preview'}
                    onClick={() => setPreviewExpanded((v) => !v)}
                    className="hidden lg:flex w-7 h-7 rounded-md items-center justify-center text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                  >
                    {previewExpanded ? (
                      <Minimize2 className="w-3.5 h-3.5" />
                    ) : (
                      <Maximize2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                </>
              )}

              <button
                type="button"
                disabled={activeProject.files.length === 0 || exportingZip}
                onClick={() => void handleDownloadZip()}
                aria-label="Download project ZIP"
                title="Download project as ZIP"
                className="inline-flex items-center gap-1 px-2 h-7 rounded-md text-[12px] font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] disabled:opacity-35 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">ZIP</span>
              </button>
            </div>
          </div>

          {/* PREVIEW TAB */}
          {workbenchTab === 'preview' && (
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              {previewHtml ? (
                <div className="flex-1 min-h-0 flex items-center justify-center p-0 overflow-auto bg-[var(--clavion-rail)]/35">
                  <div
                    className={`bg-white overflow-hidden transition-all duration-150 ${viewportWidthClass} ${
                      viewport === 'desktop' ? 'h-full' : 'h-[calc(100%-24px)] my-3'
                    }`}
                  >
                    <iframe
                      key={`${previewId}-${previewRevision}`}
                      ref={iframeRef}
                      title={`${activeProject.name} Live Preview`}
                      srcDoc={previewHtml}
                      sandbox="allow-scripts allow-forms"
                      referrerPolicy="no-referrer"
                      className="w-full h-full border-0 block bg-white"
                    />
                  </div>
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-center px-6 gap-2">
                  <Eye className="w-6 h-6 text-[var(--clavion-ink-subtle)]" />
                  <p className="text-[14px] font-medium text-[var(--clavion-ink)]">
                    Live project view
                  </p>
                  <p className="text-[12.5px] text-[var(--clavion-ink-muted)] max-w-sm leading-relaxed">
                    When Clavion Agent writes HTML, CSS, or JavaScript files, your interactive app appears right here automatically.
                  </p>
                </div>
              )}

              {lastPreviewError && (
                <div className="flex items-center justify-between gap-3 px-4 py-2 border-t border-red-500/30 bg-red-500/10 text-[12.5px] text-red-700 dark:text-red-300 shrink-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span className="truncate">{lastPreviewError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleFixPreviewError(lastPreviewError)}
                    className="px-2.5 py-1 rounded-md bg-red-600 text-white text-[12px] font-medium hover:bg-red-700 shrink-0 cursor-pointer whitespace-nowrap"
                  >
                    Fix with Agent
                  </button>
                </div>
              )}

              {previewHtml && !lastPreviewError && (
                <div className="px-3.5 py-1.5 border-t border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-[11px] text-[var(--clavion-ink-subtle)] flex items-center justify-between shrink-0">
                  <span className="hidden sm:inline">Right-click or Alt+click any element to edit it with Agent</span>
                  <span className="sm:hidden">Sandboxed live preview</span>
                  <span className="tabular-nums">
                    {activeProject.files.length} {activeProject.files.length === 1 ? 'file' : 'files'} live
                  </span>
                </div>
              )}
            </div>
          )}

          {/* CODE TAB */}
          {workbenchTab === 'code' && (
            <div className="flex-1 min-h-0 flex overflow-hidden">
              {/* File tree sidebar */}
              <div className="w-44 sm:w-52 shrink-0 border-r border-[var(--clavion-border)] bg-[var(--clavion-bg)] flex flex-col overflow-hidden">
                <div className="flex items-center justify-between px-3 py-2 border-b border-[var(--clavion-border)] text-[11.5px] font-medium text-[var(--clavion-ink-subtle)]">
                  <span>Files</span>
                  <button
                    type="button"
                    onClick={() => setNewFileOpen((v) => !v)}
                    aria-label="New file"
                    className="hover:text-[var(--clavion-ink)] cursor-pointer"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                  </button>
                </div>

                {newFileOpen && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleCreateFile();
                    }}
                    className="p-2 border-b border-[var(--clavion-border)]"
                  >
                    <input
                      autoFocus
                      value={newFileDraft}
                      onChange={(e) => setNewFileDraft(e.target.value)}
                      placeholder="e.g. app.js"
                      className="w-full px-2 py-1 text-[12px] rounded border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface)] focus:outline-none"
                    />
                  </form>
                )}

                <div className="flex-1 overflow-y-auto py-1">
                  {activeProject.files.length === 0 ? (
                    <div className="px-3 py-4 text-[12px] text-[var(--clavion-ink-subtle)]">
                      No files yet.
                    </div>
                  ) : (
                    activeProject.files.map((f) => {
                      const active = selectedFilePath === f.path;
                      return (
                        <div
                          key={f.path}
                          className={`group flex items-center justify-between gap-1 px-2.5 py-1.5 text-[12.5px] transition-colors ${
                            active
                              ? 'bg-[var(--clavion-surface-hover)] text-[var(--clavion-ink)] font-medium'
                              : 'text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-hover)]/50'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => openFileInEditor(f.path)}
                            className="flex-1 min-w-0 flex items-center gap-1.5 text-left cursor-pointer"
                          >
                            <FileCode2 className="w-3.5 h-3.5 shrink-0 opacity-70" />
                            <span className="truncate font-mono text-[11.5px]">{f.path}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteFile(f.path)}
                            aria-label={`Delete ${f.path}`}
                            className="opacity-0 group-hover:opacity-100 text-[var(--clavion-ink-subtle)] hover:text-red-600 dark:hover:text-red-400 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Editor pane */}
              <div className="flex-1 min-w-0 flex flex-col bg-[var(--clavion-bg)] overflow-hidden">
                {activeFile ? (
                  <>
                    <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-[var(--clavion-border)] shrink-0">
                      <span className="font-mono text-[12px] text-[var(--clavion-ink)] truncate">
                        {activeFile.path}
                        {editorDirty ? ' *' : ''}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {editorDirty && (
                          <button
                            type="button"
                            onClick={handleSaveEditor}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[var(--clavion-ink)] text-[var(--clavion-bg)] text-[11.5px] font-medium cursor-pointer"
                          >
                            <Save className="w-3 h-3" />
                            <span>Save</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyText(
                              activeFile.path,
                              editorDirty ? editorDraft : activeFile.content,
                              true,
                            )
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11.5px] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                        >
                          {copiedFile ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedFile ? 'Copied' : 'Copy'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleDownloadSingleFile}
                          aria-label="Download file"
                          className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <textarea
                      value={editorDraft}
                      spellCheck={false}
                      onChange={(e) => {
                        setEditorDraft(e.target.value);
                        setEditorDirty(true);
                      }}
                      onKeyDown={(e) => {
                        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
                          e.preventDefault();
                          handleSaveEditor();
                        }
                      }}
                      className="flex-1 w-full resize-none bg-[var(--clavion-bg)] text-[var(--clavion-ink)] font-mono text-[12.5px] leading-relaxed p-4 focus:outline-none overflow-auto tabular-nums"
                    />
                  </>
                ) : (
                  <div className="flex-1 flex items-center justify-center text-[13px] text-[var(--clavion-ink-subtle)] px-6 text-center">
                    Select a file or ask Clavion Agent to create one.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* CONSOLE TAB */}
          {workbenchTab === 'console' && (
            <div className="flex-1 min-h-0 flex flex-col bg-[var(--clavion-bg)] overflow-hidden">
              <div className="flex items-center justify-between gap-2 px-3.5 py-2 border-b border-[var(--clavion-border)] shrink-0">
                <span className="text-[12px] font-medium text-[var(--clavion-ink-muted)] tabular-nums">
                  {consoleLogs.length} {consoleLogs.length === 1 ? 'entry' : 'entries'}
                </span>
                <div className="flex items-center gap-2">
                  {errorCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const errSummary = consoleLogs
                          .filter((l) => l.level === 'error')
                          .slice(-5)
                          .map((l) => l.message)
                          .join('\n');
                        handleFixPreviewError(errSummary);
                      }}
                      className="px-2.5 py-1 rounded-md bg-red-600 text-white text-[11.5px] font-medium hover:bg-red-700 cursor-pointer"
                    >
                      Fix errors with Agent
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setConsoleLogs([]);
                      setLastPreviewError(null);
                    }}
                    className="text-[12px] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto divide-y divide-[var(--clavion-border)]/60 font-mono text-[12px]">
                {consoleLogs.length === 0 ? (
                  <div className="px-4 py-8 text-center font-sans text-[13px] text-[var(--clavion-ink-subtle)]">
                    Console logs, warnings, and runtime errors from the live preview appear here.
                  </div>
                ) : (
                  consoleLogs.map((entry) => (
                    <div
                      key={entry.id}
                      className={`px-3.5 py-2 flex items-start gap-2.5 ${
                        entry.level === 'error'
                          ? 'bg-red-500/8 text-red-700 dark:text-red-300'
                          : entry.level === 'warn'
                            ? 'bg-amber-500/8 text-amber-800 dark:text-amber-300'
                            : 'text-[var(--clavion-ink-muted)]'
                      }`}
                    >
                      <span className="uppercase text-[10.5px] font-semibold opacity-70 shrink-0 pt-0.5">
                        {entry.level}
                      </span>
                      <span className="break-words min-w-0 flex-1 whitespace-pre-wrap">
                        {entry.message}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
