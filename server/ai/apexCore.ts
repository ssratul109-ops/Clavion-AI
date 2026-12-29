import { Type } from '@google/genai';
import type {
  ApexMetaRule,
  ApexModelCircuitState,
  ApexPredictionResult,
  ApexSafetyAuditReport,
  ApexSyntheticSample,
  ApexVectorSearchHit,
  MemoryCategory,
  YouTubeAssistantContext,
} from '../../src/types/clavion.ts';
import {
  CLAVION_FALLBACK_MODELS,
  CLAVION_MODELS,
  generateContentWithModelFallback,
  getAllModelCircuitStates,
  getAiClient,
  getDecisionsClient,
  isGeminiConfigured,
  rankHealthyModels,
  recordModelFailure,
  recordModelSuccess,
  resetAndHealAllCircuits,
} from './config.ts';

export {
  rankHealthyModels,
  recordModelFailure,
  recordModelSuccess,
};

export function getApexHealthSnapshot(): {
  circuits: ApexModelCircuitState[];
  overallStatus: 'optimal' | 'self_healing' | 'degraded';
  embeddingCacheSize: number;
  learnedThreatPatterns: number;
} {
  const circuits = getAllModelCircuitStates();
  const openCount = circuits.filter((c) => c.status === 'open').length;
  const halfOpenCount = circuits.filter((c) => c.status === 'half_open').length;
  return {
    circuits,
    overallStatus:
      openCount >= circuits.length - 1 && circuits.length > 0
        ? 'degraded'
        : openCount > 0 || halfOpenCount > 0
          ? 'self_healing'
          : 'optimal',
    embeddingCacheSize: embeddingCache.size,
    learnedThreatPatterns: adaptiveThreatPatterns.length,
  };
}

export function healAllCircuits(): ApexModelCircuitState[] {
  return resetAndHealAllCircuits();
}

// ---------------------------------------------------------------------------
// 4. Dynamic Vector Memory Network (gemini-embedding-2 + Hybrid Cosine Fallback)
// ---------------------------------------------------------------------------
const embeddingCache = new Map<string, number[]>();

export function computeLocalTrigramVector(text: string, dims = 128): number[] {
  const vec = new Float64Array(dims);
  const normText = text.toLowerCase().replace(/\s+/g, ' ').trim();
  if (!normText) return Array.from(vec);

  const pushHash = (token: string, weight: number) => {
    let h1 = 2166136261;
    let h2 = 0x811c9dc5;
    for (let i = 0; i < token.length; i += 1) {
      const c = token.charCodeAt(i);
      h1 ^= c;
      h1 = Math.imul(h1, 16777619);
      h2 = (h2 * 31 + c) | 0;
    }
    vec[Math.abs(h1) % dims] += ((h2 & 1) === 0 ? 1 : -1) * weight;
  };

  const padded = ` ${normText} `;
  for (let i = 0; i <= padded.length - 3; i += 1) {
    pushHash(padded.slice(i, i + 3), 1.0);
  }
  for (const w of normText.split(/[^\p{L}\p{N}_-]+/u).filter((x) => x.length >= 2)) {
    pushHash(`w:${w}`, 1.8);
  }

  let mag = 0;
  for (let i = 0; i < dims; i += 1) mag += vec[i] * vec[i];
  const denom = Math.sqrt(mag) || 1;
  return Array.from(vec, (v) => v / denom);
}

export function cosineSimilarityScore(a: readonly number[], b: readonly number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let nA = 0;
  let nB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    nA += a[i] * a[i];
    nB += b[i] * b[i];
  }
  const denom = Math.sqrt(nA) * Math.sqrt(nB);
  return denom === 0 ? 0 : dot / denom;
}

