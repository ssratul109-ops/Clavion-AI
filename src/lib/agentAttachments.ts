import type { AttachmentMeta, AttachmentPayload } from '../types/clavion';

export const AGENT_MAX_ATTACHMENTS = 50;
export const AGENT_MAX_BINARY_BYTES = 6 * 1024 * 1024; // 6 MB per raw image / PDF / audio
export const AGENT_MAX_TEXT_BYTES = 250 * 1024; // 250 KB per code / text file
export const AGENT_MAX_TOTAL_BYTES = 200 * 1024 * 1024; // 200 MB total raw batch guard

export const AGENT_FILE_ACCEPT =
  'image/*,.pdf,.txt,.md,.csv,.json,.html,.htm,.css,.js,.mjs,.cjs,.ts,.tsx,.jsx,.py,.sql,.xml,.svg,.yaml,.yml,.env,.sh,.java,.c,.cpp,.go,.rs,.php,audio/*';

const TEXT_EXTENSIONS = new Set([
  'txt',
  'md',
  'markdown',
  'csv',
  'tsv',
  'json',
  'html',
  'htm',
  'css',
  'scss',
  'sass',
  'js',
  'mjs',
  'cjs',
  'ts',
  'tsx',
  'jsx',
  'py',
  'sql',
  'xml',
  'svg',
  'yaml',
  'yml',
  'toml',
  'ini',
  'sh',
  'bash',
  'zsh',
  'java',
  'kt',
  'c',
  'h',
  'cpp',
  'hpp',
  'cs',
  'go',
  'rs',
  'rb',
  'php',
  'swift',
  'dart',
  'r',
  'log',
]);

function getExtension(filename: string): string {
  const idx = filename.lastIndexOf('.');
  return idx >= 0 ? filename.slice(idx + 1).toLowerCase() : '';
}

export function sanitizeStudioAssetPath(rawName: string, usedPaths?: Set<string>): string {
  const baseRaw = rawName.split(/[\\/]/).pop() || 'asset.jpg';
  const dotIdx = baseRaw.lastIndexOf('.');
  const rawStem = (dotIdx > 0 ? baseRaw.slice(0, dotIdx) : baseRaw)
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64) || 'image';
  const rawExt = (dotIdx > 0 ? baseRaw.slice(dotIdx + 1) : 'jpg')
    .replace(/[^a-zA-Z0-9]+/g, '')
    .toLowerCase()
    .slice(0, 8) || 'jpg';

  let candidate = `assets/${rawStem}.${rawExt}`;
  if (usedPaths) {
    let counter = 2;
    while (usedPaths.has(candidate.toLowerCase())) {
      candidate = `assets/${rawStem}_${counter}.${rawExt}`;
      counter += 1;
    }
    usedPaths.add(candidate.toLowerCase());
  }
  return candidate;
}

function isTextFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  if (mime.startsWith('text/')) return true;
  if (
    mime === 'application/json' ||
    mime === 'application/xml' ||
    mime === 'application/javascript' ||
    mime === 'application/x-javascript' ||
    mime === 'application/typescript' ||
    mime === 'image/svg+xml'
  ) {
    return true;
  }
  return TEXT_EXTENSIONS.has(getExtension(file.name));
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function readAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsText(file);
  });
}

/**
 * Downscales large raster images cleanly in-browser so attaching 10–50 high-res photos
 * stays crisp for storefront previews while remaining well under proxy & API payload limits.
 */
async function optimizeRasterImageDataUrl(
  dataUrl: string,
  mime: string,
  rawSizeBytes: number,
  batchSize: number,
): Promise<{ dataUrl: string; mimeType: string; size: number }> {
  if (
    typeof document === 'undefined' ||
    typeof Image === 'undefined' ||
    mime === 'image/gif' ||
    mime === 'image/svg+xml'
  ) {
    return { dataUrl, mimeType: mime, size: rawSizeBytes };
  }

  const sizeThreshold = batchSize > 12 ? 90 * 1024 : 220 * 1024;
  if (rawSizeBytes <= sizeThreshold) {
    return { dataUrl, mimeType: mime, size: rawSizeBytes };
  }

  const maxDim = batchSize > 20 ? 720 : batchSize > 8 ? 900 : 1200;
  const quality = batchSize > 20 ? 0.78 : 0.84;

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = dataUrl;
    });

    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!w || !h) return { dataUrl, mimeType: mime, size: rawSizeBytes };

    const scale = Math.min(1, maxDim / Math.max(w, h));
    const targetW = Math.max(1, Math.round(w * scale));
    const targetH = Math.max(1, Math.round(h * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { dataUrl, mimeType: mime, size: rawSizeBytes };

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const outMime = 'image/jpeg';
    const compressedUrl = canvas.toDataURL(outMime, quality);
    const commaIdx = compressedUrl.indexOf(',');
    const approxBytes = commaIdx >= 0 ? Math.round(((compressedUrl.length - commaIdx - 1) * 3) / 4) : rawSizeBytes;

    if (compressedUrl && approxBytes > 0 && approxBytes < rawSizeBytes) {
      return { dataUrl: compressedUrl, mimeType: outMime, size: approxBytes };
    }
  } catch {
    // Keep original image on decode/canvas fallback
  }

  return { dataUrl, mimeType: mime, size: rawSizeBytes };
}

