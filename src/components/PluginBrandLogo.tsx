import {
  Atom,
  AudioLines,
  BarChart3,
  BookOpen,
  Box,
  Brain,
  Briefcase,
  Bug,
  Calculator,
  Clapperboard,
  Code2,
  Cpu,
  Database,
  Dna,
  FileDiff,
  FileText,
  Film,
  FolderOpen,
  GitBranch,
  Globe,
  HardDrive,
  HeartPulse,
  Home,
  Landmark,
  LayoutTemplate,
  MapPin,
  Megaphone,
  Mic,
  Microscope,
  Network,
  Newspaper,
  Palette,
  PieChart,
  Plug,
  Radio,
  Scale,
  ScanEye,
  ScrollText,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  Telescope,
  Terminal,
  TrendingUp,
  Trophy,
  Utensils,
  Volume2,
  Wrench,
  Youtube,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { PLUGIN_LOGO_SOURCES, resolvePluginLogoUrls } from '../data/pluginLogos';
import type {
  ClavionCorePluginCategory,
  ClavionPluginDefinition,
} from '../types/clavion';

export const CORE_CATEGORY_ICONS: Record<ClavionCorePluginCategory, ReactNode> = {
  search: <Globe className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />,
  video: <Film className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />,
  youtube: <Youtube className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />,
  audio: <Volume2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />,
  compute: <Terminal className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />,
  developer: <Code2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />,
  documents: <FileText className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />,
  apex: <Cpu className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />,
};

const CORE_PLUGIN_ICON_MAP: Record<string, { icon: ReactNode; tint: string }> = {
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

const ECO_FALLBACK_ICON_MAP: Record<string, { icon: ReactNode; tint: string }> = {
  eco_health: {
    icon: <HeartPulse className="w-[18px] h-[18px]" />,
    tint: 'text-rose-600 dark:text-rose-400 bg-rose-500/10 border-rose-500/20',
  },
  eco_ads_manager: {
    icon: <Megaphone className="w-[18px] h-[18px]" />,
    tint: 'text-slate-800 dark:text-slate-200 bg-slate-500/10 border-slate-500/20',
  },
  eco_real_estate_agent: {
    icon: <Home className="w-[18px] h-[18px]" />,
    tint: 'text-sky-600 dark:text-sky-400 bg-sky-500/10 border-sky-500/20',
  },
  eco_sites: {
    icon: <Globe className="w-[18px] h-[18px]" />,
    tint: 'text-blue-600 dark:text-blue-400 bg-blue-500/10 border-blue-500/20',
  },
  eco_rhythm_ai_tuner: {
    icon: <Sliders className="w-[18px] h-[18px]" />,
    tint: 'text-orange-600 dark:text-orange-400 bg-orange-500/10 border-orange-500/20',
  },
  eco_calorie_tracker: {
    icon: <Utensils className="w-[18px] h-[18px]" />,
    tint: 'text-stone-700 dark:text-stone-300 bg-stone-500/10 border-stone-500/20',
  },
  eco_public_equity_investing: {
    icon: <TrendingUp className="w-[18px] h-[18px]" />,
    tint: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
  },
  eco_investment_banking: {
    icon: <Landmark className="w-[18px] h-[18px]" />,
    tint: 'text-green-700 dark:text-green-400 bg-green-500/10 border-green-500/20',
  },
  eco_daily_tarot: {
    icon: <Sparkles className="w-[18px] h-[18px]" />,
    tint: 'text-slate-700 dark:text-slate-300 bg-slate-500/10 border-slate-500/20',
  },
  eco_destiny_ai_astrology: {
    icon: <Sparkles className="w-[18px] h-[18px]" />,
    tint: 'text-amber-700 dark:text-amber-400 bg-amber-500/10 border-amber-500/20',
  },
  eco_ask_tarot_cards: {
    icon: <Sparkles className="w-[18px] h-[18px]" />,
    tint: 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/20',
  },
  eco_legal_data_hunter: {
    icon: <Scale className="w-[18px] h-[18px]" />,
    tint: 'text-amber-800 dark:text-amber-400 bg-amber-500/10 border-amber-500/20',
  },
  eco_sales: {
    icon: <Briefcase className="w-[18px] h-[18px]" />,
    tint: 'text-teal-600 dark:text-teal-400 bg-teal-500/10 border-teal-500/20',
  },
  eco_accounting: {
    icon: <Calculator className="w-[18px] h-[18px]" />,
    tint: 'text-orange-600 dark:text-orange-400 bg-orange-500/10 border-orange-500/20',
  },
  eco_data: {
    icon: <BarChart3 className="w-[18px] h-[18px]" />,
    tint: 'text-blue-600 dark:text-blue-400 bg-blue-500/10 border-blue-500/20',
  },
  eco_tubealfred: {
    icon: <Youtube className="w-[18px] h-[18px]" />,
    tint: 'text-red-600 dark:text-red-400 bg-red-500/10 border-red-500/20',
  },
  eco_life_sciences_literature: {
    icon: <BookOpen className="w-[18px] h-[18px]" />,
    tint: 'text-blue-600 dark:text-blue-400 bg-blue-500/10 border-blue-500/20',
  },
  eco_ngs_analysis_workbench: {
    icon: <Microscope className="w-[18px] h-[18px]" />,
    tint: 'text-sky-600 dark:text-sky-400 bg-sky-500/10 border-sky-500/20',
  },
  eco_life_sciences_databases: {
    icon: <Database className="w-[18px] h-[18px]" />,
    tint: 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
  },
  eco_molecular_structure_viewer: {
    icon: <Atom className="w-[18px] h-[18px]" />,
    tint: 'text-teal-600 dark:text-teal-400 bg-teal-500/10 border-teal-500/20',
  },
  eco_biological_sequence_alignment: {
    icon: <Dna className="w-[18px] h-[18px]" />,
    tint: 'text-green-600 dark:text-green-400 bg-green-500/10 border-green-500/20',
  },
  eco_codex_security: {
    icon: <ShieldCheck className="w-[18px] h-[18px]" />,
    tint: 'text-blue-700 dark:text-blue-400 bg-blue-500/10 border-blue-500/20',
  },
  eco_daybreak: {
    icon: <ShieldAlert className="w-[18px] h-[18px]" />,
    tint: 'text-slate-800 dark:text-slate-200 bg-slate-500/10 border-slate-500/20',
  },
  eco_fantasybot_sports: {
    icon: <Trophy className="w-[18px] h-[18px]" />,
    tint: 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/20',
  },
};

function getFallbackVisual(plugin: ClavionPluginDefinition): { icon: ReactNode; tint: string } {
  if (ECO_FALLBACK_ICON_MAP[plugin.id]) {
    return ECO_FALLBACK_ICON_MAP[plugin.id];
  }
  if (CORE_PLUGIN_ICON_MAP[plugin.id]) {
    return CORE_PLUGIN_ICON_MAP[plugin.id];
  }
  if (plugin.category in CORE_CATEGORY_ICONS) {
    return {
      icon: CORE_CATEGORY_ICONS[plugin.category as ClavionCorePluginCategory],
      tint: 'text-[var(--clavion-accent-ink)] bg-[var(--clavion-accent-soft)] border-[var(--clavion-accent)]/20',
    };
  }
  return {
    icon: <Plug className="w-[18px] h-[18px]" />,
    tint: 'text-[var(--clavion-ink-muted)] bg-[var(--clavion-surface-hover)] border-[var(--clavion-border)]',
  };
}

export function PluginBrandLogo({
  plugin,
  size = 'md',
}: {
  plugin: ClavionPluginDefinition;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}) {
  const candidates = useMemo(() => resolvePluginLogoUrls(plugin.id), [plugin.id]);
  const [stage, setStage] = useState(0);

  useEffect(() => {
    setStage(0);
  }, [plugin.id]);

  const boxSize =
    size === 'xs'
      ? 'w-4 h-4 rounded-[4px]'
      : size === 'sm'
        ? 'w-9 h-9 rounded-xl'
        : size === 'lg'
          ? 'w-12 h-12 rounded-2xl'
          : 'w-10 h-10 rounded-[11px]';

  const padClass =
    size === 'xs'
      ? 'p-[1px]'
      : PLUGIN_LOGO_SOURCES[plugin.id]?.padClass || 'p-1.5';

  const meta = PLUGIN_LOGO_SOURCES[plugin.id];
  const src = candidates[stage];

  if (!src) {
    const visual = getFallbackVisual(plugin);
    return (
      <span
        className={`${boxSize} border flex items-center justify-center shrink-0 overflow-hidden ${visual.tint}`}
        aria-hidden="true"
      >
        <span className={size === 'xs' ? 'scale-[0.65] flex items-center justify-center' : 'flex items-center justify-center'}>
          {visual.icon}
        </span>
      </span>
    );
  }

  return (
    <span
      className={`${boxSize} ${meta?.tileClass || 'bg-white'} border border-black/10 dark:border-white/15 flex items-center justify-center shrink-0 overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.05)] ${padClass}`}
      aria-hidden="true"
    >
      <img
        src={src}
        alt=""
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        className="w-full h-full object-contain select-none"
        onError={() => setStage((prev) => prev + 1)}
      />
    </span>
  );
}
