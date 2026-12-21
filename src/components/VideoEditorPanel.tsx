import {
  Archive,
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
  Square,
  Subtitles,
  Trash2,
  Video,
  Volume2,
  Wand2,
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
import {
  buildProductionBundleZip,
  buildUnifiedFfmpegMasteringScript,
  decodeBase64AudioToBlob,
  renderBlendedVideo,
  svgMarkupToDataUrl,
  type RenderedVideoOutput,
} from '../lib/videoRenderEngine';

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

function triggerBrowserDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}

export function VideoEditorPanel({
  onClose,
  onOpenArtifact,
  onSendPromptToChat,
}: VideoEditorPanelProps) {
  const [studioTab, setStudioTab] = useState<'studio' | 'resources' | 'ffmpeg' | 'captions'>('studio');
  const [script, setScript] = useState('');
  const [voiceoverInfo, setVoiceoverInfo] = useState('');
  const [instructions, setInstructions] = useState(
    'Create a high-retention video with dynamic scene changes, cinematic color grading, synced captions, and smooth audio ducking.',
  );
  const [aspectRatio, setAspectRatio] = useState('16:9 (YouTube)');
  const [styleVibe, setStyleVibe] = useState('Cinematic Obsidian & Teal & Orange');
  const [gradingPreset, setGradingPreset] = useState('deep-contrast');
  const [vfxId, setVfxId] = useState('noise');

  // Unified One-Click Blend Pipeline Switches
  const [autoVoiceover, setAutoVoiceover] = useState(true);
  const [autoSceneArt, setAutoSceneArt] = useState(true);
  const [burnSubtitles, setBurnSubtitles] = useState(true);
  const [addAmbientMusic, setAddAmbientMusic] = useState(true);
  const [addTransitionSfx, setAddTransitionSfx] = useState(true);
  const [renderRealVideo, setRenderRealVideo] = useState(true);

  const [colorPresets, setColorPresets] = useState(DEFAULT_COLOR_PRESETS);
  const [vfxNodes, setVfxNodes] = useState(DEFAULT_VFX_NODES);

  const [images, setImages] = useState<Array<{ name: string; description: string; localUrl?: string }>>([]);
  const [videos, setVideos] = useState<Array<{ name: string; durationSec: number; localUrl?: string }>>([]);
  const [audioTracks, setAudioTracks] = useState<
    Array<{ name: string; localUrl?: string; blob?: Blob; ext?: string }>
  >([]);

  const [newImageName, setNewImageName] = useState('');
  const [newVideoName, setNewVideoName] = useState('');
  const [loading, setLoading] = useState(false);
  const [renderProgress, setRenderProgress] = useState<{ pct: number; label: string } | null>(null);
  const [recompiling, setRecompiling] = useState(false);
  const [exportingZip, setExportingZip] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedMarkdown, setCopiedMarkdown] = useState(false);
  const [projectResult, setProjectResult] = useState<VideoEditingProject | null>(null);
  const [renderedVideo, setRenderedVideo] = useState<RenderedVideoOutput | null>(null);
  const [resultView, setResultView] = useState<'video' | 'player' | 'captions' | 'timeline'>('video');

  const imageUploadRef = useRef<HTMLInputElement | null>(null);
  const videoUploadRef = useRef<HTMLInputElement | null>(null);
  const audioUploadRef = useRef<HTMLInputElement | null>(null);
  const liveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const blendAbortRef = useRef<AbortController | null>(null);
  const objectUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    let active = true;
    fetch('/api/video/hyperframes/presets')
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            colorPresets?: Array<{ id: string; label: string }>;
            vfxNodes?: Array<{ id: string; label: string }>;
          } | null,
        ) => {
          if (!active || !data) return;
          if (Array.isArray(data.colorPresets) && data.colorPresets.length > 0) {
            setColorPresets(data.colorPresets);
          }
          if (Array.isArray(data.vfxNodes) && data.vfxNodes.length > 0) {
            setVfxNodes([{ id: '', label: 'None (Clean Lens)' }, ...data.vfxNodes]);
          }
        },
      )
      .catch(() => undefined);
    return () => {
      active = false;
      blendAbortRef.current?.abort();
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
      const ext = f.name.split('.').pop()?.toLowerCase() || 'mp3';
      return { name: f.name, localUrl: url, blob: f, ext };
    });
    setAudioTracks((prev) => [...prev, ...mapped].slice(0, 20));
    setVoiceoverInfo((prev) => {
      const joined = files.map((f) => f.name).join(', ');
      return prev.trim()
        ? `${prev.trim()} · Audio files: ${joined}`
        : `Voiceover audio tracks: ${joined}`;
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

  const handleStopBlend = () => {
    blendAbortRef.current?.abort();
    blendAbortRef.current = null;
    setLoading(false);
    setRenderProgress(null);
  };

  const handleUnifiedBlendProduce = async () => {
    if (!script.trim() || script.trim().length < 5) {
      setError('Type or paste at least a short script or video idea (5+ chars) to blend everything.');
      return;
    }

    blendAbortRef.current?.abort();
    const ctrl = new AbortController();
    blendAbortRef.current = ctrl;

    setLoading(true);
    setError(null);
    setRenderedVideo(null);
    setRenderProgress({ pct: 4, label: 'Directing scenes, transitions & pacing…' });

    try {
      // 1. Direct timeline & scenes via /api/video/edit
      const editRes = await authFetch('/api/video/edit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: ctrl.signal,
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
      const editData = (await editRes.json().catch(() => ({}))) as {
        project?: VideoEditingProject;
        error?: string;
      };
      if (!editRes.ok || !editData.project) {
        throw new Error(editData.error || 'Failed to plan AI video timeline.');
      }
      const nextProject: VideoEditingProject = editData.project;
      setProjectResult(nextProject);

      if (ctrl.signal.aborted) return;

      // Collect all real asset URLs (uploaded files + auto-generated artwork if enabled)
      const assetRegistry: Record<string, { url: string; kind: 'image' | 'video' }> = {};
      for (const img of images) {
        if (img.localUrl) assetRegistry[img.name] = { url: img.localUrl, kind: 'image' };
      }
      for (const vid of videos) {
        if (vid.localUrl) assetRegistry[vid.name] = { url: vid.localUrl, kind: 'video' };
      }

      // 2. Auto-synthesize Studio AI Voiceover if enabled and no audio file uploaded
      let activeVoiceUrl = audioTracks[0]?.localUrl;
      if (autoVoiceover && !activeVoiceUrl) {
        setRenderProgress({ pct: 10, label: 'Generating natural AI voiceover narration…' });
        try {
          const isBangla = /[\u0980-\u09FF]/.test(script);
          const ttsRes = await authFetch('/api/audio/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: ctrl.signal,
            body: JSON.stringify({
              text: script.slice(0, 3200),
              voiceName: isBangla ? 'Aoede' : 'Kore',
              style: 'Warm, clear storytelling narrator with natural pacing',
              format: 'mp3',
            }),
          });
          if (ttsRes.ok) {
            const ttsJson = (await ttsRes.json()) as {
              audioBase64?: string;
              mimeType?: string;
              format?: string;
            };
            if (ttsJson.audioBase64) {
              const audioBlob = decodeBase64AudioToBlob(
                ttsJson.audioBase64,
                ttsJson.mimeType || 'audio/mpeg',
              );
              const audioUrl = URL.createObjectURL(audioBlob);
              objectUrlsRef.current.push(audioUrl);
              activeVoiceUrl = audioUrl;
              setAudioTracks([
                {
                  name: `ai_voiceover.${ttsJson.format || 'mp3'}`,
                  localUrl: audioUrl,
                  blob: audioBlob,
                  ext: ttsJson.format || 'mp3',
                },
              ]);
            }
          }
        } catch {
          // Graceful fallback: continue video render cleanly without TTS
        }
      }

      if (ctrl.signal.aborted) return;

      // 3. Auto-generate bespoke scene visuals for scenes missing local uploads (up to 3 key scenes)
      if (autoSceneArt && nextProject.scenes.length > 0) {
        const missingScenes = nextProject.scenes
          .filter((sc) => !assetRegistry[sc.assetName])
          .slice(0, 3);
        if (missingScenes.length > 0) {
          setRenderProgress({
            pct: 14,
            label: `Creating ${missingScenes.length} custom scene artworks…`,
          });
          const aspectToken = /9\s*:\s*16/i.test(aspectRatio)
            ? '1:1'
            : /1\s*:\s*1/i.test(aspectRatio)
              ? '1:1'
              : '16:9';
          await Promise.all(
            missingScenes.map(async (sc) => {
              try {
                const visRes = await authFetch('/api/studio/visual', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  signal: ctrl.signal,
                  body: JSON.stringify({
                    prompt: `${styleVibe} cinematic background visual for scene: ${sc.scriptSnippet}. Rich atmospheric lighting, zero clutter.`,
                    style: 'poster',
                    aspect: aspectToken,
                  }),
                });
                if (visRes.ok) {
                  const visData = (await visRes.json()) as { svg?: string };
                  if (visData.svg) {
                    const dataUrl = svgMarkupToDataUrl(visData.svg);
                    assetRegistry[sc.assetName] = { url: dataUrl, kind: 'image' };
                    setImages((prev) =>
                      prev.some((p) => p.name === sc.assetName)
                        ? prev
                        : [
                            ...prev,
                            {
                              name: sc.assetName,
                              description: 'AI-generated scene artwork',
                              localUrl: dataUrl,
                            },
                          ],
                    );
                  }
                }
              } catch {
                // Procedural cinema canvas handles missing scene seamlessly
              }
            }),
          );
        }
      }

      if (ctrl.signal.aborted) return;

      // 4. Blend visuals + LUT grade + transitions + VFX + captions + sound into ONE playable video
      if (renderRealVideo) {
        setResultView('video');
        const output = await renderBlendedVideo({
          project: nextProject,
          script,
          gradingPreset,
          vfxId,
          styleVibe,
          burnSubtitles,
          addAmbientBed: addAmbientMusic,
          addTransitionSfx,
          localAssets: assetRegistry,
          voiceoverAudioUrl: activeVoiceUrl,
          previewCanvas: liveCanvasRef.current,
          signal: ctrl.signal,
          onProgress: (pct, label) => setRenderProgress({ pct, label }),
        });
        objectUrlsRef.current.push(output.videoUrl);
        setRenderedVideo(output);
        setResultView('video');
      } else {
        setResultView(nextProject?.hyperframesHtml ? 'player' : 'timeline');
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError' || ctrl.signal.aborted) {
        setError(null);
      } else {
        setError(err instanceof Error ? err.message : 'Unified video blend failed.');
      }
    } finally {
      setLoading(false);
      setRenderProgress(null);
      blendAbortRef.current = null;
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
      const data = (await res.json().catch(() => ({}))) as {
        hyperframesHtml?: string;
        hyperframesStats?: VideoEditingProject['hyperframesStats'];
      };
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
    triggerBrowserDownload(
      new Blob([content], { type: mime }),
      format === 'html' ? 'clavion-hyperframes-film.html' : `clavion-video-timeline.${format}`,
    );
  };

  const handleDownloadAllBundleZip = async () => {
    if (!projectResult) return;
    setExportingZip(true);
    try {
      const srtText = renderedVideo?.srtText || '';
      const vttText = renderedVideo?.vttText || '';
      const ffmpegScript = buildUnifiedFfmpegMasteringScript(
        renderedVideo ? `final_video.${renderedVideo.extension}` : 'input.mp4',
        Boolean(srtText),
        projectResult.aspectRatio || aspectRatio,
      );
      const zipBlob = await buildProductionBundleZip({
        project: projectResult,
        renderedVideo,
        srtText,
        vttText,
        hyperframesHtml: playableHyperframesHtml || projectResult.hyperframesHtml || '',
        markdownEdl: buildMarkdownExport(projectResult),
        ffmpegScript,
        voiceoverBlob: audioTracks[0]?.blob || null,
        voiceoverExt: audioTracks[0]?.ext || 'mp3',
      });
      const slug =
        (projectResult.projectTitle || 'clavion-video')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .slice(0, 36) || 'clavion-video';
      triggerBrowserDownload(zipBlob, `${slug}-complete-pack.zip`);
    } catch {
      setError('Could not build complete ZIP bundle right now.');
    } finally {
      setExportingZip(false);
    }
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
              Unified Video Editing Studio
            </h2>
            <p className="text-xs text-[var(--clavion-ink-muted)] truncate">
              One-click blend of script, AI voiceover, artwork, LUT color, VFX, SFX, Bangla/English captions &amp; downloadable video.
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
          { id: 'studio', label: 'All-in-One Blender' },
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
          {/* Left Column: Unified Inputs & Blender Toggles */}
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--clavion-ink)] mb-1">
                Script or Video Topic <span className="text-[var(--clavion-accent-ink)]">*</span>
              </label>
              <textarea
                rows={4}
                value={script}
                onChange={(e) => setScript(e.target.value)}
                placeholder="Write your script or video idea in English or বাংলা — everything else (voice, scenes, captions, LUTs, SFX, final video) blends together automatically."
                className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3 text-xs text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
              />
            </div>

            {/* Unified All-in-One Pipeline Switches */}
            <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--clavion-ink)] inline-flex items-center gap-1.5">
                  <Wand2 className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />
                  <span>Auto-Blend Pipeline (Everything Together)</span>
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11.5px]">
                {[
                  {
                    checked: autoVoiceover,
                    toggle: () => setAutoVoiceover((v) => !v),
                    label: 'Auto AI Voiceover (if no MP3)',
                  },
                  {
                    checked: autoSceneArt,
                    toggle: () => setAutoSceneArt((v) => !v),
                    label: 'Auto Scene Artwork (if no clips)',
                  },
                  {
                    checked: burnSubtitles,
                    toggle: () => setBurnSubtitles((v) => !v),
                    label: 'Burn-in Captions + SRT/VTT',
                  },
                  {
                    checked: addAmbientMusic,
                    toggle: () => setAddAmbientMusic((v) => !v),
                    label: 'Ambient Music + Voice Ducking',
                  },
                  {
                    checked: addTransitionSfx,
                    toggle: () => setAddTransitionSfx((v) => !v),
                    label: 'Transition Whoosh SFX',
                  },
                  {
                    checked: renderRealVideo,
                    toggle: () => setRenderRealVideo((v) => !v),
                    label: 'Render Real Video File',
                  },
                ].map((opt) => (
                  <label
                    key={opt.label}
                    className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] cursor-pointer select-none"
                  >
                    <input
                      type="checkbox"
                      checked={opt.checked}
                      onChange={opt.toggle}
                      className="accent-[var(--clavion-accent)] rounded cursor-pointer"
                    />
                    <span className="text-[var(--clavion-ink)] truncate">{opt.label}</span>
                  </label>
                ))}
              </div>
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
                  Color LUT Grade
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
                  Film Effect / Shader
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

            <div>
              <label className="block text-xs font-semibold text-[var(--clavion-ink)] mb-1">
                Editing Direction
              </label>
              <input
                type="text"
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="e.g., Fast-paced cuts, epic light leaks, zoom punch on hooks"
                className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
              />
            </div>

            {/* Optional Custom Assets (Voice, Images, Video Clips) */}
            <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--clavion-ink)] tabular-nums">
                  Your Media (Optional · {totalAssetsCount} visuals, {audioTracks.length} audio)
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    ref={audioUploadRef}
                    type="file"
                    multiple
                    accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg"
                    onChange={handleAudioFilesPicked}
                    className="hidden"
                  />
                  <input
                    ref={imageUploadRef}
                    type="file"
                    multiple
                    accept="image/*"
                    onChange={handleImageFilesPicked}
                    className="hidden"
                  />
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
                    onClick={() => audioUploadRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] hover:border-[var(--clavion-accent)] text-[11px] font-medium text-[var(--clavion-ink)] cursor-pointer"
                  >
                    <Volume2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                    <span>+ Audio</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => imageUploadRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] hover:border-[var(--clavion-accent)] text-[11px] font-medium text-[var(--clavion-ink)] cursor-pointer"
                  >
                    <ImageIcon className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                    <span>+ Images</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => videoUploadRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] hover:border-[var(--clavion-accent)] text-[11px] font-medium text-[var(--clavion-ink)] cursor-pointer"
                  >
                    <Video className="w-3 h-3 text-purple-600 dark:text-purple-400" />
                    <span>+ Clips</span>
                  </button>
                </div>
              </div>

              {(images.length > 0 || videos.length > 0 || audioTracks.length > 0) && (
                <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                  {audioTracks.map((track, idx) => (
                    <div
                      key={`aud_${track.name}_${idx}`}
                      className="flex items-center justify-between bg-[var(--clavion-surface-elevated)] px-2.5 py-1.5 rounded-lg border border-[var(--clavion-border)] text-xs"
                    >
                      <span className="truncate font-medium text-[var(--clavion-ink)]">
                        Audio · {track.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => setAudioTracks((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label={`Remove ${track.name}`}
                        className="p-0.5 text-[var(--clavion-ink-subtle)] hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  {images.map((img, idx) => (
                    <div
                      key={`img_${img.name}_${idx}`}
                      className="flex items-center justify-between bg-[var(--clavion-surface-elevated)] px-2.5 py-1.5 rounded-lg border border-[var(--clavion-border)] text-xs"
                    >
                      <span className="truncate font-medium text-[var(--clavion-ink)]">
                        Image · {img.name}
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
                  {videos.map((vid, idx) => (
                    <div
                      key={`vid_${vid.name}_${idx}`}
                      className="flex items-center justify-between bg-[var(--clavion-surface-elevated)] px-2.5 py-1.5 rounded-lg border border-[var(--clavion-border)] text-xs"
                    >
                      <span className="truncate font-medium text-[var(--clavion-ink)]">
                        Clip · {vid.name}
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
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={newImageName}
                    onChange={(e) => setNewImageName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleAddImage();
                    }}
                    placeholder="Named image (bg1.jpg)"
                    className="flex-1 min-w-0 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] px-2.5 py-1.5 text-xs text-[var(--clavion-ink)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddImage}
                    className="px-2.5 py-1.5 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface-subtle)] hover:border-[var(--clavion-accent)] text-[var(--clavion-ink)] text-xs cursor-pointer"
                    aria-label="Add image name"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={newVideoName}
                    onChange={(e) => setNewVideoName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleAddVideo();
                    }}
                    placeholder="Named clip (intro.mp4)"
                    className="flex-1 min-w-0 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] px-2.5 py-1.5 text-xs text-[var(--clavion-ink)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddVideo}
                    className="px-2.5 py-1.5 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface-subtle)] hover:border-[var(--clavion-accent)] text-[var(--clavion-ink)] text-xs cursor-pointer"
                    aria-label="Add clip name"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleUnifiedBlendProduce()}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] font-semibold text-xs inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{renderProgress ? `${renderProgress.pct}% Blending…` : 'Blending Everything…'}</span>
                  </>
                ) : (
                  <>
                    <Film className="w-4 h-4" />
                    <span>Blend All &amp; Make Video</span>
                  </>
                )}
              </button>
              {loading && (
                <button
                  type="button"
                  onClick={handleStopBlend}
                  className="py-2.5 px-3 rounded-xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface)] hover:bg-[var(--clavion-surface-hover)] text-xs font-medium text-[var(--clavion-ink)] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>Stop</span>
                </button>
              )}
            </div>

            {renderProgress && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-[var(--clavion-ink-muted)] tabular-nums">
                  <span className="truncate">{renderProgress.label}</span>
                  <span>{renderProgress.pct}%</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[var(--clavion-surface)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--clavion-accent)] transition-all duration-200"
                    style={{ width: `${renderProgress.pct}%` }}
                  />
                </div>
              </div>
            )}

            {error && <p className="text-xs text-[var(--clavion-error-accent)] text-center">{error}</p>}
          </div>

          {/* Right Column: Live Render Canvas, Final Video, HyperFrames, Captions & ZIP Pack */}
          <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-4 overflow-y-auto max-h-[74vh]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                {([
                  { id: 'video', label: 'Rendered Video', icon: <Video className="w-3.5 h-3.5" /> },
                  { id: 'player', label: 'HyperFrames', icon: <Play className="w-3.5 h-3.5" /> },
                  { id: 'captions', label: 'Captions', icon: <Subtitles className="w-3.5 h-3.5" /> },
                  { id: 'timeline', label: 'Timeline', icon: <Layers className="w-3.5 h-3.5" /> },
                ] as const).map((tabItem) => (
                  <button
                    key={tabItem.id}
                    type="button"
                    onClick={() => setResultView(tabItem.id)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border cursor-pointer ${
                      resultView === tabItem.id
                        ? 'bg-[var(--clavion-accent-soft)] border-[var(--clavion-accent)] text-[var(--clavion-accent-ink)]'
                        : 'border-transparent text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
                    }`}
                  >
                    {tabItem.icon}
                    <span>{tabItem.label}</span>
                  </button>
                ))}
              </div>

              {projectResult && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {renderedVideo && (
                    <button
                      type="button"
                      onClick={() =>
                        triggerBrowserDownload(
                          renderedVideo.videoBlob,
                          `clavion-blended-video.${renderedVideo.extension}`,
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[11px] font-semibold text-[var(--clavion-accent-contrast)] cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      <span>Video (.{renderedVideo.extension})</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={exportingZip}
                    onClick={() => void handleDownloadAllBundleZip()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface-elevated)] hover:border-[var(--clavion-accent)] text-[11px] font-semibold text-[var(--clavion-ink)] cursor-pointer disabled:opacity-50"
                    title="Download Video + Voiceover + SRT/VTT + HyperFrames + FFmpeg Script in one ZIP"
                  >
                    <Archive className="w-3 h-3 text-[var(--clavion-accent-ink)]" />
                    <span>{exportingZip ? 'Zipping…' : 'All (.zip)'}</span>
                  </button>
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
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] hover:border-[var(--clavion-accent)] text-[11px] font-medium text-[var(--clavion-ink)] cursor-pointer"
                    >
                      <PanelRightOpen className="w-3 h-3" />
                      <span>Canvas</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Live Blender Preview Canvas (visible during real-time render) */}
            <div className={loading && renderRealVideo ? 'space-y-2' : 'hidden'}>
              <div className="rounded-xl overflow-hidden border border-[var(--clavion-border-strong)] bg-black flex items-center justify-center">
                <canvas ref={liveCanvasRef} className="max-w-full max-h-64 object-contain" />
              </div>
              <p className="text-[11px] text-center text-[var(--clavion-ink-muted)]">
                Live rendering video, LUT color grade, voiceover, music ducking &amp; captions…
              </p>
            </div>

            {!projectResult && !loading ? (
              <div className="h-72 flex flex-col items-center justify-center text-center p-6 text-[var(--clavion-ink-muted)] border border-dashed border-[var(--clavion-border)] rounded-xl">
                <Film className="w-7 h-7 opacity-40 mb-2" />
                <p className="text-xs max-w-sm leading-relaxed">
                  Write your script on the left and hit <strong>Blend All &amp; Make Video</strong> — Clavion directs scenes, generates voiceover &amp; artwork, syncs captions, mixes audio, and renders one ready-to-download video file.
                </p>
              </div>
            ) : projectResult ? (
              <div className="space-y-4">
                {resultView === 'video' && (
                  renderedVideo ? (
                    <div className="space-y-2">
                      <div className="rounded-xl overflow-hidden border border-[var(--clavion-border-strong)] bg-black">
                        <video
                          controls
                          src={renderedVideo.videoUrl}
                          className="w-full max-h-72 mx-auto"
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--clavion-ink-muted)] tabular-nums px-1">
                        <span>
                          Ready to share · {renderedVideo.durationSec.toFixed(1)}s ·{' '}
                          {(renderedVideo.videoBlob.size / (1024 * 1024)).toFixed(2)} MB
                        </span>
                        <span>{renderedVideo.cues.length} synced captions burned in</span>
                      </div>
                    </div>
                  ) : playableHyperframesHtml ? (
                    <HyperframesPreview
                      html={playableHyperframesHtml}
                      aspectRatio={projectResult.aspectRatio}
                      title={projectResult.projectTitle}
                    />
                  ) : null
                )}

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
                      <button
                        type="button"
                        onClick={() => handleDownloadTimeline('html')}
                        className="text-[var(--clavion-accent-ink)] font-medium hover:underline cursor-pointer"
                      >
                        Download .html
                      </button>
                    </div>
                  </div>
                )}

                {resultView === 'captions' && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[var(--clavion-ink)] tabular-nums">
                        {renderedVideo?.cues.length || 0} Synced Captions
                      </span>
                      {renderedVideo && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              triggerBrowserDownload(
                                new Blob([renderedVideo.srtText], { type: 'text/plain;charset=utf-8' }),
                                'captions.srt',
                              )
                            }
                            className="px-2.5 py-1 rounded-lg border border-[var(--clavion-border-strong)] bg-[var(--clavion-bg)] text-[11px] font-medium cursor-pointer"
                          >
                            .srt
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              triggerBrowserDownload(
                                new Blob([renderedVideo.vttText], { type: 'text/vtt;charset=utf-8' }),
                                'captions.vtt',
                              )
                            }
                            className="px-2.5 py-1 rounded-lg border border-[var(--clavion-border-strong)] bg-[var(--clavion-bg)] text-[11px] font-medium cursor-pointer"
                          >
                            .vtt
                          </button>
                        </div>
                      )}
                    </div>
                    {renderedVideo?.srtText ? (
                      <pre className="p-3 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-[11px] font-mono text-[var(--clavion-ink)] max-h-56 overflow-y-auto whitespace-pre-wrap">
                        {renderedVideo.srtText}
                      </pre>
                    ) : (
                      <p className="text-xs text-[var(--clavion-ink-muted)]">
                        Turn on &ldquo;Render Real Video File&rdquo; to auto-sync captions with the rendered video, or use the SRT / VTT Captions tab.
                      </p>
                    )}
                  </div>
                )}

                <div className="rounded-xl border border-[var(--clavion-accent)]/30 bg-[var(--clavion-accent-soft)] p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold text-xs text-[var(--clavion-ink)] truncate">
                      {projectResult.projectTitle}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleCopyTimeline()}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--clavion-accent-ink)] hover:underline cursor-pointer"
                      >
                        {copiedMarkdown ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedMarkdown ? 'Copied' : 'EDL'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadTimeline('json')}
                        className="text-[11px] font-medium text-[var(--clavion-accent-ink)] hover:underline cursor-pointer"
                      >
                        JSON
                      </button>
                    </div>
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

                {resultView === 'timeline' && (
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
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
