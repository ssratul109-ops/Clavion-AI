import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MASTER_SKILL_DOMAINS,
  MASTER_SKILLS,
  MASTER_SKILL_STATS,
  buildMasterSkillsSystemAddendum,
  getMasterDomainById,
  getMasterSkillById,
  isMasterSkillsInquiry,
  searchMasterSkills,
  selectRelevantMasterSkills,
} from '../shared/masterSkills.ts';
import { buildSystemInstruction } from '../server/ai/engine.ts';

describe('Clavion 500 Master Skills Registry & Intelligence Integration', () => {
  it('defines exact 20 flagship domains with 25 distinct skills each totaling 500 unique master skills', () => {
    assert.equal(MASTER_SKILL_DOMAINS.length, 20);
    assert.equal(MASTER_SKILLS.length, 500);
    assert.equal(MASTER_SKILL_STATS.totalDomains, 20);
    assert.equal(MASTER_SKILL_STATS.skillsPerDomain, 25);
    assert.equal(MASTER_SKILL_STATS.totalSkills, 500);

    const seenIds = new Set<string>();
    const seenNames = new Set<string>();
    const countByDomain = new Map<string, number>();

    for (let i = 0; i < MASTER_SKILLS.length; i++) {
      const skill = MASTER_SKILLS[i];
      assert.equal(skill.index, i + 1);
      assert.ok(skill.id.length >= 4, `Skill id too short: ${skill.id}`);
      assert.ok(skill.name.length >= 5, `Skill name too short: ${skill.name}`);
      assert.ok(skill.summary.length >= 15, `Summary too short: ${skill.id}`);
      assert.ok(skill.workflowDirective.length >= 20, `Directive too short: ${skill.id}`);
      assert.ok(skill.deliverableFormat.length >= 8, `Deliverable too short: ${skill.id}`);
      assert.ok(skill.promptTemplate.includes(skill.name));
      assert.ok(skill.keywords.length >= 3, `Keywords missing for ${skill.id}`);
      assert.ok(getMasterDomainById(skill.domainId), `Unknown domain ${skill.domainId}`);
      assert.equal(getMasterSkillById(skill.id)?.name, skill.name);

      assert.equal(seenIds.has(skill.id), false, `Duplicate skill id: ${skill.id}`);
      assert.equal(seenNames.has(skill.name), false, `Duplicate skill name: ${skill.name}`);
      seenIds.add(skill.id);
      seenNames.add(skill.name);
      countByDomain.set(skill.domainId, (countByDomain.get(skill.domainId) || 0) + 1);
    }

    for (const domain of MASTER_SKILL_DOMAINS) {
      assert.equal(
        countByDomain.get(domain.id),
        25,
        `Domain ${domain.id} should contain exactly 25 skills`,
      );
    }
  });

  it('retrieves relevant master skills across English, Bengali, and Banglish prompts', () => {
    const reactMatches = selectRelevantMasterSkills('Build an accessible React Tailwind dashboard', [], 5);
    assert.ok(reactMatches.length >= 2);
    assert.ok(
      reactMatches.some((s) => s.domainId === 'frontend-ui'),
      'Expected frontend-ui domain match for React dashboard prompt',
    );

    const securityMatches = selectRelevantMasterSkills('Audit OWASP SQL injection and XSS vulnerabilities', [], 5);
    assert.ok(securityMatches.some((s) => s.domainId === 'cybersecurity-appsec'));

    const banglaMathMatches = selectRelevantMasterSkills('এই ক্যালকুলাস ও বীজগণিতের অংকটি খাতা স্টাইলে সমাধান করে দাও', [], 5);
    assert.ok(banglaMathMatches.some((s) => s.domainId === 'math-physics-science'));

    const banglishYtMatches = selectRelevantMasterSkills('amar youtube video er jonno high ctr script ar thumbnail idea daw', [], 5);
    assert.ok(banglishYtMatches.some((s) => s.domainId === 'youtube-video-audio'));

    const greetingMatches = selectRelevantMasterSkills('hi', [], 5);
    assert.equal(greetingMatches.length, 0);
  });

  it('detects 500 master skills inquiries and builds searchable results across domains', () => {
    assert.equal(isMasterSkillsInquiry('500 ta master level skill add koro'), true);
    assert.equal(isMasterSkillsInquiry('Show me all 500 master skills you have'), true);
    assert.equal(isMasterSkillsInquiry('তোমার ৫০০ স্কিল কী কী?'), true);
    assert.equal(isMasterSkillsInquiry('Solve x^2 = 9'), false);

    assert.equal(searchMasterSkills('', 'cybersecurity-appsec').length, 25);
    assert.equal(searchMasterSkills('', 'all').length, 500);
    const pgMatches = searchMasterSkills('postgresql');
    assert.ok(pgMatches.some((s) => s.id === 'db_postgres_tuning'));
  });

  it('injects matched master skills into buildSystemInstruction while preserving non-search safety', () => {
    const addendum = buildMasterSkillsSystemAddendum('Show all 500 master skills and build Postgres SQL', {
      includeOverview: true,
      limit: 5,
    });
    assert.match(addendum, /500 Master Skills Matrix/);
    assert.match(addendum, /Matched Master Skills for This Turn/);

    const sysPrompt = buildSystemInstruction({
      resolvedMode: 'deep_think',
      intent: 'architecture',
      complexity: 'high',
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
      promptText: 'Optimize PostgreSQL query with EXPLAIN ANALYZE and Redis caching',
    });

    assert.match(sysPrompt, /Matched Master Skills for This Turn/);
    assert.match(sysPrompt, /PostgreSQL/i);
    assert.equal(sysPrompt.includes('search_web_sources'), false);
  });
});
