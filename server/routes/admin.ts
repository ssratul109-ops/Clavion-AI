import path from 'path';
import express, { type Response } from 'express';
import {
  getClientIp,
  requireSuperAdmin,
  resolveOptionalUser,
  validateSensitiveConfirmation,
  type AuthenticatedAdminRequest,
} from '../auth/adminMiddleware.ts';
import { isGeminiConfigured, probeGeminiConnectivity } from '../ai/config.ts';
import {
  assignUserSubscription,
  bootstrapOwnerIfEligible,
  createPricingVersion,
  createProviderCostRecord,
  getBootstrapAdminConfig,
  getClavionDbPath,
  getFinancialPnlReport,
  getOverviewMetrics,
  getPaymentProviderConnectionStatus,
  getSystemHealthDbMetrics,
  getUserDetail,
  grantSuperAdminRole,
  isActiveSuperAdmin,
  listAdminAuditLogs,
  listAdminRoles,
  listAiUsageEvents,
  listDirectoryUsers,
  listOperationalEvents,
  listPaymentTransactions,
  listPricingVersions,
  listProviderCostRecords,
  listSubscriptionPlans,
  listSystemConfiguration,
  listUserSubscriptions,
  recordAdminAuditLog,
  recordOperationalEvent,
  resolveTimeRange,
  revokeSuperAdminRole,
  updateSubscriptionPlan,
  updateSystemConfiguration,
  updateUserAccountStatus,
} from '../store/biStore.ts';
import { probeFirestoreConnectivity, syncBiSnapshotToFirestore } from '../store/firestoreRest.ts';
import {
  extractApkSigningInfo,
  getApkDistributionStatus,
  isValidSafeApkUrl,
  parseCustomAssetLinksJson,
  parsePackageNameList,
  parseSha256FingerprintList,
  removeUploadedApkFile,
  resolveDigitalAssetLinksPayload,
  saveUploadedApkBuffer,
  validateApkBuffer,
} from '../store/apkDistribution.ts';
import type {
  AccountStatus,
  AdminSessionStatus,
  MetricProvenance,
  PlanId,
  SubscriptionStatus,
  SystemHealthReport,
} from '../../src/types/admin.ts';

const router = express.Router();

