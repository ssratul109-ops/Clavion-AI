/**
 * Clavion AI — Level 4 Universal Command Registry & Global Mode Visual System.
 *
 * SINGLE SOURCE OF TRUTH shared across backend orchestration, validation,
 * autocomplete, live composer token highlighting, active-mode indicators,
 * and chat transcript rendering.
 *
 * Set globalModeVisualSystem = true by default so every registered command
 * automatically inherits its visual identity with zero per-mode UI setup.
 */

export const COMMAND_REGISTRY_VERSION = '4.0.0';
export const DEFAULT_GLOBAL_MODE_VISUAL_SYSTEM = true;

export type CommandCategory =
  | 'personality'
  | 'analytical'
  | 'research'
  | 'execution'
  | 'council'
  | 'cognitive'
  | 'godmode'
  | 'system';

export type CommandActivationBehavior =
  | 'persistent'
  | 'overlay'
  | 'one_shot'
  | 'reset'
  | 'global_ui';

export type CommandPersistenceType = 'conversation' | 'session' | 'none';

export interface CommandConflictRules {
  stacksWithGodmode: boolean;
  clearsOnNormal: boolean;
  mutuallyExclusiveWith?: string[];
}

export interface CommandMetadata {
  command_id: string;
  command_name: string;
  aliases: string[];
  label: string;
  category: CommandCategory;
  description: string;
  accent_color: string;
  light_theme_color: string;
  dark_theme_color: string;
  text_contrast: 'light' | 'dark';
  icon: string;
  activation_behavior: CommandActivationBehavior;
  persistence_type: CommandPersistenceType;
  conflict_rules: CommandConflictRules;
  enabled: boolean;
  display_order: number;
  domain?: string;
}

export interface CommandRegistryInput {
  command_id: string;
  command_name?: string;
  aliases?: string[];
  label: string;
  category: CommandCategory;
  description: string;
  accent_color?: string;
  light_theme_color?: string;
  dark_theme_color?: string;
  text_contrast?: 'light' | 'dark';
  icon?: string;
  activation_behavior?: CommandActivationBehavior;
  persistence_type?: CommandPersistenceType;
  conflict_rules?: Partial<CommandConflictRules>;
  enabled?: boolean;
  display_order?: number;
  domain?: string;
}

export const CATEGORY_DEFAULT_COLORS: Record<
  CommandCategory,
  { accent: string; light: string; dark: string; icon: string }
> = {
  personality: { accent: '#EC4899', light: '#BE185D', dark: '#F472B6', icon: 'sparkles' },
  analytical: { accent: '#7C3AED', light: '#6D28D9', dark: '#A78BFA', icon: 'brain' },
  research: { accent: '#10B981', light: '#047857', dark: '#34D399', icon: 'search' },
  execution: { accent: '#06B6D4', light: '#0E7490', dark: '#22D3EE', icon: 'zap' },
  council: { accent: '#6366F1', light: '#4338CA', dark: '#818CF8', icon: 'users' },
  cognitive: { accent: '#8B5CF6', light: '#6D28D9', dark: '#C4B5FD', icon: 'cpu' },
  godmode: { accent: '#A855F7', light: '#7E22CE', dark: '#D8B4FE', icon: 'crown' },
  system: { accent: '#64748B', light: '#334155', dark: '#CBD5E1', icon: 'sliders' },
};

