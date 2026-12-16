import {
  Check,
  Cpu,
  ExternalLink,
  FileText,
  Film,
  Globe,
  Play,
  Plug,
  Power,
  RotateCcw,
  Search,
  Sparkles,
  Terminal,
  Volume2,
  Youtube,
} from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { FREE_CLAVION_PLUGINS, PLUGIN_CATEGORY_LABELS } from '../data/freePlugins';
import {
  enableAllFreePlugins,
  loadEnabledPluginIds,
  resetDefaultFreePlugins,
  saveEnabledPluginIds,
} from '../lib/pluginStore';
import type { ClavionPluginCategory, ClavionPluginDefinition, ToolPreset } from '../types/clavion';
import type { LabTab } from './WorkbenchModal';

interface PluginsPanelProps {
  onSelectTab?: (tab: LabTab) => void;
  onRunPluginPrompt?: (prompt: string, recommendedTool?: ToolPreset) => void;
}

const CATEGORY_ICONS: Record<ClavionPluginCategory, ReactNode> = {
  search: <Globe className="w-3.5 h-3.5 text-sky-500" />,
  video: <Film className="w-3.5 h-3.5 text-purple-500" />,
  youtube: <Youtube className="w-3.5 h-3.5 text-rose-500" />,
  audio: <Volume2 className="w-3.5 h-3.5 text-emerald-500" />,
  compute: <Terminal className="w-3.5 h-3.5 text-amber-500" />,
  developer: <Sparkles className="w-3.5 h-3.5 text-indigo-500" />,
  documents: <FileText className="w-3.5 h-3.5 text-cyan-500" />,
  apex: <Cpu className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />,
};