function csvEscape(val: unknown): string {
  let str = val === null || val === undefined ? '' : String(val);
  // Neutralize spreadsheet formula injection (=, +, -, @, tab, CR)
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

// Non-privileged session status check (server verifies Firebase JWT & roles cleanly)
router.get('/session', async (req: express.Request, res: Response) => {
  const resolved = await resolveOptionalUser(req);
  if (!resolved.user) {
    const payload: AdminSessionStatus = {
      authenticated: false,
      authorized: false,
      emailVerified: false,
      bootstrapped: false,
      reason: resolved.error || 'Authentication required.',
    };
    res.json(payload);
    return;
  }

  if (!resolved.user.emailVerified) {
    recordOperationalEvent({
      category: 'unauthorized_admin',
      severity: 'warning',
      userId: resolved.user.uid,
      ipAddress: getClientIp(req),
      endpoint: '/api/admin/session',
      message: `Unverified account (${resolved.user.email || resolved.user.uid}) probed /api/admin/session.`,
    });
    const payload: AdminSessionStatus = {
      authenticated: true,
      authorized: false,
      uid: resolved.user.uid,
      email: resolved.user.email,
      emailVerified: false,
      bootstrapped: false,
      reason: 'Email verification is required for Super Admin access.',
    };
    res.json(payload);
    return;
  }

  const bootstrap = bootstrapOwnerIfEligible(resolved.user);
  const authorized = bootstrap.isSuperAdmin || isActiveSuperAdmin(resolved.user.uid);
  if (!authorized) {
    recordOperationalEvent({
      category: 'unauthorized_admin',
      severity: 'warning',
      userId: resolved.user.uid,
      ipAddress: getClientIp(req),
      endpoint: '/api/admin/session',
      message: `Non-admin user (${resolved.user.email || resolved.user.uid}) probed /api/admin/session.`,
    });
  }

  const payload: AdminSessionStatus = {
    authenticated: true,
    authorized,
    ...(authorized ? { role: 'super_admin' as const } : {}),
    uid: resolved.user.uid,
    email: resolved.user.email,
    emailVerified: true,
    bootstrapped: bootstrap.bootstrappedNow,
    reason: authorized ? undefined : 'Account does not hold super_admin authorization.',
  };
  res.json(payload);
});

// Deny-by-default RBAC gate on ALL administrative endpoints below
router.use(requireSuperAdmin);

router.get('/overview', async (req: AuthenticatedAdminRequest, res: Response) => {
  const range = resolveTimeRange(
    typeof req.query.range === 'string' ? req.query.range : '30d',
    typeof req.query.from === 'string' ? req.query.from : undefined,
    typeof req.query.to === 'string' ? req.query.to : undefined,
  );
  const now = new Date().toISOString();

  const [fbProbe, gemProbe] = await Promise.all([
    probeFirestoreConnectivity(req.authToken),
    req.query.probeGemini === '1'
      ? probeGeminiConnectivity()
      : Promise.resolve({
          status: (isGeminiConfigured() ? 'CONNECTED' : 'NOT_CONFIGURED') as
            | 'CONNECTED'
            | 'DEGRADED'
            | 'NOT_CONFIGURED',
          latencyMs: null,
          detail: isGeminiConfigured()
            ? 'GEMINI_API_KEY configured on server (run live probe in System Health to ping SDK).'
            : 'GEMINI_API_KEY missing in server environment.',
        }),
  ]);

  const fbMetric: MetricProvenance<string> = {
    value: fbProbe.status,
    status: fbProbe.status === 'CONNECTED' ? 'LIVE' : 'NOT_CONNECTED',
    source: 'Cloud Firestore REST health probe',
    timeRange: range,
    lastUpdatedAt: now,
    note: `${fbProbe.detail}${fbProbe.latencyMs !== null ? ` (${fbProbe.latencyMs}ms)` : ''}`,
  };

  const gemMetric: MetricProvenance<string> = {
    value: gemProbe.status,
    status:
      gemProbe.status === 'CONNECTED'
        ? 'LIVE'
        : gemProbe.status === 'NOT_CONFIGURED'
          ? 'NOT_CONNECTED'
          : 'PARTIAL',
    source: 'Server Gemini SDK configuration & connectivity',
    timeRange: range,
    lastUpdatedAt: now,
    note: gemProbe.detail,
  };

  const apiHealthMetric: MetricProvenance<string> = {
    value: 'ONLINE',
    status: 'LIVE',
    source: 'Express backend runtime',
    timeRange: range,
    lastUpdatedAt: now,
    note: `Node ${process.version} process uptime ${Math.round(process.uptime())}s`,
  };

  const overview = getOverviewMetrics(range, {
    firebaseConnectivity: fbMetric,
    geminiConnectivity: gemMetric,
    apiHealth: apiHealthMetric,
  });

  res.json(overview);
});

router.get('/users', (req: AuthenticatedAdminRequest, res: Response) => {
  const result = listDirectoryUsers({
    search: typeof req.query.search === 'string' ? req.query.search : undefined,
    status: typeof req.query.status === 'string' ? req.query.status : undefined,
    verified: typeof req.query.verified === 'string' ? req.query.verified : undefined,
    sortBy: typeof req.query.sortBy === 'string' ? req.query.sortBy : 'lastActivityAt',
    sortDir: typeof req.query.sortDir === 'string' ? req.query.sortDir : 'desc',
    limit: typeof req.query.limit === 'string' ? Number(req.query.limit) : 25,
    offset: typeof req.query.offset === 'string' ? Number(req.query.offset) : 0,
  });
  res.json(result);
});

router.get('/users/:uid', (req: AuthenticatedAdminRequest, res: Response) => {
  const detail = getUserDetail(req.params.uid);
  if (!detail) {
    res.status(404).json({ error: 'User record not found.' });
    return;
  }
  res.json(detail);
});

router.post('/users/:uid/status', (req: AuthenticatedAdminRequest, res: Response) => {
  const conf = validateSensitiveConfirmation(req, res, 4);
  if (!conf.ok) return;

  const { status } = (req.body || {}) as { status?: unknown };
  if (status !== 'active' && status !== 'suspended' && status !== 'banned') {
    res.status(400).json({ error: 'Status must be active, suspended, or banned.' });
    return;
  }

  try {
    const updated = updateUserAccountStatus({
      targetUid: req.params.uid,
      nextStatus: status as AccountStatus,
      reason: conf.reason,
      actorUid: req.authUser!.uid,
      actorEmail: req.authUser!.email || req.authUser!.uid,
      ipAddress: getClientIp(req),
    });
    res.json({ user: updated });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update user status.' });
  }
});

router.get('/ai-analytics', (req: AuthenticatedAdminRequest, res: Response) => {
  const range = resolveTimeRange(
    typeof req.query.range === 'string' ? req.query.range : '30d',
    typeof req.query.from === 'string' ? req.query.from : undefined,
    typeof req.query.to === 'string' ? req.query.to : undefined,
  );
  const list = listAiUsageEvents({
    from: range.from,
    to: range.to,
    userId: typeof req.query.userId === 'string' && req.query.userId ? req.query.userId : undefined,
    model: typeof req.query.model === 'string' && req.query.model ? req.query.model : undefined,
    mode: typeof req.query.mode === 'string' && req.query.mode ? req.query.mode : undefined,
    status: typeof req.query.status === 'string' && req.query.status ? req.query.status : undefined,
    limit: typeof req.query.limit === 'string' ? Number(req.query.limit) : 50,
    offset: typeof req.query.offset === 'string' ? Number(req.query.offset) : 0,
  });

  const placeholderMetric: MetricProvenance<string> = {
    value: 'N/A',
    status: 'LIVE',
    source: 'Internal',
    timeRange: range,
    lastUpdatedAt: new Date().toISOString(),
  };
  const overview = getOverviewMetrics(range, {
    firebaseConnectivity: placeholderMetric,
    geminiConnectivity: placeholderMetric,
    apiHealth: placeholderMetric,
  });

  res.json({
    timeRange: range,
    total: list.total,
    events: list.events,
    summary: overview.ai,
  });
});

router.get('/ai-analytics/export', (req: AuthenticatedAdminRequest, res: Response) => {
  const range = resolveTimeRange(
    typeof req.query.range === 'string' ? req.query.range : '30d',
    typeof req.query.from === 'string' ? req.query.from : undefined,
    typeof req.query.to === 'string' ? req.query.to : undefined,
  );
  const format = req.query.format === 'json' ? 'json' : 'csv';
  const list = listAiUsageEvents({
    from: range.from,
    to: range.to,
    model: typeof req.query.model === 'string' && req.query.model ? req.query.model : undefined,
    mode: typeof req.query.mode === 'string' && req.query.mode ? req.query.mode : undefined,
    status: typeof req.query.status === 'string' && req.query.status ? req.query.status : undefined,
    limit: 5000,
    offset: 0,
  });

  recordAdminAuditLog({
    actorUid: req.authUser!.uid,
    actorEmail: req.authUser!.email || req.authUser!.uid,
    action: `EXPORT_AI_USAGE_${format.toUpperCase()}`,
    targetType: 'ai_usage_events',
    targetId: range.key,
    reason: `Exported ${list.events.length} AI usage telemetry records (${range.label}).`,
    confirmationUsed: false,
    ipAddress: getClientIp(req),
  });

  if (format === 'json') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="clavion-ai-usage-${range.key}.json"`,
    );
    res.send(JSON.stringify({ exportedAt: new Date().toISOString(), timeRange: range, events: list.events }, null, 2));
    return;
  }

  const headers = [
    'requestId',
    'createdAt',
    'userId',
    'isGuest',
    'endpoint',
    'model',
    'mode',
    'status',
    'inputTokens',
    'outputTokens',
    'cachedTokens',
    'thinkingTokens',
    'usageAvailable',
    'durationMs',
    'calculatedCostUsd',
    'errorCategory',
  ];
  const lines = [headers.join(',')];
  for (const ev of list.events) {
    lines.push(
      [
        ev.requestId,
        ev.createdAt,
        ev.userId,
        ev.isGuest,
        ev.endpoint,
        ev.model,
        ev.mode,
        ev.status,
        ev.inputTokens ?? '',
        ev.outputTokens ?? '',
        ev.cachedTokens ?? '',
        ev.thinkingTokens ?? '',
        ev.usageAvailable,
        ev.durationMs,
        ev.calculatedCostUsd,
        ev.errorCategory ?? '',
      ]
        .map(csvEscape)
        .join(','),
    );
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="clavion-ai-usage-${range.key}.csv"`,
  );
  res.send(lines.join('\n'));
});

