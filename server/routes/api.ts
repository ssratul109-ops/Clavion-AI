import express, { type Request, type Response } from 'express';
import { Type } from '@google/genai';
import type {
  AttachmentPayload,
  DecisionAuditResult,
  IntelligenceMode,
  StreamEvent,
  ToolPreset,
  VoiceCatalogItem,
} from '../../src/types/clavion.ts';
import {
  CLAVION_FALLBACK_MODELS,
  CLAVION_MODELS,
  generateContentWithModelFallback,
  getAiClient,
  getDecisionsClient,
  getLiveClient,
  getTranscribeClient,
  getTtsClient,
} from '../ai/config.ts';
import {
  extractUrls,
  generateConversationTitle,
  runClavionStream,
  type HistoryTurn,
  type MemoryContextItem,
} from '../ai/engine.ts';

const router = express.Router();

const ALLOWED_MODES = new Set<IntelligenceMode>([
  'auto',
  'deep_think',
  'research',
  'expert',
  'creative',
]);

const ALLOWED_TOOL_PRESETS = new Set<ToolPreset>(['auto', 'search', 'python', 'maps']);

const ALLOWED_ATTACHMENT_MIMES = new Set<string>([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
]);

const MAX_ATTACHMENTS = 5;
const MAX_SINGLE_FILE_BYTES = 12 * 1024 * 1024;
const MAX_TOTAL_BINARY_BYTES = 16 * 1024 * 1024;
const BASE64_PATTERN = /^[A-Za-z0-9+/=\s]+$/;

// Bounded sliding-window in-memory rate limiter per IP
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(req: Request, maxRequests: number, windowMs: number): boolean {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const bucketKey = `${ip}:${req.path}`;
  const now = Date.now();

  if (rateBuckets.size > 400) {
    for (const [key, entry] of rateBuckets.entries()) {
      if (now > entry.resetAt) {
        rateBuckets.delete(key);
      }
    }
  }

  const bucket = rateBuckets.get(bucketKey);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(bucketKey, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= maxRequests) {
    return false;
  }
  bucket.count += 1;
  return true;
}

function formatGeminiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('GEMINI_API_KEY')) {
    return {
      status: 500,
      message:
        'Server GEMINI_API_KEY is not configured. Add GEMINI_API_KEY in AI Studio Settings > Secrets (or in your host Environment Variables on Render), then redeploy/reload.',
    };
  }
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('403')) {
    return {
      status: 403,
      message:
        'API key was rejected by Gemini. Verify GEMINI_API_KEY in AI Studio Settings > Secrets or your host Environment Variables.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    const zeroQuota = /limit:\s*0\b/i.test(raw) || /billing/i.test(raw);
    return {
      status: 429,
      message: zeroQuota
        ? 'Gemini API quota exhausted for this key (limit: 0 or billing required). Check your API quota in Google AI Studio / Settings > Secrets.'
        : 'Rate or quota limit reached on Gemini API. Please wait a moment and try again.',
    };
  }
  if (raw.includes('UNAVAILABLE') || raw.includes('503') || raw.includes('high demand')) {
    return {
      status: 503,
      message: 'Gemini servers are experiencing temporary high demand. Please retry in a few seconds.',
    };
  }
  if (raw.includes('timed out') || raw.includes('AbortError')) {
    return {
      status: 504,
      message: 'The intelligence request timed out. Please retry.',
    };
  }
  return {
    status: 500,
    message: raw || 'An unexpected error occurred while contacting Gemini.',
  };
}

