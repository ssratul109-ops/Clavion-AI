import { authFetch } from './adminApi';
import { extractDocxText, extractXlsxText } from './documentParser';

export interface NotebookChunk {
  id: string;
  page: number;
  text: string;
}

export interface ProjectNotebookDoc {
  id: string;
  projectId: string;
  name: string;
  mimeType: string;
  size: number;
  pageCount: number;
  chunks: NotebookChunk[];
  addedAtMs: number;
}

const NOTEBOOK_STORAGE_KEY = 'clavion_project_notebooks_v1';
const MAX_DOCS_PER_PROJECT = 12;
const MAX_CHUNKS_PER_DOC = 80;
const MAX_TOTAL_STORAGE_CHARS = 1_800_000;

function readNotebookStore(): Record<string, ProjectNotebookDoc[]> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(NOTEBOOK_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, ProjectNotebookDoc[]>) : {};
  } catch {
    return {};
  }
}

function writeNotebookStore(store: Record<string, ProjectNotebookDoc[]>): void {
  if (typeof window === 'undefined') return;
  try {
    let serialized = JSON.stringify(store);
    if (serialized.length > MAX_TOTAL_STORAGE_CHARS) {
      // Trim oldest documents across projects if storage gets close to browser quota
      const allEntries: Array<{ projectId: string; docId: string; addedAtMs: number }> = [];
      for (const [pid, docs] of Object.entries(store)) {
        for (const d of docs) {
          allEntries.push({ projectId: pid, docId: d.id, addedAtMs: d.addedAtMs || 0 });
        }
      }
      allEntries.sort((a, b) => a.addedAtMs - b.addedAtMs);
      for (const victim of allEntries) {
        if (serialized.length <= MAX_TOTAL_STORAGE_CHARS) break;
        store[victim.projectId] = (store[victim.projectId] || []).filter(
          (d) => d.id !== victim.docId,
        );
        serialized = JSON.stringify(store);
      }
    }
    window.localStorage.setItem(NOTEBOOK_STORAGE_KEY, serialized);
  } catch {
    // Ignore localStorage quota failures cleanly
  }
}

export function getProjectNotebookDocs(projectId: string): ProjectNotebookDoc[] {
  if (!projectId) return [];
  const store = readNotebookStore();
  return Array.isArray(store[projectId]) ? store[projectId] : [];
}

export function upsertProjectNotebookDoc(doc: ProjectNotebookDoc): ProjectNotebookDoc[] {
  const store = readNotebookStore();
  const existing = Array.isArray(store[doc.projectId]) ? store[doc.projectId] : [];
  const filtered = existing.filter((d) => d.name.toLowerCase() !== doc.name.toLowerCase());
  const next = [doc, ...filtered].slice(0, MAX_DOCS_PER_PROJECT);
  store[doc.projectId] = next;
  writeNotebookStore(store);
  return next;
}

export function removeProjectNotebookProject(projectId: string): void {
  const store = readNotebookStore();
  if (projectId in store) {
    delete store[projectId];
    writeNotebookStore(store);
  }
}

export function splitTextIntoNotebookChunks(rawText: string, chunkSize = 850): NotebookChunk[] {
  const clean = rawText.replace(/\r\n/g, '\n').trim();
  if (!clean) return [];
  const paragraphs = clean.split(/\n{2,}/);
  const chunks: NotebookChunk[] = [];
  let buffer = '';
  let pageNum = 1;

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) continue;
    const explicitPageMatch = trimmed.match(/^\[?(?:page|p\.?)\s*(\d{1,4})\]?[:\s-]*/i);
    const parsedExplicitPage = explicitPageMatch ? Number(explicitPageMatch[1]) : NaN;
    const hasExplicitPage = Number.isFinite(parsedExplicitPage) && parsedExplicitPage > 0;

    if ((buffer + '\n\n' + trimmed).length > chunkSize && buffer.trim()) {
      chunks.push({
        id: `chk_${chunks.length + 1}`,
        page: pageNum,
        text: buffer.trim().slice(0, 1200),
      });
      buffer = trimmed;
      if (hasExplicitPage) {
        pageNum = parsedExplicitPage;
      } else if (chunks.length % 2 === 0) {
        pageNum += 1;
      }
    } else {
      if (!buffer && hasExplicitPage) {
        pageNum = parsedExplicitPage;
      }
      buffer = buffer ? `${buffer}\n\n${trimmed}` : trimmed;
    }
    if (chunks.length >= MAX_CHUNKS_PER_DOC) break;
  }

  if (buffer.trim() && chunks.length < MAX_CHUNKS_PER_DOC) {
    chunks.push({
      id: `chk_${chunks.length + 1}`,
      page: pageNum,
      text: buffer.trim().slice(0, 1200),
    });
  }

  return chunks;
}

