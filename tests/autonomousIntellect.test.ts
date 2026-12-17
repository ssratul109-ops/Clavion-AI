import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTONOMOUS_INTELLECT_INSTRUCTION,
  buildAutonomousCreativeSandboxHtml,
  isAutonomousIntellectPrompt,
  UNIVERSAL_TASK_DOMAINS,
} from '../server/ai/autonomousIntellect.ts';
import {
  buildSystemInstruction,
  fastClassifyIntent,
} from '../server/ai/engine.ts';

describe('Clavion Autonomous Intellect & Universal Task Execution Engine', () => {
  it('detects user requests for innate intellect, creativity and universal task execution', () => {
    // Exact user prompt
    assert.equal(
      isAutonomousIntellectPrompt(
        'TUMI TOMAR JABOTIO JOTO KHOMORA ACHE SOB INPUT KORO 100% PERFECT VABE AND NIJOSSO MEDHA DAW JATE NIJER CREATIVITY KAJE LAGATE PARE JE KAJ DEBO SEI KAJ E JNO KORTE PARE',
      ),
      true,
    );

    // Variations in Banglish
    assert.equal(isAutonomousIntellectPrompt('nijosso medha daw jate nijer creativity kaje lagate pare'), true);
    assert.equal(isAutonomousIntellectPrompt('je kaj debo sei kaj e jno korte pare 100% perfect vabe'), true);
    assert.equal(isAutonomousIntellectPrompt('nijer creativity kaje lagiye je kono problem solve koro'), true);

    // Bengali prompts
    assert.equal(isAutonomousIntellectPrompt('তোমার নিজস্ব মেধা ও ক্রিয়েটিভিটি কাজে লাগাও'), true);
    assert.equal(isAutonomousIntellectPrompt('আমি যে কাজ দেব সেই কাজই যেন নিখুঁতভাবে করতে পারো'), true);
    assert.equal(isAutonomousIntellectPrompt('স্বাধীনভাবে ভাবো এবং নিজস্ব বুদ্ধি দিয়ে সমাধান করো'), true);

    // English prompts
    assert.equal(isAutonomousIntellectPrompt('Use your autonomous intellect and creative problem solving'), true);
    assert.equal(isAutonomousIntellectPrompt('I want you to be able to solve any task I give you'), true);
    assert.equal(isAutonomousIntellectPrompt('Act with autonomous agency and think for yourself from first principles'), true);

    // Normal everyday prompts
    assert.equal(isAutonomousIntellectPrompt('What time is it in Tokyo?'), false);
    assert.equal(isAutonomousIntellectPrompt('Help me write a simple hello world function in C'), false);
  });

  it('routes autonomous intellect prompts to expert mode with high complexity', () => {
    const classification = fastClassifyIntent(
      'TUMI TOMAR JABOTIO JOTO KHOMORA ACHE SOB INPUT KORO 100% PERFECT VABE AND NIJOSSO MEDHA DAW JATE NIJER CREATIVITY KAJE LAGATE PARE JE KAJ DEBO SEI KAJ E JNO KORTE PARE',
      false,
    );

    assert.ok(classification);
    assert.equal(classification.intent, 'autonomous intellect & universal creative synthesis');
    assert.equal(classification.complexity, 'high');
    assert.equal(classification.recommendedMode, 'expert');
    assert.equal(classification.needsWebSearch, false);
  });

  it('buildSystemInstruction embeds the Autonomous Intellect & Universal Task Execution Manifesto', () => {
    const sysPrompt = buildSystemInstruction({
      resolvedMode: 'expert',
      intent: 'autonomous intellect & universal creative synthesis',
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

    assert.ok(sysPrompt.includes('CLAVION AI - AUTONOMOUS INTELLECT & UNIVERSAL TASK EXECUTION MANIFESTO'));
    assert.ok(sysPrompt.includes('INNATE INTELLECT, AUTONOMOUS CREATIVE THINKER'));
    assert.ok(sysPrompt.includes('Think from First Principles'));
    assert.ok(sysPrompt.includes('Active Creative Synthesis'));
    assert.ok(sysPrompt.includes('UNIVERSAL TASK EXECUTION MATRIX'));
    assert.ok(sysPrompt.includes('INTERACTIVE CANVAS AUTONOMY'));
  });

  it('verifies UNIVERSAL_TASK_DOMAINS covers all core human and technological disciplines', () => {
    assert.equal(UNIVERSAL_TASK_DOMAINS.length, 5);
    assert.ok(UNIVERSAL_TASK_DOMAINS.some((d) => d.domain.includes('Software Architecture')));
    assert.ok(UNIVERSAL_TASK_DOMAINS.some((d) => d.domain.includes('Cybersecurity')));
    assert.ok(UNIVERSAL_TASK_DOMAINS.some((d) => d.domain.includes('3D WebGL')));
    assert.ok(UNIVERSAL_TASK_DOMAINS.some((d) => d.domain.includes('Mathematical')));
    assert.ok(UNIVERSAL_TASK_DOMAINS.some((d) => d.domain.includes('Intellectual Synthesis')));
  });

  it('buildAutonomousCreativeSandboxHtml generates complete interactive Canvas studio', () => {
    const html = buildAutonomousCreativeSandboxHtml('Test Autonomous Studio');
    assert.ok(html.includes('<!DOCTYPE html>'));
    assert.ok(html.includes('Test Autonomous Studio'));
    assert.ok(html.includes('Clavion Autonomous Intellect'));
    assert.ok(html.includes('core-canvas'));
    assert.ok(html.includes('runAutonomousSolve'));
    assert.ok(html.includes('</html>'));
  });
});
