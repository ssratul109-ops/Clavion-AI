import {
  Check,
  Copy,
  Download,
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  PanelRightOpen,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Video,
  Volume2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import type {
  ArtifactItem,
  VideoEditingProject,
  VideoEditingSceneItem,
} from '../types/clavion';
import { authFetch } from '../lib/adminApi';
import {
  HyperframesPreview,
  injectLocalMediaIntoHyperframesHtml,
} from './HyperframesPreview';
import {
  FfmpegCommandBuilderView,
  SubtitleGeneratorView,
  VideoResourcesLibraryView,
} from './VideoResourcesHub';
import { FREE_VIDEO_RESOURCES } from '../data/videoResources';

interface VideoEditorPanelProps {
  onClose?: () => void;
  onOpenArtifact?: (artifact: ArtifactItem) => void;
  onSendPromptToChat?: (prompt: string) => void;
}

const DEFAULT_COLOR_PRESETS = [
  { id: 'deep-contrast', label: 'Deep Contrast' },
  { id: 'warm-daylight', label: 'Warm Daylight' },
  { id: 'clean-studio', label: 'Clean Studio' },
  { id: 'night-lift', label: 'Night Lift' },
  { id: 'muted-editorial', label: 'Muted Editorial' },
  { id: 'vintage-wash', label: 'Vintage Wash' },
  { id: 'vhs-playback', label: 'VHS Playback' },
  { id: 'home-movie-8mm', label: '8mm Home Movie' },
  { id: 'bright-pop', label: 'Bright Pop' },
  { id: 'mono-clean', label: 'Monochrome Clean' },
];

const DEFAULT_VFX_NODES = [
  { id: '', label: 'None (Clean Lens)' },
  { id: 'fractal-noise', label: 'Fractal Atmospheric Mist' },
  { id: 'wave-warp', label: 'Wave Dream Warp' },
  { id: 'noise', label: 'Cinema Film Grain' },
  { id: 'displacement-map', label: 'Refractive Displacement' },
  { id: 'luma-matte', label: 'Luma Soft Matte' },
];

export function VideoEditorPanel({
  onClose,
  onOpenArtifact,
  onSendPromptToChat,
}: VideoEditorPanelProps) {
  const [studioTab, setStudioTab] = useState<'studio' | 'resources' | 'ffmpeg' | 'captions'>('studio');
  const [script, setScript] = useState('');
  const [voiceoverInfo, setVoiceoverInfo] = useState('');
  const [instructions, setInstructions] = useState(
    'Create a high-retention video with dynamic scene changes, cinematic light leaks, color grading, and smooth audio ducking.',
  );
  const [aspectRatio, setAspectRatio] = useState('16:9 (YouTube)');
  const [styleVibe, setStyleVibe] = useState('Cinematic Obsidian & Teal & Orange');
  const [gradingPreset, setGradingPreset] = useState('deep-contrast');
  const [vfxId, setVfxId] = useState('');

  const [colorPresets, setColorPresets] = useState(DEFAULT_COLOR_PRESETS);
  const [vfxNodes, setVfxNodes] = useState(DEFAULT_VFX_NODES);

  const [images, setImages] = useState<Array<{ name: string; description: string; localUrl?: string }>>([
    { name: 'hook_intro_bg.jpg', description: 'Atmospheric opening keyframe visual' },
    { name: 'climax_reveal.png', description: 'High-contrast focal reveal scene' },
  ]);
  const [videos, setVideos] = useState<Array<{ name: string; durationSec: number; localUrl?: string }>>([
    { name: 'b_roll_establishing.mp4', durationSec: 6 },
    { name: 'motion_cutaway.mp4', durationSec: 4 },
  ]);
  const [audioTracks, setAudioTracks] = useState<Array<{ name: string; localUrl?: string }>>([]);

  const [newImageName, setNewImageName] = useState('');
  const [newVideoName, setNewVideoName] = useState('');
  const [loading, setLoading] = useState(false);
  const [recompiling, setRecompiling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedMarkdown, setCopiedMarkdown] = useState(false);
  const [projectResult, setProjectResult] = useState<VideoEditingProject | null>(null);
  const [resultView, setResultView] = useState<'player' | 'timeline'>('player');

  const imageUploadRef = useRef<HTMLInputElement | null>(null);
  const videoUploadRef = useRef<HTMLInputElement | null>(null);
  const audioUploadRef = useRef<HTMLInputElement | null>(null);
  const objectUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    let active = true;
    fetch('/api/video/hyperframes/presets')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { colorPresets?: Array<{ id: string; label: string }>; vfxNodes?: Array<{ id: string; label: string }> } | null) => {
        if (!active || !data) return;
        if (Array.isArray(data.colorPresets) && data.colorPresets.length > 0) {
          setColorPresets(data.colorPresets);
        }
        if (Array.isArray(data.vfxNodes) && data.vfxNodes.length > 0) {
          setVfxNodes([{ id: '', label: 'None (Clean Lens)' }, ...data.vfxNodes]);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
      for (const u of objectUrlsRef.current) {
        URL.revokeObjectURL(u);
      }
      objectUrlsRef.current = [];
    };
  }, []);

  const totalAssetsCount = images.length + videos.length;

  const localAssetMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const img of images) {
      if (img.localUrl) map[img.name] = img.localUrl;
    }
    for (const vid of videos) {
      if (vid.localUrl) map[vid.name] = vid.localUrl;
    }
    return map;
  }, [images, videos]);

  const playableHyperframesHtml = useMemo(() => {
    if (!projectResult?.hyperframesHtml) return '';
    return injectLocalMediaIntoHyperframesHtml(
      projectResult.hyperframesHtml,
      localAssetMap,
      audioTracks[0]?.localUrl,
    );
  }, [projectResult?.hyperframesHtml, localAssetMap, audioTracks]);

  const handleImageFilesPicked = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setImages((prev) => {
      const remaining = Math.max(0, 50 - prev.length);
      return [
        ...prev,
        ...files.slice(0, remaining).map((f) => {
          const url = URL.createObjectURL(f);
          objectUrlsRef.current.push(url);
          return {
            name: f.name,
            description: `Uploaded image (${(f.size / 1024).toFixed(0)} KB)`,
            localUrl: url,
          };
        }),
      ];
    });
    e.target.value = '';
  };

  const handleVideoFilesPicked = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setVideos((prev) => {
      const remaining = Math.max(0, 50 - prev.length);
      return [
        ...prev,
        ...files.slice(0, remaining).map((f) => {
          const url = URL.createObjectURL(f);
          objectUrlsRef.current.push(url);
          return {
            name: f.name,
            durationSec: 5,
            localUrl: url,
          };
        }),
      ];
    });
    e.target.value = '';
  };

  const handleAudioFilesPicked = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const mapped = files.map((f) => {
      const url = URL.createObjectURL(f);
      objectUrlsRef.current.push(url);
      return { name: f.name, localUrl: url };
    });
    setAudioTracks((prev) => [...prev, ...mapped].slice(0, 20));
    setVoiceoverInfo((prev) => {
      const joined = files.map((f) => f.name).join(', ');
      return prev.trim() ? `${prev.trim()} · Audio files: ${joined}` : `Voiceover audio tracks: ${joined}`;
    });
    e.target.value = '';
  };

  const handleAddImage = () => {
    if (!newImageName.trim() || images.length >= 50) return;
    setImages((prev) => [...prev, { name: newImageName.trim(), description: 'Custom image asset' }]);
    setNewImageName('');
  };

  const handleAddVideo = () => {
    if (!newVideoName.trim() || videos.length >= 50) return;
    setVideos((prev) => [...prev, { name: newVideoName.trim(), durationSec: 5 }]);
    setNewVideoName('');
  };

  const handleProduceEdit = async () => {
    if (!script.trim() || script.trim().length < 5) {
      setError('Please enter at least 5 characters of script or voiceover dialogue.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/video/edit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          script,
          voiceoverInfo,
          instructions,
          aspectRatio,
          styleVibe,
          gradingPreset,
          vfxId: vfxId || undefined,
          images: images.map(({ name, description }) => ({ name, description })),
          videos: videos.map(({ name, durationSec }) => ({ name, durationSec })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to produce AI video edit.');
      }
      setProjectResult(data.project);
      setResultView(data.project?.hyperframesHtml ? 'player' : 'timeline');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Video editing failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRecompileHyperframes = async (nextPreset: string, nextVfx: string) => {
    setGradingPreset(nextPreset);
    setVfxId(nextVfx);
    if (!projectResult) return;
    setRecompiling(true);
    try {
      const res = await authFetch('/api/video/hyperframes/compile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project: projectResult,
          gradingPreset: nextPreset,
          vfxId: nextVfx || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.hyperframesHtml) {
        setProjectResult((prev) =>
          prev
            ? {
                ...prev,
                hyperframesHtml: data.hyperframesHtml,
                hyperframesStats: data.hyperframesStats,
              }
            : prev,
        );
      }
    } catch {
      // Keep current rendered build
    } finally {
      setRecompiling(false);
    }
  };

  const buildMarkdownExport = (proj: VideoEditingProject) => {
    const lines = [
      `# ${proj.projectTitle}`,
      `Duration: ${proj.totalEstimatedDuration} · Format: ${proj.aspectRatio} · Vibe: ${proj.styleVibe}`,
      `Audio Mixing: ${proj.audioDuckingNote}`,
      '',
      '## Scene-by-Scene Timeline',
      ...proj.scenes.map(
        (s) =>
          `### Scene ${s.sceneNumber} (${s.timecode}) — [${s.assetType}] ${s.assetName}\n- Narration: "${s.scriptSnippet}"\n- Voice Cue: ${s.voiceoverCue}\n- Transition: ${s.selectedTransition} · Effect: ${s.selectedEffect} · Grade: ${s.colorGrade}\n- Motion: ${s.motionInstruction}`,
      ),
      '',
      '## Production Notes',
      proj.renderedMarkdownScript || '',
    ];
    return lines.join('\n');
  };

  const handleCopyTimeline = async () => {
    if (!projectResult) return;
    try {
      await navigator.clipboard.writeText(buildMarkdownExport(projectResult));
      setCopiedMarkdown(true);
      setTimeout(() => setCopiedMarkdown(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDownloadTimeline = (format: 'md' | 'json' | 'html') => {
    if (!projectResult) return;
    const content =
      format === 'html'
        ? playableHyperframesHtml || projectResult.hyperframesHtml || ''
        : format === 'json'
          ? JSON.stringify(projectResult, null, 2)
          : buildMarkdownExport(projectResult);
    if (!content) return;
    const mime =
      format === 'html'
        ? 'text/html;charset=utf-8'
        : format === 'json'
          ? 'application/json'
          : 'text/markdown';
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download =
      format === 'html' ? 'clavion-hyperframes-film.html' : `clavion-video-timeline.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="w-full space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--clavion-border)] pb-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[var(--clavion-accent-soft)] flex items-center justify-center shrink-0">
            <Film className="w-4 h-4 text-[var(--clavion-accent-ink)]" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-[var(--clavion-ink)] truncate">
              Video Editing Studio
            </h2>
            <p className="text-xs text-[var(--clavion-ink-muted)] truncate">
              AI HyperFrames timeline, {FREE_VIDEO_RESOURCES.length} verified free GitHub &amp; asset resources, FFmpeg recipes &amp; instant SRT/VTT captions.
            </p>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] px-3 py-1.5 rounded-lg bg-[var(--clavion-surface)] border border-[var(--clavion-border)] cursor-pointer shrink-0"
          >
            Done
          </button>
        )}
      </div>

      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar border-b border-[var(--clavion-border)] pb-2.5">
        {([
          { id: 'studio', label: 'AI Film Studio' },
          { id: 'resources', label: `Free Resources (${FREE_VIDEO_RESOURCES.length})` },
          { id: 'ffmpeg', label: 'FFmpeg Builder' },
          { id: 'captions', label: 'SRT / VTT Captions' },
        ] as const).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setStudioTab(t.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              studioTab === t.id
                ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                : 'text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-hover)] hover:text-[var(--clavion-ink)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {studioTab === 'resources' && (
        <VideoResourcesLibraryView
          onSendPromptToChat={
            onSendPromptToChat
              ? (prompt) => {
                  onSendPromptToChat(prompt);
                  onClose?.();
                }
              : undefined
          }
        />
      )}

      {studioTab === 'ffmpeg' && <FfmpegCommandBuilderView />}

      {studioTab === 'captions' && (
        <SubtitleGeneratorView script={script} onChangeScript={setScript} />
      )}

      {studioTab === 'studio' && (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Left Column: Inputs & Real File Pickers */}
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--clavion-ink)] mb-1">
              Script / Voiceover Dialogue <span className="text-[var(--clavion-accent-ink)]">*</span>
            </label>
            <textarea
              rows={4}
              value={script}
              onChange={(e) => setScript(e.target.value)}
              placeholder="Paste your narration script or voiceover dialogue here..."
              className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3 text-xs text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
            />
          </div>

          <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--clavion-ink)] flex items-center gap-1.5">
                <Volume2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                Voiceover Audio ({audioTracks.length}/20)
              </span>
              <input
                ref={audioUploadRef}
                type="file"
                multiple
                accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg"
                onChange={handleAudioFilesPicked}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => audioUploadRef.current?.click()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] hover:border-[var(--clavion-accent)] text-[11px] font-medium text-[var(--clavion-ink)] cursor-pointer"
              >
                <Upload className="w-3 h-3" />
                <span>Add MP3 / WAV</span>
              </button>
            </div>
            {audioTracks.length > 0 && (
              <div className="flex flex-wrap gap-1.5 text-[11px] text-[var(--clavion-ink-muted)]">
                {audioTracks.map((track, idx) => (
                  <span
                    key={`${track.name}_${idx}`}
                    className="inline-flex items-center gap-1 bg-[var(--clavion-surface-subtle)] px-2 py-0.5 rounded-md border border-[var(--clavion-border)]"
                  >
                    <span className="truncate max-w-[160px]">{track.name}</span>
                  </span>
                ))}
              </div>
            )}
            <input
              type="text"
              value={voiceoverInfo}
              onChange={(e) => setVoiceoverInfo(e.target.value)}
              placeholder="e.g., Deep narrative voiceover, duck background track to -18dB during speech"
              className="w-full rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] px-3 py-1.5 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--clavion-ink)] mb-1">
              Custom Editing &amp; Effects Instructions
            </label>
            <input
              type="text"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="e.g., Fast-paced cuts, epic light leaks, cinematic color grading, zoom punch on hooks"
              className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--clavion-ink)] mb-1">
                Aspect Ratio
              </label>
              <select
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value)}
                className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2 text-xs text-[var(--clavion-ink)] focus:outline-none"
              >
                <option value="16:9 (YouTube)">16:9 (YouTube / Desktop)</option>
                <option value="9:16 (Shorts / Reels / TikTok)">9:16 (Shorts / Reels / TikTok)</option>
                <option value="1:1 (Square Post)">1:1 (Square Post)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--clavion-ink)] mb-1">
                Style Vibe
              </label>
              <select
                value={styleVibe}
                onChange={(e) => setStyleVibe(e.target.value)}
                className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2 text-xs text-[var(--clavion-ink)] focus:outline-none"
              >
                <option value="Cinematic Obsidian & Teal & Orange">Cinematic Obsidian</option>
                <option value="Cyberpunk Neon High-Energy">Cyberpunk Neon</option>
                <option value="Minimalist Documentary">Minimalist Documentary</option>
                <option value="Dark Supernatural & Mysterious">Dark Supernatural</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--clavion-ink)] mb-1">
                HyperFrames Color LUT
              </label>
              <select
                value={gradingPreset}
                onChange={(e) => void handleRecompileHyperframes(e.target.value, vfxId)}
                className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2 text-xs text-[var(--clavion-ink)] focus:outline-none"
              >
                {colorPresets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--clavion-ink)] mb-1">
                WebGL2 VFX Shader
              </label>
              <select
                value={vfxId}
                onChange={(e) => void handleRecompileHyperframes(gradingPreset, e.target.value)}
                className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2 text-xs text-[var(--clavion-ink)] focus:outline-none"
              >
                {vfxNodes.map((v) => (
                  <option key={v.id || 'none'} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Image Assets Manager with Real File Picker */}
          <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--clavion-ink)] flex items-center gap-1.5 tabular-nums">
                <ImageIcon className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                Image Assets ({images.length}/50 · {totalAssetsCount} total)
              </span>
              <input
                ref={imageUploadRef}
                type="file"
                multiple
                accept="image/*"
                onChange={handleImageFilesPicked}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => imageUploadRef.current?.click()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] hover:border-[var(--clavion-accent)] text-[11px] font-medium text-[var(--clavion-ink)] cursor-pointer"
              >
                <Upload className="w-3 h-3" />
                <span>Upload Images</span>
              </button>
            </div>
            <div className="space-y-1.5 max-h-28 overflow-y-auto pr-1">
              {images.map((img, idx) => (
                <div
                  key={`${img.name}_${idx}`}
                  className="flex items-center justify-between bg-[var(--clavion-surface-elevated)] px-2.5 py-1.5 rounded-lg border border-[var(--clavion-border)] text-xs"
                >
                  <span className="truncate font-medium text-[var(--clavion-ink)]">
                    {img.localUrl ? '● ' : ''}
                    {img.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label={`Remove ${img.name}`}
                    className="p-0.5 text-[var(--clavion-ink-subtle)] hover:text-rose-500 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newImageName}
                onChange={(e) => setNewImageName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddImage();
                }}
                placeholder="Or type image filename (e.g. bg1.jpg)"
                className="flex-1 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] px-2.5 py-1.5 text-xs text-[var(--clavion-ink)] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddImage}
                className="px-3 py-1.5 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface-subtle)] hover:border-[var(--clavion-accent)] text-[var(--clavion-ink)] text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
          </div>

          {/* Video Clips Manager with Real File Picker */}
          <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--clavion-ink)] flex items-center gap-1.5 tabular-nums">
                <Video className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                Video Clips ({videos.length}/50)
              </span>
              <input
                ref={videoUploadRef}
                type="file"
                multiple
                accept="video/*,.mp4,.webm,.mov,.mkv"
                onChange={handleVideoFilesPicked}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => videoUploadRef.current?.click()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] hover:border-[var(--clavion-accent)] text-[11px] font-medium text-[var(--clavion-ink)] cursor-pointer"
              >
                <Upload className="w-3 h-3" />
                <span>Upload Clips</span>
              </button>
            </div>
            <div className="space-y-1.5 max-h-28 overflow-y-auto pr-1">
              {videos.map((vid, idx) => (
                <div
                  key={`${vid.name}_${idx}`}
                  className="flex items-center justify-between bg-[var(--clavion-surface-elevated)] px-2.5 py-1.5 rounded-lg border border-[var(--clavion-border)] text-xs"
                >
                  <span className="truncate font-medium text-[var(--clavion-ink)]">
                    {vid.localUrl ? '● ' : ''}
                    {vid.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => setVideos((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label={`Remove ${vid.name}`}
                    className="p-0.5 text-[var(--clavion-ink-subtle)] hover:text-rose-500 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newVideoName}
                onChange={(e) => setNewVideoName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddVideo();
                }}
                placeholder="Or type video filename (e.g. clip1.mp4)"
                className="flex-1 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] px-2.5 py-1.5 text-xs text-[var(--clavion-ink)] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddVideo}
                className="px-3 py-1.5 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface-subtle)] hover:border-[var(--clavion-accent)] text-[var(--clavion-ink)] text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void handleProduceEdit()}
            className="w-full py-2.5 px-4 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] font-semibold text-xs inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Assembling HyperFrames film &amp; timeline…</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Generate HyperFrames Film &amp; Timeline</span>
              </>
            )}
          </button>
          {error && <p className="text-xs text-[var(--clavion-error-accent)] text-center">{error}</p>}
        </div>

        {/* Right Column: HyperFrames Player & Edit Decision Timeline */}
        <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-4 overflow-y-auto max-h-[72vh]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setResultView('player')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                  resultView === 'player'
                    ? 'bg-[var(--clavion-accent-soft)] border-[var(--clavion-accent)] text-[var(--clavion-accent-ink)]'
                    : 'border-transparent text-[var(--clavion-ink-muted)]'
                }`}
              >
                <Play className="w-3.5 h-3.5" />
                <span>HyperFrames Player</span>
              </button>
              <button
                type="button"
                onClick={() => setResultView('timeline')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                  resultView === 'timeline'
                    ? 'bg-[var(--clavion-accent-soft)] border-[var(--clavion-accent)] text-[var(--clavion-accent-ink)]'
                    : 'border-transparent text-[var(--clavion-ink-muted)]'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Timeline EDL</span>
              </button>
            </div>

            {projectResult && (
              <div className="flex flex-wrap items-center gap-1.5">
                {playableHyperframesHtml && (
                  <button
                    type="button"
                    onClick={() => handleDownloadTimeline('html')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--clavion-accent)]/50 bg-[var(--clavion-accent-soft)] text-[11px] font-semibold text-[var(--clavion-accent-ink)] cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>Film (.html)</span>
                  </button>
                )}
                {playableHyperframesHtml && onOpenArtifact && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenArtifact({
                        id: `hyperframes_${Date.now()}`,
                        title: projectResult.projectTitle || 'HyperFrames Film',
                        kind: 'html',
                        content: playableHyperframesHtml,
                        language: 'html',
                      });
                      onClose?.();
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] hover:border-[var(--clavion-accent)] text-[11px] font-medium text-[var(--clavion-ink)] cursor-pointer"
                  >
                    <PanelRightOpen className="w-3 h-3" />
                    <span>Canvas</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleCopyTimeline()}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] hover:border-[var(--clavion-accent)] text-[11px] font-medium text-[var(--clavion-ink)] cursor-pointer"
                >
                  {copiedMarkdown ? (
                    <Check className="w-3 h-3 text-[var(--clavion-success)]" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>{copiedMarkdown ? 'Copied' : 'EDL'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadTimeline('json')}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] hover:border-[var(--clavion-accent)] text-[11px] font-medium text-[var(--clavion-ink)] cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>JSON</span>
                </button>
              </div>
            )}
          </div>

          {!projectResult ? (
            <div className="h-72 flex flex-col items-center justify-center text-center p-6 text-[var(--clavion-ink-muted)] border border-dashed border-[var(--clavion-border)] rounded-xl">
              <Film className="w-7 h-7 opacity-40 mb-2" />
              <p className="text-xs max-w-xs leading-relaxed">
                Add your script, up to 50 images/clips, and voiceover audio on the left — Clavion compiles a real seekable HyperFrames film &amp; timeline.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {resultView === 'player' && playableHyperframesHtml && (
                <div className="space-y-2">
                  <HyperframesPreview
                    html={playableHyperframesHtml}
                    aspectRatio={projectResult.aspectRatio}
                    title={projectResult.projectTitle}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--clavion-ink-muted)] px-1">
                    <span>
                      {recompiling
                        ? 'Recompiling LUT / VFX shader…'
                        : `HyperFrames ${projectResult.hyperframesStats?.resolution || 'HD'} · Grade: ${projectResult.hyperframesStats?.gradingPreset || gradingPreset}`}
                    </span>
                    {projectResult.hyperframesStats && (
                      <span className="tabular-nums">
                        {projectResult.hyperframesStats.sceneCount} scenes · {projectResult.hyperframesStats.durationSec}s
                      </span>
                    )}
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-[var(--clavion-accent)]/30 bg-[var(--clavion-accent-soft)] p-3 space-y-1">
                <div className="font-semibold text-xs text-[var(--clavion-ink)]">
                  {projectResult.projectTitle}
                </div>
                <div className="flex flex-wrap gap-2 text-[11px] text-[var(--clavion-ink-muted)] tabular-nums">
                  <span>Duration: {projectResult.totalEstimatedDuration}</span>
                  <span aria-hidden="true">·</span>
                  <span>Format: {projectResult.aspectRatio}</span>
                  <span aria-hidden="true">·</span>
                  <span>Vibe: {projectResult.styleVibe}</span>
                </div>
                {projectResult.audioDuckingNote && (
                  <div className="text-[11px] text-[var(--clavion-ink-muted)] pt-0.5">
                    Audio Mix: {projectResult.audioDuckingNote}
                  </div>
                )}
              </div>

              {(resultView === 'timeline' || !playableHyperframesHtml) && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[var(--clavion-ink)]">
                    Scenes &amp; Transition Sequence
                  </div>
                  {projectResult.scenes.map((scene: VideoEditingSceneItem) => (
                    <div
                      key={scene.sceneNumber}
                      className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] p-3 space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2 font-semibold text-[var(--clavion-ink)]">
                        <span className="tabular-nums">
                          Scene {scene.sceneNumber} · {scene.timecode}
                        </span>
                        <span className="text-[11px] font-medium text-[var(--clavion-accent-ink)] truncate">
                          {scene.assetType}: {scene.assetName}
                        </span>
                      </div>
                      <p className="text-[var(--clavion-ink-muted)] leading-relaxed">
                        “{scene.scriptSnippet}”
                      </p>
                      <div className="flex flex-wrap gap-2 pt-1 text-[11px] text-[var(--clavion-ink-subtle)]">
                        <span>
                          Transition: <strong className="text-[var(--clavion-ink)]">{scene.selectedTransition}</strong>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Effect: <strong className="text-[var(--clavion-ink)]">{scene.selectedEffect}</strong>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Grade: <strong className="text-[var(--clavion-ink)]">{scene.colorGrade}</strong>
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--clavion-ink-muted)]">
                        Motion: {scene.motionInstruction}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-1.5 text-xs pt-2 border-t border-[var(--clavion-border)]">
                <div className="font-semibold text-[var(--clavion-ink)]">
                  Applied Effects &amp; Transitions Summary
                </div>
                <p className="text-[11.5px] text-[var(--clavion-ink-muted)] leading-relaxed">
                  <strong>Effects:</strong> {projectResult.appliedFreeEffects.join(' · ')}
                </p>
                <p className="text-[11.5px] text-[var(--clavion-ink-muted)] leading-relaxed">
                  <strong>Transitions:</strong> {projectResult.appliedTransitions.join(' · ')}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
      )}
    </div>
  );
}
