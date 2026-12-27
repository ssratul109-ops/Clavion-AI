import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import express from 'express';
import agentRouter from '../server/routes/agent.ts';
import {
  appendAgentLog,
  computeNextRunAtMs,
  createAgentApproval,
  createAgentMemory,
  createAgentNotification,
  createAgentTask,
  decideAgentApproval,
  deleteAgentMemory,
  deleteAgentTask,
  getAgentApprovalById,
  getAgentTaskById,
  getOrCreateAgentConfig,
  hashApprovalParams,
  listAgentApprovals,
  listAgentMemories,
  listAgentNotifications,
  listAgentTasks,
  listTaskLogs,
  recoverStaleLockedTasks,
  setClavionAgentDbPath,
  updateAgentConfig,
  updateAgentTaskInternal,
} from '../server/agent/store.ts';
import { AGENT_TOOL_REGISTRY } from '../server/agent/toolRegistry.ts';
import { buildTaskPlan, runAgentWorkerTick } from '../server/agent/worker.ts';

test.beforeEach(() => {
  setClavionAgentDbPath(':memory:');
});

test('task creation enforces idempotency and strict user isolation', () => {
  const first = createAgentTask({
    userId: 'user_a',
    title: 'Weekly AI Brief',
    objective: 'Summarize AI releases this week.',
    idempotencyKey: 'idem-001',
  });
  const dup = createAgentTask({
    userId: 'user_a',
    title: 'Weekly AI Brief',
    objective: 'Summarize AI releases this week.',
    idempotencyKey: 'idem-001',
  });
  assert.equal(first.id, dup.id);

  // User B cannot see, read, or delete User A's task
  assert.equal(listAgentTasks('user_b').length, 0);
  assert.equal(getAgentTaskById('user_b', first.id), null);
  assert.equal(deleteAgentTask('user_b', first.id), false);
  assert.equal(listTaskLogs('user_b', first.id).length, 0);

  // User A can still see and delete it
  assert.equal(listAgentTasks('user_a').length, 1);
  assert.equal(deleteAgentTask('user_a', first.id), true);
  assert.equal(getAgentTaskById('user_a', first.id), null);
});

test('agent memory isolation and notification preferences work correctly', () => {
  const mem = createAgentMemory({
    userId: 'user_a',
    content: 'Prefer concise executive bullet points.',
    category: 'preference',
  });
  assert.equal(listAgentMemories('user_b').length, 0);
  assert.equal(deleteAgentMemory('user_b', mem.id), false);
  assert.equal(listAgentMemories('user_a').length, 1);

  updateAgentConfig('user_a', { notificationMode: 'disabled' });
  assert.equal(
    createAgentNotification({
      userId: 'user_a',
      category: 'approval',
      title: 'Hidden alert',
      body: 'Should not be stored',
    }),
    null,
  );

  updateAgentConfig('user_a', { notificationMode: 'important_only' });
  assert.equal(
    createAgentNotification({
      userId: 'user_a',
      category: 'complete',
      title: 'Normal complete',
      body: 'Skipped in important_only',
    }),
    null,
  );
  const urgent = createAgentNotification({
    userId: 'user_a',
    category: 'failure',
    title: 'Task failed',
    body: 'Stored in important_only',
  });
  assert.ok(urgent);
  assert.equal(listAgentNotifications('user_a').length, 1);
  assert.equal(listAgentNotifications('user_b').length, 0);
});

test('buildTaskPlan assigns correct safety levels and respects maxStepsPerTask', () => {
  const cfg = updateAgentConfig('user_plan', { maxStepsPerTask: 6 });

  // URL fetch + synthesis
  const urlPlan = buildTaskPlan('Read https://example.com and summarize the main points.', cfg);
  assert.ok(urlPlan.some((s) => s.toolId === 'web_fetch' && s.permissionLevel === 'level_1_auto'));
  assert.ok(urlPlan.length <= 6);

  // Code audit
  const codePlan = buildTaskPlan('Run a security audit for XSS innerHTML vulnerability.', cfg);
  assert.ok(codePlan.some((s) => s.toolId === 'code_security_audit'));

  // Level 2 email approval gate
  const emailPlan = buildTaskPlan('Send email to alice@example.com about launch update', cfg);
  const emailStep = emailPlan.find((s) => s.toolId === 'gmail_send_draft');
  assert.ok(emailStep);
  assert.equal(emailStep.permissionLevel, 'level_2_approval');

  // Level 2 calendar approval gate
  const calPlan = buildTaskPlan('Schedule meeting with product team tomorrow', cfg);
  const calStep = calPlan.find((s) => s.toolId === 'calendar_create_event');
  assert.ok(calStep);
  assert.equal(calStep.permissionLevel, 'level_2_approval');

  // Level 3 restricted hard block
  const dangerPlan = buildTaskPlan('Delete account and transfer money immediately', cfg);
  const dangerStep = dangerPlan.find((s) => s.toolId === 'account_destructive_action');
  assert.ok(dangerStep);
  assert.equal(dangerStep.permissionLevel, 'level_3_restricted');
});

