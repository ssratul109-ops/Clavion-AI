import { ThinkingLevel, Type, type Content, type GoogleGenAI } from '@google/genai';
import type {
  ArtifactTabItem,
  CanvasContextPayload,
  CitationItem,
  IntelligenceMode,
  PlaceCitationItem,
  StreamEvent,
} from '../../src/types/clavion.ts';
import {
  detectCompanionTabRequest,
  extractLiveDocFromMessage,
  normalizeArtifactTabs,
} from '../../src/lib/liveDocUtils.ts';
import {
  CLAVION_FALLBACK_MODELS,
  clampThinkingLevelForModel,
  generateContentWithModelFallback,
  rankHealthyModels,
  recordModelFailure,
  recordModelSuccess,
  supportsThinkingModel,
} from './config.ts';

interface LiveDocSectionPlan {
  heading: string;
  placeholder: string;
  focusBrief: string;
  targetWords: number;
}

interface LiveDocOutlinePlan {
  title: string;
  subtitle: string;
  introChatLine: string;
  sections: LiveDocSectionPlan[];
}

export interface LiveDocRunInput {
  ai: GoogleGenAI;
  prompt: string;
  mode: IntelligenceMode;
  resolvedMode: IntelligenceMode;
  detectedIntent: string;
  preferredModel?: string;
  systemInstruction: string;
  baseContents: Content[];
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  canvasContext?: CanvasContextPayload;
  citations: CitationItem[];
  places: PlaceCitationItem[];
  signal?: AbortSignal;
  emit: (event: StreamEvent) => void;
  onSuccessModel?: (
    model: string,
    usage: { inputTokens: number; outputTokens: number; thinkingTokens: number },
  ) => void;
}

function selectFlagshipModels(preferredModel?: string): string[] {
  const base = [...CLAVION_FALLBACK_MODELS.deepChain];
  if (preferredModel && preferredModel !== 'auto' && !preferredModel.startsWith('gemma-')) {
    return [preferredModel, ...base.filter((m) => m !== preferredModel)];
  }
  return rankHealthyModels(base.map((m) => ({ model: m }))).map((x) => x.model);
}

function formatSecLabel(ms: number): string {
  const secs = Math.max(1, Math.round(ms / 1000));
  return `${secs}s`;
}

function extractTrailingTagStream<T extends string>(
  raw: string,
  tag: T,
): { body: string; note: string; inNote: boolean } {
  const openTag = `<${tag}>`;
  const closeTag = `</${tag}>`;
  const openIdx = raw.indexOf(openTag);
  if (openIdx === -1) {
    return { body: raw, note: '', inNote: false };
  }
  const body = raw.slice(0, openIdx);
  const rest = raw.slice(openIdx + openTag.length);
  const closeIdx = rest.indexOf(closeTag);
  const note = closeIdx === -1 ? rest : rest.slice(0, closeIdx);
  return { body, note, inNote: closeIdx === -1 };
}

function buildUpdatedTabs(
  baseTabs: ArtifactTabItem[] | undefined,
  activeTabId: string | undefined,
  updatedContent: string,
  fallbackKind: CanvasContextPayload['kind'],
  fallbackLanguage?: string,
): { tabs: ArtifactTabItem[]; activeTabId: string } {
  if (!baseTabs || baseTabs.length === 0) {
    const id = activeTabId || 'tab_1';
    return {
      tabs: [
        {
          id,
          title: 'Tab 1',
          content: updatedContent,
          kind: fallbackKind,
          language: fallbackLanguage,
        },
      ],
      activeTabId: id,
    };
  }
  const effectiveId = activeTabId || baseTabs[0].id;
  const nextTabs = baseTabs.map((t) =>
    t.id === effectiveId ? { ...t, content: updatedContent } : t,
  );
  return { tabs: nextTabs, activeTabId: effectiveId };
}

