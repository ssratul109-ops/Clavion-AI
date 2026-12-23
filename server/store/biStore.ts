import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'url';
import type {
  AccountStatus,
  AdminAuditLogRecord,
  AdminOverviewPayload,
  AdminRoleRecord,
  AiUsageEventRecord,
  DirectoryUserRecord,
  MetricProvenance,
  OperationalEventRecord,
  PaymentTransactionRecord,
  PlanId,
  PricingVersionRecord,
  ProvenanceStatus,
  ProviderCostRecord,
  SubscriptionPlanRecord,
  SubscriptionStatus,
  SystemConfigEntry,
  TimeRangeWindow,
  UserSubscriptionRecord,
} from '../../src/types/admin.ts';
import type { VerifiedFirebaseUser } from '../auth/firebaseJwt.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

const INITIAL_OWNER_EMAIL = 'ssratul109@gmail.com';

let dbInstance: DatabaseSync | null = null;
let configuredDbPath: string =
  process.env.CLAVION_BI_DB_PATH || path.join(ROOT_DIR, 'data', 'clavion-bi.sqlite');

export function setClavionDbPath(nextPath: string): void {
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // Ignore close error
    }
    dbInstance = null;
  }
  configuredDbPath = nextPath;
}

export function getClavionDbPath(): string {
  return configuredDbPath;
}

export function getBootstrapAdminConfig(): {
  emails: Set<string>;
  uids: Set<string>;
} {
  const emailSet = new Set<string>([INITIAL_OWNER_EMAIL]);
  const rawEmails = process.env.SUPER_ADMIN_EMAILS || '';
  for (const part of rawEmails.split(',')) {
    const clean = part.trim().toLowerCase();
    if (clean) emailSet.add(clean);
  }

  const uidSet = new Set<string>();
  const rawUids = process.env.SUPER_ADMIN_UIDS || '';
  for (const part of rawUids.split(',')) {
    const clean = part.trim();
    if (clean) uidSet.add(clean);
  }

  return { emails: emailSet, uids: uidSet };
}