export async function indexFileIntoProjectNotebook(
  projectId: string,
  file: File,
): Promise<ProjectNotebookDoc> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const mime = (file.type || '').toLowerCase();

  if (mime === 'application/pdf' || ext === 'pdf') {
    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        resolve(result.split(',')[1] || '');
      };
      reader.onerror = () => reject(new Error('Failed to read PDF file.'));
      reader.readAsDataURL(file);
    });

    const res = await authFetch('/api/project/index-document', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: file.name,
        mimeType: 'application/pdf',
        dataBase64: base64,
      }),
    });

    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errData.error || `Failed to index PDF (${res.status})`);
    }

    const parsed = (await res.json().catch(() => ({}))) as {
      pages?: Array<{ page: number; text: string }>;
      pageCount?: number;
    };
    const pages = Array.isArray(parsed.pages) ? parsed.pages : [];
    const chunks: NotebookChunk[] = pages
      .filter((p) => typeof p.text === 'string' && p.text.trim().length > 0)
      .slice(0, MAX_CHUNKS_PER_DOC)
      .map((p, idx) => ({
        id: `pg_${idx + 1}`,
        page: Math.max(1, Math.round(Number(p.page) || idx + 1)),
        text: p.text.trim().slice(0, 1400),
      }));

    if (chunks.length === 0) {
      throw new Error(`No readable text could be extracted from ${file.name}.`);
    }

    const doc: ProjectNotebookDoc = {
      id: `nb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      projectId,
      name: file.name,
      mimeType: 'application/pdf',
      size: file.size,
      pageCount: Math.max(chunks.length, parsed.pageCount || chunks.length),
      chunks,
      addedAtMs: Date.now(),
    };
    upsertProjectNotebookDoc(doc);
    return doc;
  }

  let extractedText = '';
  if (
    ext === 'docx' ||
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    extractedText = await extractDocxText(file);
  } else if (
    ext === 'xlsx' ||
    mime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ) {
    extractedText = await extractXlsxText(file);
  } else {
    extractedText = await file.text();
  }

  const chunks = splitTextIntoNotebookChunks(extractedText.slice(0, 120_000));
  if (chunks.length === 0) {
    throw new Error(`No readable text found in ${file.name}.`);
  }

  const doc: ProjectNotebookDoc = {
    id: `nb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    projectId,
    name: file.name,
    mimeType: mime || 'text/plain',
    size: file.size,
    pageCount: chunks[chunks.length - 1]?.page || 1,
    chunks,
    addedAtMs: Date.now(),
  };
  upsertProjectNotebookDoc(doc);
  return doc;
}

export async function indexAttachmentPayloadIntoProjectNotebook(
  projectId: string,
  att: { name: string; mimeType: string; size: number; dataBase64?: string; textContent?: string },
): Promise<ProjectNotebookDoc | null> {
  const ext = att.name.split('.').pop()?.toLowerCase() || '';
  const mime = (att.mimeType || '').toLowerCase();
  const isPdf = mime === 'application/pdf' || ext === 'pdf';

  if (att.textContent && att.textContent.trim().length >= 30) {
    const chunks = splitTextIntoNotebookChunks(att.textContent.slice(0, 120_000));
    if (chunks.length === 0) return null;
    const doc: ProjectNotebookDoc = {
      id: `nb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      projectId,
      name: att.name,
      mimeType: att.mimeType || 'text/plain',
      size: att.size,
      pageCount: chunks[chunks.length - 1]?.page || 1,
      chunks,
      addedAtMs: Date.now(),
    };
    upsertProjectNotebookDoc(doc);
    return doc;
  }

  if (isPdf && att.dataBase64) {
    const res = await authFetch('/api/project/index-document', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: att.name,
        mimeType: 'application/pdf',
        dataBase64: att.dataBase64,
      }),
    });
    if (!res.ok) return null;
    const parsed = (await res.json().catch(() => ({}))) as {
      pages?: Array<{ page: number; text: string }>;
      pageCount?: number;
    };
    const chunks: NotebookChunk[] = (parsed.pages || [])
      .filter((p) => typeof p.text === 'string' && p.text.trim().length > 0)
      .slice(0, MAX_CHUNKS_PER_DOC)
      .map((p, idx) => ({
        id: `pg_${idx + 1}`,
        page: Math.max(1, Math.round(Number(p.page) || idx + 1)),
        text: p.text.trim().slice(0, 1400),
      }));
    if (chunks.length === 0) return null;
    const doc: ProjectNotebookDoc = {
      id: `nb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      projectId,
      name: att.name,
      mimeType: 'application/pdf',
      size: att.size,
      pageCount: Math.max(chunks.length, parsed.pageCount || chunks.length),
      chunks,
      addedAtMs: Date.now(),
    };
    upsertProjectNotebookDoc(doc);
    return doc;
  }

  return null;
}

