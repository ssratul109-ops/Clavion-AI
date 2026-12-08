import { getFirebaseProjectConfig } from '../auth/firebaseJwt.ts';
import { getSnapshotForFirestoreSync } from './biStore.ts';

type FirestoreValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { nullValue: null };

function toFirestoreFields(obj: Record<string, unknown>): Record<string, FirestoreValue> {
  const fields: Record<string, FirestoreValue> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    if (typeof v === 'boolean') {
      fields[k] = { booleanValue: v };
    } else if (typeof v === 'number') {
      if (Number.isInteger(v)) {
        fields[k] = { integerValue: String(v) };
      } else {
        fields[k] = { doubleValue: v };
      }
    } else {
      fields[k] = { stringValue: String(v) };
    }
  }
  return fields;
}

async function patchFirestoreDocument(params: {
  projectId: string;
  databaseId: string;
  collection: string;
  docId: string;
  data: Record<string, unknown>;
  bearerToken: string;
}): Promise<boolean> {
  const safeDocId = params.docId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    params.projectId,
  )}/databases/${encodeURIComponent(params.databaseId)}/documents/${encodeURIComponent(
    params.collection,
  )}/${encodeURIComponent(safeDocId)}`;

  const res = await fetch(url, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${params.bearerToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ fields: toFirestoreFields(params.data) }),
  });
  return res.ok;
}

export async function probeFirestoreConnectivity(bearerToken?: string): Promise<{
  status: 'CONNECTED' | 'DEGRADED' | 'NOT_CONFIGURED';
  latencyMs: number | null;
  projectId: string;
  databaseId: string;
  detail: string;
}> {
  const { projectId, databaseId } = getFirebaseProjectConfig();
  if (!projectId) {
    return {
      status: 'NOT_CONFIGURED',
      latencyMs: null,
      projectId: '',
      databaseId,
      detail: 'firebase-applet-config.json missing projectId.',
    };
  }

  const t0 = performance.now();
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId,
    )}/databases/${encodeURIComponent(databaseId)}/documents/admin_roles?pageSize=1`;
    const res = await fetch(url, {
      headers: bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {},
    });
    const latencyMs = Math.round(performance.now() - t0);
    // 200 (authorized admin) or 401/403 (Firestore rules endpoint alive & enforcing) proves live reachability
    if (res.ok || res.status === 401 || res.status === 403) {
      return {
        status: 'CONNECTED',
        latencyMs,
        projectId,
        databaseId,
        detail: res.ok
          ? 'Firestore REST admin endpoint reachable and authorized.'
          : 'Firestore REST endpoint reachable and enforcing security rules.',
      };
    }
    return {
      status: 'DEGRADED',
      latencyMs,
      projectId,
      databaseId,
      detail: `Unexpected Firestore REST HTTP ${res.status}.`,
    };
  } catch (err) {
    return {
      status: 'DEGRADED',
      latencyMs: Math.round(performance.now() - t0),
      projectId,
      databaseId,
      detail: err instanceof Error ? err.message : 'Unable to reach Cloud Firestore REST API.',
    };
  }
}

