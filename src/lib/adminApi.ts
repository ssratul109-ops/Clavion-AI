import { auth } from '../lib/firebase';
import type {
  AccountStatus,
  AdminAuditLogRecord,
  AdminOverviewPayload,
  AdminRoleRecord,
  AdminSessionStatus,
  AiUsageEventRecord,
  DirectoryUserRecord,
  OperationalEventRecord,
  PaymentTransactionRecord,
  PlanId,
  PricingVersionRecord,
  ProviderCostRecord,
  SubscriptionPlanRecord,
  SubscriptionStatus,
  SystemConfigEntry,
  SystemHealthReport,
  TimeRangeWindow,
  UserSubscriptionRecord,
} from '../types/admin';

export async function authFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  const currentUser = auth.currentUser;
  if (currentUser) {
    try {
      const token = await currentUser.getIdToken();
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
    } catch {
      // Proceed without token if refresh fails
    }
  }
  if (!headers.has('X-Request-Id')) {
    const reqId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `req_${crypto.randomUUID()}`
        : `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    headers.set('X-Request-Id', reqId);
  }
  return fetch(input, { ...init, headers });
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function downloadAuthorizedFile(url: string, filename: string): Promise<void> {
  const res = await authFetch(url);
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Export failed (${res.status})`);
  }
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

export async function syncUserSession(): Promise<{
  synced: boolean;
  allowed: boolean;
  restrictionReason: string | null;
}> {
  const res = await authFetch('/api/session/sync', { method: 'POST' });
  return parseJsonOrThrow(res);
}

export async function fetchAdminSession(): Promise<AdminSessionStatus> {
  const res = await authFetch('/api/admin/session');
  return parseJsonOrThrow(res);
}

export async function fetchAdminOverview(params: {
  range: string;
  from?: string;
  to?: string;
}): Promise<AdminOverviewPayload> {
  const qs = new URLSearchParams({ range: params.range });
  if (params.from) qs.set('from', params.from);
  if (params.to) qs.set('to', params.to);
  const res = await authFetch(`/api/admin/overview?${qs.toString()}`);
  return parseJsonOrThrow(res);
}

export async function fetchAdminUsers(params: {
  search?: string;
  status?: string;
  verified?: string;
  sortBy?: string;
  sortDir?: string;
  limit?: number;
  offset?: number;
}): Promise<{ users: DirectoryUserRecord[]; total: number }> {
  const qs = new URLSearchParams();
  if (params.search) qs.set('search', params.search);
  if (params.status) qs.set('status', params.status);
  if (params.verified) qs.set('verified', params.verified);
  if (params.sortBy) qs.set('sortBy', params.sortBy);
  if (params.sortDir) qs.set('sortDir', params.sortDir);
  if (params.limit !== undefined) qs.set('limit', String(params.limit));
  if (params.offset !== undefined) qs.set('offset', String(params.offset));
  const res = await authFetch(`/api/admin/users?${qs.toString()}`);
  return parseJsonOrThrow(res);
}

export async function fetchAdminUserDetail(uid: string): Promise<{
  user: DirectoryUserRecord;
  recentUsage: AiUsageEventRecord[];
  securityEvents: OperationalEventRecord[];
}> {
  const res = await authFetch(`/api/admin/users/${encodeURIComponent(uid)}`);
  return parseJsonOrThrow(res);
}

export async function updateAdminUserStatus(params: {
  uid: string;
  status: AccountStatus;
  reason: string;
  confirm: boolean;
}): Promise<{ user: DirectoryUserRecord }> {
  const res = await authFetch(`/api/admin/users/${encodeURIComponent(params.uid)}/status`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      status: params.status,
      reason: params.reason,
      confirm: params.confirm,
    }),
  });
  return parseJsonOrThrow(res);
}

export async function fetchAiAnalytics(params: {
  range: string;
  model?: string;
  mode?: string;
  status?: string;
  limit?: number;
  offset?: number;
}): Promise<{
  timeRange: TimeRangeWindow;
  total: number;
  events: AiUsageEventRecord[];
  summary: AdminOverviewPayload['ai'];
}> {
  const qs = new URLSearchParams({ range: params.range });
  if (params.model) qs.set('model', params.model);
  if (params.mode) qs.set('mode', params.mode);
  if (params.status) qs.set('status', params.status);
  if (params.limit !== undefined) qs.set('limit', String(params.limit));
  if (params.offset !== undefined) qs.set('offset', String(params.offset));
  const res = await authFetch(`/api/admin/ai-analytics?${qs.toString()}`);
  return parseJsonOrThrow(res);
}

