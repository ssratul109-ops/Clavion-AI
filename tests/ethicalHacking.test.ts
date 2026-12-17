import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildKaliTerminalSimulatorHtml,
  buildPacketVisualizerHtml,
  ETHICAL_HACKING_DOMAINS,
  ETHICAL_HACKING_INSTRUCTION,
  isEthicalHackingPrompt,
} from '../server/ai/ethicalHackingKnowledge.ts';
import {
  buildSystemInstruction,
  fastClassifyIntent,
} from '../server/ai/engine.ts';

describe('Clavion Ethical Hacking Visual Academy & Knowledge Integration', () => {
  it('detects ethical hacking queries across English, Bengali, and Banglish', () => {
    // Banglish user prompts
    assert.equal(
      isEthicalHackingPrompt(
        'ethical hacking er jogote ja ja ache sob input kore daw jate o chat er maddhome ethical hacking sekhabe visual vabe',
      ),
      true,
    );
    assert.equal(
      isEthicalHackingPrompt(
        'AS A TEACHER ER MOTO ACHORON KORBE HACKING SEKHANOR SOMOY AR TEACHER SOB E SEKHAI SETA JANO',
      ),
      true,
    );
    assert.equal(isEthicalHackingPrompt('ekjon ustad ba teacher er moto hacking sekhaw'), true);

    // Bengali prompts
    assert.equal(isEthicalHackingPrompt('আমাকে এথিক্যাল হ্যাকিং শেখাও'), true);
    assert.equal(isEthicalHackingPrompt('কালি লিনাক্স দিয়ে পেনটেস্টিং কিভাবে করে?'), true);
    assert.equal(isEthicalHackingPrompt('সাইবার নিরাপত্তা ও নেটওয়ার্ক স্ক্যান শেখাও'), true);
    assert.equal(isEthicalHackingPrompt('একজন শিক্ষক হিসেবে হ্যাকিং এর সব শেখান'), true);

    // English prompts
    assert.equal(isEthicalHackingPrompt('Teach me how Nmap stealth SYN scan works'), true);
    assert.equal(isEthicalHackingPrompt('Explain SQL injection union-based attack with defense'), true);
    assert.equal(isEthicalHackingPrompt('How to use Metasploit msfconsole and meterpreter?'), true);
    assert.equal(isEthicalHackingPrompt('What is ARP spoofing and Man-in-the-Middle attack?'), true);
    assert.equal(isEthicalHackingPrompt('Explain OWASP Top 10 vulnerabilities visually'), true);
    assert.equal(isEthicalHackingPrompt('How to solve CTF challenges on TryHackMe or HackTheBox?'), true);
    assert.equal(isEthicalHackingPrompt('Explain Wireshark packet capture filters'), true);

    // Non-hacking everyday prompts should return false
    assert.equal(isEthicalHackingPrompt('What is the capital of Bangladesh?'), false);
    assert.equal(isEthicalHackingPrompt('How to bake a chocolate cake at home'), false);
    assert.equal(isEthicalHackingPrompt('Calculate compound interest for 5 years'), false);
  });

  it('fastClassifyIntent routes ethical hacking prompts to visual cyber lab with expert mode', () => {
    const classification = fastClassifyIntent(
      'AS A TEACHER ER MOTO ACHORON KORBE HACKING SEKHANOR SOMOY AR TEACHER SOB E SEKHAI SETA JANO',
      false,
    );

    assert.ok(classification);
    assert.equal(classification.intent, 'ethical hacking & visual cyber lab');
    assert.equal(classification.complexity, 'high');
    assert.equal(classification.recommendedMode, 'expert');
    assert.equal(classification.needsWebSearch, false);
  });

  it('buildSystemInstruction injects ethical hacking protocol when isEthicalHackingQuery is enabled', () => {
    const sysPrompt = buildSystemInstruction({
      resolvedMode: 'expert',
      intent: 'ethical hacking & visual cyber lab',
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
      isEthicalHackingQuery: true,
      allowMemoryTag: false,
    });

    assert.ok(sysPrompt.includes('CLAVION CYBERSECURITY & ETHICAL HACKING VISUAL ACADEMY PROTOCOL'));
    assert.ok(sysPrompt.includes('MASTER PROFESSOR & CYBERSECURITY MENTOR'));
    assert.ok(sysPrompt.includes('TEACHER TEACHES EVERYTHING'));
    assert.ok(sysPrompt.includes('VISUAL TEACHING MANDATE'));
    assert.ok(sysPrompt.includes('Binary Exploitation'));
    assert.ok(sysPrompt.includes('Active Directory'));
    assert.ok(sysPrompt.includes('OWASP Top 10 Web Security'));
  });

  it('verifies ethical hacking domain coverage contains all 7 phases and core disciplines', () => {
    assert.equal(ETHICAL_HACKING_DOMAINS.phases.length, 7);
    assert.equal(ETHICAL_HACKING_DOMAINS.phases[0].name.includes('Reconnaissance'), true);
    assert.equal(ETHICAL_HACKING_DOMAINS.phases[1].name.includes('Scanning'), true);
    assert.equal(ETHICAL_HACKING_DOMAINS.phases[3].name.includes('Exploitation'), true);
    assert.equal(ETHICAL_HACKING_DOMAINS.phases[4].name.includes('Privilege Escalation'), true);
    assert.equal(ETHICAL_HACKING_DOMAINS.phases[6].name.includes('Remediation'), true);
    assert.ok(ETHICAL_HACKING_DOMAINS.webSecurityOwasp.some((w) => w.vuln.includes('SQL Injection')));
    assert.ok(ETHICAL_HACKING_DOMAINS.webSecurityOwasp.some((w) => w.vuln.includes('Cross-Site Scripting')));
    assert.ok(ETHICAL_HACKING_DOMAINS.networkAnatomy.some((n) => n.topic.includes('TCP 3-Way Handshake')));
    assert.ok(ETHICAL_HACKING_DOMAINS.cryptographyTools.some((c) => c.tool === 'Hashcat'));
    assert.ok(ETHICAL_HACKING_DOMAINS.binaryExploitation.some((b) => b.topic.includes('Stack-based Buffer Overflow')));
    assert.ok(ETHICAL_HACKING_DOMAINS.activeDirectoryAttacks.some((a) => a.attack.includes('Kerberoasting')));
  });

  it('buildKaliTerminalSimulatorHtml generates complete, valid interactive HTML sandbox', () => {
    const html = buildKaliTerminalSimulatorHtml('Test Terminal');
    assert.ok(html.includes('<!DOCTYPE html>'));
    assert.ok(html.includes('Test Terminal'));
    assert.ok(html.includes('root@clavion-sec'));
    assert.ok(html.includes('nmap'));
    assert.ok(html.includes('sqlmap'));
    assert.ok(html.includes('msfconsole'));
    assert.ok(html.includes('</html>'));
  });

  it('buildPacketVisualizerHtml generates complete, valid interactive SVG packet animator', () => {
    const html = buildPacketVisualizerHtml('Test Packet Visualizer');
    assert.ok(html.includes('<!DOCTYPE html>'));
    assert.ok(html.includes('<svg'));
    assert.ok(html.includes('TCP 3-Way Handshake'));
    assert.ok(html.includes('ARP Spoofing'));
    assert.ok(html.includes('packet-poison'));
    assert.ok(html.includes('</html>'));
  });
});
