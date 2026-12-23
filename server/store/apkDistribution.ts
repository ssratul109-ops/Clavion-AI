import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { getClavionDbPath, listSystemConfiguration } from './biStore.ts';

export type ApkDistributionSource = 'uploaded' | 'bundled' | 'external_url' | 'none';

export interface TwaAssetLinkStatement {
  relation: string[];
  target: {
    namespace: 'android_app';
    package_name: string;
    sha256_cert_fingerprints: string[];
  };
}

export interface TwaVerificationSummary {
  verified: boolean;
  source: 'custom_json' | 'config_or_env' | 'apk_auto' | 'unconfigured';
  packageNames: string[];
  fingerprints: string[];
  statements: TwaAssetLinkStatement[];
}

export interface ApkSigningInspection {
  packageName: string | null;
  sha256Fingerprints: string[];
}

export interface ApkDistributionStatus {
  available: boolean;
  source: ApkDistributionSource;
  downloadUrl: string | null;
  externalUrl: string | null;
  fileName: string;
  fileSizeBytes: number | null;
  updatedAt: string | null;
  twaVerified?: boolean;
}

const PUBLIC_APK_DOWNLOAD_PATH = '/downloads/clavion-ai.apk';
const MAX_APK_BYTES = 150 * 1024 * 1024;
const MIN_APK_BYTES = 64 * 1024;
const ANDROID_MANIFEST_SIGNATURE = Buffer.from('AndroidManifest.xml', 'utf8');
const PLACEHOLDER_SHA256 = 'REPLACE_WITH_YOUR_PLAY_OR_KEYSTORE_SHA256_FINGERPRINT';
const PACKAGE_NAME_RE = /^[a-zA-Z][a-zA-Z0-9_]*(?:\.[a-zA-Z][a-zA-Z0-9_]*)+$/;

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

export function normalizeSha256Fingerprint(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || /REPLACE_WITH_/i.test(trimmed)) return null;
  const hex = trimmed.replace(/[^0-9a-fA-F]/g, '').toUpperCase();
  if (hex.length !== 64) return null;
  return hex.match(/.{2}/g)?.join(':') || null;
}

