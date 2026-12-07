import express, { type Request, type Response } from 'express';
import type {
  AttachmentPayload,
  IntelligenceMode,
  StreamEvent,
} from '../../src/types/clavion.ts';
import { CLAVION_MODELS, getAiClient, getTtsClient } from '../ai/config.ts';
import {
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
  const now = Date.now();

  if (rateBuckets.size > 250) {
    for (const [key, entry] of rateBuckets.entries()) {
      if (now > entry.resetAt) {
        rateBuckets.delete(key);
      }
    }
  }

  const bucket = rateBuckets.get(ip);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + windowMs });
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
      message: 'Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('403')) {
    return {
      status: 403,
      message: 'API key was rejected by Gemini. Please verify GEMINI_API_KEY in Settings > Secrets.',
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
        size: typeof att.size === 'number' && att.size >= 0 ? Math.min(att.size, MAX_SINGLE_FILE_BYTES) : byteEstimate,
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
      if (approxBytes > MAX_SINGLE_FILE_BYTES || (typeof att.size === 'number' && att.size > MAX_SINGLE_FILE_BYTES)) {
        return { attachments: [], error: `${att.name} exceeds the 12 MB file size limit.` };
      }
      totalBinaryBytes += approxBytes;
      if (totalBinaryBytes > MAX_TOTAL_BINARY_BYTES) {
        return { attachments: [], error: 'Combined binary attachments exceed the 16 MB request limit.' };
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
    const ai = getAiClient();
    const response = await ai.models.generateContent({
      model: CLAVION_MODELS.transcribe,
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
    });

    res.json({ text: (response.text ?? '').trim() });
  } catch (error) {
    const formatted = formatGeminiError(error);
    res.status(formatted.status).json({ error: formatted.message });
  } finally {
    clearTimeout(timer);
  }
});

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

  const allowedVoices = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']);
  const selectedVoice =
    typeof voiceName === 'string' && allowedVoices.has(voiceName) ? voiceName : 'Kore';

  // Strip heavy markdown syntax for natural spoken delivery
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

export default router;