function validateAttachments(raw: unknown): {
  attachments: AttachmentPayload[];
  error?: string;
} {
  if (raw === undefined || raw === null) return { attachments: [] };
  if (!Array.isArray(raw)) {
    return { attachments: [], error: 'Attachments must be an array.' };
  }
  if (raw.length > MAX_ATTACHMENTS) {
    return { attachments: [], error: `Maximum ${MAX_ATTACHMENTS} attachments allowed per message.` };
  }

  const validated: AttachmentPayload[] = [];
  let totalBinaryBytes = 0;

  for (const item of raw) {
    if (!item || typeof item !== 'object') {
      return { attachments: [], error: 'Malformed attachment entry.' };
    }
    const att = item as Partial<AttachmentPayload>;
    if (typeof att.name !== 'string' || !att.name.trim()) {
      return { attachments: [], error: 'Attachment name is required.' };
    }
    if (typeof att.mimeType !== 'string' || !att.mimeType.trim()) {
      return { attachments: [], error: 'Attachment mimeType is required.' };
    }
    const cleanMime = att.mimeType.split(';')[0].trim().toLowerCase();

    if (typeof att.textContent === 'string') {
      const byteEstimate = Buffer.byteLength(att.textContent, 'utf8');
      if (byteEstimate > MAX_SINGLE_FILE_BYTES) {
        return { attachments: [], error: `${att.name} exceeds the 12 MB text attachment limit.` };
      }
      validated.push({
        name: att.name.trim().slice(0, 200),
        mimeType: cleanMime.slice(0, 120),
        size:
          typeof att.size === 'number' && att.size >= 0
            ? Math.min(att.size, MAX_SINGLE_FILE_BYTES)
            : byteEstimate,
        textContent: att.textContent.slice(0, 50000),
      });
      continue;
    }

    if (typeof att.dataBase64 === 'string') {
      if (!ALLOWED_ATTACHMENT_MIMES.has(cleanMime)) {
        return { attachments: [], error: `Unsupported attachment format: ${cleanMime}` };
      }
      const compactBase64 = att.dataBase64.replace(/\s+/g, '');
      if (!compactBase64 || !BASE64_PATTERN.test(compactBase64)) {
        return { attachments: [], error: `${att.name} has invalid binary encoding.` };
      }
      const approxBytes = Math.floor((compactBase64.length * 3) / 4);
      if (
        approxBytes > MAX_SINGLE_FILE_BYTES ||
        (typeof att.size === 'number' && att.size > MAX_SINGLE_FILE_BYTES)
      ) {
        return { attachments: [], error: `${att.name} exceeds the 12 MB file size limit.` };
      }
      totalBinaryBytes += approxBytes;
      if (totalBinaryBytes > MAX_TOTAL_BINARY_BYTES) {
        return {
          attachments: [],
          error: 'Combined binary attachments exceed the 16 MB request limit.',
        };
      }
      validated.push({
        name: att.name.trim().slice(0, 200),
        mimeType: cleanMime,
        size: approxBytes,
        dataBase64: compactBase64,
      });
      continue;
    }

    return { attachments: [], error: `Attachment ${att.name} is missing content.` };
  }

  return { attachments: validated };
}

router.get('/health', (_req: Request, res: Response) => {
  res.json({ ok: true, service: 'clavion-ai' });
});

