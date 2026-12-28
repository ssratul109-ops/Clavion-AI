import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'url';
import type {
  AgentActivityLogRecord,
  AgentApprovalLevel,
  AgentApprovalRecord,
  AgentConfigRecord,
  AgentMemoryRecord,
  AgentNotificationMode,
  AgentNotificationRecord,
  AgentPlanStep,
  AgentScheduleConfig,
  AgentScheduleType,
  AgentTaskRecord,
  AgentTaskStatus,
} from '../../src/types/agent.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

let agentDb: DatabaseSync | null = null;
let configuredAgentDbPath: string =
  process.env.CLAVION_AGENT_DB_PATH || path.join(ROOT_DIR, 'data', 'clavion-agent.sqlite');

export const DEFAULT_ENABLED_TOOLS = [
  'web_search',
  'web_fetch',
  'stock_images',
  'free_books',
  'channel_audit',
  'package_lookup',
  'github_repo_inspect',
  'code_security_audit',
  'places_maps',
  'safe_math',
  'unit_convert',
  'finance_math',
  'regex_diff',
  'memory_recall',
  'ai_synthesize',
];

export function setClavionAgentDbPath(nextPath: string): void {
  if (agentDb) {
    try {
      agentDb.close();
    } catch {
      // ignore close errors
    }
    agentDb = null;
  }
  configuredAgentDbPath = nextPath;
}

