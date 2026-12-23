import {
  Check,
  ChevronRight,
  ExternalLink,
  Info,
  MessageSquarePlus,
  Play,
  Plug,
  Plus,
  Power,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  ALL_CLAVION_PLUGINS,
  ECOSYSTEM_CATEGORY_LABELS,
  ECOSYSTEM_CATEGORY_ORDER,
  ECOSYSTEM_CLAVION_PLUGINS,
  FREE_CLAVION_PLUGINS,
  PLUGIN_CATEGORY_LABELS,
} from '../data/freePlugins';
import { resolvePluginActionMeta } from '../data/pluginLinks';
import {
  enableAllFreePlugins,
  loadComposerPluginIds,
  loadEnabledPluginIds,
  pinPluginToComposer,
  resetDefaultFreePlugins,
  saveEnabledPluginIds,
  unpinPluginFromComposer,
} from '../lib/pluginStore';
import type {
  ClavionCorePluginCategory,
  ClavionEcosystemPluginCategory,
  ClavionPluginDefinition,
  ToolPreset,
} from '../types/clavion';
import { CORE_CATEGORY_ICONS, PluginBrandLogo } from './PluginBrandLogo';
import type { LabTab } from './WorkbenchModal';

interface PluginsPanelProps {
  onSelectTab?: (tab: LabTab) => void;
  onRunPluginPrompt?: (prompt: string, recommendedTool?: ToolPreset) => void;
  onUsePluginInChat?: (pluginId: string, prompt?: string, recommendedTool?: ToolPreset) => void;
}

type DirectoryTab = 'directory' | 'core' | 'active';

function getCategoryLabel(cat: ClavionPluginDefinition['category']): string {
  if (cat in PLUGIN_CATEGORY_LABELS) {
    return PLUGIN_CATEGORY_LABELS[cat as ClavionCorePluginCategory];
  }
  return ECOSYSTEM_CATEGORY_LABELS[cat as ClavionEcosystemPluginCategory] || 'Plugin';
}

