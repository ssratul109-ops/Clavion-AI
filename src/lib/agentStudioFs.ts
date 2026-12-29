import JSZip from 'jszip';
import { buildHtmlPreviewDoc } from '../components/CodeSandbox';
import type { AttachmentMeta } from '../types/clavion';

export interface StudioFile {
  path: string;
  content: string;
  updatedAtMs: number;
}

export type StudioStepStatus = 'pending' | 'in_progress' | 'done' | 'failed';

export interface StudioPlanStep {
  title: string;
  status: StudioStepStatus;
}

export interface StudioToolTrace {
  id: string;
  name: string;
  summary: string;
  filePath?: string;
  status: 'running' | 'done' | 'error';
}

export interface StudioCitation {
  title: string;
  url: string;
}

export interface StudioMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  attachments?: AttachmentMeta[];
  plan?: StudioPlanStep[];
  toolCalls?: StudioToolTrace[];
  citations?: StudioCitation[];
  error?: string;
  createdAtMs: number;
}

export interface StudioProject {
  id: string;
  name: string;
  files: StudioFile[];
  messages: StudioMessage[];
  updatedAtMs: number;
}

export interface StudioConsoleEntry {
  id: string;
  level: 'log' | 'warn' | 'error' | 'audit';
  message: string;
  timestampMs: number;
}

export const STUDIO_STORAGE_KEY = 'clavion_agent_studio_projects_v1';
export const STUDIO_MAX_FILES = 40;
export const STUDIO_MAX_FILE_BYTES = 200_000;

