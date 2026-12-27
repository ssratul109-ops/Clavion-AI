import type { User } from 'firebase/auth';
import {
  Bell,
  Bot,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  LogIn,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { authFetch } from '../lib/adminApi';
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
import { MarkdownRenderer } from './MarkdownRenderer';

type AgentTab = 'tasks' | 'approvals' | 'tools' | 'memory' | 'settings' | 'alerts';
type TaskFilter = 'all' | 'active' | 'scheduled' | 'awaiting_approval' | 'paused' | 'completed' | 'failed';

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
  const [tab, setTab] = useState<AgentTab>('tasks');
  const [dashboard, setDashboard] = useState<AgentDashboardPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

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
        setConfigDraft((prev) =>
          Object.keys(prev).length === 0 ? { ...data.config } : prev,
        );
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
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !user) return;
    setConfigDraft({});
    void loadDashboard(false);
    // Poll only while panel is open to reflect live server-side worker progress
    const timer = window.setInterval(() => {
      void loadDashboard(true);
      if (expandedTaskId) void loadTaskLogs(expandedTaskId);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [open, user, loadDashboard, expandedTaskId, loadTaskLogs]);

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
  const navItems: Array<{ id: AgentTab; label: string; icon: typeof Bot; count?: number }> = [
    { id: 'tasks', label: 'Tasks', icon: Bot, count: summary?.activeCount || undefined },
    {
      id: 'approvals',
      label: 'Approvals',
      icon: ShieldAlert,
      count: summary?.awaitingApprovalCount || undefined,
    },
    { id: 'tools', label: 'Tools', icon: Wrench },
    { id: 'memory', label: 'Memory', icon: CheckCircle2 },
    { id: 'settings', label: 'Settings', icon: Settings },
    {
      id: 'alerts',
      label: 'Alerts',
      icon: Bell,
      count: summary?.unreadNotifications || undefined,
    },
  ];

  return (
    <section
      className="flex-1 min-h-0 min-w-0 w-full flex flex-col bg-[var(--clavion-bg)] text-[var(--clavion-ink)] overflow-hidden"
      aria-label="Clavion Agent Workspace"
    >
      <div className="flex-1 min-h-0 w-full flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 h-[52px] border-b border-[var(--clavion-border)] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)] flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex items-baseline gap-2">
              <h2 className="text-[15px] font-semibold tracking-tight truncate">Clavion Agent</h2>
              <p className="hidden sm:block text-[12px] text-[var(--clavion-ink-muted)] truncate">
                {dashboard?.workerStatus.running
                  ? 'Persistent background worker active'
                  : 'Autonomous tasks, schedules & approvals'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {user && (
              <button
                type="button"
                onClick={() => void loadDashboard(false)}
                aria-label="Refresh agent workspace"
                className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Back to chat"
              className="inline-flex items-center gap-1.5 px-2.5 min-h-[36px] rounded-lg text-[13px] font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span className="hidden sm:inline">Close</span>
            </button>
          </div>
        </div>

        {/* Unauthenticated gate */}
        {!user ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-12 gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[var(--clavion-surface)] border border-[var(--clavion-border)] flex items-center justify-center">
              <ShieldCheck className="w-6 h-6 text-[var(--clavion-accent-ink)]" />
            </div>
            <div className="max-w-md space-y-1.5">
              <h3 className="text-[18px] font-semibold">Sign in to run Clavion Agent</h3>
              <p className="text-[14px] text-[var(--clavion-ink-muted)] leading-relaxed">
                Background tasks, recurring schedules, approval requests, and agent memories are
                saved securely to your account on the server so they keep working after you close
                the browser.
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
        ) : (
          <>
            {/* Tab Bar */}
            <div
              role="tablist"
              aria-label="Agent workspace sections"
              className="flex items-center gap-1 px-3 sm:px-6 border-b border-[var(--clavion-border)] overflow-x-auto no-scrollbar shrink-0"
            >
              {navItems.map(({ id, label, icon: Icon, count }) => {
                const active = tab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setTab(id)}
                    className={`relative flex items-center gap-2 px-3 min-h-[44px] text-[13.5px] font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0 border-b-2 ${
                      active
                        ? 'border-[var(--clavion-accent)] text-[var(--clavion-ink)]'
                        : 'border-transparent text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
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

            {/* Inline status banner */}
            {(error || notice) && (
              <div
                className={`px-4 sm:px-6 py-2.5 text-[13px] border-b border-[var(--clavion-border)] flex items-center justify-between gap-2 shrink-0 ${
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

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-5 min-h-0">
              {loading && !dashboard ? (
                <div className="flex items-center justify-center py-16 text-[var(--clavion-ink-muted)] gap-2 text-[14px]">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading agent workspace…</span>
                </div>
              ) : null}

              {/* TASKS TAB */}
              {tab === 'tasks' && dashboard && (
                <div className="space-y-5">
                  {/* Compact summary row */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {[
                      { label: 'Active', val: dashboard.summary.activeCount },
                      { label: 'Scheduled', val: dashboard.summary.scheduledCount },
                      { label: 'Needs approval', val: dashboard.summary.awaitingApprovalCount },
                      { label: 'Completed', val: dashboard.summary.completedCount },
                    ].map((stat) => (
                      <div
                        key={stat.label}
                        className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3.5 py-2.5"
                      >
                        <div className="text-[12px] text-[var(--clavion-ink-muted)]">{stat.label}</div>
                        <div className="text-[20px] font-semibold tabular-nums mt-0.5">{stat.val}</div>
                      </div>
                    ))}
                  </div>

                  {/* New task composer */}
                  <div className="rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setShowNewTask((v) => !v)}
                      className="w-full flex items-center justify-between px-4 min-h-[44px] text-[14px] font-medium hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Plus className="w-4 h-4" />
                        <span>New autonomous task</span>
                      </span>
                      <span className="text-[12px] text-[var(--clavion-ink-muted)]">
                        {showNewTask ? 'Hide' : 'Expand'}
                      </span>
                    </button>

                    {showNewTask && (
                      <form onSubmit={handleCreateTask} className="p-4 pt-2 border-t border-[var(--clavion-border)] space-y-3">
                        <input
                          type="text"
                          value={taskTitle}
                          onChange={(e) => setTaskTitle(e.target.value)}
                          placeholder="Short title (optional)"
                          className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--clavion-bg)] border border-[var(--clavion-border)] text-[14px] focus:outline-2 focus:outline-[var(--clavion-accent)]"
                        />
                        <textarea
                          rows={3}
                          value={taskObjective}
                          onChange={(e) => setTaskObjective(e.target.value)}
                          placeholder="Example: Research the latest AI product releases this week and summarize key takeaways with sources."
                          className="w-full px-3 py-2.5 rounded-xl bg-[var(--clavion-bg)] border border-[var(--clavion-border)] text-[14px] leading-relaxed resize-y focus:outline-2 focus:outline-[var(--clavion-accent)]"
                        />

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <label className="space-y-1 text-[12px] text-[var(--clavion-ink-muted)]">
                            <span>Schedule</span>
                            <select
                              value={scheduleType}
                              onChange={(e) => setScheduleType(e.target.value as AgentScheduleType)}
                              className="w-full min-h-[40px] px-2.5 rounded-xl bg-[var(--clavion-bg)] border border-[var(--clavion-border)] text-[13.5px] text-[var(--clavion-ink)]"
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
                                className="w-full min-h-[40px] px-2.5 rounded-xl bg-[var(--clavion-bg)] border border-[var(--clavion-border)] text-[13.5px] text-[var(--clavion-ink)]"
                              />
                            </label>
                          )}

                          {(scheduleType === 'daily' ||
                            scheduleType === 'weekly' ||
                            scheduleType === 'monthly') && (
                            <label className="space-y-1 text-[12px] text-[var(--clavion-ink-muted)]">
                              <span>Time of day</span>
                              <input
                                type="time"
                                value={timeOfDay}
                                onChange={(e) => setTimeOfDay(e.target.value)}
                                className="w-full min-h-[40px] px-2.5 rounded-xl bg-[var(--clavion-bg)] border border-[var(--clavion-border)] text-[13.5px] text-[var(--clavion-ink)]"
                              />
                            </label>
                          )}

                          {scheduleType === 'weekly' && (
                            <label className="space-y-1 text-[12px] text-[var(--clavion-ink-muted)]">
                              <span>Day of week</span>
                              <select
                                value={dayOfWeek}
                                onChange={(e) => setDayOfWeek(Number(e.target.value))}
                                className="w-full min-h-[40px] px-2.5 rounded-xl bg-[var(--clavion-bg)] border border-[var(--clavion-border)] text-[13.5px] text-[var(--clavion-ink)]"
                              >
                                {['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map(
                                  (day, idx) => (
                                    <option key={day} value={idx}>
                                      {day}
                                    </option>
                                  ),
                                )}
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
                                className="w-full min-h-[40px] px-2.5 rounded-xl bg-[var(--clavion-bg)] border border-[var(--clavion-border)] text-[13.5px] text-[var(--clavion-ink)]"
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
                                placeholder="UTC"
                                className="w-full min-h-[40px] px-2.5 rounded-xl bg-[var(--clavion-bg)] border border-[var(--clavion-border)] text-[13.5px] text-[var(--clavion-ink)]"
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
                            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] text-[13.5px] font-medium hover:opacity-92 transition-opacity cursor-pointer disabled:opacity-50 shrink-0"
                          >
                            {creatingTask ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                            <span>{scheduleType === 'once' ? 'Queue task' : 'Save schedule'}</span>
                          </button>
                        </div>
                      </form>
                    )}
                  </div>

                  {/* Filter strip */}
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                    {(
                      [
                        ['all', 'All'],
                        ['active', 'Active'],
                        ['scheduled', 'Scheduled'],
                        ['awaiting_approval', 'Needs approval'],
                        ['paused', 'Paused'],
                        ['completed', 'Completed'],
                        ['failed', 'Failed'],
                      ] as Array<[TaskFilter, string]>
                    ).map(([key, label]) => (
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

                  {/* Task list */}
                  {filteredTasks.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[var(--clavion-border)] py-10 px-4 text-center text-[13.5px] text-[var(--clavion-ink-muted)]">
                      No tasks match this filter yet.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {filteredTasks.map((task) => {
                        const expanded = expandedTaskId === task.id;
                        const completedCount = task.planSteps.filter(
                          (s) => s.status === 'completed' || s.status === 'skipped',
                        ).length;
                        const totalCount = task.planSteps.length;
                        const pct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : task.status === 'completed' ? 100 : 0;
                        const logs = taskLogs[task.id] || [];

                        return (
                          <div
                            key={task.id}
                            className="rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] overflow-hidden"
                          >
                            <div className="p-4 space-y-2.5">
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
                                  <p className="text-[13px] text-[var(--clavion-ink-muted)] line-clamp-2 mt-0.5">
                                    {task.objective}
                                  </p>
                                </button>

                                <div className="flex items-center gap-1 shrink-0">
                                  {(task.status === 'queued' ||
                                    task.status === 'running' ||
                                    task.status === 'planning' ||
                                    task.status === 'awaiting_approval') && (
                                    <button
                                      type="button"
                                      disabled={busyId !== null}
                                      onClick={() => void handleTaskAction(task.id, 'pause')}
                                      title="Pause task"
                                      aria-label="Pause task"
                                      className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                                    >
                                      <Pause className="w-4 h-4" />
                                    </button>
                                  )}
                                  {task.status === 'paused' && (
                                    <button
                                      type="button"
                                      disabled={busyId !== null}
                                      onClick={() => void handleTaskAction(task.id, 'resume')}
                                      title="Resume task"
                                      aria-label="Resume task"
                                      className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-[var(--clavion-accent-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                                    >
                                      <Play className="w-4 h-4" />
                                    </button>
                                  )}
                                  {(task.status === 'failed' || task.status === 'cancelled') && (
                                    <button
                                      type="button"
                                      disabled={busyId !== null}
                                      onClick={() => void handleTaskAction(task.id, 'retry')}
                                      title="Retry task"
                                      aria-label="Retry task"
                                      className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                                    >
                                      <RotateCcw className="w-4 h-4" />
                                    </button>
                                  )}
                                  {task.status !== 'cancelled' && task.status !== 'completed' && (
                                    <button
                                      type="button"
                                      disabled={busyId !== null}
                                      onClick={() => void handleTaskAction(task.id, 'cancel')}
                                      title="Cancel task"
                                      aria-label="Cancel task"
                                      className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-[var(--clavion-ink-muted)] hover:text-red-500 hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                                    >
                                      <XCircle className="w-4 h-4" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    disabled={busyId !== null}
                                    onClick={() => void handleTaskAction(task.id, 'delete')}
                                    title="Delete task"
                                    aria-label="Delete task"
                                    className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-[var(--clavion-ink-muted)] hover:text-red-500 hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>

                              {/* Progress & metadata */}
                              <div className="space-y-1.5">
                                {totalCount > 0 && (
                                  <div className="h-1.5 rounded-full bg-[var(--clavion-border)] overflow-hidden">
                                    <div
                                      className="h-full bg-[var(--clavion-accent)] transition-all duration-300"
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                )}
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--clavion-ink-muted)]">
                                  {totalCount > 0 && (
                                    <span className="tabular-nums">
                                      {completedCount}/{totalCount} steps
                                    </span>
                                  )}
                                  {task.scheduleType && task.scheduleType !== 'once' && (
                                    <span className="inline-flex items-center gap-1">
                                      <Clock className="w-3.5 h-3.5" />
                                      {task.scheduleType} · {task.timezone}
                                      {task.nextRunAtMs ? ` · Next ${formatTime(task.nextRunAtMs, task.timezone)}` : ''}
                                    </span>
                                  )}
                                  <span>Runs: {task.runCount}</span>
                                  {task.errorMessage && (
                                    <span className="text-red-600 dark:text-red-400">{task.errorMessage}</span>
                                  )}
                                </div>
                              </div>
                            </div>

                            {expanded && (
                              <div className="border-t border-[var(--clavion-border)] bg-[var(--clavion-bg)]/60 p-4 space-y-4">
                                {task.planSteps.length > 0 && (
                                  <div className="space-y-1.5">
                                    <h4 className="text-[12px] font-semibold uppercase tracking-wide text-[var(--clavion-ink-muted)]">
                                      Execution Plan
                                    </h4>
                                    <ol className="space-y-1.5">
                                      {task.planSteps.map((step) => (
                                        <li
                                          key={step.index}
                                          className="flex items-start justify-between gap-3 text-[13px] rounded-lg px-3 py-2 bg-[var(--clavion-surface)] border border-[var(--clavion-border)]"
                                        >
                                          <div className="min-w-0">
                                            <div className="font-medium">
                                              {step.index + 1}. {step.title}
                                            </div>
                                            <div className="text-[12px] text-[var(--clavion-ink-muted)]">
                                              {LEVEL_LABELS[step.permissionLevel]} · Tool: {step.toolId}
                                            </div>
                                            {step.error && (
                                              <div className="text-[12px] text-red-600 dark:text-red-400 mt-0.5">
                                                {step.error}
                                              </div>
                                            )}
                                          </div>
                                          <span className="text-[12px] capitalize text-[var(--clavion-ink-muted)] shrink-0">
                                            {step.status.replace('_', ' ')}
                                          </span>
                                        </li>
                                      ))}
                                    </ol>
                                  </div>
                                )}

                                {task.resultMarkdown && (
                                  <div className="space-y-1.5">
                                    <h4 className="text-[12px] font-semibold uppercase tracking-wide text-[var(--clavion-ink-muted)]">
                                      Deliverable
                                    </h4>
                                    <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 text-[13.5px]">
                                      <MarkdownRenderer content={task.resultMarkdown} />
                                    </div>
                                  </div>
                                )}

                                <div className="space-y-1.5">
                                  <h4 className="text-[12px] font-semibold uppercase tracking-wide text-[var(--clavion-ink-muted)]">
                                    Activity Timeline
                                  </h4>
                                  {logs.length === 0 ? (
                                    <p className="text-[12.5px] text-[var(--clavion-ink-muted)]">
                                      No activity recorded yet.
                                    </p>
                                  ) : (
                                    <ul className="space-y-1.5">
                                      {logs.map((entry) => (
                                        <li
                                          key={entry.id}
                                          className="text-[12.5px] flex items-start justify-between gap-3 py-1 border-b border-[var(--clavion-border)]/60 last:border-b-0"
                                        >
                                          <div className="min-w-0">
                                            <span className="font-medium">{entry.title}</span>
                                            <span className="text-[var(--clavion-ink-muted)]"> — {entry.detail}</span>
                                          </div>
                                          <span className="text-[11px] text-[var(--clavion-ink-subtle)] shrink-0 tabular-nums">
                                            {formatTime(entry.createdAtMs)}
                                          </span>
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
                <div className="space-y-4">
                  <div className="text-[13px] text-[var(--clavion-ink-muted)]">
                    Every sensitive external write pauses here with exact parameters bound to a
                    SHA-256 hash and expiration window. Level 3 restricted actions are blocked from
                    autonomous execution.
                  </div>

                  {pendingApprovals.length === 0 && (
                    <div className="rounded-2xl border border-dashed border-[var(--clavion-border)] py-10 text-center text-[13.5px] text-[var(--clavion-ink-muted)]">
                      No pending approvals right now.
                    </div>
                  )}

                  {dashboard.approvals.map((appr) => {
                    const isRestricted = appr.riskLevel === 'level_3_restricted';
                    return (
                      <div
                        key={appr.id}
                        className="rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="text-[14.5px] font-semibold">{appr.actionSummary}</h3>
                            <p className="text-[12.5px] text-[var(--clavion-ink-muted)] mt-0.5">
                              {appr.targetApp} · {LEVEL_LABELS[appr.riskLevel]} · Status: {appr.status}
                            </p>
                          </div>
                          <span className="text-[11.5px] text-[var(--clavion-ink-subtle)] font-mono">
                            #{appr.paramsHash.slice(0, 12)}
                          </span>
                        </div>

                        <p className="text-[13px]">{appr.reason}</p>
                        <p className="text-[12.5px] text-[var(--clavion-ink-muted)]">
                          Consequence: {appr.consequence} · Expires {formatTime(appr.expiresAtMs)}
                        </p>

                        <pre className="rounded-xl bg-[var(--clavion-bg)] border border-[var(--clavion-border)] p-3 text-[12px] overflow-x-auto">
                          {JSON.stringify(appr.params, null, 2)}
                        </pre>

                        {appr.status === 'pending' && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              disabled={isRestricted || busyId !== null}
                              onClick={() =>
                                void handleApprovalDecision(appr.id, 'approve', appr.paramsHash)
                              }
                              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] text-[13px] font-medium cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                            >
                              <Check className="w-4 h-4" />
                              <span>{isRestricted ? 'Blocked (Level 3)' : 'Approve action'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyId !== null}
                              onClick={() => void handleApprovalDecision(appr.id, 'reject')}
                              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-[13px] font-medium hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                            >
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

              {/* TOOLS TAB */}
              {tab === 'tools' && dashboard && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {dashboard.tools.map((tool) => (
                    <div
                      key={tool.id}
                      className="rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-[14px] font-semibold">{tool.name}</h3>
                        <span className="text-[11.5px] font-medium text-[var(--clavion-accent-ink)] shrink-0">
                          {tool.availability === 'available'
                            ? 'Available'
                            : tool.availability === 'requires_oauth'
                              ? 'Needs OAuth'
                              : 'Restricted'}
                        </span>
                      </div>
                      <p className="text-[12.5px] text-[var(--clavion-ink-muted)]">{tool.description}</p>
                      <div className="text-[12px] text-[var(--clavion-ink-subtle)] pt-1">
                        {LEVEL_LABELS[tool.permissionLevel]} · Timeout:{' '}
                        {tool.timeoutMs > 0 ? `${Math.round(tool.timeoutMs / 1000)}s` : 'Blocked'}
                      </div>
                      <p className="text-[12px] text-[var(--clavion-ink-muted)]">{tool.availabilityNote}</p>
                    </div>
                  ))}
                </div>
              )}

              {/* MEMORY TAB */}
              {tab === 'memory' && dashboard && (
                <div className="space-y-4">
                  <form onSubmit={handleAddMemory} className="flex flex-col sm:flex-row gap-2">
                    <select
                      value={newMemoryCat}
                      onChange={(e) => setNewMemoryCat(e.target.value as AgentMemoryRecord['category'])}
                      className="min-h-[42px] px-3 rounded-xl bg-[var(--clavion-surface)] border border-[var(--clavion-border)] text-[13px]"
                    >
                      <option value="project">Project</option>
                      <option value="preference">Preference</option>
                      <option value="workflow">Workflow</option>
                      <option value="decision">Decision</option>
                    </select>
                    <input
                      type="text"
                      value={newMemoryText}
                      onChange={(e) => setNewMemoryText(e.target.value)}
                      placeholder="Add a durable preference or project fact for your agent…"
                      className="flex-1 min-h-[42px] px-3 rounded-xl bg-[var(--clavion-surface)] border border-[var(--clavion-border)] text-[13.5px]"
                    />
                    <button
                      type="submit"
                      disabled={busyId !== null || newMemoryText.trim().length < 3}
                      className="min-h-[42px] px-4 rounded-xl bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] text-[13.5px] font-medium cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      Save
                    </button>
                  </form>

                  {dashboard.memories.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[var(--clavion-border)] py-10 text-center text-[13.5px] text-[var(--clavion-ink-muted)]">
                      No agent memories stored yet.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {dashboard.memories.map((mem) => (
                        <div
                          key={mem.id}
                          className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3.5 space-y-2"
                        >
                          {editingMemoryId === mem.id ? (
                            <div className="flex flex-col sm:flex-row gap-2">
                              <input
                                type="text"
                                value={editingMemoryDraft}
                                onChange={(e) => setEditingMemoryDraft(e.target.value)}
                                className="flex-1 min-h-[38px] px-3 rounded-lg bg-[var(--clavion-bg)] border border-[var(--clavion-border)] text-[13px]"
                              />
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleUpdateMemory(mem.id, { content: editingMemoryDraft })
                                  }
                                  className="min-h-[38px] px-3 rounded-lg bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] text-[12.5px] cursor-pointer"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingMemoryId(null)}
                                  className="min-h-[38px] px-3 rounded-lg border border-[var(--clavion-border)] text-[12.5px] cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                              <div className="min-w-0">
                                <div className={`text-[13.5px] ${mem.active ? '' : 'opacity-50 line-through'}`}>
                                  {mem.content}
                                </div>
                                <div className="text-[12px] text-[var(--clavion-ink-muted)] mt-0.5 capitalize">
                                  {mem.category} · {mem.active ? 'Active' : 'Disabled'}
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => void handleUpdateMemory(mem.id, { active: !mem.active })}
                                  className="min-h-[34px] px-2.5 rounded-lg border border-[var(--clavion-border)] text-[12px] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                                >
                                  {mem.active ? 'Disable' : 'Enable'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingMemoryId(mem.id);
                                    setEditingMemoryDraft(mem.content);
                                  }}
                                  className="min-h-[34px] px-2.5 rounded-lg border border-[var(--clavion-border)] text-[12px] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteMemory(mem.id)}
                                  aria-label="Delete memory"
                                  className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-[var(--clavion-ink-muted)] hover:text-red-500 hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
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
                <form onSubmit={handleSaveConfig} className="space-y-4 max-w-2xl">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="space-y-1 text-[12.5px] text-[var(--clavion-ink-muted)]">
                      <span>Agent name</span>
                      <input
                        type="text"
                        value={configDraft.agentName ?? dashboard.config.agentName}
                        onChange={(e) => setConfigDraft((p) => ({ ...p, agentName: e.target.value }))}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--clavion-surface)] border border-[var(--clavion-border)] text-[13.5px] text-[var(--clavion-ink)]"
                      />
                    </label>
                    <label className="space-y-1 text-[12.5px] text-[var(--clavion-ink-muted)]">
                      <span>Communication style</span>
                      <select
                        value={configDraft.communicationStyle ?? dashboard.config.communicationStyle}
                        onChange={(e) =>
                          setConfigDraft((p) => ({
                            ...p,
                            communicationStyle: e.target.value as AgentConfigRecord['communicationStyle'],
                          }))
                        }
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--clavion-surface)] border border-[var(--clavion-border)] text-[13.5px] text-[var(--clavion-ink)]"
                      >
                        <option value="concise">Concise</option>
                        <option value="balanced">Balanced</option>
                        <option value="detailed">Detailed</option>
                        <option value="executive">Executive</option>
                      </select>
                    </label>
                    <label className="space-y-1 text-[12.5px] text-[var(--clavion-ink-muted)]">
                      <span>Preferred language</span>
                      <input
                        type="text"
                        value={configDraft.preferredLanguage ?? dashboard.config.preferredLanguage}
                        onChange={(e) =>
                          setConfigDraft((p) => ({ ...p, preferredLanguage: e.target.value }))
                        }
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--clavion-surface)] border border-[var(--clavion-border)] text-[13.5px] text-[var(--clavion-ink)]"
                      />
                    </label>
                    <label className="space-y-1 text-[12.5px] text-[var(--clavion-ink-muted)]">
                      <span>Default timezone</span>
                      <input
                        type="text"
                        value={configDraft.timezone ?? dashboard.config.timezone}
                        onChange={(e) => setConfigDraft((p) => ({ ...p, timezone: e.target.value }))}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--clavion-surface)] border border-[var(--clavion-border)] text-[13.5px] text-[var(--clavion-ink)]"
                      />
                    </label>
                    <label className="space-y-1 text-[12.5px] text-[var(--clavion-ink-muted)]">
                      <span>Notifications</span>
                      <select
                        value={configDraft.notificationMode ?? dashboard.config.notificationMode}
                        onChange={(e) =>
                          setConfigDraft((p) => ({
                            ...p,
                            notificationMode: e.target.value as AgentNotificationMode,
                          }))
                        }
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--clavion-surface)] border border-[var(--clavion-border)] text-[13.5px] text-[var(--clavion-ink)]"
                      >
                        <option value="immediate">Immediate</option>
                        <option value="important_only">Important only (approvals &amp; failures)</option>
                        <option value="digest">Digest</option>
                        <option value="disabled">Disabled</option>
                      </select>
                    </label>
                    <label className="space-y-1 text-[12.5px] text-[var(--clavion-ink-muted)]">
                      <span>Max steps per task (2–10)</span>
                      <input
                        type="number"
                        min={2}
                        max={10}
                        value={configDraft.maxStepsPerTask ?? dashboard.config.maxStepsPerTask}
                        onChange={(e) =>
                          setConfigDraft((p) => ({
                            ...p,
                            maxStepsPerTask: Number(e.target.value) || 6,
                          }))
                        }
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--clavion-surface)] border border-[var(--clavion-border)] text-[13.5px] text-[var(--clavion-ink)]"
                      />
                    </label>
                  </div>

                  <div className="space-y-2">
                    <div className="text-[12.5px] text-[var(--clavion-ink-muted)]">Enabled automatic tools</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {dashboard.tools
                        .filter((t) => t.permissionLevel === 'level_1_auto')
                        .map((tool) => {
                          const enabledList =
                            configDraft.enabledToolIds ?? dashboard.config.enabledToolIds;
                          const checked = enabledList.includes(tool.id);
                          return (
                            <label
                              key={tool.id}
                              className="flex items-center gap-2.5 px-3 min-h-[42px] rounded-xl bg-[var(--clavion-surface)] border border-[var(--clavion-border)] text-[13px] cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  const next = e.target.checked
                                    ? Array.from(new Set([...enabledList, tool.id]))
                                    : enabledList.filter((id) => id !== tool.id);
                                  setConfigDraft((p) => ({ ...p, enabledToolIds: next }));
                                }}
                                className="accent-[var(--clavion-accent)]"
                              />
                              <span>{tool.name}</span>
                            </label>
                          );
                        })}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={savingConfig}
                    className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] text-[13.5px] font-medium cursor-pointer disabled:opacity-60"
                  >
                    {savingConfig && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>Save preferences</span>
                  </button>
                </form>
              )}

              {/* ALERTS TAB */}
              {tab === 'alerts' && dashboard && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] text-[var(--clavion-ink-muted)]">
                      {dashboard.summary.unreadNotifications} unread alert(s)
                    </span>
                    {dashboard.summary.unreadNotifications > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleReadNotification()}
                        className="text-[12.5px] font-medium text-[var(--clavion-accent-ink)] hover:underline cursor-pointer"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>

                  {dashboard.notifications.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[var(--clavion-border)] py-10 text-center text-[13.5px] text-[var(--clavion-ink-muted)]">
                      No agent notifications yet.
                    </div>
                  ) : (
                    dashboard.notifications.map((n) => (
                      <div
                        key={n.id}
                        className={`rounded-xl border border-[var(--clavion-border)] p-3.5 flex items-start justify-between gap-3 ${
                          n.read ? 'bg-[var(--clavion-bg)] opacity-75' : 'bg-[var(--clavion-surface)]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-[13.5px] font-medium">{n.title}</div>
                          <div className="text-[12.5px] text-[var(--clavion-ink-muted)] mt-0.5">{n.body}</div>
                          <div className="text-[11px] text-[var(--clavion-ink-subtle)] mt-1">
                            {formatTime(n.createdAtMs)}
                          </div>
                        </div>
                        {!n.read && (
                          <button
                            type="button"
                            onClick={() => void handleReadNotification(n.id)}
                            className="text-[12px] text-[var(--clavion-accent-ink)] hover:underline shrink-0 cursor-pointer"
                          >
                            Read
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
