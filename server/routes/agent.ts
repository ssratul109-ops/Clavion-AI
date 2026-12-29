import { Router, type Response } from 'express';
import {
  requireAuthenticatedUser,
  type AuthenticatedAdminRequest,
} from '../auth/adminMiddleware.ts';
import type {
  AgentMemoryRecord,
  AgentScheduleConfig,
  AgentScheduleType,
} from '../../src/types/agent.ts';
import {
  appendAgentLog,
  computeNextRunAtMs,
  createAgentMemory,
  createAgentTask,
  decideAgentApproval,
  deleteAgentMemory,
  deleteAgentTask,
  getAgentApprovalById,
  getAgentTaskById,
  getOrCreateAgentConfig,
  isValidTimezone,
  listAgentApprovals,
  listAgentMemories,
  listAgentNotifications,
  listAgentTasks,
  listTaskLogs,
  markAgentNotificationRead,
  markAllAgentNotificationsRead,
  updateAgentConfig,
  updateAgentMemory,
  updateAgentTaskInternal,
} from '../agent/store.ts';
import type { StreamEvent } from '../../src/types/clavion.ts';
import { runClavionStream, type HistoryTurn, type MemoryContextItem } from '../ai/engine.ts';
import { buildMasterSkillsSystemAddendum, MASTER_SKILL_STATS } from '../../shared/masterSkills.ts';
import { AGENT_TOOL_REGISTRY } from '../agent/toolRegistry.ts';
import { getAgentWorkerStatus } from '../agent/worker.ts';

const router = Router();

// Simple sliding-window rate limiter per authenticated user/IP
const rateBuckets = new Map<string, number[]>();
function checkAgentRateLimit(key: string, maxRequests = 90, windowMs = 60_000): boolean {
  const now = Date.now();
  const prev = rateBuckets.get(key) || [];
  const fresh = prev.filter((ts) => now - ts < windowMs);
  if (fresh.length >= maxRequests) {
    rateBuckets.set(key, fresh);
    return false;
  }
  fresh.push(now);
  rateBuckets.set(key, fresh);
  return true;
}

const VALID_SCHEDULE_TYPES = new Set<AgentScheduleType>([
  'once',
  'daily',
  'weekly',
  'monthly',
  'custom_minutes',
]);

const VALID_MEMORY_CATEGORIES = new Set<AgentMemoryRecord['category']>([
  'preference',
  'project',
  'workflow',
  'decision',
]);

function getUid(req: AuthenticatedAdminRequest, res: Response): string | null {
  const uid = req.authUser?.uid;
  if (!uid) {
    res.status(401).json({ error: 'Authentication required.' });
    return null;
  }
  if (!checkAgentRateLimit(uid)) {
    res.status(429).json({ error: 'Too many agent requests. Please wait a moment.' });
    return null;
  }
  return uid;
}

function sanitizeScheduleConfig(raw: unknown): AgentScheduleConfig {
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as Record<string, unknown>;
  const out: AgentScheduleConfig = {};
  if (typeof obj.timeOfDay === 'string' && /^\d{1,2}:\d{2}$/.test(obj.timeOfDay.trim())) {
    out.timeOfDay = obj.timeOfDay.trim();
  }
  if (typeof obj.dayOfWeek === 'number' && Number.isFinite(obj.dayOfWeek)) {
    out.dayOfWeek = Math.max(0, Math.min(6, Math.floor(obj.dayOfWeek)));
  }
  if (typeof obj.dayOfMonth === 'number' && Number.isFinite(obj.dayOfMonth)) {
    out.dayOfMonth = Math.max(1, Math.min(28, Math.floor(obj.dayOfMonth)));
  }
  if (typeof obj.intervalMinutes === 'number' && Number.isFinite(obj.intervalMinutes)) {
    out.intervalMinutes = Math.max(15, Math.min(60 * 24 * 30, Math.floor(obj.intervalMinutes)));
  }
  return out;
}

router.use(requireAuthenticatedUser);

