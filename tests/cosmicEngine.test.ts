import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BIO_THEMES,
  computeBranchPosition,
  COSMIC_MOOD_STYLES,
  detectMoodAndTopic,
  lerpRgb,
  resolveBioTimePhase,
  type CosmicNode,
} from '../src/lib/cosmicEngine';

test('resolveBioTimePhase maps real local hours accurately across all 4 phases', () => {
  assert.equal(resolveBioTimePhase(new Date(2026, 0, 1, 6, 30)), 'dawn');
  assert.equal(resolveBioTimePhase(new Date(2026, 0, 1, 12, 0)), 'day');
  assert.equal(resolveBioTimePhase(new Date(2026, 0, 1, 17, 45)), 'dusk');
  assert.equal(resolveBioTimePhase(new Date(2026, 0, 1, 22, 15)), 'night');
  assert.equal(resolveBioTimePhase(new Date(2026, 0, 1, 2, 0)), 'night');

  for (const phase of ['dawn', 'day', 'dusk', 'night'] as const) {
    assert.ok(BIO_THEMES[phase].ink);
    assert.ok(BIO_THEMES[phase].glassBg);
  }
});

test('detectMoodAndTopic understands both English and Bengali prompts', () => {
  assert.equal(detectMoodAndTopic(''), 'idle');
  assert.equal(detectMoodAndTopic('Tell me a funny joke'), 'joy');
  assert.equal(detectMoodAndTopic('একটা মজার কৌতুক বলো'), 'joy');
  assert.equal(detectMoodAndTopic('Write a short poem about stars'), 'poetry');
  assert.equal(detectMoodAndTopic('রাতের আকাশ নিয়ে একটি কবিতা লেখো'), 'poetry');
  assert.equal(detectMoodAndTopic('Explain quantum entanglement'), 'science');
  assert.equal(detectMoodAndTopic('মহাবিশ্বের প্রথম আলো কীভাবে জন্মেছিল?'), 'wonder');
  assert.equal(detectMoodAndTopic('History of the Mughal empire'), 'history');
  assert.equal(detectMoodAndTopic('মুঘল সাম্রাজ্যের ইতিহাস'), 'history');
  assert.equal(detectMoodAndTopic('Debug this TypeScript API function'), 'code');
  assert.equal(detectMoodAndTopic('বৃষ্টি ও পাহাড়ের প্রকৃতি'), 'nature');
  assert.equal(detectMoodAndTopic('What should I plan for tomorrow?'), 'thinking');

  for (const mood of Object.keys(COSMIC_MOOD_STYLES) as Array<keyof typeof COSMIC_MOOD_STYLES>) {
    assert.equal(COSMIC_MOOD_STYLES[mood].orbCore.length, 3);
    assert.ok(COSMIC_MOOD_STYLES[mood].tendrilHex.startsWith('#'));
  }
});

test('computeBranchPosition fans sibling nodes outward without overlapping', () => {
  const root: CosmicNode = {
    id: 'root',
    parentId: null,
    x: 0,
    y: 0,
    depth: 0,
    prompt: 'Root',
    answer: 'Answer',
    status: 'done',
    mood: 'wonder',
    followUps: [],
    createdAtMs: 1,
  };

  const nodes: CosmicNode[] = [root];
  for (let i = 0; i < 4; i++) {
    const pos = computeBranchPosition(root, nodes, 340, 220);
    for (const existing of nodes) {
      const overlaps =
        Math.abs(existing.x - pos.x) < 280 && Math.abs(existing.y - pos.y) < 180;
      assert.equal(overlaps, false, `Branch ${i} should not overlap node ${existing.id}`);
    }
    nodes.push({
      ...root,
      id: `child-${i}`,
      parentId: root.id,
      x: pos.x,
      y: pos.y,
      depth: 1,
    });
  }
});

test('lerpRgb smoothly interpolates color triplets', () => {
  assert.deepEqual(lerpRgb([0, 100, 200], [100, 200, 0], 0.5), [50, 150, 100]);
  assert.deepEqual(lerpRgb([10, 20, 30], [110, 120, 130], 0), [10, 20, 30]);
  assert.deepEqual(lerpRgb([10, 20, 30], [110, 120, 130], 1), [110, 120, 130]);
});
