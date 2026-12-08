import crypto from 'crypto';
import express, { type Request, type Response } from 'express';
import { getClientIp } from '../auth/adminMiddleware.ts';
import {
  getPaymentProviderConnectionStatus,
  processVerifiedWebhookEvent,
  recordOperationalEvent,
} from '../store/biStore.ts';
import type { PlanId } from '../../src/types/admin.ts';

const router = express.Router();

function getWebhookSecret(): string | null {
  const s =
    process.env.STRIPE_WEBHOOK_SECRET?.trim() ||
    process.env.PAYMENT_WEBHOOK_SECRET?.trim() ||
    '';
  return s || null;
}

function safeEqualHex(expectedHex: string, actualHex: string): boolean {
  const cleanExpected = expectedHex.trim().toLowerCase();
  const cleanActual = actualHex.trim().toLowerCase();
  if (
    !/^[0-9a-f]+$/.test(cleanExpected) ||
    !/^[0-9a-f]+$/.test(cleanActual) ||
    cleanExpected.length !== cleanActual.length
  ) {
    return false;
  }
  return crypto.timingSafeEqual(Buffer.from(cleanExpected, 'hex'), Buffer.from(cleanActual, 'hex'));
}

export function verifyWebhookSignature(params: {
  rawBody: string;
  secret: string;
  stripeSigHeader?: string;
  genericSigHeader?: string;
}): { valid: boolean; reason?: string } {
  if (params.stripeSigHeader) {
    const parts = params.stripeSigHeader.split(',').map((p) => p.trim());
    let timestamp = '';
    const v1Signatures: string[] = [];
    for (const part of parts) {
      const [k, v] = part.split('=', 2);
      if (k === 't' && v) timestamp = v;
      if (k === 'v1' && v) v1Signatures.push(v);
    }
    if (!timestamp || v1Signatures.length === 0) {
      return { valid: false, reason: 'Malformed Stripe-Signature header.' };
    }
    const tsNum = Number(timestamp);
    if (!Number.isFinite(tsNum) || Math.abs(Math.floor(Date.now() / 1000) - tsNum) > 300) {
      return { valid: false, reason: 'Stripe webhook timestamp outside 5-minute tolerance.' };
    }
    const expected = crypto
      .createHmac('sha256', params.secret)
      .update(`${timestamp}.${params.rawBody}`, 'utf8')
      .digest('hex');
    const matched = v1Signatures.some((sig) => safeEqualHex(expected, sig));
    return matched ? { valid: true } : { valid: false, reason: 'Stripe v1 signature mismatch.' };
  }

  if (params.genericSigHeader) {
    const cleaned = params.genericSigHeader.replace(/^sha256=/i, '').trim();
    const expected = crypto
      .createHmac('sha256', params.secret)
      .update(params.rawBody, 'utf8')
      .digest('hex');
    return safeEqualHex(expected, cleaned)
      ? { valid: true }
      : { valid: false, reason: 'Webhook HMAC signature mismatch.' };
  }

  return { valid: false, reason: 'Missing webhook signature header.' };
}

router.get('/status', (_req: Request, res: Response) => {
  const conn = getPaymentProviderConnectionStatus();
  res.json({
    ...conn,
    status: conn.connected ? 'CONNECTED' : 'NOT_CONNECTED',
    message: conn.connected
      ? 'Payment provider and webhook verification configured.'
      : 'Payment gateway is NOT CONNECTED. Set STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET (or PAYMENT_WEBHOOK_SECRET) in environment variables.',
  });
});

router.post('/webhook', (req: Request, res: Response) => {
  const secret = getWebhookSecret();
  const ip = getClientIp(req);

  if (!secret) {
    res.status(503).json({
      error: 'Payment webhook secret is not configured (NOT CONNECTED).',
      status: 'NOT_CONNECTED',
    });
    return;
  }

  const rawBody =
    (req as Request & { rawBody?: string }).rawBody ?? JSON.stringify(req.body || {});
  const stripeHeader =
    typeof req.headers['stripe-signature'] === 'string'
      ? req.headers['stripe-signature']
      : undefined;
  const genericHeader =
    typeof req.headers['x-clavion-webhook-signature'] === 'string'
      ? req.headers['x-clavion-webhook-signature']
      : undefined;

  const check = verifyWebhookSignature({
    rawBody,
    secret,
    stripeSigHeader: stripeHeader,
    genericSigHeader: genericHeader,
  });

  if (!check.valid) {
    recordOperationalEvent({
      category: 'webhook_security',
      severity: 'critical',
      ipAddress: ip,
      endpoint: '/api/payments/webhook',
      message: `Rejected unverified payment webhook: ${check.reason}`,
    });
    res.status(401).json({ error: check.reason || 'Invalid webhook signature.' });
    return;
  }

  const body = (req.body || {}) as Record<string, unknown>;
  const eventId =
    typeof body.id === 'string'
      ? body.id
      : typeof body.eventId === 'string'
        ? body.eventId
        : '';
  const eventType =
    typeof body.type === 'string'
      ? body.type
      : typeof body.eventType === 'string'
        ? body.eventType
        : '';

  if (!eventId || !eventType) {
    res.status(400).json({ error: 'Webhook payload missing required event id or event type.' });
    return;
  }

  const dataObj = ((body.data as Record<string, unknown> | undefined)?.object ?? {}) as Record<
    string,
    unknown
  >;
  const metadata = (dataObj.metadata ?? {}) as Record<string, unknown>;

  const uid =
    typeof metadata.uid === 'string'
      ? metadata.uid
      : typeof body.uid === 'string'
        ? body.uid
        : undefined;

  const rawPlan =
    typeof metadata.planId === 'string'
      ? metadata.planId
      : typeof body.planId === 'string'
        ? body.planId
        : undefined;
  const planId: PlanId | undefined =
    rawPlan === 'free' || rawPlan === 'pro' || rawPlan === 'premium' ? rawPlan : undefined;

  const amountCandidate =
    typeof dataObj.amount_received === 'number'
      ? dataObj.amount_received
      : typeof dataObj.amount === 'number'
        ? dataObj.amount
        : typeof body.amountCents === 'number'
          ? body.amountCents
          : undefined;

  const feeCandidate =
    typeof dataObj.application_fee_amount === 'number'
      ? dataObj.application_fee_amount
      : typeof body.feeCents === 'number'
        ? body.feeCents
        : 0;

  const currency =
    typeof dataObj.currency === 'string'
      ? dataObj.currency
      : typeof body.currency === 'string'
        ? body.currency
        : 'usd';

  const result = processVerifiedWebhookEvent({
    eventId,
    provider: stripeHeader ? 'stripe' : String(body.provider || 'verified_webhook'),
    eventType,
    payloadRaw: rawBody,
    signatureVerified: true,
    uid,
    planId,
    amountCents: amountCandidate,
    feeCents: feeCandidate,
    currency,
    providerIntentId:
      typeof dataObj.payment_intent === 'string'
        ? dataObj.payment_intent
        : typeof body.providerIntentId === 'string'
          ? body.providerIntentId
          : undefined,
    providerChargeId:
      typeof dataObj.id === 'string'
        ? dataObj.id
        : typeof body.providerChargeId === 'string'
          ? body.providerChargeId
          : undefined,
    providerSubscriptionId:
      typeof dataObj.subscription === 'string'
        ? dataObj.subscription
        : typeof body.providerSubscriptionId === 'string'
          ? body.providerSubscriptionId
          : undefined,
  });

  res.json({ received: true, ...result });
});

export default router;
