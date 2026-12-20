import { ThinkingLevel, Type } from '@google/genai';
import type {
  CitationItem,
  CouncilConflictItem,
  CouncilSeatOutput,
  CouncilStreamEvent,
  DecisionAuditResult,
  FactoryBundleResult,
  FactoryStreamEvent,
  VideoEditingProject,
  VideoEditingSceneItem,
} from '../../src/types/clavion.ts';
import {
  CLAVION_FALLBACK_MODELS,
  CLAVION_MODELS,
  clampThinkingLevelForModel,
  generateContentWithModelFallback,
  getAiClient,
  getDecisionsClient,
  supportsThinkingModel,
} from './config.ts';
import { extractUrls } from './engine.ts';
import { compileProjectToHyperframesHtml } from './hyperframesCompiler.ts';
import { fetchWebpageContent, searchWebSources } from './tools.ts';

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatSrtTimestamp(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const millis = Math.round((safe - Math.floor(safe)) * 1000);
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const pad3 = (n: number) => String(Math.min(999, Math.max(0, n))).padStart(3, '0');
  return `${pad2(hours)}:${pad2(minutes)}:${pad2(secs)},${pad3(millis)}`;
}

function parseSceneWindowSeconds(
  timecode: string,
  fallbackStart: number,
  fallbackDur = 6,
): { start: number; end: number } {
  const toSec = (token: string): number | null => {
    const clean = token.trim();
    const mmss = /^(\d{1,2}):(\d{1,2})(?:\.(\d+))?$/.exec(clean);
    if (mmss) {
      return Number(mmss[1]) * 60 + Number(mmss[2]) + (mmss[3] ? Number(`0.${mmss[3]}`) : 0);
    }
    const secOnly = /^(\d+(?:\.\d+)?)s?$/i.exec(clean);
    if (secOnly) return Number(secOnly[1]);
    return null;
  };
  const parts = String(timecode || '').split(/[-–—to]+/i);
  if (parts.length >= 2) {
    const startVal = toSec(parts[0]);
    const endVal = toSec(parts[1]);
    if (startVal !== null && endVal !== null && endVal > startVal) {
      return { start: startVal, end: endVal };
    }
  }
  return { start: fallbackStart, end: fallbackStart + fallbackDur };
}

/**
 * Generates an industry-standard SubRip (.srt) subtitle file from edit timeline scenes.
 */
export function buildSrtFromScenes(scenes: VideoEditingSceneItem[]): string {
  if (!Array.isArray(scenes) || scenes.length === 0) return '';
  const blocks: string[] = [];
  let cursor = 0;

  for (let i = 0; i < scenes.length; i += 1) {
    const scene = scenes[i];
    const window = parseSceneWindowSeconds(scene.timecode, cursor, 6);
    const start = Math.max(cursor, window.start);
    const end = Math.max(start + 1.5, window.end);
    cursor = end;
    const textLine = (scene.scriptSnippet || scene.voiceoverCue || scene.assetName || '').trim();
    if (!textLine) continue;
    blocks.push(
      `${blocks.length + 1}\n${formatSrtTimestamp(start)} --> ${formatSrtTimestamp(end)}\n${textLine}`,
    );
  }

  return blocks.join('\n\n');
}

/**
 * Builds an interactive single-file HTML verdict sheet from a 3-AI Council run.
 */