router.get('/costs', (req: AuthenticatedAdminRequest, res: Response) => {
  const range = resolveTimeRange(
    typeof req.query.range === 'string' ? req.query.range : '30d',
    typeof req.query.from === 'string' ? req.query.from : undefined,
    typeof req.query.to === 'string' ? req.query.to : undefined,
  );
  const pnl = getFinancialPnlReport(range);
  const pricingVersions = listPricingVersions();
  const providerCosts = listProviderCostRecords();
  const sysCfg = listSystemConfiguration();
  const calcMode =
    sysCfg.find((c) => c.key === 'cost_calculation_mode')?.value || 'estimated_unless_billed';

  res.json({
    timeRange: range,
    costCalculationMode: calcMode,
    pnl,
    pricingVersions,
    providerCosts,
  });
});

router.post('/costs/pricing', (req: AuthenticatedAdminRequest, res: Response) => {
  const conf = validateSensitiveConfirmation(req, res, 4);
  if (!conf.ok) return;

  const body = (req.body || {}) as {
    versionTag?: unknown;
    model?: unknown;
    inputPer1MUsd?: unknown;
    outputPer1MUsd?: unknown;
    cachedInputPer1MUsd?: unknown;
    thinkingPer1MUsd?: unknown;
    sourceNote?: unknown;
  };

  if (typeof body.versionTag !== 'string' || !body.versionTag.trim()) {
    res.status(400).json({ error: 'versionTag is required.' });
    return;
  }
  if (typeof body.model !== 'string' || !body.model.trim()) {
    res.status(400).json({ error: 'model is required.' });
    return;
  }

  const inputPer1M = Number(body.inputPer1MUsd ?? 0);
  const outputPer1M = Number(body.outputPer1MUsd ?? 0);
  const cachedPer1M = Number(body.cachedInputPer1MUsd ?? 0);
  const thinkingPer1M = Number(body.thinkingPer1MUsd ?? 0);

  if (
    [inputPer1M, outputPer1M, cachedPer1M, thinkingPer1M].some(
      (n) => !Number.isFinite(n) || n < 0,
    )
  ) {
    res.status(400).json({ error: 'Pricing rates must be valid non-negative numbers.' });
    return;
  }

  const created = createPricingVersion({
    versionTag: body.versionTag.trim(),
    model: body.model.trim(),
    inputPer1MUsd: inputPer1M,
    outputPer1MUsd: outputPer1M,
    cachedInputPer1MUsd: cachedPer1M,
    thinkingPer1MUsd: thinkingPer1M,
    sourceNote:
      typeof body.sourceNote === 'string' && body.sourceNote.trim()
        ? body.sourceNote.trim()
        : conf.reason,
    actorUid: req.authUser!.uid,
    actorEmail: req.authUser!.email || req.authUser!.uid,
    ipAddress: getClientIp(req),
  });

  res.status(201).json({ pricingVersion: created });
});