function tokenizeQuery(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

export function isQuizOrStudyRequest(prompt: string): boolean {
  return /\b(quiz|mcq|flashcard|flashcards|mock\s*test|exam|practice\s*questions?|revision|cheat\s*sheet|question\s*bank)\b|কুইজ|প্রশ্ন|মডেল\s*টেস্ট|ফ্ল্যাশকার্ড|এমসিকিউ|সাজেশন/i.test(
    prompt,
  );
}

export function buildNotebookContextForPrompt(
  projectId: string,
  prompt: string,
  maxChars = 11500,
): string {
  const docs = getProjectNotebookDocs(projectId);
  if (docs.length === 0) return '';

  const terms = tokenizeQuery(prompt);
  const quizMode = isQuizOrStudyRequest(prompt);

  const scored: Array<{ docName: string; page: number; text: string; score: number }> = [];
  for (const doc of docs) {
    const nameLower = doc.name.toLowerCase();
    for (const chunk of doc.chunks) {
      const hay = chunk.text.toLowerCase();
      let score = 0;
      for (const term of terms) {
        if (hay.includes(term)) score += 3;
        if (nameLower.includes(term)) score += 2;
      }
      // Explicit page number request boost (e.g. "page 4", "পৃষ্ঠা ৪")
      const pageAsk = prompt.match(/\b(?:page|pg|p\.?)\s*(\d{1,4})\b|পৃষ্ঠা\s*(\d{1,4})/i);
      if (pageAsk) {
        const askedPage = Number(pageAsk[1] || pageAsk[2]);
        if (askedPage === chunk.page) score += 25;
      }
      // If user asks for a quiz/summary across the whole notebook, ensure every doc has balanced coverage
      if (score === 0 && (quizMode || terms.length <= 2)) {
        score = chunk.page <= 4 ? 1.5 : 0.5;
      }
      if (score > 0) {
        scored.push({ docName: doc.name, page: chunk.page, text: chunk.text, score });
      }
    }
  }

  // Always fallback to leading pages if query used unfamiliar wording
  if (scored.length === 0) {
    for (const doc of docs) {
      for (const chunk of doc.chunks.slice(0, 3)) {
        scored.push({ docName: doc.name, page: chunk.page, text: chunk.text, score: 1 });
      }
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const selected: typeof scored = [];
  let total = 0;

  for (const item of scored) {
    const entry = `[Source: ${item.docName} | Page ${item.page}]\n${item.text}`;
    if (total + entry.length > maxChars) continue;
    selected.push(item);
    total += entry.length;
    if (selected.length >= 12) break;
  }

  if (selected.length === 0) return '';

  const docList = docs.map((d) => `${d.name} (${d.pageCount}p)`).join(', ');
  const header = [
    `Project Knowledge Notebook (${docs.length} indexed source(s): ${docList}):`,
    'Citation Rule: Cite specific source facts inline as [filename, p.X] whenever answering from these excerpts.',
    quizMode
      ? 'Study/Quiz Rule: Generate rich MCQ or Flashcard study items grounded in the sources, wrapping each answer + explanation inside <details><summary>Show Answer</summary>...</details> so the user can test themselves interactively.'
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const body = selected
    .map((s) => `[Source: ${s.docName} | Page ${s.page}]\n${s.text}`)
    .join('\n\n---\n\n');

  return `${header}\n\n${body}`;
}
