import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MODE_PROFILES } from '../server/ai/config.ts';
import { buildSystemInstruction } from '../server/ai/engine.ts';
import {
  ALLOWED_RESPONSE_STYLES,
  ALLOWED_SEARCH_FOCUSES,
  ALLOWED_THINKING_EFFORTS,
  MODE_LABELS,
} from '../src/lib/workspaceStorage.ts';

describe('2025-2026 Flagship AI Platform Upgrades', () => {
  it('registers Study & Learn mode across backend profiles and frontend labels', () => {
    assert.ok('study' in MODE_PROFILES);
    assert.equal(MODE_PROFILES.study.label, 'Study & Learn');
    assert.equal(MODE_LABELS.study, 'Study & Learn');
  });

  it('exposes valid Thinking Effort, Response Style, and Search Focus catalogs', () => {
    for (const effort of ['auto', 'minimal', 'low', 'medium', 'high', 'xhigh'] as const) {
      assert.ok(ALLOWED_THINKING_EFFORTS.has(effort));
    }
    for (const style of ['balanced', 'concise', 'explanatory', 'formal', 'direct'] as const) {
      assert.ok(ALLOWED_RESPONSE_STYLES.has(style));
    }
    for (const focus of ['all', 'academic', 'code_docs', 'news'] as const) {
      assert.ok(ALLOWED_SEARCH_FOCUSES.has(focus));
    }
  });

  it('injects Socratic Guided Study instructions when resolvedMode is study', () => {
    const prompt = buildSystemInstruction({
      resolvedMode: 'study',
      intent: 'guided learning',
      complexity: 'medium',
      includeBrief: false,
      memories: [],
      pastThreads: [],
      customInstructions: '',
      hasSearch: false,
      hasUrls: false,
      hasMaps: false,
      hasPython: false,
      isBookQuery: false,
      isGrowthQuery: false,
      isCreatorQuery: false,
      allowMemoryTag: false,
      promptText: 'Teach me recursion intuitively',
    });

    assert.match(prompt, /Guided Study & Active Learning Mode/i);
    assert.match(prompt, /active-recall/i);
  });

  it('injects Response Style directives when non-balanced style is chosen', () => {
    for (const [style, expectedSnippet] of [
      ['concise', 'Response Style Directive (Concise)'],
      ['explanatory', 'Response Style Directive (Explanatory)'],
      ['formal', 'Response Style Directive (Formal & Executive)'],
      ['direct', 'Response Style Directive (Ultra-Direct)'],
    ] as const) {
      const prompt = buildSystemInstruction({
        resolvedMode: 'auto',
        intent: 'general',
        complexity: 'low',
        includeBrief: false,
        memories: [],
        pastThreads: [],
        customInstructions: '',
        hasSearch: false,
        hasUrls: false,
        hasMaps: false,
        hasPython: false,
        isBookQuery: false,
        isGrowthQuery: false,
        isCreatorQuery: false,
        allowMemoryTag: false,
        responseStyle: style,
      });

      assert.ok(prompt.includes(expectedSnippet), `Expected directive for ${style}`);
    }
  });

  it('injects Search Source Focus rules when web search grounding is active', () => {
    for (const [focus, expectedSnippet] of [
      ['academic', 'Source Focus (Academic Papers & Research)'],
      ['code_docs', 'Source Focus (Developer & Official Docs)'],
      ['news', 'Source Focus (Current News & Timeline)'],
    ] as const) {
      const prompt = buildSystemInstruction({
        resolvedMode: 'research',
        intent: 'live research',
        complexity: 'medium',
        includeBrief: false,
        memories: [],
        pastThreads: [],
        customInstructions: '',
        hasSearch: true,
        hasUrls: false,
        hasMaps: false,
        hasPython: false,
        isBookQuery: false,
        isGrowthQuery: false,
        isCreatorQuery: false,
        allowMemoryTag: false,
        searchFocus: focus,
      });

      assert.ok(prompt.includes(expectedSnippet), `Expected search focus rule for ${focus}`);
    }
  });
});