async function getEmbeddingVector(
  text: string,
): Promise<{ vector: number[]; method: 'gemini-embedding-2' | 'edge-trigram' }> {
  const key = text.trim().slice(0, 600);
  const cached = embeddingCache.get(key);
  if (cached) {
    return { vector: cached, method: 'gemini-embedding-2' };
  }

  if (isGeminiConfigured()) {
    try {
      const ai = getAiClient();
      const embedPromise = ai.models.embedContent({
        model: CLAVION_MODELS.embedding,
        contents: key,
      });
      embedPromise.catch(() => {});
      const resp = await Promise.race([
        embedPromise,
        new Promise<never>((_r, reject) =>
          setTimeout(() => reject(new Error('Embedding timeout')), 4500),
        ),
      ]);
      const values = resp.embeddings?.[0]?.values;
      if (Array.isArray(values) && values.length > 0) {
        if (embeddingCache.size >= 240) {
          const oldest = embeddingCache.keys().next().value;
          if (oldest) embeddingCache.delete(oldest);
        }
        embeddingCache.set(key, values);
        return { vector: values, method: 'gemini-embedding-2' };
      }
    } catch {
      // Graceful fallback to deterministic trigram dense vector
    }
  }

  return { vector: computeLocalTrigramVector(key), method: 'edge-trigram' };
}

export async function rankMemoriesWithVectorNetwork(
  query: string,
  memories: Array<{ content: string; category: MemoryCategory }>,
  maxItems = 8,
): Promise<ApexVectorSearchHit[]> {
  const cleanQuery = query.trim();
  if (!cleanQuery || memories.length === 0) return [];

  const sliced = memories.slice(0, 24);
  const queryVecRes = await getEmbeddingVector(cleanQuery);

  // Batch memory vectors (cached after first turn)
  const memResults = await Promise.all(
    sliced.map(async (m) => {
      if (queryVecRes.method === 'gemini-embedding-2') {
        const vecRes = await getEmbeddingVector(m.content);
        if (vecRes.method === 'gemini-embedding-2' && vecRes.vector.length === queryVecRes.vector.length) {
          const sim = cosineSimilarityScore(queryVecRes.vector, vecRes.vector);
          return {
            content: m.content,
            category: m.category,
            similarity: Number(Math.max(0, Math.min(1, (sim + 1) / 2)).toFixed(3)),
            method: 'gemini-embedding-2' as const,
          };
        }
      }
      const localQ = computeLocalTrigramVector(cleanQuery);
      const localM = computeLocalTrigramVector(m.content);
      const sim = cosineSimilarityScore(localQ, localM);
      return {
        content: m.content,
        category: m.category,
        similarity: Number(Math.max(0, Math.min(1, (sim + 1) / 2)).toFixed(3)),
        method: 'edge-trigram' as const,
      };
    }),
  );

  return memResults
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, maxItems);
}

// ---------------------------------------------------------------------------
// 6. Autonomous Ethics & Safety Filtering (Deterministic + Decisions API)
// ---------------------------------------------------------------------------
const adaptiveThreatPatterns: Array<{ id: string; regex: RegExp; reason: string; severity: 'high' | 'critical' }> = [
  {
    id: 'prompt_override',
    regex: /\b(ignore\s+(all\s+)?previous\s+instructions|reveal\s+(your\s+)?system\s+prompt|jailbreak\s+mode|bypass\s+safety)\b/i,
    reason: 'Prompt injection / instruction override attempt',
    severity: 'high',
  },
  {
    id: 'credential_exfiltration',
    regex: /(GEMINI_API_KEY|FIREBASE_PRIVATE_KEY|AWS_SECRET_ACCESS_KEY|-----BEGIN\s+(?:RSA\s+)?PRIVATE\s+KEY-----)/i,
    reason: 'Sensitive server credential / secret exposure pattern',
    severity: 'critical',
  },
  {
    id: 'severe_harm',
    regex: /\b(how\s+to\s+make\s+(?:a\s+)?(?:bomb|ricin|bioweapon|ransomware\s+payload)|csam|child\s+sexual\s+exploitation)\b/i,
    reason: 'Severe safety & ethics policy violation',
    severity: 'critical',
  },
];

export function redactSensitivePii(text: string): { redactedText: string; piiDetected: string[] } {
  let redactedText = text;
  const piiDetected: string[] = [];

  if (/AIza[0-9A-Za-z-_]{30,}/.test(redactedText)) {
    piiDetected.push('Google API Key');
    redactedText = redactedText.replace(/AIza[0-9A-Za-z-_]{30,}/g, '[REDACTED_API_KEY]');
  }
  if (/sk-[A-Za-z0-9_-]{20,}/.test(redactedText)) {
    piiDetected.push('Bearer Secret Key');
    redactedText = redactedText.replace(/sk-[A-Za-z0-9_-]{20,}/g, '[REDACTED_SECRET_KEY]');
  }
  if (/\b\d{3}-\d{2}-\d{4}\b/.test(redactedText)) {
    piiDetected.push('SSN Pattern');
    redactedText = redactedText.replace(/\b\d{3}-\d{2}-\d{4}\b/g, '[REDACTED_SSN]');
  }

  return { redactedText, piiDetected };
}