function nowIso(): string {
  return new Date().toISOString();
}

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '')}`;
}

export function getPaymentProviderConnectionStatus(): {
  connected: boolean;
  provider: string | null;
  webhookConfigured: boolean;
} {
  const stripeKey = Boolean(process.env.STRIPE_SECRET_KEY?.trim());
  const webhookSecret = Boolean(
    process.env.STRIPE_WEBHOOK_SECRET?.trim() || process.env.PAYMENT_WEBHOOK_SECRET?.trim(),
  );
  return {
    connected: stripeKey && webhookSecret,
    provider: stripeKey ? 'stripe' : webhookSecret ? 'webhook_configured' : null,
    webhookConfigured: webhookSecret,
  };
}

export function resolveTimeRange(
  rangeKey?: string | null,
  fromParam?: string | null,
  toParam?: string | null,
): TimeRangeWindow {
  const now = new Date();
  const toIso = now.toISOString();

  if (rangeKey === 'custom' && fromParam && toParam) {
    const f = new Date(fromParam);
    const t = new Date(toParam);
    if (!Number.isNaN(f.getTime()) && !Number.isNaN(t.getTime()) && f <= t) {
      return {
        key: 'custom',
        from: f.toISOString(),
        to: t.toISOString(),
        label: `${f.toISOString().slice(0, 10)} to ${t.toISOString().slice(0, 10)}`,
      };
    }
  }

  if (rangeKey === '24h') {
    const from = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
    return { key: '24h', from, to: toIso, label: 'Last 24 hours' };
  }
  if (rangeKey === '7d') {
    const from = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
    return { key: '7d', from, to: toIso, label: 'Last 7 days' };
  }
  if (rangeKey === '90d') {
    const from = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000).toISOString();
    return { key: '90d', from, to: toIso, label: 'Last 90 days' };
  }
  if (rangeKey === 'all') {
    return { key: 'all', from: '1970-01-01T00:00:00.000Z', to: toIso, label: 'All recorded history' };
  }

  const from = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
  return { key: '30d', from, to: toIso, label: 'Last 30 days' };
}

function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  if (configuredDbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(configuredDbPath), { recursive: true });
  }

  const db = new DatabaseSync(configuredDbPath);
  if (configuredDbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
    db.exec('PRAGMA synchronous = NORMAL;');
    db.exec('PRAGMA cache_size = -64000;'); // 64 MB in-memory page cache
    db.exec('PRAGMA temp_store = MEMORY;'); // Keep temporary tables and sorts in RAM
    db.exec('PRAGMA mmap_size = 268435456;'); // 256 MB memory-mapped I/O
  }
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_roles (
      uid TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'super_admin',
      active INTEGER NOT NULL DEFAULT 1,
      granted_by TEXT NOT NULL,
      granted_at TEXT NOT NULL,
      revoked_at TEXT,
      notes TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_audit_logs (
      id TEXT PRIMARY KEY,
      actor_uid TEXT NOT NULL,
      actor_email TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      confirmation_used INTEGER NOT NULL DEFAULT 0,
      metadata_json TEXT,
      ip_address TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_audit_created ON admin_audit_logs(created_at DESC);

    CREATE TABLE IF NOT EXISTS user_directory (
      uid TEXT PRIMARY KEY,
      email TEXT NOT NULL DEFAULT '',
      display_name TEXT NOT NULL DEFAULT '',
      email_verified INTEGER NOT NULL DEFAULT 0,
      provider_id TEXT NOT NULL DEFAULT 'unknown',
      account_status TEXT NOT NULL DEFAULT 'active',
      ban_reason TEXT,
      suspended_at TEXT,
      banned_at TEXT,
      created_at TEXT NOT NULL,
      last_login_at TEXT,
      last_activity_at TEXT,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_users_status ON user_directory(account_status);
    CREATE INDEX IF NOT EXISTS idx_users_activity ON user_directory(last_activity_at DESC);

    CREATE TABLE IF NOT EXISTS subscription_plans (
      plan_id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      tagline TEXT NOT NULL,
      monthly_price_usd REAL NOT NULL,
      annual_price_usd REAL NOT NULL,
      daily_request_limit INTEGER NOT NULL,
      monthly_token_limit INTEGER NOT NULL,
      allowed_models_json TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL,
      updated_by TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_subscriptions (
      uid TEXT PRIMARY KEY,
      plan_id TEXT NOT NULL DEFAULT 'free',
      status TEXT NOT NULL DEFAULT 'active',
      billing_cycle TEXT NOT NULL DEFAULT 'none',
      provider TEXT NOT NULL DEFAULT 'none',
      provider_subscription_id TEXT,
      current_period_start TEXT,
      current_period_end TEXT,
      cancel_at_period_end INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      updated_by TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pricing_versions (
      id TEXT PRIMARY KEY,
      version_tag TEXT NOT NULL,
      model TEXT NOT NULL,
      input_per_1m_usd REAL NOT NULL,
      output_per_1m_usd REAL NOT NULL,
      cached_input_per_1m_usd REAL NOT NULL DEFAULT 0,
      thinking_per_1m_usd REAL NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'USD',
      effective_from TEXT NOT NULL,
      effective_to TEXT,
      source_note TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_pricing_model_active ON pricing_versions(model, active, effective_from DESC);

    CREATE TABLE IF NOT EXISTS ai_usage_events (
      request_id TEXT PRIMARY KEY,
      idempotency_key TEXT UNIQUE NOT NULL,
      user_id TEXT NOT NULL,
      is_guest INTEGER NOT NULL DEFAULT 0,
      endpoint TEXT NOT NULL,
      model TEXT NOT NULL,
      mode TEXT NOT NULL,
      tool_preset TEXT NOT NULL DEFAULT 'auto',
      status TEXT NOT NULL,
      input_tokens INTEGER,
      output_tokens INTEGER,
      cached_tokens INTEGER,
      thinking_tokens INTEGER,
      usage_available INTEGER NOT NULL DEFAULT 0,
      usage_source TEXT NOT NULL DEFAULT 'unavailable',
      duration_ms INTEGER NOT NULL DEFAULT 0,
      error_category TEXT,
      error_message TEXT,
      cancelled INTEGER NOT NULL DEFAULT 0,
      calculated_cost_usd REAL NOT NULL DEFAULT 0,
      pricing_version_id TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_usage_created ON ai_usage_events(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_usage_user_created ON ai_usage_events(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_usage_model ON ai_usage_events(model);

    CREATE TABLE IF NOT EXISTS daily_usage_aggregates (
      agg_id TEXT PRIMARY KEY,
      date_utc TEXT NOT NULL,
      model TEXT NOT NULL,
      mode TEXT NOT NULL,
      request_count INTEGER NOT NULL DEFAULT 0,
      success_count INTEGER NOT NULL DEFAULT 0,
      failed_count INTEGER NOT NULL DEFAULT 0,
      cancelled_count INTEGER NOT NULL DEFAULT 0,
      input_tokens INTEGER NOT NULL DEFAULT 0,
      output_tokens INTEGER NOT NULL DEFAULT 0,
      cached_tokens INTEGER NOT NULL DEFAULT 0,
      thinking_tokens INTEGER NOT NULL DEFAULT 0,
      calculated_cost_usd REAL NOT NULL DEFAULT 0,
      total_duration_ms INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_daily_agg_date ON daily_usage_aggregates(date_utc DESC);

    CREATE TABLE IF NOT EXISTS payment_transactions (
      id TEXT PRIMARY KEY,
      uid TEXT NOT NULL,
      subscription_plan_id TEXT,
      provider TEXT NOT NULL,
      provider_intent_id TEXT,
      provider_charge_id TEXT,
      type TEXT NOT NULL,
      status TEXT NOT NULL,
      gross_amount_cents INTEGER NOT NULL,
      fee_amount_cents INTEGER NOT NULL DEFAULT 0,
      net_amount_cents INTEGER NOT NULL,
      refunded_amount_cents INTEGER NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'usd',
      invoice_number TEXT,
      verified_by_webhook INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_tx_created ON payment_transactions(created_at DESC);

    CREATE TABLE IF NOT EXISTS payment_webhook_events (
      event_id TEXT PRIMARY KEY,
      provider TEXT NOT NULL,
      event_type TEXT NOT NULL,
      signature_verified INTEGER NOT NULL,
      payload_hash TEXT NOT NULL,
      processing_status TEXT NOT NULL,
      error_message TEXT,
      received_at TEXT NOT NULL,
      processed_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS provider_cost_records (
      id TEXT PRIMARY KEY,
      provider TEXT NOT NULL,
      category TEXT NOT NULL,
      period_start TEXT NOT NULL,
      period_end TEXT NOT NULL,
      amount_usd REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'USD',
      source TEXT NOT NULL,
      verification_status TEXT NOT NULL,
      reference_id TEXT,
      notes TEXT NOT NULL,
      recorded_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_cost_records_created ON provider_cost_records(created_at DESC);

    CREATE TABLE IF NOT EXISTS operational_events (
      id TEXT PRIMARY KEY,
      category TEXT NOT NULL,
      severity TEXT NOT NULL,
      user_id TEXT,
      ip_address TEXT,
      endpoint TEXT,
      message TEXT NOT NULL,
      metadata_json TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_ops_created ON operational_events(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_ops_category ON operational_events(category, created_at DESC);

    CREATE TABLE IF NOT EXISTS system_configuration (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_by TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  seedInitialConfiguration(db);
  dbInstance = db;
  return db;
}

function seedInitialConfiguration(db: DatabaseSync): void {
  const now = nowIso();

  // Plan configurations (these are system tier rules, NEVER fake subscriptions or users)
  const planCountRow = db
    .prepare('SELECT COUNT(*) as count FROM subscription_plans')
    .get() as { count: number };
  if (planCountRow.count === 0) {
    const insertPlan = db.prepare(`
      INSERT INTO subscription_plans
      (plan_id, name, tagline, monthly_price_usd, annual_price_usd, daily_request_limit, monthly_token_limit, allowed_models_json, active, updated_at, updated_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 'system_config')
    `);

    const freeModels = JSON.stringify([
      'gemini-helium',
      'gemini-4-hydrogen',
      'gemini-3.8-flash',
      'gemini-3.7-flash',
      'gemini-3.6-flash',
      'gemini-3.5-flash',
      'gemini-3.5-flash-lite',
      'gemini-3.1-flash-lite',
      'gemma-4-26b-a4b-it',
      'gemma-4-31b-it',
      'gemini-3.5-transcribe',
      'gemini-3.8-flash-lite-tts',
      'gemini-3.8-flash-tts',
      'gemini-embedding-2',
      'gemini-decision-2',
      'gemini-decision-1',
      'gemini-4-live',
      'gemini-4-live-translate',
      'gemini-3.5-transcribe-live',
    ]);

    insertPlan.run(
      'free',
      'Free',
      'Standard free-tier intelligence access',
      0,
      0,
      100,
      1000000,
      freeModels,
      now,
    );
    insertPlan.run(
      'pro',
      'Pro',
      'Extended daily request and token capacity',
      20,
      192,
      1000,
      10000000,
      freeModels,
      now,
    );
    insertPlan.run(
      'premium',
      'Premium',
      'High-volume workspace allocation & priority support',
      60,
      576,
      5000,
      50000000,
      freeModels,
      now,
    );
  }

  // Model-specific pricing schedule (used ONLY for "Calculated Cost", distinct from provider billing)
  const pricingCountRow = db
    .prepare('SELECT COUNT(*) as count FROM pricing_versions')
    .get() as { count: number };
  if (pricingCountRow.count === 0) {
    const insertPricing = db.prepare(`
      INSERT INTO pricing_versions
      (id, version_tag, model, input_per_1m_usd, output_per_1m_usd, cached_input_per_1m_usd, thinking_per_1m_usd, currency, effective_from, effective_to, source_note, active, created_by, created_at)
      VALUES (?, 'v2026.12-schedule', ?, ?, ?, ?, ?, 'USD', ?, NULL, ?, 1, 'system_config', ?)
    `);

    const note =
      'Clavion reference model rate schedule (Calculated Usage Cost — NOT verified provider billing)';
    const effective = '2026-01-01T00:00:00.000Z';

    const schedule: Array<[string, number, number, number, number]> = [
      ['gemini-helium', 0.15, 0.6, 0.0375, 0.6],
      ['gemini-4-hydrogen', 0.15, 0.6, 0.0375, 0.6],
      ['gemini-3.8-flash', 0.15, 0.6, 0.0375, 0.6],
      ['gemini-3.7-flash', 0.15, 0.6, 0.0375, 0.6],
      ['gemini-3.6-flash', 0.15, 0.6, 0.0375, 0.6],
      ['gemini-3.5-flash', 0.15, 0.6, 0.0375, 0.6],
      ['gemini-3.5-flash-lite', 0.075, 0.3, 0.01875, 0.3],
      ['gemini-3.1-flash-lite', 0.075, 0.3, 0.01875, 0.3],
      ['gemma-4-26b-a4b-it', 0.05, 0.15, 0, 0],
      ['gemma-4-31b-it', 0.06, 0.2, 0, 0],
      ['gemini-3.5-transcribe', 0.1, 0.4, 0, 0],
      ['gemini-3.8-flash-lite-tts', 0.1, 0.6, 0, 0],
      ['gemini-3.8-flash-tts', 0.25, 1.2, 0, 0],
      ['gemini-embedding-2', 0.05, 0, 0, 0],
      ['gemini-decision-2', 0.1, 0, 0, 0],
      ['gemini-decision-1', 0.1, 0, 0, 0],
      ['gemini-4-live', 0.5, 2.0, 0, 0],
      ['gemini-4-live-translate', 0.5, 2.0, 0, 0],
      ['gemini-3.5-transcribe-live', 0.15, 0, 0, 0],
    ];

    for (const [model, inp, out, cached, think] of schedule) {
      insertPricing.run(
        makeId('pv'),
        model,
        inp,
        out,
        cached,
        think,
        effective,
        note,
        now,
      );
    }
  }

  // Idempotent forward migration for existing DBs so new free-tier models (e.g., gemini-helium, gemini-decision-2) are permitted
  const requiredFreeModels = [
    'gemini-helium',
    'gemini-decision-2',
    'gemini-3.8-flash',
    'gemini-3.7-flash',
    'gemma-4-26b-a4b-it',
    'gemma-4-31b-it',
  ];
  const existingPlans = db
    .prepare('SELECT plan_id, allowed_models_json FROM subscription_plans')
    .all() as Array<{ plan_id: string; allowed_models_json: string }>;
  const updatePlanModels = db.prepare(
    'UPDATE subscription_plans SET allowed_models_json = ?, updated_at = ? WHERE plan_id = ?',
  );
  for (const plan of existingPlans) {
    try {
      const parsed = JSON.parse(plan.allowed_models_json || '[]') as string[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        let changed = false;
        for (const reqModel of requiredFreeModels) {
          if (!parsed.includes(reqModel)) {
            parsed.push(reqModel);
            changed = true;
          }
        }
        if (changed) {
          updatePlanModels.run(JSON.stringify(parsed), now, plan.plan_id);
        }
      }
    } catch {
      // Ignore malformed JSON on custom plans
    }
  }

  const migratedPricingDefaults: Array<[string, number, number, number, number]> = [
    ['gemini-decision-2', 0.1, 0, 0, 0],
    ['gemini-helium', 0.15, 0.6, 0.0375, 0.6],
    ['gemini-3.8-flash', 0.15, 0.6, 0.0375, 0.6],
    ['gemini-3.7-flash', 0.15, 0.6, 0.0375, 0.6],
    ['gemma-4-26b-a4b-it', 0.05, 0.15, 0, 0],
    ['gemma-4-31b-it', 0.06, 0.2, 0, 0],
  ];
  const countPricingStmt = db.prepare(
    'SELECT COUNT(*) as c FROM pricing_versions WHERE model = ? AND active = 1',
  );
  const insertMigratedPricing = db.prepare(`
    INSERT INTO pricing_versions
    (id, version_tag, model, input_per_1m_usd, output_per_1m_usd, cached_input_per_1m_usd, thinking_per_1m_usd, currency, effective_from, effective_to, source_note, active, created_by, created_at)
    VALUES (?, 'v2026.12-schedule', ?, ?, ?, ?, ?, 'USD', '2026-01-01T00:00:00.000Z', NULL, 'Clavion reference model rate schedule (Calculated Usage Cost — NOT verified provider billing)', 1, 'system_config', ?)
  `);
  for (const [mName, inp, out, cached, think] of migratedPricingDefaults) {
    const existingCount = countPricingStmt.get(mName) as { c: number };
    if (existingCount.c === 0) {
      insertMigratedPricing.run(makeId('pv'), mName, inp, out, cached, think, now);
    }
  }

  const configDefaults: Array<[string, string]> = [
    ['retention_usage_days', '90'],
    ['retention_audit_days', '365'],
    ['retention_ops_days', '60'],
    ['guest_daily_request_limit', '30'],
    ['cost_calculation_mode', 'token_schedule_estimate'],
    ['maintenance_mode', 'false'],
    ['android_apk_download_url', ''],
    ['android_twa_package_name', 'ai.clavion.twa'],
    ['android_twa_sha256', ''],
    ['android_assetlinks_json', ''],
  ];

  const insertCfg = db.prepare(`
    INSERT OR IGNORE INTO system_configuration (key, value, updated_by, updated_at)
    VALUES (?, ?, 'system_config', ?)
  `);
  for (const [k, v] of configDefaults) {
    insertCfg.run(k, v, now);
  }
}

export function bootstrapOwnerIfEligible(user: VerifiedFirebaseUser): {
  isSuperAdmin: boolean;
  bootstrappedNow: boolean;
} {
  if (!user.emailVerified) {
    return { isSuperAdmin: false, bootstrappedNow: false };
  }

  const db = getDb();
  const existing = db
    .prepare('SELECT uid, role, active FROM admin_roles WHERE uid = ?')
    .get(user.uid) as { uid: string; role: string; active: number } | undefined;

  if (existing && existing.role === 'super_admin' && existing.active === 1) {
    return { isSuperAdmin: true, bootstrappedNow: false };
  }

  // Explicit revocation blocks automatic re-grant unless re-authorized by a super_admin
  if (existing && existing.active === 0) {
    return { isSuperAdmin: false, bootstrappedNow: false };
  }

  const { emails, uids } = getBootstrapAdminConfig();
  const isOwnerMatch = uids.has(user.uid) || (user.email && emails.has(user.email.toLowerCase()));
  if (!isOwnerMatch) {
    return { isSuperAdmin: false, bootstrappedNow: false };
  }

  const now = nowIso();
  db.prepare(`
    INSERT INTO admin_roles (uid, email, role, active, granted_by, granted_at, revoked_at, notes, updated_at)
    VALUES (?, ?, 'super_admin', 1, 'bootstrap_owner_policy', ?, NULL, 'Verified initial owner bootstrap', ?)
  `).run(user.uid, user.email, now, now);

  recordAdminAuditLog({
    actorUid: user.uid,
    actorEmail: user.email,
    action: 'ADMIN_BOOTSTRAP',
    targetType: 'admin_roles',
    targetId: user.uid,
    reason: 'Initial verified owner bootstrap',
    confirmationUsed: true,
    metadata: { email: user.email },
  });

  return { isSuperAdmin: true, bootstrappedNow: true };
}

export function isActiveSuperAdmin(uid: string): boolean {
  const db = getDb();
  const row = db
    .prepare("SELECT active FROM admin_roles WHERE uid = ? AND role = 'super_admin'")
    .get(uid) as { active: number } | undefined;
  return row?.active === 1;
}

export function listAdminRoles(): AdminRoleRecord[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM admin_roles ORDER BY granted_at DESC')
    .all() as Array<{
    uid: string;
    email: string;
    role: string;
    active: number;
    granted_by: string;
    granted_at: string;
    revoked_at: string | null;
    notes: string | null;
  }>;

  return rows.map((r) => ({
    uid: r.uid,
    email: r.email,
    role: 'super_admin',
    active: r.active === 1,
    grantedBy: r.granted_by,
    grantedAt: r.granted_at,
    revokedAt: r.revoked_at,
    notes: r.notes,
  }));
}

export function grantSuperAdminRole(params: {
  targetUid: string;
  targetEmail: string;
  actorUid: string;
  actorEmail: string;
  reason: string;
  notes?: string;
  ipAddress?: string;
}): AdminRoleRecord {
  const db = getDb();
  const now = nowIso();
  const cleanEmail = params.targetEmail.trim().toLowerCase();

  db.prepare(`
    INSERT INTO admin_roles (uid, email, role, active, granted_by, granted_at, revoked_at, notes, updated_at)
    VALUES (?, ?, 'super_admin', 1, ?, ?, NULL, ?, ?)
    ON CONFLICT(uid) DO UPDATE SET
      email = excluded.email,
      active = 1,
      granted_by = excluded.granted_by,
      revoked_at = NULL,
      notes = excluded.notes,
      updated_at = excluded.updated_at
  `).run(params.targetUid, cleanEmail, params.actorUid, now, params.notes || null, now);

  recordAdminAuditLog({
    actorUid: params.actorUid,
    actorEmail: params.actorEmail,
    action: 'GRANT_SUPER_ADMIN',
    targetType: 'admin_roles',
    targetId: params.targetUid,
    reason: params.reason,
    confirmationUsed: true,
    metadata: { targetEmail: cleanEmail },
    ipAddress: params.ipAddress,
  });

  return {
    uid: params.targetUid,
    email: cleanEmail,
    role: 'super_admin',
    active: true,
    grantedBy: params.actorUid,
    grantedAt: now,
    revokedAt: null,
    notes: params.notes || null,
  };
}

export function revokeSuperAdminRole(params: {
  targetUid: string;
  actorUid: string;
  actorEmail: string;
  reason: string;
  ipAddress?: string;
}): void {
  const db = getDb();
  const activeCount = (
    db.prepare("SELECT COUNT(*) as c FROM admin_roles WHERE role = 'super_admin' AND active = 1").get() as {
      c: number;
    }
  ).c;

  if (activeCount <= 1) {
    throw new Error('Cannot revoke the last remaining active super administrator.');
  }

  const now = nowIso();
  const result = db
    .prepare("UPDATE admin_roles SET active = 0, revoked_at = ?, updated_at = ? WHERE uid = ? AND active = 1")
    .run(now, now, params.targetUid);

  if (result.changes === 0) {
    throw new Error('Target super administrator not found or already inactive.');
  }

  recordAdminAuditLog({
    actorUid: params.actorUid,
    actorEmail: params.actorEmail,
    action: 'REVOKE_SUPER_ADMIN',
    targetType: 'admin_roles',
    targetId: params.targetUid,
    reason: params.reason,
    confirmationUsed: true,
    ipAddress: params.ipAddress,
  });
}

export function upsertVerifiedUserSession(
  user: VerifiedFirebaseUser,
  options?: { recordLoginEvent?: boolean; ipAddress?: string },
): void {
  const db = getDb();
  const now = nowIso();

  const existing = db
    .prepare('SELECT uid, last_login_at FROM user_directory WHERE uid = ?')
    .get(user.uid) as { uid: string; last_login_at: string | null } | undefined;

  if (!existing) {
    db.prepare(`
      INSERT INTO user_directory
      (uid, email, display_name, email_verified, provider_id, account_status, created_at, last_login_at, last_activity_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)
    `).run(
      user.uid,
      user.email,
      user.name || user.email.split('@')[0] || 'Clavion User',
      user.emailVerified ? 1 : 0,
      user.signInProvider || 'google.com',
      now,
      now,
      now,
      now,
    );

    db.prepare(`
      INSERT OR IGNORE INTO user_subscriptions (uid, plan_id, status, billing_cycle, provider, updated_at, updated_by)
      VALUES (?, 'free', 'active', 'none', 'system_default', ?, 'system')
    `).run(user.uid, now);

    recordOperationalEvent({
      category: 'login',
      severity: 'info',
      userId: user.uid,
      ipAddress: options?.ipAddress,
      endpoint: '/api/session/sync',
      message: `New verified account registered (${user.email || user.uid})`,
    });
    return;
  }

  const lastLoginMs = existing.last_login_at ? Date.parse(existing.last_login_at) : 0;
  const shouldUpdateLogin = options?.recordLoginEvent || Date.now() - lastLoginMs > 30 * 60_000;

  db.prepare(`
    UPDATE user_directory
    SET email = CASE WHEN ? != '' THEN ? ELSE email END,
        display_name = CASE WHEN ? != '' THEN ? ELSE display_name END,
        email_verified = ?,
        provider_id = CASE WHEN ? != 'unknown' THEN ? ELSE provider_id END,
        last_login_at = CASE WHEN ? = 1 THEN ? ELSE last_login_at END,
        last_activity_at = ?,
        updated_at = ?
    WHERE uid = ?
  `).run(
    user.email,
    user.email,
    user.name,
    user.name,
    user.emailVerified ? 1 : 0,
    user.signInProvider,
    user.signInProvider,
    shouldUpdateLogin ? 1 : 0,
    now,
    now,
    now,
    user.uid,
  );

  if (options?.recordLoginEvent) {
    recordOperationalEvent({
      category: 'login',
      severity: 'info',
      userId: user.uid,
      ipAddress: options.ipAddress,
      endpoint: '/api/session/sync',
      message: `Authenticated session synced (${user.email || user.uid})`,
    });
  }
}

export function checkUserAccessAndQuota(params: {
  uid: string | null;
  guestKey?: string;
  model: string;
}): {
  allowed: boolean;
  statusCode?: number;
  error?: string;
  errorCategory?: 'account_suspended' | 'account_banned' | 'quota_exceeded' | 'model_not_in_plan' | 'maintenance';
  quota: {
    planId: PlanId;
    subscriptionStatus: SubscriptionStatus;
    accountStatus: AccountStatus;
    requestsToday: number;
    dailyRequestLimit: number;
    monthlyTokensUsed: number;
    monthlyTokenLimit: number;
  };
} {
  const db = getDb();
  const cfgMaint = db
    .prepare("SELECT value FROM system_configuration WHERE key = 'maintenance_mode'")
    .get() as { value: string } | undefined;

  const isMaint = cfgMaint?.value === 'true';
  if (isMaint && (!params.uid || !isActiveSuperAdmin(params.uid))) {
    return {
      allowed: false,
      statusCode: 503,
      error: 'Clavion AI is temporarily in maintenance mode.',
      errorCategory: 'maintenance',
      quota: {
        planId: 'free',
        subscriptionStatus: 'active',
        accountStatus: 'active',
        requestsToday: 0,
        dailyRequestLimit: 0,
        monthlyTokensUsed: 0,
        monthlyTokenLimit: 0,
      },
    };
  }

  const todayPrefix = new Date().toISOString().slice(0, 10);
  const monthPrefix = new Date().toISOString().slice(0, 7);

  if (!params.uid) {
    const guestLimitRow = db
      .prepare("SELECT value FROM system_configuration WHERE key = 'guest_daily_request_limit'")
      .get() as { value: string } | undefined;
    const guestLimit = Math.max(1, Number(guestLimitRow?.value || 30) || 30);
    const guestId = params.guestKey || 'guest:unknown';
    const guestToday = (
      db
        .prepare(
          "SELECT COUNT(*) as c FROM ai_usage_events WHERE user_id = ? AND created_at LIKE ? AND status IN ('success','failed','cancelled')",
        )
        .get(guestId, `${todayPrefix}%`) as { c: number }
    ).c;

    if (guestToday >= guestLimit) {
      return {
        allowed: false,
        statusCode: 429,
        error: `Guest daily limit (${guestLimit} requests) reached. Sign in with Google for extended access.`,
        errorCategory: 'quota_exceeded',
        quota: {
          planId: 'free',
          subscriptionStatus: 'active',
          accountStatus: 'active',
          requestsToday: guestToday,
          dailyRequestLimit: guestLimit,
          monthlyTokensUsed: 0,
          monthlyTokenLimit: 0,
        },
      };
    }

    return {
      allowed: true,
      quota: {
        planId: 'free',
        subscriptionStatus: 'active',
        accountStatus: 'active',
        requestsToday: guestToday,
        dailyRequestLimit: guestLimit,
        monthlyTokensUsed: 0,
        monthlyTokenLimit: 0,
      },
    };
  }

  const userRow = db
    .prepare('SELECT account_status, ban_reason FROM user_directory WHERE uid = ?')
    .get(params.uid) as { account_status: AccountStatus; ban_reason: string | null } | undefined;

  const accountStatus: AccountStatus = userRow?.account_status || 'active';

  const subRow = db
    .prepare('SELECT plan_id, status FROM user_subscriptions WHERE uid = ?')
    .get(params.uid) as { plan_id: PlanId; status: SubscriptionStatus } | undefined;

  const planId: PlanId = subRow?.plan_id || 'free';
  const subStatus: SubscriptionStatus = subRow?.status || 'active';

  const planRow = db
    .prepare('SELECT daily_request_limit, monthly_token_limit, allowed_models_json FROM subscription_plans WHERE plan_id = ?')
    .get(planId) as
    | { daily_request_limit: number; monthly_token_limit: number; allowed_models_json: string }
    | undefined;

  const dailyLimit = planRow?.daily_request_limit ?? 100;
  const monthlyTokenLimit = planRow?.monthly_token_limit ?? 1_000_000;

  const requestsToday = (
    db
      .prepare(
        "SELECT COUNT(*) as c FROM ai_usage_events WHERE user_id = ? AND created_at LIKE ? AND status IN ('success','failed','cancelled')",
      )
      .get(params.uid, `${todayPrefix}%`) as { c: number }
  ).c;

  const monthlyRow = db
    .prepare(
      'SELECT COALESCE(SUM(COALESCE(input_tokens,0) + COALESCE(output_tokens,0) + COALESCE(thinking_tokens,0)), 0) as tok FROM ai_usage_events WHERE user_id = ? AND created_at LIKE ?',
    )
    .get(params.uid, `${monthPrefix}%`) as { tok: number };
  const monthlyTokensUsed = Number(monthlyRow?.tok || 0);

  const quota = {
    planId,
    subscriptionStatus: subStatus,
    accountStatus,
    requestsToday,
    dailyRequestLimit: dailyLimit,
    monthlyTokensUsed,
    monthlyTokenLimit,
  };

  if (accountStatus === 'banned') {
    return {
      allowed: false,
      statusCode: 403,
      error: `Account banned${userRow?.ban_reason ? `: ${userRow.ban_reason}` : '.'}`,
      errorCategory: 'account_banned',
      quota,
    };
  }
  if (accountStatus === 'suspended' || subStatus === 'suspended') {
    return {
      allowed: false,
      statusCode: 403,
      error: 'Account is currently suspended. Contact an administrator.',
      errorCategory: 'account_suspended',
      quota,
    };
  }

  // Super admins never lock themselves out accidentally via daily limits
  const superAdminBypass = isActiveSuperAdmin(params.uid);
  if (!superAdminBypass && dailyLimit > 0 && requestsToday >= dailyLimit) {
    return {
      allowed: false,
      statusCode: 429,
      error: `Daily request quota (${dailyLimit}/day on ${planId} plan) exceeded.`,
      errorCategory: 'quota_exceeded',
      quota,
    };
  }
  if (!superAdminBypass && monthlyTokenLimit > 0 && monthlyTokensUsed >= monthlyTokenLimit) {
    return {
      allowed: false,
      statusCode: 429,
      error: `Monthly token quota (${monthlyTokenLimit.toLocaleString()} tokens on ${planId} plan) exceeded.`,
      errorCategory: 'quota_exceeded',
      quota,
    };
  }

  if (!superAdminBypass && planRow?.allowed_models_json) {
    try {
      const allowedModels = JSON.parse(planRow.allowed_models_json) as string[];
      if (Array.isArray(allowedModels) && allowedModels.length > 0 && !allowedModels.includes(params.model)) {
        return {
          allowed: false,
          statusCode: 403,
          error: `Model ${params.model} is not enabled on the ${planId} plan.`,
          errorCategory: 'model_not_in_plan',
          quota,
        };
      }
    } catch {
      // Ignore malformed json
    }
  }

  return { allowed: true, quota };
}

function findEffectivePricing(
  db: DatabaseSync,
  model: string,
  atIso: string,
): PricingVersionRecord | null {
  const row = db
    .prepare(
      `SELECT * FROM pricing_versions
       WHERE model = ? AND active = 1 AND effective_from <= ?
         AND (effective_to IS NULL OR effective_to > ?)
       ORDER BY effective_from DESC LIMIT 1`,
    )
    .get(model, atIso, atIso) as
    | {
        id: string;
        version_tag: string;
        model: string;
        input_per_1m_usd: number;
        output_per_1m_usd: number;
        cached_input_per_1m_usd: number;
        thinking_per_1m_usd: number;
        currency: string;
        effective_from: string;
        effective_to: string | null;
        source_note: string;
        active: number;
        created_by: string;
        created_at: string;
      }
    | undefined;

  if (!row) return null;
  return {
    id: row.id,
    versionTag: row.version_tag,
    model: row.model,
    inputPer1MUsd: row.input_per_1m_usd,
    outputPer1MUsd: row.output_per_1m_usd,
    cachedInputPer1MUsd: row.cached_input_per_1m_usd,
    thinkingPer1MUsd: row.thinking_per_1m_usd,
    currency: row.currency,
    effectiveFrom: row.effective_from,
    effectiveTo: row.effective_to,
    sourceNote: row.source_note,
    active: row.active === 1,
    createdBy: row.created_by,
    createdAt: row.created_at,
  };
}

export function calculateCostFromTokens(params: {
  pricing: PricingVersionRecord | null;
  inputTokens: number | null;
  outputTokens: number | null;
  cachedTokens: number | null;
  thinkingTokens: number | null;
}): number {
  if (!params.pricing) return 0;
  const cached = Math.max(0, params.cachedTokens ?? 0);
  const nonCachedInput = Math.max(0, (params.inputTokens ?? 0) - cached);
  const output = Math.max(0, params.outputTokens ?? 0);
  const thinking = Math.max(0, params.thinkingTokens ?? 0);

  const cost =
    (nonCachedInput / 1_000_000) * params.pricing.inputPer1MUsd +
    (cached / 1_000_000) * params.pricing.cachedInputPer1MUsd +
    (output / 1_000_000) * params.pricing.outputPer1MUsd +
    (thinking / 1_000_000) * params.pricing.thinkingPer1MUsd;

  return Number(cost.toFixed(8));
}

export function recordAiUsageEvent(params: {
  requestId: string;
  idempotencyKey?: string;
  userId: string;
  isGuest: boolean;
  endpoint: string;
  model: string;
  mode: string;
  toolPreset?: string;
  status: 'success' | 'failed' | 'cancelled' | 'rate_limited' | 'quota_blocked';
  inputTokens: number | null;
  outputTokens: number | null;
  cachedTokens?: number | null;
  thinkingTokens?: number | null;
  usageAvailable: boolean;
  durationMs: number;
  errorCategory?: string | null;
  errorMessage?: string | null;
  cancelled?: boolean;
  createdAt?: string;
}): { inserted: boolean; calculatedCostUsd: number } {
  const db = getDb();
  const createdAt = params.createdAt || nowIso();
  const idem = params.idempotencyKey || params.requestId;

  const existing = db
    .prepare('SELECT request_id, calculated_cost_usd FROM ai_usage_events WHERE request_id = ? OR idempotency_key = ?')
    .get(params.requestId, idem) as { request_id: string; calculated_cost_usd: number } | undefined;

  if (existing) {
    return { inserted: false, calculatedCostUsd: existing.calculated_cost_usd };
  }

  const pricing = params.usageAvailable ? findEffectivePricing(db, params.model, createdAt) : null;
  const calculatedCostUsd = params.usageAvailable
    ? calculateCostFromTokens({
        pricing,
        inputTokens: params.inputTokens,
        outputTokens: params.outputTokens,
        cachedTokens: params.cachedTokens ?? null,
        thinkingTokens: params.thinkingTokens ?? null,
      })
    : 0;

  const usageSource = params.usageAvailable ? 'gemini_sdk_usage_metadata' : 'unavailable';
  const dateUtc = createdAt.slice(0, 10);
  const aggId = `${dateUtc}_${params.model.replace(/[^a-zA-Z0-9_-]/g, '_')}_${params.mode}`;

  try {
    db.exec('BEGIN IMMEDIATE');

    db.prepare(`
      INSERT INTO ai_usage_events
      (request_id, idempotency_key, user_id, is_guest, endpoint, model, mode, tool_preset, status, input_tokens, output_tokens, cached_tokens, thinking_tokens, usage_available, usage_source, duration_ms, error_category, error_message, cancelled, calculated_cost_usd, pricing_version_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      params.requestId,
      idem,
      params.userId,
      params.isGuest ? 1 : 0,
      params.endpoint,
      params.model,
      params.mode,
      params.toolPreset || 'auto',
      params.status,
      params.inputTokens,
      params.outputTokens,
      params.cachedTokens ?? null,
      params.thinkingTokens ?? null,
      params.usageAvailable ? 1 : 0,
      usageSource,
      Math.max(0, Math.round(params.durationMs)),
      params.errorCategory ?? null,
      params.errorMessage ? params.errorMessage.slice(0, 500) : null,
      params.cancelled ? 1 : 0,
      calculatedCostUsd,
      pricing?.id ?? null,
      createdAt,
    );

    db.prepare(`
      INSERT INTO daily_usage_aggregates
      (agg_id, date_utc, model, mode, request_count, success_count, failed_count, cancelled_count, input_tokens, output_tokens, cached_tokens, thinking_tokens, calculated_cost_usd, total_duration_ms, updated_at)
      VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(agg_id) DO UPDATE SET
        request_count = request_count + 1,
        success_count = success_count + excluded.success_count,
        failed_count = failed_count + excluded.failed_count,
        cancelled_count = cancelled_count + excluded.cancelled_count,
        input_tokens = input_tokens + excluded.input_tokens,
        output_tokens = output_tokens + excluded.output_tokens,
        cached_tokens = cached_tokens + excluded.cached_tokens,
        thinking_tokens = thinking_tokens + excluded.thinking_tokens,
        calculated_cost_usd = calculated_cost_usd + excluded.calculated_cost_usd,
        total_duration_ms = total_duration_ms + excluded.total_duration_ms,
        updated_at = excluded.updated_at
    `).run(
      aggId,
      dateUtc,
      params.model,
      params.mode,
      params.status === 'success' ? 1 : 0,
      params.status === 'failed' ? 1 : 0,
      params.status === 'cancelled' || params.cancelled ? 1 : 0,
      params.inputTokens ?? 0,
      params.outputTokens ?? 0,
      params.cachedTokens ?? 0,
      params.thinkingTokens ?? 0,
      calculatedCostUsd,
      Math.max(0, Math.round(params.durationMs)),
      createdAt,
    );

    if (!params.isGuest) {
      db.prepare('UPDATE user_directory SET last_activity_at = ?, updated_at = ? WHERE uid = ?').run(
        createdAt,
        createdAt,
        params.userId,
      );
    }

    db.exec('COMMIT');
    return { inserted: true, calculatedCostUsd };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore rollback error
    }
    recordOperationalEvent({
      category: 'db_error',
      severity: 'critical',
      userId: params.userId,
      endpoint: params.endpoint,
      message: `Failed to persist AI usage event: ${err instanceof Error ? err.message : String(err)}`,
    });
    return { inserted: false, calculatedCostUsd: 0 };
  }
}

