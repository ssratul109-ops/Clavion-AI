export type AgentTaskStatus =
  | 'draft'
  | 'queued'
  | 'planning'
  | 'running'
  | 'awaiting_approval'
  | 'paused'
  | 'recovering'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type AgentScheduleType = 'once' | 'daily' | 'weekly' | 'monthly' | 'custom_minutes';

export type AgentApprovalLevel = 'level_1_auto' | 'level_2_approval' | 'level_3_restricted';

export type AgentNotificationMode = 'immediate' | 'digest' | 'important_only' | 'disabled';

export interface AgentPlanStep {
  index: number;
  title: string;
  description: string;
  toolId: string;
  params: Record<string, unknown>;
  permissionLevel: AgentApprovalLevel;
  status: 'pending' | 'running' | 'awaiting_approval' | 'completed' | 'failed' | 'skipped';
  outputSummary?: string;
  startedAtMs?: number;
  completedAtMs?: number;
  error?: string;
  idempotencyKey?: string;
}

export interface AgentScheduleConfig {
  timeOfDay?: string; // HH:MM in user timezone
  dayOfWeek?: number; // 0 (Sun) - 6 (Sat)
  dayOfMonth?: number; // 1 - 28
  intervalMinutes?: number; // for custom_minutes (min 15)
}

export interface AgentTaskRecord {
  id: string;
  userId: string;
  title: string;
  objective: string;
  status: AgentTaskStatus;
  planSteps: AgentPlanStep[];
  currentStepIndex: number;
  resultMarkdown: string;
  errorMessage: string | null;
  scheduleType: AgentScheduleType | null;
  scheduleConfig: AgentScheduleConfig | null;
  timezone: string;
  nextRunAtMs: number | null;
  lastRunAtMs: number | null;
  runCount: number;
  attemptCount: number;
  maxAttempts: number;
  maxSteps: number;
  createdAtMs: number;
  updatedAtMs: number;
  completedAtMs: number | null;
}

export interface AgentApprovalRecord {
  id: string;
  taskId: string;
  userId: string;
  stepIndex: number;
  toolId: string;
  actionSummary: string;
  reason: string;
  targetApp: string;
  params: Record<string, unknown>;
  paramsHash: string;
  consequence: string;
  riskLevel: 'level_2_approval' | 'level_3_restricted';
  status: 'pending' | 'approved' | 'rejected' | 'expired';
  expiresAtMs: number;
  decidedAtMs: number | null;
  createdAtMs: number;
}

export interface AgentActivityLogRecord {
  id: string;
  taskId: string;
  userId: string;
  kind:
    | 'plan'
    | 'step'
    | 'tool'
    | 'approval'
    | 'retry'
    | 'pause'
    | 'resume'
    | 'cancel'
    | 'error'
    | 'complete'
    | 'schedule'
    | 'memory'
    | 'recovery';
  title: string;
  detail: string;
  safeMeta?: Record<string, unknown>;
  createdAtMs: number;
}

export interface AgentNotificationRecord {
  id: string;
  userId: string;
  taskId: string | null;
  category: 'complete' | 'approval' | 'failure' | 'discovery' | 'schedule';
  title: string;
  body: string;
  read: boolean;
  createdAtMs: number;
}

export interface AgentMemoryRecord {
  id: string;
  userId: string;
  content: string;
  category: 'preference' | 'project' | 'workflow' | 'decision';
  sourceTaskId: string | null;
  active: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AgentConfigRecord {
  userId: string;
  agentName: string;
  communicationStyle: 'concise' | 'balanced' | 'detailed' | 'executive';
  preferredLanguage: string;
  timezone: string;
  defaultApprovalLevel: AgentApprovalLevel;
  notificationMode: AgentNotificationMode;
  maxStepsPerTask: number;
  enabledToolIds: string[];
  updatedAtMs: number;
}

export interface AgentToolDescriptor {
  id: string;
  name: string;
  category: 'research' | 'analysis' | 'memory' | 'communication' | 'calendar' | 'system';
  description: string;
  permissionLevel: AgentApprovalLevel;
  timeoutMs: number;
  availability: 'available' | 'requires_oauth' | 'restricted';
  availabilityNote: string;
  requiredScopes: string[];
}

export interface AgentDashboardPayload {
  workerStatus: {
    running: boolean;
    durableStore: string;
    pollIntervalMs: number;
    note: string;
  };
  config: AgentConfigRecord;
  tasks: AgentTaskRecord[];
  approvals: AgentApprovalRecord[];
  notifications: AgentNotificationRecord[];
  memories: AgentMemoryRecord[];
  tools: AgentToolDescriptor[];
  summary: {
    activeCount: number;
    scheduledCount: number;
    awaitingApprovalCount: number;
    completedCount: number;
    pausedCount: number;
    failedCount: number;
    unreadNotifications: number;
  };
}