export function normalizeStudioPath(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  let cleaned = raw.trim().replace(/\\/g, '/').replace(/^\.?\//, '');
  if (!cleaned || cleaned.includes('\0') || cleaned.length > 140) return null;
  const parts = cleaned.split('/').filter(Boolean);
  if (parts.length === 0 || parts.length > 5) return null;
  for (const part of parts) {
    if (part === '.' || part === '..' || part.startsWith('.')) return null;
    if (!/^[a-zA-Z0-9._-]+$/.test(part)) return null;
  }
  return parts.join('/');
}

export function getFileExtension(path: string): string {
  const idx = path.lastIndexOf('.');
  return idx >= 0 ? path.slice(idx + 1).toLowerCase() : '';
}

export function getHighlightLanguage(path: string): string {
  const ext = getFileExtension(path);
  if (ext === 'html' || ext === 'htm' || ext === 'svg') return 'xml';
  if (ext === 'css') return 'css';
  if (ext === 'js' || ext === 'mjs' || ext === 'cjs') return 'javascript';
  if (ext === 'ts' || ext === 'tsx') return 'typescript';
  if (ext === 'jsx') return 'javascript';
  if (ext === 'json') return 'json';
  if (ext === 'md') return 'markdown';
  if (ext === 'py') return 'python';
  if (ext === 'sql') return 'sql';
  return 'plaintext';
}

export function createEmptyProject(name = 'Untitled Project'): StudioProject {
  return {
    id: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name,
    files: [],
    messages: [],
    updatedAtMs: Date.now(),
  };
}

export function upsertStudioFile(
  files: StudioFile[],
  rawPath: string,
  content: string,
): { files: StudioFile[]; path: string } | null {
  const path = normalizeStudioPath(rawPath);
  if (!path) return null;
  const trimmedContent = content.length > STUDIO_MAX_FILE_BYTES ? content.slice(0, STUDIO_MAX_FILE_BYTES) : content;
  const now = Date.now();
  const idx = files.findIndex((f) => f.path === path);
  if (idx >= 0) {
    const next = [...files];
    next[idx] = { path, content: trimmedContent, updatedAtMs: now };
    return { files: next, path };
  }
  if (files.length >= STUDIO_MAX_FILES) return null;
  return {
    files: [...files, { path, content: trimmedContent, updatedAtMs: now }].sort((a, b) =>
      a.path.localeCompare(b.path),
    ),
    path,
  };
}

export function deleteStudioFile(files: StudioFile[], rawPath: string): StudioFile[] {
  const path = normalizeStudioPath(rawPath);
  if (!path) return files;
  return files.filter((f) => f.path !== path);
}

/**
 * Compiles a multi-file virtual web project into a single sandboxed HTML document
 * so CSS stylesheets and JS modules linked from index.html run live inside the preview iframe.
 */
export function composePreviewHtml(files: StudioFile[], previewId: string): string {
  const htmlFile =
    files.find((f) => f.path === 'index.html') ||
    files.find((f) => getFileExtension(f.path) === 'html') ||
    files.find((f) => getFileExtension(f.path) === 'htm');

  if (!htmlFile) {
    const svgFile = files.find((f) => getFileExtension(f.path) === 'svg');
    if (svgFile) {
      return buildHtmlPreviewDoc(svgFile.content, true, previewId);
    }
    const cssOnly = files.filter((f) => getFileExtension(f.path) === 'css');
    const jsOnly = files.filter((f) => ['js', 'mjs'].includes(getFileExtension(f.path)));
    if (jsOnly.length === 0 && cssOnly.length === 0) {
      return '';
    }
    const synthetic = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${cssOnly
      .map((f) => f.content)
      .join('\n')}</style></head><body><div id="app"></div><script>${jsOnly
      .map((f) => f.content)
      .join('\n')}</script></body></html>`;
    return buildHtmlPreviewDoc(synthetic, false, previewId);
  }

  let html = htmlFile.content;
  const fileMap = new Map<string, string>();
  for (const f of files) {
    fileMap.set(f.path, f.content);
  }

  const inlinedPaths = new Set<string>([htmlFile.path]);

  const resolveLocalAssetKey = (rawRef: string): string | null => {
    const cleanRef = rawRef.trim().split(/[?#]/)[0];
    return normalizeStudioPath(cleanRef);
  };

  const deferredScripts: string[] = [];

  // Inline local <link rel="stylesheet" href="..."> references
  html = html.replace(
    /<link\b[^>]*rel=["']?stylesheet["']?[^>]*href=["']([^"']+)["'][^>]*\/?>/gi,
    (fullMatch, href: string) => {
      if (/^(?:https?:|data:|\/\/)/i.test(href)) return fullMatch;
      const key = resolveLocalAssetKey(href);
      if (key && fileMap.has(key)) {
        inlinedPaths.add(key);
        const safeCss = (fileMap.get(key) || '').replace(/<\/style/gi, '<\\/style');
        return `<style data-studio-file="${key}">\n${safeCss}\n</style>`;
      }
      return key ? `<!-- pending local stylesheet: ${key} -->` : fullMatch;
    },
  );
  html = html.replace(
    /<link\b[^>]*href=["']([^"']+)["'][^>]*rel=["']?stylesheet["']?[^>]*\/?>/gi,
    (fullMatch, href: string) => {
      if (/^(?:https?:|data:|\/\/)/i.test(href)) return fullMatch;
      const key = resolveLocalAssetKey(href);
      if (key && fileMap.has(key)) {
        inlinedPaths.add(key);
        const safeCss = (fileMap.get(key) || '').replace(/<\/style/gi, '<\\/style');
        return `<style data-studio-file="${key}">\n${safeCss}\n</style>`;
      }
      return key ? `<!-- pending local stylesheet: ${key} -->` : fullMatch;
    },
  );

  // Inline local <script src="..."></script> references (moving defer scripts to end of body so DOM elements exist)
  html = html.replace(
    /<script\b([^>]*)src=["']([^"']+)["']([^>]*)>\s*<\/script>/gi,
    (fullMatch, before: string, src: string, after: string) => {
      if (/^(?:https?:|data:|\/\/)/i.test(src)) return fullMatch;
      const key = resolveLocalAssetKey(src);
      if (key && fileMap.has(key)) {
        inlinedPaths.add(key);
        const attrs = `${before} ${after}`;
        const typeAttr = /type=["']module["']/i.test(attrs) ? ' type="module"' : '';
        const isDeferred = /\bdefer\b/i.test(attrs) && !typeAttr;
        const safeJs = (fileMap.get(key) || '').replace(/<\/script/gi, '<\\/script');
        const tag = `<script${typeAttr} data-studio-file="${key}">\n${safeJs}\n</script>`;
        if (isDeferred) {
          deferredScripts.push(tag);
          return '';
        }
        return tag;
      }
      return key ? `<!-- pending local script: ${key} -->` : fullMatch;
    },
  );

  // Inject console capture bridge + safe in-memory storage shim so sandboxed apps using localStorage never throw SecurityError
  const consoleBridge = `<script>(function(){try{window.localStorage.length;}catch(_){function mkStore(){var d=Object.create(null);return{getItem:function(k){return Object.prototype.hasOwnProperty.call(d,k)?d[k]:null;},setItem:function(k,v){d[String(k)]=String(v);},removeItem:function(k){delete d[String(k)];},clear:function(){d=Object.create(null);},key:function(i){return Object.keys(d)[i]||null;},get length(){return Object.keys(d).length;}};}try{Object.defineProperty(window,'localStorage',{value:mkStore(),configurable:true});}catch(__){}try{Object.defineProperty(window,'sessionStorage',{value:mkStore(),configurable:true});}catch(__){}}var pid=${JSON.stringify(
    previewId,
  ).replace(
    /</g,
    '\\u003c',
  )};function fmt(v){if(typeof v==='string')return v;try{return JSON.stringify(v);}catch(_){return String(v);}}['log','warn','error'].forEach(function(lvl){var orig=console[lvl];console[lvl]=function(){try{var msg=Array.prototype.slice.call(arguments).map(fmt).join(' ').slice(0,800);parent.postMessage({source:'clavion-studio-console',previewId:pid,level:lvl,message:msg},'*');}catch(_){}if(orig)return orig.apply(console,arguments);};});})();</script>`;

  // Append any orphan .css files not explicitly referenced so nothing is lost
  const extraCss = files
    .filter((f) => !inlinedPaths.has(f.path) && getFileExtension(f.path) === 'css')
    .map((f) => `<style data-studio-file="${f.path}">\n${f.content.replace(/<\/style/gi, '<\\/style')}\n</style>`)
    .join('\n');

  if (extraCss) {
    if (/<\/head>/i.test(html)) {
      html = html.replace(/<\/head>/i, `${extraCss}\n</head>`);
    } else {
      html = `${extraCss}\n${html}`;
    }
  }

  // Append deferred scripts + any orphan .js files before </body>
  const extraJs = files
    .filter((f) => !inlinedPaths.has(f.path) && ['js', 'mjs'].includes(getFileExtension(f.path)))
    .map((f) => `<script data-studio-file="${f.path}">\n${f.content.replace(/<\/script/gi, '<\\/script')}\n</script>`);
  const bodyTailScripts = [...deferredScripts, ...extraJs].join('\n');
  if (bodyTailScripts) {
    if (/<\/body>/i.test(html)) {
      html = html.replace(/<\/body>/i, `${bodyTailScripts}\n</body>`);
    } else {
      html = `${html}\n${bodyTailScripts}`;
    }
  }

  // Low-specificity layout & hidden-state safety net (app styles override freely except [hidden]/.hidden)
  const safeBaselineGuard = `<style data-clavion-guard>*,*::before,*::after{box-sizing:border-box;}html,body{margin:0;max-width:100%;overflow-x:hidden;}img{max-width:100%;height:auto;}[hidden],.hidden{display:none!important;}header svg:not([width]):not([height]),nav svg:not([width]):not([height]),button svg:not([width]):not([height]){width:1.15em;height:1.15em;flex-shrink:0;vertical-align:middle;}</style>`;
  const withConsole = /<head[^>]*>/i.test(html)
    ? html.replace(/<head([^>]*)>/i, (_m, attrs: string) => `<head${attrs}>${consoleBridge}${safeBaselineGuard}`)
    : `${consoleBridge}${safeBaselineGuard}${html}`;

  return buildHtmlPreviewDoc(withConsole, false, previewId);
}

export async function exportProjectAsZip(project: StudioProject): Promise<void> {
  const zip = new JSZip();
  for (const file of project.files) {
    zip.file(file.path, file.content);
  }
  if (!project.files.some((f) => f.path.toLowerCase() === 'readme.md')) {
    zip.file(
      'README.md',
      `# ${project.name}\n\nGenerated with Clavion Agent Studio.\nOpen \`index.html\` in your browser or deploy to any static host.\n`,
    );
  }
  const blob = await zip.generateAsync({ type: 'blob' });
  const slug =
    project.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'clavion-project';
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug}.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}