export function recordOperationalEvent(params: {
  category: string;
  severity: 'info' | 'warning' | 'critical';
  userId?: string | null;
  ipAddress?: string | null;
  endpoint?: string | null;
  message: string;
  metadata?: Record<string, unknown>;
}): void {
  try {
    const db = getDb();
    db.prepare(`
      INSERT INTO operational_events (id, category, severity, user_id, ip_address, endpoint, message, metadata_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      makeId('op'),
      params.category.slice(0, 60),
      params.severity,
      params.userId ?? null,
      params.ipAddress ? params.ipAddress.slice(0, 80) : null,
      params.endpoint ? params.endpoint.slice(0, 120) : null,
      params.message.slice(0, 500),
      params.metadata ? JSON.stringify(params.metadata).slice(0, 4000) : null,
      nowIso(),
    );
  } catch {
    // Avoid throwing from telemetry logger
  }
}

export function recordAdminAuditLog(params: {
  actorUid: string;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  reason: string;
  confirmationUsed: boolean;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}): void {
  const db = getDb();
  db.prepare(`
    INSERT INTO admin_audit_logs
    (id, actor_uid, actor_email, action, target_type, target_id, reason, confirmation_used, metadata_json, ip_address, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    makeId('aud'),
    params.actorUid,
    params.actorEmail,
    params.action.slice(0, 100),
    params.targetType.slice(0, 80),
    params.targetId.slice(0, 160),
    params.reason.slice(0, 500),
    params.confirmationUsed ? 1 : 0,
    params.metadata ? JSON.stringify(params.metadata).slice(0, 4000) : null,
    params.ipAddress ? params.ipAddress.slice(0, 80) : null,
    nowIso(),
  );
}

function metric<T>(
  value: T | null,
  status: ProvenanceStatus,
  source: string,
  timeRange: TimeRangeWindow,
  lastUpdatedAt: string,
  note?: string,
): MetricProvenance<T> {
  return { value, status, source, timeRange, lastUpdatedAt, note };
}

export function getFinancialPnlReport(range: TimeRangeWindow): {
  timeRange: TimeRangeWindow;
  lastUpdatedAt: string;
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
} {
  const db = getDb();
  const updated = nowIso();
  const conn = getPaymentProviderConnectionStatus();

  const txAgg = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN type = 'payment' AND status = 'succeeded' AND verified_by_webhook = 1 THEN gross_amount_cents ELSE 0 END), 0) as gross_cents,
         COALESCE(SUM(CASE WHEN type = 'refund' AND verified_by_webhook = 1 THEN ABS(gross_amount_cents) ELSE 0 END), 0) as refund_cents,
         COALESCE(SUM(CASE WHEN type = 'chargeback' AND verified_by_webhook = 1 THEN ABS(gross_amount_cents) ELSE 0 END), 0) as chargeback_cents,
         COALESCE(SUM(CASE WHEN status = 'succeeded' AND verified_by_webhook = 1 THEN fee_amount_cents ELSE 0 END), 0) as fee_cents,
         COUNT(*) as tx_count
       FROM payment_transactions
       WHERE created_at >= ? AND created_at <= ?`,
    )
    .get(range.from, range.to) as {
    gross_cents: number;
    refund_cents: number;
    chargeback_cents: number;
    fee_cents: number;
    tx_count: number;
  };

  const aiCostRow = db
    .prepare(
      'SELECT COALESCE(SUM(calculated_cost_usd), 0) as cost, COUNT(*) as cnt FROM ai_usage_events WHERE created_at >= ? AND created_at <= ?',
    )
    .get(range.from, range.to) as { cost: number; cnt: number };

  const providerCosts = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN category = 'api_billing' AND verification_status = 'verified' THEN amount_usd ELSE 0 END), 0) as api_billing,
         COALESCE(SUM(CASE WHEN category = 'infrastructure' AND verification_status = 'verified' THEN amount_usd ELSE 0 END), 0) as infra,
         COALESCE(SUM(CASE WHEN category = 'processing_fee' AND verification_status = 'verified' THEN amount_usd ELSE 0 END), 0) as proc_fee,
         SUM(CASE WHEN category = 'api_billing' THEN 1 ELSE 0 END) as api_rows,
         SUM(CASE WHEN category = 'infrastructure' THEN 1 ELSE 0 END) as infra_rows
       FROM provider_cost_records
       WHERE period_end >= ? AND period_start <= ?`,
    )
    .get(range.from, range.to) as {
    api_billing: number;
    infra: number;
    proc_fee: number;
    api_rows: number | null;
    infra_rows: number | null;
  };

  const hasTx = Number(txAgg.tx_count || 0) > 0;
  const revStatus: ProvenanceStatus = conn.connected
    ? hasTx
      ? 'LIVE'
      : 'NO_DATA_YET'
    : hasTx
      ? 'PARTIAL'
      : 'NOT_CONNECTED';

  const grossCents = Number(txAgg.gross_cents || 0);
  const refundsCents = Number(txAgg.refund_cents || 0);
  const chargebacksCents = Number(txAgg.chargeback_cents || 0);
  const netCollectedCents = grossCents - refundsCents - chargebacksCents;
  const feesCents = Number(txAgg.fee_cents || 0) + Math.round(Number(providerCosts.proc_fee || 0) * 100);

  const calcAiUsd = Number(Number(aiCostRow.cost || 0).toFixed(6));
  const hasApiBillingRecords = Number(providerCosts.api_rows || 0) > 0;
  const hasInfraRecords = Number(providerCosts.infra_rows || 0) > 0;
  const providerApiUsd = Number(Number(providerCosts.api_billing || 0).toFixed(6));
  const infraUsd = Number(Number(providerCosts.infra || 0).toFixed(6));

  const includedCostSources: string[] = [];
  const missingCostSources: string[] = [];

  if (aiCostRow.cnt > 0) {
    includedCostSources.push('Calculated AI Token Cost (rate schedule estimate)');
  } else {
    missingCostSources.push('AI request usage events (no requests in range)');
  }
  if (hasApiBillingRecords) {
    includedCostSources.push('Verified Gemini Provider Billing Records');
  } else {
    missingCostSources.push('Official Gemini / GCP Provider Billing API');
  }
  if (hasInfraRecords) {
    includedCostSources.push('Recorded Infrastructure Expenses');
  } else {
    missingCostSources.push('Infrastructure Expenses (Cloud Run / Hosting / Firebase)');
  }
  if (conn.connected) {
    includedCostSources.push('Verified Payment Gateway Processing Fees');
  } else {
    missingCostSources.push('Payment Provider Webhook & Fee Settlement (NOT CONNECTED)');
  }

  const aiExpenseForPnl = hasApiBillingRecords ? providerApiUsd : calcAiUsd;
  const totalExpensesUsd = aiExpenseForPnl + infraUsd + feesCents / 100;
  const hasAnyActivity = hasTx || aiCostRow.cnt > 0 || hasApiBillingRecords || hasInfraRecords;
  const operatingUsd = Number((netCollectedCents / 100 - totalExpensesUsd).toFixed(6));

  const isComplete = conn.connected && hasApiBillingRecords && hasInfraRecords;
  const operatingResultLabel = !hasAnyActivity
    ? 'NO DATA YET'
    : isComplete
      ? 'OPERATING RESULT'
      : 'PARTIAL OPERATING RESULT';

  return {
    timeRange: range,
    lastUpdatedAt: updated,
    paymentProviderStatus: conn.connected ? 'CONNECTED' : 'NOT_CONNECTED',
    providerBillingStatus: hasApiBillingRecords ? 'MANUAL_RECORDS' : 'NOT_CONNECTED',
    grossRevenueCents: metric(
      conn.connected || hasTx ? grossCents : null,
      revStatus,
      'payment_transactions (webhook-verified)',
      range,
      updated,
      conn.connected
        ? undefined
        : 'Stripe/payment gateway credentials are not configured in server environment secrets.',
    ),
    refundsCents: metric(
      conn.connected || hasTx ? refundsCents : null,
      revStatus,
      'payment_transactions (refunds)',
      range,
      updated,
    ),
    chargebacksCents: metric(
      conn.connected || hasTx ? chargebacksCents : null,
      revStatus,
      'payment_transactions (chargebacks)',
      range,
      updated,
    ),
    netCollectedRevenueCents: metric(
      conn.connected || hasTx ? netCollectedCents : null,
      revStatus,
      'computed: gross_revenue - refunds - chargebacks',
      range,
      updated,
    ),
    calculatedAiCostUsd: metric(
      calcAiUsd,
      aiCostRow.cnt > 0 ? 'LIVE' : 'NO_DATA_YET',
      'ai_usage_events * pricing_versions (NOT provider billing)',
      range,
      updated,
      'Calculated from SDK usageMetadata tokens & Clavion model schedule. Not an official provider invoice.',
    ),
    providerReportedBillingUsd: metric(
      hasApiBillingRecords ? providerApiUsd : null,
      hasApiBillingRecords ? 'LIVE' : 'NOT_CONNECTED',
      'provider_cost_records (api_billing)',
      range,
      updated,
      hasApiBillingRecords
        ? undefined
        : 'No verified Gemini/GCP billing records connected or imported yet.',
    ),
    infrastructureCostUsd: metric(
      hasInfraRecords ? infraUsd : null,
      hasInfraRecords ? 'LIVE' : 'NOT_AVAILABLE',
      'provider_cost_records (infrastructure)',
      range,
      updated,
      hasInfraRecords ? undefined : 'No hosting/database infrastructure expense invoices recorded yet.',
    ),
    processingFeesCents: metric(
      conn.connected || feesCents > 0 ? feesCents : null,
      conn.connected || feesCents > 0 ? 'LIVE' : 'NOT_CONNECTED',
      'payment_transactions.fee_amount_cents',
      range,
      updated,
    ),
    operatingResultUsd: metric(
      hasAnyActivity ? operatingUsd : null,
      !hasAnyActivity ? 'NO_DATA_YET' : isComplete ? 'LIVE' : 'PARTIAL',
      'computed: net_collected_revenue - recorded_expenses',
      range,
      updated,
      isComplete
        ? 'All revenue and expense sources recorded.'
        : `Incomplete cost/revenue sources: ${missingCostSources.join('; ')}`,
    ),
    operatingResultLabel,
    includedCostSources,
    missingCostSources,
  };
}

