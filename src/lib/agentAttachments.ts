import type { AttachmentMeta, AttachmentPayload } from '../types/clavion';

export const AGENT_MAX_ATTACHMENTS = 50;
export const AGENT_MAX_BINARY_BYTES = 6 * 1024 * 1024; // 6 MB per image / PDF / audio
export const AGENT_MAX_TEXT_BYTES = 250 * 1024; // 250 KB per code / text file
export const AGENT_MAX_TOTAL_BYTES = 200 * 1024 * 1024; // 200 MB total batch guard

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

export function formatAttachmentSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 1024) return `${Math.max(0, Math.round(bytes))} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function toAttachmentMetaList(items: AttachmentPayload[]): AttachmentMeta[] {
  const keepThumbnails = items.length <= 12;
  return items.map(({ name, mimeType, size, previewUrl }) => ({
    name,
    mimeType,
    size,
    // Keep only tiny inline thumbnails out of localStorage; skip thumbnails on large batches to protect storage quota
    previewUrl: keepThumbnails && previewUrl && previewUrl.length < 16_000 ? previewUrl : undefined,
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

  for (const file of files.slice(0, remaining)) {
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
        const dataUrl = await readAsDataUrl(file);
        const commaIdx = dataUrl.indexOf(',');
        const dataBase64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
        if (!dataBase64) {
          errors.push(`Could not encode ${safeName}.`);
          continue;
        }
        runningBytes += file.size;
        added.push({
          name: safeName,
          mimeType: mime,
          size: file.size,
          dataBase64,
          previewUrl: mime.startsWith('image/') ? dataUrl : undefined,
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