export function buildCouncilCanvasHtml(params: {
  prompt: string;
  seats: CouncilSeatOutput[];
  conflicts: CouncilConflictItem[];
  verdictMarkdown: string;
  citations: CitationItem[];
  audit?: DecisionAuditResult;
}): string {
  const { prompt, seats, conflicts, verdictMarkdown, citations, audit } = params;
  const safePrompt = escapeHtml(prompt.slice(0, 320));
  const auditHtml = audit
    ? `<div class="metrics">
        <div class="metric"><span>Factuality</span><strong>${Math.round(audit.factuality.normalized * 100)}%</strong></div>
        <div class="metric"><span>Completeness</span><strong>${Math.round(audit.completeness.normalized * 100)}%</strong></div>
        <div class="metric"><span>Groundedness</span><strong>${Math.round(audit.groundedness.probability * 100)}%</strong></div>
      </div>`
    : '';

  const seatCards = seats
    .map(
      (s) => `<article class="card">
        <div class="meta">${escapeHtml(s.title)} · ${escapeHtml(s.modelUsed)} · ${(s.durationMs / 1000).toFixed(1)}s</div>
        <p class="summary">${escapeHtml(s.stanceSummary)}</p>
        <pre class="body">${escapeHtml(s.content.slice(0, 4500))}</pre>
      </article>`,
    )
    .join('');

  const conflictRows = conflicts
    .map(
      (c) => `<tr>
        <td><strong>${escapeHtml(c.topic)}</strong></td>
        <td>${escapeHtml(c.agreements)}</td>
        <td>${escapeHtml(c.tensions)}</td>
        <td>${escapeHtml(c.resolution)}</td>
      </tr>`,
    )
    .join('');

  const citationLinks = citations
    .map(
      (c) =>
        `<li><a href="${escapeHtml(c.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(c.title || c.url)}</a></li>`,
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Clavion Multi-AI Council Brief</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 28px 20px 56px;
      background: #0d1117;
      color: #e6edf3;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, Roboto, sans-serif;
      line-height: 1.6;
    }
    .wrap { max-width: 1080px; margin: 0 auto; }
    h1 { font-size: 24px; margin: 0 0 8px; letter-spacing: -0.02em; }
    .prompt { color: #9da7b3; font-size: 14px; margin: 0 0 22px; }
    .metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; margin-bottom: 24px; }
    .metric { background: #161b22; border: 1px solid #30363d; border-radius: 10px; padding: 12px 14px; }
    .metric span { display: block; font-size: 12px; color: #8b949e; }
    .metric strong { font-size: 20px; color: #58a6ff; font-variant-numeric: tabular-nums; }
    .verdict { background: #161b22; border: 1px solid #30363d; border-radius: 12px; padding: 20px; margin-bottom: 24px; }
    .verdict h2 { margin-top: 0; font-size: 16px; color: #7ee787; }
    pre.body { white-space: pre-wrap; word-break: break-word; font-family: inherit; font-size: 13.5px; margin: 0; color: #d0d7de; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 14px; margin-bottom: 24px; }
    .card { background: #161b22; border: 1px solid #30363d; border-radius: 12px; padding: 16px; }
    .meta { font-size: 12px; color: #79c0ff; font-weight: 600; margin-bottom: 6px; }
    .summary { font-size: 13px; color: #adbac7; margin: 0 0 12px; }
    table { width: 100%; border-collapse: collapse; background: #161b22; border: 1px solid #30363d; border-radius: 10px; overflow: hidden; margin-bottom: 24px; font-size: 13px; }
    th, td { padding: 10px 12px; border-bottom: 1px solid #21262d; text-align: left; vertical-align: top; }
    th { background: #1c2128; color: #8b949e; font-weight: 600; }
    a { color: #58a6ff; }
  </style>
</head>
<body>
  <div class="wrap">
    <h1>Multi-AI Adversarial Council Verdict</h1>
    <p class="prompt">${safePrompt}</p>
    ${auditHtml}
    <section class="verdict">
      <h2>Unified Consensus & Action Plan</h2>
      <pre class="body">${escapeHtml(verdictMarkdown)}</pre>
    </section>
    ${
      conflicts.length > 0
        ? `<table><thead><tr><th>Point</th><th>Where Models Agreed</th><th>Contradiction / Risk</th><th>Final Resolution</th></tr></thead><tbody>${conflictRows}</tbody></table>`
        : ''
    }
    <div class="grid">${seatCards}</div>
    ${citations.length > 0 ? `<h3>Verified Sources</h3><ul>${citationLinks}</ul>` : ''}
  </div>
</body>
</html>`;
}

async function runDecisionAuditSafe(text: string): Promise<DecisionAuditResult | undefined> {
  const clean = text.trim().slice(0, 18_000);
  if (clean.length < 40) return undefined;
  try {
    const decisionsAi = getDecisionsClient();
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
      input: clean,
      questions: {
        factuality: {
          type: 'score',
          instructions: 'Rate factual rigor, clarity, and practical consistency.',
          criteria: factualityCriteria,
        },
        completeness: {
          type: 'score',
          instructions: 'Rate how completely and concretely this solves the user goal.',
          criteria: completenessCriteria,
        },
        groundedness: {
          type: 'noul',
          instructions: 'Is this grounded in logical reasoning and transparent about uncertainties?',
          criteria: {
            true_description: 'Grounded, consistent, and transparent about assumptions.',
            false_description: 'Fabricates claims or hides weak reasoning.',
          },
        },
      },
    });

    const fact = result.answers?.factuality;
    const comp = result.answers?.completeness;
    const ground = result.answers?.groundedness;

    return {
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
  } catch {
    return undefined;
  }
}

function summarizeFirstLine(text: string): string {
  const clean = text
    .replace(/^#+\s*/gm, '')
    .replace(/\*\*/g, '')
    .trim();
  const firstSentence = clean.split(/(?<=[.!?।])\s+/)[0] || clean;
  return firstSentence.slice(0, 180);
}

export interface RunCouncilOptions {
  prompt: string;
  enableWebGrounding?: boolean;
  languageHint?: string;
  signal: AbortSignal;
  onEvent: (event: CouncilStreamEvent) => void;
}

/**
 * Multi-Model Adversarial Council Pipeline:
 * 1. Live Web & URL Grounding
 * 2. Parallel 3-model reasoning across distinct model families (Helium + Hydrogen + Gemma 4)
 * 3. Streaming Cross-Examination & Conflict Matrix
 * 4. Calibrated Decision Audit + Canvas Export Bundle
 */
export async function runAdversarialCouncilStream(options: RunCouncilOptions): Promise<{
  modelUsed: string;
  inputTokens: number;
  outputTokens: number;
}> {
  const { prompt, enableWebGrounding = true, languageHint, signal, onEvent } = options;
  const ai = getAiClient();
  let totalIn = 0;
  let totalOut = 0;
  let finalModel: string = CLAVION_MODELS.helium;

  const trackUsage = (resp: { usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number } }) => {
    totalIn += resp.usageMetadata?.promptTokenCount ?? 0;
    totalOut += resp.usageMetadata?.candidatesTokenCount ?? 0;
  };

  // Stage 1: Live Web & URL Grounding
  const citations: CitationItem[] = [];
  let groundingContext = '';
  const urls = extractUrls(prompt).slice(0, 3);

  if (enableWebGrounding || urls.length > 0) {
    onEvent({ type: 'stage', stage: 'Gathering live web facts and links…' });

    const urlReads = await Promise.allSettled(urls.map((u) => fetchWebpageContent(u)));
    const scrapedSnippets: string[] = [];
    for (const r of urlReads) {
      if (r.status === 'fulfilled' && r.value.ok) {
        const p = r.value.payload as { title?: string; url?: string; content?: string };
        if (p.url) {
          citations.push({ title: p.title || p.url, url: p.url });
        }
        if (p.content) {
          scrapedSnippets.push(`URL (${p.url}):\n${String(p.content).slice(0, 2500)}`);
        }
      }
    }

    if (enableWebGrounding) {
      try {
        const webRes = await searchWebSources(prompt.slice(0, 220));
        if (webRes.ok) {
          for (const c of webRes.citations.slice(0, 6)) {
            if (!citations.some((x) => x.url === c.url)) {
              citations.push(c);
            }
          }
          scrapedSnippets.push(`Live Web Search:\n${JSON.stringify(webRes.payload).slice(0, 4200)}`);
        }
      } catch {
        // Proceed with model knowledge + scraped links
      }
    }

    if (citations.length > 0) {
      onEvent({ type: 'citations', citations });
    }
    if (scrapedSnippets.length > 0) {
      groundingContext = `\n\nVERIFIED LIVE CONTEXT:\n${scrapedSnippets.join('\n\n---\n\n')}`;
    }
  }

  if (signal.aborted) {
    throw new Error('Request cancelled');
  }

  // Stage 2: Parallel 3-AI Distinct Mind Dispatch
  onEvent({
    type: 'stage',
    stage: 'Running 3 AI models in parallel (Strategist · Skeptic · Alternative Thinker)…',
  });

  const langDirective = languageHint
    ? `Reply in the user's language (${languageHint}).`
    : 'Match the user’s language cleanly (English, বাংলা, or Banglish).';

  const runSeat = async (cfg: {
    role: 'architect' | 'skeptic' | 'lateral';
    title: string;
    models: readonly string[];
    systemInstruction: string;
    taskPrompt: string;
    thinkingLevel: ThinkingLevel;
  }): Promise<CouncilSeatOutput> => {
    const t0 = Date.now();
    let seatModel = cfg.models[0];
    try {
      const resp = await generateContentWithModelFallback(
        cfg.models,
        (model, attemptSignal) => {
          const combinedSignal = attemptSignal
            ? AbortSignal.any([signal, attemptSignal])
            : signal;
          return ai.models.generateContent({
            model,
            contents: cfg.taskPrompt,
            config: {
              abortSignal: combinedSignal,
              systemInstruction: `${cfg.systemInstruction} ${langDirective}`,
              ...(supportsThinkingModel(model)
                ? {
                    thinkingConfig: {
                      thinkingLevel: clampThinkingLevelForModel(model, cfg.thinkingLevel),
                    },
                  }
                : {}),
            },
          });
        },
        (m) => {
          seatModel = m;
        },
        24_000,
      );
      trackUsage(resp);
      const content = (resp.text ?? '').trim() || 'No response generated by this model.';
      const seat: CouncilSeatOutput = {
        role: cfg.role,
        title: cfg.title,
        modelUsed: seatModel,
        stanceSummary: summarizeFirstLine(content),
        content,
        durationMs: Date.now() - t0,
      };
      onEvent({ type: 'seat_ready', seat });
      return seat;
    } catch (err) {
      const seat: CouncilSeatOutput = {
        role: cfg.role,
        title: cfg.title,
        modelUsed: seatModel,
        stanceSummary: err instanceof Error ? err.message : 'Model seat unavailable',
        content: `Seat error: ${err instanceof Error ? err.message : 'Unknown error'}`,
        durationMs: Date.now() - t0,
        failed: true,
      };
      onEvent({ type: 'seat_ready', seat });
      return seat;
    }
  };

  const baseUserPrompt = `USER CHALLENGE / DECISION:\n${prompt.trim()}${groundingContext}`;

  const seats = await Promise.all([
    runSeat({
      role: 'architect',
      title: 'Primary Strategist',
      models: [CLAVION_MODELS.helium, 'gemini-3.1-flash-lite', 'gemini-3.8-flash'],
      systemInstruction:
        'You are Seat 1 (Primary Strategist & Principal Architect). Design the clearest, highest-impact, actionable blueprint or answer with exact steps, trade-offs, and numbers where applicable.',
      taskPrompt: baseUserPrompt,
      thinkingLevel: ThinkingLevel.HIGH,
    }),
    runSeat({
      role: 'skeptic',
      title: 'Adversarial Skeptic',
      models: ['gemini-4-hydrogen', 'gemini-3.8-flash', CLAVION_MODELS.helium, 'gemini-3.1-flash-lite'],
      systemInstruction:
        'You are Seat 2 (Adversarial Red-Team Skeptic). Assume the obvious plan has blind spots, hidden costs, edge cases, security/operational risks, or false premises. Expose what usually breaks in reality and propose hard safeguards.',
      taskPrompt: baseUserPrompt,
      thinkingLevel: ThinkingLevel.HIGH,
    }),
    runSeat({
      role: 'lateral',
      title: 'Lateral Thinker',
      models: ['gemma-4-31b-it', 'gemma-4-26b-a4b-it', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'],
      systemInstruction:
        'You are Seat 3 (Open-Weights Lateral & First-Principles Thinker). Challenge conventional framing and offer a sharper, simpler, or unconventional alternative path with high leverage.',
      taskPrompt: baseUserPrompt,
      thinkingLevel: ThinkingLevel.MEDIUM,
    }),
  ]);

  if (signal.aborted) {
    throw new Error('Request cancelled');
  }

  // Stage 3: Conflict Extraction + Calibrated Consensus Streaming
  onEvent({ type: 'stage', stage: 'Cross-examining contradictions & synthesizing consensus…' });

  const councilTranscript = seats
    .map(
      (s) =>
        `=== ${s.title.toUpperCase()} (${s.modelUsed}${s.failed ? ' - FAILED' : ''}) ===\n${s.content.slice(0, 5000)}`,
    )
    .join('\n\n');

  let conflicts: CouncilConflictItem[] = [];
  try {
    const conflictResp = await generateContentWithModelFallback(
      CLAVION_FALLBACK_MODELS.structuredChain,
      (model, attemptSignal) =>
        ai.models.generateContent({
          model,
          contents: `Extract 3 to 4 key points where the 3 AI minds agreed, disagreed, or uncovered hidden risks.\n\nQuestion:\n${prompt.trim()}\n\nCouncil Outputs:\n${councilTranscript}`,
          config: {
            abortSignal: attemptSignal
              ? AbortSignal.any([signal, attemptSignal])
              : signal,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                conflicts: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      topic: { type: Type.STRING },
                      agreements: { type: Type.STRING },
                      tensions: { type: Type.STRING },
                      resolution: { type: Type.STRING },
                    },
                    required: ['topic', 'agreements', 'tensions', 'resolution'],
                  },
                },
              },
              required: ['conflicts'],
            },
          },
        }),
      undefined,
      14_000,
    );
    trackUsage(conflictResp);
    const parsedConflicts = JSON.parse((conflictResp.text ?? '{}').trim()) as {
      conflicts?: CouncilConflictItem[];
    };
    if (Array.isArray(parsedConflicts.conflicts)) {
      conflicts = parsedConflicts.conflicts.slice(0, 5);
      onEvent({ type: 'conflicts', conflicts });
    }
  } catch {
    // Non-fatal: continue with narrative synthesis
  }

  const conflictsSummary =
    conflicts.length > 0
      ? `\n\nIDENTIFIED CONTRADICTIONS & RISKS:\n${conflicts
          .map(
            (c, i) =>
              `${i + 1}. ${c.topic}\n   - Agreed: ${c.agreements}\n   - Clash/Risk: ${c.tensions}\n   - Resolution: ${c.resolution}`,
          )
          .join('\n')}`
      : '';

  let verdictMarkdown = '';
  const synthesisResp = await generateContentWithModelFallback(
    [CLAVION_MODELS.helium, ...CLAVION_FALLBACK_MODELS.primaryChain],
    (model, attemptSignal) =>
      ai.models.generateContentStream({
        model,
        contents: `You are executing Round 2 (Adversarial Hardening & Final Synthesis) of a 3-AI Council.
Combine the strongest insights from all 3 independent AI seats, explicitly patch EVERY flaw exposed by the Adversarial Skeptic, incorporate high-leverage unconventional paths from the Lateral Thinker, and resolve every contradiction below.

USER QUESTION:
${prompt.trim()}

ROUND 1 INDEPENDENT OUTPUTS:
${councilTranscript}${conflictsSummary}

Write a crystal-clear, executive-grade response with these exact sections:
1. **Direct Final Verdict** (unambiguous decision/answer upfront — zero hedging)
2. **Flaws Caught & Safeguards Patched** (concrete risks a single-AI answer would miss, paired with exact fixes)
3. **Prioritized Action Plan (First 7 Days → Next 30 Days)** (P0 must-do, P1 high-leverage, P2 optional)
4. **Stop/Skip List** (what NOT to waste time or money on)`,
        config: {
          abortSignal: attemptSignal
            ? AbortSignal.any([signal, attemptSignal])
            : signal,
          systemInstruction: `You are Clavion Final Council Arbiter. ${langDirective} Be ruthless about clarity, truth, and real-world feasibility. Zero fluff or robotic praise.`,
          ...(supportsThinkingModel(model)
            ? {
                thinkingConfig: {
                  thinkingLevel: clampThinkingLevelForModel(model, ThinkingLevel.XHIGH),
                },
              }
            : {}),
        },
      }),
    (m) => {
      finalModel = m;
    },
    30_000,
  );

  for await (const chunk of synthesisResp) {
    if (signal.aborted) break;
    const text = chunk.text ?? '';
    if (text) {
      verdictMarkdown += text;
      onEvent({ type: 'synthesis_delta', text });
    }
    if (chunk.usageMetadata) {
      trackUsage(chunk);
    }
  }

  // Stage 4: Calibrated Decision Audit + Visual Canvas HTML
  onEvent({ type: 'stage', stage: 'Running calibrated truth & completeness check…' });
  const audit = await runDecisionAuditSafe(
    `Question:\n${prompt.trim()}\n\nFinal Synthesized Consensus:\n${verdictMarkdown}`,
  );
  if (audit) {
    onEvent({ type: 'audit', audit });
  }

  const canvasHtml = buildCouncilCanvasHtml({
    prompt,
    seats,
    conflicts,
    verdictMarkdown,
    citations,
    audit,
  });

  onEvent({
    type: 'done',
    canvasHtml,
    modelUsed: finalModel,
    inputTokens: totalIn,
    outputTokens: totalOut,
  });

  return { modelUsed: finalModel, inputTokens: totalIn, outputTokens: totalOut };
}

export interface RunFactoryOptions {
  goal: string;
  language?: string;
  aspectRatio?: string;
  styleVibe?: string;
  voiceName?: string;
  generateVoiceover?: boolean;
  signal: AbortSignal;
  onEvent: (event: FactoryStreamEvent) => void;
  synthesizeVoiceover?: (opts: {
    spokenText: string;
    selectedVoice: string;
    deliveryStyle: string;
    requestedFormat: 'mp3' | 'wav';
    signal: AbortSignal;
  }) => Promise<{
    encoded: { buffer: Buffer; mimeType: string; format: 'mp3' | 'wav' };
    modelUsed: string;
  }>;
}

/**
 * 1-Click Creation Factory Pipeline:
 * Topic/Goal -> Live Web Research -> Master Script & Scene Timeline ->
 * HyperFrames Interactive HTML5 Film + SRT Subtitles + Optional MP3 Voiceover ->
 * Calibrated Quality Audit
 */
export async function runOneClickFactoryStream(options: RunFactoryOptions): Promise<{
  modelUsed: string;
  inputTokens: number;
  outputTokens: number;
}> {
  const {
    goal,
    language = 'English',
    aspectRatio = '9:16 (Shorts / Reels)',
    styleVibe = 'Cinematic & High Retention',
    voiceName = 'Kore',
    generateVoiceover = true,
    signal,
    onEvent,
    synthesizeVoiceover,
  } = options;

  const ai = getAiClient();
  let modelUsed: string = CLAVION_MODELS.helium;
  let totalIn = 0;
  let totalOut = 0;

  // Stage 1: Live Trend & Web Grounding
  onEvent({ type: 'stage', stage: 'Researching live context & audience hooks…', percent: 12 });
  const citations: CitationItem[] = [];
  let webContext = '';
  const urls = extractUrls(goal).slice(0, 2);

  try {
    const [webRes, ...urlResults] = await Promise.allSettled([
      searchWebSources(goal.slice(0, 200)),
      ...urls.map((u) => fetchWebpageContent(u)),
    ]);

    const parts: string[] = [];
    if (webRes.status === 'fulfilled' && webRes.value.ok) {
      for (const c of webRes.value.citations.slice(0, 6)) {
        citations.push(c);
      }
      parts.push(JSON.stringify(webRes.value.payload).slice(0, 3600));
    }
    for (const ur of urlResults) {
      if (ur.status === 'fulfilled' && ur.value.ok) {
        const p = ur.value.payload as { title?: string; url?: string; content?: string };
        if (p.url && !citations.some((c) => c.url === p.url)) {
          citations.push({ title: p.title || p.url, url: p.url });
        }
        if (p.content) parts.push(String(p.content).slice(0, 2000));
      }
    }
    if (citations.length > 0) onEvent({ type: 'citations', citations });
    if (parts.length > 0) webContext = `\n\nLIVE GROUNDING SOURCES:\n${parts.join('\n\n')}`;
  } catch {
    // Proceed cleanly
  }

  if (signal.aborted) throw new Error('Request cancelled');

  // Stage 2: Structured Full-Bundle Production Blueprint
  onEvent({ type: 'stage', stage: 'Writing script, voiceover narration & scene timeline…', percent: 34 });

  const productionPrompt = `You are Clavion Auto-Factory — an all-in-one Creative Director, Scriptwriter, Motion Video Editor, and Growth Strategist.
Turn this goal into ONE complete ready-to-publish media & asset bundle in ${language}.

USER GOAL / TOPIC:
${goal.trim()}

ASPECT RATIO: ${aspectRatio}
STYLE VIBE: ${styleVibe}
${webContext}

REQUIREMENTS:
- Keep cleanVoiceoverScript natural, engaging, punctuation-rich, and 60 to 160 words so it voices smoothly (~25–60 seconds of sharp narration without markdown symbols or stage directions).
- Create 5 to 7 tightly paced scenes with chronological timecodes (e.g., "00:00 - 00:06", "00:06 - 00:13", ...), each pairing a concise on-screen caption (scriptSnippet), narrator cue (voiceoverCue), free cinematic transition (Whip Pan, Light Leak, Zoom Punch, Smooth Dissolve, Luma Fade, Glitch Warp), effect, colorGrade, and motionInstruction.
- Provide 3 distinct high-CTR hook variations, SEO titles, concise description, tags, and 1 visual thumbnail prompt.`;

  const structuredResp = await generateContentWithModelFallback(
    [CLAVION_MODELS.helium, ...CLAVION_FALLBACK_MODELS.structuredChain],
    (model, attemptSignal) =>
      ai.models.generateContent({
        model,
        contents: productionPrompt,
        config: {
          abortSignal: attemptSignal
            ? AbortSignal.any([signal, attemptSignal])
            : signal,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              estimatedDuration: { type: Type.STRING },
              audioDuckingNote: { type: Type.STRING },
              hooks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    angle: { type: Type.STRING },
                    line: { type: Type.STRING },
                  },
                  required: ['angle', 'line'],
                },
              },
              fullScriptMarkdown: { type: Type.STRING },
              cleanVoiceoverScript: { type: Type.STRING },
              scenes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    sceneNumber: { type: Type.NUMBER },
                    timecode: { type: Type.STRING },
                    assetType: { type: Type.STRING, enum: ['image', 'video', 'text_overlay'] },
                    assetName: { type: Type.STRING },
                    scriptSnippet: { type: Type.STRING },
                    voiceoverCue: { type: Type.STRING },
                    selectedTransition: { type: Type.STRING },
                    selectedEffect: { type: Type.STRING },
                    colorGrade: { type: Type.STRING },
                    motionInstruction: { type: Type.STRING },
                  },
                  required: [
                    'sceneNumber',
                    'timecode',
                    'assetType',
                    'assetName',
                    'scriptSnippet',
                    'voiceoverCue',
                    'selectedTransition',
                    'selectedEffect',
                    'colorGrade',
                    'motionInstruction',
                  ],
                },
              },
              seo: {
                type: Type.OBJECT,
                properties: {
                  titles: { type: Type.ARRAY, items: { type: Type.STRING } },
                  description: { type: Type.STRING },
                  tags: { type: Type.ARRAY, items: { type: Type.STRING } },
                  thumbnailPrompt: { type: Type.STRING },
                },
                required: ['titles', 'description', 'tags', 'thumbnailPrompt'],
              },
            },
            required: [
              'title',
              'estimatedDuration',
              'audioDuckingNote',
              'hooks',
              'fullScriptMarkdown',
              'cleanVoiceoverScript',
              'scenes',
              'seo',
            ],
          },
        },
      }),
    (m) => {
      modelUsed = m;
    },
    22_000,
  );

  totalIn += structuredResp.usageMetadata?.promptTokenCount ?? 0;
  totalOut += structuredResp.usageMetadata?.candidatesTokenCount ?? 0;

  const rawJson = (structuredResp.text ?? '{}')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();

  const parsed = JSON.parse(rawJson) as {
    title: string;
    estimatedDuration: string;
    audioDuckingNote: string;
    hooks: Array<{ angle: string; line: string }>;
    fullScriptMarkdown: string;
    cleanVoiceoverScript: string;
    scenes: VideoEditingSceneItem[];
    seo: {
      titles: string[];
      description: string;
      tags: string[];
      thumbnailPrompt: string;
    };
  };

  const srtSubtitles = buildSrtFromScenes(parsed.scenes || []);

  // Stage 3: Optional Real MP3 Voiceover Generation
  let audioBase64: string | undefined;
  let audioMimeType: string | undefined;
  let audioModelUsed: string | undefined;
  let audioDataUri: string | undefined;

  if (generateVoiceover && synthesizeVoiceover && parsed.cleanVoiceoverScript?.trim()) {
    onEvent({ type: 'stage', stage: `Recording natural narrator voiceover (${voiceName})…`, percent: 62 });
    try {
      const ttsResult = await synthesizeVoiceover({
        spokenText: parsed.cleanVoiceoverScript.trim().slice(0, 1800),
        selectedVoice: voiceName,
        deliveryStyle: `Clear, engaging, natural ${styleVibe} narrator`,
        requestedFormat: 'mp3',
        signal,
      });
      audioBase64 = ttsResult.encoded.buffer.toString('base64');
      audioMimeType = ttsResult.encoded.mimeType;
      audioModelUsed = ttsResult.modelUsed;
      audioDataUri = `data:${audioMimeType};base64,${audioBase64}`;
    } catch {
      // Non-fatal: deliver full script + subtitles + film even if TTS fails transiently
    }
  }

  if (signal.aborted) throw new Error('Request cancelled');

  // Stage 4: Compile HyperFrames Interactive HTML5 Film (with embedded voiceover if ready!)
  onEvent({ type: 'stage', stage: 'Compiling interactive HyperFrames video & subtitles…', percent: 84 });

  const baseProject: VideoEditingProject = {
    projectTitle: parsed.title || 'Clavion Production Bundle',
    totalEstimatedDuration: parsed.estimatedDuration || '00:45',
    aspectRatio,
    styleVibe,
    audioDuckingNote: parsed.audioDuckingNote || 'Music ducked -16dB under narrator voice',
    scenes: parsed.scenes || [],
    appliedFreeEffects: Array.from(new Set((parsed.scenes || []).map((s) => s.selectedEffect).filter(Boolean))),
    appliedTransitions: Array.from(
      new Set((parsed.scenes || []).map((s) => s.selectedTransition).filter(Boolean)),
    ),
    exportFormats: [
      'HyperFrames HTML5 Player (.html)',
      'SRT Subtitles (.srt)',
      ...(audioBase64 ? ['Voiceover Audio (.mp3)'] : []),
      'Script Markdown (.md)',
    ],
    renderedMarkdownScript: parsed.fullScriptMarkdown || parsed.cleanVoiceoverScript,
    generatedAtMs: Date.now(),
  };

  const compiled = await compileProjectToHyperframesHtml(baseProject, {
    ...(audioDataUri ? { audioSrc: audioDataUri } : {}),
  });

  const videoProject: VideoEditingProject = {
    ...baseProject,
    hyperframesHtml: compiled.html,
    hyperframesStats: compiled.stats,
  };

  // Stage 5: Calibrated Quality Check
  onEvent({ type: 'stage', stage: 'Auditing quality & completeness…', percent: 94 });
  const audit = await runDecisionAuditSafe(
    `Goal: ${goal.trim()}\nTitle: ${parsed.title}\nScript:\n${parsed.fullScriptMarkdown}\n\nSEO Description:\n${parsed.seo.description}`,
  );
  if (audit) {
    onEvent({ type: 'audit', audit });
  }

  const bundle: FactoryBundleResult = {
    title: parsed.title,
    language,
    aspectRatio,
    styleVibe,
    estimatedDuration: parsed.estimatedDuration,
    hooks: parsed.hooks || [],
    fullScriptMarkdown: parsed.fullScriptMarkdown,
    cleanVoiceoverScript: parsed.cleanVoiceoverScript,
    srtSubtitles,
    seo: parsed.seo,
    videoProject,
    citations,
    audioBase64,
    audioMimeType,
    audioModelUsed,
    audit,
    modelUsed,
  };

  onEvent({ type: 'done', percent: 100, bundle });
  return { modelUsed, inputTokens: totalIn, outputTokens: totalOut };
}