export function getOverviewMetrics(
  range: TimeRangeWindow,
  health: {
    firebaseConnectivity: MetricProvenance<string>;
    geminiConnectivity: MetricProvenance<string>;
    apiHealth: MetricProvenance<string>;
  },
): AdminOverviewPayload {
  const db = getDb();
  const updated = nowIso();
  const now = Date.now();
  const oneDayAgo = new Date(now - 24 * 60 * 60 * 1000).toISOString();
  const thirtyDaysAgo = new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString();

  const userAgg = db
    .prepare(
      `SELECT
         COUNT(*) as total_registered,
         SUM(CASE WHEN email_verified = 1 THEN 1 ELSE 0 END) as verified_count,
         SUM(CASE WHEN created_at >= ? AND created_at <= ? THEN 1 ELSE 0 END) as new_regs,
         SUM(CASE WHEN account_status = 'active' THEN 1 ELSE 0 END) as active_accounts,
         SUM(CASE WHEN last_activity_at >= ? THEN 1 ELSE 0 END) as dau,
         SUM(CASE WHEN last_activity_at >= ? THEN 1 ELSE 0 END) as mau,
         SUM(CASE WHEN account_status = 'suspended' THEN 1 ELSE 0 END) as suspended_count,
         SUM(CASE WHEN account_status = 'banned' THEN 1 ELSE 0 END) as banned_count
       FROM user_directory`,
    )
    .get(range.from, range.to, oneDayAgo, thirtyDaysAgo) as {
    total_registered: number;
    verified_count: number | null;
    new_regs: number | null;
    active_accounts: number | null;
    dau: number | null;
    mau: number | null;
    suspended_count: number | null;
    banned_count: number | null;
  };

  const hasUsers = Number(userAgg.total_registered || 0) > 0;
  const userStatus: ProvenanceStatus = hasUsers ? 'LIVE' : 'NO_DATA_YET';

  const aiAgg = db
    .prepare(
      `SELECT
         COUNT(*) as total_req,
         SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) as success_req,
         SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed_req,
         SUM(CASE WHEN status = 'cancelled' OR cancelled = 1 THEN 1 ELSE 0 END) as cancelled_req,
         COALESCE(SUM(CASE WHEN usage_available = 1 THEN COALESCE(input_tokens, 0) ELSE 0 END), 0) as in_tok,
         COALESCE(SUM(CASE WHEN usage_available = 1 THEN COALESCE(output_tokens, 0) ELSE 0 END), 0) as out_tok,
         COALESCE(SUM(CASE WHEN usage_available = 1 THEN COALESCE(cached_tokens, 0) ELSE 0 END), 0) as cached_tok,
         COALESCE(SUM(CASE WHEN usage_available = 1 THEN COALESCE(thinking_tokens, 0) ELSE 0 END), 0) as think_tok,
         AVG(CASE WHEN status IN ('success','failed','cancelled') THEN duration_ms END) as avg_latency
       FROM ai_usage_events
       WHERE created_at >= ? AND created_at <= ?`,
    )
    .get(range.from, range.to) as {
    total_req: number;
    success_req: number | null;
    failed_req: number | null;
    cancelled_req: number | null;
    in_tok: number;
    out_tok: number;
    cached_tok: number;
    think_tok: number;
    avg_latency: number | null;
  };

  const totalReq = Number(aiAgg.total_req || 0);
  const failedReq = Number(aiAgg.failed_req || 0);
  const aiStatus: ProvenanceStatus = totalReq > 0 ? 'LIVE' : 'NO_DATA_YET';
  const errorRatePct = totalReq > 0 ? Number(((failedReq / totalReq) * 100).toFixed(2)) : null;

  const byModelRows = db
    .prepare(
      `SELECT
         model,
         COUNT(*) as requests,
         SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) as success_count,
         SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed_count,
         COALESCE(SUM(COALESCE(input_tokens, 0)), 0) as input_tokens,
         COALESCE(SUM(COALESCE(output_tokens, 0)), 0) as output_tokens,
         COALESCE(SUM(COALESCE(cached_tokens, 0)), 0) as cached_tokens,
         COALESCE(SUM(COALESCE(thinking_tokens, 0)), 0) as thinking_tokens,
         COALESCE(AVG(duration_ms), 0) as avg_latency_ms,
         COALESCE(SUM(calculated_cost_usd), 0) as calculated_cost_usd
       FROM ai_usage_events
       WHERE created_at >= ? AND created_at <= ?
       GROUP BY model
       ORDER BY requests DESC`,
    )
    .all(range.from, range.to) as Array<{
    model: string;
    requests: number;
    success_count: number;
    failed_count: number;
    input_tokens: number;
    output_tokens: number;
    cached_tokens: number;
    thinking_tokens: number;
    avg_latency_ms: number;
    calculated_cost_usd: number;
  }>;

  const byModeRows = db
    .prepare(
      `SELECT
         mode,
         COUNT(*) as requests,
         COALESCE(SUM(COALESCE(input_tokens, 0)), 0) as input_tokens,
         COALESCE(SUM(COALESCE(output_tokens, 0)), 0) as output_tokens,
         COALESCE(AVG(duration_ms), 0) as avg_latency_ms,
         COALESCE(SUM(calculated_cost_usd), 0) as calculated_cost_usd
       FROM ai_usage_events
       WHERE created_at >= ? AND created_at <= ?
       GROUP BY mode
       ORDER BY requests DESC`,
    )
    .all(range.from, range.to) as Array<{
    mode: string;
    requests: number;
    input_tokens: number;
    output_tokens: number;
    avg_latency_ms: number;
    calculated_cost_usd: number;
  }>;

  const fromDate = range.from.slice(0, 10);
  const toDate = range.to.slice(0, 10);
  const dailyRows = db
    .prepare(
      `SELECT
         date_utc,
         SUM(request_count) as requests,
         SUM(success_count) as success_count,
         SUM(failed_count) as failed_count,
         SUM(cancelled_count) as cancelled_count,
         SUM(input_tokens) as input_tokens,
         SUM(output_tokens) as output_tokens,
         SUM(calculated_cost_usd) as calculated_cost_usd
       FROM daily_usage_aggregates
       WHERE date_utc >= ? AND date_utc <= ?
       GROUP BY date_utc
       ORDER BY date_utc ASC`,
    )
    .all(fromDate, toDate) as Array<{
    date_utc: string;
    requests: number;
    success_count: number;
    failed_count: number;
    cancelled_count: number;
    input_tokens: number;
    output_tokens: number;
    calculated_cost_usd: number;
  }>;

  const sysOps = db
    .prepare(
      `SELECT
         SUM(CASE WHEN severity IN ('warning','critical') OR category IN ('ai_error','db_error') THEN 1 ELSE 0 END) as recent_errors,
         SUM(CASE WHEN category = 'rate_limit' THEN 1 ELSE 0 END) as rate_limits,
         SUM(CASE WHEN category = 'sse_disconnect' THEN 1 ELSE 0 END) as sse_disconnects,
         SUM(CASE WHEN category = 'db_error' THEN 1 ELSE 0 END) as db_errors
       FROM operational_events
       WHERE created_at >= ?`,
    )
    .get(oneDayAgo) as {
    recent_errors: number | null;
    rate_limits: number | null;
    sse_disconnects: number | null;
    db_errors: number | null;
  };

  const finance = getFinancialPnlReport(range);

  return {
    timeRange: range,
    lastUpdatedAt: updated,
    users: {
      totalRegistered: metric(Number(userAgg.total_registered || 0), userStatus, 'user_directory', range, updated),
      verifiedAccounts: metric(Number(userAgg.verified_count || 0), userStatus, 'user_directory (JWT verified)', range, updated),
      newRegistrations: metric(Number(userAgg.new_regs || 0), userStatus, 'user_directory.created_at', range, updated),
      activeUsers: metric(Number(userAgg.active_accounts || 0), userStatus, 'user_directory (active status)', range, updated),
      dailyActiveUsers: metric(Number(userAgg.dau || 0), userStatus, 'user_directory.last_activity_at (24h)', range, updated),
      monthlyActiveUsers: metric(Number(userAgg.mau || 0), userStatus, 'user_directory.last_activity_at (30d)', range, updated),
      suspendedAccounts: metric(Number(userAgg.suspended_count || 0), userStatus, 'user_directory.account_status', range, updated),
      bannedAccounts: metric(Number(userAgg.banned_count || 0), userStatus, 'user_directory.account_status', range, updated),
      deletedAccounts: metric<number>(
        null,
        'NOT_AVAILABLE',
        'Firebase Auth account deletion log',
        range,
        updated,
        'Account deletion webhooks / Firebase Auth Admin listing not connected.',
      ),
    },
    ai: {
      totalRequests: metric(totalReq, aiStatus, 'ai_usage_events', range, updated),
      successfulRequests: metric(Number(aiAgg.success_req || 0), aiStatus, 'ai_usage_events', range, updated),
      failedRequests: metric(failedReq, aiStatus, 'ai_usage_events', range, updated),
      cancelledRequests: metric(Number(aiAgg.cancelled_req || 0), aiStatus, 'ai_usage_events', range, updated),
      inputTokens: metric(Number(aiAgg.in_tok || 0), aiStatus, 'gemini_sdk_usage_metadata', range, updated),
      outputTokens: metric(Number(aiAgg.out_tok || 0), aiStatus, 'gemini_sdk_usage_metadata', range, updated),
      cachedTokens: metric(Number(aiAgg.cached_tok || 0), aiStatus, 'gemini_sdk_usage_metadata', range, updated),
      thinkingTokens: metric(Number(aiAgg.think_tok || 0), aiStatus, 'gemini_sdk_usage_metadata', range, updated),
      avgLatencyMs: metric(
        aiAgg.avg_latency !== null ? Math.round(aiAgg.avg_latency) : null,
        aiAgg.avg_latency !== null ? 'LIVE' : 'NO_DATA_YET',
        'ai_usage_events.duration_ms',
        range,
        updated,
      ),
      errorRatePct: metric(
        errorRatePct,
        errorRatePct !== null ? 'LIVE' : 'NO_DATA_YET',
        'computed: failed_requests / total_requests',
        range,
        updated,
      ),
      byModel: byModelRows.map((r) => ({
        model: r.model,
        requests: r.requests,
        successCount: r.success_count,
        failedCount: r.failed_count,
        inputTokens: r.input_tokens,
        outputTokens: r.output_tokens,
        cachedTokens: r.cached_tokens,
        thinkingTokens: r.thinking_tokens,
        avgLatencyMs: Math.round(r.avg_latency_ms || 0),
        calculatedCostUsd: Number((r.calculated_cost_usd || 0).toFixed(6)),
      })),
      byMode: byModeRows.map((r) => ({
        mode: r.mode,
        requests: r.requests,
        inputTokens: r.input_tokens,
        outputTokens: r.output_tokens,
        avgLatencyMs: Math.round(r.avg_latency_ms || 0),
        calculatedCostUsd: Number((r.calculated_cost_usd || 0).toFixed(6)),
      })),
      dailySeries: dailyRows.map((r) => ({
        dateUtc: r.date_utc,
        requests: r.requests,
        successCount: r.success_count,
        failedCount: r.failed_count,
        cancelledCount: r.cancelled_count,
        inputTokens: r.input_tokens,
        outputTokens: r.output_tokens,
        calculatedCostUsd: Number((r.calculated_cost_usd || 0).toFixed(6)),
      })),
    },
    financial: {
      paymentProviderStatus: finance.paymentProviderStatus,
      providerBillingStatus: finance.providerBillingStatus,
      grossRevenueCents: finance.grossRevenueCents,
      refundsCents: finance.refundsCents,
      chargebacksCents: finance.chargebacksCents,
      netCollectedRevenueCents: finance.netCollectedRevenueCents,
      calculatedAiCostUsd: finance.calculatedAiCostUsd,
      providerReportedBillingUsd: finance.providerReportedBillingUsd,
      infrastructureCostUsd: finance.infrastructureCostUsd,
      processingFeesCents: finance.processingFeesCents,
      operatingResultUsd: finance.operatingResultUsd,
      operatingResultLabel: finance.operatingResultLabel,
      includedCostSources: finance.includedCostSources,
      missingCostSources: finance.missingCostSources,
    },
    system: {
      backendAvailable: true,
      firebaseConnectivity: health.firebaseConnectivity,
      geminiConnectivity: health.geminiConnectivity,
      apiHealth: health.apiHealth,
      recentErrorsCount: Number(sysOps.recent_errors || 0),
      rateLimitEventsCount: Number(sysOps.rate_limits || 0),
      sseDisconnectsCount: Number(sysOps.sse_disconnects || 0),
      dbWriteFailuresCount: Number(sysOps.db_errors || 0),
    },
  };
}

