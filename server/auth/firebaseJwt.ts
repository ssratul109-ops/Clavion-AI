import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

const FIREBASE_CERT_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
  picture?: string;
  signInProvider: string;
  authTime: number;
  issuedAt: number;
  expiresAt: number;
}

interface CertCache {
  certs: Record<string, string>;
  expiresAtMs: number;
}

let cachedCerts: CertCache | null = null;
let inflightCertsFetch: Promise<Record<string, string>> | null = null;
let overridePublicKeyResolver: ((kid: string) => Promise<string | null>) | null = null;
let overrideProjectId: string | null = null;

function readFirebaseProjectId(): string {
  if (overrideProjectId) return overrideProjectId;
  try {
    const configPath = path.join(ROOT_DIR, 'firebase-applet-config.json');
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
      projectId?: string;
      firestoreDatabaseId?: string;
    };
    return raw.projectId || '';
  } catch {
    return '';
  }
}

export function getFirebaseProjectConfig(): {
  projectId: string;
  databaseId: string;
} {
  try {
    const configPath = path.join(ROOT_DIR, 'firebase-applet-config.json');
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
      projectId?: string;
      firestoreDatabaseId?: string;
    };
    return {
      projectId: overrideProjectId || raw.projectId || '',
      databaseId: raw.firestoreDatabaseId || '(default)',
    };
  } catch {
    return { projectId: overrideProjectId || '', databaseId: '(default)' };
  }
}

/**
 * Allows automated unit/integration tests to inject a deterministic RS256 public key
 * without bypassing cryptographic signature verification.
 */
export function setTestFirebaseJwtVerifier(
  resolver: ((kid: string) => Promise<string | null>) | null,
  projectIdOverride?: string | null,
): void {
  overridePublicKeyResolver = resolver;
  overrideProjectId = projectIdOverride ?? null;
}

function base64UrlDecode(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64');
}

async function fetchGooglePublicKey(kid: string): Promise<string | null> {
  if (overridePublicKeyResolver) {
    return overridePublicKeyResolver(kid);
  }

  const now = Date.now();
  if (
    cachedCerts &&
    now < cachedCerts.expiresAtMs &&
    Object.prototype.hasOwnProperty.call(cachedCerts.certs, kid)
  ) {
    return cachedCerts.certs[kid];
  }

  if (!inflightCertsFetch) {
    inflightCertsFetch = (async () => {
      const response = await fetch(FIREBASE_CERT_URL, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) {
        throw new Error(`Failed to fetch Firebase public certificates (${response.status}).`);
      }

      const cacheControl = response.headers.get('cache-control') || '';
      const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
      const ttlMs = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) * 1000 : 300_000;
      const certs = (await response.json()) as Record<string, string>;

      cachedCerts = {
        certs,
        expiresAtMs: Date.now() + ttlMs,
      };
      return certs;
    })().finally(() => {
      inflightCertsFetch = null;
    });
  }

  const certs = await inflightCertsFetch;
  return Object.prototype.hasOwnProperty.call(certs, kid) ? certs[kid] : null;
}

export async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseUser> {
  if (!idToken || typeof idToken !== 'string') {
    throw new Error('Missing Firebase ID token.');
  }

  const segments = idToken.trim().split('.');
  if (segments.length !== 3) {
    throw new Error('Malformed JWT structure.');
  }

  const [encodedHeader, encodedPayload, encodedSig] = segments;

  let header: { alg?: string; kid?: string };
  let payload: Record<string, unknown>;
  try {
    header = JSON.parse(base64UrlDecode(encodedHeader).toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    payload = JSON.parse(base64UrlDecode(encodedPayload).toString('utf8')) as Record<
      string,
      unknown
    >;
  } catch {
    throw new Error('Invalid JWT encoding.');
  }

  if (header.alg !== 'RS256' || !header.kid || typeof header.kid !== 'string') {
    throw new Error('Unsupported or missing token signing key.');
  }

  const publicKey = await fetchGooglePublicKey(header.kid);
  if (!publicKey) {
    throw new Error('Unknown Firebase signing certificate key ID.');
  }

  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const signature = base64UrlDecode(encodedSig);
  const signatureValid = crypto.verify(
    'RSA-SHA256',
    Buffer.from(signingInput, 'utf8'),
    publicKey,
    signature,
  );
  if (!signatureValid) {
    throw new Error('Invalid Firebase ID token signature.');
  }

  const projectId = readFirebaseProjectId();
  if (!projectId) {
    throw new Error('Firebase projectId is not configured.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const exp = Number(payload.exp);
  const iat = Number(payload.iat);
  const authTime = Number(payload.auth_time);
  const aud = String(payload.aud || '');
  const iss = String(payload.iss || '');
  const sub = String(payload.sub || '');

  if (!Number.isFinite(exp) || exp <= nowSec) {
    throw new Error('Firebase ID token has expired.');
  }
  if (!Number.isFinite(iat) || iat > nowSec + 300) {
    throw new Error('Firebase ID token issued-at timestamp is invalid.');
  }
  if (Number.isFinite(authTime) && authTime > nowSec + 300) {
    throw new Error('Firebase ID token auth_time is invalid.');
  }
  if (aud !== projectId) {
    throw new Error('Firebase ID token audience mismatch.');
  }
  if (iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Firebase ID token issuer mismatch.');
  }
  if (!sub || sub.length > 128 || !/^[a-zA-Z0-9_-]+$/.test(sub)) {
    throw new Error('Firebase ID token subject (UID) is invalid.');
  }

  const firebaseClaims = (payload.firebase || {}) as { sign_in_provider?: unknown };

  return {
    uid: sub,
    email: typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '',
    emailVerified: payload.email_verified === true,
    name: typeof payload.name === 'string' ? payload.name.trim().slice(0, 100) : '',
    picture: typeof payload.picture === 'string' ? payload.picture.slice(0, 500) : undefined,
    signInProvider:
      typeof firebaseClaims.sign_in_provider === 'string'
        ? firebaseClaims.sign_in_provider
        : 'unknown',
    authTime: Number.isFinite(authTime) ? authTime : iat,
    issuedAt: iat,
    expiresAt: exp,
  };
}

export function extractBearerToken(authorizationHeader?: string): string | null {
  if (!authorizationHeader || typeof authorizationHeader !== 'string') return null;
  const match = authorizationHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}
