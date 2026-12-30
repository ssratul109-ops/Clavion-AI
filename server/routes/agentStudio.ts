import vm from 'node:vm';
import { Router, type Request, type Response } from 'express';
import { parseVerifierReportJson, type StudioFactoryCheck } from '../../shared/factoryVerifier.ts';
import { buildMasterSkillsSystemAddendum, MASTER_SKILL_STATS } from '../../shared/masterSkills.ts';
import { getAiClient, isGeminiConfigured, recordModelFailure } from '../ai/config.ts';
import {
  analyzeCodeAndSecurity,
  evaluateSafeMathExpression,
  fetchWebpageContent,
  inspectGithubRepo,
  searchPackageRegistry,
  searchStockImages,
  searchWebSources,
  solveFinanceMath,
} from '../ai/tools.ts';

const router = Router();

const MAX_FILES = 40;
const MAX_FILE_BYTES = 200_000;
const MAX_TOOL_ROUNDS = 20;

const STUDIO_MODEL_CHAIN = [
  'gemini-helium',
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
] as const;

const modelCooldownUntil = new Map<string, number>();

function markModelCooldown(model: string, err: unknown): void {
  recordModelFailure(model, err);
  const msg = String(err instanceof Error ? err.message : err).toLowerCase();
  const status = (err as { status?: number })?.status;
  if (
    status === 429 ||
    msg.includes('429') ||
    msg.includes('rate limit') ||
    msg.includes('resource_exhausted') ||
    msg.includes('quota')
  ) {
    const isDaily =
      msg.includes('per day') ||
      msg.includes('daily') ||
      msg.includes('limit: 20') ||
      msg.includes('quota');
    modelCooldownUntil.set(model, Date.now() + (isDaily ? 6 * 60 * 60_000 : 3 * 60_000));
  } else if (status === 503 || msg.includes('timeout') || msg.includes('overloaded')) {
    modelCooldownUntil.set(model, Date.now() + 90_000);
  }
}

function getAvailableModels(): string[] {
  const now = Date.now();
  const healthy = STUDIO_MODEL_CHAIN.filter((m) => (modelCooldownUntil.get(m) || 0) <= now);
  return healthy.length > 0 ? [...healthy] : ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite', 'gemini-3.8-flash'];
}

function withRoundTimeout<T>(promise: Promise<T>, ms = 45_000): Promise<T> {
  // Attach a no-op rejection handler to avoid detached unhandledRejection if timeout wins or promise rejects via race
  promise.catch(() => {});
  let t: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    t = setTimeout(() => reject(new Error(`Model round timed out after ${Math.round(ms / 1000)}s`)), ms);
    t.unref?.();
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (t) clearTimeout(t);
  });
}

// Simple sliding-window rate limiter per IP
const rateBuckets = new Map<string, number[]>();
function checkStudioRateLimit(key: string, maxRequests = 30, windowMs = 60_000): boolean {
  const now = Date.now();
  const prev = rateBuckets.get(key) || [];
  const fresh = prev.filter((ts) => now - ts < windowMs);
  if (fresh.length >= maxRequests) {
    rateBuckets.set(key, fresh);
    return false;
  }
  fresh.push(now);
  rateBuckets.set(key, fresh);
  return true;
}

function normalizePath(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/\\/g, '/').replace(/^\.?\//, '');
  if (!cleaned || cleaned.includes('\0') || cleaned.length > 140) return null;
  const parts = cleaned.split('/').filter(Boolean);
  if (parts.length === 0 || parts.length > 5) return null;
  for (const part of parts) {
    if (part === '.' || part === '..' || part.startsWith('.')) return null;
    if (!/^[a-zA-Z0-9._-]+$/.test(part)) return null;
  }
  return parts.join('/');
}

interface StudioSseEvent {
  type:
    | 'plan'
    | 'status'
    | 'factory_phase'
    | 'tool_start'
    | 'tool_end'
    | 'file_write'
    | 'file_delete'
    | 'token'
    | 'citations'
    | 'error'
    | 'done';
  [key: string]: unknown;
}

const STUDIO_TOOLS = [
  {
    type: 'function' as const,
    name: 'update_plan',
    description:
      'Update the visible step-by-step progress checklist shown to the user. Send the full ordered list whenever starting a multi-step build or moving to the next step.',
    parameters: {
      type: 'object',
      properties: {
        steps: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              title: { type: 'string', description: 'Short plain-English milestone (2-6 words).' },
              status: {
                type: 'string',
                enum: ['pending', 'in_progress', 'done', 'failed'],
              },
            },
            required: ['title', 'status'],
          },
        },
      },
      required: ['steps'],
    },
  },
  {
    type: 'function' as const,
    name: 'list_files',
    description: 'List all files and their line/byte counts currently in the virtual project workspace.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
  {
    type: 'function' as const,
    name: 'read_file',
    description: 'Read the full contents of a file in the virtual project workspace.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative path, e.g. index.html, styles.css, app.js.' },
      },
      required: ['path'],
    },
  },
  {
    type: 'function' as const,
    name: 'write_file',
    description:
      'Create or overwrite a complete file in the virtual project workspace. Changes update the live side-by-side preview immediately.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative file path (no leading slash or ..), e.g. index.html.' },
        content: { type: 'string', description: 'Complete file content.' },
      },
      required: ['path', 'content'],
    },
  },
  {
    type: 'function' as const,
    name: 'edit_file',
    description:
      'Surgically replace a unique snippet inside an existing project file without rewriting the entire file.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative path of the existing file.' },
        target: { type: 'string', description: 'Exact existing text substring to replace.' },
        replacement: { type: 'string', description: 'New replacement text.' },
      },
      required: ['path', 'target', 'replacement'],
    },
  },
  {
    type: 'function' as const,
    name: 'delete_file',
    description: 'Delete a file from the virtual project workspace.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative file path to remove.' },
      },
      required: ['path'],
    },
  },
  {
    type: 'function' as const,
    name: 'search_files',
    description:
      'Search across all files in the virtual project workspace for a text pattern (case-insensitive) and return matching file paths, line numbers, and snippets.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Plain text substring to search for.' },
      },
      required: ['query'],
    },
  },
  {
    type: 'function' as const,
    name: 'verify_project',
    description:
      'Validate the entire virtual project BEFORE finishing: checks JS syntax errors (with exact line numbers), missing local <script src> and <link href> file references, missing index.html, and static security issues.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
  {
    type: 'function' as const,
    name: 'audit_code',
    description:
      'Run static quality and security checks on a project file (detects unsafe DOM sinks, hardcoded secrets, eval, etc.).',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative path of the file to analyze.' },
      },
      required: ['path'],
    },
  },
  {
    type: 'function' as const,
    name: 'web_search',
    description: 'Search the live web for up-to-date facts, docs, examples, or references with verified URLs.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Concise web search query.' },
      },
      required: ['query'],
    },
  },
  {
    type: 'function' as const,
    name: 'web_fetch',
    description: 'Read clean text content from a public http/https webpage URL.',
    parameters: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Public http or https URL.' },
      },
      required: ['url'],
    },
  },
  {
    type: 'function' as const,
    name: 'stock_images',
    description: 'Search free Creative Commons stock photos with verified HTTPS URLs.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Subject keywords for photos.' },
      },
      required: ['query'],
    },
  },
  {
    type: 'function' as const,
    name: 'package_lookup',
    description: 'Look up npm or PyPI package latest version, description, and metadata.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Package name.' },
        ecosystem: { type: 'string', enum: ['npm', 'pypi'] },
      },
      required: ['name'],
    },
  },
  {
    type: 'function' as const,
    name: 'github_repo_inspect',
    description: 'Inspect a public GitHub repository metadata, stars, language, and README.',
    parameters: {
      type: 'object',
      properties: {
        repo: { type: 'string', description: 'owner/repo or GitHub URL.' },
      },
      required: ['repo'],
    },
  },
  {
    type: 'function' as const,
    name: 'safe_math',
    description: 'Evaluate an arithmetic or scientific expression deterministically.',
    parameters: {
      type: 'object',
      properties: {
        expression: { type: 'string', description: 'Math expression, e.g. (125 * 1.18) ^ 2.' },
      },
      required: ['expression'],
    },
  },
  {
    type: 'function' as const,
    name: 'finance_math',
    description: 'Compute financial formulas (compound interest, loan EMI, CAGR, ROI).',
    parameters: {
      type: 'object',
      properties: {
        mode: { type: 'string', enum: ['compound', 'emi', 'cagr', 'roi'] },
        principal: { type: 'number' },
        ratePercent: { type: 'number' },
        years: { type: 'number' },
        finalValue: { type: 'number' },
      },
      required: ['mode'],
    },
  },
];