router.post('/costs/records', (req: AuthenticatedAdminRequest, res: Response) => {
  const conf = validateSensitiveConfirmation(req, res, 4);
  if (!conf.ok) return;

  const body = (req.body || {}) as {
    provider?: unknown;
    category?: unknown;
    periodStart?: unknown;
    periodEnd?: unknown;
    amountUsd?: unknown;
    referenceId?: unknown;
    verificationStatus?: unknown;
  };

  if (typeof body.provider !== 'string' || !body.provider.trim()) {
    res.status(400).json({ error: 'Provider name is required.' });
    return;
  }
  const category = body.category;
  if (
    category !== 'api_billing' &&
    category !== 'infrastructure' &&
    category !== 'processing_fee'
  ) {
    res.status(400).json({ error: 'Invalid cost category (expected api_billing, infrastructure, or processing_fee).' });
    return;
  }

  const amountUsd = Number(body.amountUsd);
  if (!Number.isFinite(amountUsd) || amountUsd < 0) {
    res.status(400).json({ error: 'amountUsd must be a valid non-negative number.' });
    return;
  }

  const today = new Date().toISOString().slice(0, 10);
  const periodStart =
    typeof body.periodStart === 'string' && body.periodStart.trim() ? body.periodStart.trim() : today;
  const periodEnd =
    typeof body.periodEnd === 'string' && body.periodEnd.trim() ? body.periodEnd.trim() : today;
  const verificationStatus =
    body.verificationStatus === 'pending_verification' ? 'pending_verification' : 'verified';

  const record = createProviderCostRecord({
    provider: body.provider.trim(),
    category,
    periodStart,
    periodEnd,
    amountUsd,
    referenceId: typeof body.referenceId === 'string' ? body.referenceId.trim() : undefined,
    notes: conf.reason,
    verificationStatus,
    actorUid: req.authUser!.uid,
    actorEmail: req.authUser!.email || req.authUser!.uid,
    ipAddress: getClientIp(req),
  });

  res.status(201).json({ record });
});

router.get('/finance', (req: AuthenticatedAdminRequest, res: Response) => {
  const range = resolveTimeRange(
    typeof req.query.range === 'string' ? req.query.range : '30d',
    typeof req.query.from === 'string' ? req.query.from : undefined,
    typeof req.query.to === 'string' ? req.query.to : undefined,
  );
  res.json({
    timeRange: range,
    pnl: getFinancialPnlReport(range),
    transactions: listPaymentTransactions(100),
    paymentProvider: getPaymentProviderConnectionStatus(),
  });
});

router.get('/subscriptions', (_req: AuthenticatedAdminRequest, res: Response) => {
  res.json({
    plans: listSubscriptionPlans(),
    subscriptions: listUserSubscriptions(),
    paymentProvider: getPaymentProviderConnectionStatus(),
  });
});

router.put('/subscriptions/plans/:planId', (req: AuthenticatedAdminRequest, res: Response) => {
  const conf = validateSensitiveConfirmation(req, res, 4);
  if (!conf.ok) return;

  const planId = req.params.planId;
  if (planId !== 'free' && planId !== 'pro' && planId !== 'premium') {
    res.status(400).json({ error: 'Plan ID must be free, pro, or premium.' });
    return;
  }

  const body = (req.body || {}) as {
    monthlyPriceUsd?: unknown;
    annualPriceUsd?: unknown;
    dailyRequestLimit?: unknown;
    monthlyTokenLimit?: unknown;
    allowedModels?: unknown;
    active?: unknown;
  };

  const monthlyPriceUsd = Number(body.monthlyPriceUsd ?? 0);
  const annualPriceUsd = Number(body.annualPriceUsd ?? 0);
  const dailyRequestLimit = Number(body.dailyRequestLimit ?? 0);
  const monthlyTokenLimit = Number(body.monthlyTokenLimit ?? 0);

  if (
    [monthlyPriceUsd, annualPriceUsd, dailyRequestLimit, monthlyTokenLimit].some(
      (n) => !Number.isFinite(n) || n < 0,
    )
  ) {
    res.status(400).json({ error: 'Plan numeric limits and pricing must be non-negative.' });
    return;
  }

  const allowedModels = Array.isArray(body.allowedModels)
    ? body.allowedModels.filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
    : [];

  try {
    const plan = updateSubscriptionPlan({
      planId: planId as PlanId,
      monthlyPriceUsd,
      annualPriceUsd,
      dailyRequestLimit: Math.round(dailyRequestLimit),
      monthlyTokenLimit: Math.round(monthlyTokenLimit),
      allowedModels,
      active: body.active !== false,
      reason: conf.reason,
      actorUid: req.authUser!.uid,
      actorEmail: req.authUser!.email || req.authUser!.uid,
      ipAddress: getClientIp(req),
    });
    res.json({ plan });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update plan.' });
  }
});