const CORE_COMMANDS: CommandRegistryInput[] = [
  // === GODMODE ===
  {
    command_id: 'godmode',
    aliases: ['/gm'],
    label: 'GODMODE',
    category: 'godmode',
    description: 'Persistent 10-stage reasoning engine (active until /normal)',
    accent_color: '#A855F7',
    light_theme_color: '#7E22CE',
    dark_theme_color: '#D8B4FE',
    text_contrast: 'light',
    icon: 'crown',
    activation_behavior: 'persistent',
    persistence_type: 'conversation',
    display_order: 1,
  },
  // === CORE PERSONALITY & MODES (Section 55 Semantic Palette) ===
  {
    command_id: 'friend',
    label: 'Friend',
    category: 'personality',
    description: 'Warm, genuine, humorous, honest friend',
    accent_color: '#EC4899',
    light_theme_color: '#BE185D',
    dark_theme_color: '#F472B6',
    icon: 'heart',
    display_order: 10,
  },
  {
    command_id: 'teacher',
    aliases: ['/teach'],
    label: 'Teacher',
    category: 'personality',
    description: 'Step-by-step educator with vertical khata math & checks',
    accent_color: '#3B82F6',
    light_theme_color: '#1D4ED8',
    dark_theme_color: '#60A5FA',
    icon: 'book',
    display_order: 11,
  },
  {
    command_id: 'mentor',
    label: 'Mentor',
    category: 'personality',
    description: 'Long-term growth, discipline & career guidance',
    accent_color: '#14B8A6',
    light_theme_color: '#0F766E',
    dark_theme_color: '#2DD4BF',
    icon: 'compass',
    display_order: 12,
  },
  {
    command_id: 'assistant',
    label: 'Assistant',
    category: 'execution',
    description: 'Task organization, schedules & practical workflows',
    accent_color: '#06B6D4',
    light_theme_color: '#0E7490',
    dark_theme_color: '#22D3EE',
    icon: 'check-square',
    display_order: 13,
  },
  {
    command_id: 'opponent',
    label: 'Opponent',
    category: 'analytical',
    description: 'Challenge weak arguments with strong counterarguments',
    accent_color: '#F97316',
    light_theme_color: '#C2410C',
    dark_theme_color: '#FB923C',
    icon: 'shield',
    display_order: 14,
  },
  {
    command_id: 'critic',
    label: 'Critic',
    category: 'analytical',
    description: 'Expose mistakes, contradictions & weak reasoning',
    accent_color: '#EF4444',
    light_theme_color: '#B91C1C',
    dark_theme_color: '#F87171',
    icon: 'alert-circle',
    display_order: 15,
  },
  {
    command_id: 'expert',
    label: 'Expert',
    category: 'execution',
    description: 'Domain-specific standards, security & edge cases',
    accent_color: '#6366F1',
    light_theme_color: '#4338CA',
    dark_theme_color: '#818CF8',
    icon: 'award',
    display_order: 16,
  },
  {
    command_id: 'strategist',
    label: 'Strategist',
    category: 'analytical',
    description: 'Opportunities, risks, trade-offs & long-term strategy',
    accent_color: '#9333EA',
    light_theme_color: '#7E22CE',
    dark_theme_color: '#C084FC',
    icon: 'target',
    display_order: 17,
  },
  {
    command_id: 'motivator',
    label: 'Motivator',
    category: 'personality',
    description: 'Grounded discipline & action without fake positivity',
    accent_color: '#22C55E',
    light_theme_color: '#15803D',
    dark_theme_color: '#4ADE80',
    icon: 'flame',
    display_order: 18,
  },
  {
    command_id: 'debate',
    label: 'Debate',
    category: 'analytical',
    description: 'Structured intellectual debate separating facts & views',
    accent_color: '#F59E0B',
    light_theme_color: '#B45309',
    dark_theme_color: '#FBBF24',
    icon: 'scale',
    display_order: 19,
  },
  {
    command_id: 'factcheck',
    aliases: ['/fc'],
    label: 'Fact Check',
    category: 'research',
    description: 'Classify claims: Verified, Misleading, False, or Unverified',
    accent_color: '#10B981',
    light_theme_color: '#047857',
    dark_theme_color: '#34D399',
    icon: 'check-circle',
    display_order: 20,
  },
  {
    command_id: 'brainstorm',
    label: 'Brainstorm',
    category: 'personality',
    description: 'Original creative ideas evaluated for feasibility',
    accent_color: '#8B5CF6',
    light_theme_color: '#6D28D9',
    dark_theme_color: '#A78BFA',
    icon: 'lightbulb',
    display_order: 21,
  },
  {
    command_id: 'research',
    label: 'Research',
    category: 'research',
    description: 'Evidence-based research from authoritative sources',
    accent_color: '#16A34A',
    light_theme_color: '#15803D',
    dark_theme_color: '#4ADE80',
    icon: 'globe',
    display_order: 22,
  },
  {
    command_id: 'roast',
    aliases: ['/roastme'],
    label: 'Roast',
    category: 'personality',
    description: 'Playful, sharp, non-harmful roasting with real insight',
    accent_color: '#F04438',
    light_theme_color: '#B42318',
    dark_theme_color: '#FDA29B',
    icon: 'zap',
    display_order: 23,
  },
  {
    command_id: 'simplify',
    aliases: ['/simple'],
    label: 'Simplify',
    category: 'personality',
    description: 'Plain everyday language & analogies without losing accuracy',
    accent_color: '#0EA5E9',
    light_theme_color: '#0369A1',
    dark_theme_color: '#38BDF8',
    icon: 'feather',
    display_order: 24,
  },
  {
    command_id: 'deepthink',
    aliases: ['/dt'],
    label: 'Deep Think',
    category: 'analytical',
    description: 'Multi-angle analysis, dependencies & second-order effects',
    accent_color: '#7C3AED',
    light_theme_color: '#5B21B6',
    dark_theme_color: '#C4B5FD',
    icon: 'layers',
    display_order: 25,
  },
  {
    command_id: 'review',
    label: 'Review',
    category: 'execution',
    description: 'Evaluate work against clear criteria with concrete fixes',
    accent_color: '#64748B',
    light_theme_color: '#334155',
    dark_theme_color: '#CBD5E1',
    icon: 'clipboard',
    display_order: 26,
  },
  {
    command_id: 'decision',
    label: 'Decision',
    category: 'analytical',
    description: 'Compare options, costs, risks, opportunity cost & verdict',
    accent_color: '#EAB308',
    light_theme_color: '#A16207',
    dark_theme_color: '#FACC15',
    icon: 'git-branch',
    display_order: 27,
  },
  {
    command_id: 'plan',
    label: 'Plan',
    category: 'execution',
    description: 'Phased, prioritized action plan with milestones & risks',
    accent_color: '#2DD4BF',
    light_theme_color: '#0F766E',
    dark_theme_color: '#5EEAD4',
    icon: 'list',
    display_order: 28,
  },
  {
    command_id: 'truth',
    label: 'Truth',
    category: 'analytical',
    description: 'Direct, evidence-based honest assessment',
    accent_color: '#94A3B8',
    light_theme_color: '#0F172A',
    dark_theme_color: '#F8FAFC',
    icon: 'eye',
    display_order: 29,
  },
  {
    command_id: 'unfiltered',
    aliases: ['/direct'],
    label: 'Direct',
    category: 'personality',
    description: 'Candid, straightforward feedback with zero flattery',
    accent_color: '#EA580C',
    light_theme_color: '#C2410C',
    dark_theme_color: '#FB923C',
    icon: 'terminal',
    display_order: 30,
  },
  // === AI COUNCIL (inline single-chat) ===
  {
    command_id: 'council',
    label: 'AI Council',
    category: 'council',
    description: '6-perspective council inline (Expert, Critic, Opponent, Strategist, Ethics, Researcher)',
    accent_color: '#6366F1',
    light_theme_color: '#4338CA',
    dark_theme_color: '#A5B4FC',
    icon: 'users',
    display_order: 40,
  },
  // === COGNITIVE ENGINES (20) ===
  { command_id: 'metacognition', label: 'Metacognition', category: 'cognitive', description: 'Examine reasoning quality, assumptions & limitations', display_order: 60 },
  { command_id: 'redteam', label: 'Red Team', category: 'cognitive', description: 'Attack-test a plan, system, or argument & rebuild stronger', accent_color: '#E11D48', light_theme_color: '#BE123C', dark_theme_color: '#FB7185', display_order: 61 },
  { command_id: 'firstprinciples', aliases: ['/fp'], label: 'First Principles', category: 'cognitive', description: 'Reconstruct solutions from fundamental verified truths', display_order: 62 },
  { command_id: 'simulation', label: 'Simulation', category: 'cognitive', description: 'Best, expected, worst & unexpected hypothetical scenarios', display_order: 63 },
  { command_id: 'blindspot', label: 'Blind Spot', category: 'cognitive', description: 'Uncover overlooked risks, biases & hidden assumptions', display_order: 64 },
  { command_id: 'rootcause', label: 'Root Cause', category: 'cognitive', description: 'Five Whys & dependency analysis beyond symptoms', display_order: 65 },
  { command_id: 'crosscheck', label: 'Cross Check', category: 'research', description: 'Verify conclusions using independent methods/sources', display_order: 66 },
  { command_id: 'socratic', label: 'Socratic', category: 'personality', description: 'Deepen understanding through guided questions', accent_color: '#3B82F6', light_theme_color: '#1D4ED8', dark_theme_color: '#93C5FD', display_order: 67 },
  { command_id: 'pre-mortem', label: 'Pre-Mortem', category: 'cognitive', description: 'Assume failure first & design preventive safeguards', display_order: 68 },
  { command_id: 'post-mortem', label: 'Post-Mortem', category: 'cognitive', description: 'Compare expected vs actual outcomes & extract lessons', display_order: 69 },
  { command_id: 'calibrate', label: 'Calibrate', category: 'research', description: 'Match qualitative confidence strictly to evidence', display_order: 70 },
  { command_id: 'decision-memory', label: 'Decision Memory', category: 'execution', description: 'Track decisions, assumptions, outcomes & lessons', display_order: 71 },
  { command_id: 'knowledgegraph', label: 'Knowledge Graph', category: 'cognitive', description: 'Map connected concepts across disciplines', display_order: 72 },
  { command_id: 'evolution', label: 'Evolution', category: 'cognitive', description: 'Draft → critique → improve → validate iteratively', display_order: 73 },
  { command_id: 'autopilot', label: 'Autopilot', category: 'execution', description: 'Plan & execute multi-step authorized workflows inline', display_order: 74 },
  { command_id: 'independent', label: 'Independent', category: 'analytical', description: 'Independent judgment immune to pressure or bias', display_order: 75 },
  { command_id: 'ethics', label: 'Ethics', category: 'analytical', description: 'Evaluate fairness, harm, privacy, consent & legality', accent_color: '#0D9488', light_theme_color: '#0F766E', dark_theme_color: '#5EEAD4', display_order: 76 },
  { command_id: 'adapt', label: 'Adapt', category: 'personality', description: 'Adapt communication & depth to your demonstrated level', display_order: 77 },
  { command_id: 'whatif', label: 'What-If', category: 'cognitive', description: 'Compare hypothetical alternatives & ripple effects', display_order: 78 },
  { command_id: 'autopsy', label: 'Autopsy', category: 'cognitive', description: 'Forensic failure analysis & preventive engineering fixes', accent_color: '#DC2626', light_theme_color: '#991B1B', dark_theme_color: '#FCA5A5', display_order: 79 },
  // === SYSTEM CONTROLS ===
  {
    command_id: 'modeui',
    label: 'Mode Visual System',
    category: 'system',
    description: 'Global command colors: /modeui on | off | preview | reset',
    accent_color: '#8B5CF6',
    light_theme_color: '#6D28D9',
    dark_theme_color: '#C4B5FD',
    icon: 'palette',
    activation_behavior: 'global_ui',
    persistence_type: 'session',
    conflict_rules: { stacksWithGodmode: true, clearsOnNormal: false },
    display_order: 98,
  },
  {
    command_id: 'normal',
    aliases: ['/resetmode'],
    label: 'Normal Mode',
    category: 'system',
    description: 'Disable GODMODE & all persistent overrides, keep chat history',
    accent_color: '#64748B',
    light_theme_color: '#334155',
    dark_theme_color: '#CBD5E1',
    icon: 'rotate-ccw',
    activation_behavior: 'reset',
    persistence_type: 'none',
    conflict_rules: { stacksWithGodmode: false, clearsOnNormal: true },
    display_order: 99,
  },
];

