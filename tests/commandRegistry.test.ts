import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  COMMAND_REGISTRY_VERSION,
  DEFAULT_GLOBAL_MODE_VISUAL_SYSTEM,
  buildModeUiPreviewMarkdown,
  detectInvalidLeadingCommand,
  detectInvalidModeUiSubcommand,
  findTrailingSlashQuery,
  getAdaptiveCommandColor,
  getCommandMetadata,
  getEnabledCommands,
  hexToSoftTint,
  parseModeUiCommand,
  registerCommand,
  tokenizeMessageForHighlight,
} from '../src/lib/commandRegistry.ts';
import {
  buildModeSyncPayload,
  deriveGlobalVisualFromHistory,
  deriveHistoryModeState,
  formatActiveModeLabel,
  parseAllRoleCommands,
  resolvePersistentModeState,
} from '../src/lib/persistentMode.ts';

test('Universal Command Registry enforces global defaults and semantic palette', () => {
  assert.equal(DEFAULT_GLOBAL_MODE_VISUAL_SYSTEM, true);
  assert.equal(COMMAND_REGISTRY_VERSION, '4.0.0');
  assert.equal(getCommandMetadata('roast')?.accent_color, '#F04438');
  assert.equal(getCommandMetadata('teacher')?.accent_color, '#3B82F6');
  assert.equal(getCommandMetadata('godmode')?.accent_color, '#A855F7');
  assert.equal(getCommandMetadata('research')?.accent_color, '#16A34A');
  assert.equal(getCommandMetadata('friend')?.accent_color, '#EC4899');
  assert.equal(getCommandMetadata('factcheck')?.accent_color, '#10B981');
  assert.equal(getCommandMetadata('decision')?.accent_color, '#EAB308');

  const truth = getCommandMetadata('truth');
  assert.ok(truth);
  assert.equal(getAdaptiveCommandColor(truth, false), '#0F172A');
  assert.equal(getAdaptiveCommandColor(truth, true), '#F8FAFC');
});

test('Resolves aliases cleanly across registry and persistent parser', () => {
  assert.equal(getCommandMetadata('/gm')?.command_id, 'godmode');
  assert.equal(getCommandMetadata('/teach')?.command_id, 'teacher');
  assert.equal(getCommandMetadata('/fc')?.command_id, 'factcheck');
  assert.equal(getCommandMetadata('/roastme')?.command_id, 'roast');
  assert.equal(getCommandMetadata('/simple')?.command_id, 'simplify');
  assert.equal(getCommandMetadata('/dt')?.command_id, 'deepthink');
  assert.equal(getCommandMetadata('/fp')?.command_id, 'firstprinciples');
  assert.equal(getCommandMetadata('/direct')?.command_id, 'unfiltered');
  assert.equal(getCommandMetadata('/resetmode')?.command_id, 'normal');

  const state = resolvePersistentModeState('/gm /teach explain thermodynamics', []);
  assert.equal(state.godmodeActive, true);
  assert.equal(state.role, 'teacher');
});

test('Highlights multi-command combinations, council domains, and Bangla text without false positives', () => {
  const comboTokens = tokenizeMessageForHighlight('/godmode /research /redteam analyze this').filter(
    (s) => s.type === 'command',
  );
  assert.deepEqual(
    comboTokens.map((t) => t.meta?.command_id),
    ['godmode', 'research', 'redteam'],
  );
  assert.equal(new Set(comboTokens.map((t) => t.meta?.accent_color)).size, 3);

  const councilTokens = tokenizeMessageForHighlight('/council security audit JWT').filter(
    (s) => s.type === 'command',
  );
  assert.equal(councilTokens.length, 1);
  assert.equal(councilTokens[0].value, '/council security');

  const bangla = tokenizeMessageForHighlight('/teacher তাপগতিবিদ্যার প্রথম সূত্র বোঝাও');
  assert.equal(bangla[0].type, 'command');
  assert.equal(bangla[0].meta?.command_id, 'teacher');
  assert.ok(bangla[1].value.includes('তাপগতিবিদ্যার'));

  const nonCommands = [
    '```ts\nconst cmd = "/godmode /roast";\n```',
    'Inspect `/research` inline code',
    'She quoted "/roast" directly',
    'He wrote “/teacher” earlier',
    'Open https://example.com/research/topic now',
    'Check src/plan.ts and /api/godmode/status',
  ];
  for (const sample of nonCommands) {
    assert.equal(
      tokenizeMessageForHighlight(sample).filter((s) => s.type === 'command').length,
      0,
      `Expected no command highlight in: ${sample}`,
    );
    assert.equal(parseAllRoleCommands(sample).commands.length, 0);
  }
});