router.post('/chat', async (req: AuthenticatedAdminRequest, res: Response) => {
  const uid = getUid(req, res);
  if (!uid) return;
  const body = (req.body || {}) as Record<string, unknown>;
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 12_000) : '';
  if (!prompt) {
    res.status(400).json({ error: 'Please enter a message for Clavion Agent.' });
    return;
  }

  const rawHistory = Array.isArray(body.history) ? body.history : [];
  const history: HistoryTurn[] = rawHistory
    .slice(-16)
    .map((item) => {
      const obj = (item || {}) as Record<string, unknown>;
      return {
        role: obj.role === 'assistant' ? 'assistant' : 'user',
        content: typeof obj.content === 'string' ? obj.content.slice(0, 6_000) : '',
      } as HistoryTurn;
    })
    .filter((m) => m.content.trim().length > 0);

  const cfg = getOrCreateAgentConfig(uid);
  const agentMemories: MemoryContextItem[] = listAgentMemories(uid, 40)
    .filter((m) => m.active)
    .map((m) => ({
      content: m.content,
      category: m.category === 'workflow' || m.category === 'decision' ? 'project' : m.category,
    }));

  const skillAddendum = buildMasterSkillsSystemAddendum(prompt);
  const customInstructions = [
    `You are ${cfg.agentName}, Clavion's full-capability personal AI agent.`,
    `You have access to all ${MASTER_SKILL_STATS.totalSkills} Clavion master skills across ${MASTER_SKILL_STATS.totalDomains} domains and all real built-in tools (live web search, webpage reader, stock images, open books, places & maps, GitHub & npm/PyPI inspection, code & security analysis, safe math, unit conversion, finance math, regex/diff, and memory).`,
    `Communication style: ${cfg.communicationStyle}. Preferred language: ${cfg.preferredLanguage}. User timezone: ${cfg.timezone}.`,
    'Respond clearly, solve the task completely end-to-end when possible, cite real sources when researching, and honestly note if an external write (like sending Gmail or creating a Google Calendar event) requires human approval + active Workspace OAuth.',
    skillAddendum || '',
  ]
    .filter(Boolean)
    .join('\n\n');

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const abortController = new AbortController();
  const onClose = () => {
    if (!res.writableEnded) abortController.abort();
  };
  res.on('close', onClose);

  const emit = (event: StreamEvent) => {
    if (res.writableEnded || res.destroyed) return;
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  };

  const safeAttachments = Array.isArray(body.attachments)
    ? body.attachments
        .slice(0, 50)
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item) => {
          const name = String(item.name || 'attachment').replace(/[\r\n\t]+/g, ' ').slice(0, 120);
          const mimeType = String(item.mimeType || 'application/octet-stream').toLowerCase().slice(0, 80);
          const size = typeof item.size === 'number' && Number.isFinite(item.size) ? Math.max(0, item.size) : 0;
          const textContent = typeof item.textContent === 'string' ? item.textContent.slice(0, 200_000) : undefined;
          const dataBase64 =
            typeof item.dataBase64 === 'string' &&
            item.dataBase64.length <= 8_500_000 &&
            (mimeType.startsWith('image/') || mimeType === 'application/pdf' || mimeType.startsWith('audio/'))
              ? item.dataBase64
              : undefined;
          return { name, mimeType, size, textContent, dataBase64 };
        })
        .filter((a) => Boolean(a.textContent || a.dataBase64))
    : [];

  try {
    await runClavionStream(
      {
        prompt,
        mode: 'auto',
        preferredModel: typeof body.preferredModel === 'string' ? body.preferredModel : 'auto',
        history,
        attachments: safeAttachments,
        memories: agentMemories,
        customInstructions,
        memoryEnabled: true,
        toolPreset: 'auto',
        signal: abortController.signal,
      },
      emit,
    );
  } catch (err) {
    if (!abortController.signal.aborted) {
      emit({
        type: 'error',
        error: err instanceof Error ? err.message : 'Agent chat failed unexpectedly.',
      });
    }
  } finally {
    res.off('close', onClose);
    if (!res.writableEnded) res.end();
  }
});

