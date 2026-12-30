import type { User } from 'firebase/auth';
import {
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Bell,
  Check,
  Clock,
  Copy,
  FileText,
  Loader2,
  LogIn,
  Paperclip,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  Square,
  SquarePen,
  Trash2,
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
} from 'react';
import {
  MASTER_SKILL_DOMAINS,
  MASTER_SKILL_STATS,
  searchMasterSkills,
} from '../../shared/masterSkills';
import { authFetch } from '../lib/adminApi';
import {
  AGENT_FILE_ACCEPT,
  AGENT_MAX_ATTACHMENTS,
  formatAttachmentSize,
  readAgentFiles,
  toAttachmentMetaList,
} from '../lib/agentAttachments';
import type {
  AgentActivityLogRecord,
  AgentApprovalLevel,
  AgentConfigRecord,
  AgentDashboardPayload,
  AgentMemoryRecord,
  AgentNotificationMode,
  AgentScheduleType,
  AgentTaskRecord,
  AgentTaskStatus,
} from '../types/agent';
import type { AttachmentMeta, AttachmentPayload, CitationItem, StreamEvent } from '../types/clavion';
import { AgentStudioView } from './AgentStudioView';
import { MarkdownRenderer } from './MarkdownRenderer';

type AgentTab = 'studio' | 'chat' | 'tasks' | 'approvals' | 'tools' | 'memory' | 'settings' | 'alerts';
type TaskFilter = 'all' | 'active' | 'scheduled' | 'awaiting_approval' | 'paused' | 'completed' | 'failed';

interface ToolTraceItem {
  name: string;
  summary: string;
}

interface AgentChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  attachments?: AttachmentMeta[];
  stage?: string;
  toolCalls?: ToolTraceItem[];
  citations?: CitationItem[];
  error?: string;
  promptRef?: string;
  createdAtMs: number;
}

interface ClavionAgentPanelProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  signingIn: boolean;
  onSignIn: () => void;
}

const STATUS_LABELS: Record<AgentTaskStatus, string> = {
  draft: 'Draft',
  queued: 'Queued',
  planning: 'Planning',
  running: 'Running',
  awaiting_approval: 'Needs approval',
  paused: 'Paused',
  recovering: 'Recovering',
  completed: 'Completed',
  failed: 'Failed',
  cancelled: 'Cancelled',
};

const LEVEL_LABELS: Record<AgentApprovalLevel, string> = {
  level_1_auto: 'Level 1 · Auto',
  level_2_approval: 'Level 2 · Approval required',
  level_3_restricted: 'Level 3 · Restricted',
};

const QUICK_STARTERS = [
  {
    title: 'Architect a B2B SaaS',
    detail: 'Pricing tiers, PostgreSQL RLS schema, API contract, and rollout plan.',
    prompt:
      'Design a complete B2B invoicing SaaS pricing strategy and technical architecture with PostgreSQL Row-Level Security schema, outbox event pipeline, and edge cases.',
  },
  {
    title: 'Audit & harden code',
    detail: 'Find auth bypasses, injection risks, and race conditions with drop-in fixes.',
    prompt:
      'Provide a production security audit checklist and hardened Express + TypeScript API route example covering auth, input validation, rate limiting, and error handling.',
  },
  {
    title: 'Run a cited brief',
    detail: 'Synthesize recent developments with primary sources and open questions.',
    prompt:
      'Research the most important AI engineering updates this week and deliver an executive brief with verified sources and concrete implications.',
  },
  {
    title: 'Build an execution roadmap',
    detail: 'Sequence milestones, dependencies, risks, and measurable exit criteria.',
    prompt:
      'Build a 30-60-90 day launch execution plan for a paid SaaS product including pricing validation, acquisition channels, KPIs, and risk mitigations.',
  },
];

const PUBLIC_TOOL_SUMMARY = [
  { name: 'Web search', detail: 'Live web research and source verification', access: 'Auto' },
  { name: 'Webpage reader', detail: 'Extract structured text from public URLs', access: 'Auto' },
  { name: 'Stock photography', detail: 'Search verified Creative Commons photos', access: 'Auto' },
  { name: 'Open-access books', detail: 'Internet Archive, Open Library, Wikisource, scriptures', access: 'Auto' },
  { name: 'Channel & site audit', detail: 'Inspect public YouTube, Facebook, or website metadata', access: 'Auto' },
  { name: 'Package lookup', detail: 'Query npm and PyPI versions and metadata', access: 'Auto' },
  { name: 'GitHub inspector', detail: 'Read repository stats, structure, and READMEs', access: 'Auto' },
  { name: 'Code & security audit', detail: 'Static checks for secrets, XSS, SQLi, and flaws', access: 'Auto' },
  { name: 'Places & maps', detail: 'Search locations, landmarks, and area context', access: 'Auto' },
  { name: 'Safe math & units', detail: 'Exact arithmetic evaluation and unit conversions', access: 'Auto' },
  { name: 'Financial modeling', detail: 'EMI, CAGR, compound interest, and LTV calculations', access: 'Auto' },
  { name: 'Regex & text diff', detail: 'Validate patterns and compare structured text', access: 'Auto' },
  { name: 'Memory recall', detail: 'Load saved workspace instructions and context', access: 'Auto' },
  { name: 'Deep synthesis', detail: 'Multi-step planning, architecture, and code delivery', access: 'Auto' },
  { name: 'Gmail send draft', detail: 'Send email only after explicit review and Workspace OAuth', access: 'Approval + OAuth' },
  { name: 'Calendar event', detail: 'Create calendar events after review and Workspace OAuth', access: 'Approval + OAuth' },
  { name: 'Account deletion', detail: 'Permanently blocked from autonomous execution', access: 'Restricted' },
];

function extractHost(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return rawUrl;
  }
}

function formatTime(ms: number | null | undefined, tz?: string): string {
  if (!ms) return '—';
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      ...(tz ? { timeZone: tz } : {}),
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleString();
  }
}

function defaultTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function ClavionAgentPanel({
  open,
  onClose,
  user,
  signingIn,
  onSignIn,
}: ClavionAgentPanelProps) {
  const [tab, setTab] = useState<AgentTab>('studio');
  const [dashboard, setDashboard] = useState<AgentDashboardPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Agent Chat state
  const [messages, setMessages] = useState<AgentChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatAttachments, setChatAttachments] = useState<AttachmentPayload[]>([]);
  const [chatAttachError, setChatAttachError] = useState<string | null>(null);
  const [isDraggingChatFile, setIsDraggingChatFile] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [skillQuery, setSkillQuery] = useState('');
  const [skillDomain, setSkillDomain] = useState('all');
  const abortRef = useRef<AbortController | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const chatFileInputRef = useRef<HTMLInputElement | null>(null);
  const chatDragDepthRef = useRef(0);

  const filteredSkills = useMemo(
    () => searchMasterSkills(skillQuery, skillDomain),
    [skillQuery, skillDomain],
  );

  // Tasks UI state
  const [filter, setFilter] = useState<TaskFilter>('all');
  const [showNewTask, setShowNewTask] = useState(true);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskObjective, setTaskObjective] = useState('');
  const [scheduleType, setScheduleType] = useState<AgentScheduleType>('once');
  const [timeOfDay, setTimeOfDay] = useState('09:00');
  const [dayOfWeek, setDayOfWeek] = useState(1);
  const [dayOfMonth, setDayOfMonth] = useState(1);
  const [intervalMinutes, setIntervalMinutes] = useState(60);
  const [taskTimezone, setTaskTimezone] = useState(defaultTimezone);
  const [creatingTask, setCreatingTask] = useState(false);
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  const [taskLogs, setTaskLogs] = useState<Record<string, AgentActivityLogRecord[]>>({});

  // Memory UI state
  const [newMemoryText, setNewMemoryText] = useState('');
  const [newMemoryCat, setNewMemoryCat] = useState<AgentMemoryRecord['category']>('project');
  const [editingMemoryId, setEditingMemoryId] = useState<string | null>(null);
  const [editingMemoryDraft, setEditingMemoryDraft] = useState('');

  // Settings form state
  const [configDraft, setConfigDraft] = useState<Partial<AgentConfigRecord>>({});
  const [savingConfig, setSavingConfig] = useState(false);

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((curr) => (curr === msg ? null : curr)), 3500);
  }, []);

  const loadDashboard = useCallback(
    async (silent = false) => {
      if (!user) return;
      if (!silent) setLoading(true);
      try {
        const res = await authFetch('/api/agent-tasks/dashboard');
        const data = (await res.json().catch(() => ({}))) as AgentDashboardPayload & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || `Failed to load agent workspace (${res.status})`);
        }
        setDashboard(data);
        setError(null);
        setConfigDraft((prev) => (Object.keys(prev).length === 0 ? { ...data.config } : prev));
      } catch (err) {
        if (!silent) {
          setError(err instanceof Error ? err.message : 'Unable to reach Clavion Agent service.');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [user],
  );

  const loadTaskLogs = useCallback(
    async (taskId: string) => {
      if (!user) return;
      try {
        const res = await authFetch(`/api/agent-tasks/tasks/${encodeURIComponent(taskId)}/logs`);
        const data = (await res.json().catch(() => ({}))) as { logs?: AgentActivityLogRecord[] };
        if (res.ok && Array.isArray(data.logs)) {
          setTaskLogs((prev) => ({ ...prev, [taskId]: data.logs! }));
        }
      } catch {
        // non-fatal
      }
    },
    [user],
  );

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (abortRef.current) {
          abortRef.current.abort();
          abortRef.current = null;
          setStreaming(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    if (tab === 'chat') {
      window.setTimeout(() => textareaRef.current?.focus(), 60);
    }
  }, [open, tab]);

  const expandedTaskIdRef = useRef<string | null>(null);
  expandedTaskIdRef.current = expandedTaskId;

  useEffect(() => {
    if (!open || !user) return;
    setConfigDraft((prev) => (Object.keys(prev).length === 0 ? prev : {}));
  }, [open, user?.uid]);

  useEffect(() => {
    if (!open || !user) return;
    void loadDashboard(false);
    const timer = window.setInterval(() => {
      void loadDashboard(true);
      if (expandedTaskIdRef.current) void loadTaskLogs(expandedTaskIdRef.current);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [open, user, loadDashboard, loadTaskLogs]);

  useEffect(() => {
    if (tab === 'chat' && messages.length > 0) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, tab]);

  const handleAddChatFiles = useCallback(
    async (fileList: File[] | FileList | null) => {
      if (!fileList || fileList.length === 0) return;
      const currentBytes = chatAttachments.reduce((sum, f) => sum + (f.size || 0), 0);
      const { added, errors } = await readAgentFiles(fileList, chatAttachments.length, currentBytes);
      if (added.length > 0) {
        setChatAttachments((prev) => [...prev, ...added]);
      }
      setChatAttachError(errors.length > 0 ? errors.join(' ') : null);
    },
    [chatAttachments],
  );

  const handleRemoveChatAttachment = useCallback((idx: number) => {
    setChatAttachments((prev) => prev.filter((_, i) => i !== idx));
    setChatAttachError(null);
  }, []);

  const handleChatPaste = useCallback(
    (e: ReactClipboardEvent<HTMLTextAreaElement>) => {
      const files = Array.from(e.clipboardData?.files || []);
      if (files.length > 0) {
        e.preventDefault();
        void handleAddChatFiles(files);
      }
    },
    [handleAddChatFiles],
  );

  const handleChatDragEnter = useCallback((e: ReactDragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    chatDragDepthRef.current += 1;
    setIsDraggingChatFile(true);
  }, []);

  const handleChatDragOver = useCallback((e: ReactDragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  }, []);

  const handleChatDragLeave = useCallback((e: ReactDragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    chatDragDepthRef.current = Math.max(0, chatDragDepthRef.current - 1);
    if (chatDragDepthRef.current === 0) setIsDraggingChatFile(false);
  }, []);

  const handleChatDrop = useCallback(
    (e: ReactDragEvent<HTMLDivElement>) => {
      if (!e.dataTransfer?.files || e.dataTransfer.files.length === 0) return;
      e.preventDefault();
      chatDragDepthRef.current = 0;
      setIsDraggingChatFile(false);
      void handleAddChatFiles(e.dataTransfer.files);
    },
    [handleAddChatFiles],
  );

  const sendAgentChat = async (rawPrompt?: string) => {
    const cleanText = (rawPrompt ?? chatInput).trim();
    const attachmentsToSend = rawPrompt !== undefined ? [] : chatAttachments;
    if ((!cleanText && attachmentsToSend.length === 0) || streaming) return;

    const prompt = cleanText || 'Analyze the attached file(s) and help me with them.';
    setChatInput('');
    if (rawPrompt === undefined) {
      setChatAttachments([]);
      setChatAttachError(null);
    }
    setTab('chat');
    setError(null);
    if (textareaRef.current) textareaRef.current.style.height = 'auto';

    const userMsg: AgentChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: cleanText,
      attachments:
        attachmentsToSend.length > 0 ? toAttachmentMetaList(attachmentsToSend) : undefined,
      createdAtMs: Date.now(),
    };
    const assistantId = `a_${Date.now() + 1}`;
    const assistantMsg: AgentChatMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      stage: 'Working…',
      toolCalls: [],
      citations: [],
      promptRef: cleanText || prompt,
      createdAtMs: Date.now(),
    };

    const historyPayload = messages
      .filter((m) => m.content.trim().length > 0)
      .slice(-14)
      .map((m) => ({ role: m.role, content: m.content }));

    const serializedAttachments = attachmentsToSend.map(
      ({ name, mimeType, size, dataBase64, textContent }) => ({
        name,
        mimeType,
        size,
        dataBase64,
        textContent,
      }),
    );

    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const endpoint = user ? '/api/agent-tasks/chat' : '/api/chat/stream';
      const bodyPayload = user
        ? {
            prompt,
            history: historyPayload,
            preferredModel: 'auto',
            attachments: serializedAttachments,
          }
        : {
            prompt,
            mode: 'auto',
            preferredModel: 'auto',
            history: historyPayload,
            attachments: serializedAttachments,
            memories: [],
            customInstructions: `You are Clavion Agent with all ${MASTER_SKILL_STATS.totalSkills} master skills across ${MASTER_SKILL_STATS.totalDomains} domains and all live built-in tools.`,
            memoryEnabled: false,
            toolPreset: 'auto',
          };

      const fetcher = user ? authFetch : fetch;
      const res = await fetcher(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errJson.error || `Request failed (${res.status})`);
      }
      if (!res.body) {
        throw new Error('No response stream received.');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split('\n\n');
        buffer = parts.pop() || '';

        for (const chunk of parts) {
          const line = chunk.trim();
          if (!line.startsWith('data:')) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr || jsonStr === '[DONE]') continue;
          let ev: StreamEvent;
          try {
            ev = JSON.parse(jsonStr) as StreamEvent;
          } catch {
            continue;
          }

          if (ev.type === 'stage' && ev.stage) {
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, stage: ev.stage } : m)),
            );
          } else if (ev.type === 'tool_call' && ev.toolCall) {
            const callItem: ToolTraceItem = {
              name: ev.toolCall.name,
              summary: ev.toolCall.summary,
            };
            setMessages((prev) =>
              prev.map((m) => {
                if (m.id !== assistantId) return m;
                const existing = m.toolCalls || [];
                if (existing.some((t) => t.name === callItem.name && t.summary === callItem.summary)) {
                  return m;
                }
                return { ...m, toolCalls: [...existing, callItem] };
              }),
            );
          } else if (ev.type === 'token' && typeof ev.text === 'string') {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, content: m.content + ev.text, stage: undefined }
                  : m,
              ),
            );
          } else if (ev.type === 'citations' && Array.isArray(ev.citations)) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, citations: ev.citations }
                  : m,
              ),
            );
          } else if (ev.type === 'error') {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, error: ev.error || 'Agent encountered an error.', stage: undefined }
                  : m,
              ),
            );
          } else if (ev.type === 'done') {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, stage: undefined } : m,
              ),
            );
          }
        }
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        const msg = err instanceof Error ? err.message : 'Unable to complete agent reply.';
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, error: msg, stage: undefined } : m,
          ),
        );
      }
    } finally {
      abortRef.current = null;
      setStreaming(false);
    }
  };

  const handleQueuePromptAsTask = async () => {
    const prompt = chatInput.trim();
    if (!prompt || prompt.length < 4) return;
    if (!user) {
      onSignIn();
      return;
    }
    setCreatingTask(true);
    setError(null);
    try {
      const res = await authFetch('/api/agent-tasks/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          objective: prompt,
          scheduleType: 'once',
          timezone: defaultTimezone(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { task?: AgentTaskRecord; error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not queue task.');
      setChatInput('');
      setTab('tasks');
      if (data.task) setExpandedTaskId(data.task.id);
      showNotice('Queued as a durable background task.');
      await loadDashboard(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to queue task.');
    } finally {
      setCreatingTask(false);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const filteredTasks = useMemo(() => {
    const list = dashboard?.tasks || [];
    if (filter === 'all') return list;
    if (filter === 'active') {
      return list.filter(
        (t) =>
          t.status === 'queued' ||
          t.status === 'planning' ||
          t.status === 'running' ||
          t.status === 'recovering',
      );
    }
    if (filter === 'scheduled') {
      return list.filter((t) => t.scheduleType && t.scheduleType !== 'once' && t.status !== 'cancelled');
    }
    return list.filter((t) => t.status === filter);
  }, [dashboard?.tasks, filter]);

  const pendingApprovals = useMemo(
    () => (dashboard?.approvals || []).filter((a) => a.status === 'pending'),
    [dashboard?.approvals],
  );

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanObjective = taskObjective.trim();
    if (cleanObjective.length < 4) {
      setError('Describe your task objective in at least 4 characters.');
      return;
    }
    setCreatingTask(true);
    setError(null);
    try {
      const scheduleConfig =
        scheduleType === 'once'
          ? null
          : scheduleType === 'daily'
            ? { timeOfDay }
            : scheduleType === 'weekly'
              ? { timeOfDay, dayOfWeek }
              : scheduleType === 'monthly'
                ? { timeOfDay, dayOfMonth }
                : { intervalMinutes };
      const res = await authFetch('/api/agent-tasks/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: taskTitle.trim() || undefined,
          objective: cleanObjective,
          scheduleType,
          scheduleConfig,
          timezone: taskTimezone.trim() || 'UTC',
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { task?: AgentTaskRecord; error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not create agent task.');
      setTaskTitle('');
      setTaskObjective('');
      showNotice(
        scheduleType === 'once'
          ? 'Task queued for background execution.'
          : `Scheduled task created (${scheduleType}).`,
      );
      if (data.task) setExpandedTaskId(data.task.id);
      await loadDashboard(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create task.');
    } finally {
      setCreatingTask(false);
    }
  };

  const handleTaskAction = async (
    taskId: string,
    action: 'pause' | 'resume' | 'cancel' | 'retry' | 'delete',
  ) => {
    setBusyId(`${taskId}:${action}`);
    setError(null);
    try {
      const url =
        action === 'delete'
          ? `/api/agent-tasks/tasks/${encodeURIComponent(taskId)}`
          : `/api/agent-tasks/tasks/${encodeURIComponent(taskId)}/${action}`;
      const res = await authFetch(url, { method: action === 'delete' ? 'DELETE' : 'POST' });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || `Action failed (${res.status})`);
      if (action === 'delete' && expandedTaskId === taskId) setExpandedTaskId(null);
      showNotice(`Task ${action === 'delete' ? 'deleted' : `${action}d`}.`);
      await loadDashboard(true);
      if (action !== 'delete' && expandedTaskId === taskId) await loadTaskLogs(taskId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleApprovalDecision = async (
    approvalId: string,
    decision: 'approve' | 'reject',
    paramsHash?: string,
  ) => {
    setBusyId(`${approvalId}:${decision}`);
    setError(null);
    try {
      const res = await authFetch(`/api/agent-tasks/approvals/${encodeURIComponent(approvalId)}/${decision}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(decision === 'approve' && paramsHash ? { paramsHash } : {}),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || `Approval decision failed (${res.status})`);
      showNotice(decision === 'approve' ? 'Approved — task re-queued.' : 'Rejected — step skipped and paused.');
      await loadDashboard(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update approval.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newMemoryText.trim().length < 3) return;
    setBusyId('memory:add');
    try {
      const res = await authFetch('/api/agent-tasks/memories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: newMemoryText.trim(), category: newMemoryCat }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not save memory.');
      setNewMemoryText('');
      showNotice('Memory saved.');
      await loadDashboard(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Memory save failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateMemory = async (id: string, patch: { active?: boolean; content?: string }) => {
    setBusyId(`memory:${id}`);
    try {
      const res = await authFetch(`/api/agent-tasks/memories/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not update memory.');
      setEditingMemoryId(null);
      await loadDashboard(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteMemory = async (id: string) => {
    setBusyId(`memory:del:${id}`);
    try {
      const res = await authFetch(`/api/agent-tasks/memories/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Could not delete memory.');
      await loadDashboard(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    setError(null);
    try {
      const res = await authFetch('/api/agent-tasks/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(configDraft),
      });
      const data = (await res.json().catch(() => ({}))) as { config?: AgentConfigRecord; error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not save settings.');
      if (data.config) setConfigDraft({ ...data.config });
      showNotice('Agent settings saved.');
      await loadDashboard(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleReadNotification = async (id?: string) => {
    const url = id
      ? `/api/agent-tasks/notifications/${encodeURIComponent(id)}/read`
      : '/api/agent-tasks/notifications/read-all';
    await authFetch(url, { method: 'POST' });
    await loadDashboard(true);
  };

  if (!open) return null;

  const summary = dashboard?.summary;
  const totalTaskCount = (summary?.activeCount || 0) + (summary?.awaitingApprovalCount || 0);
  const navItems: Array<{ id: AgentTab; label: string; count?: number }> = [
    { id: 'studio', label: 'Software Factory' },
    { id: 'chat', label: 'Chat' },
    { id: 'tasks', label: 'Tasks', count: totalTaskCount || undefined },
    ...(summary?.awaitingApprovalCount
      ? [{ id: 'approvals' as AgentTab, label: 'Approvals', count: summary.awaitingApprovalCount }]
      : []),
    { id: 'tools', label: 'Skills' },
    { id: 'memory', label: 'Memory' },
  ];

  const needsSignInForTab = !user && tab !== 'studio' && tab !== 'chat' && tab !== 'tools';

  return (
    <section
      className="flex-1 min-h-0 min-w-0 w-full flex flex-col bg-[var(--clavion-bg)] text-[var(--clavion-ink)] overflow-hidden"
      aria-label="Clavion Agent Workspace"
    >
      {/* Unified 50px architectural workspace bar */}
      <div className="flex items-center justify-between gap-3 px-3.5 sm:px-5 h-[50px] border-b border-[var(--clavion-border)] shrink-0">
        <div className="flex items-center gap-4 min-w-0 flex-1">
          <h2 className="hidden md:block text-[14.5px] font-semibold tracking-tight text-[var(--clavion-ink)] whitespace-nowrap shrink-0">
            {dashboard?.config.agentName || 'Clavion Agent'}
          </h2>

          <div
            role="tablist"
            aria-label="Agent workspace sections"
            className="flex items-center gap-0.5 overflow-x-auto no-scrollbar min-w-0"
          >
            {navItems.map(({ id, label, count }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(id)}
                  className={`relative flex items-center gap-1.5 px-2.5 sm:px-3 h-[50px] text-[13px] font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0 border-b-[1.5px] ${
                    active
                      ? 'border-[var(--clavion-ink)] text-[var(--clavion-ink)]'
                      : 'border-transparent text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
                  }`}
                >
                  <span>{label}</span>
                  {count !== undefined && count > 0 && (
                    <span className="text-[11px] font-semibold tabular-nums text-[var(--clavion-accent-ink)]">
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {tab === 'chat' && messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                abortRef.current?.abort();
                setMessages([]);
                setStreaming(false);
              }}
              title="New thread"
              aria-label="New agent chat"
              className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg text-[12.5px] font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <SquarePen className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">New</span>
            </button>
          )}

          {user && tab !== 'studio' && tab !== 'chat' && (
            <button
              type="button"
              onClick={() => void loadDashboard(false)}
              aria-label="Refresh agent workspace"
              title="Refresh"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          )}

          <button
            type="button"
            onClick={() => setTab('alerts')}
            aria-label="Agent alerts"
            title="Alerts"
            className={`relative w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
              tab === 'alerts'
                ? 'bg-[var(--clavion-surface-hover)] text-[var(--clavion-ink)]'
                : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            {(summary?.unreadNotifications || 0) > 0 && (
              <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[var(--clavion-accent)]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setTab('settings')}
            aria-label="Agent settings"
            title="Settings"
            className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
              tab === 'settings'
                ? 'bg-[var(--clavion-surface-hover)] text-[var(--clavion-ink)]'
                : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Back to chat"
            className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg text-[12.5px] font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <X className="w-4 h-4" />
            <span className="hidden sm:inline">Close</span>
          </button>
        </div>
      </div>

      {/* Inline status notice */}
      {(error || notice) && (
        <div
          className={`px-6 py-2.5 text-[13px] border-b border-[var(--clavion-border)] flex items-center justify-between gap-2 shrink-0 ${
            error
              ? 'bg-red-500/10 text-red-700 dark:text-red-300'
              : 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
          }`}
        >
          <span className="truncate">{error || notice}</span>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setNotice(null);
            }}
            className="text-[12px] underline shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* STUDIO TAB — Full split-pane AI Build Workspace with live project preview, code editor & console */}
      {tab === 'studio' && (
        <AgentStudioView
          canQueueTask={Boolean(user)}
          onQueueBackgroundTask={(objective) => {
            setTaskObjective(objective);
            setTaskTitle(objective.slice(0, 60));
            setTab('tasks');
            setShowNewTask(true);
          }}
        />
      )}

      {/* CHAT TAB — spacious chat-first experience with ALL Clavion skills */}
      {tab === 'chat' && (
        <div
          onDragEnter={handleChatDragEnter}
          onDragOver={handleChatDragOver}
          onDragLeave={handleChatDragLeave}
          onDrop={handleChatDrop}
          className="relative flex-1 min-h-0 flex flex-col"
        >
          {isDraggingChatFile && (
            <div className="pointer-events-none absolute inset-3 z-30 rounded-2xl border-2 border-dashed border-[var(--clavion-accent-ink)]/65 bg-[var(--clavion-bg)]/90 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2 text-center px-4">
              <Paperclip className="w-5 h-5 text-[var(--clavion-accent-ink)]" />
              <div className="text-[14px] font-medium text-[var(--clavion-ink)]">
                Drop images, PDFs, audio, or code files
              </div>
              <div className="text-[12px] text-[var(--clavion-ink-muted)]">
                Up to 6 files per message
              </div>
            </div>
          )}
          <div className="flex-1 overflow-y-auto px-5 sm:px-10 py-8 sm:py-12">
            {messages.length === 0 ? (
              <div className="min-h-full flex flex-col items-start sm:items-center justify-start sm:justify-center max-w-2xl mx-auto gap-8 py-2 sm:py-6">
                <div className="space-y-2.5 sm:text-center w-full">
                  <h3 className="clavion-editorial-greeting text-[30px] sm:text-[38px] leading-[1.12] text-[var(--clavion-ink)]">
                    Direct the work.
                  </h3>
                  <p className="text-[14.5px] text-[var(--clavion-ink-muted)] max-w-lg sm:mx-auto leading-relaxed">
                    Principal-level engineering, strategy, cited research, and scheduled background execution.
                  </p>
                </div>

                <div className="w-full divide-y divide-[var(--clavion-border)] border-y border-[var(--clavion-border)]">
                  {QUICK_STARTERS.map(({ title, detail, prompt }) => (
                    <button
                      key={title}
                      type="button"
                      onClick={() => void sendAgentChat(prompt)}
                      className="group w-full flex items-center justify-between gap-4 py-4 px-2 hover:bg-[var(--clavion-surface-hover)]/45 text-left transition-colors cursor-pointer"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-[14px] font-medium text-[var(--clavion-ink)]">
                          {title}
                        </div>
                        <div className="text-[13px] text-[var(--clavion-ink-muted)] leading-snug">
                          {detail}
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-[var(--clavion-ink-subtle)] group-hover:text-[var(--clavion-ink)] group-hover:translate-x-0.5 transition-all shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="max-w-3xl mx-auto space-y-9">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={msg.role === 'user' ? 'flex justify-end' : 'flex justify-start'}
                  >
                    {msg.role === 'user' ? (
                      <div className="max-w-[82%] flex flex-col items-end gap-1.5">
                        {msg.attachments && msg.attachments.length > 0 && (
                          <div className="flex flex-wrap justify-end gap-1.5 max-h-[120px] overflow-y-auto pr-0.5">
                            {msg.attachments.map((att, idx) => (
                              <div
                                key={`${msg.id}-att-${idx}`}
                                className="inline-flex items-center gap-2 max-w-[240px] rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-2.5 py-1 text-[12px] text-[var(--clavion-ink)]"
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
                                <span className="text-[11px] text-[var(--clavion-ink-subtle)] tabular-nums shrink-0">
                                  {formatAttachmentSize(att.size)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                        {msg.content && (
                          <div className="rounded-2xl px-4 py-2.5 bg-[var(--clavion-user-bubble)] text-[var(--clavion-user-bubble-ink)] text-[14.5px] leading-relaxed whitespace-pre-wrap">
                            {msg.content}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="w-full space-y-3 text-[15px] leading-relaxed">
                        {msg.toolCalls && msg.toolCalls.length > 0 && (
                          <div className="space-y-1 text-[12px] text-[var(--clavion-ink-subtle)] pb-1">
                            {msg.toolCalls.map((tc, i) => (
                              <div key={`${tc.name}-${i}`} className="flex items-center gap-2">
                                <span className="font-mono">{tc.name}</span>
                                <span aria-hidden="true">·</span>
                                <span>{tc.summary}</span>
                              </div>
                            ))}
                          </div>
                        )}
                        {msg.stage && (
                          <div className="inline-flex items-center gap-2 text-[13px] text-[var(--clavion-ink-muted)]">
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>{msg.stage}</span>
                          </div>
                        )}
                        {msg.content && (
                          <div className="prose-clavion">
                            <MarkdownRenderer content={msg.content} />
                          </div>
                        )}
                        {msg.error && (
                          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-[13px] text-red-700 dark:text-red-300">
                            {msg.error}
                          </div>
                        )}
                        {msg.citations && msg.citations.length > 0 && (
                          <div className="pt-3 border-t border-[var(--clavion-border)] space-y-1.5">
                            <div className="text-[12px] font-medium text-[var(--clavion-ink-subtle)]">
                              Sources
                            </div>
                            <div className="divide-y divide-[var(--clavion-border)]/70">
                              {msg.citations.slice(0, 6).map((c, idx) => (
                                <a
                                  key={`${c.url}-${idx}`}
                                  href={c.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="group flex items-center justify-between gap-3 py-2 text-[13px] hover:text-[var(--clavion-accent-ink)] transition-colors"
                                >
                                  <span className="min-w-0 truncate text-[var(--clavion-ink)] group-hover:text-[var(--clavion-accent-ink)]">
                                    {c.title || extractHost(c.url)}
                                  </span>
                                  <span className="inline-flex items-center gap-1 text-[12px] text-[var(--clavion-ink-subtle)] shrink-0">
                                    <span>{extractHost(c.url)}</span>
                                    <ArrowUpRight className="w-3 h-3" />
                                  </span>
                                </a>
                              ))}
                            </div>
                          </div>
                        )}
                        {msg.content && !msg.stage && (
                          <div className="pt-1 flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleCopy(msg.id, msg.content)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[12px] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
                            >
                              {copiedId === msg.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                              <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                            </button>
                            {msg.promptRef && !streaming && (
                              <button
                                type="button"
                                onClick={() => void sendAgentChat(msg.promptRef)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[12px] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Regenerate</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
                <div ref={scrollEndRef} />
              </div>
            )}
          </div>

          {/* Refined architectural composer */}
          <div className="px-4 sm:px-8 pb-5 pt-2 shrink-0">
            <div className="max-w-3xl mx-auto space-y-2">
              <input
                ref={chatFileInputRef}
                type="file"
                multiple
                accept={AGENT_FILE_ACCEPT}
                aria-label="Attach files to Agent Chat"
                data-testid="agent-chat-file-input"
                className="hidden"
                onChange={(e) => {
                  void handleAddChatFiles(e.target.files);
                  e.target.value = '';
                }}
              />

              {chatAttachError && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-red-500/30 bg-red-500/10 text-[12.5px] text-red-700 dark:text-red-300">
                  <span className="min-w-0">{chatAttachError}</span>
                  <button
                    type="button"
                    onClick={() => setChatAttachError(null)}
                    aria-label="Dismiss attachment warning"
                    className="shrink-0 opacity-80 hover:opacity-100 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {chatAttachments.length > 0 && (
                <div className="space-y-1.5">
                  {chatAttachments.length > 1 && (
                    <div className="flex items-center justify-between text-[11px] text-[var(--clavion-ink-muted)] px-0.5">
                      <span className="tabular-nums font-medium">
                        {chatAttachments.length} / {AGENT_MAX_ATTACHMENTS} files attached
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setChatAttachments([]);
                          setChatAttachError(null);
                        }}
                        className="text-[11px] hover:text-[var(--clavion-ink)] underline cursor-pointer"
                      >
                        Clear all
                      </button>
                    </div>
                  )}
                  <div
                    data-testid="agent-chat-attachment-list"
                    className="flex flex-wrap gap-1.5 max-h-[124px] overflow-y-auto pr-0.5"
                  >
                    {chatAttachments.map((file, idx) => (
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
                        <div className="min-w-0 max-w-[180px]">
                          <div className="truncate font-medium text-[var(--clavion-ink)] leading-tight">
                            {file.name}
                          </div>
                          <div className="text-[10.5px] text-[var(--clavion-ink-subtle)] tabular-nums leading-tight">
                            {formatAttachmentSize(file.size)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveChatAttachment(idx)}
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

              <div className="rounded-2xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-bg)] px-2.5 sm:px-3 py-2.5 flex items-end gap-2 focus-within:border-[var(--clavion-ink)]/45 transition-colors">
                <button
                  type="button"
                  onClick={() => chatFileInputRef.current?.click()}
                  disabled={streaming}
                  aria-label="Attach files"
                  title={`Attach up to ${AGENT_MAX_ATTACHMENTS} files (images, PDFs, audio, or code)`}
                  data-testid="agent-chat-attach-btn"
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors shrink-0 cursor-pointer disabled:opacity-35"
                >
                  <Paperclip className="w-4 h-4" />
                </button>

                <textarea
                  ref={textareaRef}
                  rows={1}
                  value={chatInput}
                  onPaste={handleChatPaste}
                  onChange={(e) => {
                    setChatInput(e.target.value);
                    e.target.style.height = 'auto';
                    e.target.style.height = `${Math.min(180, e.target.scrollHeight)}px`;
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void sendAgentChat();
                    }
                  }}
                  placeholder={
                    chatAttachments.length > 0
                      ? 'Ask what to do with the attached file(s)…'
                      : 'Describe the objective, code, research brief, or task…'
                  }
                  className="flex-1 bg-transparent resize-none text-[14.5px] leading-relaxed focus:outline-none max-h-[180px] py-1.5 placeholder:text-[var(--clavion-ink-subtle)]"
                />

                {chatInput.trim().length >= 4 && !streaming && (
                  <button
                    type="button"
                    onClick={() => void handleQueuePromptAsTask()}
                    disabled={creatingTask}
                    title={user ? 'Queue as persistent background task' : 'Sign in to queue background task'}
                    className="hidden sm:inline-flex items-center gap-1.5 px-3 h-9 rounded-lg border border-[var(--clavion-border)] text-[12px] font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>Run as task</span>
                  </button>
                )}

                {streaming ? (
                  <button
                    type="button"
                    onClick={() => {
                      abortRef.current?.abort();
                      abortRef.current = null;
                      setStreaming(false);
                    }}
                    aria-label="Stop agent"
                    className="w-9 h-9 rounded-xl bg-[var(--clavion-ink)] text-[var(--clavion-bg)] flex items-center justify-center shrink-0 cursor-pointer hover:opacity-90"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void sendAgentChat()}
                    disabled={!chatInput.trim() && chatAttachments.length === 0}
                    aria-label="Send to Clavion Agent"
                    data-testid="agent-chat-send-btn"
                    className="w-9 h-9 rounded-xl bg-[var(--clavion-ink)] text-[var(--clavion-bg)] flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-25 hover:opacity-90 transition-opacity"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between gap-3 text-[11.5px] text-[var(--clavion-ink-subtle)] px-1">
                <span>Shift + Enter for new line</span>
                {!user ? (
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="hover:text-[var(--clavion-ink)] underline cursor-pointer"
                  >
                    Sign in for background tasks
                  </button>
                ) : (
                  <span>Persistent memory &amp; scheduling active</span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Auth gate for persisted tabs */}
      {needsSignInForTab && (
        <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-16 gap-5">
          <div className="w-12 h-12 rounded-2xl bg-[var(--clavion-surface)] border border-[var(--clavion-border)] flex items-center justify-center">
            <ShieldCheck className="w-6 h-6 text-[var(--clavion-accent-ink)]" />
          </div>
          <div className="max-w-md space-y-2">
            <h3 className="text-[20px] font-semibold">Sign in to manage persisted tasks</h3>
            <p className="text-[14px] text-[var(--clavion-ink-muted)] leading-relaxed">
              You can chat with Clavion Agent right now in the Chat tab. Sign in to save recurring
              schedules, background jobs, approvals, and agent memory securely to your account.
            </p>
          </div>
          <button
            type="button"
            onClick={onSignIn}
            disabled={signingIn}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] text-[14px] font-medium hover:opacity-92 transition-opacity cursor-pointer disabled:opacity-60"
          >
            {signingIn ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
            <span>{signingIn ? 'Signing in…' : 'Sign in with Google'}</span>
          </button>
        </div>
      )}

      {/* SECONDARY TABS — spacious centered reading columns */}
      {tab !== 'studio' && tab !== 'chat' && !needsSignInForTab && (
        <div className="flex-1 overflow-y-auto px-6 sm:px-10 py-8 min-h-0">
          <div className="max-w-4xl mx-auto space-y-7">
            {loading && !dashboard && tab !== 'tools' ? (
              <div className="flex items-center justify-center py-20 text-[var(--clavion-ink-muted)] gap-2 text-[14px]">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading agent workspace…</span>
              </div>
            ) : null}

            {/* TASKS TAB */}
            {tab === 'tasks' && dashboard && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: 'Active', val: dashboard.summary.activeCount },
                    { label: 'Scheduled', val: dashboard.summary.scheduledCount },
                    { label: 'Needs approval', val: dashboard.summary.awaitingApprovalCount },
                    { label: 'Completed', val: dashboard.summary.completedCount },
                  ].map((stat) => (
                    <div
                      key={stat.label}
                      className="rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)]/60 px-4 py-3.5"
                    >
                      <div className="text-[12px] text-[var(--clavion-ink-muted)]">{stat.label}</div>
                      <div className="text-[22px] font-semibold tabular-nums mt-0.5">{stat.val}</div>
                    </div>
                  ))}
                </div>

                <div className="rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)]/40 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowNewTask((v) => !v)}
                    className="w-full flex items-center justify-between px-5 min-h-[48px] text-[14px] font-medium hover:bg-[var(--clavion-surface-hover)]/60 transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Plus className="w-4 h-4" />
                      <span>New autonomous or scheduled task</span>
                    </span>
                    <span className="text-[12px] text-[var(--clavion-ink-muted)]">
                      {showNewTask ? 'Hide' : 'Expand'}
                    </span>
                  </button>

                  {showNewTask && (
                    <form onSubmit={handleCreateTask} className="p-5 pt-3 border-t border-[var(--clavion-border)] space-y-4">
                      <input
                        type="text"
                        value={taskTitle}
                        onChange={(e) => setTaskTitle(e.target.value)}
                        placeholder="Short title (optional)"
                        className="w-full min-h-[42px] px-3.5 rounded-xl bg-[var(--clavion-bg)] border border-[var(--clavion-border)] text-[14px]"
                      />
                      <textarea
                        rows={3}
                        value={taskObjective}
                        onChange={(e) => setTaskObjective(e.target.value)}
                        placeholder="Example: Research the latest AI product releases this week and summarize key takeaways with sources."
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--clavion-bg)] border border-[var(--clavion-border)] text-[14px] leading-relaxed resize-y"
                      />

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <label className="space-y-1 text-[12px] text-[var(--clavion-ink-muted)]">
                          <span>Schedule</span>
                          <select
                            value={scheduleType}
                            onChange={(e) => setScheduleType(e.target.value as AgentScheduleType)}
                            className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--clavion-bg)] border border-[var(--clavion-border)] text-[13.5px] text-[var(--clavion-ink)]"
                          >
                            <option value="once">Run once now</option>
                            <option value="daily">Daily</option>
                            <option value="weekly">Weekly</option>
                            <option value="monthly">Monthly</option>
                            <option value="custom_minutes">Every N minutes</option>
                          </select>
                        </label>
                        {scheduleType === 'custom_minutes' && (
                          <label className="space-y-1 text-[12px] text-[var(--clavion-ink-muted)]">
                            <span>Interval (min, min 15)</span>
                            <input
                              type="number"
                              min={15}
                              max={43200}
                              value={intervalMinutes}
                              onChange={(e) => setIntervalMinutes(Number(e.target.value) || 60)}
                              className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--clavion-bg)] border border-[var(--clavion-border)] text-[13.5px] text-[var(--clavion-ink)]"
                            />
                          </label>
                        )}
                        {(scheduleType === 'daily' || scheduleType === 'weekly' || scheduleType === 'monthly') && (
                          <label className="space-y-1 text-[12px] text-[var(--clavion-ink-muted)]">
                            <span>Time of day</span>
                            <input
                              type="time"
                              value={timeOfDay}
                              onChange={(e) => setTimeOfDay(e.target.value)}
                              className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--clavion-bg)] border border-[var(--clavion-border)] text-[13.5px] text-[var(--clavion-ink)]"
                            />
                          </label>
                        )}
                        {scheduleType === 'weekly' && (
                          <label className="space-y-1 text-[12px] text-[var(--clavion-ink-muted)]">
                            <span>Day of week</span>
                            <select
                              value={dayOfWeek}
                              onChange={(e) => setDayOfWeek(Number(e.target.value))}
                              className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--clavion-bg)] border border-[var(--clavion-border)] text-[13.5px] text-[var(--clavion-ink)]"
                            >
                              {['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((d, i) => (
                                <option key={d} value={i}>{d}</option>
                              ))}
                            </select>
                          </label>
                        )}
                        {scheduleType === 'monthly' && (
                          <label className="space-y-1 text-[12px] text-[var(--clavion-ink-muted)]">
                            <span>Day of month (1–28)</span>
                            <input
                              type="number"
                              min={1}
                              max={28}
                              value={dayOfMonth}
                              onChange={(e) => setDayOfMonth(Number(e.target.value) || 1)}
                              className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--clavion-bg)] border border-[var(--clavion-border)] text-[13.5px] text-[var(--clavion-ink)]"
                            />
                          </label>
                        )}
                        {scheduleType !== 'once' && (
                          <label className="space-y-1 text-[12px] text-[var(--clavion-ink-muted)]">
                            <span>Timezone</span>
                            <input
                              type="text"
                              value={taskTimezone}
                              onChange={(e) => setTaskTimezone(e.target.value)}
                              className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--clavion-bg)] border border-[var(--clavion-border)] text-[13.5px] text-[var(--clavion-ink)]"
                            />
                          </label>
                        )}
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-1">
                        <p className="text-[12px] text-[var(--clavion-ink-muted)]">
                          External writes pause for approval. Destructive actions are blocked.
                        </p>
                        <button
                          type="submit"
                          disabled={creatingTask || taskObjective.trim().length < 4}
                          className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 rounded-xl bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] text-[13.5px] font-medium cursor-pointer disabled:opacity-50 shrink-0"
                        >
                          {creatingTask ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                          <span>{scheduleType === 'once' ? 'Queue task' : 'Save schedule'}</span>
                        </button>
                      </div>
                    </form>
                  )}
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                  {([
                    ['all', 'All'],
                    ['active', 'Active'],
                    ['scheduled', 'Scheduled'],
                    ['awaiting_approval', 'Needs approval'],
                    ['paused', 'Paused'],
                    ['completed', 'Completed'],
                    ['failed', 'Failed'],
                  ] as Array<[TaskFilter, string]>).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setFilter(key)}
                      className={`px-3 min-h-[34px] rounded-lg text-[12.5px] font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                        filter === key
                          ? 'bg-[var(--clavion-ink)] text-[var(--clavion-bg)]'
                          : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {filteredTasks.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[var(--clavion-border)] py-14 px-4 text-center text-[13.5px] text-[var(--clavion-ink-muted)]">
                    No tasks match this filter yet.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {filteredTasks.map((task) => {
                      const expanded = expandedTaskId === task.id;
                      const completedCount = task.planSteps.filter((s) => s.status === 'completed' || s.status === 'skipped').length;
                      const totalCount = task.planSteps.length;
                      const pct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : task.status === 'completed' ? 100 : 0;
                      const logs = taskLogs[task.id] || [];

                      return (
                        <div key={task.id} className="rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)]/40 overflow-hidden">
                          <div className="p-5 space-y-3">
                            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  const nextId = expanded ? null : task.id;
                                  setExpandedTaskId(nextId);
                                  if (nextId) void loadTaskLogs(nextId);
                                }}
                                className="text-left min-w-0 flex-1 cursor-pointer"
                              >
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                  <h3 className="text-[14.5px] font-semibold truncate">{task.title}</h3>
                                  <span className="text-[12px] font-medium text-[var(--clavion-accent-ink)]">
                                    {STATUS_LABELS[task.status]}
                                  </span>
                                </div>
                                <p className="text-[13px] text-[var(--clavion-ink-muted)] line-clamp-2 mt-1">{task.objective}</p>
                              </button>

                              <div className="flex items-center gap-1 shrink-0">
                                {(task.status === 'queued' || task.status === 'running' || task.status === 'planning' || task.status === 'awaiting_approval') && (
                                  <button type="button" disabled={busyId !== null} onClick={() => void handleTaskAction(task.id, 'pause')} aria-label="Pause task" className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"><Pause className="w-4 h-4" /></button>
                                )}
                                {task.status === 'paused' && (
                                  <button type="button" disabled={busyId !== null} onClick={() => void handleTaskAction(task.id, 'resume')} aria-label="Resume task" className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-[var(--clavion-accent-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"><Play className="w-4 h-4" /></button>
                                )}
                                {(task.status === 'failed' || task.status === 'cancelled') && (
                                  <button type="button" disabled={busyId !== null} onClick={() => void handleTaskAction(task.id, 'retry')} aria-label="Retry task" className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"><RotateCcw className="w-4 h-4" /></button>
                                )}
                                {task.status !== 'cancelled' && task.status !== 'completed' && (
                                  <button type="button" disabled={busyId !== null} onClick={() => void handleTaskAction(task.id, 'cancel')} aria-label="Cancel task" className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-[var(--clavion-ink-muted)] hover:text-red-500 hover:bg-[var(--clavion-surface-hover)] cursor-pointer"><XCircle className="w-4 h-4" /></button>
                                )}
                                <button type="button" disabled={busyId !== null} onClick={() => void handleTaskAction(task.id, 'delete')} aria-label="Delete task" className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-[var(--clavion-ink-muted)] hover:text-red-500 hover:bg-[var(--clavion-surface-hover)] cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                              </div>
                            </div>

                            {totalCount > 0 && (
                              <div className="h-1.5 rounded-full bg-[var(--clavion-border)] overflow-hidden">
                                <div className="h-full bg-[var(--clavion-accent)] transition-all duration-300" style={{ width: `${pct}%` }} />
                              </div>
                            )}
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--clavion-ink-muted)]">
                              {totalCount > 0 && <span className="tabular-nums">{completedCount}/{totalCount} steps</span>}
                              {task.scheduleType && task.scheduleType !== 'once' && (
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="w-3.5 h-3.5" />
                                  {task.scheduleType} · {task.timezone}
                                  {task.nextRunAtMs ? ` · Next ${formatTime(task.nextRunAtMs, task.timezone)}` : ''}
                                </span>
                              )}
                              <span>Runs: {task.runCount}</span>
                              {task.errorMessage && <span className="text-red-600 dark:text-red-400">{task.errorMessage}</span>}
                            </div>
                          </div>

                          {expanded && (
                            <div className="border-t border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-5 space-y-5">
                              {task.planSteps.length > 0 && (
                                <div className="space-y-2">
                                  <h4 className="text-[12px] font-semibold uppercase tracking-wide text-[var(--clavion-ink-muted)]">Execution Plan</h4>
                                  <ol className="space-y-2">
                                    {task.planSteps.map((step) => (
                                      <li key={step.index} className="flex items-start justify-between gap-3 text-[13px] rounded-xl px-3.5 py-2.5 bg-[var(--clavion-surface)]/50 border border-[var(--clavion-border)]">
                                        <div className="min-w-0">
                                          <div className="font-medium">{step.index + 1}. {step.title}</div>
                                          <div className="text-[12px] text-[var(--clavion-ink-muted)]">{LEVEL_LABELS[step.permissionLevel]} · {step.toolId}</div>
                                          {step.error && <div className="text-[12px] text-red-600 dark:text-red-400 mt-0.5">{step.error}</div>}
                                        </div>
                                        <span className="text-[12px] capitalize text-[var(--clavion-ink-muted)] shrink-0">{step.status.replace('_', ' ')}</span>
                                      </li>
                                    ))}
                                  </ol>
                                </div>
                              )}
                              {task.resultMarkdown && (
                                <div className="space-y-2">
                                  <h4 className="text-[12px] font-semibold uppercase tracking-wide text-[var(--clavion-ink-muted)]">Deliverable</h4>
                                  <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)]/40 p-4 text-[13.5px]">
                                    <MarkdownRenderer content={task.resultMarkdown} />
                                  </div>
                                </div>
                              )}
                              <div className="space-y-2">
                                <h4 className="text-[12px] font-semibold uppercase tracking-wide text-[var(--clavion-ink-muted)]">Activity Timeline</h4>
                                {logs.length === 0 ? (
                                  <p className="text-[12.5px] text-[var(--clavion-ink-muted)]">No activity recorded yet.</p>
                                ) : (
                                  <ul className="space-y-2">
                                    {logs.map((entry) => (
                                      <li key={entry.id} className="text-[12.5px] flex items-start justify-between gap-3 py-1.5 border-b border-[var(--clavion-border)]/60 last:border-b-0">
                                        <div className="min-w-0"><span className="font-medium">{entry.title}</span><span className="text-[var(--clavion-ink-muted)]"> — {entry.detail}</span></div>
                                        <span className="text-[11px] text-[var(--clavion-ink-subtle)] shrink-0 tabular-nums">{formatTime(entry.createdAtMs)}</span>
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* APPROVALS TAB */}
            {tab === 'approvals' && dashboard && (
              <div className="space-y-5">
                <p className="text-[13.5px] text-[var(--clavion-ink-muted)] leading-relaxed">
                  Every sensitive external write pauses here with exact parameters bound to a SHA-256 hash and expiration window. Level 3 restricted actions are blocked from autonomous execution.
                </p>
                {pendingApprovals.length === 0 && dashboard.approvals.length === 0 && (
                  <div className="rounded-2xl border border-dashed border-[var(--clavion-border)] py-14 text-center text-[13.5px] text-[var(--clavion-ink-muted)]">
                    No pending approvals right now.
                  </div>
                )}
                {dashboard.approvals.map((appr) => {
                  const isRestricted = appr.riskLevel === 'level_3_restricted';
                  return (
                    <div key={appr.id} className="rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)]/40 p-5 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-[14.5px] font-semibold">{appr.actionSummary}</h3>
                          <p className="text-[12.5px] text-[var(--clavion-ink-muted)] mt-0.5">
                            {appr.targetApp} · {LEVEL_LABELS[appr.riskLevel]} · Status: {appr.status}
                          </p>
                        </div>
                        <span className="text-[11.5px] text-[var(--clavion-ink-subtle)] font-mono">#{appr.paramsHash.slice(0, 12)}</span>
                      </div>
                      <p className="text-[13.5px]">{appr.reason}</p>
                      <p className="text-[12.5px] text-[var(--clavion-ink-muted)]">
                        Consequence: {appr.consequence} · Expires {formatTime(appr.expiresAtMs)}
                      </p>
                      <pre className="rounded-xl bg-[var(--clavion-bg)] border border-[var(--clavion-border)] p-3.5 text-[12px] overflow-x-auto">
                        {JSON.stringify(appr.params, null, 2)}
                      </pre>
                      {appr.status === 'pending' && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button type="button" disabled={isRestricted || busyId !== null} onClick={() => void handleApprovalDecision(appr.id, 'approve', appr.paramsHash)} className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] text-[13px] font-medium cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed">
                            <Check className="w-4 h-4" />
                            <span>{isRestricted ? 'Blocked (Level 3)' : 'Approve action'}</span>
                          </button>
                          <button type="button" disabled={busyId !== null} onClick={() => void handleApprovalDecision(appr.id, 'reject')} className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-[13px] font-medium hover:bg-[var(--clavion-surface-hover)] cursor-pointer">
                            <X className="w-4 h-4" />
                            <span>Reject &amp; pause</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* TOOLS & SKILLS TAB — searchable real directory usable signed in or out */}
            {tab === 'tools' && (
              <div className="space-y-12">
                {/* Searchable 500 Master Skills */}
                <div className="space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
                    <div>
                      <h3 className="text-[18px] font-semibold tracking-tight">
                        Master Skills Directory
                      </h3>
                      <p className="text-[13.5px] text-[var(--clavion-ink-muted)] mt-1 tabular-nums">
                        {MASTER_SKILL_STATS.totalSkills} specialist playbooks across {MASTER_SKILL_STATS.totalDomains} domains. Select any skill to load it into chat.
                      </p>
                    </div>
                    <span className="text-[12.5px] text-[var(--clavion-ink-subtle)] tabular-nums shrink-0">
                      Showing {Math.min(filteredSkills.length, 40)} of {filteredSkills.length}
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-[var(--clavion-ink-subtle)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={skillQuery}
                        onChange={(e) => setSkillQuery(e.target.value)}
                        placeholder="Search skills (e.g. SaaS, SQL, security, SEO, finance)…"
                        className="w-full h-10 pl-10 pr-3 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-[13.5px] focus:outline-none focus:border-[var(--clavion-ink)]/40"
                      />
                    </div>
                    <select
                      aria-label="Filter skills by domain"
                      value={skillDomain}
                      onChange={(e) => setSkillDomain(e.target.value)}
                      className="h-10 px-3 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-[13px] text-[var(--clavion-ink)] sm:w-[220px] focus:outline-none focus:border-[var(--clavion-ink)]/40"
                    >
                      <option value="all">All domains ({MASTER_SKILL_STATS.totalDomains})</option>
                      {MASTER_SKILL_DOMAINS.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.shortLabel} (25)
                        </option>
                      ))}
                    </select>
                  </div>

                  {filteredSkills.length === 0 ? (
                    <div className="py-12 text-center text-[13.5px] text-[var(--clavion-ink-muted)] border-y border-[var(--clavion-border)]">
                      No skills matched &ldquo;{skillQuery}&rdquo;.
                    </div>
                  ) : (
                    <div className="divide-y divide-[var(--clavion-border)] border-y border-[var(--clavion-border)]">
                      {filteredSkills.slice(0, 40).map((skill) => (
                        <button
                          key={skill.id}
                          type="button"
                          onClick={() => {
                            setChatInput(skill.promptTemplate);
                            setTab('chat');
                            requestAnimationFrame(() => textareaRef.current?.focus());
                          }}
                          className="group w-full flex items-center justify-between gap-4 py-3.5 px-2 text-left hover:bg-[var(--clavion-surface-hover)]/45 transition-colors cursor-pointer"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-baseline gap-2 min-w-0">
                              <span className="text-[14px] font-medium text-[var(--clavion-ink)] truncate">
                                {skill.name}
                              </span>
                              <span className="text-[12px] text-[var(--clavion-ink-subtle)] shrink-0">
                                {skill.domainTitle}
                              </span>
                            </div>
                            <p className="text-[12.5px] text-[var(--clavion-ink-muted)] leading-snug line-clamp-1">
                              {skill.summary}
                            </p>
                          </div>
                          <span className="text-[12px] font-medium text-[var(--clavion-ink-subtle)] group-hover:text-[var(--clavion-ink)] shrink-0 whitespace-nowrap">
                            Use skill
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Live Agent Tools Table */}
                <div className="space-y-4">
                  <div>
                    <h3 className="text-[18px] font-semibold tracking-tight">
                      Execution Tools
                    </h3>
                    <p className="text-[13.5px] text-[var(--clavion-ink-muted)] mt-1">
                      Server-side tools available inside Chat and background tasks, with explicit permission boundaries.
                    </p>
                  </div>

                  <div className="divide-y divide-[var(--clavion-border)] border-y border-[var(--clavion-border)]">
                    {dashboard?.tools
                      ? dashboard.tools.map((tool) => (
                          <div
                            key={tool.id}
                            className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 py-3.5"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="text-[14px] font-medium text-[var(--clavion-ink)]">
                                {tool.name}
                              </div>
                              <p className="text-[12.5px] text-[var(--clavion-ink-muted)]">
                                {tool.description}
                              </p>
                            </div>
                            <div className="text-[12px] text-[var(--clavion-ink-subtle)] shrink-0 tabular-nums whitespace-nowrap">
                              {tool.availability === 'available'
                                ? 'Auto'
                                : tool.availability === 'requires_oauth'
                                  ? 'Approval + OAuth'
                                  : 'Restricted'}
                              {tool.timeoutMs > 0 ? ` · ${Math.round(tool.timeoutMs / 1000)}s` : ''}
                            </div>
                          </div>
                        ))
                      : PUBLIC_TOOL_SUMMARY.map((t) => (
                          <div
                            key={t.name}
                            className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 py-3.5"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="text-[14px] font-medium text-[var(--clavion-ink)]">
                                {t.name}
                              </div>
                              <p className="text-[12.5px] text-[var(--clavion-ink-muted)]">
                                {t.detail}
                              </p>
                            </div>
                            <div className="text-[12px] text-[var(--clavion-ink-subtle)] shrink-0 whitespace-nowrap">
                              {t.access}
                            </div>
                          </div>
                        ))}
                  </div>
                </div>
              </div>
            )}

            {/* MEMORY TAB */}
            {tab === 'memory' && dashboard && (
              <div className="space-y-6">
                <form onSubmit={handleAddMemory} className="flex flex-col sm:flex-row gap-2.5">
                  <select value={newMemoryCat} onChange={(e) => setNewMemoryCat(e.target.value as AgentMemoryRecord['category'])} className="min-h-[42px] px-3 rounded-xl bg-[var(--clavion-surface)] border border-[var(--clavion-border)] text-[13px]">
                    <option value="project">Project</option>
                    <option value="preference">Preference</option>
                    <option value="workflow">Workflow</option>
                    <option value="decision">Decision</option>
                  </select>
                  <input type="text" value={newMemoryText} onChange={(e) => setNewMemoryText(e.target.value)} placeholder="Add a durable preference or project fact for your agent…" className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[var(--clavion-surface)] border border-[var(--clavion-border)] text-[13.5px]" />
                  <button type="submit" disabled={busyId !== null || newMemoryText.trim().length < 3} className="min-h-[42px] px-5 rounded-xl bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] text-[13.5px] font-medium cursor-pointer disabled:opacity-50 shrink-0">Save</button>
                </form>

                {dashboard.memories.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[var(--clavion-border)] py-14 text-center text-[13.5px] text-[var(--clavion-ink-muted)]">No agent memories stored yet.</div>
                ) : (
                  <div className="space-y-3">
                    {dashboard.memories.map((mem) => (
                      <div key={mem.id} className="rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)]/40 p-4">
                        {editingMemoryId === mem.id ? (
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input type="text" value={editingMemoryDraft} onChange={(e) => setEditingMemoryDraft(e.target.value)} className="flex-1 min-h-[38px] px-3 rounded-lg bg-[var(--clavion-bg)] border border-[var(--clavion-border)] text-[13px]" />
                            <div className="flex gap-2">
                              <button type="button" onClick={() => void handleUpdateMemory(mem.id, { content: editingMemoryDraft })} className="min-h-[38px] px-3 rounded-lg bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] text-[12.5px] cursor-pointer">Save</button>
                              <button type="button" onClick={() => setEditingMemoryId(null)} className="min-h-[38px] px-3 rounded-lg border border-[var(--clavion-border)] text-[12.5px] cursor-pointer">Cancel</button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                            <div className="min-w-0">
                              <div className={`text-[13.5px] ${mem.active ? '' : 'opacity-50 line-through'}`}>{mem.content}</div>
                              <div className="text-[12px] text-[var(--clavion-ink-muted)] mt-0.5 capitalize">{mem.category} · {mem.active ? 'Active' : 'Disabled'}</div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button type="button" onClick={() => void handleUpdateMemory(mem.id, { active: !mem.active })} className="min-h-[34px] px-2.5 rounded-lg border border-[var(--clavion-border)] text-[12px] hover:bg-[var(--clavion-surface-hover)] cursor-pointer">{mem.active ? 'Disable' : 'Enable'}</button>
                              <button type="button" onClick={() => { setEditingMemoryId(mem.id); setEditingMemoryDraft(mem.content); }} className="min-h-[34px] px-2.5 rounded-lg border border-[var(--clavion-border)] text-[12px] hover:bg-[var(--clavion-surface-hover)] cursor-pointer">Edit</button>
                              <button type="button" onClick={() => void handleDeleteMemory(mem.id)} aria-label="Delete memory" className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-[var(--clavion-ink-muted)] hover:text-red-500 hover:bg-[var(--clavion-surface-hover)] cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* SETTINGS TAB */}
            {tab === 'settings' && dashboard && (
              <form onSubmit={handleSaveConfig} className="space-y-6 max-w-2xl">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="space-y-1 text-[12.5px] text-[var(--clavion-ink-muted)]">
                    <span>Agent name</span>
                    <input type="text" value={configDraft.agentName ?? dashboard.config.agentName} onChange={(e) => setConfigDraft((p) => ({ ...p, agentName: e.target.value }))} className="w-full min-h-[42px] px-3.5 rounded-xl bg-[var(--clavion-surface)]/50 border border-[var(--clavion-border)] text-[13.5px] text-[var(--clavion-ink)]" />
                  </label>
                  <label className="space-y-1 text-[12.5px] text-[var(--clavion-ink-muted)]">
                    <span>Communication style</span>
                    <select value={configDraft.communicationStyle ?? dashboard.config.communicationStyle} onChange={(e) => setConfigDraft((p) => ({ ...p, communicationStyle: e.target.value as AgentConfigRecord['communicationStyle'] }))} className="w-full min-h-[42px] px-3.5 rounded-xl bg-[var(--clavion-surface)]/50 border border-[var(--clavion-border)] text-[13.5px] text-[var(--clavion-ink)]">
                      <option value="concise">Concise</option>
                      <option value="balanced">Balanced</option>
                      <option value="detailed">Detailed</option>
                      <option value="executive">Executive</option>
                    </select>
                  </label>
                  <label className="space-y-1 text-[12.5px] text-[var(--clavion-ink-muted)]">
                    <span>Preferred language</span>
                    <input type="text" value={configDraft.preferredLanguage ?? dashboard.config.preferredLanguage} onChange={(e) => setConfigDraft((p) => ({ ...p, preferredLanguage: e.target.value }))} className="w-full min-h-[42px] px-3.5 rounded-xl bg-[var(--clavion-surface)]/50 border border-[var(--clavion-border)] text-[13.5px] text-[var(--clavion-ink)]" />
                  </label>
                  <label className="space-y-1 text-[12.5px] text-[var(--clavion-ink-muted)]">
                    <span>Default timezone</span>
                    <input type="text" value={configDraft.timezone ?? dashboard.config.timezone} onChange={(e) => setConfigDraft((p) => ({ ...p, timezone: e.target.value }))} className="w-full min-h-[42px] px-3.5 rounded-xl bg-[var(--clavion-surface)]/50 border border-[var(--clavion-border)] text-[13.5px] text-[var(--clavion-ink)]" />
                  </label>
                  <label className="space-y-1 text-[12.5px] text-[var(--clavion-ink-muted)]">
                    <span>Notifications</span>
                    <select value={configDraft.notificationMode ?? dashboard.config.notificationMode} onChange={(e) => setConfigDraft((p) => ({ ...p, notificationMode: e.target.value as AgentNotificationMode }))} className="w-full min-h-[42px] px-3.5 rounded-xl bg-[var(--clavion-surface)]/50 border border-[var(--clavion-border)] text-[13.5px] text-[var(--clavion-ink)]">
                      <option value="immediate">Immediate</option>
                      <option value="important_only">Important only (approvals &amp; failures)</option>
                      <option value="digest">Digest</option>
                      <option value="disabled">Disabled</option>
                    </select>
                  </label>
                  <label className="space-y-1 text-[12.5px] text-[var(--clavion-ink-muted)]">
                    <span>Max steps per task (2–10)</span>
                    <input type="number" min={2} max={10} value={configDraft.maxStepsPerTask ?? dashboard.config.maxStepsPerTask} onChange={(e) => setConfigDraft((p) => ({ ...p, maxStepsPerTask: Number(e.target.value) || 6 }))} className="w-full min-h-[42px] px-3.5 rounded-xl bg-[var(--clavion-surface)]/50 border border-[var(--clavion-border)] text-[13.5px] text-[var(--clavion-ink)]" />
                  </label>
                </div>

                <div className="space-y-2.5">
                  <div className="text-[12.5px] text-[var(--clavion-ink-muted)]">Enabled automatic tools</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {dashboard.tools.filter((t) => t.permissionLevel === 'level_1_auto').map((tool) => {
                      const enabledList = configDraft.enabledToolIds ?? dashboard.config.enabledToolIds;
                      const checked = enabledList.includes(tool.id);
                      return (
                        <label key={tool.id} className="flex items-center gap-2.5 px-3.5 min-h-[42px] rounded-xl bg-[var(--clavion-surface)]/40 border border-[var(--clavion-border)] text-[13px] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              const next = e.target.checked ? Array.from(new Set([...enabledList, tool.id])) : enabledList.filter((id) => id !== tool.id);
                              setConfigDraft((p) => ({ ...p, enabledToolIds: next }));
                            }}
                            className="accent-[var(--clavion-accent)]"
                          />
                          <span className="truncate">{tool.name}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <button type="submit" disabled={savingConfig} className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] text-[13.5px] font-medium cursor-pointer disabled:opacity-60">
                  {savingConfig && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Save preferences</span>
                </button>
              </form>
            )}

            {/* ALERTS TAB */}
            {tab === 'alerts' && dashboard && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] text-[var(--clavion-ink-muted)]">{dashboard.summary.unreadNotifications} unread alert(s)</span>
                  {dashboard.summary.unreadNotifications > 0 && (
                    <button type="button" onClick={() => void handleReadNotification()} className="text-[12.5px] font-medium text-[var(--clavion-accent-ink)] hover:underline cursor-pointer">Mark all read</button>
                  )}
                </div>
                {dashboard.notifications.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[var(--clavion-border)] py-14 text-center text-[13.5px] text-[var(--clavion-ink-muted)]">No agent notifications yet.</div>
                ) : (
                  dashboard.notifications.map((n) => (
                    <div key={n.id} className={`rounded-2xl border border-[var(--clavion-border)] p-4 flex items-start justify-between gap-3 ${n.read ? 'bg-[var(--clavion-bg)] opacity-75' : 'bg-[var(--clavion-surface)]/50'}`}>
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-medium">{n.title}</div>
                        <div className="text-[12.5px] text-[var(--clavion-ink-muted)] mt-0.5">{n.body}</div>
                        <div className="text-[11px] text-[var(--clavion-ink-subtle)] mt-1">{formatTime(n.createdAtMs)}</div>
                      </div>
                      {!n.read && (
                        <button type="button" onClick={() => void handleReadNotification(n.id)} className="text-[12px] text-[var(--clavion-accent-ink)] hover:underline shrink-0 cursor-pointer">Read</button>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