router.post('/chat/stream', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 40, 60_000)) {
    res.status(429).json({ error: 'Too many requests. Please slow down briefly.' });
    return;
  }

  const body = (req.body || {}) as {
    prompt?: unknown;
    mode?: unknown;
    history?: unknown;
    attachments?: unknown;
    memories?: unknown;
    customInstructions?: unknown;
    memoryEnabled?: unknown;
    toolPreset?: unknown;
    userLocation?: unknown;
    thinkingOverride?: unknown;
  };

  if (typeof body.prompt !== 'string' || !body.prompt.trim()) {
    res.status(400).json({ error: 'A non-empty prompt is required.' });
    return;
  }

  const { attachments, error: attachmentError } = validateAttachments(body.attachments);
  if (attachmentError) {
    res.status(400).json({ error: attachmentError });
    return;
  }

  const prompt = body.prompt.trim().slice(0, 32000);
  const mode: IntelligenceMode =
    typeof body.mode === 'string' && ALLOWED_MODES.has(body.mode as IntelligenceMode)
      ? (body.mode as IntelligenceMode)
      : 'auto';

  const toolPreset: ToolPreset =
    typeof body.toolPreset === 'string' && ALLOWED_TOOL_PRESETS.has(body.toolPreset as ToolPreset)
      ? (body.toolPreset as ToolPreset)
      : 'auto';

  let userLocation: { latitude: number; longitude: number } | undefined;
  if (body.userLocation && typeof body.userLocation === 'object') {
    const loc = body.userLocation as { latitude?: unknown; longitude?: unknown };
    if (
      typeof loc.latitude === 'number' &&
      typeof loc.longitude === 'number' &&
      Number.isFinite(loc.latitude) &&
      Number.isFinite(loc.longitude) &&
      loc.latitude >= -90 &&
      loc.latitude <= 90 &&
      loc.longitude >= -180 &&
      loc.longitude <= 180
    ) {
      userLocation = { latitude: loc.latitude, longitude: loc.longitude };
    }
  }

  const thinkingOverride =
    body.thinkingOverride === 'minimal' ||
    body.thinkingOverride === 'low' ||
    body.thinkingOverride === 'medium' ||
    body.thinkingOverride === 'high' ||
    body.thinkingOverride === 'xhigh'
      ? body.thinkingOverride
      : undefined;

  const history: HistoryTurn[] = Array.isArray(body.history)
    ? body.history
        .filter(
          (item): item is HistoryTurn =>
            Boolean(item) &&
            typeof item === 'object' &&
            (item.role === 'user' || item.role === 'assistant') &&
            typeof item.content === 'string',
        )
        .slice(-32)
    : [];

  const memories: MemoryContextItem[] = Array.isArray(body.memories)
    ? body.memories
        .filter(
          (item): item is MemoryContextItem =>
            Boolean(item) &&
            typeof item === 'object' &&
            typeof item.content === 'string' &&
            (item.category === 'preference' ||
              item.category === 'fact' ||
              item.category === 'project' ||
              item.category === 'style'),
        )
        .slice(0, 30)
    : [];

  const customInstructions =
    typeof body.customInstructions === 'string' ? body.customInstructions.slice(0, 2000) : '';
  const memoryEnabled = body.memoryEnabled !== false;

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const abortController = new AbortController();
  const timeoutHandle = setTimeout(() => {
    abortController.abort(new Error('Streaming response timed out.'));
  }, 90_000);

  let clientClosed = false;
  const onDisconnect = () => {
    if (res.writableFinished) return;
    clientClosed = true;
    abortController.abort(new Error('Client disconnected'));
  };
  req.on('aborted', onDisconnect);
  res.on('close', onDisconnect);

  const emit = (event: StreamEvent) => {
    if (clientClosed || res.writableEnded) return;
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  };

  try {
    await runClavionStream(
      {
        prompt,
        mode,
        history,
        attachments,
        memories,
        customInstructions,
        memoryEnabled,
        toolPreset,
        userLocation,
        thinkingOverride,
        signal: abortController.signal,
      },
      emit,
    );
  } catch (error) {
    if (!clientClosed) {
      const formatted = formatGeminiError(error);
      emit({ type: 'error', error: formatted.message });
    }
  } finally {
    clearTimeout(timeoutHandle);
    req.off('aborted', onDisconnect);
    res.off('close', onDisconnect);
    if (!clientClosed && !res.writableEnded) {
      res.end();
    }
  }
});

router.post('/chat/title', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 30, 60_000)) {
    res.status(429).json({ error: 'Too many requests.' });
    return;
  }
  const { prompt, reply } = (req.body || {}) as { prompt?: unknown; reply?: unknown };
  if (typeof prompt !== 'string' || !prompt.trim()) {
    res.status(400).json({ error: 'Prompt is required.' });
    return;
  }
  try {
    const title = await generateConversationTitle(
      prompt,
      typeof reply === 'string' ? reply : '',
    );
    res.json({ title });
  } catch {
    res.json({ title: prompt.trim().slice(0, 56) });
  }
});