router.get('/dashboard', (req: AuthenticatedAdminRequest, res: Response) => {
  const uid = getUid(req, res);
  if (!uid) return;
  const config = getOrCreateAgentConfig(uid);
  const tasks = listAgentTasks(uid, 80);
  const approvals = listAgentApprovals(uid, 50);
  const notifications = listAgentNotifications(uid, 40);
  const memories = listAgentMemories(uid, 100);

  const summary = {
    activeCount: tasks.filter((t) =>
      t.status === 'queued' || t.status === 'planning' || t.status === 'running' || t.status === 'recovering',
    ).length,
    scheduledCount: tasks.filter(
      (t) => t.scheduleType && t.scheduleType !== 'once' && t.status !== 'cancelled',
    ).length,
    awaitingApprovalCount: approvals.filter((a) => a.status === 'pending').length,
    completedCount: tasks.filter((t) => t.status === 'completed').length,
    pausedCount: tasks.filter((t) => t.status === 'paused').length,
    failedCount: tasks.filter((t) => t.status === 'failed').length,
    unreadNotifications: notifications.filter((n) => !n.read).length,
  };

  res.json({
    workerStatus: getAgentWorkerStatus(),
    config,
    tasks,
    approvals,
    notifications,
    memories,
    tools: AGENT_TOOL_REGISTRY,
    summary,
  });
});

router.get('/tools', (req: AuthenticatedAdminRequest, res: Response) => {
  const uid = getUid(req, res);
  if (!uid) return;
  res.json({ tools: AGENT_TOOL_REGISTRY });
});

router.get('/tasks', (req: AuthenticatedAdminRequest, res: Response) => {
  const uid = getUid(req, res);
  if (!uid) return;
  res.json({ tasks: listAgentTasks(uid, 100) });
});

router.post('/tasks', (req: AuthenticatedAdminRequest, res: Response) => {
  const uid = getUid(req, res);
  if (!uid) return;
  const body = (req.body || {}) as Record<string, unknown>;
  const objective = typeof body.objective === 'string' ? body.objective.trim() : '';
  if (objective.length < 4) {
    res.status(400).json({ error: 'Please provide a task objective (at least 4 characters).' });
    return;
  }

  const rawSchedule = typeof body.scheduleType === 'string' ? body.scheduleType : '';
  const scheduleType = VALID_SCHEDULE_TYPES.has(rawSchedule as AgentScheduleType)
    ? (rawSchedule as AgentScheduleType)
    : null;
  const scheduleConfig = scheduleType ? sanitizeScheduleConfig(body.scheduleConfig) : null;
  const timezone =
    typeof body.timezone === 'string' && isValidTimezone(body.timezone.trim())
      ? body.timezone.trim()
      : undefined;
  const idempotencyKey =
    typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim()
      ? body.idempotencyKey.trim().slice(0, 120)
      : undefined;

  const task = createAgentTask({
    userId: uid,
    title: typeof body.title === 'string' ? body.title : undefined,
    objective,
    scheduleType,
    scheduleConfig,
    timezone,
    startPaused: body.startPaused === true,
    idempotencyKey,
  });

  res.status(201).json({ task });
});

router.get('/tasks/:id', (req: AuthenticatedAdminRequest, res: Response) => {
  const uid = getUid(req, res);
  if (!uid) return;
  const task = getAgentTaskById(uid, String(req.params.id));
  if (!task) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }
  const logs = listTaskLogs(uid, task.id, 120);
  res.json({ task, logs });
});

router.delete('/tasks/:id', (req: AuthenticatedAdminRequest, res: Response) => {
  const uid = getUid(req, res);
  if (!uid) return;
  const deleted = deleteAgentTask(uid, String(req.params.id));
  if (!deleted) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }
  res.json({ deleted: true });
});

