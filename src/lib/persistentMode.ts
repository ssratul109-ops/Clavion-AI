/**
 * Shared single-source-of-truth for Clavion AI persistent slash-command state.
 * Powered directly by commandRegistry.ts so every current and future registered
 * command (including aliases) automatically works everywhere.
 *
 * Rules:
 * - /godmode enables persistent `godmodeActive = true`.
 * - Subsequent messages and role/cognitive commands add a perspective WITHOUT disabling GODMODE.
 * - /normal clears BOTH `godmodeActive` and any persistent role override.
 * - /modeui controls global visual styling WITHOUT affecting active AI modes.
 * - Code blocks, inline code, quoted prose, URLs, and file paths never trigger commands.
 */

import {
  COMMAND_REGISTRY_VERSION,
  COUNCIL_DOMAINS,
  DEFAULT_GLOBAL_MODE_VISUAL_SYSTEM,
  getCommandMetadata,
  parseModeUiCommand,
  tokenizeMessageForHighlight,
  type CouncilDomain,
} from './commandRegistry.ts';

export { COUNCIL_DOMAINS, type CouncilDomain };

export type RoleCommandId =
  // Core Modes (23)
  | 'normal'
  | 'friend'
  | 'teacher'
  | 'mentor'
  | 'assistant'
  | 'opponent'
  | 'critic'
  | 'expert'
  | 'strategist'
  | 'motivator'
  | 'debate'
  | 'factcheck'
  | 'brainstorm'
  | 'research'
  | 'roast'
  | 'simplify'
  | 'deepthink'
  | 'godmode'
  | 'review'
  | 'decision'
  | 'plan'
  | 'truth'
  | 'unfiltered'
  // Advanced Cognitive Engines (20)
  | 'metacognition'
  | 'redteam'
  | 'firstprinciples'
  | 'simulation'
  | 'blindspot'
  | 'rootcause'
  | 'crosscheck'
  | 'socratic'
  | 'pre-mortem'
  | 'post-mortem'
  | 'calibrate'
  | 'decision-memory'
  | 'knowledgegraph'
  | 'evolution'
  | 'autopilot'
  | 'independent'
  | 'ethics'
  | 'adapt'
  | 'whatif'
  | 'autopsy'
  // AI Council (1 + optional domain)
  | 'council';

export const ROLE_COMMAND_IDS: readonly RoleCommandId[] = [
  'normal',
  'friend',
  'teacher',
  'mentor',
  'assistant',
  'opponent',
  'critic',
  'expert',
  'strategist',
  'motivator',
  'debate',
  'factcheck',
  'brainstorm',
  'research',
  'roast',
  'simplify',
  'deepthink',
  'godmode',
  'review',
  'decision',
  'plan',
  'truth',
  'unfiltered',
  'metacognition',
  'redteam',
  'firstprinciples',
  'simulation',
  'blindspot',
  'rootcause',
  'crosscheck',
  'socratic',
  'pre-mortem',
  'post-mortem',
  'calibrate',
  'decision-memory',
  'knowledgegraph',
  'evolution',
  'autopilot',
  'independent',
  'ethics',
  'adapt',
  'whatif',
  'autopsy',
  'council',
] as const;

export interface ParsedRoleCommand {
  role: RoleCommandId;
  domain?: CouncilDomain;
  rawToken: string;
}

export interface ActiveRoleState {
  godmodeActive: boolean;
  role: RoleCommandId;
  source: 'auto' | 'manual' | 'manual_sticky';
  domain?: CouncilDomain;
  commandOnly?: boolean;
  godmodeJustEnabled?: boolean;
  justReset?: boolean;
}

export interface PersistedModeSnapshot {
  godmodeActive: boolean;
  role: RoleCommandId;
  domain?: CouncilDomain;
}