export function listDirectoryUsers(params: {
  search?: string;
  status?: string;
  verified?: string;
  sortBy?: string;
  sortDir?: string;
  limit?: number;
  offset?: number;
}): { users: DirectoryUserRecord[]; total: number } {
  const db = getDb();
  const todayPrefix = new Date().toISOString().slice(0, 10);
  const monthPrefix = new Date().toISOString().slice(0, 7);

  const conditions: string[] = ['1=1'];
  const args: Array<string | number> = [];

  if (params.search && params.search.trim()) {
    const q = `%${params.search.trim().toLowerCase()}%`;
    conditions.push('(LOWER(u.email) LIKE ? OR LOWER(u.display_name) LIKE ? OR LOWER(u.uid) LIKE ?)');
    args.push(q, q, q);
  }
  if (params.status && ['active', 'suspended', 'banned'].includes(params.status)) {
    conditions.push('u.account_status = ?');
    args.push(params.status);
  }
  if (params.verified === 'true' || params.verified === 'false') {
    conditions.push('u.email_verified = ?');
    args.push(params.verified === 'true' ? 1 : 0);
  }

  const whereSql = conditions.join(' AND ');
  const countRow = db
    .prepare(`SELECT COUNT(*) as c FROM user_directory u WHERE ${whereSql}`)
    .get(...args) as { c: number };

  const orderColumnMap: Record<string, string> = {
    createdAt: 'u.created_at',
    lastActivityAt: 'u.last_activity_at',
    totalRequests: 'total_requests',
    monthlyTokensUsed: 'monthly_tokens_used',
    email: 'u.email',
  };
  const orderCol = orderColumnMap[params.sortBy || 'lastActivityAt'] || 'u.last_activity_at';
  const orderDir = params.sortDir === 'asc' ? 'ASC' : 'DESC';

  const limit = Math.min(100, Math.max(1, Number(params.limit || 25)));
  const offset = Math.max(0, Number(params.offset || 0));

  const rows = db
    .prepare(
      `SELECT
         u.*,
         COALESCE(s.plan_id, 'free') as plan_id,
         COALESCE(s.status, 'active') as subscription_status,
         COALESCE(p.daily_request_limit, 100) as daily_request_limit,
         COALESCE(p.monthly_token_limit, 1000000) as monthly_token_limit,
         (SELECT COUNT(*) FROM ai_usage_events e WHERE e.user_id = u.uid) as total_requests,
         (SELECT COUNT(*) FROM ai_usage_events e WHERE e.user_id = u.uid AND e.created_at LIKE ?) as requests_today,
         (SELECT COALESCE(SUM(COALESCE(e.input_tokens, 0)), 0) FROM ai_usage_events e WHERE e.user_id = u.uid) as total_input_tokens,
         (SELECT COALESCE(SUM(COALESCE(e.output_tokens, 0)), 0) FROM ai_usage_events e WHERE e.user_id = u.uid) as total_output_tokens,
         (SELECT COALESCE(SUM(COALESCE(e.input_tokens, 0) + COALESCE(e.output_tokens, 0) + COALESCE(e.thinking_tokens, 0)), 0) FROM ai_usage_events e WHERE e.user_id = u.uid AND e.created_at LIKE ?) as monthly_tokens_used,
         (SELECT COALESCE(SUM(e.calculated_cost_usd), 0) FROM ai_usage_events e WHERE e.user_id = u.uid) as calculated_cost_usd
       FROM user_directory u
       LEFT JOIN user_subscriptions s ON s.uid = u.uid
       LEFT JOIN subscription_plans p ON p.plan_id = COALESCE(s.plan_id, 'free')
       WHERE ${whereSql}
       ORDER BY ${orderCol} ${orderDir}
       LIMIT ? OFFSET ?`,
    )
    .all(`${todayPrefix}%`, `${monthPrefix}%`, ...args, limit, offset) as Array<{
    uid: string;
    email: string;
    display_name: string;
    email_verified: number;
    provider_id: string;
    account_status: AccountStatus;
    ban_reason: string | null;
    suspended_at: string | null;
    banned_at: string | null;
    created_at: string;
    last_login_at: string | null;
    last_activity_at: string | null;
    plan_id: PlanId;
    subscription_status: SubscriptionStatus;
    daily_request_limit: number;
    monthly_token_limit: number;
    total_requests: number;
    requests_today: number;
    total_input_tokens: number;
    total_output_tokens: number;
    monthly_tokens_used: number;
    calculated_cost_usd: number;
  }>;

  return {
    total: Number(countRow.c || 0),
    users: rows.map((r) => ({
      uid: r.uid,
      email: r.email,
      displayName: r.display_name,
      emailVerified: r.email_verified === 1,
      providerId: r.provider_id,
      accountStatus: r.account_status,
      banReason: r.ban_reason,
      suspendedAt: r.suspended_at,
      bannedAt: r.banned_at,
      createdAt: r.created_at,
      lastLoginAt: r.last_login_at,
      lastActivityAt: r.last_activity_at,
      planId: r.plan_id,
      subscriptionStatus: r.subscription_status,
      totalRequests: Number(r.total_requests || 0),
      requestsToday: Number(r.requests_today || 0),
      totalInputTokens: Number(r.total_input_tokens || 0),
      totalOutputTokens: Number(r.total_output_tokens || 0),
      monthlyTokensUsed: Number(r.monthly_tokens_used || 0),
      calculatedCostUsd: Number((r.calculated_cost_usd || 0).toFixed(6)),
      dailyRequestLimit: Number(r.daily_request_limit || 100),
      monthlyTokenLimit: Number(r.monthly_token_limit || 1_000_000),
    })),
  };
}

