import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConversationsJsonExport,
  buildConversationsMarkdownExport,
  groupConversationsByDate,
  startOfLocalDayMs,
} from '../src/lib/conversationGroups';
import {
  ALLOWED_TEXT_SIZES,
  TEXT_SIZE_OPTIONS,
  THEME_MENU_OPTIONS,
  resolveIsDarkTheme,
} from '../src/lib/workspaceStorage';
import {
  CLAVION_ENGINE_CATALOG,
  getEngineCatalogItem,
} from '../src/components/ModelSelectorDropdown';
import type { ChatMessageRecord, ConversationRecord } from '../src/types/clavion';

function makeConv(
  id: string,
  title: string,
  updatedAtMs: number,
  pinned = false,
): ConversationRecord {
  return {
    id,
    userId: 'user-1',
    title,
    mode: 'auto',
    createdAtMs: updatedAtMs - 1000,
    updatedAtMs,
    lastMessagePreview: `Preview for ${title}`,
    messageCount: 2,
    pinned,
  };
}

test('groupConversationsByDate buckets pinned, today, yesterday, 7d, 30d, and older accurately', () => {
  const now = new Date(2026, 11, 27, 15, 30, 0).getTime(); // Dec 27, 2026 15:30 local
  const todayStart = startOfLocalDayMs(now);
  const oneDay = 24 * 60 * 60 * 1000;

  const conversations: ConversationRecord[] = [
    makeConv('c-old', 'Older chat', todayStart - 45 * oneDay, false),
    makeConv('c-30d', 'Thirty days chat', todayStart - 12 * oneDay, false),
    makeConv('c-7d', 'Week chat', todayStart - 4 * oneDay, false),
    makeConv('c-yest', 'Yesterday chat', todayStart - 2 * 60 * 60 * 1000, false),
    makeConv('c-today-early', 'Today early', todayStart + 60 * 1000, false),
    makeConv('c-today-late', 'Today late', todayStart + 5 * 60 * 60 * 1000, false),
    makeConv('c-pinned-old', 'Pinned old', todayStart - 90 * oneDay, true),
  ];

  const groups = groupConversationsByDate(conversations, now);
  assert.deepEqual(
    groups.map((g) => g.id),
    ['pinned', 'today', 'yesterday', 'prev_7', 'prev_30', 'older'],
  );
  assert.deepEqual(groups[0].items.map((c) => c.id), ['c-pinned-old']);
  assert.deepEqual(groups[1].items.map((c) => c.id), ['c-today-late', 'c-today-early']);
  assert.deepEqual(groups[2].items.map((c) => c.id), ['c-yest']);
  assert.deepEqual(groups[3].items.map((c) => c.id), ['c-7d']);
  assert.deepEqual(groups[4].items.map((c) => c.id), ['c-30d']);
  assert.deepEqual(groups[5].items.map((c) => c.id), ['c-old']);
});

test('groupConversationsByDate omits empty buckets and returns empty array for empty input', () => {
  assert.deepEqual(groupConversationsByDate([]), []);
  const now = new Date(2026, 5, 10, 12, 0, 0).getTime();
  const groups = groupConversationsByDate([makeConv('only-today', 'Solo', now - 5000)], now);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].id, 'today');
  assert.equal(groups[0].label, 'Today');
});