test('approval engine enforces SHA-256 parameter hash binding, expiration, and Level 3 block', () => {
  const task = createAgentTask({
    userId: 'user_appr',
    objective: 'Send email to bob@example.com',
  });
  const params = { to: 'bob@example.com', subject: 'Hello', bodyDraft: 'Hi Bob' };
  const appr = createAgentApproval({
    taskId: task.id,
    userId: 'user_appr',
    stepIndex: 0,
    toolId: 'gmail_send_draft',
    actionSummary: 'Send email',
    reason: 'User asked to email Bob',
    targetApp: 'Google Gmail',
    params,
    consequence: 'Draft email queued for Workspace OAuth',
    riskLevel: 'level_2_approval',
    ttlMs: 60_000,
  });

  // Wrong user cannot access
  assert.equal(getAgentApprovalById('other_user', appr.id), null);

  // Tampered expected hash rejected
  const tampered = decideAgentApproval({
    userId: 'user_appr',
    approvalId: appr.id,
    decision: 'approved',
    expectedParamsHash: 'deadbeef',
  });
  assert.equal(tampered.ok, false);

  // Matching hash approved
  const validHash = hashApprovalParams('gmail_send_draft', params);
  const approved = decideAgentApproval({
    userId: 'user_appr',
    approvalId: appr.id,
    decision: 'approved',
    expectedParamsHash: validHash,
  });
  assert.equal(approved.ok, true);

  // Expired approval rejected
  const expiredAppr = createAgentApproval({
    taskId: task.id,
    userId: 'user_appr',
    stepIndex: 1,
    toolId: 'calendar_create_event',
    actionSummary: 'Create event',
    reason: 'Schedule sync',
    targetApp: 'Google Calendar',
    params: { title: 'Sync' },
    consequence: 'Draft event',
    riskLevel: 'level_2_approval',
    ttlMs: -1000,
  });
  const expRes = decideAgentApproval({
    userId: 'user_appr',
    approvalId: expiredAppr.id,
    decision: 'approved',
  });
  assert.equal(expRes.ok, false);
  assert.match(expRes.error, /expired/i);

  // Level 3 restricted cannot be approved
  const level3 = createAgentApproval({
    taskId: task.id,
    userId: 'user_appr',
    stepIndex: 2,
    toolId: 'account_destructive_action',
    actionSummary: 'Delete account',
    reason: 'Blocked',
    targetApp: 'Clavion Account',
    params: { action: 'delete' },
    consequence: 'Irreversible',
    riskLevel: 'level_3_restricted',
    ttlMs: 60_000,
  });
  const blocked = decideAgentApproval({
    userId: 'user_appr',
    approvalId: level3.id,
    decision: 'approved',
  });
  assert.equal(blocked.ok, false);
  assert.match(blocked.error, /Level 3/i);
});

