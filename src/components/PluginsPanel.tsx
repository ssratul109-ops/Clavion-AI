import {
  AudioLines,
  BarChart3,
  BookOpen,
  Box,
  Brain,
  Bug,
  Calculator,
  Check,
  Clapperboard,
  Code2,
  Cpu,
  ExternalLink,
  FileDiff,
  FileText,
  Film,
  FolderOpen,
  GitBranch,
  Globe,
  HardDrive,
  Landmark,
  LayoutTemplate,
  MapPin,
  Mic,
  Network,
  Newspaper,
  Palette,
  PieChart,
  Play,
  Plug,
  Power,
  Radio,
  RotateCcw,
  Scale,
  ScanEye,
  ScrollText,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Telescope,
  Terminal,
  TrendingUp,
  Volume2,
  Wrench,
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
  search: <Globe className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />,
  video: <Film className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />,
  youtube: <Youtube className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />,
  audio: <Volume2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />,
  compute: <Terminal className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />,
  developer: <Code2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />,
  documents: <FileText className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />,
  apex: <Cpu className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />,
};

const PLUGIN_ICON_MAP: Record<string, { icon: ReactNode; tint: string }> = {
  frontier_chain: {
    icon: <GitBranch className="w-4 h-4" />,
    tint: 'text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 border-indigo-500/20',
  },
  adversarial_multi_ai_council: {
    icon: <Scale className="w-4 h-4" />,
    tint: 'text-violet-600 dark:text-violet-400 bg-violet-500/10 border-violet-500/20',
  },
  one_click_creation_factory: {
    icon: <Clapperboard className="w-4 h-4" />,
    tint: 'text-fuchsia-600 dark:text-fuchsia-400 bg-fuchsia-500/10 border-fuchsia-500/20',
  },
  hyperframes_studio: {
    icon: <Film className="w-4 h-4" />,
    tint: 'text-purple-600 dark:text-purple-400 bg-purple-500/10 border-purple-500/20',
  },
  free_vfx_lut_pack: {
    icon: <SlidersHorizontal className="w-4 h-4" />,
    tint: 'text-pink-600 dark:text-pink-400 bg-pink-500/10 border-pink-500/20',
  },
  voice_sync_edl: {
    icon: <AudioLines className="w-4 h-4" />,
    tint: 'text-teal-600 dark:text-teal-400 bg-teal-500/10 border-teal-500/20',
  },
  live_web_search: {
    icon: <Globe className="w-4 h-4" />,
    tint: 'text-sky-600 dark:text-sky-400 bg-sky-500/10 border-sky-500/20',
  },
  deep_research_waves: {
    icon: <Telescope className="w-4 h-4" />,
    tint: 'text-blue-600 dark:text-blue-400 bg-blue-500/10 border-blue-500/20',
  },
  free_books_archive: {
    icon: <BookOpen className="w-4 h-4" />,
    tint: 'text-amber-700 dark:text-amber-400 bg-amber-500/10 border-amber-500/20',
  },
  webpage_reader: {
    icon: <Newspaper className="w-4 h-4" />,
    tint: 'text-slate-700 dark:text-slate-300 bg-slate-500/10 border-slate-500/20',
  },
  youtube_dna_cloner: {
    icon: <Youtube className="w-4 h-4" />,
    tint: 'text-rose-600 dark:text-rose-400 bg-rose-500/10 border-rose-500/20',
  },
  viral_script_packager: {
    icon: <ScrollText className="w-4 h-4" />,
    tint: 'text-orange-600 dark:text-orange-400 bg-orange-500/10 border-orange-500/20',
  },
  social_business_auditor: {
    icon: <TrendingUp className="w-4 h-4" />,
    tint: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
  },
  voice_tts_mp3: {
    icon: <Volume2 className="w-4 h-4" />,
    tint: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
  },
  dual_host_podcast: {
    icon: <Radio className="w-4 h-4" />,
    tint: 'text-cyan-600 dark:text-cyan-400 bg-cyan-500/10 border-cyan-500/20',
  },
  audio_transcriber: {
    icon: <Mic className="w-4 h-4" />,
    tint: 'text-lime-700 dark:text-lime-400 bg-lime-500/10 border-lime-500/20',
  },
  python_sandbox: {
    icon: <Terminal className="w-4 h-4" />,
    tint: 'text-amber-700 dark:text-amber-400 bg-amber-500/10 border-amber-500/20',
  },
  precision_math_calc: {
    icon: <Calculator className="w-4 h-4" />,
    tint: 'text-blue-600 dark:text-blue-400 bg-blue-500/10 border-blue-500/20',
  },
  finance_emi_cagr: {
    icon: <Landmark className="w-4 h-4" />,
    tint: 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
  },
  dataset_stats_engine: {
    icon: <BarChart3 className="w-4 h-4" />,
    tint: 'text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 border-indigo-500/20',
  },
  canvas_webapp_builder: {
    icon: <LayoutTemplate className="w-4 h-4" />,
    tint: 'text-violet-600 dark:text-violet-400 bg-violet-500/10 border-violet-500/20',
  },
  threejs_webgl_studio: {
    icon: <Box className="w-4 h-4" />,
    tint: 'text-sky-600 dark:text-sky-400 bg-sky-500/10 border-sky-500/20',
  },
  chartjs_visualizer: {
    icon: <PieChart className="w-4 h-4" />,
    tint: 'text-cyan-600 dark:text-cyan-400 bg-cyan-500/10 border-cyan-500/20',
  },
  regex_diff_devtools: {
    icon: <FileDiff className="w-4 h-4" />,
    tint: 'text-stone-700 dark:text-stone-300 bg-stone-500/10 border-stone-500/20',
  },
  google_maps_places: {
    icon: <MapPin className="w-4 h-4" />,
    tint: 'text-red-600 dark:text-red-400 bg-red-500/10 border-red-500/20',
  },
  universal_50_files: {
    icon: <FolderOpen className="w-4 h-4" />,
    tint: 'text-amber-700 dark:text-amber-400 bg-amber-500/10 border-amber-500/20',
  },
  vision_ui_to_code: {
    icon: <ScanEye className="w-4 h-4" />,
    tint: 'text-purple-600 dark:text-purple-400 bg-purple-500/10 border-purple-500/20',
  },
  apex_dag_vector_memory: {
    icon: <Network className="w-4 h-4" />,
    tint: 'text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 border-indigo-500/20',
  },
  edge_offline_compute: {
    icon: <HardDrive className="w-4 h-4" />,
    tint: 'text-slate-700 dark:text-slate-300 bg-slate-500/10 border-slate-500/20',
  },
  decision_safety_audit: {
    icon: <ShieldCheck className="w-4 h-4" />,
    tint: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
  },
  ethical_hacking_lab: {
    icon: <Bug className="w-4 h-4" />,
    tint: 'text-rose-600 dark:text-rose-400 bg-rose-500/10 border-rose-500/20',
  },
  autonomous_intellect: {
    icon: <Brain className="w-4 h-4" />,
    tint: 'text-violet-600 dark:text-violet-400 bg-violet-500/10 border-violet-500/20',
  },
  principal_engineer_audit: {
    icon: <Wrench className="w-4 h-4" />,
    tint: 'text-orange-600 dark:text-orange-400 bg-orange-500/10 border-orange-500/20',
  },
  design_system_architect: {
    icon: <Palette className="w-4 h-4" />,
    tint: 'text-pink-600 dark:text-pink-400 bg-pink-500/10 border-pink-500/20',
  },
};