export interface ModeSyncPayload {
  conversation_id?: string;
  global_visual_enabled: boolean;
  active_primary_mode: 'godmode' | 'normal';
  active_secondary_modes: string[];
  active_domain?: CouncilDomain;
  active_mode_color?: string;
  mode_persistence: 'conversation' | 'none';
  command_registry_version: string;
  last_successful_mode_change?: number;
  error?: string;
}

const ROLE_ID_SET = new Set<string>(ROLE_COMMAND_IDS);
const COUNCIL_DOMAIN_SET = new Set<string>(COUNCIL_DOMAINS);

export function parseAllRoleCommands(text: string): {
  commands: ParsedRoleCommand[];
  remainder: string;
} {
  if (!text || !text.includes('/')) return { commands: [], remainder: text ? text.trim() : '' };
  const segments = tokenizeMessageForHighlight(text);
  const commands: ParsedRoleCommand[] = [];
  const textParts: string[] = [];

  for (const seg of segments) {
    if (seg.type !== 'command' || !seg.meta) {
      textParts.push(seg.value);
      continue;
    }
    const id = seg.meta.command_id;
    // Ignore global UI toggle commands inside role state resolution
    if (id === 'modeui') continue;
    if (!ROLE_ID_SET.has(id)) {
      textParts.push(seg.value);
      continue;
    }

    let domain: CouncilDomain | undefined;
    if (id === 'council') {
      const parts = seg.value.trim().split(/\s+/);
      if (parts.length > 1) {
        const candidate = parts[1].toLowerCase();
        if (COUNCIL_DOMAIN_SET.has(candidate)) {
          domain = candidate as CouncilDomain;
        }
      }
    }

    commands.push({
      role: id as RoleCommandId,
      ...(domain ? { domain } : {}),
      rawToken: seg.value,
    });
  }

  const remainder = textParts
    .join('')
    .replace(/^[\s:,.;!?—-]+/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return { commands, remainder };
}

export function parseRoleCommand(text: string): {
  role: RoleCommandId;
  domain?: CouncilDomain;
  commandOnly: boolean;
} | null {
  const { commands, remainder } = parseAllRoleCommands(text);
  if (commands.length === 0) return null;
  const last = commands[commands.length - 1];
  return {
    role: last.role,
    ...(last.domain ? { domain: last.domain } : {}),
    commandOnly: remainder.length === 0,
  };
}

function applyCommandSequence(
  state: PersistedModeSnapshot,
  commands: ParsedRoleCommand[],
): {
  next: PersistedModeSnapshot;
  sawGodmode: boolean;
  sawNormal: boolean;
  sawOverlay: boolean;
} {
  let godmodeActive = state.godmodeActive;
  let role = state.role;
  let domain = state.domain;
  let sawGodmode = false;
  let sawNormal = false;
  let sawOverlay = false;

  for (const cmd of commands) {
    if (cmd.role === 'normal') {
      godmodeActive = false;
      role = 'normal';
      domain = undefined;
      sawNormal = true;
      sawGodmode = false;
      sawOverlay = false;
    } else if (cmd.role === 'godmode') {
      godmodeActive = true;
      sawGodmode = true;
    } else {
      role = cmd.role;
      domain = cmd.domain;
      sawOverlay = true;
    }
  }

  return {
    next: {
      godmodeActive,
      role,
      ...(role === 'council' && domain ? { domain } : {}),
    },
    sawGodmode,
    sawNormal,
    sawOverlay,
  };
}

/**
 * Derives the persistent mode state (and optional global visual toggle) from chronological history.
 */
export function deriveHistoryModeState(
  messages: Array<{ role: 'user' | 'assistant'; content: string }>,
): PersistedModeSnapshot {
  let state: PersistedModeSnapshot = { godmodeActive: false, role: 'normal' };
  for (const msg of messages) {
    if (msg.role !== 'user') continue;
    if (parseModeUiCommand(msg.content) !== null) continue;
    const { commands } = parseAllRoleCommands(msg.content);
    if (commands.length === 0) continue;
    state = applyCommandSequence(state, commands).next;
  }
  return state;
}

export function deriveGlobalVisualFromHistory(
  messages: Array<{ role: 'user' | 'assistant'; content: string }>,
  fallback = DEFAULT_GLOBAL_MODE_VISUAL_SYSTEM,
): boolean {
  let enabled = fallback;
  for (const msg of messages) {
    if (msg.role !== 'user') continue;
    const action = parseModeUiCommand(msg.content);
    if (action === 'on' || action === 'reset') enabled = true;
    else if (action === 'off') enabled = false;
  }
  return enabled;
}

export function resolvePersistentModeState(
  prompt: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }> = [],
): ActiveRoleState {
  const base = deriveHistoryModeState(history);
  if (parseModeUiCommand(prompt) !== null) {
    const hasSticky = base.godmodeActive || base.role !== 'normal';
    return {
      godmodeActive: base.godmodeActive,
      role: base.role,
      source: hasSticky ? 'manual_sticky' : 'auto',
      ...(base.role === 'council' && base.domain ? { domain: base.domain } : {}),
    };
  }

  const { commands, remainder } = parseAllRoleCommands(prompt);
  if (commands.length === 0) {
    const hasSticky = base.godmodeActive || base.role !== 'normal';
    return {
      godmodeActive: base.godmodeActive,
      role: base.role,
      source: hasSticky ? 'manual_sticky' : 'auto',
      ...(base.role === 'council' && base.domain ? { domain: base.domain } : {}),
    };
  }

  const applied = applyCommandSequence(base, commands);
  const commandOnly = remainder.length === 0;

  if (applied.sawNormal && !applied.sawGodmode && !applied.sawOverlay) {
    return {
      godmodeActive: false,
      role: 'normal',
      source: 'manual',
      commandOnly,
      justReset: true,
    };
  }

  return {
    godmodeActive: applied.next.godmodeActive,
    role: applied.next.role,
    source: 'manual',
    ...(applied.next.role === 'council' && applied.next.domain
      ? { domain: applied.next.domain }
      : {}),
    commandOnly,
    ...(applied.sawGodmode ? { godmodeJustEnabled: true } : {}),
  };
}

