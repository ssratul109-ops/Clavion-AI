import { FREE_CLAVION_PLUGINS } from '../data/freePlugins';
import type { ClavionPluginDefinition } from '../types/clavion';

const PLUGINS_STORAGE_KEY = 'clavion_enabled_plugins_v1';

function getDefaultEnabledIds(): string[] {
  return FREE_CLAVION_PLUGINS.filter((p) => p.isDefaultEnabled).map((p) => p.id);
}

export function loadEnabledPluginIds(): string[] {
  try {
    const raw = window.localStorage.getItem(PLUGINS_STORAGE_KEY);
    if (!raw) return getDefaultEnabledIds();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return getDefaultEnabledIds();
    const validIds = new Set(FREE_CLAVION_PLUGINS.map((p) => p.id));
    return parsed.filter((id): id is string => typeof id === 'string' && validIds.has(id));
  } catch {
    return getDefaultEnabledIds();
  }
}

export function saveEnabledPluginIds(ids: string[]): string[] {
  const validIds = new Set(FREE_CLAVION_PLUGINS.map((p) => p.id));
  const cleaned = Array.from(new Set(ids.filter((id) => validIds.has(id))));
  try {
    window.localStorage.setItem(PLUGINS_STORAGE_KEY, JSON.stringify(cleaned));
    window.dispatchEvent(new CustomEvent('clavion:plugins-updated', { detail: cleaned }));
  } catch {
    // Ignore storage quota errors
  }
  return cleaned;
}

export function togglePluginId(pluginId: string): string[] {
  const current = loadEnabledPluginIds();
  const exists = current.includes(pluginId);
  const next = exists ? current.filter((id) => id !== pluginId) : [...current, pluginId];
  return saveEnabledPluginIds(next);
}

export function enableAllFreePlugins(): string[] {
  return saveEnabledPluginIds(FREE_CLAVION_PLUGINS.map((p) => p.id));
}

export function resetDefaultFreePlugins(): string[] {
  return saveEnabledPluginIds(getDefaultEnabledIds());
}

export function getActivePluginDirectives(enabledIds?: string[]): Array<{
  id: string;
  name: string;
  directive: string;
}> {
  const activeSet = new Set(enabledIds ?? loadEnabledPluginIds());
  return FREE_CLAVION_PLUGINS.filter((p) => activeSet.has(p.id)).map((p) => ({
    id: p.id,
    name: p.name,
    directive: p.directive,
  }));
}

export function getPluginById(id: string): ClavionPluginDefinition | undefined {
  return FREE_CLAVION_PLUGINS.find((p) => p.id === id);
}