router.post('/subscriptions/assign', (req: AuthenticatedAdminRequest, res: Response) => {
  const conf = validateSensitiveConfirmation(req, res, 4);
  if (!conf.ok) return;

  const body = (req.body || {}) as {
    uid?: unknown;
    planId?: unknown;
    status?: unknown;
    billingCycle?: unknown;
  };

  if (typeof body.uid !== 'string' || !body.uid.trim()) {
    res.status(400).json({ error: 'Target uid is required.' });
    return;
  }
  if (body.planId !== 'free' && body.planId !== 'pro' && body.planId !== 'premium') {
    res.status(400).json({ error: 'planId must be free, pro, or premium.' });
    return;
  }
  const subStatus: SubscriptionStatus =
    body.status === 'trialing' ||
    body.status === 'past_due' ||
    body.status === 'canceled' ||
    body.status === 'suspended' ||
    body.status === 'expired'
      ? body.status
      : 'active';
  const billingCycle =
    body.billingCycle === 'monthly' || body.billingCycle === 'annual' ? body.billingCycle : 'none';

  try {
    const subscription = assignUserSubscription({
      targetUid: body.uid.trim(),
      planId: body.planId,
      status: subStatus,
      billingCycle,
      reason: conf.reason,
      actorUid: req.authUser!.uid,
      actorEmail: req.authUser!.email || req.authUser!.uid,
      ipAddress: getClientIp(req),
    });
    res.json({ subscription });
  } catch (err) {
    res.status(404).json({ error: err instanceof Error ? err.message : 'User not found.' });
  }
});

router.get('/quotas', (_req: AuthenticatedAdminRequest, res: Response) => {
  const plans = listSubscriptionPlans();
  const dir = listDirectoryUsers({ limit: 100, sortBy: 'totalRequests', sortDir: 'desc' });
  const cfg = listSystemConfiguration();
  const guestDailyRequestLimit = Number(
    cfg.find((c) => c.key === 'guest_daily_request_limit')?.value || 30,
  );
  const blockedEvents = listOperationalEvents({ category: 'rate_limit', limit: 30 }).events;

  res.json({
    plans,
    users: dir.users,
    totalUsers: dir.total,
    guestDailyRequestLimit,
    recentThrottleEvents: blockedEvents,
  });
});

router.get('/security', (_req: AuthenticatedAdminRequest, res: Response) => {
  const roles = listAdminRoles();
  const securityEvents = listOperationalEvents({ limit: 120 }).events;
  const bootstrap = getBootstrapAdminConfig();
  res.json({
    roles,
    securityEvents,
    bootstrapSummary: {
      configuredEmails: Array.from(bootstrap.emails),
      configuredUidCount: bootstrap.uids.size,
    },
  });
});

router.post('/roles/grant', (req: AuthenticatedAdminRequest, res: Response) => {
  const conf = validateSensitiveConfirmation(req, res, 4);
  if (!conf.ok) return;

  const { uid, email, notes } = (req.body || {}) as {
    uid?: unknown;
    email?: unknown;
    notes?: unknown;
  };
  if (typeof uid !== 'string' || !uid.trim() || typeof email !== 'string' || !email.trim()) {
    res.status(400).json({ error: 'Target Firebase uid and verified email are required.' });
    return;
  }

  const role = grantSuperAdminRole({
    targetUid: uid.trim(),
    targetEmail: email.trim(),
    actorUid: req.authUser!.uid,
    actorEmail: req.authUser!.email || req.authUser!.uid,
    reason: conf.reason,
    notes: typeof notes === 'string' ? notes.trim() : undefined,
    ipAddress: getClientIp(req),
  });

  res.status(201).json({ role });
});

router.post('/roles/revoke', (req: AuthenticatedAdminRequest, res: Response) => {
  const conf = validateSensitiveConfirmation(req, res, 4);
  if (!conf.ok) return;

  const { uid } = (req.body || {}) as { uid?: unknown };
  if (typeof uid !== 'string' || !uid.trim()) {
    res.status(400).json({ error: 'Target uid is required.' });
    return;
  }

  try {
    revokeSuperAdminRole({
      targetUid: uid.trim(),
      actorUid: req.authUser!.uid,
      actorEmail: req.authUser!.email || req.authUser!.uid,
      reason: conf.reason,
      ipAddress: getClientIp(req),
    });
    res.json({ revoked: true, uid: uid.trim() });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to revoke role.' });
  }
});