export function getClavionAgentDbPath(): string {
  return configuredAgentDbPath;
}

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '')}`;
}

export function hashApprovalParams(toolId: string, params: Record<string, unknown>): string {
  const canonical = JSON.stringify({ toolId, params }, Object.keys({ toolId, params }).sort());
  const stableJson = `${toolId}:${stableStringify(params)}`;
  return crypto.createHash('sha256').update(stableJson || canonical).digest('hex');
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}

export function isValidTimezone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function computeNextRunAtMs(params: {
  scheduleType: AgentScheduleType;
  scheduleConfig?: AgentScheduleConfig | null;
  timezone?: string;
  fromMs?: number;
}): number {
  const nowMs = params.fromMs ?? Date.now();
  const cfg = params.scheduleConfig || {};

  if (params.scheduleType === 'custom_minutes') {
    const mins = Math.max(15, Math.min(60 * 24 * 30, Math.floor(cfg.intervalMinutes || 60)));
    return nowMs + mins * 60_000;
  }

  if (params.scheduleType === 'once') {
    return nowMs + 60_000;
  }

  const tz = params.timezone && isValidTimezone(params.timezone) ? params.timezone : 'UTC';
  const [rawH, rawM] = (cfg.timeOfDay || '09:00').split(':');
  const targetHour = Math.max(0, Math.min(23, Number(rawH) || 9));
  const targetMinute = Math.max(0, Math.min(59, Number(rawM) || 0));

  const getLocalParts = (ms: number) => {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      weekday: 'short',
      hour12: false,
    });
    const parts = Object.fromEntries(fmt.formatToParts(new Date(ms)).map((p) => [p.type, p.value]));
    const dayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    return {
      hour: Number(parts.hour) % 24,
      minute: Number(parts.minute),
      day: Number(parts.day),
      weekday: dayMap[parts.weekday] ?? 0,
    };
  };

  // Walk forward in 1-minute or 15-minute increments? Step cleanly by minute inside next day window, max 35 days
  const stepMs = 60_000;
  const maxDays = params.scheduleType === 'monthly' ? 35 : params.scheduleType === 'weekly' ? 9 : 2;
  const limitMs = nowMs + maxDays * 24 * 60 * 60 * 1000;

  let probe = Math.ceil((nowMs + 30_000) / stepMs) * stepMs;
  while (probe <= limitMs) {
    const lp = getLocalParts(probe);
    if (lp.hour === targetHour && lp.minute === targetMinute) {
      if (params.scheduleType === 'daily') return probe;
      if (params.scheduleType === 'weekly') {
        const wanted = typeof cfg.dayOfWeek === 'number' ? Math.max(0, Math.min(6, cfg.dayOfWeek)) : 0;
        if (lp.weekday === wanted) return probe;
      }
      if (params.scheduleType === 'monthly') {
        const wanted = typeof cfg.dayOfMonth === 'number' ? Math.max(1, Math.min(28, cfg.dayOfMonth)) : 1;
        if (lp.day === wanted) return probe;
      }
    }
    probe += stepMs * (lp.minute === targetMinute ? 60 : 1);
  }

  return nowMs + 24 * 60 * 60 * 1000;
}

export function getAgentDb(): DatabaseSync {
  if (agentDb) return agentDb;
  if (configuredAgentDbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(configuredAgentDbPath), { recursive: true });
  }
  const db = new DatabaseSync(configuredAgentDbPath);
  if (configuredAgentDbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
    db.exec('PRAGMA synchronous = NORMAL;');
  }
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS agent_configs (
      user_id TEXT PRIMARY KEY,
      agent_name TEXT NOT NULL DEFAULT 'Clavion Agent',
      communication_style TEXT NOT NULL DEFAULT 'balanced',
      preferred_language TEXT NOT NULL DEFAULT 'English',
      timezone TEXT NOT NULL DEFAULT 'UTC',
      default_approval_level TEXT NOT NULL DEFAULT 'level_2_approval',
      notification_mode TEXT NOT NULL DEFAULT 'immediate',
      max_steps_per_task INTEGER NOT NULL DEFAULT 6,
      enabled_tool_ids_json TEXT NOT NULL,
      updated_at_ms INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS agent_tasks (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      objective TEXT NOT NULL,
      status TEXT NOT NULL,
      plan_steps_json TEXT NOT NULL DEFAULT '[]',
      current_step_index INTEGER NOT NULL DEFAULT 0,
      result_markdown TEXT NOT NULL DEFAULT '',
      error_message TEXT,
      schedule_type TEXT,
      schedule_config_json TEXT,
      timezone TEXT NOT NULL DEFAULT 'UTC',
      next_run_at_ms INTEGER,
      last_run_at_ms INTEGER,
      run_count INTEGER NOT NULL DEFAULT 0,
      attempt_count INTEGER NOT NULL DEFAULT 0,
      max_attempts INTEGER NOT NULL DEFAULT 3,
      max_steps INTEGER NOT NULL DEFAULT 6,
      locked_by TEXT,
      lock_expires_at_ms INTEGER,
      idempotency_key TEXT,
      created_at_ms INTEGER NOT NULL,
      updated_at_ms INTEGER NOT NULL,
      completed_at_ms INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_agent_tasks_user ON agent_tasks(user_id, updated_at_ms DESC);
    CREATE INDEX IF NOT EXISTS idx_agent_tasks_queue ON agent_tasks(status, next_run_at_ms);

    CREATE TABLE IF NOT EXISTS agent_approvals (
      id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      step_index INTEGER NOT NULL,
      tool_id TEXT NOT NULL,
      action_summary TEXT NOT NULL,
      reason TEXT NOT NULL,
      target_app TEXT NOT NULL,
      params_json TEXT NOT NULL,
      params_hash TEXT NOT NULL,
      consequence TEXT NOT NULL,
      risk_level TEXT NOT NULL,
      status TEXT NOT NULL,
      expires_at_ms INTEGER NOT NULL,
      decided_at_ms INTEGER,
      created_at_ms INTEGER NOT NULL,
      FOREIGN KEY(task_id) REFERENCES agent_tasks(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_agent_approvals_user ON agent_approvals(user_id, status, created_at_ms DESC);

    CREATE TABLE IF NOT EXISTS agent_activity_logs (
      id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      detail TEXT NOT NULL,
      safe_meta_json TEXT,
      created_at_ms INTEGER NOT NULL,
      FOREIGN KEY(task_id) REFERENCES agent_tasks(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_agent_logs_task ON agent_activity_logs(task_id, created_at_ms ASC);

    CREATE TABLE IF NOT EXISTS agent_notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      task_id TEXT,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      read INTEGER NOT NULL DEFAULT 0,
      created_at_ms INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_agent_notifs_user ON agent_notifications(user_id, created_at_ms DESC);

    CREATE TABLE IF NOT EXISTS agent_memories (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      content TEXT NOT NULL,
      category TEXT NOT NULL,
      source_task_id TEXT,
      active INTEGER NOT NULL DEFAULT 1,
      created_at_ms INTEGER NOT NULL,
      updated_at_ms INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_agent_memories_user ON agent_memories(user_id, updated_at_ms DESC);
  `);

  agentDb = db;
  return db;
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function rowToTask(row: Record<string, unknown>): AgentTaskRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    title: String(row.title),
    objective: String(row.objective),
    status: String(row.status) as AgentTaskStatus,
    planSteps: safeJsonParse<AgentPlanStep[]>(row.plan_steps_json, []),
    currentStepIndex: Number(row.current_step_index || 0),
    resultMarkdown: String(row.result_markdown || ''),
    errorMessage: row.error_message ? String(row.error_message) : null,
    scheduleType: row.schedule_type ? (String(row.schedule_type) as AgentScheduleType) : null,
    scheduleConfig: safeJsonParse<AgentScheduleConfig | null>(row.schedule_config_json, null),
    timezone: String(row.timezone || 'UTC'),
    nextRunAtMs: typeof row.next_run_at_ms === 'number' ? row.next_run_at_ms : null,
    lastRunAtMs: typeof row.last_run_at_ms === 'number' ? row.last_run_at_ms : null,
    runCount: Number(row.run_count || 0),
    attemptCount: Number(row.attempt_count || 0),
    maxAttempts: Number(row.max_attempts || 3),
    maxSteps: Number(row.max_steps || 6),
    createdAtMs: Number(row.created_at_ms),
    updatedAtMs: Number(row.updated_at_ms),
    completedAtMs: typeof row.completed_at_ms === 'number' ? row.completed_at_ms : null,
  };
}