export function formatAttachmentSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 1024) return `${Math.max(0, Math.round(bytes))} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function toAttachmentMetaList(items: AttachmentPayload[]): AttachmentMeta[] {
  const keepThumbnails = items.length <= 6;
  return items.map(({ name, mimeType, size, previewUrl }) => ({
    name,
    mimeType,
    size,
    // Keep only small inline thumbnails in localStorage on small batches so large 50-file turns never hit storage quota
    previewUrl: keepThumbnails && previewUrl && previewUrl.length < 12_000 ? previewUrl : undefined,
  }));
}

export async function readAgentFiles(
  fileList: File[] | FileList,
  currentCount: number,
  currentTotalBytes = 0,
): Promise<{ added: AttachmentPayload[]; errors: string[] }> {
  const files = Array.from(fileList);
  const remaining = Math.max(0, AGENT_MAX_ATTACHMENTS - currentCount);
  const added: AttachmentPayload[] = [];
  const errors: string[] = [];
  let runningBytes = Math.max(0, currentTotalBytes);

  if (remaining === 0) {
    return {
      added,
      errors: [`Maximum ${AGENT_MAX_ATTACHMENTS} files can be attached per message.`],
    };
  }

  const batchSlice = files.slice(0, remaining);
  const totalExpected = currentCount + batchSlice.length;

  for (const file of batchSlice) {
    const safeName = (file.name || 'attachment').replace(/[\r\n\t]+/g, ' ').slice(0, 120);
    const mime = (file.type || 'application/octet-stream').toLowerCase();

    if (runningBytes + file.size > AGENT_MAX_TOTAL_BYTES) {
      errors.push(`Total attachment batch size exceeds 200 MB limit (stopped at ${safeName}).`);
      break;
    }

    try {
      if (isTextFile(file)) {
        if (file.size > AGENT_MAX_TEXT_BYTES) {
          errors.push(`${safeName} is larger than 250 KB for text/code files.`);
          continue;
        }
        const textContent = await readAsText(file);
        runningBytes += file.size;
        added.push({
          name: safeName,
          mimeType: mime === 'application/octet-stream' ? 'text/plain' : mime,
          size: file.size,
          textContent: textContent.slice(0, AGENT_MAX_TEXT_BYTES),
        });
      } else if (mime.startsWith('image/') || mime === 'application/pdf' || mime.startsWith('audio/')) {
        if (file.size > AGENT_MAX_BINARY_BYTES) {
          errors.push(`${safeName} exceeds the 6 MB attachment limit.`);
          continue;
        }
        const rawDataUrl = await readAsDataUrl(file);
        const optimized = mime.startsWith('image/')
          ? await optimizeRasterImageDataUrl(rawDataUrl, mime, file.size, totalExpected)
          : { dataUrl: rawDataUrl, mimeType: mime, size: file.size };

        const commaIdx = optimized.dataUrl.indexOf(',');
        const dataBase64 = commaIdx >= 0 ? optimized.dataUrl.slice(commaIdx + 1) : '';
        if (!dataBase64) {
          errors.push(`Could not encode ${safeName}.`);
          continue;
        }
        runningBytes += optimized.size;
        added.push({
          name: safeName,
          mimeType: optimized.mimeType,
          size: optimized.size,
          dataBase64,
          previewUrl: optimized.mimeType.startsWith('image/') ? optimized.dataUrl : undefined,
        });
      } else {
        errors.push(`${safeName} is not a supported file type (use images, PDF, audio, or code/text files).`);
      }
    } catch {
      errors.push(`Failed to read ${safeName}.`);
    }
  }

  if (files.length > remaining) {
    errors.push(`Only the first ${remaining} file${remaining === 1 ? '' : 's'} were added (limit ${AGENT_MAX_ATTACHMENTS}).`);
  }

  return { added, errors };
}