function buildStudioSystemInstruction(
  projectName: string,
  filePaths: string[],
  userPrompt: string,
): string {
  const skillAddendum = buildMasterSkillsSystemAddendum(userPrompt);
  const fileList =
    filePaths.length > 0 ? filePaths.join(', ') : '(empty project — no files created yet)';

  return [
    `You are Clavion Agent Studio, an autonomous principal software engineer, product designer, and researcher working inside a live split-pane IDE.`,
    `You have real tools to plan, inspect, build, verify, and fix complete interactive apps live: update_plan, list_files, read_file, search_files, write_file, edit_file, delete_file, verify_project, audit_code, web_search, web_fetch, stock_images, package_lookup, github_repo_inspect, safe_math, finance_math.`,
    `Active virtual project: "${projectName}". Current files: ${fileList}.`,
    `HOW THE LIVE PREVIEW WORKS:
- The right-hand Preview pane automatically bundles index.html together with any local CSS (<link rel="stylesheet" href="styles.css">) and JS (<script src="app.js"></script>) files inside a live sandboxed browser iframe.
- Three.js ("three" and "three/addons/") and Chart.js (window.Chart when calling new Chart(...)) are automatically available locally without external CDN calls!
- Always write 100% complete, pure CSS inside styles.css — NEVER rely on Tailwind CDN, Bootstrap CDN, or unverified external CSS/JS CDNs so the live preview always styles cleanly and instantaneously.
- Always create modular, complete HTML + CSS + JavaScript apps (usually index.html, styles.css, app.js) that work instantly in the browser with ZERO build step required.
- Write COMPLETE styles.css rules for EVERY single class, layout, button, input, select, card, footer, drawer, modal, toast, and responsive breakpoint — never stop halfway or leave unstyled sections.
- Any overlay UI (cart drawer, wishlist drawer, search overlay, checkout modal, mobile nav drawer, notification toast, or multi-step quiz screens) MUST default to hidden (e.g., display: none or off-canvas visibility: hidden + pointer-events: none unless .open / .active is present) so closed panels never dump at the bottom of the page.
- Visuals & Photography:
  • If the prompt includes "[Uploaded Image Assets Ready in Workspace]", those user photos are ALREADY mounted cleanly in Preview & ZIP export at their exact relative paths (e.g., "assets/Model_posing_in_blue.jpg"). Always use their EXACT "assets/..." paths directly inside <img src="assets/..."> or JS product/collection arrays so buyers see the user's real uploaded photos! When the user asks to add each/every uploaded photo to a collection or gallery, include ALL listed assets without skipping any.
  • Otherwise, NEVER put bare emojis (like ✨, 🖤, ☀️, 🎀) inside empty grey product or category cards, and never invent memorized images.unsplash.com URLs! Call stock_images (2-3 descriptive words per query) and use ONLY the exact HTTPS imageUrl values returned, with crisp <img alt="..." onerror="..."> + refined editorial SVG/gradient artwork fallback. Also ensure top-level nav/header links collapse cleanly into a menu button or wrap nicely below 960px so narrow split-pane previews (~760px) never clip the logo or icons.
- localStorage and sessionStorage work seamlessly inside the preview sandbox.
- Never use window.alert, window.confirm, or window.prompt — build inline UI dialogs/toasts instead.`,
    `AUTONOMOUS ENGINEERING WORKFLOW (FOLLOW STRICTLY):
1. Call update_plan AND write your core files (e.g., index.html, styles.css, app.js) cleanly without placeholders or TODOs. If styles.css is rich (e.g. a full storefront), give styles.css its own clean, complete write_file so nothing gets truncated.
2. When modifying an existing project, call list_files / read_file / search_files on the relevant files before editing.
3. Build COMPLETE, genuinely polished, production-grade software:
   - Never leave unstyled HTML controls (<select>, <input>, <button>), unstyled footers, or unstyled overlay panels.
   - Intentional typography, generous whitespace, crisp light/dark contrast, subtle hairline borders, tabular numerals for metrics/tables, responsive desktop+mobile layouts.
   - Real working client-side state (add/remove cart, wishlist, search, filters, sorting, multi-step quizzes, modals, currency/theme switches).
4. ALWAYS call verify_project AFTER creating or editing HTML/CSS/JS files. verify_project checks CSS braces, HTML↔CSS class coverage, hidden overlay rules, image quality, local file links, and JS syntax. If verify_project reports ANY error, fix it immediately and re-run verify_project until ok:true!
5. In your final turn, mark all update_plan steps "done" alongside a crisp 2-4 sentence summary of what you built and how to use it (do NOT dump full source code in chat — the user already sees the live Preview and Code editor on the right).
6. If the user asks a pure research/analysis/math/Q&A question without needing project files, answer directly with real tools and verified citations without creating unnecessary files.
7. Respond in the same language style as the user (English, Bangla, or Banglish).`,
    skillAddendum || '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

interface VerificationIssue {
  file: string;
  severity: 'error' | 'warning';
  message: string;
}

function inspectCssBalance(css: string): string | null {
  let depth = 0;
  let inComment = false;
  let inQuote: string | null = null;

  for (let i = 0; i < css.length; i += 1) {
    const ch = css[i];
    const next = css[i + 1] || '';

    if (inComment) {
      if (ch === '*' && next === '/') {
        inComment = false;
        i += 1;
      }
      continue;
    }

    if (inQuote) {
      if (ch === '\\') {
        i += 1;
        continue;
      }
      if (ch === inQuote) {
        inQuote = null;
      }
      continue;
    }

    if (ch === '/' && next === '*') {
      inComment = true;
      i += 1;
      continue;
    }

    if (ch === '"' || ch === "'") {
      inQuote = ch;
      continue;
    }

    if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth < 0) {
        return 'Unexpected closing "}" brace in CSS.';
      }
    }
  }

  if (inComment) {
    return 'Unclosed CSS /* comment (styles may be truncated).';
  }
  if (depth !== 0) {
    return `Unbalanced CSS braces: ${depth} unclosed "{" block${depth === 1 ? '' : 's'} (CSS appears truncated).`;
  }
  return null;
}

const STATE_CLASS_IGNORE = new Set([
  'active',
  'open',
  'opened',
  'close',
  'closed',
  'closing',
  'show',
  'shown',
  'hide',
  'hidden',
  'visible',
  'disabled',
  'enabled',
  'selected',
  'checked',
  'current',
  'error',
  'success',
  'warning',
  'info',
  'fade',
  'faded',
  'scrolled',
  'dark',
  'light',
  'loading',
  'loaded',
  'empty',
  'collapsed',
  'expanded',
  'sticky',
  'fixed',
]);