router.get('/audit-logs', (req: AuthenticatedAdminRequest, res: Response) => {
  const result = listAdminAuditLogs({
    action: typeof req.query.action === 'string' && req.query.action ? req.query.action : undefined,
    limit: typeof req.query.limit === 'string' ? Number(req.query.limit) : 50,
    offset: typeof req.query.offset === 'string' ? Number(req.query.offset) : 0,
  });
  res.json(result);
});

router.get('/audit-logs/export', (req: AuthenticatedAdminRequest, res: Response) => {
  const result = listAdminAuditLogs({ limit: 5000, offset: 0 });
  const headers = [
    'id',
    'createdAt',
    'actorUid',
    'actorEmail',
    'action',
    'targetType',
    'targetId',
    'reason',
    'confirmationUsed',
    'ipAddress',
  ];
  const lines = [headers.join(',')];
  for (const log of result.logs) {
    lines.push(
      [
        log.id,
        log.createdAt,
        log.actorUid,
        log.actorEmail,
        log.action,
        log.targetType,
        log.targetId,
        log.reason,
        log.confirmationUsed,
        log.ipAddress ?? '',
      ]
        .map(csvEscape)
        .join(','),
    );
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="clavion-admin-audit-logs.csv"');
  res.send(lines.join('\n'));
});

router.get('/system-health', async (req: AuthenticatedAdminRequest, res: Response) => {
  const dbMetrics = getSystemHealthDbMetrics();
  const geminiConfigured = isGeminiConfigured();
  const [fbProbe, gemProbe] = await Promise.all([
    probeFirestoreConnectivity(req.authToken),
    req.query.probeGemini === '1' ? probeGeminiConnectivity() : Promise.resolve(null),
  ]);

  const mem = process.memoryUsage();
  const errorRatePct24h =
    dbMetrics.totalRequests24h > 0
      ? Number(((dbMetrics.failedRequests24h / dbMetrics.totalRequests24h) * 100).toFixed(2))
      : null;

  const geminiHealth: SystemHealthReport['gemini'] = !geminiConfigured
    ? {
        status: 'NOT_CONFIGURED',
        latencyMs: null,
        apiKeyConfigured: false,
        activeModelsObserved: null,
        detail: 'GEMINI_API_KEY is not configured in server environment.',
      }
    : gemProbe === null
      ? {
          status: 'UNPROBED',
          latencyMs: null,
          apiKeyConfigured: true,
          activeModelsObserved: null,
          detail: 'GEMINI_API_KEY configured on server (click Live Probe to verify live SDK round-trip).',
        }
      : {
          status: gemProbe.status === 'CONNECTED' ? 'HEALTHY' : 'ERROR',
          latencyMs: gemProbe.latencyMs,
          apiKeyConfigured: true,
          activeModelsObserved: gemProbe.status === 'CONNECTED' ? 1 : 0,
          detail: gemProbe.detail,
        };

  const report: SystemHealthReport = {
    checkedAt: new Date().toISOString(),
    process: {
      uptimeSeconds: Math.round(process.uptime()),
      nodeVersion: process.version,
      rssMb: Math.round(mem.rss / (1024 * 1024)),
      heapUsedMb: Math.round(mem.heapUsed / (1024 * 1024)),
    },
    sqlite: {
      status: dbMetrics.sqliteStatus,
      latencyMs: dbMetrics.sqliteLatencyMs,
      path: path.basename(getClavionDbPath()),
    },
    firebase: {
      status: fbProbe.status,
      latencyMs: fbProbe.latencyMs,
      projectId: fbProbe.projectId,
      databaseId: fbProbe.databaseId,
      detail: fbProbe.detail,
    },
    gemini: geminiHealth,
    metrics: {
      totalRequests24h: dbMetrics.totalRequests24h,
      failedRequests24h: dbMetrics.failedRequests24h,
      errorRatePct24h,
      avgLatencyMs24h: dbMetrics.avgLatencyMs24h,
      sseDisconnects24h: dbMetrics.sseDisconnects24h,
      rateLimitEvents24h: dbMetrics.rateLimitEvents24h,
      dbWriteFailures24h: dbMetrics.dbWriteFailures24h,
    },
    recentErrors: dbMetrics.recentErrors,
  };

  res.json(report);
});

router.get('/settings', (_req: AuthenticatedAdminRequest, res: Response) => {
  res.json({
    config: listSystemConfiguration(),
    paymentProvider: getPaymentProviderConnectionStatus(),
    geminiConfigured: isGeminiConfigured(),
    privacyGuarantees: [
      'Private user conversations, prompts, and long-term memories are excluded from Super Admin analytics endpoints.',
      'Firestore security rules enforce strict owner-only access on conversations, messages, and memories.',
      'All BI metrics carry explicit provenance and never synthesize placeholder data.',
    ],
  });
});

router.put('/settings/:key', (req: AuthenticatedAdminRequest, res: Response) => {
  const conf = validateSensitiveConfirmation(req, res, 4);
  if (!conf.ok) return;

  const { value } = (req.body || {}) as { value?: unknown };
  if (typeof value !== 'string') {
    res.status(400).json({ error: 'String value is required.' });
    return;
  }

  try {
    const entry = updateSystemConfiguration({
      key: req.params.key,
      value: value.trim(),
      reason: conf.reason,
      actorUid: req.authUser!.uid,
      actorEmail: req.authUser!.email || req.authUser!.uid,
      ipAddress: getClientIp(req),
    });
    res.json({ entry });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update setting.' });
  }
});

router.post('/sync-firestore', async (req: AuthenticatedAdminRequest, res: Response) => {
  const conf = validateSensitiveConfirmation(req, res, 4);
  if (!conf.ok) return;

  const result = await syncBiSnapshotToFirestore(req.authToken!);
  recordAdminAuditLog({
    actorUid: req.authUser!.uid,
    actorEmail: req.authUser!.email || req.authUser!.uid,
    action: 'SYNC_FIRESTORE_BI',
    targetType: 'firestore',
    targetId: 'bi_snapshot',
    reason: conf.reason,
    confirmationUsed: true,
    metadata: {
      syncedCount: result.syncedCount,
      failedCount: result.failedCount,
      collectionsSynced: result.collectionsSynced,
    },
    ipAddress: getClientIp(req),
  });

  res.json(result);
});

router.get('/apk', (_req: AuthenticatedAdminRequest, res: Response) => {
  res.json(getApkDistributionStatus());
});

router.post('/apk/upload', (req: AuthenticatedAdminRequest, res: Response) => {
  const conf = validateSensitiveConfirmation(req, res, 4);
  if (!conf.ok) return;

  const { fileName, base64Data } = (req.body || {}) as {
    fileName?: unknown;
    base64Data?: unknown;
  };
  if (typeof base64Data !== 'string' || !base64Data.trim()) {
    res.status(400).json({ error: 'base64Data of the signed .apk file is required.' });
    return;
  }

  const cleanedName = typeof fileName === 'string' ? fileName.trim() : 'Clavion-AI.apk';
  if (cleanedName && !cleanedName.toLowerCase().endsWith('.apk')) {
    res.status(400).json({ error: 'Uploaded file must have a .apk extension.' });
    return;
  }

  try {
    const cleanBase64 = base64Data.includes(',') ? base64Data.split(',')[1] || '' : base64Data;
    const buffer = Buffer.from(cleanBase64.trim(), 'base64');
    const extracted = extractApkSigningInfo(buffer);
    if (extracted.packageName) {
      updateSystemConfiguration({
        key: 'android_twa_package_name',
        value: extracted.packageName,
        reason: `${conf.reason} (auto-extracted package_name)`,
        actorUid: req.authUser!.uid,
        actorEmail: req.authUser!.email || req.authUser!.uid,
        ipAddress: getClientIp(req),
      });
    }
    if (extracted.sha256Fingerprints.length > 0) {
      updateSystemConfiguration({
        key: 'android_twa_sha256',
        value: extracted.sha256Fingerprints.join(','),
        reason: `${conf.reason} (auto-extracted signing SHA-256)`,
        actorUid: req.authUser!.uid,
        actorEmail: req.authUser!.email || req.authUser!.uid,
        ipAddress: getClientIp(req),
      });
    }
    const status = saveUploadedApkBuffer(buffer);
    const twa = resolveDigitalAssetLinksPayload();
    recordAdminAuditLog({
      actorUid: req.authUser!.uid,
      actorEmail: req.authUser!.email || req.authUser!.uid,
      action: 'UPLOAD_ANDROID_APK',
      targetType: 'android_apk',
      targetId: status.fileName,
      reason: conf.reason,
      confirmationUsed: true,
      metadata: {
        fileName: cleanedName,
        fileSizeBytes: status.fileSizeBytes,
        twaPackage: extracted.packageName,
        twaFingerprints: extracted.sha256Fingerprints,
      },
      ipAddress: getClientIp(req),
    });
    res.status(201).json({ status, extracted, twa });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to save Android APK file.',
    });
  }
});