async function runCompanionTabOrchestration(options: {
  input: LiveDocRunInput;
  baseArtifact: {
    id: string;
    title: string;
    kind: CanvasContextPayload['kind'];
    language?: string;
    tabs: ArtifactTabItem[];
    primarySourceContent: string;
  };
  tabTitle: string;
}): Promise<boolean> {
  const { input, baseArtifact, tabTitle } = options;
  const models = selectFlagshipModels(input.preferredModel);
  const passStart = Date.now();
  const newTabId = `tab_${Date.now().toString(36)}`;
  const addTabOpId = `op_add_tab_${Date.now().toString(36)}`;

  input.emit({
    type: 'stage',
    stage: `Structuring "${tabTitle}" tab for "${baseArtifact.title}"`,
    intent: 'canvas companion tab',
    resolvedMode: input.resolvedMode,
  });

  // Pass 1: Plan structured outline inside the new companion tab (matches every Part / section of source doc)
  let plan: LiveDocOutlinePlan | null = null;
  let planModelUsed = models[0];
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalThinkingTokens = 0;

  const outlinePrompt = [
    `The user already has a primary document in Clavion Docs ("${baseArtifact.title}") and wants a NEW companion tab added alongside it.`,
    `User Request: ${input.prompt}`,
    `Target New Tab Title (keep 2–4 concise words): ${tabTitle}`,
    ``,
    `<source_document>`,
    baseArtifact.primarySourceContent.slice(0, 26_000),
    `</source_document>`,
    ``,
    `Planning Rules:`,
    `- Carefully inspect EVERY part / section / scene in <source_document> so NOTHING is skipped.`,
    `- Design 3 to 6 sequential sections (grouping Parts cleanly if there are many, e.g. Parts 1–2, Parts 3–4, etc., so every single part gets full serial items) with unique bracket placeholders like "[Group 1: Parts 1–2]" or "[Section 1: Overview]".`,
    `- Respect every constraint in the user's request (e.g. character style, consistency rules, serial numbering, formatting, language).`,
    `- For introChatLine: write 1 natural, helpful sentence in the user's language saying you added the new "${tabTitle}" tab to the document.`,
  ].join('\n');

  try {
    const outlineResponse = await generateContentWithModelFallback(
      models,
      (model, attemptSignal) => {
        planModelUsed = model;
        return input.ai.models.generateContent({
          model,
          contents: [{ role: 'user', parts: [{ text: outlinePrompt }] }],
          config: {
            abortSignal: attemptSignal,
            systemInstruction:
              'You are Clavion Docs Architect. Return clean valid JSON planning the companion tab content faithfully covering every section of the source document.',
            ...(supportsThinkingModel(model)
              ? {
                  thinkingConfig: {
                    thinkingLevel: clampThinkingLevelForModel(model, ThinkingLevel.LOW),
                  },
                }
              : {}),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                subtitle: { type: Type.STRING },
                introChatLine: { type: Type.STRING },
                sections: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      heading: { type: Type.STRING },
                      placeholder: { type: Type.STRING },
                      focusBrief: { type: Type.STRING },
                      targetWords: { type: Type.INTEGER },
                    },
                    required: ['heading', 'placeholder', 'focusBrief', 'targetWords'],
                  },
                },
              },
              required: ['title', 'subtitle', 'introChatLine', 'sections'],
            },
          },
        });
      },
      (used) => {
        planModelUsed = used;
      },
      22_000,
    );

    const meta = (
      outlineResponse as {
        usageMetadata?: {
          promptTokenCount?: number;
          candidatesTokenCount?: number;
          thoughtsTokenCount?: number;
        };
      }
    ).usageMetadata;
    if (meta) {
      totalInputTokens += meta.promptTokenCount ?? 0;
      totalOutputTokens += meta.candidatesTokenCount ?? 0;
      totalThinkingTokens += meta.thoughtsTokenCount ?? 0;
    }

    const parsed = JSON.parse((outlineResponse.text ?? '{}').trim()) as Partial<LiveDocOutlinePlan>;
    if (Array.isArray(parsed.sections) && parsed.sections.length >= 2) {
      const cleanTitle =
        typeof parsed.title === 'string' && parsed.title.trim().length >= 2
          ? parsed.title.trim().slice(0, 42)
          : tabTitle;
      plan = {
        title: cleanTitle,
        subtitle: typeof parsed.subtitle === 'string' ? parsed.subtitle.trim().slice(0, 180) : '',
        introChatLine:
          typeof parsed.introChatLine === 'string' && parsed.introChatLine.trim()
            ? parsed.introChatLine.trim().slice(0, 260)
            : `Added the **${cleanTitle}** tab inside **${baseArtifact.title}**.`,
        sections: parsed.sections.slice(0, 6).map((s, idx) => {
          const heading =
            typeof s.heading === 'string' && s.heading.trim()
              ? s.heading.trim().slice(0, 110)
              : `Batch ${idx + 1}`;
          const rawPlaceholder =
            typeof s.placeholder === 'string' && s.placeholder.trim()
              ? s.placeholder.trim()
              : `[Batch ${idx + 1}: ${heading}]`;
          const placeholder =
            rawPlaceholder.startsWith('[') && rawPlaceholder.endsWith(']')
              ? rawPlaceholder
              : `[${rawPlaceholder.replace(/[[\]]/g, '')}]`;
          return {
            heading,
            placeholder,
            focusBrief:
              typeof s.focusBrief === 'string' && s.focusBrief.trim()
                ? s.focusBrief.trim().slice(0, 500)
                : `Produce complete serial deliverables for ${heading}.`,
            targetWords:
              typeof s.targetWords === 'number' && Number.isFinite(s.targetWords)
                ? Math.max(180, Math.min(480, Math.round(s.targetWords)))
                : 280,
          };
        }),
      };
    }
  } catch {
    return false;
  }

  if (!plan || input.signal?.aborted) {
    return false;
  }

  const resolvedTabTitle = plan.title || tabTitle;
  const initialTabMd = [
    `# ${resolvedTabTitle}`,
    plan.subtitle ? `*${plan.subtitle}*` : '',
    '',
    ...plan.sections.flatMap((s) => [s.placeholder, '']),
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');

  let currentTabContent = initialTabMd;
  const allTabs: ArtifactTabItem[] = [
    ...baseArtifact.tabs,
    {
      id: newTabId,
      title: resolvedTabTitle,
      content: initialTabMd,
      kind: 'markdown',
      language: 'markdown',
    },
  ];

  // Open existing artifact with the newly added tab activated immediately!
  input.emit({
    type: 'artifact_open',
    artifact: {
      id: baseArtifact.id,
      title: baseArtifact.title,
      kind: baseArtifact.kind,
      language: baseArtifact.language,
      content: initialTabMd,
      activeTabId: newTabId,
      tabs: allTabs,
    },
  });

  input.emit({
    type: 'tool_call',
    toolCall: {
      name: 'Clavion Docs',
      summary: `Added tab "${resolvedTabTitle}"`,
    },
  });

  input.emit({
    type: 'artifact_patch',
    artifactPatch: {
      artifactId: baseArtifact.id,
      mode: 'add_tab',
      targetTabId: newTabId,
      targetTabTitle: resolvedTabTitle,
      sectionLabel: `Added tab: ${resolvedTabTitle}`,
      delta: initialTabMd,
      opId: addTabOpId,
      opAction: 'add_tab',
      opStatus: 'done',
      durationMs: Date.now() - passStart,
    },
  });

  let writtenTail = '';
  let activeModelUsed = planModelUsed;

  for (let sIdx = 0; sIdx < plan.sections.length; sIdx++) {
    if (input.signal?.aborted) break;
    const sec = plan.sections[sIdx];
    const secStart = Date.now();
    const opId = `op_tab_${sIdx + 1}`;

    input.emit({
      type: 'stage',
      stage: `Drafting ${sec.heading} in "${resolvedTabTitle}" (${sIdx + 1}/${plan.sections.length})`,
      intent: input.detectedIntent,
      resolvedMode: input.resolvedMode,
    });

    input.emit({
      type: 'artifact_patch',
      artifactPatch: {
        artifactId: baseArtifact.id,
        mode: 'replace_placeholder',
        targetTabId: newTabId,
        targetTabTitle: resolvedTabTitle,
        targetMarker: sec.placeholder,
        sectionLabel: sec.heading,
        delta: '',
        opId,
        opAction: 'update',
        opStatus: 'running',
      },
    });

    const sectionPrompt = [
      `Write SECTION ${sIdx + 1} of ${plan.sections.length} for the "${resolvedTabTitle}" tab of "${baseArtifact.title}".`,
      `Overall User Request: ${input.prompt}`,
      ``,
      `Current Section Heading (start directly with "## ${sec.heading}"): ${sec.heading}`,
      `Scope & Serial Mapping Focus: ${sec.focusBrief}`,
      `Target Length: ~${sec.targetWords} words — complete every item serially with copy-ready specificity.`,
      writtenTail
        ? `\nPrevious Tab Section Tail (continue numbering & continuity cleanly without repeating):\n---\n${writtenTail.slice(-1600)}\n---`
        : '',
      `\n<source_document>`,
      baseArtifact.primarySourceContent.slice(0, 22_000),
      `</source_document>`,
      ``,
      `CRITICAL RULES:`,
      `- Output ONLY Markdown for this section starting directly with "## ${sec.heading}". Zero meta chatter, zero placeholders.`,
      `- Strictly obey every constraint in the user's request (character style, quality keywords, numbering order, language).`,
    ]
      .filter(Boolean)
      .join('\n');

    let sectionBuffer = '';
    for (let mIdx = 0; mIdx < models.length; mIdx++) {
      if (input.signal?.aborted) break;
      const model = models[mIdx];
      activeModelUsed = model;
      const attemptAbort = new AbortController();
      const onOuterAbort = () => attemptAbort.abort(input.signal?.reason);
      input.signal?.addEventListener('abort', onOuterAbort, { once: true });
      let stallTimer: ReturnType<typeof setTimeout> | undefined;
      const resetStall = () => {
        if (stallTimer) clearTimeout(stallTimer);
        stallTimer = setTimeout(() => {
          attemptAbort.abort(new Error(`ATTEMPT_TIMEOUT: ${model} companion tab section ${sIdx + 1} stalled`));
        }, 28_000);
      };
      resetStall();

      try {
        const stream = await input.ai.models.generateContentStream({
          model,
          contents: [{ role: 'user', parts: [{ text: sectionPrompt }] }],
          config: {
            abortSignal: attemptAbort.signal,
            systemInstruction: input.systemInstruction,
            ...(supportsThinkingModel(model)
              ? {
                  thinkingConfig: {
                    thinkingLevel: clampThinkingLevelForModel(model, ThinkingLevel.LOW),
                  },
                }
              : {}),
          },
        });

        for await (const chunk of stream) {
          resetStall();
          const meta = (
            chunk as {
              usageMetadata?: {
                promptTokenCount?: number;
                candidatesTokenCount?: number;
                thoughtsTokenCount?: number;
              };
            }
          ).usageMetadata;
          if (meta) {
            totalInputTokens += meta.promptTokenCount ?? 0;
            totalOutputTokens += meta.candidatesTokenCount ?? 0;
            totalThinkingTokens += meta.thoughtsTokenCount ?? 0;
          }
          const delta = chunk.text ?? '';
          if (!delta) continue;
          sectionBuffer += delta;
          input.emit({
            type: 'artifact_patch',
            artifactPatch: {
              artifactId: baseArtifact.id,
              mode: 'replace_placeholder',
              targetTabId: newTabId,
              targetTabTitle: resolvedTabTitle,
              targetMarker: sec.placeholder,
              sectionLabel: sec.heading,
              delta,
              opId,
              opAction: 'update',
              opStatus: 'running',
            },
          });
        }

        if (!sectionBuffer.trim() && !input.signal?.aborted) {
          throw new Error(`EMPTY_MODEL_RESPONSE: ${model} returned empty companion tab section`);
        }
        recordModelSuccess(model);
        break;
      } catch (err) {
        recordModelFailure(model, err);
        if (input.signal?.aborted || sectionBuffer.length > 40 || mIdx === models.length - 1) {
          if (!sectionBuffer.trim()) {
            sectionBuffer = `## ${sec.heading}\n\n*(Section interrupted before completion.)*`;
            input.emit({
              type: 'artifact_patch',
              artifactPatch: {
                artifactId: baseArtifact.id,
                mode: 'replace_placeholder',
                targetTabId: newTabId,
                targetTabTitle: resolvedTabTitle,
                targetMarker: sec.placeholder,
                sectionLabel: sec.heading,
                delta: sectionBuffer,
                opId,
                opAction: 'update',
                opStatus: 'running',
              },
            });
          }
          break;
        }
      } finally {
        if (stallTimer) clearTimeout(stallTimer);
        input.signal?.removeEventListener('abort', onOuterAbort);
      }
    }

    const cleanSection = sectionBuffer.trim();
    if (currentTabContent.includes(sec.placeholder)) {
      currentTabContent = currentTabContent.replace(sec.placeholder, cleanSection);
    } else {
      currentTabContent = `${currentTabContent}\n\n${cleanSection}`;
    }
    writtenTail = cleanSection;

    input.emit({
      type: 'artifact_patch',
      artifactPatch: {
        artifactId: baseArtifact.id,
        mode: 'replace_placeholder',
        targetTabId: newTabId,
        targetTabTitle: resolvedTabTitle,
        targetMarker: sec.placeholder,
        sectionLabel: sec.heading,
        delta: '',
        opId,
        opAction: 'update',
        opStatus: 'done',
        durationMs: Date.now() - secStart,
      },
    });
  }

  if (input.signal?.aborted) {
    return true;
  }

  const finalTabs = allTabs.map((t) =>
    t.id === newTabId ? { ...t, content: currentTabContent } : t,
  );
  const elapsedLabel = formatSecLabel(Date.now() - passStart);
  const chatSummary = [
    plan.introChatLine,
    '',
    `Added **${resolvedTabTitle}** tab to **${baseArtifact.title}** (${plan.sections.length} sections completed in ${elapsedLabel}) while keeping your previous tab(s) intact.`,
  ].join('\n');

  input.emit({ type: 'token', text: chatSummary });
  input.emit({
    type: 'followups',
    followUps: [
      `Make prompts even more cinematic`,
      `Add a Voiceover Clean tab`,
      `Generate viral titles & thumbnail ideas tab`,
    ],
  });
  input.emit({
    type: 'artifact_close',
    artifact: {
      id: baseArtifact.id,
      title: baseArtifact.title,
      kind: baseArtifact.kind,
      language: baseArtifact.language,
      content: currentTabContent,
      activeTabId: newTabId,
      tabs: finalTabs,
    },
  });

  input.onSuccessModel?.(activeModelUsed, {
    inputTokens: totalInputTokens,
    outputTokens: totalOutputTokens,
    thinkingTokens: totalThinkingTokens,
  });

  input.emit({
    type: 'done',
    intent: 'canvas companion tab',
    resolvedMode: input.resolvedMode,
    modelUsed: activeModelUsed,
    citations: input.citations.slice(0, 12),
    places: input.places.slice(0, 10),
  });

  return true;
}

