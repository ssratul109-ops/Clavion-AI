export type ProvenanceStatus =
  | 'LIVE'
  | 'NO_DATA_YET'
  | 'NOT_CONNECTED'
  | 'NOT_AVAILABLE'
  | 'SYNC_REQUIRED'
  | 'PROVIDER_VERIFICATION_REQUIRED'
  | 'PARTIAL';

export interface TimeRangeWindow {
  key: '24h' | '7d' | '30d' | '90d' | 'all' | 'custom';
  from: string;
  to: string;
  label: string;
}

export interface MetricProvenance<T> {
  value: T | null;
  status: ProvenanceStatus;
  source: string;
  timeRange: TimeRangeWindow;
  lastUpdatedAt: string;
  note?: string;
}

export type AdminTabId =
  | 'overview'
  | 'users'
  | 'ai_analytics'
  | 'api_costs'
  | 'revenue'
  | 'subscriptions'
  | 'quotas'
  | 'security'
  | 'audit_logs'
  | 'system_health'
  | 'settings';

export type AccountStatus = 'active' | 'suspended' | 'banned';
export type PlanId = 'free' | 'pro' | 'premium';
export type SubscriptionStatus =
  | 'active'
  | 'trialing'
  | 'past_due'
  | 'canceled'
  | 'suspended'
  | 'expired';

export interface AdminSessionStatus {
  authenticated: boolean;
  authorized: boolean;
  uid?: string;
  email?: string;
  emailVerified?: boolean;
  role?: 'super_admin';
  bootstrapped?: boolean;
  reason?: string;
}

export interface AdminOverviewPayload {
  timeRange: TimeRangeWindow;
  lastUpdatedAt: string;
  users: {
    totalRegistered: MetricProvenance<number>;
    verifiedAccounts: MetricProvenance<number>;
    newRegistrations: MetricProvenance<number>;
    activeUsers: MetricProvenance<number>;
    dailyActiveUsers: MetricProvenance<number>;
    monthlyActiveUsers: MetricProvenance<number>;
    suspendedAccounts: MetricProvenance<number>;
    bannedAccounts: MetricProvenance<number>;
    deletedAccounts: MetricProvenance<number>;
  };
  ai: {
    totalRequests: MetricProvenance<number>;
    successfulRequests: MetricProvenance<number>;
    failedRequests: MetricProvenance<number>;
    cancelledRequests: MetricProvenance<number>;
    inputTokens: MetricProvenance<number>;
    outputTokens: MetricProvenance<number>;
    cachedTokens: MetricProvenance<number>;
    thinkingTokens: MetricProvenance<number>;
    avgLatencyMs: MetricProvenance<number>;
    errorRatePct: MetricProvenance<number>;
    byModel: Array<{
      model: string;
      requests: number;
      successCount: number;
      failedCount: number;
      inputTokens: number;
      outputTokens: number;
      cachedTokens: number;
      thinkingTokens: number;
      avgLatencyMs: number;
      calculatedCostUsd: number;
    }>;
    byMode: Array<{
      mode: string;
      requests: number;
      inputTokens: number;
      outputTokens: number;
      avgLatencyMs: number;
      calculatedCostUsd: number;
    }>;
    dailySeries: Array<{
      dateUtc: string;
      requests: number;
      successCount: number;
      failedCount: number;
      cancelledCount: number;
      inputTokens: number;
      outputTokens: number;
      calculatedCostUsd: number;
    }>;
  };
  financial: {
    paymentProviderStatus: 'CONNECTED' | 'NOT_CONNECTED';
    providerBillingStatus: 'CONNECTED' | 'MANUAL_RECORDS' | 'NOT_CONNECTED';
    grossRevenueCents: MetricProvenance<number>;
    refundsCents: MetricProvenance<number>;
    chargebacksCents: MetricProvenance<number>;
    netCollectedRevenueCents: MetricProvenance<number>;
    calculatedAiCostUsd: MetricProvenance<number>;
    providerReportedBillingUsd: MetricProvenance<number>;
    infrastructureCostUsd: MetricProvenance<number>;
    processingFeesCents: MetricProvenance<number>;
    operatingResultUsd: MetricProvenance<number>;
    operatingResultLabel: 'OPERATING RESULT' | 'PARTIAL OPERATING RESULT' | 'NO DATA YET';
    includedCostSources: string[];
    missingCostSources: string[];
  };
  system: {
    backendAvailable: boolean;
    firebaseConnectivity: MetricProvenance<string>;
    geminiConnectivity: MetricProvenance<string>;
    apiHealth: MetricProvenance<string>;
    recentErrorsCount: number;
    rateLimitEventsCount: number;
    sseDisconnectsCount: number;
    dbWriteFailuresCount: number;
  };
}