export function PluginsPanel({
  onSelectTab,
  onRunPluginPrompt,
  onUsePluginInChat,
}: PluginsPanelProps) {
  const [enabledIds, setEnabledIds] = useState<string[]>(() => loadEnabledPluginIds());
  const [pinnedIds, setPinnedIds] = useState<string[]>(() => loadComposerPluginIds());
  const [viewTab, setViewTab] = useState<DirectoryTab>('directory');
  const [ecoCategory, setEcoCategory] = useState<'all' | ClavionEcosystemPluginCategory>('all');
  const [coreCategory, setCoreCategory] = useState<'all' | ClavionCorePluginCategory>('all');
  const [search, setSearch] = useState('');
  const [selectedPlugin, setSelectedPlugin] = useState<ClavionPluginDefinition | null>(null);

  const enabledSet = useMemo(() => new Set(enabledIds), [enabledIds]);
  const pinnedSet = useMemo(() => new Set(pinnedIds), [pinnedIds]);
  const query = search.trim().toLowerCase();

  useEffect(() => {
    if (!selectedPlugin) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedPlugin(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedPlugin]);

  const matchesQuery = (p: ClavionPluginDefinition) => {
    if (!query) return true;
    return (
      p.name.toLowerCase().includes(query) ||
      p.tagline.toLowerCase().includes(query) ||
      p.description.toLowerCase().includes(query) ||
      p.badge.toLowerCase().includes(query) ||
      getCategoryLabel(p.category).toLowerCase().includes(query)
    );
  };

  const filteredCore = useMemo(() => {
    return FREE_CLAVION_PLUGINS.filter((p) => {
      if (coreCategory !== 'all' && p.category !== coreCategory) return false;
      return matchesQuery(p);
    });
  }, [coreCategory, query]);

  const groupedEcosystem = useMemo(() => {
    const sections =
      ecoCategory === 'all' ? ECOSYSTEM_CATEGORY_ORDER : [ecoCategory];
    return sections
      .map((sec) => {
        const items = ECOSYSTEM_CLAVION_PLUGINS.filter((p) => {
          const belongs = p.directorySections
            ? p.directorySections.includes(sec)
            : p.category === sec;
          return belongs && matchesQuery(p);
        });
        return { section: sec, label: ECOSYSTEM_CATEGORY_LABELS[sec], items };
      })
      .filter((group) => group.items.length > 0);
  }, [ecoCategory, query]);

  const activePlugins = useMemo(() => {
    return ALL_CLAVION_PLUGINS.filter((p) => enabledSet.has(p.id) && matchesQuery(p));
  }, [enabledSet, query]);

  const totalEcoMatchCount = useMemo(() => {
    return ECOSYSTEM_CLAVION_PLUGINS.filter((p) => {
      if (ecoCategory !== 'all') {
        const belongs = p.directorySections
          ? p.directorySections.includes(ecoCategory)
          : p.category === ecoCategory;
        if (!belongs) return false;
      }
      return matchesQuery(p);
    }).length;
  }, [ecoCategory, query]);

  const syncEnableAndPin = (plugin: ClavionPluginDefinition) => {
    if (!enabledSet.has(plugin.id)) {
      const nextEnabled = saveEnabledPluginIds([...enabledIds, plugin.id]);
      setEnabledIds(nextEnabled);
    }
    const nextPinned = pinPluginToComposer(plugin.id);
    setPinnedIds(nextPinned);
  };

  const handleToggle = (plugin: ClavionPluginDefinition, openModalOnEnable = false) => {
    const id = plugin.id;
    if (enabledSet.has(id)) {
      setEnabledIds(saveEnabledPluginIds(enabledIds.filter((item) => item !== id)));
      setPinnedIds(unpinPluginFromComposer(id));
      if (selectedPlugin?.id === id) {
        setSelectedPlugin(null);
      }
      return;
    }
    setEnabledIds(saveEnabledPluginIds([...enabledIds, id]));
    setPinnedIds(pinPluginToComposer(id));
    if (openModalOnEnable) {
      setSelectedPlugin(plugin);
    }
  };

  const handleEnableAllCore = () => {
    setEnabledIds(enableAllFreePlugins());
  };

  const handleResetDefaults = () => {
    setEnabledIds(resetDefaultFreePlugins());
    setPinnedIds([]);
  };

  const handleUseInChat = (plugin: ClavionPluginDefinition, prompt?: string) => {
    syncEnableAndPin(plugin);
    setSelectedPlugin(null);
    if (onUsePluginInChat) {
      onUsePluginInChat(plugin.id, prompt, plugin.recommendedTool);
      return;
    }
    if (prompt && onRunPluginPrompt) {
      onRunPluginPrompt(prompt, plugin.recommendedTool);
    }
  };

  const handleLaunchCoreStudio = (plugin: ClavionPluginDefinition) => {
    syncEnableAndPin(plugin);
    if (plugin.targetTab && onSelectTab) {
      onSelectTab(plugin.targetTab);
      return;
    }
    handleUseInChat(plugin, plugin.quickPrompt);
  };

  const renderDirectoryRow = (plugin: ClavionPluginDefinition) => {
    const active = enabledSet.has(plugin.id);
    const pinned = pinnedSet.has(plugin.id);
    const hasStudioOrTool = Boolean(plugin.targetTab || plugin.recommendedTool || plugin.badge === 'Editable SVG');
    return (
      <div
        key={`${plugin.id}`}
        data-testid={`plugin-card-${plugin.id}`}
        className={`group flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border transition-colors ${
          active
            ? 'border-[var(--clavion-accent)]/40 bg-[var(--clavion-accent-soft)]/55'
            : 'border-transparent hover:border-[var(--clavion-border)] hover:bg-[var(--clavion-surface)]'
        }`}
      >
        <button
          type="button"
          onClick={() => setSelectedPlugin(plugin)}
          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] rounded-lg"
          title={`${plugin.name}: ${plugin.description}`}
        >
          <PluginBrandLogo plugin={plugin} size="md" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-[13.5px] font-semibold text-[var(--clavion-ink)] truncate leading-tight">
                {plugin.name}
              </span>
              {pinned && (
                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[var(--clavion-accent)]/15 text-[var(--clavion-accent-ink)] shrink-0">
                  In Chat
                </span>
              )}
              {!pinned && hasStudioOrTool && (
                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[var(--clavion-surface-hover)] text-[var(--clavion-ink-muted)] shrink-0">
                  {plugin.badge}
                </span>
              )}
            </div>
            <div className="text-[12px] text-[var(--clavion-ink-muted)] truncate mt-0.5">
              {plugin.tagline}
            </div>
          </div>
        </button>

        <button
          type="button"
          role="switch"
          aria-checked={active}
          aria-label={active ? `Disable ${plugin.name}` : `Add ${plugin.name}`}
          title={active ? `Disable ${plugin.name}` : `Add & open ${plugin.name}`}
          onClick={() => handleToggle(plugin, true)}
          className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
            active
              ? 'bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)]'
              : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]'
          }`}
        >
          {active ? <Check className="w-4 h-4 stroke-[2.25]" /> : <Plus className="w-4 h-4" />}
        </button>
      </div>
    );
  };

  const selectedMeta = useMemo(
    () => (selectedPlugin ? resolvePluginActionMeta(selectedPlugin) : null),
    [selectedPlugin],
  );
  const selectedActive = selectedPlugin ? enabledSet.has(selectedPlugin.id) : false;

  return (
    <div className="space-y-5 relative" data-testid="free-plugins-panel">
      {/* Header bar with search & concise mode note */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-[15px] font-semibold text-[var(--clavion-ink)]">
            <Plug className="w-4 h-4 text-[var(--clavion-accent-ink)] shrink-0" />
            <span>
              Plugins ({enabledIds.length}/{ALL_CLAVION_PLUGINS.length} Active)
            </span>
          </div>
          <p className="text-[12px] text-[var(--clavion-ink-muted)] max-w-2xl">
            Add any plugin to pin it inside the chat box with quick actions and direct app launch links. External accounts are not signed in automatically — workflow mode is ready immediately.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="relative flex-1 sm:w-[240px]">
            <Search className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search plugins…"
              className="w-full pl-8 pr-7 py-2 rounded-full border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[12.5px] text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <button
            type="button"
            data-testid="plugins-enable-all-btn"
            onClick={handleEnableAllCore}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <Power className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Enable Core</span>
          </button>
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center justify-center w-8 h-8 rounded-full border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] transition-colors cursor-pointer shrink-0"
            title="Restore default plugins"
            aria-label="Restore default plugins"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Primary directory tabs matching clean pill bar */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--clavion-border)] pb-3">
        <button
          type="button"
          onClick={() => setViewTab('directory')}
          className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-medium transition-colors cursor-pointer ${
            viewTab === 'directory'
              ? 'bg-[var(--clavion-ink)] text-[var(--clavion-bg)]'
              : 'text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-hover)] hover:text-[var(--clavion-ink)]'
          }`}
        >
          Directory ({ECOSYSTEM_CLAVION_PLUGINS.length})
        </button>
        <button
          type="button"
          onClick={() => setViewTab('core')}
          className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-medium transition-colors cursor-pointer ${
            viewTab === 'core'
              ? 'bg-[var(--clavion-ink)] text-[var(--clavion-bg)]'
              : 'text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-hover)] hover:text-[var(--clavion-ink)]'
          }`}
        >
          Clavion Core ({FREE_CLAVION_PLUGINS.length})
        </button>
        <button
          type="button"
          onClick={() => setViewTab('active')}
          className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-medium transition-colors cursor-pointer ${
            viewTab === 'active'
              ? 'bg-[var(--clavion-ink)] text-[var(--clavion-bg)]'
              : 'text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-hover)] hover:text-[var(--clavion-ink)]'
          }`}
        >
          Active ({enabledIds.length})
        </button>
      </div>

      {/* DIRECTORY VIEW */}
      {viewTab === 'directory' && (
        <div className="space-y-6">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setEcoCategory('all')}
              className={`px-3 py-1 rounded-full text-[11.5px] font-medium border whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                ecoCategory === 'all'
                  ? 'bg-[var(--clavion-accent-soft)] border-[var(--clavion-accent)] text-[var(--clavion-accent-ink)]'
                  : 'bg-[var(--clavion-surface)] border-[var(--clavion-border)] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
              }`}
            >
              All ({totalEcoMatchCount})
            </button>
            {ECOSYSTEM_CATEGORY_ORDER.map((cat) => {
              const active = ecoCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setEcoCategory(cat)}
                  className={`px-3 py-1 rounded-full text-[11.5px] font-medium border whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                    active
                      ? 'bg-[var(--clavion-accent-soft)] border-[var(--clavion-accent)] text-[var(--clavion-accent-ink)]'
                      : 'bg-[var(--clavion-surface)] border-[var(--clavion-border)] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
                  }`}
                >
                  {ECOSYSTEM_CATEGORY_LABELS[cat]}
                </button>
              );
            })}
          </div>

          {groupedEcosystem.length === 0 ? (
            <div className="py-12 text-center text-xs text-[var(--clavion-ink-subtle)] rounded-2xl border border-dashed border-[var(--clavion-border)]">
              No matching plugins found. Try another keyword.
            </div>
          ) : (
            <div className="space-y-7">
              {groupedEcosystem.map((group) => (
                <section key={group.section} className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      setEcoCategory((prev) => (prev === group.section ? 'all' : group.section))
                    }
                    className="inline-flex items-center gap-1 text-[14.5px] font-semibold text-[var(--clavion-ink)] hover:text-[var(--clavion-accent-ink)] transition-colors cursor-pointer"
                  >
                    <span>{group.label}</span>
                    <ChevronRight className="w-4 h-4 text-[var(--clavion-ink-subtle)]" />
                  </button>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1">
                    {group.items.map(renderDirectoryRow)}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      )}

      {/* CLAVION CORE VIEW */}
      {viewTab === 'core' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCoreCategory('all')}
              className={`px-3 py-1.5 rounded-lg text-[11.5px] font-medium border whitespace-nowrap transition-colors cursor-pointer ${
                coreCategory === 'all'
                  ? 'bg-[var(--clavion-accent-soft)] border-[var(--clavion-accent)] text-[var(--clavion-accent-ink)]'
                  : 'bg-[var(--clavion-surface)] border-[var(--clavion-border)] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:border-[var(--clavion-border-strong)]'
              }`}
            >
              All ({FREE_CLAVION_PLUGINS.length})
            </button>
            {(Object.keys(PLUGIN_CATEGORY_LABELS) as ClavionCorePluginCategory[]).map((cat) => {
              const count = FREE_CLAVION_PLUGINS.filter((p) => p.category === cat).length;
              const active = coreCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCoreCategory(cat)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11.5px] font-medium border whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--clavion-accent-soft)] border-[var(--clavion-accent)] text-[var(--clavion-accent-ink)]'
                      : 'bg-[var(--clavion-surface)] border-[var(--clavion-border)] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:border-[var(--clavion-border-strong)]'
                  }`}
                >
                  {CORE_CATEGORY_ICONS[cat]}
                  <span>
                    {PLUGIN_CATEGORY_LABELS[cat]} ({count})
                  </span>
                </button>
              );
            })}
          </div>

          {filteredCore.length === 0 ? (
            <div className="py-12 text-center text-xs text-[var(--clavion-ink-subtle)] rounded-2xl border border-dashed border-[var(--clavion-border)]">
              No matching core plugins found. Try clearing your search filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5 items-stretch">
              {filteredCore.map((plugin) => {
                const active = enabledSet.has(plugin.id);
                return (
                  <div
                    key={plugin.id}
                    data-testid={`plugin-card-${plugin.id}`}
                    className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 transition-all ${
                      active
                        ? 'border-[var(--clavion-border-strong)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)]/50'
                        : 'border-[var(--clavion-border)] bg-[var(--clavion-surface)]/80 hover:border-[var(--clavion-border-strong)]'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <PluginBrandLogo plugin={plugin} size="sm" />
                          <div className="min-w-0 pt-0.5">
                            <div className="text-[13.5px] font-semibold text-[var(--clavion-ink)] leading-snug">
                              {plugin.name}
                            </div>
                            <div className="text-[11px] text-[var(--clavion-ink-subtle)] mt-0.5">
                              {plugin.badge} · Built-in
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={active}
                          aria-label={`Toggle ${plugin.name}`}
                          onClick={() => handleToggle(plugin, false)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer shrink-0 ${
                            active
                              ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-400'
                              : 'bg-[var(--clavion-surface-elevated)] border-[var(--clavion-border)] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
                          }`}
                        >
                          {active ? (
                            <>
                              <Check className="w-3 h-3" />
                              <span>Active</span>
                            </>
                          ) : (
                            <span>Enable</span>
                          )}
                        </button>
                      </div>

                      <div className="space-y-1.5">
                        <div className="text-xs font-medium text-[var(--clavion-ink)] leading-snug">
                          {plugin.tagline}
                        </div>
                        <p className="text-[11.5px] text-[var(--clavion-ink-muted)] leading-relaxed">
                          {plugin.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-3 border-t border-[var(--clavion-border)]/70">
                      <button
                        type="button"
                        onClick={() => handleLaunchCoreStudio(plugin)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--clavion-accent-ink)] hover:underline cursor-pointer"
                      >
                        {plugin.targetTab ? (
                          <>
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Open Studio</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5" />
                            <span>Use in Chat</span>
                          </>
                        )}
                      </button>

                      {onRunPluginPrompt && (
                        <button
                          type="button"
                          onClick={() => handleUseInChat(plugin, plugin.quickPrompt)}
                          className="px-3 py-1.5 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] hover:border-[var(--clavion-accent)] text-[11.5px] font-medium text-[var(--clavion-ink)] transition-colors cursor-pointer"
                        >
                          Try Prompt
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ACTIVE VIEW */}
      {viewTab === 'active' && (
        <div className="space-y-3">
          {activePlugins.length === 0 ? (
            <div className="py-12 text-center text-xs text-[var(--clavion-ink-subtle)] rounded-2xl border border-dashed border-[var(--clavion-border)]">
              No active plugins match your filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1.5">
              {activePlugins.map((plugin) =>
                plugin.sourceGroup === 'ecosystem' ? (
                  renderDirectoryRow(plugin)
                ) : (
                  <div
                    key={plugin.id}
                    className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)]"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedPlugin(plugin)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <PluginBrandLogo plugin={plugin} size="md" />
                      <div className="min-w-0 flex-1">
                        <div className="text-[13.5px] font-semibold text-[var(--clavion-ink)] truncate">
                          {plugin.name}
                        </div>
                        <div className="text-[12px] text-[var(--clavion-ink-muted)] truncate">
                          {plugin.tagline}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={true}
                      aria-label={`Disable ${plugin.name}`}
                      onClick={() => handleToggle(plugin, false)}
                      className="w-8 h-8 rounded-full flex items-center justify-center bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] shrink-0 cursor-pointer"
                    >
                      <Check className="w-4 h-4 stroke-[2.25]" />
                    </button>
                  </div>
                ),
              )}
            </div>
          )}
        </div>
      )}

      {/* Plugin Connect & Launch Modal — honest status, real app launch link, Use in Chat */}
      {selectedPlugin && selectedMeta && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${selectedPlugin.name} plugin`}
          data-testid="plugin-connect-modal"
          onClick={() => setSelectedPlugin(null)}
          className="fixed inset-0 z-[110] flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.45)', backdropFilter: 'blur(4px)' }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
            className="w-full max-w-[460px] rounded-2xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface-elevated)] overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 p-5 pb-4 border-b border-[var(--clavion-border)]">
              <div className="flex items-center gap-3.5 min-w-0">
                <PluginBrandLogo plugin={selectedPlugin} size="lg" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-[16px] font-semibold text-[var(--clavion-ink)] leading-tight truncate">
                      {selectedPlugin.name}
                    </h3>
                  </div>
                  <div className="mt-1 inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-full border border-[var(--clavion-border)] bg-[var(--clavion-surface-subtle)] text-[var(--clavion-ink-muted)]">
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        selectedMeta.connectMode === 'builtin_live'
                          ? 'bg-emerald-500'
                          : selectedMeta.connectMode === 'google_workspace'
                            ? 'bg-amber-500'
                            : 'bg-sky-500'
                      }`}
                    />
                    <span>{selectedMeta.statusLabel}</span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPlugin(null)}
                aria-label="Close"
                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-hover)] hover:text-[var(--clavion-ink)] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 space-y-4">
              <p className="text-[13px] text-[var(--clavion-ink)] leading-relaxed">
                {selectedPlugin.tagline}.
              </p>

              {/* Honest Integration Status Notice */}
              <div className="flex items-start gap-2.5 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-subtle)] p-3 text-[12px] text-[var(--clavion-ink-muted)] leading-relaxed">
                <Info className="w-4 h-4 text-[var(--clavion-accent-ink)] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p>{selectedMeta.statusNote}</p>
                  {selectedMeta.handoffHint && (
                    <p className="font-medium text-[var(--clavion-ink)]">
                      {selectedMeta.handoffHint}
                    </p>
                  )}
                </div>
              </div>

              {/* Quick Actions */}
              {selectedMeta.quickActions.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium uppercase tracking-wide text-[var(--clavion-ink-subtle)] px-0.5">
                    Try in Chat
                  </div>
                  <div className="space-y-1.5">
                    {selectedMeta.quickActions.map((act) => (
                      <button
                        key={act.label}
                        type="button"
                        onClick={() => handleUseInChat(selectedPlugin, act.prompt)}
                        className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)]/60 hover:bg-[var(--clavion-accent-soft)]/50 text-left text-[12.5px] font-medium text-[var(--clavion-ink)] transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <Sparkles className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)] shrink-0" />
                          <span className="truncate">{act.label}</span>
                        </span>
                        <ChevronRight className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Primary CTA row */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  data-testid="plugin-use-in-chat-btn"
                  onClick={() => handleUseInChat(selectedPlugin)}
                  className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] text-[13px] font-semibold transition-colors cursor-pointer"
                >
                  <MessageSquarePlus className="w-4 h-4" />
                  <span>Pin in Chat Box</span>
                </button>

                {selectedMeta.appUrl && (
                  <a
                    href={selectedMeta.appUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="plugin-open-app-link"
                    className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] text-[var(--clavion-ink)] text-[13px] font-medium transition-colors"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>{selectedMeta.openLabel || `Open ${selectedPlugin.name}`}</span>
                  </a>
                )}
              </div>

              {selectedMeta.secondaryUrl && selectedMeta.secondaryLabel && (
                <a
                  href={selectedMeta.secondaryUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-[12px] font-medium text-[var(--clavion-accent-ink)] hover:bg-[var(--clavion-accent-soft)] transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{selectedMeta.secondaryLabel}</span>
                </a>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between gap-3 px-5 py-3 border-t border-[var(--clavion-border)] bg-[var(--clavion-surface-subtle)]/60">
              {selectedPlugin.targetTab && onSelectTab ? (
                <button
                  type="button"
                  onClick={() => {
                    syncEnableAndPin(selectedPlugin);
                    const nextTab = selectedPlugin.targetTab!;
                    setSelectedPlugin(null);
                    onSelectTab(nextTab);
                  }}
                  className="text-[12px] font-medium text-[var(--clavion-accent-ink)] hover:underline cursor-pointer"
                >
                  Open built-in studio
                </button>
              ) : (
                <span className="text-[11.5px] text-[var(--clavion-ink-subtle)]">
                  {selectedActive ? 'Added & ready in chat box' : 'Click Pin to add'}
                </span>
              )}

              {selectedActive && (
                <button
                  type="button"
                  onClick={() => handleToggle(selectedPlugin, false)}
                  className="inline-flex items-center gap-1 text-[12px] font-medium text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
