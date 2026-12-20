import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  checkMemoryConflictRemote,
  detectMemoryConflict,
  exportMemoriesBackupJson,
  parseMemoriesBackupJson,
} from '../src/lib/memoryConflict.ts';
import {
  buildProjectBackupJson,
  buildProjectExportHtml,
  parseProjectBackupJson,
} from '../src/lib/projectBackup.ts';
import {
  isQuizOrStudyRequest,
  splitTextIntoNotebookChunks,
} from '../src/lib/projectNotebook.ts';
import {
  detectScheduleIntentFromPrompt,
  frequencyToIntervalMs,
} from '../src/lib/autopilotScheduler.ts';
import { buildHtmlPreviewDoc } from '../src/components/CodeSandbox.tsx';
import type {
  ChatMessageRecord,
  ConversationRecord,
  MemoryItemRecord,
  ProjectWorkspace,
} from '../src/types/clavion.ts';

function makeMemory(
  id: string,
  content: string,
  category: MemoryItemRecord['category'] = 'fact',
  active = true,
): MemoryItemRecord {
  const now = Date.now();
  return { id, userId: 'u1', content, category, active, createdAtMs: now, updatedAtMs: now };
}

describe('memoryConflict resolver & backup', () => {
  it('detects Banglish location conflict (Dhaka -> Chattogram)', () => {
    const existing = [makeMemory('m1', 'ami Dhaka thaki', 'fact')];
    const hit = detectMemoryConflict(existing, 'ekhon Chattogram thaki', 'fact');
    assert.ok(hit, 'Expected location conflict');
    assert.equal(hit.existing.id, 'm1');
    assert.equal(hit.slot, 'location');
  });

  it('detects English location conflict (lives in London -> lives in Tokyo)', () => {
    const existing = [makeMemory('m1', 'User lives in London', 'fact')];
    const hit = detectMemoryConflict(existing, 'User lives in Tokyo', 'fact');
    assert.ok(hit, 'Expected location conflict');
    assert.equal(hit.slot, 'location');
  });

  it('detects Bengali location conflict', () => {
    const existing = [makeMemory('m1', 'আমি ঢাকায় থাকি', 'fact')];
    const hit = detectMemoryConflict(existing, 'এখন চট্টগ্রামে থাকি', 'fact');
    assert.ok(hit, 'Expected Bengali location conflict');
    assert.equal(hit.slot, 'location');
  });

  it('skips exact duplicate memories instead of flagging a conflict', () => {
    const existing = [makeMemory('m1', 'ami Dhaka thaki', 'fact')];
    const hit = detectMemoryConflict(existing, 'ami dhaka thaki', 'fact');
    assert.equal(hit, null);
  });

  it('detects name, profession, and language conflicts', () => {
    const existing = [
      makeMemory('m1', 'My name is Ratul', 'fact'),
      makeMemory('m2', 'I work as a designer', 'fact'),
      makeMemory('m3', 'Always reply in English', 'style'),
    ];
    assert.equal(detectMemoryConflict(existing, 'My name is Rahim', 'fact')?.slot, 'name');
    assert.equal(detectMemoryConflict(existing, 'I work as a backend engineer', 'fact')?.slot, 'profession');
    assert.equal(detectMemoryConflict(existing, 'Always reply in Bangla', 'style')?.slot, 'language');
  });

  it('does not flag unrelated memories as conflicts', () => {
    const existing = [makeMemory('m1', 'ami Dhaka thaki', 'fact')];
    const hit = detectMemoryConflict(existing, 'Prefer short TypeScript code snippets', 'style');
    assert.equal(hit, null);
  });

  it('exports and parses memory JSON backups while skipping duplicates', () => {
    const mems = [
      makeMemory('m1', 'ami Dhaka thaki', 'fact', true),
      makeMemory('m2', 'Prefer concise Banglish replies', 'style', false),
    ];
    const json = exportMemoriesBackupJson(mems);
    const parsed = parseMemoriesBackupJson(json, [mems[0]]);
    assert.equal(parsed.error, undefined);
    assert.equal(parsed.skippedDuplicates, 1);
    assert.equal(parsed.items.length, 1);
    assert.equal(parsed.items[0].content, 'Prefer concise Banglish replies');
    assert.equal(parsed.items[0].active, false);
  });

  it('rejects malformed or oversized memory backup files', () => {
    assert.ok(parseMemoriesBackupJson('{not json', []).error);
    assert.ok(parseMemoriesBackupJson('x'.repeat(600_000), []).error);
  });

  it('detects cross-language conflicts & duplicates via AI endpoint and falls back offline', async () => {
    const existing = [makeMemory('m1', 'User lives in Dhaka', 'fact')];
    // Simulated AI response detecting English <-> Hindi location update
    const aiConflictFetch = async () =>
      new Response(
        JSON.stringify({
          isDuplicate: false,
          conflictId: 'm1',
          slot: 'location',
          reason: 'Location / city update',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    const conflictRes = await checkMemoryConflictRemote(
      existing,
      'मैं अब मुंबई में रहता हूँ',
      'fact',
      aiConflictFetch,
    );
    assert.equal(conflictRes.source, 'ai');
    assert.equal(conflictRes.isDuplicate, false);
    assert.equal(conflictRes.conflict?.existing.id, 'm1');

    // Simulated AI response detecting English <-> Arabic duplicate
    const aiDupFetch = async () =>
      new Response(
        JSON.stringify({ isDuplicate: true, conflictId: null, slot: 'location', reason: '' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    const dupRes = await checkMemoryConflictRemote(
      existing,
      'أنا أعيش في دكا',
      'fact',
      aiDupFetch,
    );
    assert.equal(dupRes.source, 'ai');
    assert.equal(dupRes.isDuplicate, true);
    assert.equal(dupRes.conflict, null);

    // Offline fallback still catches Banglish conflict locally
    const failingFetch = async () => {
      throw new Error('network down');
    };
    const fbRes = await checkMemoryConflictRemote(
      [makeMemory('m2', 'ami Dhaka thaki', 'fact')],
      'ekhon Sylhet thaki',
      'fact',
      failingFetch,
    );
    assert.equal(fbRes.source, 'local');
    assert.equal(fbRes.conflict?.slot, 'location');
  });
});

describe('projectBackup JSON & printable HTML export', () => {
  const project: ProjectWorkspace = {
    id: 'p1',
    name: 'Bangla Tech <Channel>',
    description: 'Scripts & research',
    instructions: 'Reply in clean Banglish with citations.',
    createdAtMs: 1000,
    updatedAtMs: 2000,
  };
  const conversations: ConversationRecord[] = [
    {
      id: 'c1',
      userId: 'u1',
      title: 'Intro Episode',
      mode: 'deep_think',
      pinned: true,
      messageCount: 2,
      lastMessagePreview: 'Sure!',
      createdAtMs: 1000,
      updatedAtMs: 2000,
    },
  ];
  const messagesByConv: Record<string, ChatMessageRecord[]> = {
    c1: [
      {
        id: 'msg1',
        userId: 'u1',
        role: 'user',
        content: 'বাংলায় একটা স্ক্রিপ্ট লেখো <script>alert(1)</script>',
        mode: 'deep_think',
        detectedIntent: 'general',
        reasoningSummary: '',
        citations: [],
        attachments: [],
        createdAtMs: 1001,
      },
      {
        id: 'msg2',
        userId: 'u1',
        role: 'assistant',
        content: 'অবশ্যই, এই নাও স্ক্রিপ্ট।',
        mode: 'deep_think',
        detectedIntent: 'general',
        reasoningSummary: '',
        citations: [],
        attachments: [],
        createdAtMs: 1002,
      },
    ],
  };
  const memories = [makeMemory('m1', 'Audience likes practical Bangla guides', 'project')];

  it('round-trips project backup JSON cleanly', () => {
    const json = buildProjectBackupJson(project, conversations, messagesByConv, memories);
    const parsed = parseProjectBackupJson(json);
    assert.equal(parsed.error, undefined);
    assert.ok(parsed.data);
    assert.equal(parsed.data.project.name, project.name);
    assert.equal(parsed.data.conversations.length, 1);
    assert.equal(parsed.data.conversations[0].messages.length, 2);
    assert.equal(parsed.data.memories.length, 1);
  });

  it('rejects invalid or missing project backup payloads', () => {
    assert.ok(parseProjectBackupJson('invalid').error);
    assert.ok(parseProjectBackupJson('{}').error);
  });

  it('escapes HTML/XSS and preserves multilingual scripts + bidi in printable export HTML', () => {
    const html = buildProjectExportHtml(project, conversations, messagesByConv, memories);
    assert.ok(!html.includes('<script>alert(1)</script>'), 'Must escape script tags');
    assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
    assert.ok(html.includes('বাংলায় একটা স্ক্রিপ্ট লেখো'));
    assert.ok(html.includes('Noto Sans Bengali'));
    assert.ok(html.includes('Noto Sans Arabic'));
    assert.ok(html.includes('Noto Sans Devanagari'));
    assert.ok(html.includes('dir="auto"'));
  });
});

describe('projectNotebook, autopilotScheduler, and targeted Canvas preview', () => {
  it('splits document text into page-tracked chunks cleanly', () => {
    const sample = '[Page 3]\nNewton second law F=ma.\n\n[Page 4]\nConservation of momentum applies in closed systems.';
    const chunks = splitTextIntoNotebookChunks(sample, 40);
    assert.equal(chunks.length, 2);
    assert.equal(chunks[0].page, 3);
    assert.equal(chunks[1].page, 4);
  });

  it('detects multilingual quiz and flashcard study requests', () => {
    assert.equal(isQuizOrStudyRequest('Chapter 2 theke 10ta MCQ quiz daw'), true);
    assert.equal(isQuizOrStudyRequest('এই অধ্যায়ের প্রশ্ন ও সাজেশন দাও'), true);
    assert.equal(isQuizOrStudyRequest('Translate this paragraph to French'), false);
  });

  it('detects recurring schedule intent and computes intervals cleanly', () => {
    assert.equal(detectScheduleIntentFromPrompt('Schedule a daily tech news digest'), 'daily');
    assert.equal(detectScheduleIntentFromPrompt('Remind me hourly to review physics'), 'hourly');
    assert.equal(detectScheduleIntentFromPrompt('Explain photosynthesis clearly'), null);
    assert.equal(frequencyToIntervalMs('hourly'), 3_600_000);
    assert.equal(frequencyToIntervalMs('daily'), 86_400_000);
  });

  it('embeds targeted element selection bridge in Canvas preview iframe', () => {
    const doc = buildHtmlPreviewDoc('<div><h1>Hero</h1><button id="cta">Go</button></div>', false, 'prev_1');
    assert.ok(doc.includes('clavion-preview-select'));
    assert.ok(doc.includes('clavion-clear-selection'));
  });
});
