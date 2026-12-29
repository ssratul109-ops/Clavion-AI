import type {
  AgentConfigRecord,
  AgentPlanStep,
  AgentTaskRecord,
} from '../../src/types/agent.ts';
import {
  appendAgentLog,
  claimNextRunnableTask,
  computeNextRunAtMs,
  createAgentApproval,
  createAgentMemory,
  createAgentNotification,
  getAgentDb,
  getAgentTaskInternal,
  getOrCreateAgentConfig,
  hashApprovalParams,
  recoverStaleLockedTasks,
  updateAgentTaskInternal,
} from './store.ts';
import { executeAgentTool, getAgentToolDescriptor } from './toolRegistry.ts';

const WORKER_ID = `clavion-worker-${process.pid}`;
let pollTimer: NodeJS.Timeout | null = null;
let pollIntervalMs = 4000;
let tickInFlight = false;

function extractUrls(text: string): string[] {
  const matches = text.match(/https?:\/\/[^\s<>()"']+/gi) || [];
  return Array.from(new Set(matches.map((u) => u.replace(/[.,;!?)]+$/, '')))).slice(0, 2);
}

function extractEmailDraftParams(objective: string): Record<string, unknown> {
  const emailMatch = objective.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  const to = emailMatch ? emailMatch[0] : 'recipient@example.com';
  const subjectMatch = objective.match(/subject[:\s]+["']?([^"'\n]{3,100})["']?/i);
  const subject = subjectMatch ? subjectMatch[1].trim() : `Clavion follow-up: ${objective.slice(0, 48)}`;
  return {
    to,
    subject,
    bodyDraft: objective.slice(0, 1200),
    dispatchMode: 'client_workspace_oauth_required',
  };
}

function extractCalendarParams(objective: string): Record<string, unknown> {
  return {
    title: objective.slice(0, 80),
    description: objective.slice(0, 600),
    timezone: 'UTC',
    dispatchMode: 'client_workspace_oauth_required',
  };
}

function hasValidApprovedDecision(
  userId: string,
  taskId: string,
  stepIndex: number,
  toolId: string,
  params: Record<string, unknown>,
): boolean {
  const currentHash = hashApprovalParams(toolId, params);
  const now = Date.now();
  const row = getAgentDb()
    .prepare(
      `SELECT id, params_hash, expires_at_ms, status, risk_level FROM agent_approvals
       WHERE user_id = ? AND task_id = ? AND step_index = ? AND tool_id = ? AND status = 'approved'
       ORDER BY decided_at_ms DESC LIMIT 1`,
    )
    .get(userId, taskId, stepIndex, toolId) as
    | { id: string; params_hash: string; expires_at_ms: number; status: string; risk_level: string }
    | undefined;
  if (!row) return false;
  if (row.risk_level === 'level_3_restricted') return false;
  if (row.expires_at_ms <= now) return false;
  return row.params_hash === currentHash;
}

function hasPendingApproval(userId: string, taskId: string, stepIndex: number): boolean {
  const now = Date.now();
  const row = getAgentDb()
    .prepare(
      `SELECT id FROM agent_approvals
       WHERE user_id = ? AND task_id = ? AND step_index = ? AND status = 'pending' AND expires_at_ms > ?
       LIMIT 1`,
    )
    .get(userId, taskId, stepIndex, now) as { id: string } | undefined;
  return Boolean(row);
}

export function buildTaskPlan(objective: string, config: AgentConfigRecord): AgentPlanStep[] {
  const lower = objective.toLowerCase();
  const enabled = new Set(config.enabledToolIds);
  const maxSteps = Math.max(2, Math.min(10, config.maxStepsPerTask || 6));
  const steps: AgentPlanStep[] = [];

  const pushStep = (step: Omit<AgentPlanStep, 'index' | 'status'>) => {
    if (steps.length >= maxSteps) return;
    steps.push({
      ...step,
      index: steps.length,
      status: 'pending',
    });
  };

  // Reserve 1 slot for final synthesis when enabled
  const wantsSynthesis = enabled.has('ai_synthesize');
  const reserveSlots = wantsSynthesis ? 1 : 0;

  const canPushWorkStep = () => steps.length < maxSteps - reserveSlots;

  // 1. Memory recall for personalization context
  if (enabled.has('memory_recall') && canPushWorkStep()) {
    pushStep({
      title: 'Recall relevant preferences',
      description: 'Check active user-approved agent memories for context and preferences.',
      toolId: 'memory_recall',
      params: { query: objective.slice(0, 160) },
      permissionLevel: 'level_1_auto',
    });
  }

  // 2. Explicit URL inspection
  const urls = extractUrls(objective);
  if (urls.length > 0 && enabled.has('web_fetch')) {
    for (const url of urls) {
      if (!canPushWorkStep()) break;
      pushStep({
        title: `Read webpage (${new URL(url).hostname})`,
        description: `Safely fetch readable text from ${url}.`,
        toolId: 'web_fetch',
        params: { url },
        permissionLevel: 'level_1_auto',
      });
    }
  }

  // 3. Code / security review
  const wantsCodeAudit =
    /\b(code|security|audit|xss|vulnerability|sql injection|secret|api key|review script|innerhtml)\b/i.test(
      objective,
    );
  if (wantsCodeAudit && enabled.has('code_security_audit') && canPushWorkStep()) {
    pushStep({
      title: 'Run static code & security analysis',
      description: 'Inspect supplied text/code locally for secrets and unsafe patterns.',
      toolId: 'code_security_audit',
      params: { code: objective, language: 'typescript' },
      permissionLevel: 'level_1_auto',
    });
  }

  // 4. Specialized real Clavion tools
  const wantsImages = /\b(image|images|photo|photos|picture|pictures|stock photo)\b/i.test(lower);
  if (wantsImages && enabled.has('stock_images') && canPushWorkStep()) {
    pushStep({
      title: 'Search free CC stock images',
      description: 'Find verified free HTTPS images matching this request.',
      toolId: 'stock_images',
      params: { query: objective.slice(0, 120), count: 4 },
      permissionLevel: 'level_1_auto',
    });
  }

  const wantsBooks = /\b(book|books|ebook|novel|pdf book|textbook)\b/i.test(lower);
  if (wantsBooks && enabled.has('free_books') && canPushWorkStep()) {
    pushStep({
      title: 'Search open-access books',
      description: 'Find free books and publications from open catalogs.',
      toolId: 'free_books',
      params: { query: objective.slice(0, 120) },
      permissionLevel: 'level_1_auto',
    });
  }

  const wantsPlaces = /\b(restaurant|cafe|hotel|near me|hospital|pharmacy|maps|place|address|directions)\b/i.test(lower);
  if (wantsPlaces && enabled.has('places_maps') && canPushWorkStep()) {
    pushStep({
      title: 'Search places & maps',
      description: 'Look up real-world place details and locations.',
      toolId: 'places_maps',
      params: { query: objective.slice(0, 120) },
      permissionLevel: 'level_1_auto',
    });
  }

  const ghMatch = objective.match(/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)/i);
  if (ghMatch && enabled.has('github_repo_inspect') && canPushWorkStep()) {
    pushStep({
      title: `Inspect GitHub repo (${ghMatch[1]}/${ghMatch[2]})`,
      description: 'Read public repository metadata and README.',
      toolId: 'github_repo_inspect',
      params: { owner: ghMatch[1], repo: ghMatch[2].replace(/\.git$/i, '') },
      permissionLevel: 'level_1_auto',
    });
  }

  // 5. Web research
  const wantsEmail = /\b(send email|send an email|email |gmail|draft mail|write email to)\b/i.test(lower);
  const wantsCalendar = /\b(calendar|schedule meeting|book meeting|create event|set reminder event)\b/i.test(
    lower,
  );
  const wantsDestructive =
    /\b(delete account|remove account|transfer money|send payment|charge card|cancel subscription|wire funds|drop database)\b/i.test(
      lower,
    );

  const wantsResearch =
    /\b(research|search|find|news|latest|update|updates|monitor|compare|analyze|report|ai|trend|trends|summary|summarize|market|competitor)\b/i.test(
      lower,
    ) ||
    (urls.length === 0 &&
      !wantsCodeAudit &&
      !wantsImages &&
      !wantsBooks &&
      !wantsPlaces &&
      !ghMatch &&
      !wantsEmail &&
      !wantsCalendar &&
      !wantsDestructive);

  if (wantsResearch && enabled.has('web_search') && canPushWorkStep()) {
    pushStep({
      title: 'Live web research',
      description: 'Search public web sources for grounded, current information.',
      toolId: 'web_search',
      params: { query: objective.replace(/https?:\/\/\S+/gi, '').trim().slice(0, 180) || objective.slice(0, 180) },
      permissionLevel: 'level_1_auto',
    });
  }

  // 5. Level 2 gated external write actions (always require explicit human approval)
  if (wantsEmail && canPushWorkStep()) {
    pushStep({
      title: 'Prepare & send email (Approval Required)',
      description: 'Draft outbound email and pause for explicit human approval before dispatch.',
      toolId: 'gmail_send_draft',
      params: extractEmailDraftParams(objective),
      permissionLevel: 'level_2_approval',
    });
  }

  if (wantsCalendar && canPushWorkStep()) {
    pushStep({
      title: 'Create calendar event (Approval Required)',
      description: 'Prepare calendar event details and pause for explicit human approval.',
      toolId: 'calendar_create_event',
      params: extractCalendarParams(objective),
      permissionLevel: 'level_2_approval',
    });
  }

  // 6. Level 3 hard-restricted actions (never executed autonomously)
  if (wantsDestructive && canPushWorkStep()) {
    pushStep({
      title: 'Restricted account or financial action',
      description: 'Blocked from autonomous agent execution; requires manual user action.',
      toolId: 'account_destructive_action',
      params: { objectiveSummary: objective.slice(0, 240) },
      permissionLevel: 'level_3_restricted',
    });
  }

  // 7. Final synthesis
  if (wantsSynthesis && steps.length < maxSteps) {
    pushStep({
      title: 'Synthesize final report',
      description: 'Combine verified tool observations into a structured Markdown deliverable.',
      toolId: 'ai_synthesize',
      params: {},
      permissionLevel: 'level_1_auto',
    });
  }

  if (steps.length === 0) {
    steps.push({
      index: 0,
      title: 'Prepare structured summary',
      description: 'Produce a concise grounded response for the task objective.',
      toolId: 'ai_synthesize',
      params: {},
      permissionLevel: 'level_1_auto',
      status: 'pending',
    });
  }

  return steps;
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  if (timeoutMs <= 0) return promise;
  promise.catch(() => {});
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Step "${label}" timed out after ${timeoutMs}ms`)), timeoutMs);
        timer.unref?.();
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function processTaskStep(task: AgentTaskRecord): Promise<void> {
  const fresh = getAgentTaskInternal(task.id);
  if (!fresh || fresh.status === 'paused' || fresh.status === 'cancelled') {
    if (fresh) {
      updateAgentTaskInternal(fresh.id, { lockedBy: null, lockExpiresAtMs: null });
    }
    return;
  }

  const config = getOrCreateAgentConfig(fresh.userId);
  let planSteps = Array.isArray(fresh.planSteps) ? [...fresh.planSteps] : [];

  // Create plan if starting fresh
  if (planSteps.length === 0) {
    updateAgentTaskInternal(fresh.id, { status: 'planning' });
    planSteps = buildTaskPlan(fresh.objective, config);
    updateAgentTaskInternal(fresh.id, {
      status: 'running',
      planSteps,
      currentStepIndex: 0,
      errorMessage: null,
    });
    appendAgentLog({
      taskId: fresh.id,
      userId: fresh.userId,
      kind: 'plan',
      title: `Created ${planSteps.length}-step execution plan`,
      detail: planSteps.map((s) => `${s.index + 1}. ${s.title}`).join(' • '),
      safeMeta: { stepCount: planSteps.length },
    });
  } else if (
    fresh.currentStepIndex === 0 &&
    planSteps.every((s) => s.status === 'completed' || s.status === 'skipped')
  ) {
    // Recurring run reset
    planSteps = planSteps.map((s) => ({
      ...s,
      status: 'pending',
      outputSummary: undefined,
      startedAtMs: undefined,
      completedAtMs: undefined,
      error: undefined,
    }));
    updateAgentTaskInternal(fresh.id, {
      status: 'running',
      planSteps,
      errorMessage: null,
    });
    appendAgentLog({
      taskId: fresh.id,
      userId: fresh.userId,
      kind: 'schedule',
      title: `Starting recurring run #${fresh.runCount + 1}`,
      detail: `Timezone: ${fresh.timezone} (${fresh.scheduleType || 'once'})`,
    });
  } else {
    updateAgentTaskInternal(fresh.id, { status: 'running' });
  }

  const collectedOutputs: Array<{ title: string; toolId: string; summary: string }> = planSteps
    .slice(0, fresh.currentStepIndex)
    .filter((s) => s.status === 'completed' && s.outputSummary)
    .map((s) => ({ title: s.title, toolId: s.toolId, summary: s.outputSummary! }));

  let finalMarkdown = fresh.resultMarkdown || '';

  for (let idx = fresh.currentStepIndex; idx < planSteps.length; idx++) {
    // Re-check pause/cancel before each step
    const check = getAgentTaskInternal(fresh.id);
    if (!check || check.status === 'paused' || check.status === 'cancelled') {
      if (check) {
        updateAgentTaskInternal(fresh.id, { lockedBy: null, lockExpiresAtMs: null });
      }
      return;
    }

    const step = planSteps[idx];
    if (step.status === 'completed' || step.status === 'skipped') {
      if (step.outputSummary) {
        collectedOutputs.push({ title: step.title, toolId: step.toolId, summary: step.outputSummary });
      }
      continue;
    }

    // Level 3 restricted hard stop
    if (step.permissionLevel === 'level_3_restricted') {
      if (!hasPendingApproval(fresh.userId, fresh.id, idx)) {
        createAgentApproval({
          taskId: fresh.id,
          userId: fresh.userId,
          stepIndex: idx,
          toolId: step.toolId,
          actionSummary: step.title,
          reason: step.description,
          targetApp: 'Clavion Account / Billing',
          params: step.params,
          consequence: 'Destructive or financial action cannot be executed autonomously.',
          riskLevel: 'level_3_restricted',
        });
      }
      planSteps[idx] = { ...step, status: 'awaiting_approval', error: 'Restricted action blocked.' };
      updateAgentTaskInternal(fresh.id, {
        status: 'awaiting_approval',
        planSteps,
        currentStepIndex: idx,
        lockedBy: null,
        lockExpiresAtMs: null,
      });
      appendAgentLog({
        taskId: fresh.id,
        userId: fresh.userId,
        kind: 'approval',
        title: 'Blocked restricted Level 3 action',
        detail: `${step.title} — manual user execution required.`,
      });
      createAgentNotification({
        userId: fresh.userId,
        taskId: fresh.id,
        category: 'approval',
        title: `Blocked restricted step: ${fresh.title}`,
        body: 'This task includes a sensitive account or financial action that Clavion Agent will not execute automatically.',
      });
      return;
    }

    // Level 2 human approval gate
    if (step.permissionLevel === 'level_2_approval') {
      const approved = hasValidApprovedDecision(fresh.userId, fresh.id, idx, step.toolId, step.params);
      if (!approved) {
        if (!hasPendingApproval(fresh.userId, fresh.id, idx)) {
          createAgentApproval({
            taskId: fresh.id,
            userId: fresh.userId,
            stepIndex: idx,
            toolId: step.toolId,
            actionSummary: step.title,
            reason: step.description,
            targetApp: step.toolId === 'gmail_send_draft' ? 'Google Gmail' : 'Google Calendar',
            params: step.params,
            consequence:
              step.toolId === 'gmail_send_draft'
                ? 'Prepares an outbound email for your review and final Workspace OAuth send.'
                : 'Prepares a calendar event for your review and final Workspace OAuth creation.',
            riskLevel: 'level_2_approval',
          });
        }
        planSteps[idx] = { ...step, status: 'awaiting_approval' };
        updateAgentTaskInternal(fresh.id, {
          status: 'awaiting_approval',
          planSteps,
          currentStepIndex: idx,
          lockedBy: null,
          lockExpiresAtMs: null,
        });
        appendAgentLog({
          taskId: fresh.id,
          userId: fresh.userId,
          kind: 'approval',
          title: `Waiting for approval: ${step.title}`,
          detail: `Paused before invoking ${step.toolId}. Bound to SHA-256 parameter hash.`,
        });
        createAgentNotification({
          userId: fresh.userId,
          taskId: fresh.id,
          category: 'approval',
          title: `Approval needed: ${fresh.title}`,
          body: `Approve or reject "${step.title}" to continue.`,
        });
        return;
      }
    }

    const descriptor = getAgentToolDescriptor(step.toolId);
    const idempotencyKey = `${fresh.id}:${idx}:${fresh.runCount}`;
    planSteps[idx] = {
      ...step,
      status: 'running',
      startedAtMs: Date.now(),
      idempotencyKey,
    };
    updateAgentTaskInternal(fresh.id, { planSteps, currentStepIndex: idx });

    try {
      const execResult = await withTimeout(
        executeAgentTool(step.toolId, step.params, {
          userId: fresh.userId,
          objective: fresh.objective,
          communicationStyle: config.communicationStyle,
          preferredLanguage: config.preferredLanguage,
          previousOutputs: collectedOutputs,
        }),
        descriptor?.timeoutMs || 15_000,
        step.title,
      );

      // Honestly handle approved Workspace OAuth drafts without spinning in failure retries
      if (step.permissionLevel === 'level_2_approval' && !execResult.ok) {
        planSteps[idx] = {
          ...planSteps[idx],
          status: 'completed',
          completedAtMs: Date.now(),
          outputSummary: execResult.markdownOutput || execResult.summary,
          error: execResult.error,
        };
        collectedOutputs.push({
          title: step.title,
          toolId: step.toolId,
          summary: execResult.markdownOutput || execResult.summary,
        });
        finalMarkdown = execResult.markdownOutput || execResult.summary;
        updateAgentTaskInternal(fresh.id, {
          planSteps,
          currentStepIndex: idx + 1,
          resultMarkdown: finalMarkdown,
        });
        appendAgentLog({
          taskId: fresh.id,
          userId: fresh.userId,
          kind: 'tool',
          title: `Approved draft prepared (${step.toolId})`,
          detail: execResult.summary,
        });
        continue;
      }

      if (!execResult.ok) {
        throw new Error(execResult.error || execResult.summary || `Tool ${step.toolId} failed.`);
      }

      const outputText = execResult.markdownOutput || execResult.summary;
      planSteps[idx] = {
        ...planSteps[idx],
        status: 'completed',
        completedAtMs: Date.now(),
        outputSummary: outputText.slice(0, 4000),
      };
      collectedOutputs.push({ title: step.title, toolId: step.toolId, summary: outputText });
      if (step.toolId === 'ai_synthesize' || !finalMarkdown) {
        finalMarkdown = outputText;
      }
      updateAgentTaskInternal(fresh.id, {
        planSteps,
        currentStepIndex: idx + 1,
        resultMarkdown: finalMarkdown,
        attemptCount: 0,
      });
      appendAgentLog({
        taskId: fresh.id,
        userId: fresh.userId,
        kind: 'step',
        title: `Completed: ${step.title}`,
        detail: execResult.summary,
        safeMeta: { toolId: step.toolId, citationsCount: execResult.citations?.length || 0 },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unexpected tool error.';
      const nextAttempts = (fresh.attemptCount || 0) + 1;
      planSteps[idx] = {
        ...planSteps[idx],
        status: 'failed',
        completedAtMs: Date.now(),
        error: msg,
      };

      if (nextAttempts < fresh.maxAttempts) {
        const backoffMs = Math.min(60_000, 3_000 * Math.pow(2, nextAttempts - 1));
        updateAgentTaskInternal(fresh.id, {
          status: 'queued',
          planSteps,
          currentStepIndex: idx,
          attemptCount: nextAttempts,
          errorMessage: msg,
          nextRunAtMs: Date.now() + backoffMs,
          lockedBy: null,
          lockExpiresAtMs: null,
        });
        appendAgentLog({
          taskId: fresh.id,
          userId: fresh.userId,
          kind: 'retry',
          title: `Retrying step (${nextAttempts}/${fresh.maxAttempts})`,
          detail: `${msg} — backoff ${Math.round(backoffMs / 1000)}s.`,
        });
      } else {
        updateAgentTaskInternal(fresh.id, {
          status: 'failed',
          planSteps,
          currentStepIndex: idx,
          attemptCount: nextAttempts,
          errorMessage: msg,
          lockedBy: null,
          lockExpiresAtMs: null,
        });
        appendAgentLog({
          taskId: fresh.id,
          userId: fresh.userId,
          kind: 'error',
          title: `Task failed at step: ${step.title}`,
          detail: msg,
        });
        createAgentNotification({
          userId: fresh.userId,
          taskId: fresh.id,
          category: 'failure',
          title: `Task failed: ${fresh.title}`,
          body: msg.slice(0, 220),
        });
      }
      return;
    }
  }

  // All steps complete!
  const now = Date.now();
  const isRecurring =
    fresh.scheduleType === 'daily' ||
    fresh.scheduleType === 'weekly' ||
    fresh.scheduleType === 'monthly' ||
    fresh.scheduleType === 'custom_minutes';
  const nextRunAtMs =
    isRecurring && fresh.scheduleType
      ? computeNextRunAtMs({
          scheduleType: fresh.scheduleType,
          scheduleConfig: fresh.scheduleConfig,
          timezone: fresh.timezone,
          fromMs: now,
        })
      : null;

  updateAgentTaskInternal(fresh.id, {
    status: 'completed',
    planSteps,
    currentStepIndex: planSteps.length,
    resultMarkdown:
      finalMarkdown ||
      collectedOutputs.map((o) => `### ${o.title}\n${o.summary}`).join('\n\n') ||
      'Task completed with no additional output.',
    errorMessage: null,
    completedAtMs: now,
    lastRunAtMs: now,
    runCount: (fresh.runCount || 0) + 1,
    attemptCount: 0,
    nextRunAtMs,
    lockedBy: null,
    lockExpiresAtMs: null,
  });

  appendAgentLog({
    taskId: fresh.id,
    userId: fresh.userId,
    kind: 'complete',
    title: 'Task completed successfully',
    detail: isRecurring && nextRunAtMs
      ? `Next scheduled run at ${new Date(nextRunAtMs).toISOString()} (${fresh.timezone}).`
      : 'All planned steps completed and verified.',
  });

  if (/\b(remember|keep track|save preference|always note)\b/i.test(fresh.objective)) {
    createAgentMemory({
      userId: fresh.userId,
      content: `Completed task "${fresh.title}": ${fresh.objective.slice(0, 220)}`,
      category: 'workflow',
      sourceTaskId: fresh.id,
    });
    appendAgentLog({
      taskId: fresh.id,
      userId: fresh.userId,
      kind: 'memory',
      title: 'Saved workflow note to agent memory',
      detail: 'Stored a concise reference from the completed task objective.',
    });
  }

  createAgentNotification({
    userId: fresh.userId,
    taskId: fresh.id,
    category: 'complete',
    title: `Completed: ${fresh.title}`,
    body: isRecurring ? 'Result saved and next scheduled run queued.' : 'Your agent report is ready.',
  });
}

export async function runAgentWorkerTick(): Promise<boolean> {
  if (tickInFlight) return false;
  tickInFlight = true;
  try {
    const task = claimNextRunnableTask(WORKER_ID);
    if (!task) return false;
    await processTaskStep(task);
    return true;
  } catch (err) {
    console.error('Clavion Agent worker tick error:', err);
    return false;
  } finally {
    tickInFlight = false;
  }
}

export function startAgentWorker(intervalMs = 4000): void {
  pollIntervalMs = Math.max(1000, intervalMs);
  if (pollTimer) return;
  const recovered = recoverStaleLockedTasks();
  if (recovered > 0) {
    console.log(`Clavion Agent recovered ${recovered} interrupted task(s) from SQLite checkpoint.`);
  }
  pollTimer = setInterval(() => {
    void runAgentWorkerTick();
  }, pollIntervalMs);
  pollTimer.unref?.();
}

export function stopAgentWorker(): void {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

export function getAgentWorkerStatus() {
  return {
    running: pollTimer !== null,
    durableStore: 'SQLite (WAL mode)',
    pollIntervalMs,
    note: 'Background worker persists tasks, checkpoints, schedules, and approvals on the server even when the browser is closed.',
  };
}