export async function fetchApiCosts(range: string): Promise<{
  timeRange: TimeRangeWindow;
  costCalculationMode: string;
  pnl: AdminOverviewPayload['financial'];
  pricingVersions: PricingVersionRecord[];
  providerCosts: ProviderCostRecord[];
}> {
  const res = await authFetch(`/api/admin/costs?range=${encodeURIComponent(range)}`);
  return parseJsonOrThrow(res);
}

export async function publishPricingVersion(payload: {
  versionTag: string;
  model: string;
  inputPer1MUsd: number;
  outputPer1MUsd: number;
  cachedInputPer1MUsd: number;
  thinkingPer1MUsd: number;
  sourceNote: string;
  reason: string;
  confirm: boolean;
}): Promise<{ pricingVersion: PricingVersionRecord }> {
  const res = await authFetch('/api/admin/costs/pricing', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res);
}

export async function createCostRecord(payload: {
  provider: string;
  category: ProviderCostRecord['category'];
  periodStart: string;
  periodEnd: string;
  amountUsd: number;
  referenceId?: string;
  verificationStatus: 'verified' | 'pending_verification';
  reason: string;
  confirm: boolean;
}): Promise<{ record: ProviderCostRecord }> {
  const res = await authFetch('/api/admin/costs/records', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res);
}

export async function fetchFinanceReport(range: string): Promise<{
  timeRange: TimeRangeWindow;
  pnl: AdminOverviewPayload['financial'];
  transactions: PaymentTransactionRecord[];
  paymentProvider: {
    connected: boolean;
    provider: string | null;
    webhookConfigured: boolean;
  };
}> {
  const res = await authFetch(`/api/admin/finance?range=${encodeURIComponent(range)}`);
  return parseJsonOrThrow(res);
}

export async function fetchSubscriptionsData(): Promise<{
  plans: SubscriptionPlanRecord[];
  subscriptions: UserSubscriptionRecord[];
  paymentProvider: { connected: boolean; provider: string | null; webhookConfigured: boolean };
}> {
  const res = await authFetch('/api/admin/subscriptions');
  return parseJsonOrThrow(res);
}

export async function saveSubscriptionPlan(
  planId: PlanId,
  payload: {
    monthlyPriceUsd: number;
    annualPriceUsd: number;
    dailyRequestLimit: number;
    monthlyTokenLimit: number;
    allowedModels: string[];
    active: boolean;
    reason: string;
    confirm: boolean;
  },
): Promise<{ plan: SubscriptionPlanRecord }> {
  const res = await authFetch(`/api/admin/subscriptions/plans/${encodeURIComponent(planId)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res);
}

export async function assignSubscription(payload: {
  uid: string;
  planId: PlanId;
  status: SubscriptionStatus;
  billingCycle: 'monthly' | 'annual' | 'none';
  reason: string;
  confirm: boolean;
}): Promise<{ subscription: UserSubscriptionRecord }> {
  const res = await authFetch('/api/admin/subscriptions/assign', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res);
}

export async function fetchQuotasData(): Promise<{
  plans: SubscriptionPlanRecord[];
  users: DirectoryUserRecord[];
  totalUsers: number;
  guestDailyRequestLimit: number;
  recentThrottleEvents: OperationalEventRecord[];
}> {
  const res = await authFetch('/api/admin/quotas');
  return parseJsonOrThrow(res);
}

export async function fetchSecurityData(): Promise<{
  roles: AdminRoleRecord[];
  securityEvents: OperationalEventRecord[];
  bootstrapSummary: {
    configuredEmails: string[];
    configuredUidCount: number;
  };
}> {
  const res = await authFetch('/api/admin/security');
  return parseJsonOrThrow(res);
}

export async function grantAdminRole(payload: {
  uid: string;
  email: string;
  notes?: string;
  reason: string;
  confirm: boolean;
}): Promise<{ role: AdminRoleRecord }> {
  const res = await authFetch('/api/admin/roles/grant', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res);
}

export async function revokeAdminRole(payload: {
  uid: string;
  reason: string;
  confirm: boolean;
}): Promise<{ revoked: boolean; uid: string }> {
  const res = await authFetch('/api/admin/roles/revoke', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res);
}

export async function fetchAuditLogs(params: {
  action?: string;
  limit?: number;
  offset?: number;
}): Promise<{ logs: AdminAuditLogRecord[]; total: number }> {
  const qs = new URLSearchParams();
  if (params.action) qs.set('action', params.action);
  if (params.limit !== undefined) qs.set('limit', String(params.limit));
  if (params.offset !== undefined) qs.set('offset', String(params.offset));
  const res = await authFetch(`/api/admin/audit-logs?${qs.toString()}`);
  return parseJsonOrThrow(res);
}

export async function fetchSystemHealth(probeGemini = false): Promise<SystemHealthReport> {
  const res = await authFetch(`/api/admin/system-health${probeGemini ? '?probeGemini=1' : ''}`);
  return parseJsonOrThrow(res);
}

export async function fetchAdminSettings(): Promise<{
  config: SystemConfigEntry[];
  paymentProvider: { connected: boolean; provider: string | null; webhookConfigured: boolean };
  geminiConfigured: boolean;
  privacyGuarantees: string[];
}> {
  const res = await authFetch('/api/admin/settings');
  return parseJsonOrThrow(res);
}

export async function updateAdminSetting(
  key: string,
  value: string,
  reason: string,
): Promise<{ entry: SystemConfigEntry }> {
  const res = await authFetch(`/api/admin/settings/${encodeURIComponent(key)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ value, reason, confirm: true }),
  });
  return parseJsonOrThrow(res);
}