router.put('/apk/url', (req: AuthenticatedAdminRequest, res: Response) => {
  const conf = validateSensitiveConfirmation(req, res, 4);
  if (!conf.ok) return;

  const { downloadUrl } = (req.body || {}) as { downloadUrl?: unknown };
  if (typeof downloadUrl !== 'string') {
    res.status(400).json({ error: 'downloadUrl string is required.' });
    return;
  }
  const trimmed = downloadUrl.trim();
  if (trimmed && !isValidSafeApkUrl(trimmed)) {
    res.status(400).json({
      error: 'Please enter a valid public https:// direct download link to your Clavion-AI.apk file.',
    });
    return;
  }

  updateSystemConfiguration({
    key: 'android_apk_download_url',
    value: trimmed,
    reason: conf.reason,
    actorUid: req.authUser!.uid,
    actorEmail: req.authUser!.email || req.authUser!.uid,
    ipAddress: getClientIp(req),
  });
  res.json({ status: getApkDistributionStatus() });
});

router.delete('/apk', (req: AuthenticatedAdminRequest, res: Response) => {
  const conf = validateSensitiveConfirmation(req, res, 4);
  if (!conf.ok) return;

  const status = removeUploadedApkFile();
  recordAdminAuditLog({
    actorUid: req.authUser!.uid,
    actorEmail: req.authUser!.email || req.authUser!.uid,
    action: 'DELETE_UPLOADED_APK',
    targetType: 'android_apk',
    targetId: 'Clavion-AI.apk',
    reason: conf.reason,
    confirmationUsed: true,
    ipAddress: getClientIp(req),
  });
  res.json({ status });
});