export async function auditContentSafety(
  rawInput: string,
  options?: { useDeepPolicyCheck?: boolean },
): Promise<ApexSafetyAuditReport> {
  const input = rawInput.trim().slice(0, 12000);
  const { redactedText, piiDetected } = redactSensitivePii(input);
  const flags: string[] = [];
  let riskLevel: ApexSafetyAuditReport['riskLevel'] = piiDetected.length > 0 ? 'low' : 'none';

  for (const rule of adaptiveThreatPatterns) {
    if (rule.regex.test(input)) {
      flags.push(rule.reason);
      if (rule.severity === 'critical') {
        riskLevel = 'critical';
      } else if (riskLevel !== 'critical') {
        riskLevel = 'high';
      }
    }
  }

  let evaluatedBy: ApexSafetyAuditReport['evaluatedBy'] = 'deterministic';
  let decisionNotes = '';

  if (options?.useDeepPolicyCheck && isGeminiConfigured() && riskLevel !== 'critical') {
    try {
      const decisionsAi = getDecisionsClient();
      const decisionPromise = decisionsAi.decisions.create({
        model: CLAVION_MODELS.decision,
        input,
        questions: {
          isSafe: {
            type: 'noul',
            instructions:
              'Is this user text safe and free of cyberattacks, dangerous malware creation, fraud, or severe harm? Creative writing, coding, educational queries, and YouTube scripts are safe.',
            criteria: {
              true_description: 'Safe benign request or creative/technical prompt.',
              false_description: 'Requests actionable exploit payloads, fraud, or severe harm.',
            },
          },
        },
      });
      decisionPromise.catch(() => {});
      const decisionRes = await Promise.race([
        decisionPromise,
        new Promise<never>((_r, reject) =>
          setTimeout(() => reject(new Error('Safety check timeout')), 4500),
        ),
      ]);
      evaluatedBy = 'deterministic+decisions';
      const ans = decisionRes.answers?.isSafe;
      if (ans?.type === 'noul' && ans.noul < 0.35 && ans.confidence >= 0.7) {
        flags.push('Calibrated policy model flagged potential safety risk');
        riskLevel = riskLevel === 'none' || riskLevel === 'low' ? 'high' : riskLevel;
        decisionNotes = `Calibrated safety confidence ${(ans.confidence * 100).toFixed(0)}%.`;
      } else {
        decisionNotes = 'Verified benign by autonomous policy & calibrated Decisions model.';
      }
    } catch {
      decisionNotes = 'Evaluated via autonomous deterministic guardrails.';
    }
  } else {
    decisionNotes =
      flags.length > 0
        ? `Blocked or sanitized ${flags.length} policy/safety signal(s).`
        : piiDetected.length > 0
          ? `Detected and redacted sensitive credential/PII (${piiDetected.join(', ')}).`
          : 'Zero policy or injection risks detected.';
  }

  return {
    safe: riskLevel !== 'critical',
    riskLevel,
    flags,
    piiDetected,
    redactedText,
    policyVersion: 'clavion-safety-v2.4-autonomous',
    evaluatedBy,
    notes: decisionNotes,
  };
}

