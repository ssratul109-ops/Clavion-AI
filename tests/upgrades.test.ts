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
import {
  applyLiveDocPatch,
  applyLiveDocPatchToArtifact,
  detectCompanionTabRequest,
  extractLiveDocFromMessage,
  serializeLiveDocMessage,
  shouldUseLiveDocOrchestrator,
  splitMarkdownByActiveMarker,
  stripStreamingMarkers,
} from '../src/lib/liveDocUtils.ts';
import { CLAVION_FALLBACK_MODELS } from '../server/ai/config.ts';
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

describe('Clavion Live Docs & deepChain model routing', () => {
  it('routes flagship deepChain starting with free-tier gemini-helium', () => {
    assert.equal(CLAVION_FALLBACK_MODELS.deepChain[0], 'gemini-helium');
    assert.equal(CLAVION_FALLBACK_MODELS.fastChain[0], 'gemini-3.1-flash-lite');
  });

  it('applies replace_placeholder streaming patches and strips markers cleanly on completion', () => {
    const outline = '# Video Script\n\n[Part 1: Hook]\n\n[Part 2: Climax]';
    const step1 = applyLiveDocPatch(outline, {
      artifactId: 'doc_1',
      opId: 'op_1',
      mode: 'replace_placeholder',
      targetMarker: '[Part 1: Hook]',
      delta: '## Part 1: Hook\nImagine staring at',
      sectionLabel: 'Writing Part 1: Hook',
      opStatus: 'running',
    });
    assert.ok(step1.includes('<!--clavion_active:op_1:Writing Part 1 - Hook-->'));
    assert.ok(step1.includes('[Part 2: Climax]'));

    const step2 = applyLiveDocPatch(step1, {
      artifactId: 'doc_1',
      opId: 'op_1',
      mode: 'replace_placeholder',
      targetMarker: '[Part 1: Hook]',
      delta: ' a dark horizon.',
      sectionLabel: 'Writing Part 1: Hook',
      opStatus: 'running',
    });
    const segments = splitMarkdownByActiveMarker(step2);
    assert.equal(segments.some((s) => s.type === 'update_badge'), true);
    const badge = segments.find((s) => s.type === 'update_badge');
    assert.ok(badge && badge.type === 'update_badge');
    assert.equal(badge.label, 'Writing Part 1 - Hook');

    const doneDoc = applyLiveDocPatch(step2, {
      artifactId: 'doc_1',
      opId: 'op_1',
      mode: 'replace_placeholder',
      delta: '',
      sectionLabel: 'Writing Part 1: Hook',
      opStatus: 'done',
    });
    assert.equal(doneDoc, stripStreamingMarkers(doneDoc));
    assert.ok(doneDoc.includes('## Part 1: Hook\nImagine staring at a dark horizon.'));
    assert.ok(doneDoc.includes('[Part 2: Climax]'));
  });

  it('round-trips serializeLiveDocMessage & extractLiveDocFromMessage and bounds total bytes < 62KB', () => {
    const hugeDoc = '# Deep Guide\n\n' + 'Clavion technical architecture benchmark paragraph. '.repeat(2000);
    const serialized = serializeLiveDocMessage(
      'I created the complete architecture guide in Canvas.',
      {
        id: 'doc_arch_1',
        title: 'Architecture & Deep Guide',
        kind: 'markdown',
        language: 'markdown',
        content: hugeDoc,
      },
      [
        {
          id: 'op_outline',
          action: 'create',
          label: 'Created outline',
          status: 'done',
          durationMs: 1200,
        },
        {
          id: 'op_1',
          action: 'update',
          label: 'Wrote Part 1: Foundations',
          status: 'done',
          durationMs: 3400,
        },
      ],
    );

    assert.ok(
      Buffer.byteLength(serialized, 'utf8') < 62_000,
      'Serialized Live Doc message must fit safely within Firestore 65KB limit',
    );

    const extracted = extractLiveDocFromMessage(serialized);
    assert.ok(extracted.artifact);
    assert.equal(extracted.artifact.id, 'doc_arch_1');
    assert.equal(extracted.artifact.title, 'Architecture & Deep Guide');
    assert.equal(extracted.artifact.kind, 'markdown');
    assert.equal(extracted.docOps.length, 2);
    assert.equal(extracted.docOps[1].label, 'Wrote Part 1: Foundations');
    assert.equal(extracted.proseContent, 'I created the complete architecture guide in Canvas.');
  });

  it('triggers Live Docs orchestrator accurately across English, Banglish follow-ups, and non-doc skips', () => {
    assert.equal(
      shouldUseLiveDocOrchestrator({
        prompt: 'Write a 10 min YouTube script about black holes',
        history: [],
      }),
      true,
    );
    assert.equal(
      shouldUseLiveDocOrchestrator({
        prompt: 'Dark mode polish',
        history: [],
        hasCanvasContext: true,
      }),
      true,
    );
    assert.equal(
      shouldUseLiveDocOrchestrator({
        prompt: 'script strong koro aro cinematic hook daw',
        history: [
          { role: 'user', content: 'YouTube script daw' },
          {
            role: 'assistant',
            content: '<clavion_doc id="d1" title="Script" kind="markdown">## Hook\nHello</clavion_doc>\n\nDone.',
          },
        ],
      }),
      true,
    );
    assert.equal(
      shouldUseLiveDocOrchestrator({
        prompt: 'Give me a 2 line caption for sunset',
        history: [],
      }),
      false,
    );
    assert.equal(
      shouldUseLiveDocOrchestrator({
        prompt: 'Build an interactive HTML 3D game with Three.js',
        history: [],
      }),
      false,
    );
  });

  it('detects companion tab requests cleanly while preserving in-place edits in current tab', () => {
    const imgPrompts = detectCompanionTabRequest({
      prompt: 'ekhon protita part er jonno visual image prompt daw character stick man hobe',
      hasExistingDoc: true,
    });
    assert.equal(imgPrompts.shouldAddTab, true);
    assert.equal(imgPrompts.suggestedTitle, 'Image prompts');

    const explicitNewTab = detectCompanionTabRequest({
      prompt: 'add a voiceover clean version in a new tab',
      hasExistingDoc: true,
    });
    assert.equal(explicitNewTab.shouldAddTab, true);
    assert.equal(explicitNewTab.suggestedTitle, 'Voiceover cut');

    const inPlaceRewrite = detectCompanionTabRequest({
      prompt: 'Part 1 aro dramatic koro',
      hasExistingDoc: true,
    });
    assert.equal(inPlaceRewrite.shouldAddTab, false);
  });

  it('applies multi-tab patches cleanly without overwriting Tab 1 and round-trips <clavion_tab> serialization', () => {
    const baseArtifact = {
      id: 'doc_multi_1',
      title: 'Phone Free Script',
      kind: 'markdown' as const,
      language: 'markdown',
      content: '## Part 1: Hook\nImagine staring at a quiet sky.',
      activeTabId: 'tab_1',
      tabs: [
        {
          id: 'tab_1',
          title: 'Tab 1',
          content: '## Part 1: Hook\nImagine staring at a quiet sky.',
        },
      ],
    };

    const withNewTab = applyLiveDocPatchToArtifact(baseArtifact, {
      artifactId: 'doc_multi_1',
      mode: 'add_tab',
      targetTabId: 'tab_prompts',
      targetTabTitle: 'Image prompts',
      sectionLabel: 'Added tab: Image prompts',
      delta: '# Image prompts\n\n[Batch 1: Part 1]',
      opId: 'op_add',
      opAction: 'add_tab',
      opStatus: 'done',
    });

    assert.equal(withNewTab.tabs?.length, 2);
    assert.equal(withNewTab.activeTabId, 'tab_prompts');
    assert.equal(withNewTab.tabs?.[0].content, '## Part 1: Hook\nImagine staring at a quiet sky.');

    const streamingTab = applyLiveDocPatchToArtifact(withNewTab, {
      artifactId: 'doc_multi_1',
      mode: 'replace_placeholder',
      targetTabId: 'tab_prompts',
      targetTabTitle: 'Image prompts',
      targetMarker: '[Batch 1: Part 1]',
      sectionLabel: 'Part 1 stick-man prompts',
      delta: '1. Minimalist stick-man looking at starry night sky, monochrome charcoal art.',
      opId: 'op_p1',
      opAction: 'update',
      opStatus: 'running',
    });

    assert.ok(streamingTab.content.includes('<!--clavion_active:op_p1:'));

    const finishedTab = applyLiveDocPatchToArtifact(streamingTab, {
      artifactId: 'doc_multi_1',
      mode: 'replace_placeholder',
      targetTabId: 'tab_prompts',
      targetTabTitle: 'Image prompts',
      delta: '',
      sectionLabel: 'Part 1 stick-man prompts',
      opId: 'op_p1',
      opAction: 'update',
      opStatus: 'done',
    });

    const serialized = serializeLiveDocMessage(
      'Added the **Image prompts** tab cleanly.',
      finishedTab,
      [{ id: 'op_add', action: 'add_tab', label: 'Added tab: Image prompts', status: 'done' }],
    );
    assert.ok(Buffer.byteLength(serialized, 'utf8') < 62_000);

    const parsed = extractLiveDocFromMessage(serialized);
    assert.ok(parsed.artifact);
    assert.equal(parsed.artifact.tabs?.length, 2);
    assert.equal(parsed.artifact.activeTabId, 'tab_prompts');
    assert.equal(parsed.artifact.tabs?.[0].title, 'Tab 1');
    assert.equal(parsed.artifact.tabs?.[1].title, 'Image prompts');
    assert.ok(parsed.artifact.tabs?.[1].content.includes('Minimalist stick-man'));
    assert.equal(parsed.docOps[0].action, 'add_tab');
  });
});
