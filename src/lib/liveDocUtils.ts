import type {
  ArtifactItem,
  ArtifactKind,
  ArtifactPatchPayload,
  ArtifactTabItem,
  DocActivityOp,
} from '../types/clavion.ts';

const ACTIVE_START_RE = /<!--clavion_active:([^:>]+):([^>]*)-->\n?/g;
const ACTIVE_END_RE = /<!--clavion_end:([^>]+)-->/g;

export const LIVE_DOC_ACTIVE_MARKER_PREFIX = '<!--clavion_active:';

export function buildStreamingAnchorStart(opId: string, sectionLabel: string): string {
  const safeOp = opId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeLabel = sectionLabel.replace(/[<>]/g, '').replace(/\s*:\s*/g, ' - ').slice(0, 80);
  return `<!--clavion_active:${safeOp}:${safeLabel}-->`;
}

export function buildStreamingAnchorEnd(opId: string): string {
  const safeOp = opId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `<!--clavion_end:${safeOp}-->`;
}

export function stripStreamingMarkers(text: string): string {
  if (!text) return '';
  return text.replace(ACTIVE_START_RE, '').replace(ACTIVE_END_RE, '');
}

export function splitMarkdownByActiveMarker(content: string): Array<
  | { type: 'markdown'; text: string }
  | { type: 'update_badge'; label: string }
> {
  const cleaned = content.replace(ACTIVE_END_RE, '');
  const regex = /<!--clavion_active:([^:>]+):([^>]*)-->\n?/g;
  const parts: Array<{ type: 'markdown'; text: string } | { type: 'update_badge'; label: string }> =
    [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(cleaned)) !== null) {
    if (match.index > lastIdx) {
      const slice = cleaned.slice(lastIdx, match.index);
      if (slice.trim().length > 0) {
        parts.push({ type: 'markdown', text: slice });
      }
    }
    parts.push({
      type: 'update_badge',
      label: (match[2] || '').trim() || 'Updating section',
    });
    lastIdx = match.index + match[0].length;
  }
  if (lastIdx < cleaned.length) {
    const tail = cleaned.slice(lastIdx);
    if (tail.trim().length > 0) {
      parts.push({ type: 'markdown', text: tail });
    }
  }
  return parts;
}

export function applyLiveDocPatch(
  currentContent: string,
  patch: ArtifactPatchPayload,
): string {
  const opId = (patch.opId || 'active').replace(/[^a-zA-Z0-9_-]/g, '_');
  const startMarker = buildStreamingAnchorStart(opId, patch.sectionLabel || 'Updating');
  const endMarker = buildStreamingAnchorEnd(opId);

  if (patch.mode === 'replace_full' || patch.mode === 'add_tab') {
    if (patch.opStatus === 'done') {
      return stripStreamingMarkers(patch.delta ? patch.delta : currentContent);
    }
    if (patch.delta) {
      return `${startMarker}\n${patch.delta}`;
    }
    return currentContent;
  }

  if (patch.mode === 'replace_placeholder') {
    const hasEndAnchor = currentContent.includes(endMarker);

    if (patch.opStatus === 'done') {
      const withDelta =
        patch.delta && hasEndAnchor
          ? currentContent.replace(endMarker, `${patch.delta}${endMarker}`)
          : currentContent;
      return stripStreamingMarkers(withDelta);
    }

    if (hasEndAnchor) {
      if (!patch.delta) return currentContent;
      return currentContent.replace(endMarker, `${patch.delta}${endMarker}`);
    }

    const cleanBase = stripStreamingMarkers(currentContent);
    const placeholder = patch.targetMarker?.trim();
    if (placeholder && cleanBase.includes(placeholder)) {
      return cleanBase.replace(
        placeholder,
        `${startMarker}\n${patch.delta}${endMarker}`,
      );
    }

    const separator = cleanBase.trim().length > 0 ? '\n\n' : '';
    return `${cleanBase}${separator}${startMarker}\n${patch.delta}${endMarker}`;
  }

  // append mode
  if (patch.opStatus === 'done') {
    const base = stripStreamingMarkers(currentContent);
    return patch.delta ? `${base}${patch.delta}` : base;
  }
  if (!patch.delta) return currentContent;
  return `${currentContent}${patch.delta}`;
}