export function getUserDetail(uid: string): {
  user: DirectoryUserRecord;
  recentUsage: AiUsageEventRecord[];
  securityEvents: OperationalEventRecord[];
} | null {
  const result = listDirectoryUsers({ limit: 100 });
  // Query directly by uid so pagination doesn't hide user
  const db = getDb();
  const todayPrefix = new Date().toISOString().slice(0, 10);
  const monthPrefix = new Date().toISOString().slice(0, 7);

  const row = db
    .prepare(
      `SELECT
         u.*,
         COALESCE(s.plan_id, 'free') as plan_id,
         COALESCE(s.status, 'active') as subscription_status,
         COALESCE(p.daily_request_limit, 100) as daily_request_limit,
         COALESCE(p.monthly_token_limit, 1000000) as monthly_token_limit,
         (SELECT COUNT(*) FROM ai_usage_events e WHERE e.user_id = u.uid) as total_requests,
         (SELECT COUNT(*) FROM ai_usage_events e WHERE e.user_id = u.uid AND e.created_at LIKE ?) as requests_today,
         (SELECT COALESCE(SUM(COALESCE(e.input_tokens, 0)), 0) FROM ai_usage_events e WHERE e.user_id = u.uid) as total_input_tokens,
         (SELECT COALESCE(SUM(COALESCE(e.output_tokens, 0)), 0) FROM ai_usage_events e WHERE e.user_id = u.uid) as total_output_tokens,
         (SELECT COALESCE(SUM(COALESCE(e.input_tokens, 0) + COALESCE(e.output_tokens, 0) + COALESCE(e.thinking_tokens, 0)), 0) FROM ai_usage_events e WHERE e.user_id = u.uid AND e.created_at LIKE ?) as monthly_tokens_used,
         (SELECT COALESCE(SUM(e.calculated_cost_usd), 0) FROM ai_usage_events e WHERE e.user_id = u.uid) as calculated_cost_usd
       FROM user_directory u
       LEFT JOIN user_subscriptions s ON s.uid = u.uid
       LEFT JOIN subscription_plans p ON p.plan_id = COALESCE(s.plan_id, 'free')
       WHERE u.uid = ?`,
    )
    .get(`${todayPrefix}%`, `${monthPrefix}%`, uid) as
    | {
        uid: string;
        email: string;
        display_name: string;
        email_verified: number;
        provider_id: string;
        account_status: AccountStatus;
        ban_reason: string | null;
        suspended_at: string | null;
        banned_at: string | null;
        created_at: string;
        last_login_at: string | null;
        last_activity_at: string | null;
        plan_id: PlanId;
        subscription_status: SubscriptionStatus;
        daily_request_limit: number;
        monthly_token_limit: number;
        total_requests: number;
        requests_today: number;
        total_input_tokens: number;
        total_output_tokens: number;
        monthly_tokens_used: number;
        calculated_cost_usd: number;
      }
    | undefined;

  void result;
  if (!row) return null;

  const usageRows = listAiUsageEvents({ userId: uid, limit: 25 }).events;
  const securityRows = listOperationalEvents({ userId: uid, limit: 25 }).events;

  return {
    user: {
      uid: row.uid,
      email: row.email,
      displayName: row.display_name,
      emailVerified: row.email_verified === 1,
      providerId: row.provider_id,
      accountStatus: row.account_status,
      banReason: row.ban_reason,
      suspendedAt: row.suspended_at,
      bannedAt: row.banned_at,
      createdAt: row.created_at,
      lastLoginAt: row.last_login_at,
      lastActivityAt: row.last_activity_at,
      planId: row.plan_id,
      subscriptionStatus: row.subscription_status,
      totalRequests: Number(row.total_requests || 0),
      requestsToday: Number(row.requests_today || 0),
      totalInputTokens: Number(row.total_input_tokens || 0),
      totalOutputTokens: Number(row.total_output_tokens || 0),
      monthlyTokensUsed: Number(row.monthly_tokens_used || 0),
      calculatedCostUsd: Number((row.calculated_cost_usd || 0).toFixed(6)),
      dailyRequestLimit: Number(row.daily_request_limit || 100),
      monthlyTokenLimit: Number(row.monthly_token_limit || 1_000_000),
    },
    recentUsage: usageRows,
    securityEvents: securityRows,
  };
}

export function updateUserAccountStatus(params: {
  targetUid: string;
  nextStatus: AccountStatus;
  reason: string;
  actorUid: string;
  actorEmail: string;
  ipAddress?: string;
}): DirectoryUserRecord {
  const db = getDb();
  if (params.targetUid === params.actorUid && params.nextStatus !== 'active') {
    throw new Error('Super administrators cannot suspend or ban their own active account.');
  }

  const existing = db
    .prepare('SELECT account_status FROM user_directory WHERE uid = ?')
    .get(params.targetUid) as { account_status: AccountStatus } | undefined;

  if (!existing) {
    throw new Error('User record not found.');
  }

  const now = nowIso();
  const suspendedAt = params.nextStatus === 'suspended' ? now : null;
  const bannedAt = params.nextStatus === 'banned' ? now : null;
  const banReason = params.nextStatus === 'active' ? null : params.reason.slice(0, 500);

  db.prepare(`
    UPDATE user_directory
    SET account_status = ?,
        ban_reason = ?,
        suspended_at = ?,
        banned_at = ?,
        updated_at = ?
    WHERE uid = ?
  `).run(params.nextStatus, banReason, suspendedAt, bannedAt, now, params.targetUid);

  recordOperationalEvent({
    category: 'suspension',
    severity: params.nextStatus === 'banned' ? 'critical' : 'warning',
    userId: params.targetUid,
    ipAddress: params.ipAddress,
    endpoint: '/api/admin/users/status',
    message: `Account status changed from ${existing.account_status} to ${params.nextStatus}: ${params.reason}`,
  });

  recordAdminAuditLog({
    actorUid: params.actorUid,
    actorEmail: params.actorEmail,
    action: `USER_STATUS_${params.nextStatus.toUpperCase()}`,
    targetType: 'user_directory',
    targetId: params.targetUid,
    reason: params.reason,
    confirmationUsed: params.nextStatus === 'banned',
    metadata: { previousStatus: existing.account_status, nextStatus: params.nextStatus },
    ipAddress: params.ipAddress,
  });

  return getUserDetail(params.targetUid)!.user;
}