function rowToApproval(row: Record<string, unknown>): AgentApprovalRecord {
  return {
    id: String(row.id),
    taskId: String(row.task_id),
    userId: String(row.user_id),
    stepIndex: Number(row.step_index || 0),
    toolId: String(row.tool_id),
    actionSummary: String(row.action_summary),
    reason: String(row.reason),
    targetApp: String(row.target_app),
    params: safeJsonParse<Record<string, unknown>>(row.params_json, {}),
    paramsHash: String(row.params_hash),
    consequence: String(row.consequence),
    riskLevel: String(row.risk_level) as 'level_2_approval' | 'level_3_restricted',
    status: String(row.status) as AgentApprovalRecord['status'],
    expiresAtMs: Number(row.expires_at_ms),
    decidedAtMs: typeof row.decided_at_ms === 'number' ? row.decided_at_ms : null,
    createdAtMs: Number(row.created_at_ms),
  };
}

function rowToLog(row: Record<string, unknown>): AgentActivityLogRecord {
  return {
    id: String(row.id),
    taskId: String(row.task_id),
    userId: String(row.user_id),
    kind: String(row.kind) as AgentActivityLogRecord['kind'],
    title: String(row.title),
    detail: String(row.detail),
    safeMeta: safeJsonParse<Record<string, unknown> | undefined>(row.safe_meta_json, undefined),
    createdAtMs: Number(row.created_at_ms),
  };
}

function rowToNotif(row: Record<string, unknown>): AgentNotificationRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    taskId: row.task_id ? String(row.task_id) : null,
    category: String(row.category) as AgentNotificationRecord['category'],
    title: String(row.title),
    body: String(row.body),
    read: Number(row.read) === 1,
    createdAtMs: Number(row.created_at_ms),
  };
}

function rowToMemory(row: Record<string, unknown>): AgentMemoryRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    content: String(row.content),
    category: String(row.category) as AgentMemoryRecord['category'],
    sourceTaskId: row.source_task_id ? String(row.source_task_id) : null,
    active: Number(row.active) === 1,
    createdAtMs: Number(row.created_at_ms),
    updatedAtMs: Number(row.updated_at_ms),
  };
}

