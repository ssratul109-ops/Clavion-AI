import crypto from 'crypto';
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { createClavionApp } from '../server.ts';
import { setTestFirebaseJwtVerifier } from '../server/auth/firebaseJwt.ts';
import {
  listAiUsageEvents,
  listOperationalEvents,
  recordAiUsageEvent,
  setClavionDbPath,
} from '../server/store/biStore.ts';
import { executeClavionToolCall } from '../server/ai/tools.ts';

const TEST_PROJECT_ID = 'clavion-test-project';
const TEST_KID = 'test-rsa-key-1';

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function signTestJwt(claims: {
  sub: string;
  email: string;
  email_verified: boolean;
  name?: string;
}): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', kid: TEST_KID, typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: `https://securetoken.google.com/${TEST_PROJECT_ID}`,
      aud: TEST_PROJECT_ID,
      auth_time: nowSec - 10,
      iat: nowSec - 5,
      exp: nowSec + 3600,
      sub: claims.sub,
      email: claims.email,
      email_verified: claims.email_verified,
      name: claims.name ?? 'Test User',
      firebase: { sign_in_provider: 'google.com' },
    }),
  );
  const signingInput = `${header}.${payload}`;
  const sig = crypto.sign('RSA-SHA256', Buffer.from(signingInput, 'utf8'), privateKey);
  return `${signingInput}.${base64UrlEncode(sig)}`;
}

let server: Server;
let baseUrl = '';
const originalWebhookSecret = process.env.PAYMENT_WEBHOOK_SECRET;
const originalStripeWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

