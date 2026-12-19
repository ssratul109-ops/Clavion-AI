import JSZip from 'jszip';
import { formatAsSrt, formatAsVtt, generateSubtitleCues, type SubtitleCue } from './subtitleTools';
import type { VideoEditingProject, VideoEditingSceneItem } from '../types/clavion';

export interface ResolvedTimelineScene {
  scene: VideoEditingSceneItem;
  startSec: number;
  endSec: number;
  durationSec: number;
}

export interface VideoDimensions {
  width: number;
  height: number;
}

export function resolveVideoDimensions(aspectRatio: string): VideoDimensions {
  if (/9\s*:\s*16|shorts|reels|tiktok/i.test(aspectRatio)) {
    return { width: 720, height: 1280 };
  }
  if (/1\s*:\s*1|square/i.test(aspectRatio)) {
    return { width: 1080, height: 1080 };
  }
  return { width: 1280, height: 720 };
}

export function resolveCanvasCssFilter(gradingPreset: string): string {
  switch (gradingPreset) {
    case 'deep-contrast':
      return 'contrast(1.16) saturate(1.14) brightness(0.97)';
    case 'warm-daylight':
      return 'sepia(0.14) saturate(1.2) brightness(1.04) contrast(1.05)';
    case 'clean-studio':
      return 'contrast(1.06) brightness(1.03) saturate(1.05)';
    case 'night-lift':
      return 'contrast(1.12) saturate(0.88) brightness(0.92) hue-rotate(-6deg)';
    case 'muted-editorial':
      return 'saturate(0.76) contrast(1.08) brightness(1.01)';
    case 'vintage-wash':
      return 'sepia(0.28) contrast(0.95) brightness(1.03) saturate(0.86)';
    case 'vhs-playback':
      return 'saturate(1.28) contrast(1.14) hue-rotate(4deg)';
    case 'home-movie-8mm':
      return 'sepia(0.32) contrast(1.1) brightness(0.98) saturate(0.9)';
    case 'bright-pop':
      return 'saturate(1.36) contrast(1.1) brightness(1.04)';
    case 'mono-clean':
      return 'grayscale(1) contrast(1.18) brightness(1.02)';
    default:
      return 'contrast(1.08) saturate(1.08)';
  }
}

function parseTimecodeRange(raw: string): { start: number; duration: number } | null {
  const toSec = (token: string): number | null => {
    const clean = token.trim();
    const mmss = /^(\d{1,2}):(\d{1,2})(?:\.(\d+))?$/.exec(clean);
    if (mmss) {
      return Number(mmss[1]) * 60 + Number(mmss[2]) + (mmss[3] ? Number(`0.${mmss[3]}`) : 0);
    }
    const sec = /^(\d+(?:\.\d+)?)s?$/i.exec(clean);
    return sec ? Number(sec[1]) : null;
  };
  const parts = String(raw || '').split(/[-–—to]+/i);
  if (parts.length < 2) return null;
  const s = toSec(parts[0]);
  const e = toSec(parts[1]);
  if (s !== null && e !== null && e > s) {
    return { start: s, duration: e - s };
  }
  return null;
}