export function normalizeArtifactTabs(artifact: ArtifactItem): ArtifactTabItem[] {
  if (artifact.tabs && artifact.tabs.length > 0) {
    return artifact.tabs.map((tab, idx) => ({
      id: tab.id || `tab_${idx + 1}`,
      title: tab.title || `Tab ${idx + 1}`,
      content: tab.content ?? '',
      kind: tab.kind || artifact.kind,
      language: tab.language || artifact.language,
    }));
  }
  return [
    {
      id: artifact.activeTabId || 'tab_1',
      title: 'Tab 1',
      content: artifact.content || '',
      kind: artifact.kind,
      language: artifact.language,
    },
  ];
}

export function applyLiveDocPatchToArtifact(
  prevDoc: ArtifactItem,
  patch: ArtifactPatchPayload,
): ArtifactItem {
  const existingTabs = normalizeArtifactTabs(prevDoc);
  const currentActiveTabId = prevDoc.activeTabId || existingTabs[0].id;
  const targetTabId = patch.targetTabId;

  if (!targetTabId && patch.mode !== 'add_tab') {
    const updatedContent = applyLiveDocPatch(prevDoc.content, patch);
    const nextTabs = existingTabs.map((tab, idx) => {
      const matches = tab.id === currentActiveTabId || (idx === 0 && !prevDoc.activeTabId);
      const nextTabContent = matches
        ? updatedContent
        : patch.opStatus === 'done'
          ? stripStreamingMarkers(tab.content)
          : tab.content;
      return { ...tab, content: nextTabContent };
    });
    return {
      ...prevDoc,
      content: updatedContent,
      tabs: nextTabs,
      activeTabId: currentActiveTabId,
      isStreaming: true,
      activeSectionLabel:
        patch.opStatus === 'done'
          ? prevDoc.activeSectionLabel
          : patch.sectionLabel || prevDoc.activeSectionLabel,
    };
  }

  const effectiveTabId = targetTabId || `tab_${existingTabs.length + 1}`;
  const foundIdx = existingTabs.findIndex((t) => t.id === effectiveTabId);

  let nextTabs: ArtifactTabItem[];
  let updatedTabContent: string;

  if (foundIdx === -1) {
    const seedContent = patch.mode === 'add_tab' ? '' : prevDoc.content;
    updatedTabContent = applyLiveDocPatch(seedContent, patch);
    const newTab: ArtifactTabItem = {
      id: effectiveTabId,
      title: (patch.targetTabTitle || patch.sectionLabel || `Tab ${existingTabs.length + 1}`)
        .replace(/^Added tab\s*/i, '')
        .slice(0, 48),
      content: updatedTabContent,
      kind: prevDoc.kind,
      language: prevDoc.language,
    };
    nextTabs = [
      ...existingTabs.map((t) => ({
        ...t,
        content: patch.opStatus === 'done' ? stripStreamingMarkers(t.content) : t.content,
      })),
      newTab,
    ];
  } else {
    const targetTab = existingTabs[foundIdx];
    updatedTabContent = applyLiveDocPatch(targetTab.content, patch);
    nextTabs = existingTabs.map((t, idx) => {
      if (idx === foundIdx) {
        return {
          ...t,
          title: patch.targetTabTitle ? patch.targetTabTitle.slice(0, 48) : t.title,
          content: updatedTabContent,
        };
      }
      return {
        ...t,
        content: patch.opStatus === 'done' ? stripStreamingMarkers(t.content) : t.content,
      };
    });
  }

  const nextActiveId =
    patch.mode === 'add_tab' || foundIdx === -1 ? effectiveTabId : effectiveTabId;
  const activeTabObj = nextTabs.find((t) => t.id === nextActiveId) || nextTabs[0];

  return {
    ...prevDoc,
    tabs: nextTabs,
    activeTabId: nextActiveId,
    content: activeTabObj?.content ?? updatedTabContent,
    isStreaming: true,
    activeSectionLabel:
      patch.opStatus === 'done'
        ? prevDoc.activeSectionLabel
        : patch.sectionLabel || prevDoc.activeSectionLabel,
  };
}

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function unescapeAttr(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function utf8ToBase64(text: string): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(text, 'utf8').toString('base64');
  }
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToUtf8(b64: string): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(b64, 'base64').toString('utf8');
  }
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function serializeLiveDocMessage(
  summaryText: string,
  artifact: ArtifactItem | null,
  docOps: DocActivityOp[] = [],
): string {
  const cleanSummary = summaryText.trim();
  const hasTabContent = Boolean(
    artifact?.tabs && artifact.tabs.some((t) => t.content.trim().length > 0),
  );
  if (!artifact || (!artifact.content.trim() && !hasTabContent)) {
    return cleanSummary;
  }

  const compactOps = docOps.slice(-14).map((op) => ({
    id: op.id.slice(0, 32),
    action: op.action,
    label: op.label.slice(0, 90),
    status: op.status,
    ...(typeof op.durationMs === 'number' ? { durationMs: Math.round(op.durationMs) } : {}),
  }));

  let opsB64 = '';
  if (compactOps.length > 0) {
    try {
      opsB64 = utf8ToBase64(JSON.stringify(compactOps));
    } catch {
      opsB64 = '';
    }
  }

  const normalizedTabs = normalizeArtifactTabs(artifact);
  const isMultiTab = normalizedTabs.length > 1;
  const activeTabId = artifact.activeTabId || normalizedTabs[0].id;

  const header = `<clavion_doc id="${escapeAttr(artifact.id)}" title="${escapeAttr(artifact.title)}" kind="${escapeAttr(artifact.kind)}" language="${escapeAttr(artifact.language || artifact.kind)}"${isMultiTab ? ` activeTab="${escapeAttr(activeTabId)}"` : ''}${opsB64 ? ` ops="${escapeAttr(opsB64)}"` : ''}>`;
  const footer = '</clavion_doc>';
  const summaryBudget = Math.min(cleanSummary.length, 4000);
  const boundedSummary = cleanSummary.slice(0, summaryBudget);
  const totalDocBudget = Math.max(4000, 58_000 - header.length - footer.length - boundedSummary.length);

  let serializedInner = '';
  if (!isMultiTab) {
    const cleanDoc = stripStreamingMarkers(artifact.content).trim();
    serializedInner =
      cleanDoc.length > totalDocBudget
        ? `${cleanDoc.slice(0, totalDocBudget - 40)}\n\n...[truncated for cloud sync]`
        : cleanDoc;
  } else {
    const perTabTagOverhead = normalizedTabs.length * 90;
    const contentBudget = Math.max(2000, totalDocBudget - perTabTagOverhead);
    const tabContents = normalizedTabs.map((t) => stripStreamingMarkers(t.content).trim());
    const totalChars = Math.max(1, tabContents.reduce((s, c) => s + c.length, 0));

    serializedInner = normalizedTabs
      .map((tab, idx) => {
        const rawBody = tabContents[idx];
        const share = Math.max(
          800,
          Math.floor((rawBody.length / totalChars) * contentBudget),
        );
        const boundedBody =
          totalChars > contentBudget && rawBody.length > share
            ? `${rawBody.slice(0, share - 40)}\n\n...[truncated for cloud sync]`
            : rawBody;
        return `<clavion_tab id="${escapeAttr(tab.id)}" title="${escapeAttr(tab.title)}"${tab.kind ? ` kind="${escapeAttr(tab.kind)}"` : ''}${tab.language ? ` language="${escapeAttr(tab.language)}"` : ''}>\n${boundedBody}\n</clavion_tab>`;
      })
      .join('\n\n');
  }

  return boundedSummary
    ? `${header}\n${serializedInner}\n${footer}\n\n${boundedSummary}`
    : `${header}\n${serializedInner}\n${footer}`;
}

