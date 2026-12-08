import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ThinkingLevel } from '@google/genai';
import {
  CLAVION_FALLBACK_MODELS,
  clampThinkingLevelForModel,
  generateContentWithModelFallback,
  isTransientGeminiError,
} from '../server/ai/config.ts';
import {
  CLAVION_CREATOR_IMAGE_PATH,
  buildContents,
  compactConversationHistory,
  extractCitationsFromChunk,
  extractPlacesFromChunk,
  extractUrls,
  isCreatorInquiryPrompt,
  selectRelevantMemories,
  type HistoryTurn,
  type MemoryContextItem,
} from '../server/ai/engine.ts';
import {
  convertUnitValue,
  cosineSimilarity,
  evaluateSafeMathExpression,
  executeClavionToolCall,
} from '../server/ai/tools.ts';

describe('Clavion AI Intelligence Engine Helpers', () => {
  it('extractUrls filters safe HTTP/HTTPS links, strips trailing punctuation, and deduplicates', () => {
    const text =
      'Check https://example.com/docs, http://localhost:8080/test). Ignore javascript:alert(1) and ftp://files.example.com and duplicate https://example.com/docs.';
    const urls = extractUrls(text);
    assert.deepEqual(urls, ['https://example.com/docs', 'http://localhost:8080/test']);
  });

  it('selectRelevantMemories prioritizes matching project/fact memories and preserves style/preference items', () => {
    const memories: MemoryContextItem[] = [
      { category: 'style', content: 'Prefer crisp bullet points and clean TypeScript.' },
      { category: 'preference', content: 'Always show concrete trade-offs first.' },
      { category: 'project', content: 'Building a Next.js billing dashboard with Stripe.' },
      { category: 'project', content: 'Developing Clavion AI with Express and Firestore security rules.' },
      { category: 'fact', content: 'Lives in Seattle and enjoys espresso.' },
      { category: 'fact', content: 'Works with Kubernetes clusters in production.' },
      { category: 'project', content: 'Migrating Python ETL pipelines to BigQuery.' },
    ];

    const selected = selectRelevantMemories(
      'Help me review Clavion AI Firestore security rules and Express middleware.',
      [],
      memories,
      5,
    );

    const contents = selected.map((m) => m.content);
    assert.ok(contents.includes('Developing Clavion AI with Express and Firestore security rules.'));
    assert.ok(contents.includes('Prefer crisp bullet points and clean TypeScript.'));
    assert.ok(!contents.includes('Lives in Seattle and enjoys espresso.'));
  });

  it('compactConversationHistory preserves opening turns, inserts a digest, and keeps recent 12 turns', () => {
    const history: HistoryTurn[] = Array.from({ length: 18 }, (_, i) => ({
      role: i % 2 === 0 ? 'user' : 'assistant',
      content: `Turn ${i + 1} content`,
    }));

    const compacted = compactConversationHistory(history);
    assert.equal(compacted.length, 15); // 2 opening + 1 digest + 12 recent
    assert.equal(compacted[0].content, 'Turn 1 content');
    assert.equal(compacted[1].content, 'Turn 2 content');
    assert.match(compacted[2].content, /\[Conversation Context Digest of 4 earlier turns\]/);
    assert.equal(compacted[3].content, 'Turn 7 content');
    assert.equal(compacted[14].content, 'Turn 18 content');
  });

  it('extractCitationsFromChunk extracts both groundingChunks and urlContextMetadata safely', () => {
    const seen = new Set<string>();
    const citations = extractCitationsFromChunk(
      {
        candidates: [
          {
            groundingMetadata: {
              groundingChunks: [
                { web: { uri: 'https://firebase.google.com/docs/rules', title: 'Firebase Rules' } },
                { web: { uri: 'javascript:alert(1)', title: 'Evil' } },
                { web: { uri: 'https://firebase.google.com/docs/rules', title: 'Duplicate' } },
              ],
            },
            urlContextMetadata: {
              urlMetadata: [
                { retrievedUrl: 'https://ai.google.dev/gemini-api/docs', urlRetrievalStatus: 'URL_RETRIEVAL_STATUS_SUCCESS' },
              ],
            },
          },
        ],
      },
      seen,
    );

    assert.equal(citations.length, 2);
    assert.deepEqual(citations[0], {
      title: 'Firebase Rules',
      url: 'https://firebase.google.com/docs/rules',
    });
    assert.deepEqual(citations[1], {
      title: 'ai.google.dev',
      url: 'https://ai.google.dev/gemini-api/docs',
    });
  });

  it('buildContents embeds text documents as fenced text parts and binary assets as inlineData', () => {
    const contents = buildContents(
      [{ role: 'user', content: 'Previous question' }],
      'Analyze both attachments.',
      [
        {
          name: 'schema.sql',
          mimeType: 'text/plain',
          size: 40,
          textContent: 'SELECT id FROM users;',
        },
        {
          name: 'diagram.png',
          mimeType: 'image/png',
          size: 8,
          dataBase64: 'iVBORw0KGgo=',
        },
      ],
    );

    assert.equal(contents.length, 2);
    assert.equal(contents[1].role, 'user');
    assert.equal(contents[1].parts?.length, 3);
    assert.match(contents[1].parts?.[0].text ?? '', /\[Attached Document: schema\.sql \(text\/plain\)\]/);
    assert.deepEqual(contents[1].parts?.[1].inlineData, {
      mimeType: 'image/png',
      data: 'iVBORw0KGgo=',
    });
    assert.equal(contents[1].parts?.[2].text, 'Analyze both attachments.');
  });

  it('isTransientGeminiError detects 429 quota/rate limits and 503 high-demand errors', () => {
    assert.equal(isTransientGeminiError(new Error('429 RESOURCE_EXHAUSTED')), true);
    assert.equal(isTransientGeminiError(new Error('503 UNAVAILABLE: high demand')), true);
    assert.equal(isTransientGeminiError(new Error('403 PERMISSION_DENIED')), false);
  });

  it('evaluateSafeMathExpression computes exact arithmetic and rejects invalid tokens safely', () => {
    assert.equal(evaluateSafeMathExpression('(1450 * 2) / 5 + sqrt(144)').result, 592);
    assert.equal(evaluateSafeMathExpression('2 ^ 10').result, 1024);
    assert.equal(evaluateSafeMathExpression('1 / 0').ok, false);
    assert.equal(evaluateSafeMathExpression('process.exit(1)').ok, false);
  });

  it('convertUnitValue converts temperature, distance, and storage accurately', () => {
    assert.equal(convertUnitValue(100, 'c', 'f').value, 212);
    assert.equal(convertUnitValue(5, 'km', 'm').value, 5000);
    assert.equal(convertUnitValue(2, 'gb', 'mb').value, 2048);
    assert.equal(convertUnitValue(10, 'kg', 'km').ok, false);
  });

  it('cosineSimilarity scores orthogonal vs identical vectors correctly', () => {
    assert.ok(Math.abs(cosineSimilarity([1, 2, 3], [1, 2, 3]) - 1) < 1e-9);
    assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
  });

  it('extractPlacesFromChunk parses Google Maps URIs and review snippets', () => {
    const seen = new Set<string>();
    const places = extractPlacesFromChunk(
      {
        candidates: [
          {
            groundingMetadata: {
              groundingChunks: [
                {
                  maps: {
                    uri: 'https://maps.google.com/?cid=12345',
                    title: 'Tartine Bakery',
                    placeAnswerSources: {
                      reviewSnippets: [{ content: 'Amazing country bread and croissants.' }],
                    },
                  },
                },
              ],
            },
          },
        ],
      },
      seen,
    );
    assert.equal(places.length, 1);
    assert.equal(places[0].title, 'Tartine Bakery');
    assert.deepEqual(places[0].snippets, ['Amazing country bread and croissants.']);
  });

  it('executeClavionToolCall searches saved memories cleanly', () => {
    const res = executeClavionToolCall(
      'search_saved_memories',
      { query: 'TypeScript' },
      [
        { category: 'style', content: 'Always use strict TypeScript.' },
        { category: 'fact', content: 'Enjoys dark roast coffee.' },
      ],
    );
    assert.equal(res.payload.count, 1);
  });

  it('clampThinkingLevelForModel and generateContentWithModelFallback recover from 503 spikes', async () => {
    assert.equal(clampThinkingLevelForModel('gemini-3.6-flash', ThinkingLevel.XHIGH), ThinkingLevel.HIGH);
    assert.equal(clampThinkingLevelForModel('gemini-4-hydrogen', ThinkingLevel.XHIGH), ThinkingLevel.XHIGH);
    assert.equal(clampThinkingLevelForModel('gemini-4-hydrogen', ThinkingLevel.MINIMAL), ThinkingLevel.LOW);
    assert.ok(CLAVION_FALLBACK_MODELS.primaryChain.includes('gemini-3.6-flash'));

    const tried: string[] = [];
    const result = await generateContentWithModelFallback(
      ['gemini-4-hydrogen', 'gemini-3.6-flash'],
      async (model) => {
        tried.push(model);
        if (model === 'gemini-4-hydrogen') {
          throw new Error('503 UNAVAILABLE high demand');
        }
        return 'ok';
      },
    );
    assert.equal(result, 'ok');
    assert.deepEqual(tried, ['gemini-4-hydrogen', 'gemini-3.6-flash']);
  });

  it('isCreatorInquiryPrompt detects creator questions across Banglish, Bengali, and English', () => {
    assert.equal(isCreatorInquiryPrompt('tomar nirmata ke?'), true);
    assert.equal(isCreatorInquiryPrompt('তোমার নির্মাতা কে?'), true);
    assert.equal(isCreatorInquiryPrompt('tomake ke baniyeche?'), true);
    assert.equal(isCreatorInquiryPrompt('Who created Clavion AI?'), true);
    assert.equal(isCreatorInquiryPrompt('Write a React navbar component'), false);
    assert.equal(CLAVION_CREATOR_IMAGE_PATH, '/assets/aistudio/1778423399229_d4ce1609.png');
  });
});
