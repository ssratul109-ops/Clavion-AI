import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { getClavionDbPath, listSystemConfiguration } from './biStore.ts';

export type ApkDistributionSource = 'uploaded' | 'bundled' | 'external_url' | 'none';

export interface ApkDistributionStatus {
  available: boolean;
  source: ApkDistributionSource;
  downloadUrl: string | null;
  externalUrl: string | null;
  fileName: string;
  fileSizeBytes: number | null;
  updatedAt: string | null;
}

const PUBLIC_APK_DOWNLOAD_PATH = '/downloads/clavion-ai.apk';
const MAX_APK_BYTES = 150 * 1024 * 1024;
const MIN_APK_BYTES = 64 * 1024;
const ANDROID_MANIFEST_SIGNATURE = Buffer.from('AndroidManifest.xml', 'utf8');

function getUploadedApkFilePath(): string {
  const dbPath = getClavionDbPath();
  const dbDir = dbPath === ':memory:' ? path.resolve(process.cwd(), 'data') : path.dirname(dbPath);
  return path.resolve(dbDir, 'clavion-ai.apk');
}

function getBundledApkCandidates(): string[] {
  const cwd = process.cwd();
  return [
    path.resolve(cwd, 'public/downloads/clavion-ai.apk'),
    path.resolve(cwd, 'public/clavion-ai.apk'),
    path.resolve(cwd, 'dist/downloads/clavion-ai.apk'),
    path.resolve(cwd, 'dist/clavion-ai.apk'),
  ];
}

export function isValidSafeApkUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2000) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    const isIpv6Private =
      host.includes(':') &&
      (host === '::1' ||
        host === '::' ||
        host.startsWith('fc') ||
        host.startsWith('fd') ||
        host.startsWith('fe80:') ||
        host.startsWith('::ffff:'));
    if (
      !host ||
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      isIpv6Private ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^127\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function getConfiguredExternalApkUrl(): string | null {
  try {
    const cfg = listSystemConfiguration();
    const dbValue = cfg.find((c) => c.key === 'android_apk_download_url')?.value?.trim() || '';
    if (dbValue && isValidSafeApkUrl(dbValue)) {
      return dbValue;
    }
  } catch {
    // Fallback to environment variable when DB is uninitialized
  }

  const envUrl = (process.env.ANDROID_APK_DOWNLOAD_URL || '').trim();
  if (envUrl && isValidSafeApkUrl(envUrl)) {
    return envUrl;
  }
  return null;
}

const localApkValidationCache = new Map<
  string,
  { size: number; mtimeMs: number; valid: boolean; updatedAt: string }
>();

function isValidLocalApkFile(filePath: string): { sizeBytes: number; updatedAt: string } | null {
  try {
    if (!fs.existsSync(filePath)) {
      localApkValidationCache.delete(filePath);
      return null;
    }
    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size < MIN_APK_BYTES || stat.size > MAX_APK_BYTES) {
      localApkValidationCache.delete(filePath);
      return null;
    }
    const cached = localApkValidationCache.get(filePath);
    if (cached && cached.size === stat.size && cached.mtimeMs === stat.mtimeMs) {
      return cached.valid ? { sizeBytes: cached.size, updatedAt: cached.updatedAt } : null;
    }
    const buf = fs.readFileSync(filePath);
    const valid = validateApkBuffer(buf).ok;
    const updatedAt = stat.mtime.toISOString();
    localApkValidationCache.set(filePath, {
      size: stat.size,
      mtimeMs: stat.mtimeMs,
      valid,
      updatedAt,
    });
    return valid ? { sizeBytes: stat.size, updatedAt } : null;
  } catch {
    return null;
  }
}

export function resolveLocalApkFilePath(): {
  filePath: string;
  source: 'uploaded' | 'bundled';
  sizeBytes: number;
  updatedAt: string;
} | null {
  const uploadedPath = getUploadedApkFilePath();
  const validUploaded = isValidLocalApkFile(uploadedPath);
  if (validUploaded) {
    return {
      filePath: uploadedPath,
      source: 'uploaded',
      sizeBytes: validUploaded.sizeBytes,
      updatedAt: validUploaded.updatedAt,
    };
  }

  for (const candidate of getBundledApkCandidates()) {
    const validBundled = isValidLocalApkFile(candidate);
    if (validBundled) {
      return {
        filePath: candidate,
        source: 'bundled',
        sizeBytes: validBundled.sizeBytes,
        updatedAt: validBundled.updatedAt,
      };
    }
  }

  return null;
}

export function getApkDistributionStatus(): ApkDistributionStatus {
  const local = resolveLocalApkFilePath();
  if (local) {
    return {
      available: true,
      source: local.source,
      downloadUrl: PUBLIC_APK_DOWNLOAD_PATH,
      externalUrl: getConfiguredExternalApkUrl(),
      fileName: 'Clavion-AI.apk',
      fileSizeBytes: local.sizeBytes,
      updatedAt: local.updatedAt,
    };
  }

  const externalUrl = getConfiguredExternalApkUrl();
  if (externalUrl) {
    return {
      available: true,
      source: 'external_url',
      downloadUrl: PUBLIC_APK_DOWNLOAD_PATH,
      externalUrl,
      fileName: 'Clavion-AI.apk',
      fileSizeBytes: null,
      updatedAt: null,
    };
  }

  return {
    available: false,
    source: 'none',
    downloadUrl: null,
    externalUrl: null,
    fileName: 'Clavion-AI.apk',
    fileSizeBytes: null,
    updatedAt: null,
  };
}

export function validateApkBuffer(buffer: Buffer): { ok: true } | { ok: false; error: string } {
  if (!Buffer.isBuffer(buffer) || buffer.length < MIN_APK_BYTES) {
    return {
      ok: false,
      error: 'APK file is empty or too small (<64 KB) to be a real compiled Android package.',
    };
  }
  if (buffer.length > MAX_APK_BYTES) {
    return { ok: false, error: 'APK file exceeds the 150 MB upload limit.' };
  }
  // Android APKs are ZIP archives starting with PK\x03\x04 and must contain AndroidManifest.xml
  const isZipHeader =
    buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04;
  if (!isZipHeader) {
    return {
      ok: false,
      error: 'Invalid APK binary: file must be a signed Android .apk archive (ZIP PK header).',
    };
  }
  if (!buffer.includes(ANDROID_MANIFEST_SIGNATURE)) {
    return {
      ok: false,
      error: 'Invalid APK archive: missing AndroidManifest.xml entry inside package.',
    };
  }
  return { ok: true };
}

export function saveUploadedApkBuffer(buffer: Buffer): ApkDistributionStatus {
  const check = validateApkBuffer(buffer);
  if (!check.ok) {
    throw new Error(check.error);
  }
  const targetPath = getUploadedApkFilePath();
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const tmpPath = `${targetPath}.${crypto.randomUUID()}.tmp`;
  try {
    fs.writeFileSync(tmpPath, buffer);
    fs.renameSync(tmpPath, targetPath);
    localApkValidationCache.delete(targetPath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // Ignore temp cleanup errors
    }
    throw err;
  }
  return getApkDistributionStatus();
}

export function removeUploadedApkFile(): ApkDistributionStatus {
  const targetPath = getUploadedApkFilePath();
  if (fs.existsSync(targetPath)) {
    fs.unlinkSync(targetPath);
  }
  localApkValidationCache.delete(targetPath);
  return getApkDistributionStatus();
}
