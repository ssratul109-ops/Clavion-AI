import type { MemoryCategory, MemoryItemRecord } from '../types/clavion';

export type MemoryConflictSlot =
  | 'location'
  | 'name'
  | 'profession'
  | 'language'
  | 'channel'
  | 'age'
  | 'theme'
  | 'overlap'
  | 'semantic';

export interface MemoryConflictResult {
  existing: MemoryItemRecord;
  slot: MemoryConflictSlot;
  reason: string;
}

const VALID_CATEGORIES = new Set<MemoryCategory>(['preference', 'project', 'style', 'fact']);

const SLOT_RULES: Array<{
  slot: Exclude<MemoryConflictSlot, 'overlap'>;
  reason: string;
  patterns: RegExp[];
  extractValue: RegExp[];
}> = [
  {
    slot: 'location',
    reason: 'Location / city update',
    patterns: [
      /\b(?:live(?:s)?\s+in|stay(?:s|ing)?\s+in|based\s+in|from|located\s+in|city\s+is|home(?:town)?\s+is)\b/i,
      /\b(?:thaki|thake|basha|bari|shohor)\b/i,
      /(?:থাকি|থাকে|বাসা|বাড়ি|বাড়ি|শহর|থেকে)/u,
    ],
    extractValue: [
      /\b(?:live(?:s)?\s+in|stay(?:s|ing)?\s+in|based\s+in|from|located\s+in|city\s+is|home(?:town)?\s+is)\s+([a-z\u0980-\u09ff][a-z\u0980-\u09ff\s,'-]{1,40})/i,
      /([a-z\u0980-\u09ff]{2,30})\s+(?:thaki|thake|থাকি|থাকে|শহরে|এলাকায়)/iu,
      /(?:bari|basha|শহর|বাসা|বাড়ি|বাড়ি)\s*(?:is|holo|হলো|:|-)?\s*([a-z\u0980-\u09ff][a-z\u0980-\u09ff\s,'-]{1,36})/iu,
    ],
  },
  {
    slot: 'name',
    reason: 'Name update',
    patterns: [
      /\b(?:my\s+name\s+is|call\s+me|i\s+am\s+called|user(?:'s)?\s+name\s+is|naam|nam\s+holo)\b/i,
      /(?:আমার\s+নাম|নাম\s+হলো|নাম\s*:)/u,
    ],
    extractValue: [
      /\b(?:my\s+name\s+is|call\s+me|i\s+am\s+called|user(?:'s)?\s+name\s+is|naam|nam\s+holo)\s+([a-z\u0980-\u09ff][a-z\u0980-\u09ff\s.-]{1,40})/iu,
      /(?:আমার\s+নাম|নাম\s+হলো|নাম\s*:)\s*([a-z\u0980-\u09ff][a-z\u0980-\u09ff\s.-]{1,40})/iu,
    ],
  },
  {
    slot: 'profession',
    reason: 'Work / role update',
    patterns: [
      /\b(?:work(?:s|ing)?\s+as|job\s+is|role\s+is|i\s+am\s+a(?:n)?|profession\s+is|pesha|chakri)\b/i,
      /(?:পেশা|চাকরি|কাজ\s+করি|আমি\s+একজন)/u,
    ],
    extractValue: [
      /\b(?:work(?:s|ing)?\s+as|job\s+is|role\s+is|profession\s+is)\s+([a-z\u0980-\u09ff][a-z\u0980-\u09ff\s/&,-]{1,45})/iu,
      /\b(?:i\s+am\s+an?)\s+([a-z\u0980-\u09ff][a-z\u0980-\u09ff\s/&,-]{1,45})/iu,
      /(?:পেশা|চাকরি|আমি\s+একজন)\s*[:\-]?\s*([a-z\u0980-\u09ff][a-z\u0980-\u09ff\s/&,-]{1,45})/iu,
    ],
  },
  {
    slot: 'language',
    reason: 'Language preference update',
    patterns: [
      /\b(?:prefer(?:s)?|respond\s+in|reply\s+in|speak(?:s)?\s+in|write\s+in|language\s+is|bhasha)\b.*\b(?:bangla|bengali|banglish|english|hindi|arabic|spanish|urdu)\b/i,
      /(?:বাংলায়|বাংলায়|ইংরেজিতে|বাংলিশে|ভাষা).*(?:উত্তর|কথা|লিখো|লিখবে|পছন্দ)/u,
    ],
    extractValue: [
      /\b(bangla|bengali|banglish|english|hindi|arabic|spanish|urdu)\b/i,
      /(বাংলা|ইংরেজি|বাংলিশ|হিন্দি|আরবি)/u,
    ],
  },
  {
    slot: 'channel',
    reason: 'Channel / page update',
    patterns: [
      /\b(?:youtube\s+channel|facebook\s+page|my\s+channel|channel\s+name|page\s+name)\b/i,
      /(?:ইউটিউব\s+চ্যানেল|চ্যানেলের\s+নাম|ফেসবুক\s+পেজ|পেজের\s+নাম)/u,
    ],
    extractValue: [
      /\b(?:channel(?:\s+name)?|page(?:\s+name)?)\s*(?:is|holo|:|-)?\s*["']?([a-z0-9\u0980-\u09ff][a-z0-9\u0980-\u09ff\s_.-]{1,45})/iu,
      /(?:চ্যানেল|পেজ)(?:ের\s+নাম)?\s*(?:হলো|:|-)?\s*["']?([a-z0-9\u0980-\u09ff][a-z0-9\u0980-\u09ff\s_.-]{1,45})/iu,
    ],
  },
  {
    slot: 'age',
    reason: 'Age update',
    patterns: [
      /\b(?:years?\s+old|age\s+is|boyosh)\b/i,
      /(?:বয়স|বয়স|বছর\s+বয়স|বছর\s+বয়স)/u,
    ],
    extractValue: [
      /\b(\d{1,3})\s*(?:years?\s+old|yr|yrs|bochor)\b/i,
      /\b(?:age\s+is|boyosh)\s*(\d{1,3})\b/i,
      /(?:বয়স|বয়স)\s*[:\-]?\s*(\d{1,3}|[০-৯]{1,3})/u,
    ],
  },
  {
    slot: 'theme',
    reason: 'Theme / appearance preference update',
    patterns: [
      /\b(?:prefer(?:s)?|like(?:s)?|use(?:s)?)\s+(?:dark|light)\s+(?:mode|theme)\b/i,
      /(?:ডার্ক|লাইট)\s*(?:মোড|থিম)/u,
    ],
    extractValue: [
      /\b(dark|light)\s+(?:mode|theme)\b/i,
      /(ডার্ক|লাইট)/u,
    ],
  },
];

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'user', 'users', 'their', 'they',
  'have', 'has', 'are', 'was', 'were', 'been', 'will', 'would', 'should', 'could', 'into',
  'about', 'also', 'always', 'never', 'prefer', 'prefers', 'preferred', 'likes', 'like',
  'amar', 'ami', 'tumi', 'ekhon', 'eta', 'eita', 'holo', 'ache', 'koro', 'kore', 'jano',
  'আমার', 'আমি', 'এখন', 'এটা', 'হলো', 'আছে', 'করে', 'করো',
]);

function normalizeText(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[.,!?;:"'()[\]{}]+/g, ' ')
    .replace(/\s+/g, ' ');
}

function tokenizeMeaningful(raw: string): Set<string> {
  const norm = normalizeText(raw);
  const tokens = norm.split(' ').filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
  return new Set(tokens);
}

function extractSlotValue(text: string, rule: (typeof SLOT_RULES)[number]): string | null {
  for (const re of rule.extractValue) {
    const m = text.match(re);
    if (m && m[1]) {
      return normalizeText(m[1]);
    }
  }
  return null;
}

function matchesRule(text: string, rule: (typeof SLOT_RULES)[number]): boolean {
  return rule.patterns.some((p) => p.test(text));
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const tok of a) {
    if (b.has(tok)) inter += 1;
  }
  const union = a.size + b.size - inter;
  return union === 0 ? 0 : inter / union;
}

/**
 * Detects whether a new candidate memory conflicts with or supersedes an existing saved memory
 * (e.g., "User lives in Dhaka" vs "User lives in Chattogram", or Bangla/Banglish equivalents).
 */
export function detectMemoryConflict(
  existingMemories: MemoryItemRecord[],
  candidateContent: string,
  candidateCategory: MemoryCategory,
): MemoryConflictResult | null {
  const cleanCandidate = candidateContent.trim();
  if (cleanCandidate.length < 4) return null;
  const normCandidate = normalizeText(cleanCandidate);

  // Skip exact duplicates — callers should handle deduplication separately
  if (existingMemories.some((m) => normalizeText(m.content) === normCandidate)) {
    return null;
  }

  // 1. Structured attribute/slot conflict detection (English + Banglish + Bangla)
  for (const rule of SLOT_RULES) {
    if (!matchesRule(cleanCandidate, rule)) continue;
    const candVal = extractSlotValue(cleanCandidate, rule);

    for (const mem of existingMemories) {
      if (!matchesRule(mem.content, rule)) continue;
      const memVal = extractSlotValue(mem.content, rule);
      if (candVal && memVal && candVal === memVal) {
        continue;
      }
      // Different value on the same semantic slot -> genuine conflict / update!
      if (normalizeText(mem.content) !== normCandidate) {
        return {
          existing: mem,
          slot: rule.slot,
          reason: rule.reason,
        };
      }
    }
  }

  // 2. High-overlap update within same category (catches paraphrased contradictions)
  const candTokens = tokenizeMeaningful(cleanCandidate);
  if (candTokens.size >= 2) {
    let best: { mem: MemoryItemRecord; score: number } | null = null;
    for (const mem of existingMemories) {
      if (mem.category !== candidateCategory) continue;
      const memTokens = tokenizeMeaningful(mem.content);
      const score = jaccardSimilarity(candTokens, memTokens);
      if (score >= 0.5 && score < 1 && (!best || score > best.score)) {
        best = { mem, score };
      }
    }
    if (best) {
      return {
        existing: best.mem,
        slot: 'overlap',
        reason: 'Similar existing memory',
      };
    }
  }

  return null;
}

const VALID_SLOTS = new Set<MemoryConflictSlot>([
  'location',
  'name',
  'profession',
  'language',
  'channel',
  'age',
  'theme',
  'overlap',
  'semantic',
]);

/**
 * Checks for duplicate or conflicting memories across ALL human languages (including cross-language
 * matches like English ↔ Hindi ↔ Arabic ↔ Bangla ↔ Banglish ↔ Japanese) via the server AI endpoint.
 * Falls back cleanly to fast local rule-based detection if offline or unreachable.
 */
export async function checkMemoryConflictRemote(
  existingMemories: MemoryItemRecord[],
  candidateContent: string,
  candidateCategory: MemoryCategory,
  fetchFn: (input: string, init?: RequestInit) => Promise<Response> = fetch,
): Promise<{
  conflict: MemoryConflictResult | null;
  isDuplicate: boolean;
  source: 'ai' | 'local';
}> {
  const cleanCandidate = candidateContent.trim();
  if (cleanCandidate.length < 3 || existingMemories.length === 0) {
    return { conflict: null, isDuplicate: false, source: 'local' };
  }

  const normCandidate = normalizeText(cleanCandidate);
  if (existingMemories.some((m) => normalizeText(m.content) === normCandidate)) {
    return { conflict: null, isDuplicate: true, source: 'local' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetchFn('/api/memory/check-conflict', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        candidate: cleanCandidate,
        category: candidateCategory,
        memories: existingMemories.slice(0, 80).map((m) => ({
          id: m.id,
          content: m.content,
          category: m.category,
        })),
      }),
    });
    if (!res.ok) {
      throw new Error(`Conflict API returned ${res.status}`);
    }
    const data = (await res.json().catch(() => ({}))) as {
      isDuplicate?: boolean;
      conflictId?: string | null;
      slot?: string;
      reason?: string;
    };
    if (data.isDuplicate) {
      return { conflict: null, isDuplicate: true, source: 'ai' };
    }
    if (data.conflictId) {
      const target = existingMemories.find((m) => m.id === data.conflictId);
      if (target) {
        const slot =
          data.slot && VALID_SLOTS.has(data.slot as MemoryConflictSlot)
            ? (data.slot as MemoryConflictSlot)
            : 'semantic';
        return {
          conflict: {
            existing: target,
            slot,
            reason: (data.reason || 'Updated existing memory').trim().slice(0, 80),
          },
          isDuplicate: false,
          source: 'ai',
        };
      }
    }
    return { conflict: null, isDuplicate: false, source: 'ai' };
  } catch {
    const fallback = detectMemoryConflict(existingMemories, cleanCandidate, candidateCategory);
    return { conflict: fallback, isDuplicate: false, source: 'local' };
  } finally {
    clearTimeout(timer);
  }
}

export interface MemoryBackupPayload {
  format: 'clavion-memory-backup-v1';
  exportedAt: string;
  count: number;
  memories: Array<{
    content: string;
    category: MemoryCategory;
    active: boolean;
  }>;
}

export function exportMemoriesBackupJson(memories: MemoryItemRecord[]): string {
  const payload: MemoryBackupPayload = {
    format: 'clavion-memory-backup-v1',
    exportedAt: new Date().toISOString(),
    count: memories.length,
    memories: memories.slice(0, 120).map((m) => ({
      content: m.content.trim().slice(0, 600),
      category: VALID_CATEGORIES.has(m.category) ? m.category : 'fact',
      active: m.active !== false,
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export function parseMemoriesBackupJson(
  rawJson: string,
  existingMemories: MemoryItemRecord[] = [],
): {
  items: Array<{ content: string; category: MemoryCategory; active: boolean }>;
  skippedDuplicates: number;
  error?: string;
} {
  if (!rawJson || rawJson.length > 500_000) {
    return { items: [], skippedDuplicates: 0, error: 'Backup file is empty or too large (max 500 KB).' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { items: [], skippedDuplicates: 0, error: 'Invalid JSON backup file.' };
  }

  const list = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { memories?: unknown }).memories)
      ? (parsed as { memories: unknown[] }).memories
      : null;

  if (!list) {
    return { items: [], skippedDuplicates: 0, error: 'Unrecognized backup format. Expected a memories array.' };
  }

  const seen = new Set(existingMemories.map((m) => normalizeText(m.content)));
  const items: Array<{ content: string; category: MemoryCategory; active: boolean }> = [];
  let skippedDuplicates = 0;

  for (const entry of list.slice(0, 120)) {
    if (!entry || typeof entry !== 'object') continue;
    const rawContent = typeof (entry as { content?: unknown }).content === 'string'
      ? (entry as { content: string }).content.trim().slice(0, 600)
      : '';
    if (rawContent.length < 2) continue;

    const norm = normalizeText(rawContent);
    if (seen.has(norm)) {
      skippedDuplicates += 1;
      continue;
    }
    seen.add(norm);

    const rawCat = (entry as { category?: unknown }).category;
    const category: MemoryCategory =
      typeof rawCat === 'string' && VALID_CATEGORIES.has(rawCat as MemoryCategory)
        ? (rawCat as MemoryCategory)
        : 'fact';
    const active = (entry as { active?: unknown }).active !== false;
    items.push({ content: rawContent, category, active });
  }

  return { items, skippedDuplicates };
}