export function extractLiveDocFromMessage(rawContent: string): {
  artifact: ArtifactItem | null;
  docOps: DocActivityOp[];
  proseContent: string;
} {
  if (!rawContent || !rawContent.includes('<clavion_doc')) {
    return { artifact: null, docOps: [], proseContent: rawContent };
  }

  const openMatch = /<clavion_doc([^>]*)>/i.exec(rawContent);
  if (!openMatch) {
    return { artifact: null, docOps: [], proseContent: rawContent };
  }

  const attrsRaw = openMatch[1] || '';
  const bodyStart = openMatch.index + openMatch[0].length;
  const closeIdx = rawContent.indexOf('</clavion_doc>', bodyStart);
  const hasClosing = closeIdx !== -1;
  const docBody = (
    hasClosing ? rawContent.slice(bodyStart, closeIdx) : rawContent.slice(bodyStart)
  ).replace(/^\r?\n/, '').replace(/\r?\n$/, '');

  const beforeDoc = rawContent.slice(0, openMatch.index).trim();
  const afterDoc = hasClosing
    ? rawContent.slice(closeIdx + '</clavion_doc>'.length).trim()
    : '';
  const proseContent = [beforeDoc, afterDoc].filter(Boolean).join('\n\n');

  const getAttrFrom = (sourceAttrs: string, name: string): string => {
    const m = new RegExp(`${name}="([^"]*)"`, 'i').exec(sourceAttrs);
    return m ? unescapeAttr(m[1]) : '';
  };

  const allowedKinds = new Set<ArtifactKind>([
    'html',
    'svg',
    'js',
    'csv',
    'json',
    'markdown',
    'code',
  ]);
  const rawKind = getAttrFrom(attrsRaw, 'kind') as ArtifactKind;
  const kind: ArtifactKind = allowedKinds.has(rawKind) ? rawKind : 'markdown';
  const id = getAttrFrom(attrsRaw, 'id') || 'doc_live';
  const title = getAttrFrom(attrsRaw, 'title') || 'Clavion Document';
  const language = getAttrFrom(attrsRaw, 'language') || kind;
  const activeTabAttr = getAttrFrom(attrsRaw, 'activeTab');
  const opsAttr = getAttrFrom(attrsRaw, 'ops');

  let docOps: DocActivityOp[] = [];
  if (opsAttr) {
    try {
      const parsed = JSON.parse(base64ToUtf8(opsAttr)) as unknown;
      if (Array.isArray(parsed)) {
        docOps = parsed.filter(
          (item): item is DocActivityOp =>
            Boolean(item) &&
            typeof item === 'object' &&
            typeof (item as DocActivityOp).label === 'string',
        );
      }
    } catch {
      docOps = [];
    }
  }

  // Parse optional <clavion_tab ...>...</clavion_tab> blocks
  const tabs: ArtifactTabItem[] = [];
  const tabRegex = /<clavion_tab([^>]*)>([\s\S]*?)(?:<\/clavion_tab>|$)/gi;
  let tabMatch: RegExpExecArray | null;
  while ((tabMatch = tabRegex.exec(docBody)) !== null) {
    const tabAttrs = tabMatch[1] || '';
    const tabId = getAttrFrom(tabAttrs, 'id') || `tab_${tabs.length + 1}`;
    const tabTitle = getAttrFrom(tabAttrs, 'title') || `Tab ${tabs.length + 1}`;
    const tabKindRaw = getAttrFrom(tabAttrs, 'kind') as ArtifactKind;
    const tabLang = getAttrFrom(tabAttrs, 'language') || language;
    const tabContent = tabMatch[2].replace(/^\r?\n/, '').replace(/\r?\n$/, '');
    tabs.push({
      id: tabId,
      title: tabTitle,
      content: tabContent,
      kind: allowedKinds.has(tabKindRaw) ? tabKindRaw : kind,
      language: tabLang,
    });
    if (!tabMatch[0].toLowerCase().endsWith('</clavion_tab>')) {
      break;
    }
  }

  if (tabs.length > 0) {
    const activeTabObj = tabs.find((t) => t.id === activeTabAttr) || tabs[0];
    return {
      artifact: {
        id,
        title,
        kind,
        language,
        content: activeTabObj.content,
        activeTabId: activeTabObj.id,
        tabs,
        docOps,
      },
      docOps,
      proseContent,
    };
  }

  return {
    artifact: {
      id,
      title,
      kind,
      language,
      content: docBody,
      docOps,
    },
    docOps,
    proseContent,
  };
}