test('conversation export builders produce valid JSON and readable Markdown', () => {
  const conv = makeConv('c-export', 'Architecture Review', 1766800000000, true);
  const messages: Record<string, ChatMessageRecord[]> = {
    'c-export': [
      {
        id: 'm1',
        userId: 'user-1',
        role: 'user',
        content: 'Summarize our API routes',
        mode: 'auto',
        detectedIntent: '',
        reasoningSummary: '',
        citations: [],
        attachments: [],
        createdAtMs: 1766800001000,
      },
      {
        id: 'm2',
        userId: 'user-1',
        role: 'assistant',
        content: 'Clavion serves chat, audio, media, and quota routes.',
        mode: 'auto',
        detectedIntent: '',
        reasoningSummary: '',
        citations: [],
        attachments: [],
        modelUsed: 'gemini-helium',
        createdAtMs: 1766800005000,
      },
    ],
  };

  const jsonText = buildConversationsJsonExport({
    conversations: [conv],
    messagesByConvId: messages,
    userEmail: 'architect@clavion.ai',
    exportedAtIso: '2026-12-27T12:00:00.000Z',
  });
  const parsed = JSON.parse(jsonText);
  assert.equal(parsed.platform, 'Clavion');
  assert.equal(parsed.account, 'architect@clavion.ai');
  assert.equal(parsed.conversationCount, 1);
  assert.equal(parsed.conversations[0].messages.length, 2);
  assert.equal(parsed.conversations[0].messages[1].modelUsed, 'gemini-helium');

  const md = buildConversationsMarkdownExport({
    conversations: [conv],
    messagesByConvId: messages,
  });
  assert.match(md, /# Clavion Workspace Export/);
  assert.match(md, /## Architecture Review/);
  assert.match(md, /### You/);
  assert.match(md, /### Clavion/);
  assert.match(md, /Clavion serves chat, audio, media, and quota routes\./);
});

test('resolveIsDarkTheme handles light, dark, and system preferences cleanly', () => {
  assert.equal(resolveIsDarkTheme('light', true), false);
  assert.equal(resolveIsDarkTheme('dark', false), true);
  assert.equal(resolveIsDarkTheme('system', true), true);
  assert.equal(resolveIsDarkTheme('system', false), false);
  assert.deepEqual(
    THEME_MENU_OPTIONS.map((t) => t.id),
    ['system', 'light', 'dark'],
  );
  assert.equal(TEXT_SIZE_OPTIONS.length, 3);
  for (const option of TEXT_SIZE_OPTIONS) {
    assert.ok(ALLOWED_TEXT_SIZES.has(option.id));
  }
});

test('CLAVION_ENGINE_CATALOG only lists real backend engines and falls back safely', () => {
  assert.ok(CLAVION_ENGINE_CATALOG.length >= 6);
  const ids = new Set(CLAVION_ENGINE_CATALOG.map((item) => item.id));
  assert.ok(ids.has('auto'));
  assert.ok(ids.has('gemini-helium'));
  assert.ok(ids.has('gemini-4-hydrogen'));
  assert.ok(ids.has('gemini-3.1-flash-lite'));
  assert.ok(ids.has('gemini-3.5-flash-lite'));
  assert.ok(ids.has('gemma-4-26b-a4b-it'));

  const helium = getEngineCatalogItem('gemini-helium');
  assert.equal(helium.label, 'Gemini Helium');
  const fallback = getEngineCatalogItem('gemini-3.8-flash');
  assert.equal(fallback.id, 'auto');
});

test('edgeCompute evaluates safe arithmetic without dynamic code execution and rejects unsafe inputs', async () => {
  const { runEdgeLocalInference } = await import('../src/lib/edgeCompute');

  const ok = runEdgeLocalInference('(12 + 8) * 3 - 4 / 2', []);
  assert.match(ok.replyMarkdown, /\*\*58\*\*/);

  const pow = runEdgeLocalInference('2^10', []);
  assert.match(pow.replyMarkdown, /\*\*1024\*\*/);

  const divZero = runEdgeLocalInference('10 / 0', []);
  assert.doesNotMatch(divZero.replyMarkdown, /Local Arithmetic Result/);

  const hugeExp = runEdgeLocalInference('9^9999', []);
  assert.doesNotMatch(hugeExp.replyMarkdown, /Local Arithmetic Result/);

  const injectionAttempt = runEdgeLocalInference('process.exit(1)', []);
  assert.doesNotMatch(injectionAttempt.replyMarkdown, /Local Arithmetic Result/);
});

test('firestore.rules permits all six application modes including study', async () => {
  const fs = await import('node:fs');
  const rules = fs.readFileSync('firestore.rules', 'utf8');
  for (const mode of ['auto', 'deep_think', 'research', 'expert', 'creative', 'study']) {
    assert.ok(
      rules.includes(`'${mode}'`),
      `Expected firestore.rules isValidMode to include '${mode}'`,
    );
  }
});