export function buildModeSyncPayload(params: {
  state: ActiveRoleState | PersistedModeSnapshot;
  globalVisualEnabled: boolean;
  conversationId?: string;
  changed?: boolean;
  error?: string;
}): ModeSyncPayload {
  const primary: 'godmode' | 'normal' = params.state.godmodeActive ? 'godmode' : 'normal';
  const secondary = params.state.role !== 'normal' ? [params.state.role] : [];
  const colorMeta = params.state.godmodeActive
    ? getCommandMetadata('godmode')
    : params.state.role !== 'normal'
      ? getCommandMetadata(params.state.role)
      : undefined;

  return {
    ...(params.conversationId ? { conversation_id: params.conversationId } : {}),
    global_visual_enabled: params.globalVisualEnabled,
    active_primary_mode: primary,
    active_secondary_modes: secondary,
    ...(params.state.role === 'council' && params.state.domain
      ? { active_domain: params.state.domain }
      : {}),
    ...(colorMeta ? { active_mode_color: colorMeta.accent_color } : {}),
    mode_persistence:
      params.state.godmodeActive || params.state.role !== 'normal' ? 'conversation' : 'none',
    command_registry_version: COMMAND_REGISTRY_VERSION,
    ...(params.changed ? { last_successful_mode_change: Date.now() } : {}),
    ...(params.error ? { error: params.error } : {}),
  };
}

export function formatActiveModeLabel(state: PersistedModeSnapshot): string {
  const parts: string[] = [];
  if (state.godmodeActive) parts.push('GODMODE');
  if (state.role !== 'normal') {
    const meta = getCommandMetadata(state.role);
    const base = meta?.label || state.role;
    if (state.role === 'council' && state.domain) {
      parts.push(`${base} (${state.domain.charAt(0).toUpperCase()}${state.domain.slice(1)})`);
    } else {
      parts.push(base);
    }
  }
  return parts.join(' · ');
}