export function listAiUsageEvents(params: {
  from?: string;
  to?: string;
  userId?: string;
  model?: string;
  mode?: string;
  status?: string;
  limit?: number;
  offset?: number;
}): { events: AiUsageEventRecord[]; total: number } {
  const db = getDb();
  const conditions: string[] = ['1=1'];
  const args: Array<string | number> = [];

  if (params.from) {
    conditions.push('created_at >= ?');
    args.push(params.from);
  }
  if (params.to) {
    conditions.push('created_at <= ?');
    args.push(params.to);
  }
  if (params.userId) {
    conditions.push('user_id = ?');
    args.push(params.userId);
  }
  if (params.model) {
    conditions.push('model = ?');
    args.push(params.model);
  }
  if (params.mode) {
    conditions.push('mode = ?');
    args.push(params.mode);
  }
  if (params.status) {
    conditions.push('status = ?');
    args.push(params.status);
  }

  const whereSql = conditions.join(' AND ');
  const total = (
    db.prepare(`SELECT COUNT(*) as c FROM ai_usage_events WHERE ${whereSql}`).get(...args) as { c: number }
  ).c;

  const limit = Math.min(200, Math.max(1, Number(params.limit || 50)));
  const offset = Math.max(0, Number(params.offset || 0));

  const rows = db
    .prepare(`SELECT * FROM ai_usage_events WHERE ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
    .all(...args, limit, offset) as Array<{
    request_id: string;
    user_id: string;
    is_guest: number;
    endpoint: string;
    model: string;
    mode: string;
    tool_preset: string;
    status: AiUsageEventRecord['status'];
    input_tokens: number | null;
    output_tokens: number | null;
    cached_tokens: number | null;
    thinking_tokens: number | null;
    usage_available: number;
    usage_source: 'gemini_sdk_usage_metadata' | 'unavailable';
    duration_ms: number;
    error_category: string | null;
    error_message: string | null;
    cancelled: number;
    calculated_cost_usd: number;
    pricing_version_id: string | null;
    created_at: string;
  }>;

  return {
    total: Number(total || 0),
    events: rows.map((r) => ({
      requestId: r.request_id,
      userId: r.user_id,
      isGuest: r.is_guest === 1,
      endpoint: r.endpoint,
      model: r.model,
      mode: r.mode,
      toolPreset: r.tool_preset,
      status: r.status,
      inputTokens: r.input_tokens,
      outputTokens: r.output_tokens,
      cachedTokens: r.cached_tokens,
      thinkingTokens: r.thinking_tokens,
      usageAvailable: r.usage_available === 1,
      usageSource: r.usage_source,
      durationMs: r.duration_ms,
      errorCategory: r.error_category,
      errorMessage: r.error_message,
      cancelled: r.cancelled === 1,
      calculatedCostUsd: r.calculated_cost_usd,
      pricingVersionId: r.pricing_version_id,
      createdAt: r.created_at,
    })),
  };
}

export function listPricingVersions(): PricingVersionRecord[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM pricing_versions ORDER BY active DESC, model ASC, effective_from DESC')
    .all() as Array<{
    id: string;
    version_tag: string;
    model: string;
    input_per_1m_usd: number;
    output_per_1m_usd: number;
    cached_input_per_1m_usd: number;
    thinking_per_1m_usd: number;
    currency: string;
    effective_from: string;
    effective_to: string | null;
    source_note: string;
    active: number;
    created_by: string;
    created_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    versionTag: r.version_tag,
    model: r.model,
    inputPer1MUsd: r.input_per_1m_usd,
    outputPer1MUsd: r.output_per_1m_usd,
    cachedInputPer1MUsd: r.cached_input_per_1m_usd,
    thinkingPer1MUsd: r.thinking_per_1m_usd,
    currency: r.currency,
    effectiveFrom: r.effective_from,
    effectiveTo: r.effective_to,
    sourceNote: r.source_note,
    active: r.active === 1,
    createdBy: r.created_by,
    createdAt: r.created_at,
  }));
}

export function createPricingVersion(params: {
  versionTag: string;
  model: string;
  inputPer1MUsd: number;
  outputPer1MUsd: number;
  cachedInputPer1MUsd: number;
  thinkingPer1MUsd: number;
  sourceNote: string;
  actorUid: string;
  actorEmail: string;
  ipAddress?: string;
}): PricingVersionRecord {
  const db = getDb();
  const now = nowIso();
  const id = makeId('pv');

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('UPDATE pricing_versions SET active = 0, effective_to = ? WHERE model = ? AND active = 1').run(
      now,
      params.model,
    );
    db.prepare(`
      INSERT INTO pricing_versions
      (id, version_tag, model, input_per_1m_usd, output_per_1m_usd, cached_input_per_1m_usd, thinking_per_1m_usd, currency, effective_from, effective_to, source_note, active, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'USD', ?, NULL, ?, 1, ?, ?)
    `).run(
      id,
      params.versionTag.slice(0, 40),
      params.model.slice(0, 100),
      params.inputPer1MUsd,
      params.outputPer1MUsd,
      params.cachedInputPer1MUsd,
      params.thinkingPer1MUsd,
      now,
      params.sourceNote.slice(0, 300),
      params.actorUid,
      now,
    );
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  recordAdminAuditLog({
    actorUid: params.actorUid,
    actorEmail: params.actorEmail,
    action: 'UPDATE_PRICING_VERSION',
    targetType: 'pricing_versions',
    targetId: id,
    reason: `Published pricing schedule ${params.versionTag} for ${params.model}`,
    confirmationUsed: true,
    metadata: {
      model: params.model,
      inputPer1MUsd: params.inputPer1MUsd,
      outputPer1MUsd: params.outputPer1MUsd,
    },
    ipAddress: params.ipAddress,
  });

  return listPricingVersions().find((v) => v.id === id)!;
}

export function listProviderCostRecords(): ProviderCostRecord[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM provider_cost_records ORDER BY created_at DESC LIMIT 200')
    .all() as Array<{
    id: string;
    provider: string;
    category: ProviderCostRecord['category'];
    period_start: string;
    period_end: string;
    amount_usd: number;
    currency: string;
    source: string;
    verification_status: ProviderCostRecord['verificationStatus'];
    reference_id: string | null;
    notes: string;
    recorded_by: string;
    created_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    provider: r.provider,
    category: r.category,
    periodStart: r.period_start,
    periodEnd: r.period_end,
    amountUsd: r.amount_usd,
    currency: r.currency,
    source: r.source,
    verificationStatus: r.verification_status,
    referenceId: r.reference_id,
    notes: r.notes,
    recordedBy: r.recorded_by,
    createdAt: r.created_at,
  }));
}

export function createProviderCostRecord(params: {
  provider: string;
  category: ProviderCostRecord['category'];
  periodStart: string;
  periodEnd: string;
  amountUsd: number;
  referenceId?: string;
  notes: string;
  verificationStatus: 'verified' | 'pending_verification';
  actorUid: string;
  actorEmail: string;
  ipAddress?: string;
}): ProviderCostRecord {
  const db = getDb();
  const id = makeId('cost');
  const now = nowIso();

  db.prepare(`
    INSERT INTO provider_cost_records
    (id, provider, category, period_start, period_end, amount_usd, currency, source, verification_status, reference_id, notes, recorded_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 'USD', 'manual_verified_invoice', ?, ?, ?, ?, ?)
  `).run(
    id,
    params.provider.slice(0, 60),
    params.category,
    params.periodStart,
    params.periodEnd,
    params.amountUsd,
    params.verificationStatus,
    params.referenceId ? params.referenceId.slice(0, 120) : null,
    params.notes.slice(0, 400),
    params.actorUid,
    now,
  );

  recordAdminAuditLog({
    actorUid: params.actorUid,
    actorEmail: params.actorEmail,
    action: 'RECORD_PROVIDER_COST',
    targetType: 'provider_cost_records',
    targetId: id,
    reason: params.notes,
    confirmationUsed: true,
    metadata: { category: params.category, amountUsd: params.amountUsd, provider: params.provider },
    ipAddress: params.ipAddress,
  });

  return listProviderCostRecords().find((c) => c.id === id)!;
}

export function listSubscriptionPlans(): SubscriptionPlanRecord[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM subscription_plans ORDER BY monthly_price_usd ASC')
    .all() as Array<{
    plan_id: PlanId;
    name: string;
    tagline: string;
    monthly_price_usd: number;
    annual_price_usd: number;
    daily_request_limit: number;
    monthly_token_limit: number;
    allowed_models_json: string;
    active: number;
    updated_at: string;
    updated_by: string;
  }>;

  return rows.map((r) => ({
    planId: r.plan_id,
    name: r.name,
    tagline: r.tagline,
    monthlyPriceUsd: r.monthly_price_usd,
    annualPriceUsd: r.annual_price_usd,
    dailyRequestLimit: r.daily_request_limit,
    monthlyTokenLimit: r.monthly_token_limit,
    allowedModels: JSON.parse(r.allowed_models_json || '[]') as string[],
    active: r.active === 1,
    updatedAt: r.updated_at,
    updatedBy: r.updated_by,
  }));
}

export function updateSubscriptionPlan(params: {
  planId: PlanId;
  monthlyPriceUsd: number;
  annualPriceUsd: number;
  dailyRequestLimit: number;
  monthlyTokenLimit: number;
  allowedModels: string[];
  active: boolean;
  reason: string;
  actorUid: string;
  actorEmail: string;
  ipAddress?: string;
}): SubscriptionPlanRecord {
  const db = getDb();
  const now = nowIso();
  const result = db
    .prepare(`
      UPDATE subscription_plans
      SET monthly_price_usd = ?,
          annual_price_usd = ?,
          daily_request_limit = ?,
          monthly_token_limit = ?,
          allowed_models_json = ?,
          active = ?,
          updated_at = ?,
          updated_by = ?
      WHERE plan_id = ?
    `)
    .run(
      params.monthlyPriceUsd,
      params.annualPriceUsd,
      params.dailyRequestLimit,
      params.monthlyTokenLimit,
      JSON.stringify(params.allowedModels),
      params.active ? 1 : 0,
      now,
      params.actorUid,
      params.planId,
    );

  if (result.changes === 0) {
    throw new Error(`Subscription plan ${params.planId} not found.`);
  }

  recordAdminAuditLog({
    actorUid: params.actorUid,
    actorEmail: params.actorEmail,
    action: 'UPDATE_SUBSCRIPTION_PLAN',
    targetType: 'subscription_plans',
    targetId: params.planId,
    reason: params.reason,
    confirmationUsed: true,
    metadata: {
      dailyRequestLimit: params.dailyRequestLimit,
      monthlyTokenLimit: params.monthlyTokenLimit,
      monthlyPriceUsd: params.monthlyPriceUsd,
    },
    ipAddress: params.ipAddress,
  });

  return listSubscriptionPlans().find((p) => p.planId === params.planId)!;
}

export function listUserSubscriptions(): UserSubscriptionRecord[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT s.*, u.email, u.display_name
       FROM user_subscriptions s
       LEFT JOIN user_directory u ON u.uid = s.uid
       ORDER BY s.updated_at DESC
       LIMIT 200`,
    )
    .all() as Array<{
    uid: string;
    email: string | null;
    display_name: string | null;
    plan_id: PlanId;
    status: SubscriptionStatus;
    billing_cycle: 'monthly' | 'annual' | 'none';
    provider: string;
    provider_subscription_id: string | null;
    current_period_start: string | null;
    current_period_end: string | null;
    cancel_at_period_end: number;
    updated_at: string;
    updated_by: string;
  }>;

  return rows.map((r) => ({
    uid: r.uid,
    email: r.email,
    displayName: r.display_name,
    planId: r.plan_id,
    status: r.status,
    billingCycle: r.billing_cycle,
    provider: r.provider,
    providerSubscriptionId: r.provider_subscription_id,
    currentPeriodStart: r.current_period_start,
    currentPeriodEnd: r.current_period_end,
    cancelAtPeriodEnd: r.cancel_at_period_end === 1,
    updatedAt: r.updated_at,
    updatedBy: r.updated_by,
  }));
}

export function assignUserSubscription(params: {
  targetUid: string;
  planId: PlanId;
  status: SubscriptionStatus;
  billingCycle: 'monthly' | 'annual' | 'none';
  reason: string;
  actorUid: string;
  actorEmail: string;
  ipAddress?: string;
}): UserSubscriptionRecord {
  const db = getDb();
  const userExists = db.prepare('SELECT uid FROM user_directory WHERE uid = ?').get(params.targetUid);
  if (!userExists) {
    throw new Error('Target user not found in user directory.');
  }

  const now = nowIso();
  const periodEnd =
    params.billingCycle === 'annual'
      ? new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString()
      : params.billingCycle === 'monthly'
        ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
        : null;

  db.prepare(`
    INSERT INTO user_subscriptions
    (uid, plan_id, status, billing_cycle, provider, provider_subscription_id, current_period_start, current_period_end, cancel_at_period_end, updated_at, updated_by)
    VALUES (?, ?, ?, ?, 'manual_admin', NULL, ?, ?, 0, ?, ?)
    ON CONFLICT(uid) DO UPDATE SET
      plan_id = excluded.plan_id,
      status = excluded.status,
      billing_cycle = excluded.billing_cycle,
      provider = 'manual_admin',
      current_period_start = excluded.current_period_start,
      current_period_end = excluded.current_period_end,
      updated_at = excluded.updated_at,
      updated_by = excluded.updated_by
  `).run(
    params.targetUid,
    params.planId,
    params.status,
    params.billingCycle,
    now,
    periodEnd,
    now,
    params.actorUid,
  );

  recordAdminAuditLog({
    actorUid: params.actorUid,
    actorEmail: params.actorEmail,
    action: 'ASSIGN_SUBSCRIPTION',
    targetType: 'user_subscriptions',
    targetId: params.targetUid,
    reason: params.reason,
    confirmationUsed: true,
    metadata: { planId: params.planId, status: params.status, billingCycle: params.billingCycle },
    ipAddress: params.ipAddress,
  });

  return listUserSubscriptions().find((s) => s.uid === params.targetUid)!;
}