router.post('/tasks/:id/pause', (req: AuthenticatedAdminRequest, res: Response) => {
  const uid = getUid(req, res);
  if (!uid) return;
  const task = getAgentTaskById(uid, String(req.params.id));
  if (!task) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }
  if (task.status === 'cancelled') {
    res.status(400).json({ error: 'Cancelled tasks cannot be paused.' });
    return;
  }
  updateAgentTaskInternal(task.id, { status: 'paused', lockedBy: null, lockExpiresAtMs: null });
  appendAgentLog({
    taskId: task.id,
    userId: uid,
    kind: 'pause',
    title: 'Task paused by user',
    detail: 'Background execution paused cleanly at the current checkpoint.',
  });
  res.json({ task: getAgentTaskById(uid, task.id) });
});

router.post('/tasks/:id/resume', (req: AuthenticatedAdminRequest, res: Response) => {
  const uid = getUid(req, res);
  if (!uid) return;
  const task = getAgentTaskById(uid, String(req.params.id));
  if (!task) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }
  if (task.status === 'cancelled') {
    res.status(400).json({ error: 'Cancelled tasks cannot be resumed.' });
    return;
  }
  updateAgentTaskInternal(task.id, {
    status: 'queued',
    nextRunAtMs: null,
    errorMessage: null,
    lockedBy: null,
    lockExpiresAtMs: null,
  });
  appendAgentLog({
    taskId: task.id,
    userId: uid,
    kind: 'resume',
    title: 'Task resumed by user',
    detail: 'Re-queued to continue from the last saved step.',
  });
  res.json({ task: getAgentTaskById(uid, task.id) });
});

router.post('/tasks/:id/cancel', (req: AuthenticatedAdminRequest, res: Response) => {
  const uid = getUid(req, res);
  if (!uid) return;
  const task = getAgentTaskById(uid, String(req.params.id));
  if (!task) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }
  updateAgentTaskInternal(task.id, {
    status: 'cancelled',
    nextRunAtMs: null,
    lockedBy: null,
    lockExpiresAtMs: null,
  });
  appendAgentLog({
    taskId: task.id,
    userId: uid,
    kind: 'cancel',
    title: 'Task cancelled by user',
    detail: 'Stopped future executions and cleared any scheduled trigger.',
  });
  res.json({ task: getAgentTaskById(uid, task.id) });
});

router.post('/tasks/:id/retry', (req: AuthenticatedAdminRequest, res: Response) => {
  const uid = getUid(req, res);
  if (!uid) return;
  const task = getAgentTaskById(uid, String(req.params.id));
  if (!task) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }
  const resetSteps = task.planSteps.map((s) =>
    s.status === 'failed' ? { ...s, status: 'pending' as const, error: undefined } : s,
  );
  updateAgentTaskInternal(task.id, {
    status: 'queued',
    planSteps: resetSteps,
    attemptCount: 0,
    errorMessage: null,
    nextRunAtMs: null,
    lockedBy: null,
    lockExpiresAtMs: null,
  });
  appendAgentLog({
    taskId: task.id,
    userId: uid,
    kind: 'retry',
    title: 'Manual retry requested',
    detail: 'Re-queued task for execution from the failed step.',
  });
  res.json({ task: getAgentTaskById(uid, task.id) });
});