export const COUNCIL_DOMAINS = [
  'business',
  'code',
  'security',
  'science',
  'education',
  'career',
  'life',
  'technology',
  'design',
  'finance',
] as const;

export type CouncilDomain = (typeof COUNCIL_DOMAINS)[number];

const registryMap = new Map<string, CommandMetadata>();
const aliasMap = new Map<string, string>();
let sortedTokenListCache: string[] | null = null;

function buildMetadata(input: CommandRegistryInput, fallbackOrder: number): CommandMetadata {
  const cat = CATEGORY_DEFAULT_COLORS[input.category];
  const id = input.command_id.toLowerCase().replace(/^\//, '');
  const commandName = input.command_name || `/${id}`;
  const aliases = (input.aliases || []).map((a) => (a.startsWith('/') ? a.toLowerCase() : `/${a.toLowerCase()}`));

  const defaultActivation: CommandActivationBehavior =
    id === 'godmode'
      ? 'persistent'
      : id === 'normal'
        ? 'reset'
        : id === 'modeui'
          ? 'global_ui'
          : 'overlay';

  return {
    command_id: id,
    command_name: commandName,
    aliases,
    label: input.label,
    category: input.category,
    description: input.description,
    accent_color: input.accent_color || cat.accent,
    light_theme_color: input.light_theme_color || cat.light,
    dark_theme_color: input.dark_theme_color || cat.dark,
    text_contrast: input.text_contrast || 'light',
    icon: input.icon || cat.icon,
    activation_behavior: input.activation_behavior || defaultActivation,
    persistence_type: input.persistence_type || 'conversation',
    conflict_rules: {
      stacksWithGodmode: input.conflict_rules?.stacksWithGodmode ?? id !== 'normal',
      clearsOnNormal: input.conflict_rules?.clearsOnNormal ?? id !== 'modeui',
      ...(input.conflict_rules?.mutuallyExclusiveWith
        ? { mutuallyExclusiveWith: input.conflict_rules.mutuallyExclusiveWith }
        : {}),
    },
    enabled: input.enabled ?? true,
    display_order: input.display_order ?? fallbackOrder,
    ...(input.domain ? { domain: input.domain } : {}),
  };
}

/**
 * Registers or updates a command in the centralized registry.
 * Automatically propagates to parsing, composer highlighting, autocomplete,
 * active-mode indicator, and chat transcript rendering.
 */
export function registerCommand(input: CommandRegistryInput): CommandMetadata {
  const meta = buildMetadata(input, registryMap.size + 100);
  const existing = registryMap.get(meta.command_id);
  if (existing) {
    for (const oldAlias of existing.aliases) {
      aliasMap.delete(oldAlias.replace(/^\//, ''));
    }
  }
  registryMap.set(meta.command_id, meta);
  for (const alias of meta.aliases) {
    aliasMap.set(alias.replace(/^\//, ''), meta.command_id);
  }
  sortedTokenListCache = null;
  return meta;
}

// Seed all core commands once on module load
for (let i = 0; i < CORE_COMMANDS.length; i += 1) {
  registerCommand(CORE_COMMANDS[i]);
}

export function getCommandRegistrySnapshot(): CommandMetadata[] {
  return Array.from(registryMap.values()).sort((a, b) => a.display_order - b.display_order);
}

export function getEnabledCommands(): CommandMetadata[] {
  return getCommandRegistrySnapshot().filter((c) => c.enabled);
}

export function getCommandMetadata(rawIdOrAlias: string): CommandMetadata | undefined {
  const clean = rawIdOrAlias.trim().toLowerCase().replace(/^\//, '');
  if (!clean) return undefined;
  const direct = registryMap.get(clean);
  if (direct && direct.enabled) return direct;
  const resolved = aliasMap.get(clean);
  if (resolved) {
    const target = registryMap.get(resolved);
    if (target && target.enabled) return target;
  }
  return undefined;
}

export function isKnownCommand(rawIdOrAlias: string): boolean {
  return Boolean(getCommandMetadata(rawIdOrAlias));
}

function getCommandRegex(): RegExp {
  if (!sortedTokenListCache) {
    const tokens = new Set<string>();
    for (const meta of registryMap.values()) {
      if (!meta.enabled) continue;
      tokens.add(meta.command_id);
      for (const alias of meta.aliases) {
        tokens.add(alias.replace(/^\//, ''));
      }
    }
    sortedTokenListCache = Array.from(tokens).sort((a, b) => b.length - a.length);
  }
  const escaped = sortedTokenListCache.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  // Never match inside URLs, file paths, or word characters
  return new RegExp(`(?<![a-zA-Z0-9._:/-])\\/(${escaped.join('|')})(?=$|[\\s:,.;!?])`, 'gi');
}

export interface HighlightSegment {
  type: 'text' | 'command';
  value: string;
  meta?: CommandMetadata;
}

/**
 * Splits a message into plain text and valid registered command tokens for highlighting.
 * Strictly ignores fenced code blocks, inline code spans, quoted strings, URLs, and file paths.
 */
export function tokenizeMessageForHighlight(text: string): HighlightSegment[] {
  if (!text || !text.includes('/')) {
    return [{ type: 'text', value: text }];
  }

  const protectedParts = text.split(/(```[\s\S]*?```|`[^`\n]+`|"[^"\n]*"|“[^”\n]*”)/g);
  const segments: HighlightSegment[] = [];
  const cmdRe = getCommandRegex();

  for (let p = 0; p < protectedParts.length; p += 1) {
    const part = protectedParts[p];
    if (!part) continue;
    // Odd indices are code blocks / inline code / quoted prose — leave completely unhighlighted
    if (p % 2 === 1) {
      segments.push({ type: 'text', value: part });
      continue;
    }

    let lastIdx = 0;
    cmdRe.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = cmdRe.exec(part)) !== null) {
      const tokenStr = match[0];
      const tokenId = match[1].toLowerCase();
      const meta = getCommandMetadata(tokenId);
      if (!meta) continue;

      let endIdx = match.index + tokenStr.length;
      // Also highlight optional council domain token e.g. "/council business"
      if (meta.command_id === 'council') {
        const after = part.slice(endIdx);
        const domMatch = /^(\s+)(business|code|security|science|education|career|life|technology|design|finance)(?=$|[\s:,.;!?])/i.exec(after);
        if (domMatch) {
          endIdx += domMatch[0].length;
        }
      }

      if (match.index > lastIdx) {
        segments.push({ type: 'text', value: part.slice(lastIdx, match.index) });
      }
      segments.push({
        type: 'command',
        value: part.slice(match.index, endIdx),
        meta,
      });
      lastIdx = endIdx;
      cmdRe.lastIndex = endIdx;
    }
    if (lastIdx < part.length) {
      segments.push({ type: 'text', value: part.slice(lastIdx) });
    }
  }

  return segments.length > 0 ? segments : [{ type: 'text', value: text }];
}

export function isModeVisualColor(hex: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(hex);
}

/**
 * Returns the WCAG-appropriate color variant for dark or light theme.
 */
export function getAdaptiveCommandColor(meta: CommandMetadata, isDark = true): string {
  return isDark ? meta.dark_theme_color || meta.accent_color : meta.light_theme_color || meta.accent_color;
}

/**
 * Helper to derive accessible rgba tint background from a registry hex.
 */
export function hexToSoftTint(hex: string, alpha = 0.16): string {
  if (!isModeVisualColor(hex)) return `rgba(139, 92, 246, ${alpha})`;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export type ModeUiAction = 'on' | 'off' | 'preview' | 'reset';

export function parseModeUiCommand(text: string): ModeUiAction | null {
  if (!text) return null;
  const match = /^\s*\/modeui(?:\s+(on|off|preview|status|reset))?\s*$/i.exec(text);
  if (!match) return null;
  const action = (match[1] || 'preview').toLowerCase();
  if (action === 'status') return 'preview';
  if (action === 'on' || action === 'off' || action === 'preview' || action === 'reset') {
    return action;
  }
  return null;
}

/**
 * Detects invalid arguments passed to /modeui (e.g. "/modeui bogus") so the UI gives
 * clear inline help instead of wasting an LLM round-trip.
 */
export function detectInvalidModeUiSubcommand(text: string): string | null {
  if (!text) return null;
  const match = /^\s*\/modeui\s+([^\s]+)\s*$/i.exec(text);
  if (!match) return null;
  const arg = match[1].toLowerCase();
  if (arg === 'on' || arg === 'off' || arg === 'preview' || arg === 'status' || arg === 'reset') {
    return null;
  }
  return arg;
}

/**
 * Extracts a live trailing slash query so stacked commands (e.g. "/godmode /re")
 * trigger inline autocomplete without losing earlier typed commands.
 */
export interface TrailingSlashQuery {
  prefix: string;
  query: string;
}

export function findTrailingSlashQuery(text: string): TrailingSlashQuery | null {
  if (!text || !text.includes('/')) return null;
  const match = /^([\s\S]*?(?:^|\s))(\/(?:(?:council|modeui)(?:\s+[a-z]*)?|[a-z0-9_-]*))$/i.exec(text);
  if (!match) return null;
  // Avoid triggering inside fenced code blocks or URLs (match already anchors ^|\s before /)
  const prefix = match[1] || '';
  const fenceCount = (prefix.match(/```/g) || []).length;
  if (fenceCount % 2 === 1) return null;
  return { prefix, query: match[2] };
}

/**
 * Detects if a message starts with an unknown single-segment slash command (e.g. "/unknowncmd")
 * while ignoring real file paths (/usr/bin, /etc/hosts), URLs, and known built-in UI tool commands.
 */
const BUILTIN_UI_COMMANDS = new Set([
  'factory',
  'frontier',
  'audit',
  'webapp',
  '3d',
  'deep',
  'python',
  'write',
  'youtube',
  'video',
  'plugins',
  'tts',
  'bangla',
  'hack',
  'cyber',
  'proof',
  'verify',
  'compare',
  'eli5',
  'summarize',
  'intellect',
]);

export function detectInvalidLeadingCommand(text: string): string | null {
  if (!text) return null;
  const match = /^\s*\/([a-zA-Z][a-zA-Z0-9_-]*)(?=$|[\s:,.;!?])/.exec(text);
  if (!match) return null;
  const candidate = match[1].toLowerCase();
  // Do not treat POSIX paths like "/home/user" or "/api/foo" as invalid commands
  const charAfter = text.trimStart()[match[0].length];
  if (charAfter === '/') return null;
  if (BUILTIN_UI_COMMANDS.has(candidate)) return null;
  if (isKnownCommand(candidate)) return null;
  return `/${candidate}`;
}

export function buildModeUiPreviewMarkdown(globalVisualEnabled: boolean): string {
  const cmds = getEnabledCommands().filter((c) => c.command_id !== 'normal');
  const rows = cmds.map(
    (c) =>
      `| \`${c.command_name}\` | ${c.category} | \`${c.accent_color}\` | ${c.activation_behavior} | ${c.description} |`,
  );
  return [
    `### Universal Command Visual System (v${COMMAND_REGISTRY_VERSION})`,
    `Global highlighting is currently **${globalVisualEnabled ? 'ON' : 'OFF'}**. Use \`/modeui on\`, \`/modeui off\`, or \`/modeui reset\` anytime without affecting your active mode or chat history.`,
    '',
    '| Command | Category | Color | Behavior | Purpose |',
    '| :--- | :--- | :--- | :--- | :--- |',
    ...rows,
    '',
    '**Example combinations:** `/godmode /research analyze this` · `/roast review my idea` · `/council security check JWT flow`',
  ].join('\n');
}