export function buildUnifiedTimeline(
  project: VideoEditingProject,
  targetDurationSec?: number,
): { scenes: ResolvedTimelineScene[]; totalDurationSec: number } {
  const rawScenes: VideoEditingSceneItem[] =
    project.scenes && project.scenes.length > 0
      ? project.scenes
      : [
          {
            sceneNumber: 1,
            timecode: '00:00 - 00:06',
            assetType: 'text_overlay',
            assetName: 'clavion_hero.png',
            scriptSnippet: project.renderedMarkdownScript?.slice(0, 140) || project.projectTitle,
            voiceoverCue: project.audioDuckingNote || 'Primary voiceover track',
            selectedTransition: 'Cinematic Fade',
            selectedEffect: 'Ken Burns Motion',
            colorGrade: 'Deep Contrast',
            motionInstruction: 'Slow push-in 1.0 -> 1.08x',
          },
        ];

  let cursor = 0;
  const initial = rawScenes.map((scene) => {
    const parsed = parseTimecodeRange(scene.timecode);
    const dur = Math.max(2.5, parsed ? parsed.duration : 4.5);
    const startSec = cursor;
    const endSec = cursor + dur;
    cursor = endSec;
    return { scene, startSec, endSec, durationSec: dur };
  });

  if (targetDurationSec && Number.isFinite(targetDurationSec) && targetDurationSec > 2 && cursor > 0) {
    const scale = targetDurationSec / cursor;
    let scaledCursor = 0;
    const scaled = initial.map((item) => {
      const d = Math.max(1.5, Number((item.durationSec * scale).toFixed(2)));
      const startSec = scaledCursor;
      const endSec = Number((scaledCursor + d).toFixed(2));
      scaledCursor = endSec;
      return {
        scene: item.scene,
        startSec,
        endSec,
        durationSec: d,
      };
    });
    return { scenes: scaled, totalDurationSec: scaledCursor };
  }

  return { scenes: initial, totalDurationSec: Math.max(4, cursor) };
}

export function alignCuesToTotalDuration(
  cues: SubtitleCue[],
  totalDurationSec: number,
): SubtitleCue[] {
  if (cues.length === 0) return [];
  const rawEnd = cues[cues.length - 1].endSec;
  if (!Number.isFinite(rawEnd) || rawEnd <= 0 || !Number.isFinite(totalDurationSec) || totalDurationSec <= 0) {
    return cues;
  }
  const scale = Math.min(1.45, Math.max(0.65, totalDurationSec / rawEnd));
  return cues.map((c) => ({
    ...c,
    startSec: Number((c.startSec * scale).toFixed(3)),
    endSec: Number(Math.min(totalDurationSec, c.endSec * scale).toFixed(3)),
  }));
}

export interface RenderBlendOptions {
  project: VideoEditingProject;
  script: string;
  gradingPreset: string;
  vfxId: string;
  styleVibe: string;
  burnSubtitles: boolean;
  addAmbientBed: boolean;
  addTransitionSfx: boolean;
  localAssets: Record<string, { url: string; kind: 'image' | 'video' }>;
  voiceoverAudioUrl?: string;
  previewCanvas?: HTMLCanvasElement | null;
  signal?: AbortSignal;
  onProgress?: (pct: number, stageLabel: string) => void;
}

export interface RenderedVideoOutput {
  videoBlob: Blob;
  videoUrl: string;
  mimeType: string;
  extension: 'webm' | 'mp4';
  durationSec: number;
  cues: SubtitleCue[];
  srtText: string;
  vttText: string;
}

async function loadImageEl(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function loadVideoEl(src: string): Promise<HTMLVideoElement | null> {
  return new Promise((resolve) => {
    const vid = document.createElement('video');
    vid.crossOrigin = 'anonymous';
    vid.muted = true;
    vid.loop = true;
    vid.playsInline = true;
    const onReady = () => {
      cleanup();
      resolve(vid);
    };
    const onErr = () => {
      cleanup();
      resolve(null);
    };
    const cleanup = () => {
      vid.removeEventListener('loadeddata', onReady);
      vid.removeEventListener('error', onErr);
    };
    vid.addEventListener('loadeddata', onReady);
    vid.addEventListener('error', onErr);
    vid.src = src;
    vid.load();
  });
}

async function getAudioDuration(src: string): Promise<number | null> {
  return new Promise((resolve) => {
    const audio = document.createElement('audio');
    audio.crossOrigin = 'anonymous';
    const done = (val: number | null) => {
      audio.removeEventListener('loadedmetadata', onMeta);
      audio.removeEventListener('error', onErr);
      resolve(val);
    };
    const onMeta = () => {
      const d = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : null;
      done(d);
    };
    const onErr = () => done(null);
    audio.addEventListener('loadedmetadata', onMeta);
    audio.addEventListener('error', onErr);
    audio.src = src;
    audio.load();
  });
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const candidate = line ? `${line} ${w}` : w;
    if (ctx.measureText(candidate).width <= maxWidth) {
      line = candidate;
    } else {
      if (line) lines.push(line);
      line = w;
      if (lines.length >= maxLines) break;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  return lines;
}

function pickSupportedRecorderMime(): { mimeType: string; ext: 'webm' | 'mp4' } {
  const candidates = [
    { mimeType: 'video/mp4;codecs=avc1,mp4a.40.2', ext: 'mp4' as const },
    { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' as const },
    { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' as const },
    { mimeType: 'video/webm', ext: 'webm' as const },
  ];
  if (typeof MediaRecorder === 'undefined') {
    return { mimeType: 'video/webm', ext: 'webm' };
  }
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mimeType)) return c;
  }
  return { mimeType: '', ext: 'webm' };
}

function triggerWhooshSfx(ctx: AudioContext, dest: AudioNode, volume = 0.085) {
  const now = ctx.currentTime;
  const duration = 0.42;
  const bufferSize = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i += 1) {
    data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI);
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(320, now);
  filter.frequency.exponentialRampToValueAtTime(2100, now + duration * 0.55);
  filter.frequency.exponentialRampToValueAtTime(260, now + duration);
  filter.Q.value = 1.8;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(volume, now + duration * 0.45);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(dest);
  src.start(now);
}