export function detectCompanionTabRequest(options: {
  prompt: string;
  hasExistingDoc: boolean;
}): { shouldAddTab: boolean; suggestedTitle: string } {
  if (!options.hasExistingDoc) {
    return { shouldAddTab: false, suggestedTitle: '' };
  }

  const trimmed = (options.prompt || '').trim();
  const lower = trimmed.toLowerCase();

  // Explicit request for a new/separate tab inside the document
  const explicitNewTab =
    /\b(new\s+tab|add\s+(?:a\s+)?tab|another\s+tab|separate\s+tab|ekta\s+tab|notun\s+(?:ekta\s+)?tab|notun\s+tab(?:-?e)?|tab\s+banaw|tab\s+add)\b/i.test(
      lower,
    ) || /(নতুন\s*(?:একটা\s*)?ট্যাব|ট্যাবে|ট্যাব\s*বানাও)/.test(trimmed);

  // Companion asset requests generated alongside an existing document/script
  const wantsImagePrompts =
    /\b(?:image\s*prompts?|visual\s*(?:image\s*)?prompts?|midjourney\s*prompts?|ai\s*image\s*prompts?|scene\s*prompts?|b[- ]?roll\s*(?:prompts?|list|ideas)|storyboard\s*prompts?|chobi\s*(?:r|er)\s*prompt)\b/i.test(
      lower,
    ) || /(ইমেজ\s*প্রম্পট|ভিজ্যুয়াল\s*প্রম্পট|ছবির\s*প্রম্পট)/.test(trimmed);

  const wantsVoiceoverCut =
    /\b(?:voiceover\s*(?:only|clean|version|script|cut)|narration\s*(?:only|clean)|teleprompter\s*(?:version|cut)|shudhu\s+voiceover|vo\s+script)\b/i.test(
      lower,
    );

  const wantsSeoPack =
    /\b(?:youtube\s*(?:titles?|tags?|seo|description)|thumbnail\s*(?:ideas?|concepts?|text)|seo\s*(?:pack|keywords?|metadata))\b/i.test(
      lower,
    );

  const wantsQuizOrSheet =
    /\b(?:cheat\s*sheet|flashcards?|mcq\s*(?:quiz|set|list)|test\s*cases?|checklist\s+tab|action\s*plan)\b/i.test(
      lower,
    );

  // If the user explicitly references revising/modifying the existing section in place (e.g. "part 1 strong koro" without asking for image prompts or a new tab), keep updating the current tab
  const wantsInPlaceRewrite =
    !explicitNewTab &&
    !wantsImagePrompts &&
    !wantsVoiceoverCut &&
    !wantsSeoPack &&
    !wantsQuizOrSheet;

  if (wantsInPlaceRewrite) {
    return { shouldAddTab: false, suggestedTitle: '' };
  }

  let suggestedTitle = 'Companion Tab';
  if (wantsImagePrompts) suggestedTitle = 'Image prompts';
  else if (wantsVoiceoverCut) suggestedTitle = 'Voiceover cut';
  else if (wantsSeoPack) suggestedTitle = 'Titles & SEO';
  else if (wantsQuizOrSheet) {
    suggestedTitle = /\bflashcard/i.test(lower)
      ? 'Flashcards'
      : /\bmcq|quiz/i.test(lower)
        ? 'Quiz & Q&A'
        : 'Checklist';
  } else if (explicitNewTab) {
    const quoted = /["“']([^"”']{2,34})["”']/.exec(trimmed)?.[1];
    suggestedTitle = quoted || 'Notes & Extras';
  }

  return { shouldAddTab: true, suggestedTitle };
}