export async function triggerFirestoreSync(reason: string): Promise<{
  syncedCount: number;
  failedCount: number;
  collectionsSynced: string[];
  error?: string;
}> {
  const res = await authFetch('/api/admin/sync-firestore', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason, confirm: true }),
  });
  return parseJsonOrThrow(res);
}

export interface AdminApkDistributionStatus {
  available: boolean;
  source: 'uploaded' | 'bundled' | 'external_url' | 'none';
  downloadUrl: string | null;
  externalUrl: string | null;
  fileName: string;
  fileSizeBytes: number | null;
  updatedAt: string | null;
  twaVerified?: boolean;
}

export interface AdminTwaStatus {
  verified: boolean;
  source: 'custom_json' | 'config_or_env' | 'apk_auto' | 'unconfigured';
  packageNames: string[];
  fingerprints: string[];
  statements: Array<{
    relation: string[];
    target: {
      namespace: 'android_app';
      package_name: string;
      sha256_cert_fingerprints: string[];
    };
  }>;
}

export async function fetchAdminApkStatus(): Promise<AdminApkDistributionStatus> {
  const res = await authFetch('/api/admin/apk');
  return parseJsonOrThrow(res);
}

export async function uploadAdminApkFile(
  fileName: string,
  base64Data: string,
  reason: string,
): Promise<{
  status: AdminApkDistributionStatus;
  extracted?: { packageName: string | null; sha256Fingerprints: string[] };
  twa?: AdminTwaStatus;
}> {
  const res = await authFetch('/api/admin/apk/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileName, base64Data, reason, confirm: true }),
  });
  return parseJsonOrThrow(res);
}

export async function fetchAdminTwaStatus(): Promise<AdminTwaStatus> {
  const res = await authFetch('/api/admin/twa');
  return parseJsonOrThrow(res);
}

export async function saveAdminTwaConfig(payload: {
  apkBase64?: string;
  assetlinksJson?: string;
  packageNames?: string;
  sha256Fingerprints?: string;
  reason: string;
}): Promise<{
  extracted?: { packageName: string | null; sha256Fingerprints: string[] };
  twa: AdminTwaStatus;
}> {
  const res = await authFetch('/api/admin/twa', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, confirm: true }),
  });
  return parseJsonOrThrow(res);
}

export async function setAdminApkDownloadUrl(
  downloadUrl: string,
  reason: string,
): Promise<{ status: AdminApkDistributionStatus }> {
  const res = await authFetch('/api/admin/apk/url', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ downloadUrl, reason, confirm: true }),
  });
  return parseJsonOrThrow(res);
}

export async function deleteAdminUploadedApk(
  reason: string,
): Promise<{ status: AdminApkDistributionStatus }> {
  const res = await authFetch('/api/admin/apk', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason, confirm: true }),
  });
  return parseJsonOrThrow(res);
}