export function PluginsPanel({ onSelectTab, onRunPluginPrompt }: PluginsPanelProps) {
  const [enabledIds, setEnabledIds] = useState<string[]>(() => loadEnabledPluginIds());
  const [category, setCategory] = useState<'all' | ClavionPluginCategory>('all');
  const [search, setSearch] = useState('');

  const enabledSet = useMemo(() => new Set(enabledIds), [enabledIds]);

  const filteredPlugins = useMemo(() => {
    const q = search.trim().toLowerCase();
    return FREE_CLAVION_PLUGINS.filter((p) => {
      if (category !== 'all' && p.category !== category) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.tagline.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        PLUGIN_CATEGORY_LABELS[p.category].toLowerCase().includes(q)
      );
    });
  }, [category, search]);

  const handleToggle = (id: string) => {
    const next = enabledSet.has(id)
      ? enabledIds.filter((item) => item !== id)
      : [...enabledIds, id];
    setEnabledIds(saveEnabledPluginIds(next));
  };

  const handleEnableAll = () => {
    setEnabledIds(enableAllFreePlugins());
  };

  const handleResetDefaults = () => {
    setEnabledIds(resetDefaultFreePlugins());
  };

  const handleLaunchPlugin = (plugin: ClavionPluginDefinition) => {
    if (!enabledSet.has(plugin.id)) {
      setEnabledIds(saveEnabledPluginIds([...enabledIds, plugin.id]));
    }
    if (plugin.targetTab && onSelectTab) {
      onSelectTab(plugin.targetTab);
      return;
    }
    if (onRunPluginPrompt) {
      onRunPluginPrompt(plugin.quickPrompt, plugin.recommendedTool);
    }
  };

  return (
    <div className="space-y-4" data-testid="free-plugins-panel">
      {/* Header banner */}
      <div className="rounded-xl border border-[var(--clavion-accent)]/35 bg-[var(--clavion-accent-soft)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold text-[var(--clavion-ink)]">
            <Plug className="w-4 h-4 text-[var(--clavion-accent-ink)]" />
            <span>
              Clavion Free Plugins Hub ({enabledIds.length}/{FREE_CLAVION_PLUGINS.length} Active)
            </span>
          </div>
          <p className="text-[11.5px] text-[var(--clavion-ink-muted)] leading-relaxed">
            Every free extension—HyperFrames video composition, Open Books, Python Sandbox, Three.js 3D, Voice Studio, YouTube DNA, Maps &amp; 50-File Reader—is built in with zero paid walls. Toggle any plugin to equip Clavion in chat.
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="plugins-enable-all-btn"
            onClick={handleEnableAll}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <Power className="w-3.5 h-3.5" />
            <span>Enable All Free</span>
          </button>
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] text-xs font-medium transition-colors cursor-pointer"
            title="Restore default plugins"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Search & Category Tabs */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search free plugins (HyperFrames, PDF, Python, Three.js, Books, YouTube, TTS)…"
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-xs text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setCategory('all')}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border whitespace-nowrap transition-colors cursor-pointer ${
              category === 'all'
                ? 'bg-[var(--clavion-accent-soft)] border-[var(--clavion-accent)] text-[var(--clavion-accent-ink)]'
                : 'bg-[var(--clavion-surface)] border-[var(--clavion-border)] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
            }`}
          >
            All ({FREE_CLAVION_PLUGINS.length})
          </button>
          {(Object.keys(PLUGIN_CATEGORY_LABELS) as ClavionPluginCategory[]).map((cat) => {
            const count = FREE_CLAVION_PLUGINS.filter((p) => p.category === cat).length;
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--clavion-accent-soft)] border-[var(--clavion-accent)] text-[var(--clavion-accent-ink)]'
                    : 'bg-[var(--clavion-surface)] border-[var(--clavion-border)] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
                }`}
              >
                {CATEGORY_ICONS[cat]}
                <span>
                  {PLUGIN_CATEGORY_LABELS[cat]} ({count})
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Plugin Cards Grid */}
      {filteredPlugins.length === 0 ? (
        <div className="py-10 text-center text-xs text-[var(--clavion-ink-subtle)] rounded-xl border border-dashed border-[var(--clavion-border)]">
          No matching free plugins found. Try clearing your search filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filteredPlugins.map((plugin) => {
            const active = enabledSet.has(plugin.id);
            return (
              <div
                key={plugin.id}
                data-testid={`plugin-card-${plugin.id}`}
                className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition-colors ${
                  active
                    ? 'border-[var(--clavion-accent)]/45 bg-[var(--clavion-surface)]'
                    : 'border-[var(--clavion-border)] bg-[var(--clavion-surface)]/75 opacity-85'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-7 h-7 rounded-lg bg-[var(--clavion-surface-elevated)] border border-[var(--clavion-border)] flex items-center justify-center shrink-0">
                        {CATEGORY_ICONS[plugin.category]}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--clavion-ink)] truncate">
                          {plugin.name}
                        </div>
                        <div className="text-[10.5px] text-[var(--clavion-accent-ink)] font-medium">
                          {plugin.badge} · 100% Free
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={active}
                      aria-label={`Toggle ${plugin.name}`}
                      onClick={() => handleToggle(plugin.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer shrink-0 ${
                        active
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
                          : 'bg-[var(--clavion-surface-elevated)] border-[var(--clavion-border)] text-[var(--clavion-ink-muted)]'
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

                  <div className="text-[11.5px] font-medium text-[var(--clavion-ink)] leading-snug">
                    {plugin.tagline}
                  </div>
                  <p className="text-[11px] text-[var(--clavion-ink-muted)] leading-relaxed">
                    {plugin.description}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--clavion-border)]/70">
                  <button
                    type="button"
                    onClick={() => handleLaunchPlugin(plugin)}
                    className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--clavion-accent-ink)] hover:underline cursor-pointer"
                  >
                    {plugin.targetTab ? (
                      <>
                        <ExternalLink className="w-3 h-3" />
                        <span>Open Studio</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3 h-3" />
                        <span>Run in Chat</span>
                      </>
                    )}
                  </button>

                  {onRunPluginPrompt && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!enabledSet.has(plugin.id)) {
                          setEnabledIds(saveEnabledPluginIds([...enabledIds, plugin.id]));
                        }
                        onRunPluginPrompt(plugin.quickPrompt, plugin.recommendedTool);
                      }}
                      className="px-2.5 py-1 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] hover:border-[var(--clavion-accent)] text-[11px] font-medium text-[var(--clavion-ink)] transition-colors cursor-pointer"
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
  );
}