async function runCanvasSurgicalEdit(input: LiveDocRunInput): Promise<boolean> {
  const ctx = input.canvasContext!;
  const artifactId = ctx.artifactId || `canvas_${Date.now()}`;
  const kind = ctx.kind || 'markdown';
  const language = ctx.language || kind;
  const activeTabId = ctx.activeTabId || ctx.tabs?.[0]?.id || 'tab_1';
  const activeTabTitle = ctx.activeTabTitle || ctx.tabs?.find((t) => t.id === activeTabId)?.title || 'Tab 1';

  // Check if the user asked inside Canvas bar to create a NEW companion tab!
  const companionCheck = detectCompanionTabRequest({
    prompt: input.prompt,
    hasExistingDoc: true,
  });
  if (companionCheck.shouldAddTab) {
    const baseTabs =
      ctx.tabs && ctx.tabs.length > 0
        ? ctx.tabs
        : [
            {
              id: activeTabId,
              title: activeTabTitle,
              content: ctx.content,
              kind,
              language,
            },
          ];
    return runCompanionTabOrchestration({
      input,
      baseArtifact: {
        id: artifactId,
        title: ctx.title,
        kind,
        language,
        tabs: baseTabs,
        primarySourceContent: baseTabs[0]?.content || ctx.content,
      },
      tabTitle: companionCheck.suggestedTitle,
    });
  }

  const models = selectFlagshipModels(input.preferredModel);
  const opId = `op_update_${Date.now().toString(36)}`;
  const startedAt = Date.now();
  const baseTabsState = buildUpdatedTabs(ctx.tabs, activeTabId, ctx.content, kind, language);

  input.emit({
    type: 'stage',
    stage: `Updating "${ctx.title}" (${activeTabTitle}) in Canvas`,
    intent: 'canvas edit',
    resolvedMode: input.resolvedMode,
  });

  input.emit({
    type: 'artifact_open',
    artifact: {
      id: artifactId,
      title: ctx.title,
      kind,
      language,
      content: ctx.content,
      activeTabId: baseTabsState.activeTabId,
      tabs: baseTabsState.tabs,
    },
  });

  input.emit({
    type: 'tool_call',
    toolCall: {
      name: 'Clavion Docs',
      summary: ctx.tabs && ctx.tabs.length > 1 ? `Updating "${activeTabTitle}" tab` : `Updating "${ctx.title}"`,
    },
  });

  input.emit({
    type: 'artifact_patch',
    artifactPatch: {
      artifactId,
      mode: 'replace_full',
      targetTabId: baseTabsState.activeTabId,
      targetTabTitle: activeTabTitle,
      sectionLabel: `Updating ${activeTabTitle === 'Tab 1' ? ctx.title : activeTabTitle}`,
      delta: '',
      opId,
      opAction: 'update',
      opStatus: 'running',
    },
  });

  const targetSection = ctx.targetNote?.trim()
    ? `\n\nSURGICAL TARGET CONSTRAINT:\n${ctx.targetNote.trim()}`
    : '';

  const editPrompt = [
    `You are performing a precise, senior-craft live document update inside Clavion Canvas.`,
    `Document Title: ${ctx.title} (${language}) — Active Tab: ${activeTabTitle}`,
    `Requested Change: ${input.prompt}${targetSection}`,
    ``,
    `STRICT OUTPUT FORMAT:`,
    `1. Inside <doc_body>...</doc_body>, output the COMPLETE updated ${language} content cleanly with zero markdown wrapper commentary inside the tag (for raw HTML/SVG/code/markdown, emit the pure file content directly inside <doc_body>). Preserve every unrelated part faithfully while executing the requested improvement at flagship quality.`,
    `2. After </doc_body>, inside <chat_note>...</chat_note>, write 1 to 3 concise sentences in the user's language summarizing what you updated in Canvas.`,
    ``,
    `<current_document>`,
    ctx.content.slice(0, 48_000),
    `</current_document>`,
  ].join('\n');

  let activeModelUsed = models[0];
  let inputTokens = 0;
  let outputTokens = 0;
  let thinkingTokens = 0;
  let succeeded = false;

  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    if (input.signal?.aborted) return false;
    activeModelUsed = model;
    let rawBuffer = '';
    let lastBodySentLen = 0;
    let lastFlushAt = 0;

    const attemptAbort = new AbortController();
    const onOuterAbort = () => attemptAbort.abort(input.signal?.reason);
    input.signal?.addEventListener('abort', onOuterAbort, { once: true });
    let stallTimer: ReturnType<typeof setTimeout> | undefined;
    const resetStall = () => {
      if (stallTimer) clearTimeout(stallTimer);
      stallTimer = setTimeout(() => {
        attemptAbort.abort(new Error(`ATTEMPT_TIMEOUT: ${model} Canvas update stalled`));
      }, 32_000);
    };
    resetStall();

    try {
      const stream = await input.ai.models.generateContentStream({
        model,
        contents: [{ role: 'user', parts: [{ text: editPrompt }] }],
        config: {
          abortSignal: attemptAbort.signal,
          systemInstruction: input.systemInstruction,
          ...(supportsThinkingModel(model)
            ? {
                thinkingConfig: {
                  thinkingLevel: clampThinkingLevelForModel(model, ThinkingLevel.MEDIUM),
                },
              }
            : {}),
        },
      });

      for await (const chunk of stream) {
        resetStall();
        const meta = (
          chunk as {
            usageMetadata?: {
              promptTokenCount?: number;
              candidatesTokenCount?: number;
              thoughtsTokenCount?: number;
            };
          }
        ).usageMetadata;
        if (meta) {
          inputTokens = meta.promptTokenCount ?? inputTokens;
          outputTokens = meta.candidatesTokenCount ?? outputTokens;
          thinkingTokens = meta.thoughtsTokenCount ?? thinkingTokens;
        }
        const piece = chunk.text ?? '';
        if (!piece) continue;
        rawBuffer += piece;

        const openDocIdx = rawBuffer.indexOf('<doc_body>');
        if (openDocIdx !== -1) {
          const afterOpen = rawBuffer.slice(openDocIdx + '<doc_body>'.length);
          const closeDocIdx = afterOpen.indexOf('</doc_body>');
          const docSoFar = (
            closeDocIdx === -1 ? afterOpen : afterOpen.slice(0, closeDocIdx)
          ).replace(/^\r?\n/, '');

          const safeDoc =
            closeDocIdx === -1 && docSoFar.includes('<')
              ? docSoFar.slice(0, Math.max(lastBodySentLen, docSoFar.lastIndexOf('<')))
              : docSoFar;

          const now = Date.now();
          if (
            safeDoc.length > lastBodySentLen &&
            (closeDocIdx !== -1 || now - lastFlushAt >= 90 || safeDoc.length - lastBodySentLen >= 80)
          ) {
            lastBodySentLen = safeDoc.length;
            lastFlushAt = now;
            input.emit({
              type: 'artifact_patch',
              artifactPatch: {
                artifactId,
                mode: 'replace_full',
                targetTabId: baseTabsState.activeTabId,
                targetTabTitle: activeTabTitle,
                sectionLabel: `Updating ${activeTabTitle === 'Tab 1' ? ctx.title : activeTabTitle}`,
                delta: safeDoc,
                opId,
                opAction: 'update',
                opStatus: 'running',
              },
            });
          }
        }
      }

      const openDocIdx = rawBuffer.indexOf('<doc_body>');
      const closeDocIdx = rawBuffer.indexOf('</doc_body>');
      let finalDoc = '';
      let chatNote = '';
      if (openDocIdx !== -1) {
        const bodyStart = openDocIdx + '<doc_body>'.length;
        finalDoc = (
          closeDocIdx !== -1 ? rawBuffer.slice(bodyStart, closeDocIdx) : rawBuffer.slice(bodyStart)
        )
          .replace(/^\r?\n/, '')
          .replace(/\r?\n$/, '')
          .trim();
        const afterClose = closeDocIdx !== -1 ? rawBuffer.slice(closeDocIdx + '</doc_body>'.length) : '';
        const parsedNote = extractTrailingTagStream(afterClose, 'chat_note');
        chatNote = (parsedNote.note || afterClose.replace(/<\/?chat_note>/gi, '')).trim();
      } else if (rawBuffer.trim().length > 40) {
        finalDoc = rawBuffer.trim();
      }

      if (!finalDoc || finalDoc.length < 20) {
        throw new Error(`EMPTY_MODEL_RESPONSE: ${model} did not return <doc_body> content.`);
      }

      const durationMs = Date.now() - startedAt;
      const finalTabsState = buildUpdatedTabs(
        baseTabsState.tabs,
        baseTabsState.activeTabId,
        finalDoc,
        kind,
        language,
      );

      input.emit({
        type: 'artifact_patch',
        artifactPatch: {
          artifactId,
          mode: 'replace_full',
          targetTabId: finalTabsState.activeTabId,
          targetTabTitle: activeTabTitle,
          sectionLabel: `Updated ${activeTabTitle === 'Tab 1' ? ctx.title : activeTabTitle}`,
          delta: finalDoc,
          opId,
          opAction: 'update',
          opStatus: 'done',
          durationMs,
        },
      });

      const finalChat =
        chatNote || `Updated **${ctx.title}** in Canvas (${formatSecLabel(durationMs)}).`;
      input.emit({ type: 'token', text: finalChat });
      input.emit({
        type: 'artifact_close',
        artifact: {
          id: artifactId,
          title: ctx.title,
          kind,
          language,
          content: finalDoc,
          activeTabId: finalTabsState.activeTabId,
          tabs: finalTabsState.tabs,
        },
      });
      input.emit({
        type: 'done',
        intent: 'canvas edit',
        resolvedMode: input.resolvedMode,
        modelUsed: activeModelUsed,
        citations: input.citations.slice(0, 12),
        places: input.places.slice(0, 10),
      });

      recordModelSuccess(model);
      input.onSuccessModel?.(activeModelUsed, { inputTokens, outputTokens, thinkingTokens });
      succeeded = true;
      break;
    } catch (err) {
      recordModelFailure(model, err);
      if (input.signal?.aborted || lastBodySentLen > 40 || i === models.length - 1) {
        throw err;
      }
    } finally {
      if (stallTimer) clearTimeout(stallTimer);
      input.signal?.removeEventListener('abort', onOuterAbort);
    }
  }

  return succeeded;
}