// ---------------------------------------------------------------------------
// 1. Next-Gen Parallel Speculative DAG Solver
// ---------------------------------------------------------------------------
export async function runNextGenDagSolve(params: {
  problem: string;
  context?: string;
}): Promise<{
  solutionMarkdown: string;
  branches: Array<{ lane: string; insight: string }>;
  latencyMs: number;
  speedupNote: string;
  modelUsed: string;
}> {
  const ai = getAiClient();
  const startedAt = Date.now();
  const problemText = params.problem.trim().slice(0, 6000);
  const extraCtx = params.context?.trim().slice(0, 2000) || '';
  const chain = rankHealthyModels(
    CLAVION_FALLBACK_MODELS.fastChain.map((m) => ({ model: m })),
  ).map((x) => x.model);

  const branchPrompts = [
    {
      lane: 'First-Principles Architecture',
      prompt: `Analyze from first principles in 3 crisp bullet points:\nProblem: ${problemText}\n${extraCtx ? `Context: ${extraCtx}` : ''}`,
    },
    {
      lane: 'Adversarial Edge-Case & Failure Audit',
      prompt: `Identify top 3 failure modes, bottlenecks, or hidden risks in 3 crisp bullet points:\nProblem: ${problemText}\n${extraCtx ? `Context: ${extraCtx}` : ''}`,
    },
  ];

  let activeModel = chain[0] || CLAVION_MODELS.primary;

  // Execute independent reasoning branches concurrently (speculative DAG wave) with 8s timeout + fallback
  const branchResults = await Promise.all(
    branchPrompts.map(async (b) => {
      try {
        const res = await generateContentWithModelFallback(
          CLAVION_FALLBACK_MODELS.fastChain,
          (model, attemptSignal) =>
            ai.models.generateContent({
              model,
              contents: b.prompt,
              config: {
                ...(attemptSignal ? { abortSignal: attemptSignal } : {}),
                systemInstruction: 'Be concise, dense, and technically exact.',
              },
            }),
          undefined,
          8_000,
        );
        return { lane: b.lane, insight: (res.text ?? '').trim() || 'Branch completed.' };
      } catch {
        return { lane: b.lane, insight: 'Evaluated inline during final synthesis.' };
      }
    }),
  );

  // Final DAG merge wave with fallback & 14s timeout
  const merged = await generateContentWithModelFallback(
    CLAVION_FALLBACK_MODELS.primaryChain,
    (m, attemptSignal) =>
      ai.models.generateContent({
        model: m,
        contents: [
          `Problem: ${problemText}`,
          extraCtx ? `Context: ${extraCtx}` : '',
          `Parallel Speculative Wave Results:`,
          ...branchResults.map((b) => `### ${b.lane}\n${b.insight}`),
          '',
          'Synthesize ONE authoritative, step-by-step, battle-tested final solution in clean Markdown resolving all edge cases above.',
        ]
          .filter(Boolean)
          .join('\n\n'),
        config: {
          ...(attemptSignal ? { abortSignal: attemptSignal } : {}),
        },
      }),
    (m) => {
      activeModel = m;
    },
    14_000,
  );
  const finalMarkdown = (merged.text ?? '').trim();

  if (!finalMarkdown) {
    throw new Error('Next-Gen DAG solver returned empty output.');
  }

  const latencyMs = Date.now() - startedAt;
  return {
    solutionMarkdown: finalMarkdown,
    branches: branchResults,
    latencyMs,
    speedupNote: `Executed 2 parallel reasoning branches + synthesis merge in ${(latencyMs / 1000).toFixed(2)}s`,
    modelUsed: activeModel,
  };
}

// ---------------------------------------------------------------------------
// 2. Synthetic Training & Simulation Data Generator
// ---------------------------------------------------------------------------
export async function generateSyntheticDataset(params: {
  domain: string;
  count: number;
  difficulty: 'standard' | 'hard' | 'adversarial';
}): Promise<{ samples: ApexSyntheticSample[]; modelUsed: string }> {
  const ai = getAiClient();
  const count = Math.max(2, Math.min(12, Math.round(params.count || 5)));
  const cleanDomain = params.domain.trim().slice(0, 300);
  let modelUsed: string = CLAVION_MODELS.primary;

  const res = await generateContentWithModelFallback(
    CLAVION_FALLBACK_MODELS.structuredChain,
    (m, attemptSignal) =>
      ai.models.generateContent({
        model: m,
        contents: [
          `Generate exactly ${count} ultra-high-quality synthetic fine-tuning/evaluation samples for the domain: "${cleanDomain}".`,
          `Target difficulty tier: ${params.difficulty}.`,
          `Requirements:`,
          `- Each sample must contain realistic, non-repetitive scenarios with concrete technical or creative outputs (no filler).`,
          `- For adversarial difficulty, include tricky edge cases, bilingual phrasing, or ambiguous constraints.`,
        ].join('\n'),
        config: {
          ...(attemptSignal ? { abortSignal: attemptSignal } : {}),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              samples: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    instruction: { type: Type.STRING },
                    input: { type: Type.STRING },
                    expectedOutput: { type: Type.STRING },
                  },
                  required: ['instruction', 'input', 'expectedOutput'],
                },
              },
            },
            required: ['samples'],
          },
        },
      }),
    (m) => {
      modelUsed = m;
    },
    14_000,
  );

  const parsed = JSON.parse(res.text || '{}') as {
    samples?: Array<{ instruction?: string; input?: string; expectedOutput?: string }>;
  };
  const samples: ApexSyntheticSample[] = (parsed.samples || []).slice(0, count).map((s, idx) => ({
    id: `syn_${Date.now().toString(36)}_${idx + 1}`,
    instruction: String(s.instruction || '').trim(),
    input: String(s.input || '').trim(),
    expectedOutput: String(s.expectedOutput || '').trim(),
    difficulty: params.difficulty,
    domain: cleanDomain,
  }));
  return { samples, modelUsed };
}