router.get('/twa', (_req: AuthenticatedAdminRequest, res: Response) => {
  res.json(resolveDigitalAssetLinksPayload());
});

router.post('/twa', (req: AuthenticatedAdminRequest, res: Response) => {
  const conf = validateSensitiveConfirmation(req, res, 4);
  if (!conf.ok) return;

  const { apkBase64, assetlinksJson, packageNames, sha256Fingerprints } = (req.body || {}) as {
    apkBase64?: unknown;
    assetlinksJson?: unknown;
    packageNames?: unknown;
    sha256Fingerprints?: unknown;
  };

  try {
    if (typeof apkBase64 === 'string' && apkBase64.trim()) {
      const cleanBase64 = apkBase64.includes(',') ? apkBase64.split(',')[1] || '' : apkBase64;
      const buffer = Buffer.from(cleanBase64.trim(), 'base64');
      const check = validateApkBuffer(buffer);
      if (!check.ok) {
        res.status(400).json({ error: check.error });
        return;
      }
      const extracted = extractApkSigningInfo(buffer);
      if (extracted.sha256Fingerprints.length === 0) {
        res.status(400).json({
          error: 'Could not find a signing certificate inside this APK. Make sure it is a signed release APK.',
        });
        return;
      }
      if (extracted.packageName) {
        updateSystemConfiguration({
          key: 'android_twa_package_name',
          value: extracted.packageName,
          reason: conf.reason,
          actorUid: req.authUser!.uid,
          actorEmail: req.authUser!.email || req.authUser!.uid,
          ipAddress: getClientIp(req),
        });
      }
      updateSystemConfiguration({
        key: 'android_twa_sha256',
        value: extracted.sha256Fingerprints.join(','),
        reason: conf.reason,
        actorUid: req.authUser!.uid,
        actorEmail: req.authUser!.email || req.authUser!.uid,
        ipAddress: getClientIp(req),
      });
      updateSystemConfiguration({
        key: 'android_assetlinks_json',
        value: '',
        reason: conf.reason,
        actorUid: req.authUser!.uid,
        actorEmail: req.authUser!.email || req.authUser!.uid,
        ipAddress: getClientIp(req),
      });
      res.json({ extracted, twa: resolveDigitalAssetLinksPayload() });
      return;
    }

    if (typeof assetlinksJson === 'string' && assetlinksJson.trim()) {
      const parsed = parseCustomAssetLinksJson(assetlinksJson);
      if (!parsed) {
        res.status(400).json({
          error:
            'Invalid assetlinks.json: must be a JSON array with namespace "android_app", valid package_name, and real 64-hex SHA-256 fingerprint(s).',
        });
        return;
      }
      updateSystemConfiguration({
        key: 'android_assetlinks_json',
        value: JSON.stringify(parsed),
        reason: conf.reason,
        actorUid: req.authUser!.uid,
        actorEmail: req.authUser!.email || req.authUser!.uid,
        ipAddress: getClientIp(req),
      });
      res.json({ twa: resolveDigitalAssetLinksPayload() });
      return;
    }

    const pkgList = typeof packageNames === 'string' ? parsePackageNameList(packageNames) : [];
    const fpList =
      typeof sha256Fingerprints === 'string' ? parseSha256FingerprintList(sha256Fingerprints) : [];
    if (fpList.length === 0) {
      res.status(400).json({
        error: 'Enter a valid 64-character SHA-256 certificate fingerprint (with or without colons).',
      });
      return;
    }
    if (pkgList.length > 0) {
      updateSystemConfiguration({
        key: 'android_twa_package_name',
        value: pkgList.join(','),
        reason: conf.reason,
        actorUid: req.authUser!.uid,
        actorEmail: req.authUser!.email || req.authUser!.uid,
        ipAddress: getClientIp(req),
      });
    }
    updateSystemConfiguration({
      key: 'android_twa_sha256',
      value: fpList.join(','),
      reason: conf.reason,
      actorUid: req.authUser!.uid,
      actorEmail: req.authUser!.email || req.authUser!.uid,
      ipAddress: getClientIp(req),
    });
    updateSystemConfiguration({
      key: 'android_assetlinks_json',
      value: '',
      reason: conf.reason,
      actorUid: req.authUser!.uid,
      actorEmail: req.authUser!.email || req.authUser!.uid,
      ipAddress: getClientIp(req),
    });
    res.json({ twa: resolveDigitalAssetLinksPayload() });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to save Digital Asset Links configuration.',
    });
  }
});

export default router;