router.patch('/tasks/:id/schedule', (req: AuthenticatedAdminRequest, res: Response) => {
  const uid = getUid(req, res);
  if (!uid) return;
  const task = getAgentTaskById(uid, String(req.params.id));
  if (!task) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }
  const body = (req.body || {}) as Record<string, unknown>;
  const rawType = typeof body.scheduleType === 'string' ? body.scheduleType : '';
  const scheduleType =
    rawType === '' ? null : VALID_SCHEDULE_TYPES.has(rawType as AgentScheduleType) ? (rawType as AgentScheduleType) : undefined;
  if (scheduleType === undefined) {
    res.status(400).json({ error: 'Invalid schedule type.' });
    return;
  }
  const timezone =
    typeof body.timezone === 'string' && isValidTimezone(body.timezone.trim())
      ? body.timezone.trim()
      : task.timezone;
  const scheduleConfig = scheduleType ? sanitizeScheduleConfig(body.scheduleConfig) : null;
  const nextRunAtMs = scheduleType
    ? computeNextRunAtMs({ scheduleType, scheduleConfig, timezone })
    : null;

  updateAgentTaskInternal(task.id, {
    scheduleType,
    scheduleConfig,
    timezone,
    nextRunAtMs,
  });
  appendAgentLog({
    taskId: task.id,
    userId: uid,
    kind: 'schedule',
    title: scheduleType ? `Schedule updated (${scheduleType})` : 'Schedule removed',
    detail: nextRunAtMs ? `Next run: ${new Date(nextRunAtMs).toISOString()} (${timezone})` : 'One-time manual run.',
  });
  res.json({ task: getAgentTaskById(uid, task.id) });
});

router.get('/tasks/:id/logs', (req: AuthenticatedAdminRequest, res: Response) => {
  const uid = getUid(req, res);
  if (!uid) return;
  const task = getAgentTaskById(uid, String(req.params.id));
  if (!task) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }
  res.json({ logs: listTaskLogs(uid, task.id, 150) });
});

router.post('/approvals/:id/approve', (req: AuthenticatedAdminRequest, res: Response) => {
  const uid = getUid(req, res);
  if (!uid) return;
  const body = (req.body || {}) as Record<string, unknown>;
  const expectedParamsHash =
    typeof body.paramsHash === 'string' && body.paramsHash.trim() ? body.paramsHash.trim() : undefined;

  const result = decideAgentApproval({
    userId: uid,
    approvalId: String(req.params.id),
    decision: 'approved',
    expectedParamsHash,
  });
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }

  const task = getAgentTaskById(uid, result.approval.taskId);
  if (task && task.status === 'awaiting_approval') {
    const updatedSteps = task.planSteps.map((s) =>
      s.index === result.approval.stepIndex ? { ...s, status: 'pending' as const } : s,
    );
    updateAgentTaskInternal(task.id, {
      status: 'queued',
      planSteps: updatedSteps,
      lockedBy: null,
      lockExpiresAtMs: null,
    });
    appendAgentLog({
      taskId: task.id,
      userId: uid,
      kind: 'approval',
      title: `Approved: ${result.approval.actionSummary}`,
      detail: `Human approved action bound to hash ${result.approval.paramsHash.slice(0, 12)}…`,
    });
  }

  res.json({ approval: result.approval, task: task ? getAgentTaskById(uid, task.id) : null });
});

router.post('/approvals/:id/reject', (req: AuthenticatedAdminRequest, res: Response) => {
  const uid = getUid(req, res);
  if (!uid) return;
  const existing = getAgentApprovalById(uid, String(req.params.id));
  if (!existing) {
    res.status(404).json({ error: 'Approval request not found.' });
    return;
  }

  const result = decideAgentApproval({
    userId: uid,
    approvalId: existing.id,
    decision: 'rejected',
  });
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }

  const task = getAgentTaskById(uid, result.approval.taskId);
  if (task && task.status === 'awaiting_approval') {
    const updatedSteps = task.planSteps.map((s) =>
      s.index === result.approval.stepIndex
        ? { ...s, status: 'skipped' as const, error: 'Rejected by user.' }
        : s,
    );
    updateAgentTaskInternal(task.id, {
      status: 'paused',
      planSteps: updatedSteps,
      lockedBy: null,
      lockExpiresAtMs: null,
    });
    appendAgentLog({
      taskId: task.id,
      userId: uid,
      kind: 'approval',
      title: `Rejected: ${result.approval.actionSummary}`,
      detail: 'Step skipped and task paused for safety.',
    });
  }

  res.json({ approval: result.approval, task: task ? getAgentTaskById(uid, task.id) : null });
});