before(async () => {
  delete process.env.PAYMENT_WEBHOOK_SECRET;
  delete process.env.STRIPE_WEBHOOK_SECRET;
  setClavionDbPath(':memory:');
  setTestFirebaseJwtVerifier(async (kid) => (kid === TEST_KID ? publicKey : null), TEST_PROJECT_ID);

  const app = await createClavionApp({ enableViteDev: false });
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

after(async () => {
  setTestFirebaseJwtVerifier(null, null);
  if (originalWebhookSecret !== undefined) {
    process.env.PAYMENT_WEBHOOK_SECRET = originalWebhookSecret;
  } else {
    delete process.env.PAYMENT_WEBHOOK_SECRET;
  }
  if (originalStripeWebhookSecret !== undefined) {
    process.env.STRIPE_WEBHOOK_SECRET = originalStripeWebhookSecret;
  } else {
    delete process.env.STRIPE_WEBHOOK_SECRET;
  }
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
});

describe('Clavion Super Admin RBAC, Data Integrity & SOTA Tools', () => {
  const regularUserToken = signTestJwt({
    sub: 'uid_regular_user_01',
    email: 'regular.user@example.com',
    email_verified: true,
    name: 'Regular User',
  });

  const unverifiedOwnerToken = signTestJwt({
    sub: 'uid_owner_unverified',
    email: 'ssratul109@gmail.com',
    email_verified: false,
    name: 'Unverified Owner',
  });

  const ownerToken = signTestJwt({
    sub: 'uid_owner_verified',
    email: 'ssratul109@gmail.com',
    email_verified: true,
    name: 'Super Admin Owner',
  });

  it('rejects unauthenticated requests to /api/admin/overview with 401 and logs security event', async () => {
    const res = await fetch(`${baseUrl}/api/admin/overview`);
    assert.equal(res.status, 401);
    const body = (await res.json()) as { error: string };
    assert.match(body.error, /Authentication required|token/i);

    const events = listOperationalEvents({ category: 'unauthorized_admin', limit: 10 }).events;
    assert.ok(events.some((ev) => ev.endpoint === '/api/admin/overview'));
  });

  it('denies authenticated non-admin users (403) and blocks privilege escalation', async () => {
    // First sync regular user session so they exist in user_directory
    const syncRes = await fetch(`${baseUrl}/api/session/sync`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${regularUserToken}` },
    });
    assert.equal(syncRes.status, 200);

    const sessRes = await fetch(`${baseUrl}/api/admin/session`, {
      headers: { Authorization: `Bearer ${regularUserToken}` },
    });
    assert.equal(sessRes.status, 200);
    const sessBody = (await sessRes.json()) as { authorized: boolean; authenticated: boolean };
    assert.equal(sessBody.authenticated, true);
    assert.equal(sessBody.authorized, false);

    const usersRes = await fetch(`${baseUrl}/api/admin/users`, {
      headers: { Authorization: `Bearer ${regularUserToken}` },
    });
    assert.equal(usersRes.status, 403);

    const escalateRes = await fetch(`${baseUrl}/api/admin/roles/grant`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${regularUserToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        uid: 'uid_regular_user_01',
        email: 'regular.user@example.com',
        confirm: true,
        reason: 'Privilege escalation probe',
      }),
    });
    assert.equal(escalateRes.status, 403);
  });

  it('denies owner email when email_verified is false', async () => {
    const sessRes = await fetch(`${baseUrl}/api/admin/session`, {
      headers: { Authorization: `Bearer ${unverifiedOwnerToken}` },
    });
    assert.equal(sessRes.status, 200);
    const sessBody = (await sessRes.json()) as {
      authorized: boolean;
      emailVerified: boolean;
    };
    assert.equal(sessBody.authorized, false);
    assert.equal(sessBody.emailVerified, false);

    const overviewRes = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Authorization: `Bearer ${unverifiedOwnerToken}` },
    });
    assert.equal(overviewRes.status, 403);
  });

  it('authorizes verified super_admin owner and reports honest NO_DATA_YET / NOT_CONNECTED states', async () => {
    const ownerSync = await fetch(`${baseUrl}/api/session/sync`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(ownerSync.status, 200);

    const sessRes = await fetch(`${baseUrl}/api/admin/session`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(sessRes.status, 200);
    const sessBody = (await sessRes.json()) as {
      authorized: boolean;
      role?: string;
      emailVerified: boolean;
    };
    assert.equal(sessBody.authorized, true);
    assert.equal(sessBody.role, 'super_admin');
    assert.equal(sessBody.emailVerified, true);

    const overviewRes = await fetch(`${baseUrl}/api/admin/overview?range=30d`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(overviewRes.status, 200);
    const overview = (await overviewRes.json()) as {
      users: {
        totalRegistered: { value: number | null };
        deletedAccounts: { status: string; value: number | null };
      };
      ai: {
        totalRequests: { value: number | null; status: string };
        inputTokens: { value: number | null; status: string };
      };
      financial: {
        grossRevenueCents: { value: number | null; status: string };
        operatingResultUsd: { value: number | null; status: string };
        operatingResultLabel: string;
      };
    };

    assert.equal(overview.users.totalRegistered.value, 2); // regular user + owner synced above
    assert.equal(overview.users.deletedAccounts.status, 'NOT_AVAILABLE');
    assert.equal(overview.ai.totalRequests.value, 0);
    assert.equal(overview.ai.totalRequests.status, 'NO_DATA_YET');
    assert.equal(overview.ai.inputTokens.status, 'NO_DATA_YET');
    assert.equal(overview.financial.grossRevenueCents.value, null);
    assert.equal(overview.financial.grossRevenueCents.status, 'NOT_CONNECTED');
    assert.equal(overview.financial.operatingResultUsd.value, null);
    assert.equal(overview.financial.operatingResultLabel, 'NO DATA YET');
  });

  it('enforces sensitive confirmation, logs audit entries, and blocks suspended users on AI endpoints', async () => {
    const missingConfirm = await fetch(`${baseUrl}/api/admin/users/uid_regular_user_01/status`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ownerToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status: 'suspended', confirm: false, reason: '' }),
    });
    assert.equal(missingConfirm.status, 400);

    const suspendOk = await fetch(`${baseUrl}/api/admin/users/uid_regular_user_01/status`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ownerToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        status: 'suspended',
        confirm: true,
        reason: 'Automated security suspension verification test',
      }),
    });
    assert.equal(suspendOk.status, 200);

    const blockedChat = await fetch(`${baseUrl}/api/chat/stream`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${regularUserToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ prompt: 'Hello Clavion' }),
    });
    assert.equal(blockedChat.status, 403);

    const blockedAgent = await fetch(`${baseUrl}/api/agent/orchestrate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${regularUserToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ goal: 'Design a distributed cache' }),
    });
    assert.equal(blockedAgent.status, 403);

    const auditRes = await fetch(`${baseUrl}/api/admin/audit-logs`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(auditRes.status, 200);
    const auditBody = (await auditRes.json()) as { logs: Array<{ action: string; targetId: string }> };
    assert.ok(
      auditBody.logs.some(
        (log) => log.action === 'USER_STATUS_SUSPENDED' && log.targetId === 'uid_regular_user_01',
      ),
    );
  });

  it('enforces HMAC verification and idempotency on /api/payments/webhook without fabricating revenue', async () => {
    const unconfigured = await fetch(`${baseUrl}/api/payments/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 'evt_unconf', type: 'payment_intent.succeeded' }),
    });
    assert.equal(unconfigured.status, 503);

    process.env.PAYMENT_WEBHOOK_SECRET = 'test_webhook_secret_123';

    const payload = JSON.stringify({
      id: 'evt_verified_001',
      type: 'payment_intent.succeeded',
      uid: 'uid_regular_user_01',
      planId: 'pro',
      amountCents: 2000,
      feeCents: 88,
      currency: 'usd',
      providerIntentId: 'pi_001',
      providerChargeId: 'ch_001',
    });

    const badSig = await fetch(`${baseUrl}/api/payments/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Clavion-Webhook-Signature': 'sha256=deadbeef',
      },
      body: payload,
    });
    assert.equal(badSig.status, 401);

    const validHmac = crypto
      .createHmac('sha256', process.env.PAYMENT_WEBHOOK_SECRET)
      .update(payload, 'utf8')
      .digest('hex');

    const firstOk = await fetch(`${baseUrl}/api/payments/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Clavion-Webhook-Signature': `sha256=${validHmac}`,
      },
      body: payload,
    });
    assert.equal(firstOk.status, 200);

    // Duplicate delivery must be idempotent
    const dupOk = await fetch(`${baseUrl}/api/payments/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Clavion-Webhook-Signature': `sha256=${validHmac}`,
      },
      body: payload,
    });
    assert.equal(dupOk.status, 200);
    const dupBody = (await dupOk.json()) as { deduplicated?: boolean };
    assert.equal(dupBody.deduplicated, true);

    const financeRes = await fetch(`${baseUrl}/api/admin/finance?range=30d`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(financeRes.status, 200);
    const finance = (await financeRes.json()) as {
      pnl: {
        grossRevenueCents: { value: number | null; status: string };
        operatingResultUsd: { value: number | null; status: string };
        operatingResultLabel: string;
      };
      transactions: Array<{ providerChargeId: string | null }>;
    };

    assert.equal(finance.transactions.length, 1);
    assert.equal(finance.pnl.grossRevenueCents.value, 2000);
    // Verified provider API billing is not entered yet, so operating result stays PARTIAL rather than fabricated
    assert.equal(finance.pnl.operatingResultUsd.status, 'PARTIAL');
    assert.equal(finance.pnl.operatingResultLabel, 'PARTIAL OPERATING RESULT');
  });

  it('preserves usageAvailable: false with null tokens when Gemini usageMetadata is absent', () => {
    const reqId = `req_no_meta_${Date.now()}`;
    recordAiUsageEvent({
      requestId: reqId,
      userId: 'uid_owner_verified',
      isGuest: false,
      endpoint: '/api/chat/stream',
      model: 'gemini-4-hydrogen',
      mode: 'auto',
      status: 'success',
      inputTokens: null,
      outputTokens: null,
      usageAvailable: false,
      durationMs: 312,
    });

    const events = listAiUsageEvents({ userId: 'uid_owner_verified', limit: 20 }).events;
    const found = events.find((e) => e.requestId === reqId);
    assert.ok(found);
    assert.equal(found.usageAvailable, false);
    assert.equal(found.inputTokens, null);
    assert.equal(found.outputTokens, null);
  });

  it('executes SOTA tools (analyze_dataset_stats & inspect_json_spec) and validates /api/agent/orchestrate', async () => {
    const statsRes = executeClavionToolCall(
      'analyze_dataset_stats',
      { values: [10, 20, 30, 40, 50], label: 'Latency ms' },
      [],
    );
    assert.equal(statsRes.payload.count, 5);
    assert.equal(statsRes.payload.mean, 30);
    assert.equal(statsRes.payload.median, 30);
    assert.equal(statsRes.payload.min, 10);
    assert.equal(statsRes.payload.max, 50);

    const specRes = executeClavionToolCall(
      'inspect_json_spec',
      {
        jsonText: JSON.stringify({
          openapi: '3.1.0',
          info: { title: 'Clavion API', version: '1.0.0' },
          paths: { '/api/health': {}, '/api/chat/stream': {} },
        }),
      },
      [],
    );
    assert.equal(specRes.payload.type, 'openapi_spec');
    assert.deepEqual(specRes.payload.openApiRoutes, ['/api/health', '/api/chat/stream']);

    const emptyGoalRes = await fetch(`${baseUrl}/api/agent/orchestrate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ownerToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ goal: '   ' }),
    });
    assert.equal(emptyGoalRes.status, 400);
  });
});