test('Dynamic registerCommand automatically propagates to autocomplete, highlight, and preview', () => {
  registerCommand({
    command_id: 'architect_test_cmd',
    label: 'Architect Test',
    category: 'execution',
    description: 'Dynamic test command',
  });
  assert.ok(getEnabledCommands().some((c) => c.command_id === 'architect_test_cmd'));
  assert.equal(getCommandMetadata('architect_test_cmd')?.accent_color, '#06B6D4');
  const tokens = tokenizeMessageForHighlight('/architect_test_cmd build pipeline').filter(
    (s) => s.type === 'command',
  );
  assert.equal(tokens.length, 1);
  assert.ok(buildModeUiPreviewMarkdown(true).includes('`/architect_test_cmd`'));
});

test('Supports /modeui controls, trailing stacked autocomplete queries, and invalid command guards', () => {
  assert.equal(parseModeUiCommand('/modeui on'), 'on');
  assert.equal(parseModeUiCommand('/modeui off'), 'off');
  assert.equal(parseModeUiCommand('/modeui preview'), 'preview');
  assert.equal(parseModeUiCommand('/modeui status'), 'preview');
  assert.equal(parseModeUiCommand('/modeui reset'), 'reset');
  assert.equal(parseModeUiCommand('/modeui bogus'), null);

  assert.equal(detectInvalidModeUiSubcommand('/modeui bogus'), 'bogus');
  assert.equal(detectInvalidModeUiSubcommand('/modeui off'), null);

  assert.equal(detectInvalidLeadingCommand('/unknownxyz'), '/unknownxyz');
  assert.equal(detectInvalidLeadingCommand('/home/user/notes.txt'), null);
  assert.equal(detectInvalidLeadingCommand('/factory make video'), null);
  assert.equal(detectInvalidLeadingCommand('/roast my deck'), null);

  assert.deepEqual(findTrailingSlashQuery('/roast'), { prefix: '', query: '/roast' });
  assert.deepEqual(findTrailingSlashQuery('/godmode /re'), { prefix: '/godmode ', query: '/re' });
  assert.equal(findTrailingSlashQuery('```\n/godmode'), null);
});

test('Persistent GODMODE stacks, ignores /modeui off, resets on /normal, and formats sync payloads', () => {
  const hist = [
    { role: 'user' as const, content: '/godmode' },
    { role: 'assistant' as const, content: 'GODMODE enabled.' },
    { role: 'user' as const, content: '/teacher explain entropy' },
    { role: 'assistant' as const, content: 'Entropy explained.' },
    { role: 'user' as const, content: '/modeui off' },
    { role: 'assistant' as const, content: 'Visuals OFF.' },
    { role: 'user' as const, content: 'give me one more example' },
  ];

  const derived = deriveHistoryModeState(hist);
  assert.equal(derived.godmodeActive, true);
  assert.equal(derived.role, 'teacher');
  assert.equal(deriveGlobalVisualFromHistory(hist), false);
  assert.equal(formatActiveModeLabel(derived), 'GODMODE · Teacher');

  const sync = buildModeSyncPayload({
    state: derived,
    globalVisualEnabled: false,
    conversationId: 'conv-42',
    changed: true,
  });
  assert.equal(sync.conversation_id, 'conv-42');
  assert.equal(sync.active_primary_mode, 'godmode');
  assert.deepEqual(sync.active_secondary_modes, ['teacher']);
  assert.equal(sync.global_visual_enabled, false);
  assert.equal(sync.mode_persistence, 'conversation');

  const reset = resolvePersistentModeState('/normal', hist);
  assert.equal(reset.godmodeActive, false);
  assert.equal(reset.role, 'normal');
  assert.equal(reset.justReset, true);

  assert.equal(hexToSoftTint('#F04438', 0.16), 'rgba(240, 68, 56, 0.16)');
});