export async function syncBiSnapshotToFirestore(bearerToken: string): Promise<{
  syncedCount: number;
  failedCount: number;
  collectionsSynced: string[];
  error?: string;
}> {
  const { projectId, databaseId } = getFirebaseProjectConfig();
  if (!projectId) {
    return { syncedCount: 0, failedCount: 0, collectionsSynced: [], error: 'Missing projectId' };
  }

  const snapshot = getSnapshotForFirestoreSync();
  const tasks: Array<{ collection: string; docId: string; data: Record<string, unknown> }> = [];

  for (const r of snapshot.adminRoles) {
    tasks.push({
      collection: 'admin_roles',
      docId: r.uid,
      data: {
        uid: r.uid,
        email: r.email,
        role: r.role,
        active: r.active,
        grantedBy: r.grantedBy,
        grantedAt: r.grantedAt,
        updatedAt: r.grantedAt,
      },
    });
  }

  for (const log of snapshot.auditLogs) {
    tasks.push({
      collection: 'admin_audit_logs',
      docId: log.id,
      data: {
        id: log.id,
        actorUid: log.actorUid,
        actorEmail: log.actorEmail,
        action: log.action,
        targetType: log.targetType,
        targetId: log.targetId,
        reason: log.reason,
        createdAt: log.createdAt,
      },
    });
  }

  for (const ev of snapshot.aiUsageEvents) {
    tasks.push({
      collection: 'ai_usage_events',
      docId: ev.requestId,
      data: {
        requestId: ev.requestId,
        userId: ev.userId,
        endpoint: ev.endpoint,
        model: ev.model,
        mode: ev.mode,
        status: ev.status,
        ...(ev.inputTokens !== null ? { inputTokens: ev.inputTokens } : {}),
        ...(ev.outputTokens !== null ? { outputTokens: ev.outputTokens } : {}),
        durationMs: ev.durationMs,
        calculatedCostUsd: ev.calculatedCostUsd,
        createdAt: ev.createdAt,
      },
    });
  }

  for (const agg of snapshot.dailyAggregates) {
    tasks.push({
      collection: 'daily_usage_aggregates',
      docId: agg.aggId,
      data: {
        dateUtc: agg.dateUtc,
        model: agg.model,
        mode: agg.mode,
        requestCount: agg.requestCount,
        inputTokens: agg.inputTokens,
        outputTokens: agg.outputTokens,
        calculatedCostUsd: agg.calculatedCostUsd,
        updatedAt: agg.updatedAt,
      },
    });
  }

  for (const plan of snapshot.plans) {
    tasks.push({
      collection: 'subscription_plans',
      docId: plan.planId,
      data: {
        planId: plan.planId,
        name: plan.name,
        monthlyPriceUsd: plan.monthlyPriceUsd,
        dailyRequestLimit: plan.dailyRequestLimit,
        monthlyTokenLimit: plan.monthlyTokenLimit,
        active: plan.active,
        updatedAt: plan.updatedAt,
      },
    });
  }

  for (const sub of snapshot.userSubscriptions) {
    tasks.push({
      collection: 'user_subscriptions',
      docId: sub.uid,
      data: {
        uid: sub.uid,
        planId: sub.planId,
        status: sub.status,
        provider: sub.provider,
        updatedAt: sub.updatedAt,
      },
    });
  }

  for (const tx of snapshot.paymentTransactions) {
    tasks.push({
      collection: 'payment_transactions',
      docId: tx.id,
      data: {
        id: tx.id,
        uid: tx.uid,
        provider: tx.provider,
        type: tx.type,
        status: tx.status,
        grossAmountCents: tx.grossAmountCents,
        currency: tx.currency,
        verifiedByWebhook: tx.verifiedByWebhook,
        createdAt: tx.createdAt,
      },
    });
  }

  for (const cost of snapshot.providerCosts) {
    tasks.push({
      collection: 'provider_cost_records',
      docId: cost.id,
      data: {
        id: cost.id,
        provider: cost.provider,
        category: cost.category,
        amountUsd: cost.amountUsd,
        verificationStatus: cost.verificationStatus,
        createdAt: cost.createdAt,
      },
    });
  }

  for (const pv of snapshot.pricingVersions) {
    tasks.push({
      collection: 'pricing_versions',
      docId: pv.id,
      data: {
        id: pv.id,
        versionTag: pv.versionTag,
        model: pv.model,
        inputPer1MUsd: pv.inputPer1MUsd,
        outputPer1MUsd: pv.outputPer1MUsd,
        effectiveFrom: pv.effectiveFrom,
        active: pv.active,
      },
    });
  }

  for (const op of snapshot.operationalEvents) {
    tasks.push({
      collection: 'operational_events',
      docId: op.id,
      data: {
        id: op.id,
        category: op.category,
        severity: op.severity,
        message: op.message,
        createdAt: op.createdAt,
      },
    });
  }

  for (const cfg of snapshot.systemConfig) {
    tasks.push({
      collection: 'system_configuration',
      docId: cfg.key,
      data: {
        key: cfg.key,
        value: cfg.value,
        updatedAt: cfg.updatedAt,
      },
    });
  }

  let syncedCount = 0;
  let failedCount = 0;
  const touched = new Set<string>();

  // Execute in small parallel chunks of 8 to respect Firestore quotas
  for (let i = 0; i < tasks.length; i += 8) {
    const chunk = tasks.slice(i, i + 8);
    const results = await Promise.allSettled(
      chunk.map((item) =>
        patchFirestoreDocument({
          projectId,
          databaseId,
          collection: item.collection,
          docId: item.docId,
          data: item.data,
          bearerToken,
        }).then((ok) => {
          if (ok) touched.add(item.collection);
          return ok;
        }),
      ),
    );
    for (const r of results) {
      if (r.status === 'fulfilled' && r.value) syncedCount += 1;
      else failedCount += 1;
    }
  }

  return {
    syncedCount,
    failedCount,
    collectionsSynced: Array.from(touched),
  };
}