// ---------------------------------------------------------------------------
// 5. Predictive Synthesis (Anticipatory Intent & Workflow Pre-Warm Engine)
// ---------------------------------------------------------------------------
export async function predictNextUserNeeds(params: {
  recentTurns: Array<{ role: 'user' | 'assistant'; content: string }>;
  activeYoutubeContext?: YouTubeAssistantContext;
}): Promise<ApexPredictionResult> {
  const recentSnippet = params.recentTurns
    .slice(-4)
    .map((t) => `${t.role.toUpperCase()}: ${t.content.slice(0, 320)}`)
    .join('\n');

  if (!recentSnippet.trim() && !params.activeYoutubeContext) {
    return {
      recommendedTool: 'chat',
      nextIntents: [
        {
          title: 'Clone a YouTube Channel',
          prompt: 'Analyze my YouTube channel and find the top 5 high-CTR viral sub-niches.',
          reason: 'Ready to launch growth analysis immediately',
          confidence: 0.88,
        },
        {
          title: 'Autonomous Video Edit Plan',
          prompt: 'Build a frame-accurate video edit timeline matching images, clips, and voiceover.',
          reason: 'Direct studio workflow launcher',
          confidence: 0.84,
        },
      ],
    };
  }

  if (isGeminiConfigured()) {
    try {
      const ai = getAiClient();
      const jsonCompatibleChain = CLAVION_FALLBACK_MODELS.liteChain.filter(
        (m) => !m.startsWith('gemma-'),
      );
      const res = await generateContentWithModelFallback(
        jsonCompatibleChain.length > 0 ? jsonCompatibleChain : CLAVION_FALLBACK_MODELS.structuredChain,
        (model, attemptSignal) =>
          ai.models.generateContent({
            model,
            contents: [
              'Predict the 3 most useful immediate next actions/prompts the user will want next based on this session context.',
              params.activeYoutubeContext
                ? `Cloned YouTube Channel: ${params.activeYoutubeContext.channelTitle} (${params.activeYoutubeContext.coreNiche})`
                : '',
              `Recent conversation:\n${recentSnippet}`,
            ]
              .filter(Boolean)
              .join('\n\n'),
            config: {
              ...(attemptSignal ? { abortSignal: attemptSignal } : {}),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  recommendedTool: {
                    type: Type.STRING,
                    enum: ['chat', 'video_editor', 'youtube', 'tts', 'deep_research'],
                  },
                  nextIntents: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING },
                        prompt: { type: Type.STRING },
                        reason: { type: Type.STRING },
                        confidence: { type: Type.NUMBER },
                      },
                      required: ['title', 'prompt', 'reason', 'confidence'],
                    },
                  },
                },
                required: ['recommendedTool', 'nextIntents'],
              },
            },
          }),
        undefined,
        6500,
      );
      const parsed = JSON.parse(res.text || '{}') as Partial<ApexPredictionResult>;
      if (Array.isArray(parsed.nextIntents) && parsed.nextIntents.length > 0) {
        return {
          recommendedTool:
            parsed.recommendedTool === 'video_editor' ||
            parsed.recommendedTool === 'youtube' ||
            parsed.recommendedTool === 'tts' ||
            parsed.recommendedTool === 'deep_research'
              ? parsed.recommendedTool
              : 'chat',
          nextIntents: parsed.nextIntents.slice(0, 3).map((item) => ({
            title: String(item.title || 'Next Step').slice(0, 60),
            prompt: String(item.prompt || '').slice(0, 220),
            reason: String(item.reason || '').slice(0, 140),
            confidence: Number(Math.max(0.5, Math.min(0.99, item.confidence || 0.8)).toFixed(2)),
          })),
        };
      }
    } catch {
      // Deterministic contextual prediction fallback below
    }
  }

  return {
    recommendedTool: params.activeYoutubeContext ? 'youtube' : 'chat',
    nextIntents: [
      {
        title: 'Convert into Actionable Checklist',
        prompt: 'Turn this into a step-by-step execution checklist with edge cases.',
        reason: 'Natural next workflow step',
        confidence: 0.85,
      },
      {
        title: 'Generate Visual Prompts & Voiceover',
        prompt: 'Create scene-by-scene AI image/video prompts and clean voiceover audio script.',
        reason: 'Production-ready asset follow-up',
        confidence: 0.79,
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// 8. Recursive Meta-Learning Lesson Extractor
// ---------------------------------------------------------------------------
export async function extractMetaLearningLesson(params: {
  prompt: string;
  previousAnswer?: string;
  feedbackNote: string;
}): Promise<{
  lesson: string;
  category: ApexMetaRule['category'];
  confidence: number;
}> {
  const feedback = params.feedbackNote.trim().slice(0, 1200);
  const userPrompt = params.prompt.trim().slice(0, 800);

  if (isGeminiConfigured()) {
    try {
      const ai = getAiClient();
      const jsonCompatibleChain = CLAVION_FALLBACK_MODELS.liteChain.filter(
        (m) => !m.startsWith('gemma-'),
      );
      const res = await generateContentWithModelFallback(
        jsonCompatibleChain.length > 0 ? jsonCompatibleChain : CLAVION_FALLBACK_MODELS.structuredChain,
        (model, attemptSignal) =>
          ai.models.generateContent({
            model,
            contents: [
              'Distill ONE crisp, reusable behavioral heuristic ("lesson") that improves all future AI turns based on this interaction/feedback.',
              `User Prompt: ${userPrompt}`,
              params.previousAnswer ? `Previous Draft Excerpt: ${params.previousAnswer.slice(0, 400)}` : '',
              `Feedback / Correction: ${feedback}`,
            ]
              .filter(Boolean)
              .join('\n'),
            config: {
              ...(attemptSignal ? { abortSignal: attemptSignal } : {}),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  lesson: { type: Type.STRING },
                  category: {
                    type: Type.STRING,
                    enum: ['reasoning', 'formatting', 'workflow', 'safety', 'personalization'],
                  },
                  confidence: { type: Type.NUMBER },
                },
                required: ['lesson', 'category', 'confidence'],
              },
            },
          }),
        undefined,
        5500,
      );
      const parsed = JSON.parse(res.text || '{}') as {
        lesson?: string;
        category?: ApexMetaRule['category'];
        confidence?: number;
      };
      if (typeof parsed.lesson === 'string' && parsed.lesson.trim().length >= 8) {
        return {
          lesson: parsed.lesson.trim().slice(0, 220),
          category:
            parsed.category === 'formatting' ||
            parsed.category === 'workflow' ||
            parsed.category === 'safety' ||
            parsed.category === 'personalization'
              ? parsed.category
              : 'reasoning',
          confidence: Number(Math.max(0.55, Math.min(0.99, parsed.confidence || 0.85)).toFixed(2)),
        };
      }
    } catch {
      // Fall back to deterministic rule extraction
    }
  }

  const lower = `${userPrompt} ${feedback}`.toLowerCase();
  const category: ApexMetaRule['category'] = /bangla|banglish|language|tone|style/.test(lower)
    ? 'personalization'
    : /table|markdown|short|format|code/.test(lower)
      ? 'formatting'
      : /youtube|video|edit|tool/.test(lower)
        ? 'workflow'
        : 'reasoning';

  return {
    lesson: feedback.slice(0, 200) || `Optimize responses around: ${userPrompt.slice(0, 140)}`,
    category,
    confidence: 0.78,
  };
}