export interface DirectoryUserRecord {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  providerId: string;
  accountStatus: AccountStatus;
  banReason: string | null;
  suspendedAt: string | null;
  bannedAt: string | null;
  createdAt: string;
  lastLoginAt: string | null;
  lastActivityAt: string | null;
  planId: PlanId;
  subscriptionStatus: SubscriptionStatus;
  totalRequests: number;
  requestsToday: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  monthlyTokensUsed: number;
  calculatedCostUsd: number;
  dailyRequestLimit: number;
  monthlyTokenLimit: number;
}

export interface AiUsageEventRecord {
  requestId: string;
  userId: string;
  isGuest: boolean;
  endpoint: string;
  model: string;
  mode: string;
  toolPreset: string;
  status: 'success' | 'failed' | 'cancelled' | 'rate_limited' | 'quota_blocked';
  inputTokens: number | null;
  outputTokens: number | null;
  cachedTokens: number | null;
  thinkingTokens: number | null;
  usageAvailable: boolean;
  usageSource: 'gemini_sdk_usage_metadata' | 'unavailable';
  durationMs: number;
  errorCategory: string | null;
  errorMessage: string | null;
  cancelled: boolean;
  calculatedCostUsd: number;
  pricingVersionId: string | null;
  createdAt: string;
}

export interface PricingVersionRecord {
  id: string;
  versionTag: string;
  model: string;
  inputPer1MUsd: number;
  outputPer1MUsd: number;
  cachedInputPer1MUsd: number;
  thinkingPer1MUsd: number;
  currency: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  sourceNote: string;
  active: boolean;
  createdBy: string;
  createdAt: string;
}

export interface ProviderCostRecord {
  id: string;
  provider: string;
  category: 'api_billing' | 'infrastructure' | 'processing_fee';
  periodStart: string;
  periodEnd: string;
  amountUsd: number;
  currency: string;
  source: string;
  verificationStatus: 'verified' | 'pending_verification';
  referenceId: string | null;
  notes: string;
  recordedBy: string;
  createdAt: string;
}

export interface SubscriptionPlanRecord {
  planId: PlanId;
  name: string;
  tagline: string;
  monthlyPriceUsd: number;
  annualPriceUsd: number;
  dailyRequestLimit: number;
  monthlyTokenLimit: number;
  allowedModels: string[];
  active: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface UserSubscriptionRecord {
  uid: string;
  email: string | null;
  displayName: string | null;
  planId: PlanId;
  status: SubscriptionStatus;
  billingCycle: 'monthly' | 'annual' | 'none';
  provider: string;
  providerSubscriptionId: string | null;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface PaymentTransactionRecord {
  id: string;
  uid: string;
  subscriptionPlanId: string | null;
  provider: string;
  providerIntentId: string | null;
  providerChargeId: string | null;
  type: 'payment' | 'refund' | 'chargeback' | 'adjustment';
  status: 'pending' | 'succeeded' | 'failed' | 'refunded' | 'disputed';
  grossAmountCents: number;
  feeAmountCents: number;
  netAmountCents: number;
  refundedAmountCents: number;
  currency: string;
  invoiceNumber: string | null;
  verifiedByWebhook: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface OperationalEventRecord {
  id: string;
  category: string;
  severity: 'info' | 'warning' | 'critical';
  userId: string | null;
  ipAddress: string | null;
  endpoint: string | null;
  message: string;
  metadataJson: string | null;
  createdAt: string;
}

export interface AdminAuditLogRecord {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  reason: string;
  confirmationUsed: boolean;
  metadataJson: string | null;
  ipAddress: string | null;
  createdAt: string;
}

export interface AdminRoleRecord {
  uid: string;
  email: string;
  role: 'super_admin';
  active: boolean;
  grantedBy: string;
  grantedAt: string;
  revokedAt: string | null;
  notes: string | null;
}

export interface SystemConfigEntry {
  key: string;
  value: string;
  updatedBy: string;
  updatedAt: string;
}

export interface SystemHealthReport {
  checkedAt: string;
  process: {
    uptimeSeconds: number;
    nodeVersion: string;
    rssMb: number;
    heapUsedMb: number;
  };
  sqlite: {
    status: 'HEALTHY' | 'ERROR';
    latencyMs: number;
    path: string;
  };
  firebase: {
    status: 'CONNECTED' | 'DEGRADED' | 'NOT_CONFIGURED';
    latencyMs: number | null;
    projectId: string;
    databaseId: string;
    detail: string;
  };
  gemini: {
    status: 'HEALTHY' | 'NOT_CONFIGURED' | 'ERROR' | 'UNPROBED';
    latencyMs: number | null;
    apiKeyConfigured: boolean;
    activeModelsObserved: number | null;
    detail: string;
  };
  metrics: {
    totalRequests24h: number;
    failedRequests24h: number;
    errorRatePct24h: number | null;
    avgLatencyMs24h: number | null;
    sseDisconnects24h: number;
    rateLimitEvents24h: number;
    dbWriteFailures24h: number;
  };
  recentErrors: OperationalEventRecord[];
}