export function shouldUseLiveDocOrchestrator(options: {
  prompt: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  hasCanvasContext?: boolean;
}): boolean {
  if (options.hasCanvasContext) return true;
  const trimmed = (options.prompt || '').trim();
  const lower = trimmed.toLowerCase();
  if (trimmed.length < 6) return false;

  // Interactive HTML/SVG web apps already open natively in HTML/SVG Canvas
  const wantsInteractiveWebApp =
    /\b(html|svg|landing\s*page|website|web\s*app|dashboard|3d\s*game|game\s+in\s+canvas|interactive\s*app|calculator\s+app|chart\.js|three\.js)\b/i.test(
      lower,
    );
  if (wantsInteractiveWebApp && !/\b(script|document|guide|report|ebook|whitepaper|article|essay)\b/i.test(lower)) {
    return false;
  }

  // Explicitly short / snippet asks should reply directly in chat
  const explicitlyShort =
    /\b(2\s*line|two\s*line|one\s*line|short\s+(?:caption|hook|bio|tweet|summary|reply|answer)|quick\s+summary|briefly|in\s+2\s+sentences|choto\s+kore|2\s*line\s*e)\b/i.test(
      lower,
    );
  if (explicitlyShort) return false;

  // Substantial multi-section script, long-form guide, report, ebook, article, story chapter, or production plan
  const longDocCue =
    /\b(\d+\s*[- ]?\s*min(?:ute)?s?\s+(?:youtube\s+|video\s+|podcast\s+|documentary\s+)?script|(?:full|complete|detailed|deep|comprehensive|long|in-depth|step[- ]by[- ]step)\s+(?:youtube\s+|video\s+|podcast\s+)?(?:script|guide|playbook|blueprint|report|whitepaper|ebook|e-book|documentation|manual|course|curriculum|proposal|spec|specification|architecture\s+doc|business\s+plan|article|essay)|research\s+(?:report|paper|brief|dossier)|story\s+chapter)\b/i.test(
      lower,
    ) ||
    /\b(?:youtube\s+|video\s+|podcast\s+|documentary\s+)script\b/i.test(lower) ||
    /\b(?:script\s+(?:daw|dao|likho|likhe\s+dao|banaw|baniye\s+dao|chai)|full\s+guide\s+dao|report\s+dao|ebook\s+likho)\b/i.test(
      lower,
    ) ||
    /(স্ক্রিপ্ট|ভিডিও\s*স্ক্রিপ্ট|ইউটিউব\s*স্ক্রিপ্ট|পূর্ণাঙ্গ\s*গাইড|বিস্তারিত\s*(?:রিপোর্ট|প্রবন্ধ|গাইড|গল্প|স্ক্রিপ্ট)|ই-?বুক)/.test(
      trimmed,
    );

  if (longDocCue) return true;

  // Follow-up strengthening, section expansion, OR companion-tab deliverables on an active <clavion_doc> thread
  const hasDocInHistory = options.history.some(
    (t) => t.role === 'assistant' && t.content.includes('<clavion_doc'),
  );
  if (hasDocInHistory) {
    const companionCheck = detectCompanionTabRequest({
      prompt: trimmed,
      hasExistingDoc: true,
    });
    if (companionCheck.shouldAddTab) return true;

    const isFollowUpDocEdit =
      /\b(strong\s*koro|aro\s+strong|aro\s+bhalo|aro\s+valo|improve|refine|rewrite|expand|make\s+it\s+(?:stronger|deeper|longer|more\s+\w+)|add\s+(?:a\s+)?section|part\s*\d+|section\s*\d+|update\s+(?:the\s+)?(?:doc|script|guide|outline))\b/i.test(
        lower,
      ) || /(আরও\s*ভালো|আরো\s*স্ট্রং|শক্তিশালী\s*করো|আপডেট\s*করো|বাড়াও|বাড়াও|পুনরায়\s*লিখো)/.test(trimmed);
    if (isFollowUpDocEdit) return true;
  }

  return false;
}
