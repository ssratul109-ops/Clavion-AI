import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOmniCapabilitiesDashboardHtml,
  isOmniCapabilityInquiry,
  OMNI_CAPABILITIES_INSTRUCTION,
  OMNI_DISCIPLINES,
} from '../server/ai/omniKnowledge.ts';
import {
  buildSystemInstruction,
  fastClassifyIntent,
} from '../server/ai/engine.ts';

describe('Clavion Omni-Discipline Capabilities & Engineering Mastery', () => {
  it('detects omni capability inquiries across English, Bengali, and Banglish', () => {
    // Banglish user prompt variations
    assert.equal(
      isOmniCapabilityInquiry('EKHON TUMI JA JA APRO SEIGULA OR MODDHE SOB INPUT KORE DAW'),
      true,
    );
    assert.equal(isOmniCapabilityInquiry('tumi ja ja paro sob input kore daw'), true);
    assert.equal(isOmniCapabilityInquiry('ja ja paro sob sikhe felo'), true);

    // Bengali prompt variations
    assert.equal(isOmniCapabilityInquiry('তুমি যা যা পারো সব ইনপুট করে দাও'), true);
    assert.equal(isOmniCapabilityInquiry('তোমার সব ক্ষমতা ও দক্ষতা কী কী?'), true);

    // English prompts
    assert.equal(isOmniCapabilityInquiry('What can you do and what are your capabilities?'), true);
    assert.equal(isOmniCapabilityInquiry('Show me all your skills and features'), true);
    assert.equal(isOmniCapabilityInquiry('Show your full spectrum omni capabilities'), true);

    // Everyday questions should return false
    assert.equal(isOmniCapabilityInquiry('What is the weather in Dhaka?'), false);
    assert.equal(isOmniCapabilityInquiry('Help me fix this typescript syntax error'), false);
  });

  it('routes omni capability inquiries to expert mode with high complexity', () => {
    const classification = fastClassifyIntent(
      'EKHON TUMI JA JA APRO SEIGULA OR MODDHE SOB INPUT KORE DAW',
      false,
    );

    assert.ok(classification);
    assert.equal(classification.intent, 'omni capabilities & engineering mastery');
    assert.equal(classification.complexity, 'high');
    assert.equal(classification.recommendedMode, 'expert');
    assert.equal(classification.needsWebSearch, false);
  });

  it('buildSystemInstruction embeds the Omni Capabilities & Master Engineering instruction', () => {
    const sysPrompt = buildSystemInstruction({
      resolvedMode: 'expert',
      intent: 'omni capabilities & engineering mastery',
      complexity: 'high',
      includeBrief: true,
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
    });

    assert.ok(sysPrompt.includes('CLAVION AI - OMNI-DISCIPLINE CAPABILITIES & MASTER ENGINEERING MANIFESTO'));
    assert.ok(sysPrompt.includes('ZERO-LIMIT TEACHING & ENGINEERING'));
    assert.ok(sysPrompt.includes('FULL-STACK ARCHITECTURE'));
    assert.ok(sysPrompt.includes('LOW-LEVEL & BINARY REVERSE ENGINEERING'));
    assert.ok(sysPrompt.includes('INTERACTIVE CANVAS GENERATION'));
  });

  it('verifies OMNI_DISCIPLINES contains comprehensive engineering fields', () => {
    assert.ok(OMNI_DISCIPLINES.softwareEngineering.languages.includes('TypeScript'));
    assert.ok(OMNI_DISCIPLINES.softwareEngineering.languages.includes('Rust'));
    assert.ok(OMNI_DISCIPLINES.databaseAndStorage.engines.some((e) => e.includes('PostgreSQL')));
    assert.ok(OMNI_DISCIPLINES.lowLevelAndReverseEngineering.concepts.some((c) => c.includes('Stack Frame')));
    assert.ok(OMNI_DISCIPLINES.cybersecurityMastery.owaspTop10.some((o) => o.includes('SQL Injection')));
    assert.ok(OMNI_DISCIPLINES.dataScienceAndMath.cryptography.some((c) => c.includes('RSA-4096')));
    assert.ok(OMNI_DISCIPLINES.creativeAndVisualEngineering.technologies.some((t) => t.includes('Three.js')));
  });

  it('buildOmniCapabilitiesDashboardHtml generates a complete interactive Canvas dashboard', () => {
    const html = buildOmniCapabilitiesDashboardHtml('Test Omni Dashboard');
    assert.ok(html.includes('<!DOCTYPE html>'));
    assert.ok(html.includes('Test Omni Dashboard'));
    assert.ok(html.includes('Clavion Omni-Engineering Hub'));
    assert.ok(html.includes('three-canvas'));
    assert.ok(html.includes('runBubbleSort'));
    assert.ok(html.includes('calcEmi'));
    assert.ok(html.includes('</html>'));
  });
});