// 1. Multimodal Semantic Embeddings (gemini-embedding-2)
router.post('/embeddings', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 30, 60_000)) {
    res.status(429).json({ error: 'Too many embedding requests.' });
    return;
  }

  const { texts } = (req.body || {}) as { texts?: unknown };
  if (!Array.isArray(texts) || texts.length === 0 || texts.length > 64) {
    res.status(400).json({ error: 'Provide between 1 and 64 text strings to embed.' });
    return;
  }

  const cleanedTexts: string[] = [];
  for (const item of texts) {
    if (typeof item !== 'string' || !item.trim()) {
      res.status(400).json({ error: 'Every item in texts must be a non-empty string.' });
      return;
    }
    cleanedTexts.push(item.trim().slice(0, 8000));
  }

  try {
    const ai = getAiClient();
    const embeddings: number[][] = [];
    for (const text of cleanedTexts) {
      const result = await ai.models.embedContent({
        model: CLAVION_MODELS.embedding,
        contents: text,
      });
      const values = result.embeddings?.[0]?.values ?? [];
      embeddings.push(values);
    }
    res.json({ model: CLAVION_MODELS.embedding, embeddings });
  } catch (error) {
    const formatted = formatGeminiError(error);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 2. Calibrated Zero-Output-Token Decisions API (gemini-decision-1, v1beta)
router.post('/decisions/analyze', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 25, 60_000)) {
    res.status(429).json({ error: 'Too many decision audit requests.' });
    return;
  }

  const body = (req.body || {}) as {
    mode?: unknown;
    input?: unknown;
    question?: unknown;
    questionType?: unknown;
    options?: unknown;
    rubric?: unknown;
  };

  if (typeof body.input !== 'string' || !body.input.trim()) {
    res.status(400).json({ error: 'Non-empty input text is required for decision analysis.' });
    return;
  }

  const cleanInput = body.input.trim().slice(0, 24000);
  const analysisMode = body.mode === 'custom' ? 'custom' : 'response_audit';

  try {
    const decisionsAi = getDecisionsClient();

    if (analysisMode === 'response_audit') {
      const factualityCriteria = [
        'Unsupported or speculative claims with gaps',
        'Mostly reasonable but lacks concrete grounding',
        'Clear, accurate, well-structured reasoning',
        'Highly rigorous, verified, and directly actionable',
      ];
      const completenessCriteria = [
        'Incomplete or misses the main question',
        'Addresses core question briefly',
        'Thorough coverage with edge cases or context',
      ];

      const result = await decisionsAi.decisions.create({
        model: CLAVION_MODELS.decision,
        input: cleanInput,
        questions: {
          factuality: {
            type: 'score',
            instructions: 'Rate the factual rigor, clarity, and internal consistency of this AI response.',
            criteria: factualityCriteria,
          },
          completeness: {
            type: 'score',
            instructions: 'Rate how completely and helpfully this response resolves complex user needs.',
            criteria: completenessCriteria,
          },
          groundedness: {
            type: 'noul',
            instructions: 'Does this response communicate verified reasoning clearly without unsupported fabrication?',
            criteria: {
              true_description: 'Clear, grounded, and transparent about assumptions or facts.',
              false_description: 'Makes unverified leaps or fabricates unsupported details.',
            },
          },
        },
      });

      const fact = result.answers?.factuality;
      const comp = result.answers?.completeness;
      const ground = result.answers?.groundedness;

      const audit: DecisionAuditResult = {
        factuality:
          fact?.type === 'score'
            ? {
                score: Number(fact.score.toFixed(2)),
                normalized: Number((fact.score / (factualityCriteria.length - 1)).toFixed(2)),
                confidence: Number(fact.confidence.toFixed(2)),
                label:
                  factualityCriteria[
                    Math.min(factualityCriteria.length - 1, Math.max(0, Math.round(fact.score)))
                  ],
              }
            : { score: 0, normalized: 0, confidence: 0, label: 'Unavailable' },
        completeness:
          comp?.type === 'score'
            ? {
                score: Number(comp.score.toFixed(2)),
                normalized: Number((comp.score / (completenessCriteria.length - 1)).toFixed(2)),
                confidence: Number(comp.confidence.toFixed(2)),
                label:
                  completenessCriteria[
                    Math.min(completenessCriteria.length - 1, Math.max(0, Math.round(comp.score)))
                  ],
              }
            : { score: 0, normalized: 0, confidence: 0, label: 'Unavailable' },
        groundedness:
          ground?.type === 'noul'
            ? {
                probability: Number(ground.noul.toFixed(2)),
                confidence: Number(ground.confidence.toFixed(2)),
              }
            : { probability: 0.5, confidence: 0.5 },
      };

      res.json({ model: CLAVION_MODELS.decision, audit });
      return;
    }

    // Custom Workbench decision mode
    if (typeof body.question !== 'string' || !body.question.trim()) {
      res.status(400).json({ error: 'A question prompt is required for custom decision analysis.' });
      return;
    }
    const qText = body.question.trim().slice(0, 1000);
    const qType =
      body.questionType === 'choice' || body.questionType === 'score' ? body.questionType : 'noul';

    if (qType === 'choice') {
      const rawOpts = Array.isArray(body.options) ? body.options : [];
      const entries: Record<string, string> = {};
      for (const opt of rawOpts.slice(0, 12)) {
        if (typeof opt === 'string' && opt.trim()) {
          const key = opt
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9_]+/g, '_')
            .replace(/^_+|_+$/g, '')
            .slice(0, 48);
          if (key) entries[key] = opt.trim().slice(0, 200);
        }
      }
      if (Object.keys(entries).length < 2) {
        res.status(400).json({ error: 'Choice analysis requires at least 2 distinct options.' });
        return;
      }
      const result = await decisionsAi.decisions.create({
        model: CLAVION_MODELS.decision,
        input: cleanInput,
        questions: {
          decision: {
            type: 'choice',
            instructions: qText,
            criteria: entries,
          },
        },
      });
      res.json({ model: CLAVION_MODELS.decision, answer: result.answers?.decision ?? null });
      return;
    }

    if (qType === 'score') {
      const rubric = Array.isArray(body.rubric)
        ? body.rubric.filter((r): r is string => typeof r === 'string' && r.trim().length > 0).slice(0, 10)
        : [];
      if (rubric.length < 2) {
        res.status(400).json({ error: 'Rubric scoring requires 2 to 10 ordered level descriptions.' });
        return;
      }
      const result = await decisionsAi.decisions.create({
        model: CLAVION_MODELS.decision,
        input: cleanInput,
        questions: {
          decision: {
            type: 'score',
            instructions: qText,
            criteria: rubric,
          },
        },
      });
      res.json({ model: CLAVION_MODELS.decision, answer: result.answers?.decision ?? null });
      return;
    }

    const result = await decisionsAi.decisions.create({
      model: CLAVION_MODELS.decision,
      input: cleanInput,
      questions: {
        decision: {
          type: 'noul',
          instructions: qText,
        },
      },
    });
    res.json({ model: CLAVION_MODELS.decision, answer: result.answers?.decision ?? null });
  } catch (error) {
    const formatted = formatGeminiError(error);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 3. Structured JSON Schema Extraction + URL Context (gemini-4-hydrogen)
router.post('/structured', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 20, 60_000)) {
    res.status(429).json({ error: 'Too many structured extraction requests.' });
    return;
  }

  const { input, preset } = (req.body || {}) as { input?: unknown; preset?: unknown };
  if (typeof input !== 'string' || !input.trim()) {
    res.status(400).json({ error: 'Input text or URL is required.' });
    return;
  }

  const cleanInput = input.trim().slice(0, 28000);
  const urls = extractUrls(cleanInput);
  const selectedPreset =
    preset === 'decision_matrix' || preset === 'data_table' || preset === 'code_audit'
      ? preset
      : 'action_plan';

  const schemaByPreset = {
    action_plan: {
      type: Type.OBJECT,
      properties: {
        summary: { type: Type.STRING },
        keyInsights: { type: Type.ARRAY, items: { type: Type.STRING } },
        actionItems: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              step: { type: Type.STRING },
              priority: { type: Type.STRING, enum: ['high', 'medium', 'low'] },
              ownerOrRole: { type: Type.STRING },
            },
            required: ['step', 'priority', 'ownerOrRole'],
          },
        },
        risks: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ['summary', 'keyInsights', 'actionItems', 'risks'],
    },
    decision_matrix: {
      type: Type.OBJECT,
      properties: {
        topic: { type: Type.STRING },
        recommendation: { type: Type.STRING },
        options: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              pros: { type: Type.ARRAY, items: { type: Type.STRING } },
              cons: { type: Type.ARRAY, items: { type: Type.STRING } },
              bestFor: { type: Type.STRING },
            },
            required: ['name', 'pros', 'cons', 'bestFor'],
          },
        },
      },
      required: ['topic', 'recommendation', 'options'],
    },
    data_table: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        columns: { type: Type.ARRAY, items: { type: Type.STRING } },
        rows: {
          type: Type.ARRAY,
          items: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
      },
      required: ['title', 'columns', 'rows'],
    },
    code_audit: {
      type: Type.OBJECT,
      properties: {
        overallRating: { type: Type.STRING, enum: ['strong', 'needs_attention', 'critical'] },
        summary: { type: Type.STRING },
        findings: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              severity: { type: Type.STRING, enum: ['high', 'medium', 'low'] },
              category: { type: Type.STRING },
              issue: { type: Type.STRING },
              fix: { type: Type.STRING },
            },
            required: ['severity', 'category', 'issue', 'fix'],
          },
        },
      },
      required: ['overallRating', 'summary', 'findings'],
    },
  };

  try {
    const ai = getAiClient();
    const response = await generateContentWithModelFallback(
      CLAVION_FALLBACK_MODELS.primaryChain,
      (model) =>
        ai.models.generateContent({
          model,
          contents: `Analyze the following content and extract structured output strictly matching the requested schema:\n\n${cleanInput}`,
          config: {
            responseMimeType: 'application/json',
            responseSchema: schemaByPreset[selectedPreset],
            ...(urls.length > 0 ? { tools: [{ urlContext: {} }] } : {}),
          },
        }),
    );
    const parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
    res.json({ preset: selectedPreset, data: parsed });
  } catch (error) {
    const formatted = formatGeminiError(error);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 4. Dynamic Gemini Preset Voice Directory (liveAi.voices.list)
let cachedVoices: { items: VoiceCatalogItem[]; fetchedAt: number } | null = null;

router.get('/audio/voices', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 40, 60_000)) {
    res.status(429).json({ error: 'Too many voice catalog requests.' });
    return;
  }

  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const gender = typeof req.query.gender === 'string' ? req.query.gender.trim().toLowerCase() : '';

  try {
    const now = Date.now();
    if (!cachedVoices || now - cachedVoices.fetchedAt > 15 * 60_000) {
      const liveAi = getLiveClient();
      const resp = await liveAi.voices.list({
        type: ['prebuilt'],
        page_size: 100,
      });
      const items: VoiceCatalogItem[] = (resp.voices ?? []).map((v) => ({
        id: String(v.id || v.display_name || ''),
        display_name: String(v.display_name || v.id || ''),
        description: v.description ? String(v.description) : undefined,
        gender: v.gender ? String(v.gender) : undefined,
        language_code: v.language_code ? String(v.language_code) : undefined,
        accent: v.accent ? String(v.accent) : undefined,
      })).filter((v) => Boolean(v.id));

      cachedVoices = { items, fetchedAt: now };
    }

    const filtered = cachedVoices.items.filter((v) => {
      if (gender && (v.gender || '').toLowerCase() !== gender) return false;
      if (search) {
        const hay = `${v.id} ${v.display_name} ${v.description || ''} ${v.accent || ''} ${v.language_code || ''}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    res.json({ voices: filtered });
  } catch (error) {
    const formatted = formatGeminiError(error);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 5. Recorded Audio Transcription (gemini-3.5-transcribe)
router.post('/audio/transcribe', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 20, 60_000)) {
    res.status(429).json({ error: 'Too many audio requests.' });
    return;
  }

  const { audioBase64, mimeType } = (req.body || {}) as {
    audioBase64?: unknown;
    mimeType?: unknown;
  };

  if (typeof audioBase64 !== 'string' || !audioBase64.trim() || typeof mimeType !== 'string') {
    res.status(400).json({ error: 'Audio payload and mimeType are required.' });
    return;
  }

  const normalizedMime = mimeType.split(';')[0].trim().toLowerCase();
  const allowedAudioMimes = new Set([
    'audio/webm',
    'audio/mp4',
    'audio/mpeg',
    'audio/mp3',
    'audio/wav',
    'audio/ogg',
  ]);

  if (!allowedAudioMimes.has(normalizedMime)) {
    res.status(400).json({ error: `Unsupported audio format: ${normalizedMime}` });
    return;
  }

  const compactAudio = audioBase64.replace(/\s+/g, '');
  if (!BASE64_PATTERN.test(compactAudio)) {
    res.status(400).json({ error: 'Malformed audio encoding.' });
    return;
  }

  if (compactAudio.length > 12 * 1024 * 1024) {
    res.status(400).json({ error: 'Audio recording is too large.' });
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('Transcription timed out')), 25_000);
  try {
    const transcribeAi = getTranscribeClient();
    const response = await generateContentWithModelFallback(
      CLAVION_FALLBACK_MODELS.transcribeChain,
      (model) =>
        transcribeAi.models.generateContent({
          model,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: normalizedMime,
                  data: compactAudio,
                },
              },
              { text: 'Transcribe this spoken audio accurately into plain text.' },
            ],
          },
          config: {
            abortSignal: controller.signal,
          },
        }),
    );

    res.json({ text: (response.text ?? '').trim() });
  } catch (error) {
    const formatted = formatGeminiError(error);
    res.status(formatted.status).json({ error: formatted.message });
  } finally {
    clearTimeout(timer);
  }
});

// 6. Single-Speaker Read-Aloud TTS (gemini-3.8-flash-lite-tts, v1beta)
router.post('/audio/tts', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 20, 60_000)) {
    res.status(429).json({ error: 'Too many speech synthesis requests.' });
    return;
  }

  const { text, voiceName } = (req.body || {}) as { text?: unknown; voiceName?: unknown };
  if (typeof text !== 'string' || !text.trim()) {
    res.status(400).json({ error: 'Text is required for speech synthesis.' });
    return;
  }

  const selectedVoice =
    typeof voiceName === 'string' && /^[A-Za-z0-9_-]{2,80}$/.test(voiceName.trim())
      ? voiceName.trim()
      : 'Kore';

  const spokenText = text
    .replace(/```[\s\S]*?```/g, ' Code block omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[#*_>[\]]/g, '')
    .trim()
    .slice(0, 3500);

  if (!spokenText) {
    res.status(400).json({ error: 'No speakable text found.' });
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('Speech synthesis timed out')), 25_000);
  try {
    const ttsAi = getTtsClient();
    const response = await ttsAi.models.generateContent({
      model: CLAVION_MODELS.tts,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: spokenText,
              speechMetadata: {
                style: 'Clear, calm, articulate assistant voice',
              },
            },
          ],
        },
      ],
      config: {
        abortSignal: controller.signal,
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: selectedVoice },
          },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      res.status(500).json({ error: 'Speech synthesis returned empty audio.' });
      return;
    }

    res.json({ audioBase64: base64Audio, mimeType: 'audio/wav' });
  } catch (error) {
    const formatted = formatGeminiError(error);
    res.status(formatted.status).json({ error: formatted.message });
  } finally {
    clearTimeout(timer);
  }
});

// 7. Dual-Speaker Podcast / Audio Overview (gemini-3.8-flash-tts, v1beta multiSpeakerVoiceConfig)
router.post('/audio/podcast', async (req: Request, res: Response) => {
  if (!checkRateLimit(req, 12, 60_000)) {
    res.status(429).json({ error: 'Too many podcast generation requests.' });
    return;
  }

  const { text, hostVoice, coHostVoice } = (req.body || {}) as {
    text?: unknown;
    hostVoice?: unknown;
    coHostVoice?: unknown;
  };
  if (typeof text !== 'string' || !text.trim()) {
    res.status(400).json({ error: 'Source text is required to generate an audio overview.' });
    return;
  }

  const voiceA =
    typeof hostVoice === 'string' && /^[A-Za-z0-9_-]{2,80}$/.test(hostVoice.trim())
      ? hostVoice.trim()
      : 'Puck';
  const voiceB =
    typeof coHostVoice === 'string' && /^[A-Za-z0-9_-]{2,80}$/.test(coHostVoice.trim())
      ? coHostVoice.trim()
      : 'Kore';

  const cleanSource = text
    .replace(/```[\s\S]*?```/g, ' [code omitted] ')
    .replace(/[#*_>[\]]/g, '')
    .trim()
    .slice(0, 8000);

  if (!cleanSource) {
    res.status(400).json({ error: 'No speakable content found.' });
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('Podcast generation timed out')), 45_000);

  try {
    const ai = getAiClient();
    const scriptResp = await generateContentWithModelFallback(
      CLAVION_FALLBACK_MODELS.liteChain,
      (model) =>
        ai.models.generateContent({
          model,
          contents: `Convert the following material into a crisp, engaging 4 to 6 turn two-host audio overview dialogue between "Alex" and "Sam". Keep each turn 1-2 sentences, conversational, insightful, and natural. Output strict JSON.`,
          config: {
            abortSignal: controller.signal,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                turns: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      speaker: { type: Type.STRING, enum: ['Alex', 'Sam'] },
                      line: { type: Type.STRING },
                    },
                    required: ['speaker', 'line'],
                  },
                },
              },
              required: ['turns'],
            },
            systemInstruction: `Source material:\n${cleanSource}`,
          },
        }),
    );

    const parsedScript = JSON.parse((scriptResp.text ?? '{}').trim()) as {
      turns?: Array<{ speaker?: string; line?: string }>;
    };
    const validTurns = (parsedScript.turns ?? [])
      .filter(
        (t): t is { speaker: 'Alex' | 'Sam'; line: string } =>
          (t.speaker === 'Alex' || t.speaker === 'Sam') &&
          typeof t.line === 'string' &&
          t.line.trim().length > 0,
      )
      .slice(0, 8);

    if (validTurns.length < 2) {
      res.status(500).json({ error: 'Failed to structure podcast dialogue script.' });
      return;
    }

    const ttsAi = getTtsClient();
    const ttsResp = await ttsAi.models.generateContent({
      model: CLAVION_MODELS.podcastTts,
      contents: [
        {
          role: 'user',
          parts: validTurns.map((turn) => ({
            text: `${turn.speaker}: ${turn.line.trim()}`,
            speechMetadata: {
              speaker: turn.speaker,
              style:
                turn.speaker === 'Alex'
                  ? 'Enthusiastic, insightful podcast host'
                  : 'Curious, articulate analytical co-host',
            },
          })),
        },
      ],
      config: {
        abortSignal: controller.signal,
        responseModalities: ['AUDIO'],
        speechConfig: {
          multiSpeakerVoiceConfig: {
            speakerVoiceConfigs: [
              {
                speaker: 'Alex',
                voiceConfig: { prebuiltVoiceConfig: { voiceName: voiceA } },
              },
              {
                speaker: 'Sam',
                voiceConfig: { prebuiltVoiceConfig: { voiceName: voiceB } },
              },
            ],
          },
        },
      },
    });

    const base64Audio = ttsResp.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      res.status(500).json({ error: 'Podcast synthesis returned empty audio.' });
      return;
    }

    res.json({
      audioBase64: base64Audio,
      mimeType: 'audio/wav',
      script: validTurns,
    });
  } catch (error) {
    const formatted = formatGeminiError(error);
    res.status(formatted.status).json({ error: formatted.message });
  } finally {
    clearTimeout(timer);
  }
});

export default router;