export function parseSha256FingerprintList(raw: string): string[] {
  if (!raw || !raw.trim()) return [];
  // Split on commas, whitespace, semicolons, or newlines unless inside colon pairs
  const tokens = raw
    .split(/[\s,;]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  const out = new Set<string>();
  for (const tok of tokens) {
    const norm = normalizeSha256Fingerprint(tok);
    if (norm) out.add(norm);
  }
  // Also attempt whole string if user pasted space-separated hex pairs e.g. "AA BB CC ..."
  if (out.size === 0) {
    const whole = normalizeSha256Fingerprint(raw);
    if (whole) out.add(whole);
  }
  return Array.from(out);
}

export function parsePackageNameList(raw: string): string[] {
  if (!raw || !raw.trim()) return [];
  const out = new Set<string>();
  for (const seg of raw.split(/[\s,;]+/)) {
    const cleaned = seg.trim();
    if (PACKAGE_NAME_RE.test(cleaned)) out.add(cleaned);
  }
  return Array.from(out);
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

function readZipEntriesFromBuffer(
  buffer: Buffer,
  filterFn: (name: string) => boolean,
): { centralDirOffset: number; entries: Map<string, Buffer> } {
  const entries = new Map<string, Buffer>();
  let eocdOffset = -1;
  const minOffset = Math.max(0, buffer.length - 65558);
  for (let i = buffer.length - 22; i >= minOffset; i -= 1) {
    if (
      buffer[i] === 0x50 &&
      buffer[i + 1] === 0x4b &&
      buffer[i + 2] === 0x05 &&
      buffer[i + 3] === 0x06
    ) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    return { centralDirOffset: -1, entries };
  }

  const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
  const centralDirOffset = buffer.readUInt32LE(eocdOffset + 16);
  if (centralDirOffset <= 0 || centralDirOffset >= buffer.length) {
    return { centralDirOffset: -1, entries };
  }

  let ptr = centralDirOffset;
  for (let idx = 0; idx < totalEntries && ptr + 46 <= eocdOffset; idx += 1) {
    if (buffer.readUInt32LE(ptr) !== 0x02014b50) break;
    const method = buffer.readUInt16LE(ptr + 10);
    const compressedSize = buffer.readUInt32LE(ptr + 20);
    const nameLen = buffer.readUInt16LE(ptr + 28);
    const extraLen = buffer.readUInt16LE(ptr + 30);
    const commentLen = buffer.readUInt16LE(ptr + 32);
    const localHeaderOffset = buffer.readUInt32LE(ptr + 42);
    const nameStart = ptr + 46;
    const entryName = buffer.slice(nameStart, nameStart + nameLen).toString('utf8');
    ptr = nameStart + nameLen + extraLen + commentLen;

    if (!filterFn(entryName)) continue;
    if (localHeaderOffset + 30 > buffer.length) continue;
    if (buffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) continue;

    const localNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataStart < 0 || dataEnd > buffer.length || dataEnd < dataStart) continue;

    const rawSlice = buffer.subarray(dataStart, dataEnd);
    try {
      if (method === 0) {
        entries.set(entryName, Buffer.from(rawSlice));
      } else if (method === 8) {
        entries.set(entryName, zlib.inflateRawSync(rawSlice));
      }
    } catch {
      // Ignore corrupt zip entry
    }
  }

  return { centralDirOffset, entries };
}

function readAsn1SequenceLength(buf: Buffer, pos: number): number | null {
  if (pos + 2 > buf.length || buf[pos] !== 0x30) return null;
  const firstLen = buf[pos + 1];
  if (firstLen < 0x80) {
    return 2 + firstLen;
  }
  const lenBytes = firstLen & 0x7f;
  if (lenBytes === 0 || lenBytes > 4 || pos + 2 + lenBytes > buf.length) return null;
  let bodyLen = 0;
  for (let i = 0; i < lenBytes; i += 1) {
    bodyLen = (bodyLen << 8) | buf[pos + 2 + i];
  }
  if (bodyLen <= 0) return null;
  return 2 + lenBytes + bodyLen;
}

function extractX509Sha256FromDerBlob(blob: Buffer): string[] {
  const found = new Set<string>();
  for (let pos = 0; pos + 16 < blob.length; pos += 1) {
    if (blob[pos] !== 0x30) continue;
    const totalLen = readAsn1SequenceLength(blob, pos);
    if (!totalLen || totalLen < 160 || pos + totalLen > blob.length) continue;
    try {
      const cert = new crypto.X509Certificate(blob.subarray(pos, pos + totalLen));
      const norm = normalizeSha256Fingerprint(cert.fingerprint256);
      if (norm) {
        found.add(norm);
        pos += totalLen - 1;
      }
    } catch {
      // Outer PKCS#7 / container SEQUENCE fails X.509 parsing; inner cert sequences succeed
    }
  }
  return Array.from(found);
}

function extractPackageNameFromAxml(axml: Buffer): string | null {
  if (axml.length < 16 || axml.readUInt16LE(0) !== 0x0003) return null;
  const stringPoolOffset = 8;
  if (axml.readUInt16LE(stringPoolOffset) !== 0x0001) return null;

  const poolHeaderSize = axml.readUInt16LE(stringPoolOffset + 2);
  const poolChunkSize = axml.readUInt32LE(stringPoolOffset + 4);
  const stringCount = axml.readUInt32LE(stringPoolOffset + 8);
  const poolFlags = axml.readUInt32LE(stringPoolOffset + 16);
  const stringsStart = stringPoolOffset + axml.readUInt32LE(stringPoolOffset + 20);
  const isUtf8 = (poolFlags & (1 << 8)) !== 0;

  if (stringCount === 0 || stringCount > 50000 || stringsStart >= axml.length) return null;
  const offsetsBase = stringPoolOffset + poolHeaderSize;
  const strings: string[] = [];

  for (let i = 0; i < stringCount; i += 1) {
    const offPos = offsetsBase + i * 4;
    if (offPos + 4 > axml.length) break;
    const rel = axml.readUInt32LE(offPos);
    let strPos = stringsStart + rel;
    if (strPos >= axml.length) {
      strings.push('');
      continue;
    }

    if (isUtf8) {
      // Skip UTF-16 char length (1 or 2 bytes) and UTF-8 byte length (1 or 2 bytes)
      const u16First = axml[strPos];
      strPos += (u16First & 0x80) !== 0 ? 2 : 1;
      if (strPos >= axml.length) {
        strings.push('');
        continue;
      }
      let u8Len = axml[strPos];
      if ((u8Len & 0x80) !== 0 && strPos + 1 < axml.length) {
        u8Len = ((u8Len & 0x7f) << 8) | axml[strPos + 1];
        strPos += 2;
      } else {
        strPos += 1;
      }
      const end = Math.min(axml.length, strPos + u8Len);
      strings.push(axml.subarray(strPos, end).toString('utf8'));
    } else {
      if (strPos + 2 > axml.length) {
        strings.push('');
        continue;
      }
      let charLen = axml.readUInt16LE(strPos);
      if ((charLen & 0x8000) !== 0 && strPos + 4 <= axml.length) {
        charLen = ((charLen & 0x7fff) << 16) | axml.readUInt16LE(strPos + 2);
        strPos += 4;
      } else {
        strPos += 2;
      }
      const end = Math.min(axml.length, strPos + charLen * 2);
      strings.push(axml.subarray(strPos, end).toString('utf16le'));
    }
  }

  let chunkPtr = stringPoolOffset + poolChunkSize;
  while (chunkPtr + 8 <= axml.length) {
    const chunkType = axml.readUInt16LE(chunkPtr);
    const chunkSize = axml.readUInt32LE(chunkPtr + 4);
    if (chunkSize < 8 || chunkPtr + chunkSize > axml.length) break;

    if (chunkType === 0x0102 && chunkPtr + 36 <= axml.length) {
      const elemNameIdx = axml.readInt32LE(chunkPtr + 20);
      const attrSize = axml.readUInt16LE(chunkPtr + 26) || 20;
      const attrCount = axml.readUInt16LE(chunkPtr + 28);
      if (strings[elemNameIdx] === 'manifest') {
        const attrsStart = chunkPtr + 36;
        for (let a = 0; a < attrCount; a += 1) {
          const attrPtr = attrsStart + a * attrSize;
          if (attrPtr + 20 > chunkPtr + chunkSize) break;
          const attrNameIdx = axml.readInt32LE(attrPtr + 4);
          const rawValIdx = axml.readInt32LE(attrPtr + 8);
          const dataValIdx = axml.readInt32LE(attrPtr + 16);
          if (strings[attrNameIdx] === 'package') {
            const candidate = strings[rawValIdx] || strings[dataValIdx] || '';
            if (PACKAGE_NAME_RE.test(candidate)) return candidate;
          }
        }
      }
    }
    chunkPtr += chunkSize;
  }

  return null;
}

/**
 * Pure-Node inspector that extracts the Android package_name and X.509 signing certificate
 * SHA-256 fingerprint(s) from any JAR-signed or APK-Sig-v2/v3 signed .apk archive.
 */
export function extractApkSigningInfo(buffer: Buffer): ApkSigningInspection {
  const { centralDirOffset, entries } = readZipEntriesFromBuffer(
    buffer,
    (name) =>
      name === 'AndroidManifest.xml' ||
      /^META-INF\/[^/]+\.(?:RSA|DSA|EC)$/i.test(name),
  );

  let packageName: string | null = null;
  const manifestBuf = entries.get('AndroidManifest.xml');
  if (manifestBuf) {
    packageName = extractPackageNameFromAxml(manifestBuf);
  }

  const sha256Set = new Set<string>();
  for (const [entryName, entryBuf] of entries.entries()) {
    if (entryName === 'AndroidManifest.xml') continue;
    for (const fp of extractX509Sha256FromDerBlob(entryBuf)) {
      sha256Set.add(fp);
    }
  }

  // Fallback / supplement: scan APK Signing Block v2/v3 ("APK Sig Block 42" right before CD)
  if (centralDirOffset > 32 && centralDirOffset <= buffer.length) {
    const magicStart = centralDirOffset - 16;
    if (
      buffer.subarray(magicStart, centralDirOffset).toString('ascii') === 'APK Sig Block 42' &&
      magicStart >= 8
    ) {
      const sizeTail = Number(buffer.readBigUInt64LE(magicStart - 8));
      const blockStart = centralDirOffset - sizeTail - 8;
      if (blockStart >= 0 && blockStart < magicStart - 8 && sizeTail < 8 * 1024 * 1024) {
        const sigBlock = buffer.subarray(blockStart, magicStart - 8);
        for (const fp of extractX509Sha256FromDerBlob(sigBlock)) {
          sha256Set.add(fp);
        }
      }
    }
  }

  return {
    packageName,
    sha256Fingerprints: Array.from(sha256Set),
  };
}

export function parseCustomAssetLinksJson(rawJson: string): TwaAssetLinkStatement[] | null {
  if (!rawJson || !rawJson.trim()) return null;
  try {
    const parsed = JSON.parse(rawJson) as unknown;
    if (!Array.isArray(parsed)) return null;
    const valid: TwaAssetLinkStatement[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as {
        relation?: unknown;
        target?: { namespace?: unknown; package_name?: unknown; sha256_cert_fingerprints?: unknown };
      };
      if (!obj.target || obj.target.namespace !== 'android_app') continue;
      const pkg = typeof obj.target.package_name === 'string' ? obj.target.package_name.trim() : '';
      if (!PACKAGE_NAME_RE.test(pkg)) continue;
      const fps = Array.isArray(obj.target.sha256_cert_fingerprints)
        ? obj.target.sha256_cert_fingerprints
            .filter((f): f is string => typeof f === 'string')
            .map((f) => normalizeSha256Fingerprint(f))
            .filter((f): f is string => Boolean(f))
        : [];
      if (fps.length === 0) continue;
      const relations =
        Array.isArray(obj.relation) && obj.relation.every((r) => typeof r === 'string') && obj.relation.length > 0
          ? obj.relation
          : ['delegate_permission/common.handle_all_urls'];
      valid.push({
        relation: relations,
        target: {
          namespace: 'android_app',
          package_name: pkg,
          sha256_cert_fingerprints: Array.from(new Set(fps)),
        },
      });
    }
    return valid.length > 0 ? valid : null;
  } catch {
    return null;
  }
}

export function resolveDigitalAssetLinksPayload(): TwaVerificationSummary {
  let dbCustomJson = '';
  let dbPkg = '';
  let dbSha = '';
  try {
    const cfg = listSystemConfiguration();
    dbCustomJson = cfg.find((c) => c.key === 'android_assetlinks_json')?.value?.trim() || '';
    dbPkg = cfg.find((c) => c.key === 'android_twa_package_name')?.value?.trim() || '';
    dbSha = cfg.find((c) => c.key === 'android_twa_sha256')?.value?.trim() || '';
  } catch {
    // DB not initialized in isolated unit test context
  }

  const customStatements = parseCustomAssetLinksJson(dbCustomJson);
  if (customStatements) {
    const pkgSet = new Set<string>();
    const fpSet = new Set<string>();
    for (const st of customStatements) {
      pkgSet.add(st.target.package_name);
      for (const fp of st.target.sha256_cert_fingerprints) fpSet.add(fp);
    }
    return {
      verified: true,
      source: 'custom_json',
      packageNames: Array.from(pkgSet),
      fingerprints: Array.from(fpSet),
      statements: customStatements,
    };
  }

  const envPkgList = parsePackageNameList(process.env.ANDROID_TWA_PACKAGE_NAME || '');
  const dbPkgList = parsePackageNameList(dbPkg);
  const envFpList = parseSha256FingerprintList(process.env.ANDROID_TWA_SHA256 || '');
  const dbFpList = parseSha256FingerprintList(dbSha);

  const packageSet = new Set<string>([...envPkgList, ...dbPkgList]);
  const fpSet = new Set<string>([...envFpList, ...dbFpList]);
  let source: TwaVerificationSummary['source'] =
    fpSet.size > 0 ? 'config_or_env' : 'unconfigured';

  const localApk = resolveLocalApkFilePath();
  if (localApk) {
    try {
      const info = extractApkSigningInfo(fs.readFileSync(localApk.filePath));
      if (info.packageName && PACKAGE_NAME_RE.test(info.packageName)) {
        packageSet.add(info.packageName);
      }
      if (info.sha256Fingerprints.length > 0) {
        for (const fp of info.sha256Fingerprints) fpSet.add(fp);
        if (source === 'unconfigured') source = 'apk_auto';
      }
    } catch {
      // Ignore APK parse error during assetlinks fallback
    }
  }

  if (fpSet.size === 0) {
    try {
      const staticAssetLinksPath = path.resolve(process.cwd(), 'public/.well-known/assetlinks.json');
      if (fs.existsSync(staticAssetLinksPath)) {
        const staticStatements = parseCustomAssetLinksJson(
          fs.readFileSync(staticAssetLinksPath, 'utf8'),
        );
        if (staticStatements) {
          const pkgSet = new Set<string>();
          const staticFpSet = new Set<string>();
          for (const st of staticStatements) {
            pkgSet.add(st.target.package_name);
            for (const fp of st.target.sha256_cert_fingerprints) staticFpSet.add(fp);
          }
          return {
            verified: true,
            source: 'custom_json',
            packageNames: Array.from(pkgSet),
            fingerprints: Array.from(staticFpSet),
            statements: staticStatements,
          };
        }
      }
    } catch {
      // Ignore static assetlinks read errors
    }
  }

  const packageNames = packageSet.size > 0 ? Array.from(packageSet) : ['ai.clavion.twa'];
  const fingerprints = Array.from(fpSet);
  const verified = fingerprints.length > 0;
  const statements: TwaAssetLinkStatement[] = packageNames.map((pkg) => ({
    relation: ['delegate_permission/common.handle_all_urls'],
    target: {
      namespace: 'android_app',
      package_name: pkg,
      sha256_cert_fingerprints: verified ? fingerprints : [PLACEHOLDER_SHA256],
    },
  }));

  return {
    verified,
    source,
    packageNames,
    fingerprints,
    statements,
  };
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
  const twa = resolveDigitalAssetLinksPayload();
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
      twaVerified: twa.verified,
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
      twaVerified: twa.verified,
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
    twaVerified: twa.verified,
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
