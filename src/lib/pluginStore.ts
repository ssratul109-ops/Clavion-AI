import { ALL_CLAVION_PLUGINS, FREE_CLAVION_PLUGINS } from '../data/freePlugins';
import type { ClavionPluginDefinition } from '../types/clavion';

const PLUGINS_STORAGE_KEY = 'clavion_enabled_plugins_v1';
const COMPOSER_PLUGINS_STORAGE_KEY = 'clavion_composer_plugins_v1';
const MAX_COMPOSER_PLUGINS = 4;

export const PLUGINS_UPDATED_EVENT = 'clavion:plugins-updated';
export const COMPOSER_PLUGINS_UPDATED_EVENT = 'clavion:composer-plugins-updated';

function getDefaultEnabledIds(): string[] {
  return FREE_CLAVION_PLUGINS.filter((p) => p.isDefaultEnabled).map((p) => p.id);
}

export function loadEnabledPluginIds(): string[] {
  try {
    const raw = window.localStorage.getItem(PLUGINS_STORAGE_KEY);
    if (!raw) return getDefaultEnabledIds();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return getDefaultEnabledIds();
    const validIds = new Set(ALL_CLAVION_PLUGINS.map((p) => p.id));
    return parsed.filter((id): id is string => typeof id === 'string' && validIds.has(id));
  } catch {
    return getDefaultEnabledIds();
  }
}

export function saveEnabledPluginIds(ids: string[]): string[] {
  const validIds = new Set(ALL_CLAVION_PLUGINS.map((p) => p.id));
  const cleaned = Array.from(new Set(ids.filter((id) => validIds.has(id))));
  try {
    window.localStorage.setItem(PLUGINS_STORAGE_KEY, JSON.stringify(cleaned));
    window.dispatchEvent(new CustomEvent(PLUGINS_UPDATED_EVENT, { detail: cleaned }));
  } catch {
    // Ignore storage quota errors
  }

  // Keep pinned composer chips aligned with enabled plugins
  const currentPinned = loadComposerPluginIds();
  const enabledSet = new Set(cleaned);
  const filteredPinned = currentPinned.filter((id) => enabledSet.has(id));
  if (filteredPinned.length !== currentPinned.length) {
    saveComposerPluginIds(filteredPinned);
  }
  return cleaned;
}

export function loadComposerPluginIds(): string[] {
  try {
    const raw = window.localStorage.getItem(COMPOSER_PLUGINS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const validIds = new Set(ALL_CLAVION_PLUGINS.map((p) => p.id));
    return parsed
      .filter((id): id is string => typeof id === 'string' && validIds.has(id))
      .slice(0, MAX_COMPOSER_PLUGINS);
  } catch {
    return [];
  }
}

export function saveComposerPluginIds(ids: string[]): string[] {
  const validIds = new Set(ALL_CLAVION_PLUGINS.map((p) => p.id));
  const cleaned = Array.from(new Set(ids.filter((id) => validIds.has(id)))).slice(
    0,
    MAX_COMPOSER_PLUGINS,
  );
  try {
    window.localStorage.setItem(COMPOSER_PLUGINS_STORAGE_KEY, JSON.stringify(cleaned));
    window.dispatchEvent(new CustomEvent(COMPOSER_PLUGINS_UPDATED_EVENT, { detail: cleaned }));
  } catch {
    // Ignore storage quota errors
  }
  return cleaned;
}

export function pinPluginToComposer(pluginId: string): string[] {
  const enabled = loadEnabledPluginIds();
  if (!enabled.includes(pluginId)) {
    saveEnabledPluginIds([...enabled, pluginId]);
  }
  const current = loadComposerPluginIds().filter((id) => id !== pluginId);
  return saveComposerPluginIds([pluginId, ...current]);
}

export function unpinPluginFromComposer(pluginId: string): string[] {
  const current = loadComposerPluginIds();
  return saveComposerPluginIds(current.filter((id) => id !== pluginId));
}

export function toggleComposerPluginId(pluginId: string): string[] {
  const current = loadComposerPluginIds();
  if (current.includes(pluginId)) {
    return unpinPluginFromComposer(pluginId);
  }
  return pinPluginToComposer(pluginId);
}

export function togglePluginId(pluginId: string): string[] {
  const current = loadEnabledPluginIds();
  const exists = current.includes(pluginId);
  const next = exists ? current.filter((id) => id !== pluginId) : [...current, pluginId];
  return saveEnabledPluginIds(next);
}

export function enableAllFreePlugins(): string[] {
  const currentEco = loadEnabledPluginIds().filter((id) => id.startsWith('eco_'));
  return saveEnabledPluginIds([
    ...FREE_CLAVION_PLUGINS.map((p) => p.id),
    ...currentEco,
  ]);
}

export function enableAllPlugins(): string[] {
  return saveEnabledPluginIds(ALL_CLAVION_PLUGINS.map((p) => p.id));
}

export function resetDefaultFreePlugins(): string[] {
  saveComposerPluginIds([]);
  return saveEnabledPluginIds(getDefaultEnabledIds());
}

export function getActivePluginDirectives(enabledIds?: string[]): Array<{
  id: string;
  name: string;
  directive: string;
}> {
  const activeSet = new Set(enabledIds ?? loadEnabledPluginIds());
  const pinnedOrder = loadComposerPluginIds();
  const pinnedRank = new Map(pinnedOrder.map((id, idx) => [id, idx]));

  const active = ALL_CLAVION_PLUGINS.filter((p) => activeSet.has(p.id));
  // Prioritize plugins pinned in the chat Composer popup first, then other ecosystem plugins, then built-in defaults.
  active.sort((a, b) => {
    const aPin = pinnedRank.has(a.id) ? pinnedRank.get(a.id)! : 999;
    const bPin = pinnedRank.has(b.id) ? pinnedRank.get(b.id)! : 999;
    if (aPin !== bPin) return aPin - bPin;

    const aPriority = a.sourceGroup === 'ecosystem' ? 0 : a.isDefaultEnabled ? 2 : 1;
    const bPriority = b.sourceGroup === 'ecosystem' ? 0 : b.isDefaultEnabled ? 2 : 1;
    return aPriority - bPriority;
  });
  return active.map((p) => ({
    id: p.id,
    name: p.name,
    directive: p.directive,
  }));
}

export function getPluginById(id: string): ClavionPluginDefinition | undefined {
  return ALL_CLAVION_PLUGINS.find((p) => p.id === id);
}