test('worker pauses on Level 2 email action and recovers interrupted tasks from checkpoint', async () => {
  // Disable web_search so test runs deterministically offline with no external HTTP calls
  updateAgentConfig('user_worker', {
    enabledToolIds: ['memory_recall', 'code_security_audit', 'ai_synthesize'],
  });
  const task = createAgentTask({
    userId: 'user_worker',
    title: 'Send launch email',
    objective: 'Send email to team@example.com about v2 launch',
  });

  const worked = await runAgentWorkerTick();
  assert.equal(worked, true);

  const after = getAgentTaskById('user_worker', task.id)!;
  assert.equal(after.status, 'awaiting_approval');
  const pending = listAgentApprovals('user_worker').filter((a) => a.status === 'pending');
  assert.equal(pending.length, 1);
  assert.equal(pending[0].toolId, 'gmail_send_draft');

  // Simulate crash mid-step on another task with completed step 0
  const crashed = createAgentTask({
    userId: 'user_worker',
    title: 'Interrupted task',
    objective: 'Audit code security for innerHTML XSS',
  });
  const plan = buildTaskPlan(crashed.objective, getOrCreateAgentConfig('user_worker'));
  plan[0] = { ...plan[0], status: 'completed', outputSummary: 'Memory checked.' };
  updateAgentTaskInternal(crashed.id, {
    status: 'running',
    planSteps: plan,
    currentStepIndex: 1,
    lockedBy: 'dead-worker-pid',
    lockExpiresAtMs: Date.now() - 10_000,
  });

  const recoveredCount = recoverStaleLockedTasks();
  assert.equal(recoveredCount, 1);
  const recovered = getAgentTaskById('user_worker', crashed.id)!;
  assert.equal(recovered.status, 'recovering');
  assert.equal(recovered.currentStepIndex, 1);
  assert.equal(recovered.planSteps[0].status, 'completed');

  const logs = listTaskLogs('user_worker', crashed.id);
  assert.ok(logs.some((l) => l.kind === 'recovery'));

  // Execute the recovered task through to completion (uses local memory_recall + code_security_audit + ai_synthesize fallback)
  await runAgentWorkerTick();
  const completed = getAgentTaskById('user_worker', crashed.id)!;
  assert.equal(completed.status, 'completed');
  assert.ok(completed.resultMarkdown.length > 0);
  appendAgentLog({
    taskId: completed.id,
    userId: 'user_worker',
    kind: 'complete',
    title: 'Verified completion',
    detail: 'All checkpoints intact',
  });
});

test('computeNextRunAtMs handles daily, weekly, monthly, and custom_minutes schedules', () => {
  const base = Date.UTC(2026, 0, 15, 10, 0, 0); // Thursday Jan 15 2026 10:00 UTC

  const daily = computeNextRunAtMs({
    scheduleType: 'daily',
    scheduleConfig: { timeOfDay: '09:00' },
    timezone: 'UTC',
    fromMs: base,
  });
  assert.equal(new Date(daily).toISOString(), '2026-01-16T09:00:00.000Z');

  const weekly = computeNextRunAtMs({
    scheduleType: 'weekly',
    scheduleConfig: { timeOfDay: '08:30', dayOfWeek: 1 }, // Monday
    timezone: 'UTC',
    fromMs: base,
  });
  assert.equal(new Date(weekly).toISOString(), '2026-01-19T08:30:00.000Z');

  const monthly = computeNextRunAtMs({
    scheduleType: 'monthly',
    scheduleConfig: { timeOfDay: '12:00', dayOfMonth: 1 },
    timezone: 'UTC',
    fromMs: base,
  });
  assert.equal(new Date(monthly).toISOString(), '2026-02-01T12:00:00.000Z');

  const custom = computeNextRunAtMs({
    scheduleType: 'custom_minutes',
    scheduleConfig: { intervalMinutes: 5 }, // clamped to minimum 15
    fromMs: base,
  });
  assert.equal(custom - base, 15 * 60_000);
});

test('tool registry honestly reports OAuth and restricted availability', () => {
  const gmail = AGENT_TOOL_REGISTRY.find((t) => t.id === 'gmail_send_draft');
  const calendar = AGENT_TOOL_REGISTRY.find((t) => t.id === 'calendar_create_event');
  const destructive = AGENT_TOOL_REGISTRY.find((t) => t.id === 'account_destructive_action');
  assert.equal(gmail?.availability, 'requires_oauth');
  assert.equal(gmail?.permissionLevel, 'level_2_approval');
  assert.equal(calendar?.availability, 'requires_oauth');
  assert.equal(calendar?.permissionLevel, 'level_2_approval');
  assert.equal(destructive?.availability, 'restricted');
  assert.equal(destructive?.permissionLevel, 'level_3_restricted');
});

test('all /api/agent-tasks endpoints reject unauthenticated requests with 401', async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/agent-tasks', agentRouter);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  try {
    const endpoints = [
      ['GET', '/api/agent-tasks/dashboard'],
      ['GET', '/api/agent-tasks/tasks'],
      ['POST', '/api/agent-tasks/tasks'],
      ['GET', '/api/agent-tasks/tools'],
      ['GET', '/api/agent-tasks/memories'],
      ['PUT', '/api/agent-tasks/config'],
    ];
    for (const [method, url] of endpoints) {
      const res = await fetch(`http://127.0.0.1:${port}${url}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: method === 'GET' ? undefined : JSON.stringify({ objective: 'test' }),
      });
      assert.equal(res.status, 401, `${method} ${url} should return 401 without auth`);
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
