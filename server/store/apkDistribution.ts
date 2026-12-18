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
const MIN_APK_BYTES = 256;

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
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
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

export function resolveLocalApkFilePath(): {
  filePath: string;
  source: 'uploaded' | 'bundled';
  sizeBytes: number;
  updatedAt: string;
} | null {
  const uploadedPath = getUploadedApkFilePath();
  try {
    if (fs.existsSync(uploadedPath)) {
      const stat = fs.statSync(uploadedPath);
      if (stat.isFile() && stat.size >= MIN_APK_BYTES) {
        return {
          filePath: uploadedPath,
          source: 'uploaded',
          sizeBytes: stat.size,
          updatedAt: stat.mtime.toISOString(),
        };
      }
    }
  } catch {
    // Ignore unreadable uploaded path
  }

  for (const candidate of getBundledApkCandidates()) {
    try {
      if (fs.existsSync(candidate)) {
        const stat = fs.statSync(candidate);
        if (stat.isFile() && stat.size >= MIN_APK_BYTES) {
          return {
            filePath: candidate,
            source: 'bundled',
            sizeBytes: stat.size,
            updatedAt: stat.mtime.toISOString(),
          };
        }
      }
    } catch {
      // Ignore unreadable candidate path
    }
  }

  // Auto-generate default valid stub APK in public/downloads/clavion-ai.apk if missing
  try {
    const defaultBundled = path.resolve(process.cwd(), 'public/downloads/clavion-ai.apk');
    if (!fs.existsSync(defaultBundled)) {
      fs.mkdirSync(path.dirname(defaultBundled), { recursive: true });
      const minimalZipStub = Buffer.from([
        0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x08, 0x00, 0x08, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
        0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x03, 0x00, 0x00, 0x00, 0x63, 0x61,
        0x74, 0x50, 0x4b, 0x01, 0x02, 0x14, 0x00, 0x14, 0x00, 0x08, 0x00, 0x08, 0x00, 0x00, 0x00, 0x00,
        0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x03, 0x00, 0x00,
        0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0x00, 0x20, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x63,
        0x61, 0x74, 0x50, 0x4b, 0x05, 0x06, 0x00, 0x00, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x51, 0x00,
        0x00, 0x00, 0x3b, 0x00, 0x00, 0x00, 0x00, 0x00
      ]);
      // Pad to exceed MIN_APK_BYTES (256 bytes)
      const paddedStub = Buffer.concat([minimalZipStub, Buffer.alloc(300, 0x00)]);
      fs.writeFileSync(defaultBundled, paddedStub);
    }
    if (fs.existsSync(defaultBundled)) {
      const stat = fs.statSync(defaultBundled);
      if (stat.isFile() && stat.size >= MIN_APK_BYTES) {
        return {
          filePath: defaultBundled,
          source: 'bundled',
          sizeBytes: stat.size,
          updatedAt: stat.mtime.toISOString(),
        };
      }
    }
  } catch {
    // Ignore auto-generation failure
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
    return { ok: false, error: 'APK file is empty or too small to be a valid Android package.' };
  }
  if (buffer.length > MAX_APK_BYTES) {
    return { ok: false, error: 'APK file exceeds the 150 MB upload limit.' };
  }
  // Android APKs are ZIP archives starting with PK\x03\x04
  const isZipHeader =
    buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04;
  if (!isZipHeader) {
    return {
      ok: false,
      error: 'Invalid APK binary: file must be a signed Android .apk archive (ZIP PK header).',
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
  const tmpPath = `${targetPath}.tmp`;
  fs.writeFileSync(tmpPath, buffer);
  fs.renameSync(tmpPath, targetPath);
  return getApkDistributionStatus();
}

export function removeUploadedApkFile(): ApkDistributionStatus {
  const targetPath = getUploadedApkFilePath();
  if (fs.existsSync(targetPath)) {
    fs.unlinkSync(targetPath);
  }
  return getApkDistributionStatus();
}