const SCENE_PALETTES = [
  ['#090d1a', '#162447', '#38bdf8'],
  ['#120b24', '#2e1065', '#c084fc'],
  ['#061a17', '#064e3b', '#34d399'],
  ['#1c1108', '#451a03', '#f59e0b'],
  ['#190a14', '#4c0519', '#fb7185'],
];

export async function renderBlendedVideo(opts: RenderBlendOptions): Promise<RenderedVideoOutput> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('This browser does not support in-browser video recording (MediaRecorder).');
  }

  const dims = resolveVideoDimensions(opts.project.aspectRatio || '16:9');
  const canvas = opts.previewCanvas || document.createElement('canvas');
  canvas.width = dims.width;
  canvas.height = dims.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to acquire 2D rendering canvas.');

  opts.onProgress?.(6, 'Analyzing audio duration & asset timeline…');

  let voiceAudioDur: number | null = null;
  if (opts.voiceoverAudioUrl) {
    voiceAudioDur = await getAudioDuration(opts.voiceoverAudioUrl);
  }

  const { scenes, totalDurationSec } = buildUnifiedTimeline(
    opts.project,
    voiceAudioDur ? Math.max(voiceAudioDur + 0.6, 5) : undefined,
  );

  // Cap single browser render pass safely at 90s to keep UX snappy
  const renderDurationSec = Math.min(90, Math.max(4, totalDurationSec));

  const rawCues = generateSubtitleCues(opts.script, {
    wpm: 145,
    maxCharsPerLine: dims.width < 900 ? 24 : 42,
    maxLinesPerCue: dims.width < 900 ? 1 : 2,
    offsetSec: 0.2,
  });
  const cues = alignCuesToTotalDuration(rawCues, renderDurationSec);
  const srtText = formatAsSrt(cues);
  const vttText = formatAsVtt(cues);

  opts.onProgress?.(14, 'Preloading visuals, LUTs, VFX & sound stage…');

  const loadedMedia = new Map<string, HTMLImageElement | HTMLVideoElement>();
  await Promise.all(
    Object.entries(opts.localAssets).map(async ([name, asset]) => {
      if (asset.kind === 'video') {
        const v = await loadVideoEl(asset.url);
        if (v) loadedMedia.set(name, v);
      } else {
        const img = await loadImageEl(asset.url);
        if (img) loadedMedia.set(name, img);
      }
    }),
  );

  // Setup WebAudio Blender (Voiceover + Ducking + Procedural Ambient Pad + Scene Whooshes)
  const audioCtx = new AudioContext();
  await audioCtx.resume().catch(() => undefined);
  const audioDest = audioCtx.createMediaStreamDestination();

  let voiceEl: HTMLAudioElement | null = null;
  if (opts.voiceoverAudioUrl) {
    voiceEl = document.createElement('audio');
    voiceEl.crossOrigin = 'anonymous';
    voiceEl.src = opts.voiceoverAudioUrl;
    const voiceSource = audioCtx.createMediaElementSource(voiceEl);
    const voiceGain = audioCtx.createGain();
    voiceGain.gain.value = 1.0;
    voiceSource.connect(voiceGain);
    voiceGain.connect(audioDest);
  }

  let bedOsc1: OscillatorNode | null = null;
  let bedOsc2: OscillatorNode | null = null;
  let bedGain: GainNode | null = null;
  if (opts.addAmbientBed) {
    bedGain = audioCtx.createGain();
    const isMystery = /supernatural|mystery|night|dark/i.test(opts.styleVibe);
    const baseFreq = isMystery ? 110 : 130.81; // A2 or C3 warm pad
    bedOsc1 = audioCtx.createOscillator();
    bedOsc2 = audioCtx.createOscillator();
    bedOsc1.type = 'sine';
    bedOsc2.type = 'triangle';
    bedOsc1.frequency.value = baseFreq;
    bedOsc2.frequency.value = baseFreq * 1.498; // warm fifth

    const lp = audioCtx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = isMystery ? 420 : 620;

    // Auto-ducking volume when voiceover is present
    bedGain.gain.value = opts.voiceoverAudioUrl ? 0.032 : 0.085;
    bedOsc1.connect(lp);
    bedOsc2.connect(lp);
    lp.connect(bedGain);
    bedGain.connect(audioDest);
    bedOsc1.start();
    bedOsc2.start();
  }

  const canvasStream = canvas.captureStream(30);
  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...audioDest.stream.getAudioTracks(),
  ]);

  const { mimeType, ext } = pickSupportedRecorderMime();
  const recorder = mimeType
    ? new MediaRecorder(combinedStream, { mimeType, videoBitsPerSecond: 4_500_000 })
    : new MediaRecorder(combinedStream, { videoBitsPerSecond: 4_500_000 });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const cssGrade = resolveCanvasCssFilter(opts.gradingPreset);
  const hasGrainVfx = opts.vfxId === 'noise' || opts.vfxId === 'fractal-noise';
  const hasWaveVfx = opts.vfxId === 'wave-warp' || opts.vfxId === 'displacement-map';

  return new Promise<RenderedVideoOutput>((resolve, reject) => {
    let rafId = 0;
    let finished = false;
    let lastSceneIdx = -1;

    const cleanup = () => {
      if (rafId) cancelAnimationFrame(rafId);
      try {
        voiceEl?.pause();
      } catch {
        // ignore
      }
      for (const m of loadedMedia.values()) {
        if (m instanceof HTMLVideoElement) {
          try {
            m.pause();
          } catch {
            // ignore
          }
        }
      }
      try {
        bedOsc1?.stop();
        bedOsc2?.stop();
        void audioCtx.close();
      } catch {
        // ignore
      }
      combinedStream.getTracks().forEach((t) => t.stop());
    };

    const onAbort = () => {
      if (finished) return;
      finished = true;
      try {
        if (recorder.state !== 'inactive') recorder.stop();
      } catch {
        // ignore
      }
      cleanup();
      reject(new Error('Video render was cancelled.'));
    };

    if (opts.signal) {
      if (opts.signal.aborted) {
        onAbort();
        return;
      }
      opts.signal.addEventListener('abort', onAbort, { once: true });
    }

    recorder.onstop = () => {
      if (finished) return;
      finished = true;
      cleanup();
      const finalMime = recorder.mimeType || mimeType || 'video/webm';
      const videoBlob = new Blob(chunks, { type: finalMime });
      const videoUrl = URL.createObjectURL(videoBlob);
      opts.onProgress?.(100, 'Video rendered cleanly!');
      resolve({
        videoBlob,
        videoUrl,
        mimeType: finalMime,
        extension: ext,
        durationSec: renderDurationSec,
        cues,
        srtText,
        vttText,
      });
    };

    recorder.onerror = () => {
      if (finished) return;
      finished = true;
      cleanup();
      reject(new Error('MediaRecorder failed while encoding video stream.'));
    };

    // Start active video elements & voiceover together
    for (const m of loadedMedia.values()) {
      if (m instanceof HTMLVideoElement) {
        m.currentTime = 0;
        void m.play().catch(() => undefined);
      }
    }
    if (voiceEl) {
      voiceEl.currentTime = 0;
      void voiceEl.play().catch(() => undefined);
    }

    recorder.start(250);
    const startPerfMs = performance.now();

    const drawFrame = (nowPerf: number) => {
      if (finished) return;
      const elapsedSec = (nowPerf - startPerfMs) / 1000;

      if (elapsedSec >= renderDurationSec) {
        if (recorder.state !== 'inactive') recorder.stop();
        return;
      }

      const pct = Math.min(99, Math.max(16, Math.round(16 + (elapsedSec / renderDurationSec) * 83)));
      const activeIdx = Math.max(
        0,
        scenes.findIndex((s) => elapsedSec >= s.startSec && elapsedSec < s.endSec),
      );
      const activeItem = scenes[activeIdx] || scenes[scenes.length - 1];
      const sceneLocalT = Math.max(
        0,
        Math.min(1, (elapsedSec - activeItem.startSec) / Math.max(0.1, activeItem.durationSec)),
      );

      if (activeIdx !== lastSceneIdx) {
        lastSceneIdx = activeIdx;
        opts.onProgress?.(
          pct,
          `Blending Scene ${activeItem.scene.sceneNumber}/${scenes.length}: ${activeItem.scene.selectedTransition}`,
        );
        if (opts.addTransitionSfx && activeIdx > 0) {
          triggerWhooshSfx(audioCtx, audioDest);
        }
      } else if (Math.floor(elapsedSec * 2) !== Math.floor((elapsedSec - 0.03) * 2)) {
        opts.onProgress?.(
          pct,
          `Rendering Scene ${activeItem.scene.sceneNumber}/${scenes.length} · ${Math.ceil(renderDurationSec - elapsedSec)}s left`,
        );
      }

      ctx.save();
      ctx.clearRect(0, 0, dims.width, dims.height);

      // Apply LUT color grade filter + dynamic transitions
      const entryFade = Math.min(1, sceneLocalT / 0.14);
      const exitFade = Math.min(1, (1 - sceneLocalT) / 0.1);
      const transitionName = activeItem.scene.selectedTransition.toLowerCase();

      ctx.filter = cssGrade;

      // Ken Burns gentle camera motion + transition transform
      let zoomScale = 1 + sceneLocalT * 0.09;
      let offsetX = (sceneLocalT - 0.5) * 18;
      let offsetY = 0;

      if (transitionName.includes('zoom') || transitionName.includes('punch')) {
        zoomScale += Math.max(0, 1 - entryFade) * 0.18;
      } else if (transitionName.includes('whip') || transitionName.includes('pan')) {
        offsetX += (1 - entryFade) * dims.width * 0.14;
      } else if (transitionName.includes('glitch') || transitionName.includes('vhs')) {
        if (sceneLocalT < 0.08) offsetX += (Math.random() - 0.5) * 22;
      }
      if (hasWaveVfx) {
        offsetY = Math.sin(elapsedSec * 2.2) * 5;
      }

      ctx.save();
      ctx.translate(dims.width / 2 + offsetX, dims.height / 2 + offsetY);
      ctx.scale(zoomScale, zoomScale);
      ctx.translate(-dims.width / 2, -dims.height / 2);

      const media = loadedMedia.get(activeItem.scene.assetName);
      if (media) {
        const mw = media instanceof HTMLVideoElement ? media.videoWidth || dims.width : media.naturalWidth || dims.width;
        const mh = media instanceof HTMLVideoElement ? media.videoHeight || dims.height : media.naturalHeight || dims.height;
        const scaleFit = Math.max(dims.width / mw, dims.height / mh);
        const dw = mw * scaleFit;
        const dh = mh * scaleFit;
        ctx.drawImage(media, (dims.width - dw) / 2, (dims.height - dh) / 2, dw, dh);
      } else {
        // Rich procedural cinema scene backdrop when user only typed a script
        const pal = SCENE_PALETTES[activeIdx % SCENE_PALETTES.length];
        const grad = ctx.createLinearGradient(0, 0, dims.width, dims.height);
        grad.addColorStop(0, pal[0]);
        grad.addColorStop(1, pal[1]);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, dims.width, dims.height);

        const glow = ctx.createRadialGradient(
          dims.width * (0.3 + 0.35 * Math.sin(elapsedSec * 0.45)),
          dims.height * 0.32,
          20,
          dims.width * 0.5,
          dims.height * 0.4,
          dims.width * 0.65,
        );
        glow.addColorStop(0, `${pal[2]}55`);
        glow.addColorStop(1, 'transparent');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, dims.width, dims.height);

        // Subtle kinetic horizon rings
        ctx.strokeStyle = `${pal[2]}28`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(dims.width / 2, dims.height * 0.44, 110 + sceneLocalT * 65, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // Cinematic vignette + light leak transition flash
      ctx.filter = 'none';
      const vignette = ctx.createRadialGradient(
        dims.width / 2,
        dims.height / 2,
        dims.width * 0.25,
        dims.width / 2,
        dims.height / 2,
        dims.width * 0.72,
      );
      vignette.addColorStop(0, 'rgba(0,0,0,0)');
      vignette.addColorStop(1, 'rgba(0,0,0,0.58)');
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, dims.width, dims.height);

      if ((transitionName.includes('leak') || transitionName.includes('flash')) && sceneLocalT < 0.16) {
        const alpha = (1 - sceneLocalT / 0.16) * 0.45;
        ctx.fillStyle = `rgba(255, 198, 120, ${alpha.toFixed(3)})`;
        ctx.fillRect(0, 0, dims.width, dims.height);
      }

      if (hasGrainVfx) {
        ctx.fillStyle = 'rgba(255,255,255,0.035)';
        for (let g = 0; g < 160; g += 1) {
          ctx.fillRect(Math.random() * dims.width, Math.random() * dims.height, 2, 2);
        }
      }

      // Smooth fade at cut edges
      const cutAlpha = Math.min(entryFade, exitFade);
      if (cutAlpha < 1) {
        ctx.fillStyle = `rgba(5,5,8,${(1 - cutAlpha).toFixed(3)})`;
        ctx.fillRect(0, 0, dims.width, dims.height);
      }

      // Burn-in crisp subtitles (from unified SRT engine, English & বাংলা)
      if (opts.burnSubtitles) {
        const activeCue = cues.find((c) => elapsedSec >= c.startSec && elapsedSec <= c.endSec);
        const subtitleBody = activeCue?.text || activeItem.scene.scriptSnippet;
        if (subtitleBody) {
          const isPortrait = dims.width < 900;
          const fontSize = isPortrait ? 34 : 36;
          ctx.font = `700 ${fontSize}px "Noto Sans Bengali", "Hind Siliguri", "Plus Jakarta Sans", system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';

          const lines = wrapCanvasText(ctx, subtitleBody.replace(/\n/g, ' '), dims.width * 0.84, 2);
          const lineHeight = fontSize * 1.32;
          const baseBottomY = dims.height - (isPortrait ? 130 : 72);
          const startY = baseBottomY - (lines.length - 1) * lineHeight;

          // Subtle bottom readability gradient
          const scrim = ctx.createLinearGradient(0, startY - 60, 0, dims.height);
          scrim.addColorStop(0, 'rgba(0,0,0,0)');
          scrim.addColorStop(1, 'rgba(0,0,0,0.68)');
          ctx.fillStyle = scrim;
          ctx.fillRect(0, startY - 60, dims.width, dims.height - (startY - 60));

          lines.forEach((ln, idx) => {
            const y = startY + idx * lineHeight;
            ctx.lineJoin = 'round';
            ctx.lineWidth = 7;
            ctx.strokeStyle = 'rgba(0,0,0,0.88)';
            ctx.strokeText(ln, dims.width / 2, y);
            ctx.fillStyle = '#FFFFFF';
            ctx.fillText(ln, dims.width / 2, y);
          });
        }
      }

      // Subtle timeline progress hairline at the very bottom
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fillRect(0, dims.height - 4, dims.width * (elapsedSec / renderDurationSec), 4);

      ctx.restore();
      rafId = requestAnimationFrame(drawFrame);
    };

    rafId = requestAnimationFrame(drawFrame);
  });
}

export interface ProductionZipPayload {
  project: VideoEditingProject;
  renderedVideo?: RenderedVideoOutput | null;
  srtText: string;
  vttText: string;
  hyperframesHtml: string;
  markdownEdl: string;
  ffmpegScript: string;
  voiceoverBlob?: Blob | null;
  voiceoverExt?: string;
}

export async function buildProductionBundleZip(payload: ProductionZipPayload): Promise<Blob> {
  const zip = new JSZip();
  if (payload.renderedVideo) {
    zip.file(`final_video.${payload.renderedVideo.extension}`, payload.renderedVideo.videoBlob);
  }
  if (payload.voiceoverBlob) {
    zip.file(`voiceover.${payload.voiceoverExt || 'mp3'}`, payload.voiceoverBlob);
  }
  if (payload.srtText) zip.file('captions.srt', payload.srtText);
  if (payload.vttText) zip.file('captions.vtt', payload.vttText);
  if (payload.hyperframesHtml) zip.file('hyperframes_film.html', payload.hyperframesHtml);
  if (payload.markdownEdl) zip.file('timeline_edl.md', payload.markdownEdl);
  if (payload.ffmpegScript) zip.file('master_with_ffmpeg.sh', payload.ffmpegScript);
  zip.file('project.json', JSON.stringify(payload.project, null, 2));

  return zip.generateAsync({ type: 'blob' });
}

export function decodeBase64AudioToBlob(base64: string, mimeType = 'audio/mpeg'): Blob {
  const binStr = atob(base64);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i += 1) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export function svgMarkupToDataUrl(svgMarkup: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
}

export function buildUnifiedFfmpegMasteringScript(
  inputFile: string,
  hasSubtitles: boolean,
  aspectRatio: string,
): string {
  const isPortrait = /9\s*:\s*16|shorts|reels|tiktok/i.test(aspectRatio);
  const isSquare = /1\s*:\s*1|square/i.test(aspectRatio);
  const scaleExpr = isPortrait
    ? 'scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2'
    : isSquare
      ? 'scale=1080:1080:force_original_aspect_ratio=decrease,pad=1080:1080:(ow-iw)/2:(oh-ih)/2'
      : 'scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2';

  const subStep = hasSubtitles
    ? 'ffmpeg -y -i "master_clean.mp4" -i "captions.srt" -c copy -c:s mov_text "final_master_with_cc.mp4"'
    : '# Captions skipped (no SRT generated)';

  return [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    '# Clavion Unified Video Master Pipeline (YouTube / Reels ready)',
    `INPUT="${inputFile || 'final_video.webm'}"`,
    '',
    '# 1. Convert to crisp H.264 + normalize loudness to -14 LUFS',
    `ffmpeg -y -i "$INPUT" -vf "${scaleExpr}" -af "loudnorm=I=-14:TP=-1.5:LRA=11" -c:v libx264 -preset medium -crf 18 -pix_fmt yuv420p -movflags +faststart -c:a aac -b:a 192k "master_clean.mp4"`,
    '',
    '# 2. Mux toggleable soft captions (CC) into final MP4',
    subStep,
    '',
    'echo "Done! Upload master_clean.mp4 or final_master_with_cc.mp4."',
  ].join('\n');
}
