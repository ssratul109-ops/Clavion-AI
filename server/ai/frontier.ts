import type { Interactions, Schema } from '@google/genai';
import type {
  CitationItem,
  FrontierStreamEvent,
  FrontierThinkingDepth,
  FrontierToolProfile,
} from '../../src/types/clavion.ts';
import {
  CLAVION_FALLBACK_MODELS,
  CLAVION_MODELS,
  getAiClient,
  isTransientGeminiError,
  rankHealthyModels,
  recordModelFailure,
  recordModelSuccess,
  supportsBuiltInSearchModel,
  supportsThinkingModel,
  supportsXhighThinkingModel,
} from './config.ts';
import {
  buildClavionFunctionDeclarations,
  executeClavionToolCallAsync,
  searchPlacesAndMaps,
  type ToolMemoryItem,
} from './tools.ts';
import { NOTEBOOK_MATH_RULE } from './omniKnowledge.ts';
import { buildActiveRoleInstruction, resolveActiveRole } from './roleSystem.ts';

function normalizeSchemaForInteractions(schema: Schema | unknown): unknown {
  if (schema === null || typeof schema !== 'object') {
    return schema;
  }
  if (Array.isArray(schema)) {
    return schema.map(normalizeSchemaForInteractions);
  }
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(schema as Record<string, unknown>)) {
    if (key === 'type' && typeof val === 'string') {
      out[key] = val.toLowerCase();
    } else {
      out[key] = normalizeSchemaForInteractions(val);
    }
  }
  return out;
}

function clampFrontierThinking(
  model: string,
  depth: FrontierThinkingDepth,
): Interactions.ThinkingLevel {
  if (!supportsXhighThinkingModel(model) && depth === 'xhigh') {
    return 'high';
  }
  return depth;
}

function buildFrontierTools(
  profile: FrontierToolProfile,
  userLocation?: { latitude: number; longitude: number },
  includeBuiltins = true,
  activeModel: string = CLAVION_MODELS.helium,
): Interactions.Tool[] {
  if (profile === 'none') {
    return [];
  }

  const tools: Interactions.Tool[] = [];
  const allowBuiltInSearch = includeBuiltins && supportsBuiltInSearchModel(activeModel);

  if (includeBuiltins) {
    if (profile === 'fusion' && allowBuiltInSearch) {
      tools.push({ type: 'google_search' }, { type: 'url_context' });
    } else if (profile === 'python') {
      tools.push({ type: 'code_execution' });
    } else if (profile === 'maps' && allowBuiltInSearch) {
      tools.push({
        type: 'google_maps',
        ...(userLocation
          ? {
              latitude: userLocation.latitude,
              longitude: userLocation.longitude,
            }
          : {}),
      });
    }
  }

  const decls = buildClavionFunctionDeclarations();
  for (const decl of decls) {
    if (!decl.name) continue;
    if (profile === 'fusion' && allowBuiltInSearch && decl.name === 'search_web_sources') {
      continue;
    }
    tools.push({
      type: 'function',
      name: decl.name,
      description: decl.description,
      parameters: decl.parameters ? normalizeSchemaForInteractions(decl.parameters) : undefined,
    });
  }

  return tools;
}

export interface RunFrontierInteractionParams {
  prompt: string;
  preferredModel?: string;
  previousInteractionId?: string;
  toolProfile: FrontierToolProfile;
  thinkingDepth: FrontierThinkingDepth;
  memories?: ToolMemoryItem[];
  customInstructions?: string;
  userLocation?: { latitude: number; longitude: number };
  signal?: AbortSignal;
  onEvent: (event: FrontierStreamEvent) => void;
}