export function processVerifiedWebhookEvent(params: {
  eventId: string;
  provider: string;
  eventType: string;
  payloadRaw: string;
  signatureVerified: boolean;
  uid?: string;
  planId?: PlanId;
  amountCents?: number;
  feeCents?: number;
  currency?: string;
  providerIntentId?: string;
  providerChargeId?: string;
  providerSubscriptionId?: string;
}): { deduplicated: boolean; status: string } {
  const db = getDb();
  const now = nowIso();
  const payloadHash = crypto.createHash('sha256').update(params.payloadRaw).digest('hex');

  const existing = db
    .prepare('SELECT event_id FROM payment_webhook_events WHERE event_id = ?')
    .get(params.eventId);

  if (existing) {
    return { deduplicated: true, status: 'already_processed' };
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(`
      INSERT INTO payment_webhook_events
      (event_id, provider, event_type, signature_verified, payload_hash, processing_status, error_message, received_at, processed_at)
      VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?)
    `).run(
      params.eventId.slice(0, 160),
      params.provider.slice(0, 40),
      params.eventType.slice(0, 120),
      params.signatureVerified ? 1 : 0,
      payloadHash,
      params.signatureVerified ? 'processed' : 'rejected_signature',
      now,
      now,
    );

    if (params.signatureVerified && params.uid && typeof params.amountCents === 'number') {
      const txId = makeId('tx');
      const fee = Math.max(0, Math.round(params.feeCents || 0));
      const gross = Math.round(params.amountCents);
      const isRefund = params.eventType.includes('refund');
      const isDispute = params.eventType.includes('dispute');
      const isFailed = params.eventType.includes('failed');

      const txType = isDispute
        ? 'chargeback'
        : isRefund
          ? 'refund'
          : 'payment';
      const txStatus = isDispute
        ? 'disputed'
        : isRefund
          ? 'refunded'
          : isFailed
            ? 'failed'
            : 'succeeded';

      db.prepare(`
        INSERT INTO payment_transactions
        (id, uid, subscription_plan_id, provider, provider_intent_id, provider_charge_id, type, status, gross_amount_cents, fee_amount_cents, net_amount_cents, refunded_amount_cents, currency, invoice_number, verified_by_webhook, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
      `).run(
        txId,
        params.uid,
        params.planId || null,
        params.provider,
        params.providerIntentId || null,
        params.providerChargeId || null,
        txType,
        txStatus,
        gross,
        fee,
        gross - fee,
        isRefund ? Math.abs(gross) : 0,
        (params.currency || 'usd').toLowerCase().slice(0, 8),
        `INV-${now.slice(0, 10).replace(/-/g, '')}-${txId.slice(-6).toUpperCase()}`,
        now,
        now,
      );

      if (txStatus === 'succeeded' && params.planId) {
        db.prepare(`
          INSERT INTO user_subscriptions
          (uid, plan_id, status, billing_cycle, provider, provider_subscription_id, current_period_start, current_period_end, cancel_at_period_end, updated_at, updated_by)
          VALUES (?, ?, 'active', 'monthly', ?, ?, ?, ?, 0, ?, 'payment_webhook')
          ON CONFLICT(uid) DO UPDATE SET
            plan_id = excluded.plan_id,
            status = 'active',
            provider = excluded.provider,
            provider_subscription_id = excluded.provider_subscription_id,
            current_period_start = excluded.current_period_start,
            current_period_end = excluded.current_period_end,
            updated_at = excluded.updated_at,
            updated_by = 'payment_webhook'
        `).run(
          params.uid,
          params.planId,
          params.provider,
          params.providerSubscriptionId || null,
          now,
          new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
          now,
        );
      }
    }

    db.exec('COMMIT');
    return { deduplicated: false, status: params.signatureVerified ? 'processed' : 'rejected_signature' };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function listPaymentTransactions(limit = 100): PaymentTransactionRecord[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM payment_transactions ORDER BY created_at DESC LIMIT ?')
    .all(Math.min(200, Math.max(1, limit))) as Array<{
    id: string;
    uid: string;
    subscription_plan_id: string | null;
    provider: string;
    provider_intent_id: string | null;
    provider_charge_id: string | null;
    type: PaymentTransactionRecord['type'];
    status: PaymentTransactionRecord['status'];
    gross_amount_cents: number;
    fee_amount_cents: number;
    net_amount_cents: number;
    refunded_amount_cents: number;
    currency: string;
    invoice_number: string | null;
    verified_by_webhook: number;
    created_at: string;
    updated_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    uid: r.uid,
    subscriptionPlanId: r.subscription_plan_id,
    provider: r.provider,
    providerIntentId: r.provider_intent_id,
    providerChargeId: r.provider_charge_id,
    type: r.type,
    status: r.status,
    grossAmountCents: r.gross_amount_cents,
    feeAmountCents: r.fee_amount_cents,
    netAmountCents: r.net_amount_cents,
    refundedAmountCents: r.refunded_amount_cents,
    currency: r.currency,
    invoiceNumber: r.invoice_number,
    verifiedByWebhook: r.verified_by_webhook === 1,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export function listOperationalEvents(params: {
  category?: string;
  severity?: string;
  userId?: string;
  limit?: number;
}): { events: OperationalEventRecord[] } {
  const db = getDb();
  const conditions: string[] = ['1=1'];
  const args: Array<string | number> = [];

  if (params.category) {
    conditions.push('category = ?');
    args.push(params.category);
  }
  if (params.severity) {
    conditions.push('severity = ?');
    args.push(params.severity);
  }
  if (params.userId) {
    conditions.push('user_id = ?');
    args.push(params.userId);
  }

  const limit = Math.min(200, Math.max(1, Number(params.limit || 100)));
  const rows = db
    .prepare(
      `SELECT * FROM operational_events WHERE ${conditions.join(' AND ')} ORDER BY created_at DESC LIMIT ?`,
    )
    .all(...args, limit) as Array<{
    id: string;
    category: string;
    severity: OperationalEventRecord['severity'];
    user_id: string | null;
    ip_address: string | null;
    endpoint: string | null;
    message: string;
    metadata_json: string | null;
    created_at: string;
  }>;

  return {
    events: rows.map((r) => ({
      id: r.id,
      category: r.category,
      severity: r.severity,
      userId: r.user_id,
      ipAddress: r.ip_address,
      endpoint: r.endpoint,
      message: r.message,
      metadataJson: r.metadata_json,
      createdAt: r.created_at,
    })),
  };
}

export function listAdminAuditLogs(params: {
  action?: string;
  limit?: number;
  offset?: number;
}): { logs: AdminAuditLogRecord[]; total: number } {
  const db = getDb();
  const conditions: string[] = ['1=1'];
  const args: Array<string | number> = [];
  if (params.action) {
    conditions.push('action = ?');
    args.push(params.action);
  }

  const whereSql = conditions.join(' AND ');
  const total = (
    db.prepare(`SELECT COUNT(*) as c FROM admin_audit_logs WHERE ${whereSql}`).get(...args) as { c: number }
  ).c;

  const limit = Math.min(200, Math.max(1, Number(params.limit || 50)));
  const offset = Math.max(0, Number(params.offset || 0));

  const rows = db
    .prepare(`SELECT * FROM admin_audit_logs WHERE ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
    .all(...args, limit, offset) as Array<{
    id: string;
    actor_uid: string;
    actor_email: string;
    action: string;
    target_type: string;
    target_id: string;
    reason: string;
    confirmation_used: number;
    metadata_json: string | null;
    ip_address: string | null;
    created_at: string;
  }>;

  return {
    total: Number(total || 0),
    logs: rows.map((r) => ({
      id: r.id,
      actorUid: r.actor_uid,
      actorEmail: r.actor_email,
      action: r.action,
      targetType: r.target_type,
      targetId: r.target_id,
      reason: r.reason,
      confirmationUsed: r.confirmation_used === 1,
      metadataJson: r.metadata_json,
      ipAddress: r.ip_address,
      createdAt: r.created_at,
    })),
  };
}

export function listSystemConfiguration(): SystemConfigEntry[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM system_configuration ORDER BY key ASC')
    .all() as Array<{
    key: string;
    value: string;
    updated_by: string;
    updated_at: string;
  }>;
  return rows.map((r) => ({
    key: r.key,
    value: r.value,
    updatedBy: r.updated_by,
    updatedAt: r.updated_at,
  }));
}

export function updateSystemConfiguration(params: {
  key: string;
  value: string;
  reason: string;
  actorUid: string;
  actorEmail: string;
  ipAddress?: string;
}): SystemConfigEntry {
  const db = getDb();
  const allowedKeys = new Set([
    'retention_usage_days',
    'retention_audit_days',
    'retention_ops_days',
    'guest_daily_request_limit',
    'cost_calculation_mode',
    'maintenance_mode',
    'android_apk_download_url',
    'android_twa_package_name',
    'android_twa_sha256',
    'android_assetlinks_json',
  ]);
  if (!allowedKeys.has(params.key)) {
    throw new Error(`Unsupported configuration key: ${params.key}`);
  }

  const now = nowIso();
  db.prepare(`
    INSERT INTO system_configuration (key, value, updated_by, updated_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at
  `).run(params.key, params.value.slice(0, 2000), params.actorUid, now);

  recordAdminAuditLog({
    actorUid: params.actorUid,
    actorEmail: params.actorEmail,
    action: 'UPDATE_SYSTEM_CONFIG',
    targetType: 'system_configuration',
    targetId: params.key,
    reason: params.reason,
    confirmationUsed: true,
    metadata: { value: params.value },
    ipAddress: params.ipAddress,
  });

  return {
    key: params.key,
    value: params.value.slice(0, 2000),
    updatedBy: params.actorUid,
    updatedAt: now,
  };
}

export function getSystemHealthDbMetrics(): {
  sqliteStatus: 'HEALTHY' | 'ERROR';
  sqliteLatencyMs: number;
  totalRequests24h: number;
  failedRequests24h: number;
  avgLatencyMs24h: number | null;
  sseDisconnects24h: number;
  rateLimitEvents24h: number;
  dbWriteFailures24h: number;
  recentErrors: OperationalEventRecord[];
} {
  const t0 = performance.now();
  try {
    const db = getDb();
    db.prepare('SELECT 1').get();
    const sqliteLatencyMs = Number((performance.now() - t0).toFixed(2));
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    const ai24 = db
      .prepare(
        `SELECT
           COUNT(*) as total,
           SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed,
           AVG(CASE WHEN status IN ('success','failed','cancelled') THEN duration_ms END) as avg_lat
         FROM ai_usage_events WHERE created_at >= ?`,
      )
      .get(oneDayAgo) as { total: number; failed: number | null; avg_lat: number | null };

    const ops24 = db
      .prepare(
        `SELECT
           SUM(CASE WHEN category = 'sse_disconnect' THEN 1 ELSE 0 END) as sse,
           SUM(CASE WHEN category = 'rate_limit' THEN 1 ELSE 0 END) as rl,
           SUM(CASE WHEN category = 'db_error' THEN 1 ELSE 0 END) as dbe
         FROM operational_events WHERE created_at >= ?`,
      )
      .get(oneDayAgo) as { sse: number | null; rl: number | null; dbe: number | null };

    const recentErrors = db
      .prepare(
        "SELECT * FROM operational_events WHERE severity IN ('warning','critical') OR category IN ('ai_error','db_error') ORDER BY created_at DESC LIMIT 30",
      )
      .all() as Array<{
      id: string;
      category: string;
      severity: OperationalEventRecord['severity'];
      user_id: string | null;
      ip_address: string | null;
      endpoint: string | null;
      message: string;
      metadata_json: string | null;
      created_at: string;
    }>;

    return {
      sqliteStatus: 'HEALTHY',
      sqliteLatencyMs,
      totalRequests24h: Number(ai24.total || 0),
      failedRequests24h: Number(ai24.failed || 0),
      avgLatencyMs24h: ai24.avg_lat !== null ? Math.round(ai24.avg_lat) : null,
      sseDisconnects24h: Number(ops24.sse || 0),
      rateLimitEvents24h: Number(ops24.rl || 0),
      dbWriteFailures24h: Number(ops24.dbe || 0),
      recentErrors: recentErrors.map((r) => ({
        id: r.id,
        category: r.category,
        severity: r.severity,
        userId: r.user_id,
        ipAddress: r.ip_address,
        endpoint: r.endpoint,
        message: r.message,
        metadataJson: r.metadata_json,
        createdAt: r.created_at,
      })),
    };
  } catch {
    return {
      sqliteStatus: 'ERROR',
      sqliteLatencyMs: Number((performance.now() - t0).toFixed(2)),
      totalRequests24h: 0,
      failedRequests24h: 0,
      avgLatencyMs24h: null,
      sseDisconnects24h: 0,
      rateLimitEvents24h: 0,
      dbWriteFailures24h: 1,
      recentErrors: [],
    };
  }
}

export function getSnapshotForFirestoreSync(): {
  adminRoles: AdminRoleRecord[];
  auditLogs: AdminAuditLogRecord[];
  aiUsageEvents: AiUsageEventRecord[];
  dailyAggregates: Array<{
    aggId: string;
    dateUtc: string;
    model: string;
    mode: string;
    requestCount: number;
    inputTokens: number;
    outputTokens: number;
    calculatedCostUsd: number;
    updatedAt: string;
  }>;
  plans: SubscriptionPlanRecord[];
  userSubscriptions: UserSubscriptionRecord[];
  paymentTransactions: PaymentTransactionRecord[];
  providerCosts: ProviderCostRecord[];
  pricingVersions: PricingVersionRecord[];
  operationalEvents: OperationalEventRecord[];
  systemConfig: SystemConfigEntry[];
} {
  const db = getDb();
  const aggRows = db
    .prepare('SELECT * FROM daily_usage_aggregates ORDER BY date_utc DESC LIMIT 60')
    .all() as Array<{
    agg_id: string;
    date_utc: string;
    model: string;
    mode: string;
    request_count: number;
    input_tokens: number;
    output_tokens: number;
    calculated_cost_usd: number;
    updated_at: string;
  }>;

  return {
    adminRoles: listAdminRoles(),
    auditLogs: listAdminAuditLogs({ limit: 50 }).logs,
    aiUsageEvents: listAiUsageEvents({ limit: 50 }).events,
    dailyAggregates: aggRows.map((r) => ({
      aggId: r.agg_id,
      dateUtc: r.date_utc,
      model: r.model,
      mode: r.mode,
      requestCount: r.request_count,
      inputTokens: r.input_tokens,
      outputTokens: r.output_tokens,
      calculatedCostUsd: r.calculated_cost_usd,
      updatedAt: r.updated_at,
    })),
    plans: listSubscriptionPlans(),
    userSubscriptions: listUserSubscriptions().slice(0, 50),
    paymentTransactions: listPaymentTransactions(50),
    providerCosts: listProviderCostRecords().slice(0, 50),
    pricingVersions: listPricingVersions(),
    operationalEvents: listOperationalEvents({ limit: 50 }).events,
    systemConfig: listSystemConfiguration(),
  };
}
