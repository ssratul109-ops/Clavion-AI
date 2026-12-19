import {
  ArrowUpRight,
  Bookmark,
  Check,
  Copy,
  Download,
  MessageSquare,
  Search,
  Terminal,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  FFMPEG_CATEGORIES,
  FFMPEG_RECIPES,
  type FfmpegCategory,
  type FfmpegRecipeVars,
} from '../data/ffmpegRecipes';
import {
  FREE_VIDEO_RESOURCES,
  VIDEO_RESOURCE_CATEGORIES,
  type VideoResource,
  type VideoResourceCategory,
  type VideoResourceSourceType,
} from '../data/videoResources';
import {
  formatAsSrt,
  formatAsVtt,
  formatTimecode,
  generateSubtitleCues,
} from '../lib/subtitleTools';

const SAVED_RESOURCES_KEY = 'clavion_saved_video_resources_v1';

function loadSavedIds(): string[] {
  try {
    const raw = window.localStorage.getItem(SAVED_RESOURCES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function downloadTextFile(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface ResourcesLibraryViewProps {
  onSendPromptToChat?: (prompt: string) => void;
}

export function VideoResourcesLibraryView({ onSendPromptToChat }: ResourcesLibraryViewProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'All' | VideoResourceCategory>('All');
  const [sourceFilter, setSourceFilter] = useState<'All' | VideoResourceSourceType | 'Saved'>('All');
  const [savedIds, setSavedIds] = useState<string[]>(() =>
    typeof window !== 'undefined' ? loadSavedIds() : [],
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(SAVED_RESOURCES_KEY, JSON.stringify(savedIds));
    } catch {
      // Ignore storage quota issues
    }
  }, [savedIds]);

  const savedSet = useMemo(() => new Set(savedIds), [savedIds]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FREE_VIDEO_RESOURCES.filter((item) => {
      if (category !== 'All' && item.category !== category) return false;
      if (sourceFilter === 'Saved' && !savedSet.has(item.id)) return false;
      if (sourceFilter !== 'All' && sourceFilter !== 'Saved' && item.sourceType !== sourceFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.bestFor.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.license.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [query, category, sourceFilter, savedSet]);

  const toggleSave = (id: string) => {
    setSavedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleCopyUrl = async (item: VideoResource) => {
    try {
      await navigator.clipboard.writeText(item.url);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 1600);
    } catch {
      // Clipboard blocked
    }
  };

  const githubCount = FREE_VIDEO_RESOURCES.filter((r) => r.sourceType === 'GitHub').length;
  const webCount = FREE_VIDEO_RESOURCES.filter((r) => r.sourceType === 'Web Library').length;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[var(--clavion-ink-muted)]">
        <p className="tabular-nums">
          {FREE_VIDEO_RESOURCES.length} verified free resources · {githubCount} GitHub repos ·{' '}
          {webCount} stock &amp; asset libraries
        </p>
        <div className="flex flex-wrap items-center gap-1 bg-[var(--clavion-surface)] p-0.5 rounded-lg border border-[var(--clavion-border)]">
          {(['All', 'GitHub', 'Web Library', 'Free App', 'Saved'] as const).map((src) => (
            <button
              key={src}
              type="button"
              onClick={() => setSourceFilter(src)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                sourceFilter === src
                  ? 'bg-[var(--clavion-surface-elevated)] text-[var(--clavion-ink)] shadow-sm'
                  : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
              }`}
            >
              {src === 'Saved' ? `Saved (${savedIds.length})` : src}
            </button>
          ))}
        </div>
      </div>

      <div className="relative">
        <Search className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search Kdenlive, Whisper, LUTs, CC0 SFX, Bangla fonts, background removal, 4K stock…"
          className="w-full h-9 pl-9 pr-3 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-xs text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
        />
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {(['All', ...VIDEO_RESOURCE_CATEGORIES] as const).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`px-2.5 py-1.5 rounded-lg text-[11.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              category === cat
                ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                : 'text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-hover)] hover:text-[var(--clavion-ink)]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="py-12 text-center space-y-2 border border-dashed border-[var(--clavion-border)] rounded-xl">
          <p className="text-xs text-[var(--clavion-ink-muted)]">No matching resources found.</p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setCategory('All');
              setSourceFilter('All');
            }}
            className="text-xs font-medium text-[var(--clavion-accent-ink)] hover:underline cursor-pointer"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[62vh] overflow-y-auto pr-1">
          {filtered.map((item) => {
            const isSaved = savedSet.has(item.id);
            return (
              <article
                key={item.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--clavion-border)] hover:border-[var(--clavion-border-strong)] bg-[var(--clavion-surface)] p-4 transition-colors"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group/link inline-flex items-center gap-1 text-[13.5px] font-semibold text-[var(--clavion-ink)] hover:text-[var(--clavion-accent-ink)] transition-colors"
                      >
                        <span className="truncate">{item.name}</span>
                        <ArrowUpRight className="w-3.5 h-3.5 shrink-0 text-[var(--clavion-ink-subtle)] group-hover/link:text-[var(--clavion-accent-ink)]" />
                      </a>
                      <div className="text-[11px] text-[var(--clavion-ink-subtle)] mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                        <span>{item.sourceType}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.license}</span>
                        {item.platforms && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{item.platforms}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleSave(item.id)}
                      aria-label={isSaved ? `Remove ${item.name} from saved` : `Save ${item.name}`}
                      aria-pressed={isSaved}
                      title={isSaved ? 'Saved to toolkit' : 'Save to toolkit'}
                      className={`p-1.5 rounded-lg shrink-0 transition-colors cursor-pointer ${
                        isSaved
                          ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                          : 'text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]'
                      }`}
                    >
                      <Bookmark className="w-3.5 h-3.5" fill={isSaved ? 'currentColor' : 'none'} />
                    </button>
                  </div>

                  <div className="text-[11.5px] font-medium text-[var(--clavion-ink)]">
                    {item.bestFor}
                  </div>
                  <p className="text-[12px] text-[var(--clavion-ink-muted)] leading-relaxed">
                    {item.description}
                  </p>
                  {item.tip && (
                    <p className="text-[11px] text-[var(--clavion-ink-subtle)] leading-snug pt-0.5">
                      Tip: {item.tip}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--clavion-border)] text-[11.5px]">
                  <span className="text-[var(--clavion-ink-subtle)] truncate">{item.category}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopyUrl(item)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                    >
                      {copiedId === item.id ? (
                        <>
                          <Check className="w-3 h-3 text-[var(--clavion-success)]" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy link</span>
                        </>
                      )}
                    </button>
                    {onSendPromptToChat && (
                      <button
                        type="button"
                        onClick={() =>
                          onSendPromptToChat(
                            `Give me a practical, beginner-friendly step-by-step workflow to use ${item.name} (${item.url}) for ${item.bestFor.toLowerCase()} in my video editing pipeline. Include recommended settings and export tips.`,
                          )
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[var(--clavion-accent-ink)] hover:bg-[var(--clavion-accent-soft)] font-medium cursor-pointer"
                      >
                        <MessageSquare className="w-3 h-3" />
                        <span>AI guide</span>
                      </button>
                    )}
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--clavion-surface-elevated)] border border-[var(--clavion-border-strong)] hover:border-[var(--clavion-accent)] text-[var(--clavion-ink)] font-medium"
                    >
                      <span>Open</span>
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function FfmpegCommandBuilderView() {
  const [cat, setCat] = useState<FfmpegCategory>('All');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [vars, setVars] = useState<FfmpegRecipeVars>({
    input: 'input.mp4',
    output: 'output.mp4',
    start: '00:00:05',
    duration: '30',
    crf: '18',
    subFile: 'captions.srt',
    lutFile: 'grade.cube',
    musicFile: 'music.mp3',
  });

  const visibleRecipes = useMemo(
    () => (cat === 'All' ? FFMPEG_RECIPES : FFMPEG_RECIPES.filter((r) => r.category === cat)),
    [cat],
  );

  const handleCopy = async (id: string, cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1600);
    } catch {
      // Clipboard blocked
    }
  };

  const handleDownloadPack = () => {
    const lines = [
      '#!/usr/bin/env bash',
      '# Clavion AI — Pro FFmpeg Editing Recipes',
      '# Review and uncomment the line you need before running.',
      '',
      ...FFMPEG_RECIPES.map((r) => `# ${r.title} (${r.category})\n# ${r.description}\n# ${r.build(vars)}\n`),
    ];
    downloadTextFile(lines.join('\n'), 'clavion-ffmpeg-recipes.sh', 'text/plain;charset=utf-8');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--clavion-ink-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <Terminal className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />
          <span>Edit your filenames below — all {FFMPEG_RECIPES.length} commands update live.</span>
        </span>
        <button
          type="button"
          onClick={handleDownloadPack}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] text-[11.5px] font-medium text-[var(--clavion-ink)] cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Download .sh pack</span>
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3.5">
        {[
          { key: 'input', label: 'Input clip' },
          { key: 'output', label: 'Output file' },
          { key: 'start', label: 'Start (HH:MM:SS)' },
          { key: 'duration', label: 'Duration (sec)' },
          { key: 'crf', label: 'Quality CRF (18–28)' },
          { key: 'subFile', label: 'Subtitle (.srt)' },
          { key: 'lutFile', label: 'Color LUT (.cube)' },
          { key: 'musicFile', label: 'Music (.mp3)' },
        ].map((field) => (
          <label key={field.key} className="space-y-1">
            <span className="block text-[11px] font-medium text-[var(--clavion-ink-muted)]">
              {field.label}
            </span>
            <input
              type="text"
              value={vars[field.key as keyof FfmpegRecipeVars]}
              onChange={(e) => setVars((prev) => ({ ...prev, [field.key]: e.target.value }))}
              className="w-full h-8 px-2.5 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-xs font-mono text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
            />
          </label>
        ))}
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {FFMPEG_CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCat(c)}
            className={`px-2.5 py-1.5 rounded-lg text-[11.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              cat === c
                ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                : 'text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-hover)] hover:text-[var(--clavion-ink)]'
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="space-y-2.5 max-h-[54vh] overflow-y-auto pr-1">
        {visibleRecipes.map((recipe) => {
          const cmd = recipe.build(vars);
          return (
            <div
              key={recipe.id}
              className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3.5 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-[var(--clavion-ink)]">
                    {recipe.title}
                  </div>
                  <div className="text-[11.5px] text-[var(--clavion-ink-muted)]">
                    {recipe.description}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopy(recipe.id, cmd)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--clavion-border-strong)] bg-[var(--clavion-bg)] hover:border-[var(--clavion-accent)] text-[11px] font-medium text-[var(--clavion-ink)] shrink-0 cursor-pointer"
                >
                  {copiedId === recipe.id ? (
                    <>
                      <Check className="w-3 h-3 text-[var(--clavion-success)]" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="p-2.5 rounded-lg bg-[var(--clavion-bg)] border border-[var(--clavion-border)] text-[11px] font-mono text-[var(--clavion-ink)] overflow-x-auto whitespace-pre-wrap break-all leading-relaxed">
                {cmd}
              </pre>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface SubtitleGeneratorViewProps {
  script: string;
  onChangeScript: (next: string) => void;
}

export function SubtitleGeneratorView({ script, onChangeScript }: SubtitleGeneratorViewProps) {
  const [formatPreset, setFormatPreset] = useState<'youtube' | 'shorts'>('youtube');
  const [wpm, setWpm] = useState(145);
  const [offsetSec, setOffsetSec] = useState(0);
  const [copiedFmt, setCopiedFmt] = useState<'srt' | 'vtt' | null>(null);

  const cues = useMemo(
    () =>
      generateSubtitleCues(script, {
        wpm,
        maxCharsPerLine: formatPreset === 'shorts' ? 24 : 42,
        maxLinesPerCue: formatPreset === 'shorts' ? 1 : 2,
        offsetSec,
      }),
    [script, wpm, formatPreset, offsetSec],
  );

  const srtText = useMemo(() => formatAsSrt(cues), [cues]);
  const vttText = useMemo(() => formatAsVtt(cues), [cues]);
  const totalSec = cues.length > 0 ? cues[cues.length - 1].endSec : 0;

  const handleCopy = async (fmt: 'srt' | 'vtt') => {
    const content = fmt === 'srt' ? srtText : vttText;
    if (!content) return;
    try {
      await navigator.clipboard.writeText(content);
      setCopiedFmt(fmt);
      setTimeout(() => setCopiedFmt(null), 1600);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="text-xs font-semibold text-[var(--clavion-ink)]">
            Script (English or বাংলা)
          </label>
          <div className="flex items-center gap-1 bg-[var(--clavion-surface)] p-0.5 rounded-lg border border-[var(--clavion-border)]">
            <button
              type="button"
              onClick={() => setFormatPreset('youtube')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
                formatPreset === 'youtube'
                  ? 'bg-[var(--clavion-surface-elevated)] text-[var(--clavion-ink)] shadow-sm'
                  : 'text-[var(--clavion-ink-muted)]'
              }`}
            >
              YouTube 16:9
            </button>
            <button
              type="button"
              onClick={() => setFormatPreset('shorts')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
                formatPreset === 'shorts'
                  ? 'bg-[var(--clavion-surface-elevated)] text-[var(--clavion-ink)] shadow-sm'
                  : 'text-[var(--clavion-ink-muted)]'
              }`}
            >
              Shorts / Reels
            </button>
          </div>
        </div>

        <textarea
          rows={9}
          value={script}
          onChange={(e) => onChangeScript(e.target.value)}
          placeholder="Paste your narration script here — English or বাংলা (। supported). Timed SRT & WebVTT captions generate instantly on your device."
          className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3 text-xs leading-relaxed text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
        />

        <div className="grid grid-cols-2 gap-3 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3.5 text-xs">
          <label className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-[var(--clavion-ink-muted)]">
              <span>Speaking pace</span>
              <span className="tabular-nums font-medium text-[var(--clavion-ink)]">{wpm} WPM</span>
            </div>
            <input
              type="range"
              min={100}
              max={220}
              step={5}
              value={wpm}
              onChange={(e) => setWpm(Number(e.target.value))}
              className="w-full accent-[var(--clavion-accent)]"
            />
          </label>
          <label className="space-y-1">
            <span className="block text-[11px] text-[var(--clavion-ink-muted)]">
              Start delay (sec)
            </span>
            <input
              type="number"
              min={0}
              max={600}
              step={0.5}
              value={offsetSec}
              onChange={(e) => setOffsetSec(Math.max(0, Number(e.target.value) || 0))}
              className="w-full h-8 px-2.5 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-xs tabular-nums text-[var(--clavion-ink)] focus:outline-none"
            />
          </label>
        </div>

        <p className="text-[11px] text-[var(--clavion-ink-subtle)] leading-relaxed">
          Need millisecond word-level sync directly from an MP3/MP4? Grab{' '}
          <strong className="text-[var(--clavion-ink)]">faster-whisper</strong>,{' '}
          <strong className="text-[var(--clavion-ink)]">WhisperX</strong>, or{' '}
          <strong className="text-[var(--clavion-ink)]">Subtitle Edit</strong> from the Free Resources tab.
        </p>
      </div>

      <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 flex flex-col gap-3 max-h-[58vh]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-[var(--clavion-ink-muted)] tabular-nums">
            <strong className="text-[var(--clavion-ink)]">{cues.length} cues</strong> ·{' '}
            {formatTimecode(totalSec, ',').slice(0, 8)} total
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={cues.length === 0}
              onClick={() => void handleCopy('srt')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--clavion-border-strong)] bg-[var(--clavion-bg)] hover:border-[var(--clavion-accent)] disabled:opacity-45 text-[11px] font-medium text-[var(--clavion-ink)] cursor-pointer"
            >
              {copiedFmt === 'srt' ? <Check className="w-3 h-3 text-[var(--clavion-success)]" /> : <Copy className="w-3 h-3" />}
              <span>{copiedFmt === 'srt' ? 'Copied' : 'Copy SRT'}</span>
            </button>
            <button
              type="button"
              disabled={cues.length === 0}
              onClick={() => downloadTextFile(srtText, 'captions.srt', 'text/plain;charset=utf-8')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] disabled:opacity-45 text-[11px] font-medium text-[var(--clavion-accent-contrast)] cursor-pointer"
            >
              <Download className="w-3 h-3" />
              <span>.srt</span>
            </button>
            <button
              type="button"
              disabled={cues.length === 0}
              onClick={() => downloadTextFile(vttText, 'captions.vtt', 'text/vtt;charset=utf-8')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--clavion-border-strong)] bg-[var(--clavion-bg)] hover:border-[var(--clavion-accent)] disabled:opacity-45 text-[11px] font-medium text-[var(--clavion-ink)] cursor-pointer"
            >
              <Download className="w-3 h-3" />
              <span>.vtt</span>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto space-y-2 pr-1">
          {cues.length === 0 ? (
            <div className="py-16 text-center text-xs text-[var(--clavion-ink-subtle)]">
              Type or paste a script on the left to preview timed captions live.
            </div>
          ) : (
            cues.map((cue) => (
              <div
                key={cue.index}
                className="rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-2.5 text-xs space-y-1"
              >
                <div className="text-[11px] font-mono tabular-nums text-[var(--clavion-accent-ink)]">
                  #{cue.index} · {formatTimecode(cue.startSec, ',')} → {formatTimecode(cue.endSec, ',')}
                </div>
                <div className="text-[var(--clavion-ink)] whitespace-pre-wrap leading-snug">
                  {cue.text}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