export function getOrCreateAgentConfig(userId: string): AgentConfigRecord {
  const db = getAgentDb();
  const row = db
    .prepare('SELECT * FROM agent_configs WHERE user_id = ?')
    .get(userId) as Record<string, unknown> | undefined;

  if (row) {
    return {
      userId: String(row.user_id),
      agentName: String(row.agent_name),
      communicationStyle: String(row.communication_style) as AgentConfigRecord['communicationStyle'],
      preferredLanguage: String(row.preferred_language),
      timezone: String(row.timezone),
      defaultApprovalLevel: String(row.default_approval_level) as AgentApprovalLevel,
      notificationMode: String(row.notification_mode) as AgentNotificationMode,
      maxStepsPerTask: Number(row.max_steps_per_task || 6),
      enabledToolIds: safeJsonParse<string[]>(row.enabled_tool_ids_json, DEFAULT_ENABLED_TOOLS),
      updatedAtMs: Number(row.updated_at_ms),
    };
  }

  const now = Date.now();
  const defaults: AgentConfigRecord = {
    userId,
    agentName: 'Clavion Agent',
    communicationStyle: 'balanced',
    preferredLanguage: 'English',
    timezone: 'UTC',
    defaultApprovalLevel: 'level_2_approval',
    notificationMode: 'immediate',
    maxStepsPerTask: 6,
    enabledToolIds: [...DEFAULT_ENABLED_TOOLS],
    updatedAtMs: now,
  };
  db.prepare(
    `INSERT INTO agent_configs (
      user_id, agent_name, communication_style, preferred_language, timezone,
      default_approval_level, notification_mode, max_steps_per_task, enabled_tool_ids_json, updated_at_ms
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    defaults.userId,
    defaults.agentName,
    defaults.communicationStyle,
    defaults.preferredLanguage,
    defaults.timezone,
    defaults.defaultApprovalLevel,
    defaults.notificationMode,
    defaults.maxStepsPerTask,
    JSON.stringify(defaults.enabledToolIds),
    defaults.updatedAtMs,
  );
  return defaults;
}

export function updateAgentConfig(
  userId: string,
  updates: Partial<Omit<AgentConfigRecord, 'userId' | 'updatedAtMs'>>,
): AgentConfigRecord {
  const current = getOrCreateAgentConfig(userId);
  const allowedStyles = new Set(['concise', 'balanced', 'detailed', 'executive']);
  const allowedLevels = new Set(['level_1_auto', 'level_2_approval', 'level_3_restricted']);
  const allowedNotifs = new Set(['immediate', 'digest', 'important_only', 'disabled']);
  const next: AgentConfigRecord = {
    userId,
    agentName:
      typeof updates.agentName === 'string' && updates.agentName.trim()
        ? updates.agentName.trim().slice(0, 60)
        : current.agentName,
    communicationStyle:
      updates.communicationStyle && allowedStyles.has(updates.communicationStyle)
        ? updates.communicationStyle
        : current.communicationStyle,
    preferredLanguage:
      typeof updates.preferredLanguage === 'string' && updates.preferredLanguage.trim()
        ? updates.preferredLanguage.trim().slice(0, 40)
        : current.preferredLanguage,
    timezone:
      typeof updates.timezone === 'string' && isValidTimezone(updates.timezone.trim())
        ? updates.timezone.trim()
        : current.timezone,
    defaultApprovalLevel:
      updates.defaultApprovalLevel && allowedLevels.has(updates.defaultApprovalLevel)
        ? updates.defaultApprovalLevel
        : current.defaultApprovalLevel,
    notificationMode:
      updates.notificationMode && allowedNotifs.has(updates.notificationMode)
        ? updates.notificationMode
        : current.notificationMode,
    maxStepsPerTask:
      typeof updates.maxStepsPerTask === 'number' && Number.isFinite(updates.maxStepsPerTask)
        ? Math.max(2, Math.min(10, Math.floor(updates.maxStepsPerTask)))
        : current.maxStepsPerTask,
    enabledToolIds: Array.isArray(updates.enabledToolIds)
      ? updates.enabledToolIds.filter((x): x is string => typeof x === 'string').slice(0, 20)
      : current.enabledToolIds,
    updatedAtMs: Date.now(),
  };

  getAgentDb()
    .prepare(
      `UPDATE agent_configs SET
        agent_name = ?, communication_style = ?, preferred_language = ?, timezone = ?,
        default_approval_level = ?, notification_mode = ?, max_steps_per_task = ?,
        enabled_tool_ids_json = ?, updated_at_ms = ?
       WHERE user_id = ?`,
    )
    .run(
      next.agentName,
      next.communicationStyle,
      next.preferredLanguage,
      next.timezone,
      next.defaultApprovalLevel,
      next.notificationMode,
      next.maxStepsPerTask,
      JSON.stringify(next.enabledToolIds),
      next.updatedAtMs,
      userId,
    );
  return next;
}

export function createAgentTask(params: {
  userId: string;
  title?: string;
  objective: string;
  scheduleType?: AgentScheduleType | null;
  scheduleConfig?: AgentScheduleConfig | null;
  timezone?: string;
  startPaused?: boolean;
  idempotencyKey?: string;
}): AgentTaskRecord {
  const db = getAgentDb();
  const cfg = getOrCreateAgentConfig(params.userId);
  const now = Date.now();
  const objective = params.objective.trim().slice(0, 4000);
  const title = (
    params.title?.trim() || objective.split(/[\n.!?]/)[0].trim().slice(0, 80) || 'Agent Task'
  ).slice(0, 120);
  const tz = params.timezone && isValidTimezone(params.timezone) ? params.timezone : cfg.timezone;
  const scheduleType = params.scheduleType || null;
  const scheduleConfig = scheduleType ? params.scheduleConfig || {} : null;

  if (params.idempotencyKey) {
    const existing = db
      .prepare('SELECT * FROM agent_tasks WHERE user_id = ? AND idempotency_key = ?')
      .get(params.userId, params.idempotencyKey) as Record<string, unknown> | undefined;
    if (existing) return rowToTask(existing);
  }

  const nextRunAtMs =
    scheduleType && !params.startPaused
      ? scheduleType === 'once'
        ? now
        : computeNextRunAtMs({ scheduleType, scheduleConfig, timezone: tz, fromMs: now })
      : null;

  const id = makeId('agtask');
  const initialStatus: AgentTaskStatus = params.startPaused ? 'paused' : 'queued';

  db.prepare(
    `INSERT INTO agent_tasks (
      id, user_id, title, objective, status, plan_steps_json, current_step_index,
      result_markdown, error_message, schedule_type, schedule_config_json, timezone,
      next_run_at_ms, last_run_at_ms, run_count, attempt_count, max_attempts, max_steps,
      locked_by, lock_expires_at_ms, idempotency_key, created_at_ms, updated_at_ms, completed_at_ms
    ) VALUES (?, ?, ?, ?, ?, '[]', 0, '', NULL, ?, ?, ?, ?, NULL, 0, 0, 3, ?, NULL, NULL, ?, ?, ?, NULL)`,
  ).run(
    id,
    params.userId,
    title,
    objective,
    initialStatus,
    scheduleType,
    scheduleConfig ? JSON.stringify(scheduleConfig) : null,
    tz,
    nextRunAtMs,
    cfg.maxStepsPerTask,
    params.idempotencyKey || null,
    now,
    now,
  );

  appendAgentLog({
    taskId: id,
    userId: params.userId,
    kind: scheduleType ? 'schedule' : 'plan',
    title: scheduleType ? `Scheduled task created (${scheduleType})` : 'Task queued for planning',
    detail: objective.slice(0, 260),
    safeMeta: scheduleType ? { scheduleType, timezone: tz, nextRunAtMs } : undefined,
  });

  return getAgentTaskById(params.userId, id)!;
}

export function listAgentTasks(userId: string, limit = 60): AgentTaskRecord[] {
  const rows = getAgentDb()
    .prepare('SELECT * FROM agent_tasks WHERE user_id = ? ORDER BY updated_at_ms DESC LIMIT ?')
    .all(userId, Math.max(1, Math.min(200, limit))) as Array<Record<string, unknown>>;
  return rows.map(rowToTask);
}

export function getAgentTaskById(userId: string, taskId: string): AgentTaskRecord | null {
  const row = getAgentDb()
    .prepare('SELECT * FROM agent_tasks WHERE id = ? AND user_id = ?')
    .get(taskId, userId) as Record<string, unknown> | undefined;
  return row ? rowToTask(row) : null;
}

export function getAgentTaskInternal(taskId: string): AgentTaskRecord | null {
  const row = getAgentDb()
    .prepare('SELECT * FROM agent_tasks WHERE id = ?')
    .get(taskId) as Record<string, unknown> | undefined;
  return row ? rowToTask(row) : null;
}

export function updateAgentTaskInternal(
  taskId: string,
  updates: {
    status?: AgentTaskStatus;
    planSteps?: AgentPlanStep[];
    currentStepIndex?: number;
    resultMarkdown?: string;
    errorMessage?: string | null;
    attemptCount?: number;
    runCount?: number;
    lastRunAtMs?: number | null;
    nextRunAtMs?: number | null;
    completedAtMs?: number | null;
    lockedBy?: string | null;
    lockExpiresAtMs?: number | null;
    scheduleType?: AgentScheduleType | null;
    scheduleConfig?: AgentScheduleConfig | null;
    timezone?: string;
  },
): void {
  const sets: string[] = ['updated_at_ms = ?'];
  const values: Array<string | number | null> = [Date.now()];

  if (updates.status !== undefined) {
    sets.push('status = ?');
    values.push(updates.status);
  }
  if (updates.planSteps !== undefined) {
    sets.push('plan_steps_json = ?');
    values.push(JSON.stringify(updates.planSteps));
  }
  if (updates.currentStepIndex !== undefined) {
    sets.push('current_step_index = ?');
    values.push(updates.currentStepIndex);
  }
  if (updates.resultMarkdown !== undefined) {
    sets.push('result_markdown = ?');
    values.push(updates.resultMarkdown.slice(0, 60_000));
  }
  if (updates.errorMessage !== undefined) {
    sets.push('error_message = ?');
    values.push(updates.errorMessage ? updates.errorMessage.slice(0, 800) : null);
  }
  if (updates.attemptCount !== undefined) {
    sets.push('attempt_count = ?');
    values.push(updates.attemptCount);
  }
  if (updates.runCount !== undefined) {
    sets.push('run_count = ?');
    values.push(updates.runCount);
  }
  if (updates.lastRunAtMs !== undefined) {
    sets.push('last_run_at_ms = ?');
    values.push(updates.lastRunAtMs);
  }
  if (updates.nextRunAtMs !== undefined) {
    sets.push('next_run_at_ms = ?');
    values.push(updates.nextRunAtMs);
  }
  if (updates.completedAtMs !== undefined) {
    sets.push('completed_at_ms = ?');
    values.push(updates.completedAtMs);
  }
  if (updates.lockedBy !== undefined) {
    sets.push('locked_by = ?');
    values.push(updates.lockedBy);
  }
  if (updates.lockExpiresAtMs !== undefined) {
    sets.push('lock_expires_at_ms = ?');
    values.push(updates.lockExpiresAtMs);
  }
  if (updates.scheduleType !== undefined) {
    sets.push('schedule_type = ?');
    values.push(updates.scheduleType);
  }
  if (updates.scheduleConfig !== undefined) {
    sets.push('schedule_config_json = ?');
    values.push(updates.scheduleConfig ? JSON.stringify(updates.scheduleConfig) : null);
  }
  if (updates.timezone !== undefined) {
    sets.push('timezone = ?');
    values.push(updates.timezone);
  }

  values.push(taskId);
  getAgentDb()
    .prepare(`UPDATE agent_tasks SET ${sets.join(', ')} WHERE id = ?`)
    .run(...values);
}

export function deleteAgentTask(userId: string, taskId: string): boolean {
  const result = getAgentDb()
    .prepare('DELETE FROM agent_tasks WHERE id = ? AND user_id = ?')
    .run(taskId, userId);
  return Number(result.changes || 0) > 0;
}

export function claimNextRunnableTask(workerId: string, lockMs = 120_000): AgentTaskRecord | null {
  const db = getAgentDb();
  const now = Date.now();
  const candidate = db
    .prepare(
      `SELECT id FROM agent_tasks
       WHERE (
         status IN ('queued', 'recovering')
         AND (next_run_at_ms IS NULL OR next_run_at_ms <= ?)
       )
       AND (locked_by IS NULL OR lock_expires_at_ms IS NULL OR lock_expires_at_ms < ?)
       ORDER BY created_at_ms ASC
       LIMIT 1`,
    )
    .get(now, now) as { id: string } | undefined;

  if (!candidate) {
    // Check recurring scheduled tasks that completed previously and are due again
    const dueScheduled = db
      .prepare(
        `SELECT id FROM agent_tasks
         WHERE status = 'completed'
         AND schedule_type IN ('daily', 'weekly', 'monthly', 'custom_minutes')
         AND next_run_at_ms IS NOT NULL
         AND next_run_at_ms <= ?
         AND (locked_by IS NULL OR lock_expires_at_ms IS NULL OR lock_expires_at_ms < ?)
         ORDER BY next_run_at_ms ASC
         LIMIT 1`,
      )
      .get(now, now) as { id: string } | undefined;
    if (!dueScheduled) return null;

    const resetRes = db
      .prepare(
        `UPDATE agent_tasks
         SET status = 'queued', current_step_index = 0, attempt_count = 0, error_message = NULL,
             locked_by = ?, lock_expires_at_ms = ?, updated_at_ms = ?
         WHERE id = ? AND status = 'completed' AND (locked_by IS NULL OR lock_expires_at_ms < ?)`,
      )
      .run(workerId, now + lockMs, now, dueScheduled.id, now);
    if (Number(resetRes.changes || 0) === 0) return null;
    return getAgentTaskInternal(dueScheduled.id);
  }

  const res = db
    .prepare(
      `UPDATE agent_tasks
       SET locked_by = ?, lock_expires_at_ms = ?, updated_at_ms = ?
       WHERE id = ? AND (locked_by IS NULL OR lock_expires_at_ms IS NULL OR lock_expires_at_ms < ?)`,
    )
    .run(workerId, now + lockMs, now, candidate.id, now);

  if (Number(res.changes || 0) === 0) return null;
  return getAgentTaskInternal(candidate.id);
}

export function recoverStaleLockedTasks(): number {
  const now = Date.now();
  const rows = getAgentDb()
    .prepare(
      `SELECT id, user_id, title FROM agent_tasks
       WHERE status IN ('planning', 'running')
       AND (locked_by IS NOT NULL OR lock_expires_at_ms IS NULL OR lock_expires_at_ms < ?)`,
    )
    .all(now) as Array<{ id: string; user_id: string; title: string }>;

  for (const row of rows) {
    updateAgentTaskInternal(row.id, {
      status: 'recovering',
      lockedBy: null,
      lockExpiresAtMs: null,
    });
    appendAgentLog({
      taskId: row.id,
      userId: row.user_id,
      kind: 'recovery',
      title: 'Task scheduled for checkpoint recovery',
      detail: `Recovered "${row.title}" after interruption or server restart; resuming from last saved step.`,
    });
  }
  return rows.length;
}

export function createAgentApproval(params: {
  taskId: string;
  userId: string;
  stepIndex: number;
  toolId: string;
  actionSummary: string;
  reason: string;
  targetApp: string;
  params: Record<string, unknown>;
  consequence: string;
  riskLevel: 'level_2_approval' | 'level_3_restricted';
  ttlMs?: number;
}): AgentApprovalRecord {
  const id = makeId('agappr');
  const now = Date.now();
  const expiresAtMs = now + (params.ttlMs ?? 24 * 60 * 60 * 1000);
  const hash = hashApprovalParams(params.toolId, params.params);

  getAgentDb()
    .prepare(
      `INSERT INTO agent_approvals (
        id, task_id, user_id, step_index, tool_id, action_summary, reason, target_app,
        params_json, params_hash, consequence, risk_level, status, expires_at_ms, decided_at_ms, created_at_ms
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, NULL, ?)`,
    )
    .run(
      id,
      params.taskId,
      params.userId,
      params.stepIndex,
      params.toolId,
      params.actionSummary.slice(0, 200),
      params.reason.slice(0, 400),
      params.targetApp.slice(0, 80),
      JSON.stringify(params.params),
      hash,
      params.consequence.slice(0, 400),
      params.riskLevel,
      expiresAtMs,
      now,
    );

  return getAgentApprovalById(params.userId, id)!;
}

export function listAgentApprovals(userId: string, limit = 50): AgentApprovalRecord[] {
  const now = Date.now();
  getAgentDb()
    .prepare(
      `UPDATE agent_approvals SET status = 'expired', decided_at_ms = ?
       WHERE user_id = ? AND status = 'pending' AND expires_at_ms <= ?`,
    )
    .run(now, userId, now);

  const rows = getAgentDb()
    .prepare('SELECT * FROM agent_approvals WHERE user_id = ? ORDER BY created_at_ms DESC LIMIT ?')
    .all(userId, limit) as Array<Record<string, unknown>>;
  return rows.map(rowToApproval);
}

export function getAgentApprovalById(userId: string, approvalId: string): AgentApprovalRecord | null {
  const row = getAgentDb()
    .prepare('SELECT * FROM agent_approvals WHERE id = ? AND user_id = ?')
    .get(approvalId, userId) as Record<string, unknown> | undefined;
  return row ? rowToApproval(row) : null;
}

export function decideAgentApproval(params: {
  userId: string;
  approvalId: string;
  decision: 'approved' | 'rejected';
  expectedParamsHash?: string;
}): { ok: true; approval: AgentApprovalRecord } | { ok: false; error: string } {
  const approval = getAgentApprovalById(params.userId, params.approvalId);
  if (!approval) return { ok: false, error: 'Approval request not found.' };
  if (approval.status !== 'pending') {
    return { ok: false, error: `Approval request is already ${approval.status}.` };
  }
  const now = Date.now();
  if (approval.expiresAtMs <= now) {
    getAgentDb()
      .prepare("UPDATE agent_approvals SET status = 'expired', decided_at_ms = ? WHERE id = ?")
      .run(now, approval.id);
    return { ok: false, error: 'Approval request has expired and must be regenerated.' };
  }
  const currentHash = hashApprovalParams(approval.toolId, approval.params);
  if (
    currentHash !== approval.paramsHash ||
    (params.expectedParamsHash && params.expectedParamsHash !== currentHash)
  ) {
    return { ok: false, error: 'Action parameters changed; approval invalidated.' };
  }
  if (params.decision === 'approved' && approval.riskLevel === 'level_3_restricted') {
    return {
      ok: false,
      error: 'Level 3 restricted actions cannot be executed by autonomous approval.',
    };
  }

  getAgentDb()
    .prepare('UPDATE agent_approvals SET status = ?, decided_at_ms = ? WHERE id = ? AND user_id = ?')
    .run(params.decision, now, approval.id, params.userId);

  return { ok: true, approval: getAgentApprovalById(params.userId, approval.id)! };
}

export function appendAgentLog(params: {
  taskId: string;
  userId: string;
  kind: AgentActivityLogRecord['kind'];
  title: string;
  detail: string;
  safeMeta?: Record<string, unknown>;
}): AgentActivityLogRecord {
  const id = makeId('aglog');
  const now = Date.now();
  getAgentDb()
    .prepare(
      `INSERT INTO agent_activity_logs (id, task_id, user_id, kind, title, detail, safe_meta_json, created_at_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      id,
      params.taskId,
      params.userId,
      params.kind,
      params.title.slice(0, 140),
      params.detail.slice(0, 1200),
      params.safeMeta ? JSON.stringify(params.safeMeta) : null,
      now,
    );
  return {
    id,
    taskId: params.taskId,
    userId: params.userId,
    kind: params.kind,
    title: params.title,
    detail: params.detail,
    safeMeta: params.safeMeta,
    createdAtMs: now,
  };
}

export function listTaskLogs(userId: string, taskId: string, limit = 100): AgentActivityLogRecord[] {
  const rows = getAgentDb()
    .prepare(
      'SELECT * FROM agent_activity_logs WHERE user_id = ? AND task_id = ? ORDER BY created_at_ms ASC LIMIT ?',
    )
    .all(userId, taskId, limit) as Array<Record<string, unknown>>;
  return rows.map(rowToLog);
}

export function createAgentNotification(params: {
  userId: string;
  taskId?: string | null;
  category: AgentNotificationRecord['category'];
  title: string;
  body: string;
}): AgentNotificationRecord | null {
  const cfg = getOrCreateAgentConfig(params.userId);
  if (cfg.notificationMode === 'disabled') return null;
  if (
    cfg.notificationMode === 'important_only' &&
    params.category !== 'approval' &&
    params.category !== 'failure'
  ) {
    return null;
  }

  const id = makeId('agnotif');
  const now = Date.now();
  getAgentDb()
    .prepare(
      `INSERT INTO agent_notifications (id, user_id, task_id, category, title, body, read, created_at_ms)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
    )
    .run(
      id,
      params.userId,
      params.taskId || null,
      params.category,
      params.title.slice(0, 120),
      params.body.slice(0, 400),
      now,
    );
  return {
    id,
    userId: params.userId,
    taskId: params.taskId || null,
    category: params.category,
    title: params.title,
    body: params.body,
    read: false,
    createdAtMs: now,
  };
}

export function listAgentNotifications(userId: string, limit = 40): AgentNotificationRecord[] {
  const rows = getAgentDb()
    .prepare('SELECT * FROM agent_notifications WHERE user_id = ? ORDER BY created_at_ms DESC LIMIT ?')
    .all(userId, limit) as Array<Record<string, unknown>>;
  return rows.map(rowToNotif);
}

export function markAgentNotificationRead(userId: string, id: string): boolean {
  const res = getAgentDb()
    .prepare('UPDATE agent_notifications SET read = 1 WHERE id = ? AND user_id = ?')
    .run(id, userId);
  return Number(res.changes || 0) > 0;
}

export function markAllAgentNotificationsRead(userId: string): void {
  getAgentDb()
    .prepare('UPDATE agent_notifications SET read = 1 WHERE user_id = ? AND read = 0')
    .run(userId);
}

export function listAgentMemories(userId: string, limit = 100): AgentMemoryRecord[] {
  const rows = getAgentDb()
    .prepare('SELECT * FROM agent_memories WHERE user_id = ? ORDER BY updated_at_ms DESC LIMIT ?')
    .all(userId, limit) as Array<Record<string, unknown>>;
  return rows.map(rowToMemory);
}

export function createAgentMemory(params: {
  userId: string;
  content: string;
  category?: AgentMemoryRecord['category'];
  sourceTaskId?: string | null;
}): AgentMemoryRecord {
  const id = makeId('agmem');
  const now = Date.now();
  const cat = params.category || 'project';
  const clean = params.content.trim().slice(0, 600);
  getAgentDb()
    .prepare(
      `INSERT INTO agent_memories (id, user_id, content, category, source_task_id, active, created_at_ms, updated_at_ms)
       VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
    )
    .run(id, params.userId, clean, cat, params.sourceTaskId || null, now, now);
  return {
    id,
    userId: params.userId,
    content: clean,
    category: cat,
    sourceTaskId: params.sourceTaskId || null,
    active: true,
    createdAtMs: now,
    updatedAtMs: now,
  };
}

export function updateAgentMemory(
  userId: string,
  id: string,
  updates: { content?: string; category?: AgentMemoryRecord['category']; active?: boolean },
): AgentMemoryRecord | null {
  const existing = getAgentDb()
    .prepare('SELECT * FROM agent_memories WHERE id = ? AND user_id = ?')
    .get(id, userId) as Record<string, unknown> | undefined;
  if (!existing) return null;

  const content =
    typeof updates.content === 'string' && updates.content.trim()
      ? updates.content.trim().slice(0, 600)
      : String(existing.content);
  const category = updates.category || (String(existing.category) as AgentMemoryRecord['category']);
  const active = typeof updates.active === 'boolean' ? (updates.active ? 1 : 0) : Number(existing.active);
  const now = Date.now();

  getAgentDb()
    .prepare(
      'UPDATE agent_memories SET content = ?, category = ?, active = ?, updated_at_ms = ? WHERE id = ? AND user_id = ?',
    )
    .run(content, category, active, now, id, userId);

  return {
    ...rowToMemory(existing),
    content,
    category,
    active: active === 1,
    updatedAtMs: now,
  };
}

export function deleteAgentMemory(userId: string, id: string): boolean {
  const res = getAgentDb()
    .prepare('DELETE FROM agent_memories WHERE id = ? AND user_id = ?')
    .run(id, userId);
  return Number(res.changes || 0) > 0;
}