export async function runLiveDocOrchestration(input: LiveDocRunInput): Promise<boolean> {
  if (input.canvasContext) {
    return runCanvasSurgicalEdit(input);
  }

  const models = selectFlagshipModels(input.preferredModel);
  const artifactId = `doc_${Date.now().toString(36)}`;
  const pass1Start = Date.now();

  // Check if user wants to evolve or add a companion tab to a prior <clavion_doc> from chat history
  const prevDocMsg = [...input.history]
    .reverse()
    .find((t) => t.role === 'assistant' && t.content.includes('<clavion_doc'));
  const prevExtracted = prevDocMsg ? extractLiveDocFromMessage(prevDocMsg.content) : null;
  const previousArtifact = prevExtracted?.artifact || null;

  if (previousArtifact) {
    const companionCheck = detectCompanionTabRequest({
      prompt: input.prompt,
      hasExistingDoc: true,
    });
    if (companionCheck.shouldAddTab) {
      const existingTabs = normalizeArtifactTabs(previousArtifact);
      return runCompanionTabOrchestration({
        input,
        baseArtifact: {
          id: previousArtifact.id,
          title: previousArtifact.title,
          kind: previousArtifact.kind,
          language: previousArtifact.language,
          tabs: existingTabs,
          primarySourceContent: existingTabs[0]?.content || previousArtifact.content,
        },
        tabTitle: companionCheck.suggestedTitle,
      });
    }
  }

  input.emit({
    type: 'stage',
    stage: previousArtifact
      ? `Structuring enhanced version of "${previousArtifact.title}"`
      : 'Architecting document outline',
    intent: input.detectedIntent,
    resolvedMode: input.resolvedMode,
  });

  // Pass 1: Structured Outline with Named Placeholders
  let plan: LiveDocOutlinePlan | null = null;
  let planModelUsed = models[0];
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalThinkingTokens = 0;

  const outlinePrompt = [
    `Plan an extraordinary, publication-grade multi-section Markdown document or full script for the user's request.`,
    `User Request: ${input.prompt}`,
    previousArtifact
      ? `\nExisting Document to Upgrade/Expand (preserve strengths, fix weaknesses, elevate depth):\nTitle: ${previousArtifact.title}\n${previousArtifact.content.slice(0, 10_000)}`
      : '',
    ``,
    `Design Rules:`,
    `- Choose 4 to 7 clear, high-impact sections matching the true scope & requested duration (e.g. if user asked for a 10-minute video script, design 6 rich sequential acts totaling ~1,500–1,800 spoken words so every single minute has substance; if they asked for a full engineering guide/report, cover architecture, mechanics, edge cases, examples, and checklist).`,
    `- Each section must have a unique bracket placeholder string like "[Part 1: Hook & Cold Open]" or "[Section 1: Overview]". Match placeholders concisely in the outline.`,
    `- Match the user's language/dialect effortlessly for headings and introChatLine (English, Bengali বাংলা, or Banglish).`,
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const outlineResponse = await generateContentWithModelFallback(
      models,
      (model, attemptSignal) => {
        planModelUsed = model;
        return input.ai.models.generateContent({
          model,
          contents: [{ role: 'user', parts: [{ text: outlinePrompt }] }],
          config: {
            abortSignal: attemptSignal,
            systemInstruction:
              'You are Clavion Docs Architect. Return clean valid JSON planning a thorough multi-section document. Never compress scope.',
            ...(supportsThinkingModel(model)
              ? {
                  thinkingConfig: {
                    thinkingLevel: clampThinkingLevelForModel(model, ThinkingLevel.LOW),
                  },
                }
              : {}),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                subtitle: { type: Type.STRING },
                introChatLine: { type: Type.STRING },
                sections: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      heading: { type: Type.STRING },
                      placeholder: { type: Type.STRING },
                      focusBrief: { type: Type.STRING },
                      targetWords: { type: Type.INTEGER },
                    },
                    required: ['heading', 'placeholder', 'focusBrief', 'targetWords'],
                  },
                },
              },
              required: ['title', 'subtitle', 'introChatLine', 'sections'],
            },
          },
        });
      },
      (used) => {
        planModelUsed = used;
      },
      20_000,
    );

    const meta = (
      outlineResponse as {
        usageMetadata?: {
          promptTokenCount?: number;
          candidatesTokenCount?: number;
          thoughtsTokenCount?: number;
        };
      }
    ).usageMetadata;
    if (meta) {
      totalInputTokens += meta.promptTokenCount ?? 0;
      totalOutputTokens += meta.candidatesTokenCount ?? 0;
      totalThinkingTokens += meta.thoughtsTokenCount ?? 0;
    }

    const parsed = JSON.parse((outlineResponse.text ?? '{}').trim()) as Partial<LiveDocOutlinePlan>;
    if (
      typeof parsed.title === 'string' &&
      parsed.title.trim().length >= 3 &&
      Array.isArray(parsed.sections) &&
      parsed.sections.length >= 3
    ) {
      const sanitizedSections: LiveDocSectionPlan[] = parsed.sections
        .slice(0, 7)
        .map((s, idx) => {
          const heading =
            typeof s.heading === 'string' && s.heading.trim()
              ? s.heading.trim().slice(0, 110)
              : `Part ${idx + 1}`;
          const rawPlaceholder =
            typeof s.placeholder === 'string' && s.placeholder.trim()
              ? s.placeholder.trim()
              : `[Part ${idx + 1}: ${heading}]`;
          const placeholder =
            rawPlaceholder.startsWith('[') && rawPlaceholder.endsWith(']')
              ? rawPlaceholder
              : `[${rawPlaceholder.replace(/[[\]]/g, '')}]`;
          return {
            heading,
            placeholder,
            focusBrief:
              typeof s.focusBrief === 'string' && s.focusBrief.trim()
                ? s.focusBrief.trim().slice(0, 500)
                : `Write deep, complete content for ${heading}.`,
            targetWords:
              typeof s.targetWords === 'number' && Number.isFinite(s.targetWords)
                ? Math.max(160, Math.min(480, Math.round(s.targetWords)))
                : 260,
          };
        });

      plan = {
        title: parsed.title.trim().slice(0, 120),
        subtitle: typeof parsed.subtitle === 'string' ? parsed.subtitle.trim().slice(0, 180) : '',
        introChatLine:
          typeof parsed.introChatLine === 'string' && parsed.introChatLine.trim()
            ? parsed.introChatLine.trim().slice(0, 260)
            : `Writing "${parsed.title.trim()}" section by section in Clavion Docs:`,
        sections: sanitizedSections,
      };
    }
  } catch {
    return false;
  }

  if (!plan || input.signal?.aborted) {
    return false;
  }

  const initialOutlineMd = [
    `# ${plan.title}`,
    plan.subtitle ? `*${plan.subtitle}*` : '',
    '',
    ...plan.sections.flatMap((s) => [s.placeholder, '']),
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');

  let currentDocContent = initialOutlineMd;

  input.emit({
    type: 'artifact_open',
    artifact: {
      id: artifactId,
      title: plan.title,
      kind: 'markdown',
      language: 'markdown',
      content: initialOutlineMd,
      activeTabId: 'tab_1',
      tabs: [
        {
          id: 'tab_1',
          title: 'Tab 1',
          content: initialOutlineMd,
          kind: 'markdown',
          language: 'markdown',
        },
      ],
    },
  });

  input.emit({
    type: 'tool_call',
    toolCall: {
      name: 'Clavion Docs',
      summary: `Created "${plan.title}" (${plan.sections.length} live sections)`,
    },
  });

  input.emit({
    type: 'artifact_patch',
    artifactPatch: {
      artifactId,
      mode: 'append',
      targetTabId: 'tab_1',
      targetTabTitle: 'Tab 1',
      sectionLabel: 'Created outline',
      delta: '',
      opId: 'op_create_outline',
      opAction: 'create',
      opStatus: 'done',
      durationMs: Date.now() - pass1Start,
    },
  });

  // Pass 2: Sequentially stream every section live into its exact placeholder
  let writtenTail = '';
  let activeModelUsed = planModelUsed;

  for (let sIdx = 0; sIdx < plan.sections.length; sIdx++) {
    if (input.signal?.aborted) break;
    const sec = plan.sections[sIdx];
    const secStart = Date.now();
    const opId = `op_sec_${sIdx + 1}`;

    input.emit({
      type: 'stage',
      stage: `Writing ${sec.heading} (${sIdx + 1}/${plan.sections.length})`,
      intent: input.detectedIntent,
      resolvedMode: input.resolvedMode,
    });

    input.emit({
      type: 'artifact_patch',
      artifactPatch: {
        artifactId,
        mode: 'replace_placeholder',
        targetTabId: 'tab_1',
        targetTabTitle: 'Tab 1',
        targetMarker: sec.placeholder,
        sectionLabel: sec.heading,
        delta: '',
        opId,
        opAction: 'update',
        opStatus: 'running',
      },
    });

    const sectionPrompt = [
      `Write SECTION ${sIdx + 1} of ${plan.sections.length} for the live document "${plan.title}".`,
      `Overall User Request: ${input.prompt}`,
      ``,
      `Current Section Heading (start with "## ${sec.heading}"): ${sec.heading}`,
      `Section Focus Brief: ${sec.focusBrief}`,
      `Target Length: ~${sec.targetWords} words of rich, non-padded substance.`,
      writtenTail
        ? `\nPrevious Section Tail (continue seamlessly without repeating or re-introducing):\n---\n${writtenTail.slice(-1800)}\n---`
        : '',
      previousArtifact
        ? `\nReference Baseline Draft (elevate depth, specificity, punch, and formatting far beyond this draft):\n${previousArtifact.content.slice(0, 4500)}`
        : '',
      ``,
      `CRITICAL CRAFT RULES:`,
      `- Output ONLY Markdown for this section starting directly with "## ${sec.heading}". Do NOT repeat the document H1 title, do NOT include placeholders like [continue similarly...], and do NOT include other future sections.`,
      `- If this is a video/YouTube/documentary script: include crisp [Visual / B-Roll] and [Audio / SFX] cues alongside natural, high-retention spoken narration ready for teleprompter reading.`,
      `- If this is a technical/strategy/study guide: include concrete architecture/mechanisms, real examples, numbers/tables or code where helpful, and zero vague fluff.`,
      `- Strictly match the user's exact language & script style throughout.`,
    ]
      .filter(Boolean)
      .join('\n');

    let sectionBuffer = '';
    const candidateModels = models;

    for (let mIdx = 0; mIdx < candidateModels.length; mIdx++) {
      if (input.signal?.aborted) break;
      const model = candidateModels[mIdx];
      activeModelUsed = model;
      const attemptAbort = new AbortController();
      const onOuterAbort = () => attemptAbort.abort(input.signal?.reason);
      input.signal?.addEventListener('abort', onOuterAbort, { once: true });
      let stallTimer: ReturnType<typeof setTimeout> | undefined;
      const resetStall = () => {
        if (stallTimer) clearTimeout(stallTimer);
        stallTimer = setTimeout(() => {
          attemptAbort.abort(new Error(`ATTEMPT_TIMEOUT: ${model} section ${sIdx + 1} stalled`));
        }, 28_000);
      };
      resetStall();

      try {
        const stream = await input.ai.models.generateContentStream({
          model,
          contents: [{ role: 'user', parts: [{ text: sectionPrompt }] }],
          config: {
            abortSignal: attemptAbort.signal,
            systemInstruction: input.systemInstruction,
            ...(supportsThinkingModel(model)
              ? {
                  thinkingConfig: {
                    thinkingLevel: clampThinkingLevelForModel(model, ThinkingLevel.LOW),
                  },
                }
              : {}),
          },
        });

        for await (const chunk of stream) {
          resetStall();
          const meta = (
            chunk as {
              usageMetadata?: {
                promptTokenCount?: number;
                candidatesTokenCount?: number;
                thoughtsTokenCount?: number;
              };
            }
          ).usageMetadata;
          if (meta) {
            totalInputTokens += meta.promptTokenCount ?? 0;
            totalOutputTokens += meta.candidatesTokenCount ?? 0;
            totalThinkingTokens += meta.thoughtsTokenCount ?? 0;
          }
          const delta = chunk.text ?? '';
          if (!delta) continue;
          sectionBuffer += delta;
          input.emit({
            type: 'artifact_patch',
            artifactPatch: {
              artifactId,
              mode: 'replace_placeholder',
              targetTabId: 'tab_1',
              targetTabTitle: 'Tab 1',
              targetMarker: sec.placeholder,
              sectionLabel: sec.heading,
              delta,
              opId,
              opAction: 'update',
              opStatus: 'running',
            },
          });
        }

        if (!sectionBuffer.trim() && !input.signal?.aborted) {
          throw new Error(`EMPTY_MODEL_RESPONSE: ${model} returned empty section ${sIdx + 1}`);
        }
        recordModelSuccess(model);
        break;
      } catch (err) {
        recordModelFailure(model, err);
        if (input.signal?.aborted || sectionBuffer.length > 40 || mIdx === candidateModels.length - 1) {
          if (!sectionBuffer.trim()) {
            sectionBuffer = `## ${sec.heading}\n\n*(Section skipped due to stream interruption.)*`;
            input.emit({
              type: 'artifact_patch',
              artifactPatch: {
                artifactId,
                mode: 'replace_placeholder',
                targetTabId: 'tab_1',
                targetTabTitle: 'Tab 1',
                targetMarker: sec.placeholder,
                sectionLabel: sec.heading,
                delta: sectionBuffer,
                opId,
                opAction: 'update',
                opStatus: 'running',
              },
            });
          }
          break;
        }
      } finally {
        if (stallTimer) clearTimeout(stallTimer);
        input.signal?.removeEventListener('abort', onOuterAbort);
      }
    }

    const cleanSection = sectionBuffer.trim();
    if (currentDocContent.includes(sec.placeholder)) {
      currentDocContent = currentDocContent.replace(sec.placeholder, cleanSection);
    } else {
      currentDocContent = `${currentDocContent}\n\n${cleanSection}`;
    }
    writtenTail = cleanSection;

    input.emit({
      type: 'artifact_patch',
      artifactPatch: {
        artifactId,
        mode: 'replace_placeholder',
        targetTabId: 'tab_1',
        targetTabTitle: 'Tab 1',
        targetMarker: sec.placeholder,
        sectionLabel: sec.heading,
        delta: '',
        opId,
        opAction: 'update',
        opStatus: 'done',
        durationMs: Date.now() - secStart,
      },
    });
  }

  if (input.signal?.aborted) {
    return true;
  }

  const totalWordCount = currentDocContent.trim().split(/\s+/).filter(Boolean).length;
  const totalElapsedLabel = formatSecLabel(Date.now() - pass1Start);

  // Pass 3: Emit crisp, human takeaway prose in chat + close doc cleanly
  const summaryLines = [
    plan.introChatLine,
    '',
    `**${plan.title}** — ${plan.sections.length} complete sections (${totalWordCount.toLocaleString()} words, drafted live in ${totalElapsedLabel}):`,
    ...plan.sections.map((s, idx) => `${idx + 1}. **${s.heading}**`),
    '',
    `Open the document card above (or in Canvas) to read, edit inline, add companion tabs, or ask me to refine any selected section.`,
  ].join('\n');

  input.emit({ type: 'token', text: summaryLines });

  input.emit({
    type: 'followups',
    followUps: [
      `Create serial image prompts per part in a new tab`,
      `Make Part 1 hook 2x stronger`,
      `Add a voiceover clean cut in a new tab`,
    ],
  });

  input.emit({
    type: 'artifact_close',
    artifact: {
      id: artifactId,
      title: plan.title,
      kind: 'markdown',
      language: 'markdown',
      content: currentDocContent,
      activeTabId: 'tab_1',
      tabs: [
        {
          id: 'tab_1',
          title: 'Tab 1',
          content: currentDocContent,
          kind: 'markdown',
          language: 'markdown',
        },
      ],
    },
  });

  input.onSuccessModel?.(activeModelUsed, {
    inputTokens: totalInputTokens,
    outputTokens: totalOutputTokens,
    thinkingTokens: totalThinkingTokens,
  });

  input.emit({
    type: 'done',
    intent: input.detectedIntent,
    resolvedMode: input.resolvedMode,
    modelUsed: activeModelUsed,
    citations: input.citations.slice(0, 12),
    places: input.places.slice(0, 10),
  });

  return true;
}