export async function runFrontierInteractionStream(
  params: RunFrontierInteractionParams,
): Promise<{
  interactionId?: string;
  modelUsed: string;
  inputTokens: number;
  outputTokens: number;
  thoughtTokens: number;
}> {
  const ai = getAiClient();
  const memories = params.memories ?? [];
  const interactionsCompatible = CLAVION_FALLBACK_MODELS.primaryChain.filter((m) =>
    supportsThinkingModel(m),
  );
  const frontierOrdered = Array.from(
    new Set([CLAVION_MODELS.helium, 'gemini-4-hydrogen', ...interactionsCompatible]),
  ).filter((m) => supportsThinkingModel(m));

  const pinned =
    params.preferredModel &&
    params.preferredModel !== 'auto' &&
    supportsThinkingModel(params.preferredModel) &&
    CLAVION_FALLBACK_MODELS.primaryChain.includes(params.preferredModel)
      ? params.preferredModel
      : undefined;

  const healthyRanked = rankHealthyModels(
    (frontierOrdered.length > 0 ? frontierOrdered : [CLAVION_MODELS.helium]).map((m) => ({
      model: m,
    })),
  ).map((x) => x.model);

  const candidates = pinned
    ? [pinned, ...healthyRanked.filter((m) => m !== pinned)]
    : healthyRanked;

  const todayIso = new Date().toISOString().slice(0, 10);
  const activeRole = resolveActiveRole(params.prompt);
  const makeSystemInstruction = (modelName: string) =>
    [
      `You are Clavion Frontier (${modelName}), powered by Google's Gemini Interactions API (date: ${todayIso}).`,
      buildActiveRoleInstruction(activeRole),
      'Deliver rigorous, deep, verified, and crystal-clear engineering, analytical, and creative outputs.',
      'When tools (search_web_sources, fetch_webpage, search_free_books, inspect_channel_or_business, Code Execution, npm/PyPI, GitHub, security analyzer, math) are available, actively verify facts before claiming them.',
      'Never fabricate URLs, benchmarks, package versions, or execution outputs. Cite verified URLs inline.',
      NOTEBOOK_MATH_RULE,
      params.customInstructions?.trim()
        ? `User custom instructions:\n${params.customInstructions.trim()}`
        : '',
    ]
      .filter(Boolean)
      .join('\n\n');

  const seenCitationUrls = new Set<string>();
  const collectedCitations: CitationItem[] = [];
  const pushCitation = (title: string | undefined, url: string | undefined) => {
    if (!url || !/^https?:\/\//i.test(url)) return;
    if (seenCitationUrls.has(url)) return;
    seenCitationUrls.add(url);
    collectedCitations.push({
      title: (title || url).slice(0, 180),
      url: url.slice(0, 500),
    });
  };

  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalThoughtTokens = 0;
  let totalCachedTokens = 0;
  let totalTokens = 0;

  let activeModel = candidates[0] || CLAVION_MODELS.primary;
  let latestInteractionId = params.previousInteractionId?.trim() || undefined;
  let nextInput: string | Interactions.FunctionResultStep[] = params.prompt;

  if (params.toolProfile === 'maps') {
    const mapsRes = await Promise.race([
      searchPlacesAndMaps(params.prompt, params.userLocation).catch(() => null),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 2600)),
    ]);
    if (mapsRes && mapsRes.places.length > 0) {
      for (const pl of mapsRes.places) {
        pushCitation(pl.title, pl.url);
      }
      params.onEvent({ type: 'citations', citations: [...collectedCitations] });
      params.onEvent({
        type: 'tool_call',
        name: 'google_maps',
        summary: `OpenStreetMap lookup (${mapsRes.places.length} places)`,
      });
      nextInput = `[Verified Places Lookup Context]\n${JSON.stringify(mapsRes.rawRecords).slice(0, 5500)}\n\nUser request:\n${params.prompt}`;
    }
  }

  let hasEmittedContent = false;
  let modelCandidateIndex = 0;
  let includeBuiltins = true;

  const MAX_TOOL_ROUNDS = 5;

  for (let round = 1; round <= MAX_TOOL_ROUNDS; round++) {
    if (params.signal?.aborted) {
      throw new Error('Request cancelled.');
    }

    params.onEvent({ type: 'round', round });

    const tools = buildFrontierTools(
      params.toolProfile,
      params.userLocation,
      includeBuiltins,
      activeModel,
    );
    const generationConfig: Interactions.GenerationConfig = {
      thinking_level: clampFrontierThinking(activeModel, params.thinkingDepth),
      thinking_summaries: 'auto',
    };

    const functionCallsMap = new Map<
      string,
      { id: string; name: string; args: Record<string, unknown> }
    >();
    let streamedCodeBuffer = '';
    let streamedCodeLang = 'PYTHON';
    let roundHadBuiltInTools = false;

    const roundAbort = new AbortController();
    const onOuterAbort = () => roundAbort.abort(params.signal?.reason);
    params.signal?.addEventListener('abort', onOuterAbort, { once: true });
    const roundTimeoutMs = params.thinkingDepth === 'xhigh' || params.thinkingDepth === 'high' ? 24_000 : 14_000;
    let roundTimer: ReturnType<typeof setTimeout> | undefined;
    const resetRoundTimer = () => {
      if (roundTimer) clearTimeout(roundTimer);
      roundTimer = setTimeout(() => {
        roundAbort.abort(new Error(`ATTEMPT_TIMEOUT: Frontier ${activeModel} exceeded ${roundTimeoutMs}ms`));
      }, roundTimeoutMs);
    };
    resetRoundTimer();

    try {
      const stream = await ai.interactions.create(
        {
          model: activeModel,
          input: nextInput,
          ...(latestInteractionId ? { previous_interaction_id: latestInteractionId } : {}),
          ...(tools.length > 0 ? { tools } : {}),
          generation_config: generationConfig,
          system_instruction: makeSystemInstruction(activeModel),
          store: true,
          stream: true,
        },
        { signal: roundAbort.signal },
      );

      for await (const event of stream) {
        resetRoundTimer();
        if (params.signal?.aborted) break;

        if (event.event_type === 'interaction.created') {
          if (event.interaction?.id) {
            latestInteractionId = event.interaction.id;
            params.onEvent({
              type: 'interaction_id',
              interactionId: latestInteractionId,
              modelUsed: activeModel,
            });
          }
          continue;
        }

        if (event.event_type === 'step.start') {
          const step = event.step;
          if (step.type === 'code_execution_call') {
            streamedCodeLang = String(step.arguments?.language || 'PYTHON');
            if (step.arguments?.code) {
              streamedCodeBuffer = step.arguments.code;
              params.onEvent({
                type: 'code_exec_call',
                code: streamedCodeBuffer,
                language: streamedCodeLang,
              });
            }
          } else if (step.type === 'code_execution_result') {
            const outText =
              typeof step.result === 'string'
                ? step.result
                : JSON.stringify(step.result);
            if (outText) {
              params.onEvent({
                type: 'code_exec_result',
                text: outText,
                outcome: step.is_error ? 'OUTCOME_FAILED' : 'OUTCOME_OK',
              });
            }
          } else if (step.type === 'google_search_call') {
            roundHadBuiltInTools = true;
            const q = step.arguments?.queries?.join(' · ') || 'Web search';
            params.onEvent({
              type: 'tool_call',
              name: 'google_search',
              summary: q,
            });
          } else if (step.type === 'url_context_call') {
            roundHadBuiltInTools = true;
            const u = step.arguments?.urls?.join(', ') || 'Inspecting URL';
            params.onEvent({
              type: 'tool_call',
              name: 'url_context',
              summary: u,
            });
          } else if (step.type === 'google_maps_call') {
            roundHadBuiltInTools = true;
            const q = step.arguments?.queries?.join(' · ') || 'Maps lookup';
            params.onEvent({
              type: 'tool_call',
              name: 'google_maps',
              summary: q,
            });
          } else if (step.type === 'google_maps_result') {
            const before = collectedCitations.length;
            for (const item of step.result || []) {
              for (const place of item.places || []) {
                pushCitation(place.name, place.url);
              }
            }
            if (collectedCitations.length > before) {
              params.onEvent({ type: 'citations', citations: [...collectedCitations] });
            }
          } else if (step.type === 'function_call') {
            functionCallsMap.set(step.id, {
              id: step.id,
              name: step.name,
              args: step.arguments || {},
            });
          }
          continue;
        }

        if (event.event_type === 'step.delta') {
          const delta = event.delta;
          if (delta.type === 'thought_summary') {
            const content = delta.content;
            if (content && content.type === 'text' && content.text) {
              hasEmittedContent = true;
              params.onEvent({ type: 'thought_delta', text: content.text });
            }
          } else if (delta.type === 'text') {
            if (delta.text) {
              hasEmittedContent = true;
              params.onEvent({ type: 'text_delta', text: delta.text });
            }
          } else if (delta.type === 'text_annotation_delta') {
            const before = collectedCitations.length;
            for (const ann of delta.annotations || []) {
              if (ann.type === 'url_citation') {
                pushCitation(ann.title, ann.url);
              } else if (ann.type === 'place_citation') {
                pushCitation(ann.name, ann.url);
              }
            }
            if (collectedCitations.length > before) {
              params.onEvent({ type: 'citations', citations: [...collectedCitations] });
            }
          } else if (delta.type === 'code_execution_call') {
            const lang = String(delta.arguments?.language || streamedCodeLang || 'PYTHON');
            const chunk = delta.arguments?.code || '';
            if (chunk) {
              streamedCodeBuffer += chunk;
              streamedCodeLang = lang;
              params.onEvent({
                type: 'code_exec_call',
                code: streamedCodeBuffer,
                language: lang,
              });
            }
          } else if (delta.type === 'code_execution_result') {
            if (delta.result) {
              params.onEvent({
                type: 'code_exec_result',
                text: delta.result,
                outcome: delta.is_error ? 'OUTCOME_FAILED' : 'OUTCOME_OK',
              });
            }
          } else if (delta.type === 'google_search_call') {
            if (!roundHadBuiltInTools && delta.arguments?.queries?.length) {
              roundHadBuiltInTools = true;
              params.onEvent({
                type: 'tool_call',
                name: 'google_search',
                summary: delta.arguments.queries.join(' · '),
              });
            }
          } else if (delta.type === 'url_context_call') {
            if (delta.arguments?.urls?.length) {
              params.onEvent({
                type: 'tool_call',
                name: 'url_context',
                summary: delta.arguments.urls.join(', '),
              });
            }
          } else if (delta.type === 'google_maps_call') {
            if (delta.arguments?.queries?.length) {
              params.onEvent({
                type: 'tool_call',
                name: 'google_maps',
                summary: delta.arguments.queries.join(' · '),
              });
            }
          } else if (delta.type === 'google_maps_result') {
            const before = collectedCitations.length;
            for (const item of delta.result || []) {
              for (const place of item.places || []) {
                pushCitation(place.name, place.url);
              }
            }
            if (collectedCitations.length > before) {
              params.onEvent({ type: 'citations', citations: [...collectedCitations] });
            }
          }
          continue;
        }

        if (event.event_type === 'interaction.completed') {
          if (event.interaction?.id) {
            latestInteractionId = event.interaction.id;
            params.onEvent({
              type: 'interaction_id',
              interactionId: latestInteractionId,
              modelUsed: activeModel,
            });
          }

          const u = event.interaction?.usage;
          if (u) {
            totalInputTokens += u.total_input_tokens ?? 0;
            totalOutputTokens += u.total_output_tokens ?? 0;
            totalThoughtTokens += u.total_thought_tokens ?? 0;
            totalCachedTokens += u.total_cached_tokens ?? 0;
            totalTokens += u.total_tokens ?? 0;
            params.onEvent({
              type: 'usage',
              usage: {
                inputTokens: totalInputTokens,
                outputTokens: totalOutputTokens,
                thoughtTokens: totalThoughtTokens,
                cachedTokens: totalCachedTokens,
                totalTokens,
              },
            });
          }

          for (const step of event.interaction?.steps || []) {
            if (step.type === 'function_call') {
              functionCallsMap.set(step.id, {
                id: step.id,
                name: step.name,
                args: step.arguments || {},
              });
            } else if (step.type === 'url_context_result') {
              const before = collectedCitations.length;
              for (const r of step.result || []) {
                if (r.url && r.status === 'success') {
                  pushCitation(r.url, r.url);
                }
              }
              if (collectedCitations.length > before) {
                params.onEvent({ type: 'citations', citations: [...collectedCitations] });
              }
            } else if (step.type === 'google_maps_result') {
              const before = collectedCitations.length;
              for (const item of step.result || []) {
                for (const place of item.places || []) {
                  pushCitation(place.name, place.url);
                }
              }
              if (collectedCitations.length > before) {
                params.onEvent({ type: 'citations', citations: [...collectedCitations] });
              }
            }
          }
          continue;
        }

        if (event.event_type === 'error') {
          throw new Error(event.error?.message || 'Frontier interaction stream error');
        }
      }

      recordModelSuccess(activeModel);
    } catch (error) {
      recordModelFailure(activeModel, error);
      const rawMsg = error instanceof Error ? error.message : String(error);

      // Clean retry logic on Round 1 before emitting content:
      // 1) If tool combination rejected on first try, strip built-ins and retry once with custom tools on same model
      if (
        !hasEmittedContent &&
        round === 1 &&
        includeBuiltins &&
        /tool|google_search|url_context|code_execution|invalid_argument/i.test(rawMsg)
      ) {
        includeBuiltins = false;
        round -= 1;
        continue;
      }

      // 2) If transient rate limit / capacity error before output, advance to next healthy free-tier model
      if (
        !hasEmittedContent &&
        round === 1 &&
        isTransientGeminiError(error) &&
        modelCandidateIndex + 1 < candidates.length
      ) {
        modelCandidateIndex += 1;
        activeModel = candidates[modelCandidateIndex];
        round -= 1;
        continue;
      }

      throw error;
    } finally {
      if (roundTimer) clearTimeout(roundTimer);
      params.signal?.removeEventListener('abort', onOuterAbort);
    }

    const pendingCalls = Array.from(functionCallsMap.values());
    if (pendingCalls.length === 0 || round === MAX_TOOL_ROUNDS || !latestInteractionId) {
      break;
    }

    const toolResponses: Interactions.FunctionResultStep[] = [];
    for (const call of pendingCalls) {
      params.onEvent({
        type: 'tool_call',
        name: call.name,
        args: call.args,
      });

      const res = await executeClavionToolCallAsync(call.name, call.args, memories);
      if (res.citations?.length) {
        const before = collectedCitations.length;
        for (const c of res.citations) {
          pushCitation(c.title, c.url);
        }
        if (collectedCitations.length > before) {
          params.onEvent({ type: 'citations', citations: [...collectedCitations] });
        }
      }

      params.onEvent({
        type: 'tool_result',
        name: call.name,
        summary: res.summary,
        citations: res.citations,
      });

      toolResponses.push({
        type: 'function_result',
        call_id: call.id,
        name: call.name,
        result: JSON.stringify(res.payload),
      });
    }

    nextInput = toolResponses;
  }

  params.onEvent({
    type: 'done',
    interactionId: latestInteractionId,
    modelUsed: activeModel,
    citations: [...collectedCitations],
    usage: {
      inputTokens: totalInputTokens,
      outputTokens: totalOutputTokens,
      thoughtTokens: totalThoughtTokens,
      cachedTokens: totalCachedTokens,
      totalTokens,
    },
  });

  return {
    interactionId: latestInteractionId,
    modelUsed: activeModel,
    inputTokens: totalInputTokens,
    outputTokens: totalOutputTokens,
    thoughtTokens: totalThoughtTokens,
  };
}