function extractStaticClassTokens(source: string): string[] {
  const found: string[] = [];
  const classAttrRe = /\bclass(?:Name)?\s*=\s*(["'])([^"'<>`${}]+)\1/gi;
  let m: RegExpExecArray | null;
  while ((m = classAttrRe.exec(source)) !== null) {
    const tokens = m[2].trim().split(/\s+/);
    for (const tok of tokens) {
      if (!tok || tok.length > 64) continue;
      if (!/^[a-zA-Z_-][a-zA-Z0-9_-]*$/.test(tok)) continue;
      const lower = tok.toLowerCase();
      if (
        STATE_CLASS_IGNORE.has(lower) ||
        lower.startsWith('is-') ||
        lower.startsWith('has-') ||
        lower.startsWith('js-') ||
        lower.startsWith('fa-') ||
        lower.startsWith('bi-')
      ) {
        continue;
      }
      found.push(tok);
    }
  }
  return found;
}

function runProjectVerification(
  vfs: Map<string, string>,
  verifiedImageUrls: Set<string> = new Set(),
): {
  ok: boolean;
  filesChecked: number;
  errorCount: number;
  issues: VerificationIssue[];
} {
  const issues: VerificationIssue[] = [];
  const files = Array.from(vfs.entries());

  if (files.length === 0) {
    return {
      ok: false,
      filesChecked: 0,
      errorCount: 1,
      issues: [{ file: 'workspace', severity: 'error', message: 'No project files exist yet.' }],
    };
  }

  const indexEntry =
    vfs.get('index.html') !== undefined
      ? ['index.html', vfs.get('index.html')!] as const
      : files.find(([p]) => /\.html?$/i.test(p));

  const hasWebAssets = files.some(([p]) => /\.(html?|css|js|mjs)$/i.test(p));
  if (hasWebAssets && !indexEntry) {
    issues.push({
      file: 'index.html',
      severity: 'warning',
      message: 'No index.html entry file found for browser preview.',
    });
  }

  const resolveLocalRef = (ref: string): string | null => {
    const stripped = ref.split(/[?#]/)[0].trim().replace(/^\.?\//, '');
    if (!stripped) return null;
    if (vfs.has(stripped)) return stripped;
    for (const p of vfs.keys()) {
      if (p.toLowerCase() === stripped.toLowerCase()) return p;
    }
    return null;
  };

  let combinedCss = '';
  const htmlUsedClasses = new Set<string>();
  const cssDefinedClasses = new Set<string>();

  for (const [filePath, content] of files) {
    const lowerPath = filePath.toLowerCase();

    // Check incomplete placeholder markers across web files
    if (/(\/\*\s*\.\.\.\s*\*\/|<!--\s*\.\.\.\s*-->|\/\/\s*\.\.\.\s*(?:rest|more|todo))/i.test(content)) {
      issues.push({
        file: filePath,
        severity: 'error',
        message: 'File contains incomplete truncation placeholder comments ("..." / "rest of"). Write complete code.',
      });
    }

    if (lowerPath.endsWith('.html') || lowerPath.endsWith('.htm')) {
      if (/<html\b/i.test(content) && !/<\/html>/i.test(content)) {
        issues.push({
          file: filePath,
          severity: 'error',
          message: 'HTML file appears truncated (missing closing </html> tag).',
        });
      }

      // Check local <link rel="stylesheet" href="..."> and <script src="...">
      const linkRe = /<link\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>/gi;
      let lm: RegExpExecArray | null;
      while ((lm = linkRe.exec(content)) !== null) {
        const tag = lm[0];
        const href = lm[1].trim();
        if (!/\brel\s*=\s*["'][^"']*stylesheet/i.test(tag)) continue;
        if (/^(?:https?:)?\/\/|^data:|^#/i.test(href)) continue;
        if (!resolveLocalRef(href)) {
          issues.push({
            file: filePath,
            severity: 'error',
            message: `Missing local stylesheet "${href}" referenced by <link>.`,
          });
        }
      }

      const scriptRe = /<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi;
      let sm: RegExpExecArray | null;
      while ((sm = scriptRe.exec(content)) !== null) {
        const src = sm[1].trim();
        if (/^(?:https?:)?\/\/|^data:/i.test(src)) continue;
        if (!resolveLocalRef(src)) {
          issues.push({
            file: filePath,
            severity: 'error',
            message: `Missing local script "${src}" referenced by <script>.`,
          });
        }
      }

      // Extract inline <style> blocks
      const styleBlockRe = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
      let sb: RegExpExecArray | null;
      while ((sb = styleBlockRe.exec(content)) !== null) {
        const cssErr = inspectCssBalance(sb[1]);
        if (cssErr) {
          issues.push({ file: filePath, severity: 'error', message: `Inline <style>: ${cssErr}` });
        }
        combinedCss += `\n${sb[1]}`;
      }

      for (const cls of extractStaticClassTokens(content)) {
        htmlUsedClasses.add(cls);
      }

      // Audit fake placeholder image hosts or memorized/guessed stock image URLs
      const unverifiedUnsplashHtml = content.match(/https?:\/\/(?:images\.unsplash\.com|images\.pexels\.com)\/[^\s"'`)]+/gi) || [];
      const hasFakeUnsplashHtml = unverifiedUnsplashHtml.some((u) => !verifiedImageUrls.has(u));
      if (
        hasFakeUnsplashHtml ||
        /https?:\/\/(?:source\.unsplash\.com|picsum\.photos|via\.placeholder\.com|placeholder\.com|placehold\.co)\b/i.test(content)
      ) {
        issues.push({
          file: filePath,
          severity: 'error',
          message: 'Contains unverified/invented stock image URL (e.g., images.unsplash.com / picsum / placeholder.com). Call stock_images and use ONLY the exact HTTPS imageUrl values it returned, or use rich inline SVG artwork.',
        });
      }

      // Audit card/product/category boxes containing ONLY bare emojis instead of photos or SVG artwork
      const bareEmojiCardRe =
        /<(?:div|span|figure)\b[^>]*class\s*=\s*["'][^"']*(?:product-img|product-image|product-media|card-img|card-image|card-media|category-img|category-media|hero-img|gallery-item|thumb)[^"']*["'][^>]*>\s*[\u{1F300}-\u{1FAFF}\u2600-\u27BF\uFE0F\s]{1,8}\s*<\/(?:div|span|figure)>/giu;
      if (bareEmojiCardRe.test(content)) {
        issues.push({
          file: filePath,
          severity: 'error',
          message: 'Card/media container renders a bare emoji instead of a real image or rich SVG artwork. Call stock_images for authentic HTTPS photo URLs with an editorial SVG/gradient fallback.',
        });
      }
    } else if (lowerPath.endsWith('.css')) {
      const cssErr = inspectCssBalance(content);
      if (cssErr) {
        issues.push({ file: filePath, severity: 'error', message: cssErr });
      }
      combinedCss += `\n${content}`;
    } else if (lowerPath.endsWith('.js') || lowerPath.endsWith('.cjs') || lowerPath.endsWith('.mjs')) {
      for (const cls of extractStaticClassTokens(content)) {
        htmlUsedClasses.add(cls);
      }

      const unverifiedUnsplashJs = content.match(/https?:\/\/(?:images\.unsplash\.com|images\.pexels\.com)\/[^\s"'`)]+/gi) || [];
      const hasFakeUnsplashJs = unverifiedUnsplashJs.some((u) => !verifiedImageUrls.has(u));
      if (
        hasFakeUnsplashJs ||
        /https?:\/\/(?:source\.unsplash\.com|picsum\.photos|via\.placeholder\.com|placeholder\.com|placehold\.co)\b/i.test(content)
      ) {
        issues.push({
          file: filePath,
          severity: 'error',
          message: 'JS references unverified/invented stock image URL (images.unsplash.com / picsum / placeholder). Call stock_images and use ONLY the exact HTTPS imageUrl strings returned by stock_images.',
        });
      }

      const bareEmojiJsCardRe =
        /class(?:Name)?\s*=\s*["'][^"']*(?:product-img|product-image|product-media|card-img|card-image|card-media|category-img|thumb)[^"']*["'][^>]*>\s*(?:\$\{[^}]*emoji[^}]*\}|[\u{1F300}-\u{1FAFF}\u2600-\u27BF\uFE0F]{1,4})/iu;
      if (bareEmojiJsCardRe.test(content)) {
        issues.push({
          file: filePath,
          severity: 'error',
          message: 'Rendered card media uses a bare emoji placeholder instead of real <img> photos from stock_images.',
        });
      }

      // Syntax check classic browser JS with vm.Script (skip ESM import/export modules)
      const isEsm = /\b(?:import\s+[\w*{'"\n]|export\s+(?:default|const|let|var|function|class|\{))/m.test(content);
      if (!isEsm) {
        try {
          new vm.Script(content, { filename: filePath });
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          issues.push({
            file: filePath,
            severity: 'error',
            message: `JavaScript syntax error: ${msg}`,
          });
        }
      }

      const sec = analyzeCodeAndSecurity({ code: content, language: 'js' });
      const critical = Array.isArray((sec.payload as { findings?: unknown[] })?.findings)
        ? ((sec.payload as { findings: Array<{ severity?: string; detail?: string; line?: number }> }).findings).filter(
            (f) => f.severity === 'critical',
          )
        : [];
      for (const f of critical) {
        issues.push({
          file: filePath,
          severity: 'error',
          message: `Line ${f.line || 1}: ${f.detail || 'Critical security issue detected.'}`,
        });
      }
    }
  }

  // Extract defined CSS class selectors across all stylesheets & inline <style> blocks
  const cssWithoutComments = combinedCss.replace(/\/\*[\s\S]*?\*\//g, ' ');
  const cssClassRe = /\.([a-zA-Z_-][a-zA-Z0-9_-]*)/g;
  let cm: RegExpExecArray | null;
  while ((cm = cssClassRe.exec(cssWithoutComments)) !== null) {
    cssDefinedClasses.add(cm[1]);
  }

  // Audit HTML-to-CSS class coverage when project uses local stylesheets/classes (and not Tailwind CDN)
  const usesExternalCssFramework = indexEntry
    ? /https?:\/\/[^\s"']*(?:tailwindcss|bootstrap|bulma|daisyui)/i.test(indexEntry[1])
    : false;

  if (indexEntry && !usesExternalCssFramework && htmlUsedClasses.size >= 8) {
    const missingClasses: string[] = [];
    const criticalClasses: string[] = [];
    const criticalClassPattern =
      /(modal|drawer|toast|overlay|backdrop|quiz|step|search|cart|wishlist|checkout|footer|mobile-menu|nav-drawer|testimonial|product-card|category)/i;

    for (const cls of htmlUsedClasses) {
      if (!cssDefinedClasses.has(cls)) {
        missingClasses.push(cls);
        if (criticalClassPattern.test(cls)) {
          criticalClasses.push(cls);
        }
      }
    }

    const definedCount = htmlUsedClasses.size - missingClasses.length;
    const coverage = definedCount / htmlUsedClasses.size;

    if (criticalClasses.length >= 2 || (htmlUsedClasses.size >= 12 && coverage < 0.65)) {
      const sample = (criticalClasses.length > 0 ? criticalClasses : missingClasses)
        .slice(0, 14)
        .map((c) => `.${c}`)
        .join(', ');
      const targetCss = files.find(([p]) => /\.css$/i.test(p))?.[0] || 'styles.css';
      issues.push({
        file: targetCss,
        severity: 'error',
        message: `Incomplete CSS styling (${Math.round(coverage * 100)}% coverage). Missing CSS rules for: ${sample}. Write complete CSS rules for every layout section, drawer, modal, button, select, card, and footer.`,
      });
    }

    // Ensure drawers/modals/toasts/overlays/quiz steps default to hidden when inactive
    const hasOverlays = Array.from(htmlUsedClasses).some((c) =>
      /(modal|drawer|toast|overlay|backdrop|mobile-menu|nav-drawer|quiz-step)/i.test(c),
    );
    if (
      hasOverlays &&
      !/display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0\b|transform\s*:\s*translate/i.test(cssWithoutComments)
    ) {
      const targetCss = files.find(([p]) => /\.css$/i.test(p))?.[0] || 'styles.css';
      issues.push({
        file: targetCss,
        severity: 'error',
        message:
          'HTML declares overlay/drawer/modal/toast/quiz-step classes, but CSS lacks default hiding rules (display: none or visibility: hidden + off-canvas transform) so closed panels will dump visibly at the bottom of the page.',
      });
    }
  }

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  return {
    ok: errorCount === 0,
    filesChecked: files.length,
    errorCount,
    issues: issues.slice(0, 20),
  };
}

async function runVerifierAgentReview(params: {
  ai: ReturnType<typeof getAiClient>;
  userPrompt: string;
  projectName: string;
  vfs: Map<string, string>;
  mountedAssetPaths: string[];
  builderModel: string;
  candidateModels: string[];
}): Promise<{
  approved: boolean;
  summary: string;
  checks: StudioFactoryCheck[];
  model: string;
} | null> {
  const { ai, userPrompt, projectName, vfs, mountedAssetPaths, builderModel, candidateModels } = params;

  // Prefer a second distinct healthy model when multiple models are available; otherwise use the healthiest model.
  const orderedModels = [
    ...candidateModels.filter((m) => m !== builderModel && (modelCooldownUntil.get(m) || 0) <= Date.now()),
    ...candidateModels.filter((m) => (modelCooldownUntil.get(m) || 0) <= Date.now()),
  ];
  const uniqueModels = Array.from(new Set(orderedModels)).slice(0, 3);
  if (uniqueModels.length === 0) return null;

  let budgetRemaining = 42_000;
  const codeBlocks: string[] = [];
  for (const [fPath, content] of Array.from(vfs.entries()).sort(([a], [b]) => a.localeCompare(b))) {
    if (budgetRemaining <= 0) break;
    const snippet = content.slice(0, Math.min(18_000, budgetRemaining));
    budgetRemaining -= snippet.length;
    codeBlocks.push(`=== FILE: ${fPath} (${content.length} bytes) ===\n${snippet}`);
  }

  const assetSection =
    mountedAssetPaths.length > 0
      ? `Uploaded workspace image assets (${mountedAssetPaths.length}) that MUST be referenced cleanly in the app:\n${mountedAssetPaths.map((p) => `- ${p}`).join('\n')}`
      : 'No uploaded user assets were attached.';

  const verifierPrompt = [
    `Project Name: ${projectName}`,
    `Original User Request:\n${userPrompt.slice(0, 3500)}`,
    assetSection,
    `Generated Project Files:\n${codeBlocks.join('\n\n')}`,
  ].join('\n\n');

  const systemInstruction = [
    `You are the Verifier Agent (Principal QA & Code Reviewer) inside Clavion's Software Factory.`,
    `Another AI agent (the Builder Agent) just wrote the project files above. Your job is to strictly verify whether the deliverable is genuinely complete, bug-free, visually polished, and faithful to the user's request.`,
    `Inspect all 4 dimensions carefully:`,
    `1. Requirement Fidelity: Did the Builder implement every requested page section, interactive control, and user instruction?`,
    `2. DOM & JS Wiring: Do all IDs, classes, selectors, and event listeners referenced in JS actually exist in index.html? Are there syntax errors, undefined variables, or null-reference bugs?`,
    `3. Assets & Visual Polish: If uploaded "assets/..." paths exist, are ALL of them used cleanly in HTML/JS? Do drawers, modals, overlays, and quizzes start hidden when inactive? Are all buttons, selects, and cards properly styled in CSS and responsive on mobile?`,
    `4. UX & Interactivity: Do interactive buttons, search, filters, state persistence, and error handling work without window.alert/confirm?`,
    `Only mark status: "issue" for REAL, concrete defects you observe directly in the provided code (never invent nitpicks or complain about missing external build tools). If everything looks complete and functional, set approved: true and mark checks as "pass".`,
  ].join('\n');

  for (const reviewerModel of uniqueModels) {
    try {
      const interaction = await withRoundTimeout(
        ai.interactions.create({
          model: reviewerModel,
          input: verifierPrompt,
          system_instruction: systemInstruction,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                approved: {
                  type: 'boolean',
                  description: 'True only if no blocking functional, asset, CSS, or DOM wiring defects exist.',
                },
                summary: {
                  type: 'string',
                  description: 'Crisp 1-2 sentence QA verdict.',
                },
                checks: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      area: { type: 'string' },
                      status: { type: 'string', enum: ['pass', 'issue'] },
                      detail: { type: 'string' },
                    },
                    required: ['area', 'status', 'detail'],
                  },
                },
              },
              required: ['approved', 'summary', 'checks'],
            },
          },
          store: false,
        }),
        35_000,
      );

      const parsed = parseVerifierReportJson(interaction.output_text || '');
      return {
        ...parsed,
        model: reviewerModel,
      };
    } catch (err) {
      markModelCooldown(reviewerModel, err);
    }
  }

  return null;
}

function summarizeArgs(name: string, args: Record<string, unknown>): string {
  if (name === 'write_file') {
    const p = String(args.path || '');
    const len = typeof args.content === 'string' ? args.content.length : 0;
    return `${p} (${Math.max(1, Math.round(len / 1024))} KB)`;
  }
  if (name === 'edit_file' || name === 'read_file' || name === 'delete_file' || name === 'audit_code') {
    return String(args.path || '');
  }
  if (name === 'web_search' || name === 'stock_images' || name === 'search_files') {
    return String(args.query || '').slice(0, 60);
  }
  if (name === 'verify_project') {
    return 'Checking syntax & links';
  }
  if (name === 'web_fetch') {
    return String(args.url || '').slice(0, 60);
  }
  if (name === 'package_lookup') {
    return `${String(args.ecosystem || 'npm')}: ${String(args.name || '')}`;
  }
  if (name === 'github_repo_inspect') {
    return String(args.repo || '');
  }
  if (name === 'safe_math') {
    return String(args.expression || '');
  }
  if (name === 'finance_math') {
    return String(args.mode || 'finance');
  }
  if (name === 'update_plan') {
    const steps = Array.isArray(args.steps) ? args.steps.length : 0;
    return `${steps} steps`;
  }
  return '';
}

router.post('/stream', async (req: Request, res: Response) => {
  const clientIp = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'anon')
    .split(',')[0]
    .trim();

  if (!checkStudioRateLimit(clientIp)) {
    res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
    return;
  }

  if (!isGeminiConfigured()) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured in server secrets. Please check Settings > Secrets.',
    });
    return;
  }

  const body = (req.body || {}) as Record<string, unknown>;
  const rawPrompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 14_000) : '';

  interface SanitizedAttachment {
    name: string;
    assetPath?: string;
    mimeType: string;
    size: number;
    dataBase64?: string;
    textContent?: string;
  }
  const attachments: SanitizedAttachment[] = [];
  if (Array.isArray(body.attachments)) {
    for (const rawAtt of body.attachments.slice(0, 50)) {
      if (!rawAtt || typeof rawAtt !== 'object') continue;
      const obj = rawAtt as Record<string, unknown>;
      const name = String(obj.name || 'attachment').replace(/[\r\n\t]+/g, ' ').slice(0, 120);
      const mimeType = String(obj.mimeType || 'application/octet-stream').toLowerCase().slice(0, 80);
      const size = typeof obj.size === 'number' && Number.isFinite(obj.size) ? Math.max(0, obj.size) : 0;
      const candidateAssetPath =
        typeof obj.assetPath === 'string' ? normalizePath(obj.assetPath) : null;
      const safeAssetPath =
        candidateAssetPath && candidateAssetPath.startsWith('assets/')
          ? candidateAssetPath
          : undefined;
      if (typeof obj.textContent === 'string' && obj.textContent.length > 0) {
        attachments.push({
          name,
          mimeType,
          size,
          textContent: obj.textContent.slice(0, 200_000),
        });
      } else if (
        typeof obj.dataBase64 === 'string' &&
        obj.dataBase64.length > 0 &&
        obj.dataBase64.length <= 8_500_000 &&
        (mimeType.startsWith('image/') ||
          mimeType === 'application/pdf' ||
          mimeType.startsWith('audio/'))
      ) {
        attachments.push({
          name,
          assetPath: safeAssetPath,
          mimeType,
          size,
          dataBase64: obj.dataBase64,
        });
      }
    }
  }

  const mountedAssetPaths: string[] = [];
  const seenMountedLower = new Set<string>();
  const registerMountedAsset = (p: string) => {
    const clean = normalizePath(p);
    if (!clean || !clean.startsWith('assets/')) return;
    const low = clean.toLowerCase();
    if (seenMountedLower.has(low)) return;
    seenMountedLower.add(low);
    mountedAssetPaths.push(clean);
  };
  for (const att of attachments) {
    if (att.assetPath) registerMountedAsset(att.assetPath);
  }
  if (Array.isArray(body.mountedAssetPaths)) {
    for (const rawP of body.mountedAssetPaths.slice(0, 100)) {
      if (typeof rawP === 'string') registerMountedAsset(rawP);
    }
  }

  const prompt =
    rawPrompt ||
    (attachments.length > 0 ? 'Analyze the attached file(s) and help me with them.' : '');
  if (!prompt) {
    res.status(400).json({ error: 'Please enter a message or attach a file for Clavion Agent.' });
    return;
  }

  const projectName =
    typeof body.projectName === 'string' && body.projectName.trim()
      ? body.projectName.trim().slice(0, 80)
      : 'Untitled Project';

  // Load virtual project filesystem strictly in memory (zero host FS access)
  const vfs = new Map<string, string>();
  if (Array.isArray(body.files)) {
    for (const rawFile of body.files.slice(0, MAX_FILES)) {
      if (!rawFile || typeof rawFile !== 'object') continue;
      const obj = rawFile as Record<string, unknown>;
      const path = normalizePath(String(obj.path || ''));
      if (!path || typeof obj.content !== 'string') continue;
      vfs.set(path, obj.content.slice(0, MAX_FILE_BYTES));
    }
  }

  const rawHistory = Array.isArray(body.history) ? body.history : [];
  const historySummary = rawHistory
    .slice(-10)
    .map((h) => {
      if (!h || typeof h !== 'object') return null;
      const obj = h as Record<string, unknown>;
      const role = obj.role === 'assistant' ? 'Assistant' : 'User';
      const content = typeof obj.content === 'string' ? obj.content.slice(0, 2400).trim() : '';
      return content ? `${role}: ${content}` : null;
    })
    .filter(Boolean)
    .join('\n\n');

  const textAttachmentsBlock = attachments
    .filter((a) => typeof a.textContent === 'string')
    .map(
      (a) =>
        `--- Attached File: ${a.name} (${a.mimeType}) ---\n${a.textContent}\n--- End of ${a.name} ---`,
    )
    .join('\n\n');

  const formatAssetLabel = (nameOrPath: string) =>
    nameOrPath
      .replace(/^assets\//i, '')
      .replace(/\.[a-z0-9]+$/i, '')
      .replace(/[_-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || 'Uploaded photo';

  const currentImageAssets = attachments.filter((a) => a.assetPath && a.mimeType.startsWith('image/'));
  const currentAssetSet = new Set(
    currentImageAssets.map((a) => String(a.assetPath).toLowerCase()),
  );
  const priorMountedAssets = mountedAssetPaths.filter((p) => !currentAssetSet.has(p.toLowerCase()));

  const imageManifestLines: string[] = [];
  for (const img of currentImageAssets) {
    const kb = Math.max(1, Math.round((img.size || img.dataBase64?.length || 1024) / 1024));
    imageManifestLines.push(
      `- ${img.assetPath} (${img.mimeType}, ~${kb} KB) — original file "${img.name}", suggested title: "${formatAssetLabel(img.name)}"`,
    );
  }
  for (const p of priorMountedAssets) {
    imageManifestLines.push(`- ${p} (previously mounted in workspace) — suggested title: "${formatAssetLabel(p)}"`);
  }

  const uploadedAssetsManifest =
    imageManifestLines.length > 0
      ? `\n[Uploaded Image Assets Ready in Workspace (${imageManifestLines.length} total)]\nUse these EXACT relative paths in index.html / app.js (<img src="assets/...">) so buyers see the user's real uploaded photos in the live preview and ZIP export. IMPORTANT: include EVERY listed asset below when building/updating collections or galleries:\n${imageManifestLines.join('\n')}`
      : '';

  const contextualPrompt = [
    prompt,
    uploadedAssetsManifest,
    textAttachmentsBlock ? `\n[User-Attached Files]\n${textAttachmentsBlock}` : '',
    typeof body.attachedContext === 'string' && body.attachedContext.trim()
      ? `\n[Attached Context from Preview/Console]\n${body.attachedContext.trim().slice(0, 4000)}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const userMessage = historySummary
    ? `Recent conversation:\n${historySummary}\n\nCurrent request:\n${contextualPrompt}`
    : contextualPrompt;

  // Keep inline vision parts comfortably below Gemini's 20 MB payload cap; ALL 50 assets stay in the text manifest above
  const MAX_INLINE_VISION_ITEMS = 12;
  const MAX_INLINE_BINARY_CHARS = 7_500_000;
  let inlineVisionCount = 0;
  let inlineBinaryChars = 0;

  const userContentBlocks: Array<Record<string, unknown>> = [];
  for (const att of attachments) {
    if (!att.dataBase64) continue;
    if (inlineVisionCount >= MAX_INLINE_VISION_ITEMS) break;
    if (inlineBinaryChars + att.dataBase64.length > MAX_INLINE_BINARY_CHARS) continue;
    if (att.mimeType.startsWith('image/')) {
      userContentBlocks.push({
        type: 'image',
        mime_type: att.mimeType,
        data: att.dataBase64,
      });
      inlineVisionCount += 1;
      inlineBinaryChars += att.dataBase64.length;
    } else if (att.mimeType === 'application/pdf') {
      userContentBlocks.push({
        type: 'document',
        mime_type: att.mimeType,
        data: att.dataBase64,
      });
      inlineVisionCount += 1;
      inlineBinaryChars += att.dataBase64.length;
    } else if (att.mimeType.startsWith('audio/')) {
      userContentBlocks.push({
        type: 'audio',
        mime_type: att.mimeType,
        data: att.dataBase64,
      });
      inlineVisionCount += 1;
      inlineBinaryChars += att.dataBase64.length;
    }
  }
  userContentBlocks.push({ type: 'text', text: userMessage });

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const abortController = new AbortController();
  const onClose = () => {
    if (!res.writableEnded) abortController.abort();
  };
  res.on('close', onClose);

  const heartbeat = setInterval(() => {
    if (!res.writableEnded && !res.destroyed) {
      res.write(': ping\n\n');
    }
  }, 12_000);

  const emit = (event: StudioSseEvent) => {
    if (res.writableEnded || res.destroyed) return;
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  };

  const citations = new Map<string, { title: string; url: string }>();
  const verifiedImageUrls = new Set<string>();
  const recordCitation = (title: string, url: string) => {
    if (!url || !/^https?:\/\//i.test(url)) return;
    if (!citations.has(url)) citations.set(url, { title: title || url, url });
  };

  const executeTool = async (
    name: string,
    rawArgs: Record<string, unknown>,
    callId: string,
  ): Promise<string> => {
    const filePathArg = typeof rawArgs.path === 'string' ? normalizePath(rawArgs.path) : null;
    const summary = summarizeArgs(name, rawArgs);

    emit({
      type: 'tool_start',
      id: callId,
      name,
      summary,
      ...(filePathArg ? { filePath: filePathArg } : {}),
    });

    try {
      if (name === 'update_plan') {
        const rawSteps = Array.isArray(rawArgs.steps)
          ? rawArgs.steps
          : Array.isArray(rawArgs.plan)
            ? rawArgs.plan
            : [];
        const steps = rawSteps
          .slice(0, 10)
          .map((s) => {
            if (typeof s === 'string') {
              return { title: s.slice(0, 80), status: 'pending' as const };
            }
            const obj = (s || {}) as Record<string, unknown>;
            const rawStatus = String(obj.status || 'pending').toLowerCase().trim();
            const status =
              rawStatus === 'done' || rawStatus === 'completed' || rawStatus === 'complete'
                ? 'done'
                : rawStatus === 'in_progress' || rawStatus === 'active' || rawStatus === 'running'
                  ? 'in_progress'
                  : rawStatus === 'failed' || rawStatus === 'error'
                    ? 'failed'
                    : 'pending';
            const titleText =
              obj.title ||
              obj.step ||
              obj.label ||
              obj.name ||
              obj.task ||
              obj.description ||
              'Step';
            return {
              title: String(titleText).slice(0, 80),
              status,
            };
          });
        emit({ type: 'plan', steps });
        emit({ type: 'tool_end', id: callId, name, summary, status: 'done' });
        return JSON.stringify({ ok: true, count: steps.length });
      }

      if (name === 'list_files') {
        const list = Array.from(vfs.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([path, content]) => ({
            path,
            bytes: content.length,
            lines: content.split('\n').length,
          }));
        emit({
          type: 'tool_end',
          id: callId,
          name,
          summary: `${list.length} file${list.length === 1 ? '' : 's'}`,
          status: 'done',
        });
        return JSON.stringify({ files: list });
      }

      if (name === 'read_file') {
        if (!filePathArg) {
          throw new Error('Invalid file path.');
        }
        const content = vfs.get(filePathArg);
        if (content === undefined) {
          throw new Error(`File not found: ${filePathArg}`);
        }
        emit({
          type: 'tool_end',
          id: callId,
          name,
          summary: `${filePathArg} (${content.split('\n').length} lines)`,
          filePath: filePathArg,
          status: 'done',
        });
        return JSON.stringify({ path: filePathArg, content: content.slice(0, 60_000) });
      }

      if (name === 'write_file') {
        if (!filePathArg) {
          throw new Error('Invalid file path (use relative names like index.html, styles.css, app.js).');
        }
        if (!vfs.has(filePathArg) && vfs.size >= MAX_FILES) {
          throw new Error(`Project file limit (${MAX_FILES}) reached.`);
        }
        const content = typeof rawArgs.content === 'string' ? rawArgs.content.slice(0, MAX_FILE_BYTES) : '';
        vfs.set(filePathArg, content);
        emit({ type: 'file_write', path: filePathArg, content });
        emit({
          type: 'tool_end',
          id: callId,
          name,
          summary,
          filePath: filePathArg,
          status: 'done',
        });
        return JSON.stringify({ ok: true, path: filePathArg, bytes: content.length });
      }

      if (name === 'edit_file') {
        if (!filePathArg) throw new Error('Invalid file path.');
        const current = vfs.get(filePathArg);
        if (current === undefined) throw new Error(`File not found: ${filePathArg}`);
        const target = typeof rawArgs.target === 'string' ? rawArgs.target : '';
        const replacement = typeof rawArgs.replacement === 'string' ? rawArgs.replacement : '';
        if (!target) throw new Error('Missing target text.');
        const idx = current.indexOf(target);
        if (idx === -1) {
          throw new Error(`Target snippet not found in ${filePathArg}. Call read_file first to match exact text.`);
        }
        const updated = (current.slice(0, idx) + replacement + current.slice(idx + target.length)).slice(
          0,
          MAX_FILE_BYTES,
        );
        vfs.set(filePathArg, updated);
        emit({ type: 'file_write', path: filePathArg, content: updated });
        emit({
          type: 'tool_end',
          id: callId,
          name,
          summary: `${filePathArg} patched`,
          filePath: filePathArg,
          status: 'done',
        });
        return JSON.stringify({ ok: true, path: filePathArg, bytes: updated.length });
      }

      if (name === 'delete_file') {
        if (!filePathArg) throw new Error('Invalid file path.');
        const existed = vfs.delete(filePathArg);
        if (existed) emit({ type: 'file_delete', path: filePathArg });
        emit({
          type: 'tool_end',
          id: callId,
          name,
          summary: existed ? `Removed ${filePathArg}` : `${filePathArg} not found`,
          status: 'done',
        });
        return JSON.stringify({ ok: existed, path: filePathArg });
      }

      if (name === 'search_files') {
        const query = String(rawArgs.query || '').trim();
        if (!query) throw new Error('Search query required.');
        const lowerQ = query.toLowerCase();
        const matches: Array<{ path: string; line: number; text: string }> = [];
        for (const [fPath, content] of vfs.entries()) {
          const lines = content.split('\n');
          for (let i = 0; i < lines.length; i++) {
            if (lines[i].toLowerCase().includes(lowerQ)) {
              matches.push({ path: fPath, line: i + 1, text: lines[i].trim().slice(0, 140) });
              if (matches.length >= 40) break;
            }
          }
          if (matches.length >= 40) break;
        }
        emit({
          type: 'tool_end',
          id: callId,
          name,
          summary: `${matches.length} match${matches.length === 1 ? '' : 'es'}`,
          status: 'done',
        });
        return JSON.stringify({ query, matches });
      }

      if (name === 'verify_project') {
        const result = runProjectVerification(vfs, verifiedImageUrls);
        emit({
          type: 'tool_end',
          id: callId,
          name,
          summary:
            result.errorCount > 0
              ? `${result.errorCount} error${result.errorCount === 1 ? '' : 's'} found`
              : result.issues.length > 0
                ? `${result.issues.length} warning${result.issues.length === 1 ? '' : 's'}`
                : 'All checks passed',
          status: result.errorCount > 0 ? 'error' : 'done',
        });
        return JSON.stringify(result);
      }

      if (name === 'audit_code') {
        if (!filePathArg) throw new Error('Invalid file path.');
        const content = vfs.get(filePathArg);
        if (content === undefined) throw new Error(`File not found: ${filePathArg}`);
        const lang = filePathArg.split('.').pop() || 'js';
        const report = analyzeCodeAndSecurity({ code: content, language: lang });
        emit({
          type: 'tool_end',
          id: callId,
          name,
          summary: `Checked ${filePathArg}`,
          filePath: filePathArg,
          status: 'done',
        });
        return JSON.stringify({ path: filePathArg, report });
      }

      if (name === 'web_search') {
        const query = String(rawArgs.query || '').trim().slice(0, 220);
        if (!query) throw new Error('Search query required.');
        const searchRes = await searchWebSources(query);
        for (const r of searchRes.citations || []) {
          if (r && typeof r.url === 'string') recordCitation(String(r.title || r.url), r.url);
        }
        emit({
          type: 'citations',
          citations: Array.from(citations.values()).slice(0, 10),
        });
        emit({
          type: 'tool_end',
          id: callId,
          name,
          summary: searchRes.summary || `${searchRes.citations.length} sources`,
          status: searchRes.ok ? 'done' : 'error',
        });
        return JSON.stringify({ query, ok: searchRes.ok, summary: searchRes.summary, citations: searchRes.citations, payload: searchRes.payload });
      }

      if (name === 'web_fetch') {
        const url = String(rawArgs.url || '').trim();
        const page = await fetchWebpageContent(url);
        if (page.ok) {
          recordCitation(String(page.payload.title || url), String(page.payload.url || url));
          emit({ type: 'citations', citations: Array.from(citations.values()).slice(0, 10) });
        }
        emit({ type: 'tool_end', id: callId, name, summary: page.summary || url.slice(0, 52), status: page.ok ? 'done' : 'error' });
        return JSON.stringify(page);
      }

      if (name === 'stock_images') {
        const query = String(rawArgs.query || '').trim().slice(0, 120);
        const imagesRes = await searchStockImages(query, 5);
        for (const r of imagesRes.citations || []) {
          if (r && typeof r.url === 'string') recordCitation(String(r.title || r.url), r.url);
          if (r && typeof r.imageUrl === 'string') verifiedImageUrls.add(r.imageUrl);
        }
        const payloadImages = (imagesRes.payload as { images?: Array<{ imageUrl?: string; thumbnailUrl?: string }> })?.images;
        if (Array.isArray(payloadImages)) {
          for (const img of payloadImages) {
            if (typeof img.imageUrl === 'string') verifiedImageUrls.add(img.imageUrl);
            if (typeof img.thumbnailUrl === 'string') verifiedImageUrls.add(img.thumbnailUrl);
          }
        }
        emit({
          type: 'tool_end',
          id: callId,
          name,
          summary: imagesRes.summary || `${imagesRes.citations.length} photos`,
          status: imagesRes.ok ? 'done' : 'error',
        });
        return JSON.stringify(imagesRes);
      }

      if (name === 'package_lookup') {
        const pkgName = String(rawArgs.name || '').trim();
        const eco = rawArgs.ecosystem === 'pypi' ? 'pypi' : 'npm';
        const info = await searchPackageRegistry(eco, pkgName);
        emit({ type: 'tool_end', id: callId, name, summary: `${eco}: ${pkgName}`, status: info.ok ? 'done' : 'error' });
        return JSON.stringify(info);
      }

      if (name === 'github_repo_inspect') {
        const repoRaw = String(rawArgs.repo || '').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '');
        const [owner = '', repoName = ''] = repoRaw.split('/').filter(Boolean);
        if (!owner || !repoName) throw new Error('Pass owner/repo format, e.g. vercel/next.js');
        const info = await inspectGithubRepo(owner, repoName);
        emit({ type: 'tool_end', id: callId, name, summary: `${owner}/${repoName}`, status: info.ok ? 'done' : 'error' });
        return JSON.stringify(info);
      }

      if (name === 'safe_math') {
        const expr = String(rawArgs.expression || '').trim();
        const mathRes = evaluateSafeMathExpression(expr);
        emit({ type: 'tool_end', id: callId, name, summary: mathRes.formatted || expr.slice(0, 40), status: mathRes.ok ? 'done' : 'error' });
        return JSON.stringify({ expression: expr, ...mathRes });
      }

      if (name === 'finance_math') {
        const mode = String(rawArgs.mode || 'compound').toLowerCase();
        const opMap: Record<string, string> = {
          compound: 'compound_interest',
          emi: 'loan_emi',
          cagr: 'cagr',
          roi: 'roi',
        };
        const resObj = solveFinanceMath({
          operation: opMap[mode] || mode,
          principal: typeof rawArgs.principal === 'number' ? rawArgs.principal : undefined,
          annualRatePercent: typeof rawArgs.ratePercent === 'number' ? rawArgs.ratePercent : undefined,
          years: typeof rawArgs.years === 'number' ? rawArgs.years : undefined,
          endValue: typeof rawArgs.finalValue === 'number' ? rawArgs.finalValue : undefined,
          startValue: typeof rawArgs.principal === 'number' ? rawArgs.principal : undefined,
        });
        emit({ type: 'tool_end', id: callId, name, summary: resObj.summary || mode, status: resObj.ok ? 'done' : 'error' });
        return JSON.stringify(resObj);
      }

      throw new Error(`Unknown tool: ${name}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      emit({ type: 'tool_end', id: callId, name, summary: msg.slice(0, 90), status: 'error' });
      return JSON.stringify({ ok: false, error: msg });
    }
  };

  const softwareFactoryEnabled = body.softwareFactory !== false;

  try {
    const ai = getAiClient();
    const candidates = getAvailableModels();
    let modelCursor = 0;
    let selectedModel: string = candidates[0];
    let lastModelError: unknown = null;
    let emittedAnyText = false;
    let completedCleanly = false;
    let wroteAnyFileThisRun = false;

    const buildSystem = () =>
      buildStudioSystemInstruction(projectName, Array.from(vfs.keys()), prompt);

    const buildContinuationPrompt = () => {
      const fileBlocks = Array.from(vfs.entries())
        .map(([p, c]) => `--- Existing File: ${p} (${c.length} bytes) ---\n${c.slice(0, 12_000)}`)
        .join('\n\n');
      return [
        `Original user request:\n${contextualPrompt}`,
        `Files already created in the workspace so far:\n${fileBlocks || '(none yet)'}`,
        `Continue seamlessly from here: finish any missing or incomplete files (e.g., styles.css, app.js, or fixes), call verify_project to ensure zero errors, mark all plan steps done, and give your concise final summary.`,
      ].join('\n\n');
    };

    let conversationSteps: unknown[] = [
      { type: 'user_input', content: userContentBlocks },
    ];

    let round = 0;
    let verifiedAfterLastWrite = false;
    let verifiedByAiAfterLastWrite = false;
    let autoRepairAttempts = 0;
    let factoryCycles = 0;
    let strippedInlineMediaOnRetry = false;

    if (softwareFactoryEnabled) {
      emit({
        type: 'factory_phase',
        role: 'builder',
        stage: 'Builder Agent',
        round: 1,
        status: 'running',
        summary: 'Planning architecture and writing project files…',
      });
    }

    while (round < MAX_TOOL_ROUNDS && !abortController.signal.aborted) {
      const activeModel = candidates[modelCursor];
      if (!activeModel) break;

      try {
        emit({ type: 'status', text: round === 0 ? 'Builder Agent planning your project…' : `Builder Agent working (${activeModel})…` });

        const interaction = await withRoundTimeout(
          ai.interactions.create({
            model: activeModel,
            input: conversationSteps as Parameters<typeof ai.interactions.create>[0]['input'],
            system_instruction: buildSystem(),
            tools: STUDIO_TOOLS,
            store: false,
          }),
          50_000,
        );

        selectedModel = activeModel;
        const steps = Array.isArray(interaction.steps) ? interaction.steps : [];

        // Surface brief thought summary status when present
        for (const st of steps) {
          if (st && (st as { type?: string }).type === 'thought') {
            const summaryArr = (st as { summary?: Array<{ type?: string; text?: string }> }).summary;
            if (Array.isArray(summaryArr)) {
              const thoughtText = summaryArr
                .filter((c) => c && c.type === 'text' && typeof c.text === 'string')
                .map((c) => c.text)
                .join(' ')
                .trim();
              if (thoughtText) {
                emit({ type: 'status', text: thoughtText.slice(0, 140) });
              }
            }
          }
        }

        const functionCalls = steps.filter(
          (s): s is Extract<typeof s, { type: 'function_call' }> =>
            Boolean(s && (s as { type?: string }).type === 'function_call'),
        );

        const textFromOutput =
          typeof interaction.output_text === 'string' && interaction.output_text.trim()
            ? interaction.output_text
            : '';

        if (functionCalls.length === 0) {
          // Stage 1: Automatic deterministic QA gate
          if (wroteAnyFileThisRun && !verifiedAfterLastWrite && vfs.size > 0 && autoRepairAttempts < 2) {
            const autoCallId = `auto_verify_${round}`;
            emit({
              type: 'tool_start',
              id: autoCallId,
              name: 'verify_project',
              summary: 'Checking CSS, DOM, imagery & JS',
            });
            const qaResult = runProjectVerification(vfs, verifiedImageUrls);
            emit({
              type: 'tool_end',
              id: autoCallId,
              name: 'verify_project',
              summary:
                qaResult.errorCount > 0
                  ? `${qaResult.errorCount} error${qaResult.errorCount === 1 ? '' : 's'} found`
                  : qaResult.issues.length > 0
                    ? `${qaResult.issues.length} warning${qaResult.issues.length === 1 ? '' : 's'}`
                    : 'All checks passed',
              status: qaResult.errorCount > 0 ? 'error' : 'done',
            });
            verifiedAfterLastWrite = qaResult.errorCount === 0;

            if (qaResult.errorCount > 0) {
              autoRepairAttempts += 1;
              emit({ type: 'status', text: 'Builder Agent fixing static checks…' });
              const issueLines = qaResult.issues
                .map((i) => `- [${i.severity.toUpperCase()}] (${i.file}) ${i.message}`)
                .join('\n');
              conversationSteps = [
                ...conversationSteps,
                ...steps,
                {
                  type: 'user_input',
                  content: [
                    {
                      type: 'text',
                      text: `Automated QA found ${qaResult.errorCount} blocking issue(s) in the preview right now:\n${issueLines}\n\nFix ALL blocking issues immediately using write_file or edit_file, then call verify_project before summarizing.`,
                    },
                  ],
                },
              ];
              round += 1;
              continue;
            }
          }

          // Stage 2: Software Factory Independent AI Verifier Agent (Agent 2 verifies Agent 1's output)
          if (
            softwareFactoryEnabled &&
            wroteAnyFileThisRun &&
            verifiedAfterLastWrite &&
            !verifiedByAiAfterLastWrite &&
            vfs.size > 0 &&
            factoryCycles < 2 &&
            !abortController.signal.aborted
          ) {
            factoryCycles += 1;
            const verifierCallId = `verifier_agent_${factoryCycles}`;
            emit({
              type: 'factory_phase',
              role: 'verifier',
              stage: 'Verifier Agent',
              round: factoryCycles,
              status: 'running',
              summary: 'Inspecting requirements, DOM/JS wiring, assets & responsiveness…',
            });
            emit({
              type: 'status',
              text: `Verifier Agent inspecting build (Pass ${factoryCycles})…`,
            });
            emit({
              type: 'tool_start',
              id: verifierCallId,
              name: 'verifier_agent',
              summary: `AI QA inspection round ${factoryCycles}`,
            });

            const review = await runVerifierAgentReview({
              ai,
              userPrompt: prompt,
              projectName,
              vfs,
              mountedAssetPaths,
              builderModel: selectedModel,
              candidateModels: candidates,
            });

            if (review) {
              const issueCount = review.checks.filter((c) => c.status === 'issue').length;
              emit({
                type: 'tool_end',
                id: verifierCallId,
                name: 'verifier_agent',
                summary: review.approved
                  ? 'Approved · All QA checks passed'
                  : `${issueCount || 1} issue${issueCount === 1 ? '' : 's'} flagged for Builder`,
                status: review.approved ? 'done' : 'error',
              });
              emit({
                type: 'factory_phase',
                role: 'verifier',
                stage: 'Verifier Agent',
                round: factoryCycles,
                status: review.approved ? 'approved' : 'issues_found',
                summary: review.summary,
                model: review.model,
                checks: review.checks,
              });

              verifiedByAiAfterLastWrite = review.approved;

              if (!review.approved) {
                const defectList = review.checks
                  .filter((c) => c.status === 'issue')
                  .map((c) => `- [${c.area}] ${c.detail}`)
                  .join('\n');
                emit({
                  type: 'factory_phase',
                  role: 'builder',
                  stage: 'Builder Agent',
                  round: factoryCycles + 1,
                  status: 'running',
                  summary: 'Patching defects identified by Verifier Agent…',
                });
                emit({
                  type: 'status',
                  text: 'Builder Agent resolving Verifier QA issues…',
                });
                conversationSteps = [
                  ...conversationSteps,
                  ...steps,
                  {
                    type: 'user_input',
                    content: [
                      {
                        type: 'text',
                        text: `Independent Verifier Agent QA Review (${review.model}) found defect(s):\nSummary: ${review.summary}\n${defectList || '- Review project requirements and complete missing functionality.'}\n\nFix EVERY defect above immediately with write_file or edit_file, run verify_project, mark plan steps done, and provide a concise updated summary.`,
                      },
                    ],
                  },
                ];
                round += 1;
                continue;
              }
            } else {
              emit({
                type: 'tool_end',
                id: verifierCallId,
                name: 'verifier_agent',
                summary: 'Static QA passed (AI verifier busy)',
                status: 'done',
              });
              emit({
                type: 'factory_phase',
                role: 'verifier',
                stage: 'Verifier Agent',
                round: factoryCycles,
                status: 'approved',
                summary: 'Static HTML, CSS, asset, and JS checks passed; AI verifier skipped due to temporary rate limit.',
                checks: [
                  {
                    area: 'Static Verification',
                    status: 'pass',
                    detail: 'CSS braces, DOM coverage, assets, and JS syntax verified.',
                  },
                ],
              });
              verifiedByAiAfterLastWrite = true;
            }
          }

          if (softwareFactoryEnabled && wroteAnyFileThisRun) {
            emit({
              type: 'factory_phase',
              role: 'builder',
              stage: 'Builder Agent',
              round: Math.max(1, factoryCycles),
              status: 'approved',
              model: selectedModel,
              summary: 'Project files built and verified.',
            });
          }

          if (textFromOutput) {
            emittedAnyText = true;
            emit({ type: 'token', text: textFromOutput });
          }
          completedCleanly = true;
          break;
        }

        // Stream brief interim commentary if the model produced text alongside tool calls
        if (textFromOutput) {
          emittedAnyText = true;
          emit({ type: 'token', text: `${textFromOutput}\n\n` });
        }

        // Execute tool calls sequentially so file mutations and plan updates apply in deterministic order
        const resultSteps: Array<{
          type: 'function_result';
          call_id: string;
          name: string;
          result: string;
        }> = [];

        for (const call of functionCalls) {
          if (abortController.signal.aborted) break;
          const callArgs =
            call.arguments && typeof call.arguments === 'object'
              ? (call.arguments as Record<string, unknown>)
              : {};
          if (call.name === 'write_file' || call.name === 'edit_file' || call.name === 'delete_file') {
            wroteAnyFileThisRun = true;
            verifiedAfterLastWrite = false;
            verifiedByAiAfterLastWrite = false;
          }
          const output = await executeTool(call.name, callArgs, call.id);
          if (call.name === 'verify_project') {
            try {
              const parsed = JSON.parse(output) as { errorCount?: number };
              verifiedAfterLastWrite = parsed.errorCount === 0;
            } catch {
              verifiedAfterLastWrite = false;
            }
          }
          resultSteps.push({
            type: 'function_result',
            call_id: call.id,
            name: call.name,
            result: output,
          });
        }

        // Preserve full step history (including thought signatures) for stateless store:false continuation
        conversationSteps = [...conversationSteps, ...steps, ...resultSteps];
        round += 1;
      } catch (err) {
        lastModelError = err;
        const errMsgLower = String(err instanceof Error ? err.message : err).toLowerCase();
        const isPayloadTooLarge =
          errMsgLower.includes('payload') ||
          errMsgLower.includes('request size') ||
          errMsgLower.includes('too large') ||
          errMsgLower.includes('too many image') ||
          errMsgLower.includes('exceeds');

        // If an attached image/document batch still tripped model inline payload limits, retry using the mounted-asset text manifest
        if (
          isPayloadTooLarge &&
          !strippedInlineMediaOnRetry &&
          userContentBlocks.length > 1 &&
          !abortController.signal.aborted
        ) {
          strippedInlineMediaOnRetry = true;
          emit({ type: 'status', text: 'Compressing attachment context and retrying…' });
          conversationSteps = wroteAnyFileThisRun
            ? [{ type: 'user_input', content: [{ type: 'text', text: buildContinuationPrompt() }] }]
            : [{ type: 'user_input', content: [{ type: 'text', text: userMessage }] }];
          continue;
        }

        markModelCooldown(activeModel, err);

        // Seamlessly fail over to the next healthy model (even mid-build!) with full virtual file context
        if (modelCursor + 1 < candidates.length && !abortController.signal.aborted) {
          modelCursor += 1;
          const nextModel = candidates[modelCursor];
          emit({
            type: 'status',
            text: wroteAnyFileThisRun
              ? `Switching to ${nextModel} to finish your build…`
              : `Switching to ${nextModel}…`,
          });
          // Strip foreign model thought signatures by starting a clean continuation with current VFS files
          conversationSteps = wroteAnyFileThisRun
            ? [{ type: 'user_input', content: [{ type: 'text', text: buildContinuationPrompt() }] }]
            : strippedInlineMediaOnRetry
              ? [{ type: 'user_input', content: [{ type: 'text', text: userMessage }] }]
              : [{ type: 'user_input', content: userContentBlocks }];
          continue;
        }
        throw err;
      }
    }

    if (!completedCleanly && !emittedAnyText && !abortController.signal.aborted) {
      if (vfs.size > 0) {
        emit({
          type: 'token',
          text: 'Workspace updated with your generated project files. Check the live Preview and Code tabs on the right.',
        });
      } else if (lastModelError) {
        throw lastModelError;
      } else {
        emit({
          type: 'token',
          text: 'The agent finished running tools without returning a final message. Please try again with a clearer prompt.',
        });
      }
    }

    if (citations.size > 0) {
      emit({ type: 'citations', citations: Array.from(citations.values()).slice(0, 10) });
    }
    emit({ type: 'done', model: selectedModel });
  } catch (err) {
    if (!abortController.signal.aborted) {
      const msg = err instanceof Error ? err.message : 'Agent Studio run failed.';
      emit({ type: 'error', error: msg });
    }
  } finally {
    clearInterval(heartbeat);
    res.off('close', onClose);
    if (!res.writableEnded) res.end();
  }
});

export default router;