router.put('/config', (req: AuthenticatedAdminRequest, res: Response) => {
  const uid = getUid(req, res);
  if (!uid) return;
  const body = (req.body || {}) as Record<string, unknown>;
  const config = updateAgentConfig(uid, {
    agentName: typeof body.agentName === 'string' ? body.agentName : undefined,
    communicationStyle: body.communicationStyle as
      | 'concise'
      | 'balanced'
      | 'detailed'
      | 'executive'
      | undefined,
    preferredLanguage: typeof body.preferredLanguage === 'string' ? body.preferredLanguage : undefined,
    timezone: typeof body.timezone === 'string' ? body.timezone : undefined,
    defaultApprovalLevel: body.defaultApprovalLevel as
      | 'level_1_auto'
      | 'level_2_approval'
      | 'level_3_restricted'
      | undefined,
    notificationMode: body.notificationMode as
      | 'immediate'
      | 'digest'
      | 'important_only'
      | 'disabled'
      | undefined,
    maxStepsPerTask: typeof body.maxStepsPerTask === 'number' ? body.maxStepsPerTask : undefined,
    enabledToolIds: Array.isArray(body.enabledToolIds) ? (body.enabledToolIds as string[]) : undefined,
  });
  res.json({ config });
});

router.get('/memories', (req: AuthenticatedAdminRequest, res: Response) => {
  const uid = getUid(req, res);
  if (!uid) return;
  res.json({ memories: listAgentMemories(uid, 100) });
});

router.post('/memories', (req: AuthenticatedAdminRequest, res: Response) => {
  const uid = getUid(req, res);
  if (!uid) return;
  const body = (req.body || {}) as Record<string, unknown>;
  const content = typeof body.content === 'string' ? body.content.trim() : '';
  if (content.length < 3) {
    res.status(400).json({ error: 'Memory content must be at least 3 characters.' });
    return;
  }
  const cat =
    typeof body.category === 'string' && VALID_MEMORY_CATEGORIES.has(body.category as AgentMemoryRecord['category'])
      ? (body.category as AgentMemoryRecord['category'])
      : 'project';
  const memory = createAgentMemory({ userId: uid, content, category: cat });
  res.status(201).json({ memory });
});

router.patch('/memories/:id', (req: AuthenticatedAdminRequest, res: Response) => {
  const uid = getUid(req, res);
  if (!uid) return;
  const body = (req.body || {}) as Record<string, unknown>;
  const cat =
    typeof body.category === 'string' && VALID_MEMORY_CATEGORIES.has(body.category as AgentMemoryRecord['category'])
      ? (body.category as AgentMemoryRecord['category'])
      : undefined;
  const updated = updateAgentMemory(uid, String(req.params.id), {
    content: typeof body.content === 'string' ? body.content : undefined,
    category: cat,
    active: typeof body.active === 'boolean' ? body.active : undefined,
  });
  if (!updated) {
    res.status(404).json({ error: 'Memory item not found.' });
    return;
  }
  res.json({ memory: updated });
});

router.delete('/memories/:id', (req: AuthenticatedAdminRequest, res: Response) => {
  const uid = getUid(req, res);
  if (!uid) return;
  const deleted = deleteAgentMemory(uid, String(req.params.id));
  if (!deleted) {
    res.status(404).json({ error: 'Memory item not found.' });
    return;
  }
  res.json({ deleted: true });
});

router.post('/notifications/:id/read', (req: AuthenticatedAdminRequest, res: Response) => {
  const uid = getUid(req, res);
  if (!uid) return;
  const ok = markAgentNotificationRead(uid, String(req.params.id));
  if (!ok) {
    res.status(404).json({ error: 'Notification not found.' });
    return;
  }
  res.json({ ok: true });
});

router.post('/notifications/read-all', (req: AuthenticatedAdminRequest, res: Response) => {
  const uid = getUid(req, res);
  if (!uid) return;
  markAllAgentNotificationsRead(uid);
  res.json({ ok: true });
});

export default router;