export function loadStudioProjects(): StudioProject[] {
  if (typeof window === 'undefined') return [createEmptyProject('My First Project')];
  try {
    const raw = window.localStorage.getItem(STUDIO_STORAGE_KEY);
    if (!raw) return [createEmptyProject('My First Project')];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [createEmptyProject('My First Project')];
    }
    const sanitized: StudioProject[] = [];
    for (const item of parsed.slice(0, 12)) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Partial<StudioProject>;
      if (typeof obj.id !== 'string' || typeof obj.name !== 'string') continue;
      const files: StudioFile[] = Array.isArray(obj.files)
        ? obj.files
            .filter(
              (f): f is StudioFile =>
                Boolean(f && typeof f.path === 'string' && typeof f.content === 'string'),
            )
            .slice(0, STUDIO_MAX_FILES)
            .map((f) => ({
              path: normalizeStudioPath(f.path) || f.path,
              content: f.content.slice(0, STUDIO_MAX_FILE_BYTES),
              updatedAtMs: typeof f.updatedAtMs === 'number' ? f.updatedAtMs : Date.now(),
            }))
        : [];
      const messages: StudioMessage[] = Array.isArray(obj.messages)
        ? obj.messages
            .filter(
              (m): m is StudioMessage =>
                Boolean(m && (m.role === 'user' || m.role === 'assistant') && typeof m.id === 'string'),
            )
            .slice(-40)
            .map((m) => ({
              ...m,
              content: typeof m.content === 'string' ? m.content.slice(0, 16_000) : '',
            }))
        : [];
      sanitized.push({
        id: obj.id,
        name: obj.name.slice(0, 80),
        files,
        messages,
        updatedAtMs: typeof obj.updatedAtMs === 'number' ? obj.updatedAtMs : Date.now(),
      });
    }
    return sanitized.length > 0 ? sanitized : [createEmptyProject('My First Project')];
  } catch {
    return [createEmptyProject('My First Project')];
  }
}

export function saveStudioProjects(projects: StudioProject[]): void {
  if (typeof window === 'undefined') return;
  try {
    const trimmed = projects.slice(0, 12).map((p) => ({
      ...p,
      files: p.files.slice(0, STUDIO_MAX_FILES),
      messages: p.messages.slice(-30),
    }));
    window.localStorage.setItem(STUDIO_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
}

export function buildStandaloneExportHtml(files: StudioFile[], title: string): string {
  const html = composePreviewHtml(files, 'export');
  if (html) return html;
  return `<!doctype html><html><head><meta charset="utf-8"><title>${title.replace(
    /</g,
    '&lt;',
  )}</title></head><body></body></html>`;
}
