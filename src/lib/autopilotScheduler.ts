import { authFetch } from './adminApi';
import type { CouncilStreamEvent } from '../types/clavion';

export type AutopilotScheduleFrequency = 'once' | 'hourly' | 'daily' | 'weekly';

export interface ScheduledAutopilotTask {
  id: string;
  title: string;
  prompt: string;
  frequency: Exclude<AutopilotScheduleFrequency, 'once'>;
  enableWebGrounding: boolean;
  createdAtMs: number;
  lastRunAtMs: number;
  nextRunAtMs: number;
  runCount: number;
}

const SCHEDULES_STORAGE_KEY = 'clavion_autopilot_schedules_v1';

export function frequencyToIntervalMs(freq: Exclude<AutopilotScheduleFrequency, 'once'>): number {
  switch (freq) {
    case 'hourly':
      return 60 * 60 * 1000;
    case 'weekly':
      return 7 * 24 * 60 * 60 * 1000;
    case 'daily':
    default:
      return 24 * 60 * 60 * 1000;
  }
}

export function loadAutopilotSchedules(): ScheduledAutopilotTask[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SCHEDULES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter(
          (item): item is ScheduledAutopilotTask =>
            Boolean(item) &&
            typeof item === 'object' &&
            typeof (item as ScheduledAutopilotTask).id === 'string' &&
            typeof (item as ScheduledAutopilotTask).prompt === 'string',
        )
      : [];
  } catch {
    return [];
  }
}

export function saveAutopilotSchedules(list: ScheduledAutopilotTask[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SCHEDULES_STORAGE_KEY, JSON.stringify(list.slice(0, 12)));
  } catch {
    // Ignore storage write errors
  }
}

export function upsertAutopilotSchedule(params: {
  prompt: string;
  frequency: Exclude<AutopilotScheduleFrequency, 'once'>;
  enableWebGrounding: boolean;
  ranJustNow?: boolean;
}): ScheduledAutopilotTask {
  const cleanPrompt = params.prompt.trim().slice(0, 4000);
  const now = Date.now();
  const intervalMs = frequencyToIntervalMs(params.frequency);
  const title = cleanPrompt.replace(/\s+/g, ' ').slice(0, 48) || 'Scheduled Digest';

  const current = loadAutopilotSchedules();
  const existingIdx = current.findIndex(
    (item) => item.prompt.toLowerCase() === cleanPrompt.toLowerCase(),
  );

  const task: ScheduledAutopilotTask = {
    id: existingIdx >= 0 ? current[existingIdx].id : `sched_${now}_${Math.random().toString(36).slice(2, 6)}`,
    title,
    prompt: cleanPrompt,
    frequency: params.frequency,
    enableWebGrounding: params.enableWebGrounding,
    createdAtMs: existingIdx >= 0 ? current[existingIdx].createdAtMs : now,
    lastRunAtMs: params.ranJustNow ? now : existingIdx >= 0 ? current[existingIdx].lastRunAtMs : 0,
    nextRunAtMs: now + intervalMs,
    runCount: existingIdx >= 0 ? current[existingIdx].runCount + (params.ranJustNow ? 1 : 0) : params.ranJustNow ? 1 : 0,
  };

  const nextList = [task, ...current.filter((item) => item.id !== task.id)].slice(0, 12);
  saveAutopilotSchedules(nextList);
  return task;
}

export function markAutopilotScheduleExecuted(taskId: string): void {
  const now = Date.now();
  const list = loadAutopilotSchedules();
  const updated = list.map((item) => {
    if (item.id !== taskId) return item;
    return {
      ...item,
      lastRunAtMs: now,
      nextRunAtMs: now + frequencyToIntervalMs(item.frequency),
      runCount: (item.runCount || 0) + 1,
    };
  });
  saveAutopilotSchedules(updated);
}

export function detectScheduleIntentFromPrompt(
  prompt: string,
): Exclude<AutopilotScheduleFrequency, 'once'> | null {
  const lower = prompt.toLowerCase();
  const asksToSchedule =
    /\b(schedule|remind\s*me|auto[\s-]*run|digest|recurring)\b|শিডিউল|রুটিন|রিমাইন্ডার|অটোমেটিক\s*(?:চালা|রান|পাঠা)/i.test(
      prompt,
    );
  if (!asksToSchedule) return null;
  if (/\b(hourly|every\s+hour)\b|প্রতি\s*ঘণ্টা|প্রতিঘন্টা/i.test(lower)) return 'hourly';
  if (/\b(weekly|every\s+week)\b|প্রতি\s*সপ্তাহ|সাপ্তাহিক/i.test(lower)) return 'weekly';
  return 'daily';
}

export async function executeScheduledAutopilotTask(
  task: ScheduledAutopilotTask,
): Promise<{ verdict: string; modelUsed?: string } | null> {
  try {
    const res = await authFetch('/api/autopilot/council/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: task.prompt,
        enableWebGrounding: task.enableWebGrounding,
      }),
    });
    if (!res.ok || !res.body) return null;

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let verdict = '';
    let modelUsed = '';

    const handleLine = (line: string) => {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) return;
      const raw = trimmed.slice(5).trim();
      if (!raw) return;
      try {
        const evt = JSON.parse(raw) as CouncilStreamEvent;
        if (evt.type === 'synthesis_delta' && evt.text) {
          verdict += evt.text;
        } else if (evt.type === 'done' && evt.modelUsed) {
          modelUsed = evt.modelUsed;
        }
      } catch {
        // Ignore malformed SSE chunks
      }
    };

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const l of lines) handleLine(l);
    }
    buffer += decoder.decode();
    if (buffer.trim()) {
      for (const l of buffer.split('\n')) handleLine(l);
    }

    if (!verdict.trim()) return null;
    markAutopilotScheduleExecuted(task.id);
    return { verdict: verdict.trim(), modelUsed: modelUsed || undefined };
  } catch {
    return null;
  }
}