function getPluginVisual(plugin: ClavionPluginDefinition): { icon: ReactNode; tint: string } {
  return (
    PLUGIN_ICON_MAP[plugin.id] || {
      icon: CATEGORY_ICONS[plugin.category],
      tint: 'text-[var(--clavion-accent-ink)] bg-[var(--clavion-accent-soft)] border-[var(--clavion-accent)]/20',
    }
  );
}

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
    <div className="space-y-5" data-testid="free-plugins-panel">
      {/* Header banner */}
      <div className="rounded-2xl border border-[var(--clavion-accent)]/25 bg-[var(--clavion-accent-soft)] px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 max-w-3xl">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--clavion-ink)]">
            <Plug className="w-4 h-4 text-[var(--clavion-accent-ink)] shrink-0" />
            <span>
              Clavion Free Plugins Hub ({enabledIds.length}/{FREE_CLAVION_PLUGINS.length} Active)
            </span>
          </div>
          <p className="text-xs text-[var(--clavion-ink-muted)] leading-relaxed">
            Every free tool — video builder, open books, code runner, 3D scenes, voice studio, YouTube helper, maps, and multi-file reader — is built right in with no paywalls. Turn on any helper to use it in chat.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="plugins-enable-all-btn"
            onClick={handleEnableAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <Power className="w-3.5 h-3.5" />
            <span>Enable All Free</span>
          </button>
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center justify-center p-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] transition-colors cursor-pointer"
            title="Restore default plugins"
            aria-label="Restore default plugins"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Search & Wrapped Category Tabs */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--clavion-ink-subtle)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search free plugins (HyperFrames, PDF, Python, Three.js, Books, YouTube, TTS)…"
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-xs sm:text-[13px] text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCategory('all')}
            className={`px-3 py-1.5 rounded-lg text-[11.5px] font-medium border whitespace-nowrap transition-colors cursor-pointer ${
              category === 'all'
                ? 'bg-[var(--clavion-accent-soft)] border-[var(--clavion-accent)] text-[var(--clavion-accent-ink)]'
                : 'bg-[var(--clavion-surface)] border-[var(--clavion-border)] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:border-[var(--clavion-border-strong)]'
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
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11.5px] font-medium border whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--clavion-accent-soft)] border-[var(--clavion-accent)] text-[var(--clavion-accent-ink)]'
                    : 'bg-[var(--clavion-surface)] border-[var(--clavion-border)] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:border-[var(--clavion-border-strong)]'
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

      {/* Full-Width Responsive 3-Column Plugin Cards Grid */}
      {filteredPlugins.length === 0 ? (
        <div className="py-12 text-center text-xs text-[var(--clavion-ink-subtle)] rounded-2xl border border-dashed border-[var(--clavion-border)]">
          No matching free plugins found. Try clearing your search filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5 items-stretch">
          {filteredPlugins.map((plugin) => {
            const active = enabledSet.has(plugin.id);
            const visual = getPluginVisual(plugin);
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
                      <span
                        className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${visual.tint}`}
                      >
                        {visual.icon}
                      </span>
                      <div className="min-w-0 pt-0.5">
                        <div className="text-[13.5px] font-semibold text-[var(--clavion-ink)] leading-snug">
                          {plugin.name}
                        </div>
                        <div className="text-[11px] text-[var(--clavion-ink-subtle)] mt-0.5">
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
                    onClick={() => handleLaunchPlugin(plugin)}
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
  );
}
