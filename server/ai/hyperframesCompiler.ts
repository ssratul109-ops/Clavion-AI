import {
  HF_COLOR_GRADING_PRESETS,
  HF_VFX,
  compileTimingAttrs,
  getHyperframeRuntimeScript,
  serializeHfColorGrading,
} from '@hyperframes/core';
import { createMemoryAdapter, openComposition } from '@hyperframes/sdk';
import type { VideoEditingProject, VideoEditingSceneItem } from '../../src/types/clavion.ts';

export interface HyperframesCompileOptions {
  gradingPreset?: string;
  vfxId?: string;
  assetUrls?: Record<string, string>;
  audioSrc?: string;
}

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function resolveDimensionsFromAspect(aspectRatio: string): {
  width: number;
  height: number;
  label: string;
} {
  if (/9\s*:\s*16|shorts|reels|tiktok/i.test(aspectRatio)) {
    return { width: 720, height: 1280, label: '720x1280 (9:16)' };
  }
  if (/1\s*:\s*1|square/i.test(aspectRatio)) {
    return { width: 1080, height: 1080, label: '1080x1080 (1:1)' };
  }
  return { width: 1280, height: 720, label: '1280x720 (16:9)' };
}

function parseTimecodeWindow(
  timecode: string,
  fallbackStart: number,
  fallbackDuration = 5,
): { start: number; duration: number } {
  const toSeconds = (token: string): number | null => {
    const clean = token.trim();
    const mmss = /^(\d{1,2}):(\d{1,2})(?:\.(\d+))?$/.exec(clean);
    if (mmss) {
      return Number(mmss[1]) * 60 + Number(mmss[2]) + (mmss[3] ? Number(`0.${mmss[3]}`) : 0);
    }
    const secOnly = /^(\d+(?:\.\d+)?)s?$/i.exec(clean);
    if (secOnly) return Number(secOnly[1]);
    return null;
  };

  const parts = String(timecode || '').split(/[-–—to]+/i);
  if (parts.length >= 2) {
    const startVal = toSeconds(parts[0]);
    const endVal = toSeconds(parts[1]);
    if (startVal !== null && endVal !== null && endVal > startVal) {
      return { start: Number(startVal.toFixed(2)), duration: Number((endVal - startVal).toFixed(2)) };
    }
  }
  return { start: fallbackStart, duration: fallbackDuration };
}

function resolveColorPresetId(styleVibe: string, requested?: string): string {
  const validIds = new Set<string>(HF_COLOR_GRADING_PRESETS.map((p) => p.id));
  if (requested && validIds.has(requested)) return requested;
  const lower = (styleVibe || '').toLowerCase();
  if (lower.includes('supernatural') || lower.includes('dark') || lower.includes('night')) {
    return 'night-lift';
  }
  if (lower.includes('cyberpunk') || lower.includes('neon') || lower.includes('pop')) {
    return 'bright-pop';
  }
  if (lower.includes('vintage') || lower.includes('retro') || lower.includes('vhs')) {
    return 'vintage-wash';
  }
  if (lower.includes('minimal') || lower.includes('documentary')) {
    return 'muted-editorial';
  }
  return 'deep-contrast';
}

function buildTransitionClass(transitionName: string): string {
  const t = (transitionName || '').toLowerCase();
  if (t.includes('whip') || t.includes('pan') || t.includes('slide')) return 'hf-anim-whip';
  if (t.includes('zoom') || t.includes('punch')) return 'hf-anim-zoom';
  if (t.includes('glitch') || t.includes('vhs') || t.includes('warp')) return 'hf-anim-glitch';
  if (t.includes('leak') || t.includes('luma') || t.includes('flash')) return 'hf-anim-leak';
  return 'hf-anim-fade';
}

export function getHyperframesCatalog() {
  return {
    colorPresets: HF_COLOR_GRADING_PRESETS.map((p) => ({ id: p.id, label: p.label })),
    vfxNodes: HF_VFX.map((v) => ({ id: v.id, label: v.label, capture: v.capture })),
  };
}

export async function compileProjectToHyperframesHtml(
  project: VideoEditingProject,
  options: HyperframesCompileOptions = {},
): Promise<{
  html: string;
  stats: {
    sceneCount: number;
    durationSec: number;
    resolution: string;
    gradingPreset: string;
    vfxNodes: string[];
  };
}> {
  const dims = resolveDimensionsFromAspect(project.aspectRatio || '16:9');
  const gradingPreset = resolveColorPresetId(project.styleVibe || '', options.gradingPreset);
  const serializedGrade = serializeHfColorGrading({
    enabled: true,
    preset: gradingPreset,
    intensity: 0.9,
  });

  const scenes: VideoEditingSceneItem[] =
    project.scenes && project.scenes.length > 0
      ? project.scenes
      : [
          {
            sceneNumber: 1,
            timecode: '00:00 - 00:06',
            assetType: 'text_overlay',
            assetName: 'clavion_intro_frame.png',
            scriptSnippet: project.renderedMarkdownScript?.slice(0, 140) || project.projectTitle,
            voiceoverCue: project.audioDuckingNote || 'Primary narrator track',
            selectedTransition: 'Cinematic Fade',
            selectedEffect: 'Ken Burns Motion',
            colorGrade: gradingPreset,
            motionInstruction: 'Slow push-in 1.0 -> 1.08x',
          },
        ];

  let cursorSec = 0;
  const timedScenes = scenes.map((scene) => {
    const win = parseTimecodeWindow(scene.timecode, cursorSec, 5);
    const start = win.start >= cursorSec ? win.start : cursorSec;
    const duration = Math.max(2, win.duration);
    cursorSec = Number((start + duration).toFixed(2));
    return { scene, start, duration };
  });

  const totalDuration = Math.max(4, cursorSec);
  const runtimeScript = getHyperframeRuntimeScript();

  const paletteAccents = [
    ['#0b1120', '#1e293b', '#38bdf8'],
    ['#140c24', '#3b0764', '#c084fc'],
    ['#091a16', '#064e3b', '#34d399'],
    ['#1e1108', '#451a03', '#fbbf24'],
  ];

  const sceneHtmlBlocks = timedScenes
    .map(({ scene, start, duration }, idx) => {
      const assetUrl = options.assetUrls?.[scene.assetName];
      const animClass = buildTransitionClass(scene.selectedTransition);
      const colors = paletteAccents[idx % paletteAccents.length];
      const mediaHtml = assetUrl
        ? scene.assetType === 'video'
          ? `<video id="media-${scene.sceneNumber}" src="${escapeHtml(assetUrl)}" data-clavion-asset="${escapeHtml(scene.assetName)}" data-start="${start}" data-duration="${duration}" muted playsinline style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;"></video>`
          : `<img id="media-${scene.sceneNumber}" src="${escapeHtml(assetUrl)}" data-clavion-asset="${escapeHtml(scene.assetName)}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" alt="${escapeHtml(scene.assetName)}" />`
        : `<div data-clavion-asset="${escapeHtml(scene.assetName)}" class="hf-backdrop" style="background:radial-gradient(circle at 25% 25%, ${colors[2]}33, transparent 55%), linear-gradient(135deg, ${colors[0]}, ${colors[1]});">
             <div class="hf-grid-overlay"></div>
             <div class="hf-asset-chip">${escapeHtml(scene.assetType.toUpperCase())} · ${escapeHtml(scene.assetName)}</div>
           </div>`;

      const vfxAttr = options.vfxId
        ? `data-vfx-chain='${escapeHtml(JSON.stringify({ version: 1, nodes: [{ id: 'vfx1', type: options.vfxId, enabled: true, params: {} }] }))}'`
        : '';

      return `
      <section
        id="scene-${scene.sceneNumber}"
        class="hf-scene ${animClass}"
        data-start="${start}"
        data-duration="${duration}"
        data-color-grading='${escapeHtml(serializedGrade)}'
        ${vfxAttr}
      >
        <div class="hf-media-layer hf-ken-burns">
          ${mediaHtml}
        </div>
        <div class="hf-vignette"></div>
        <div class="hf-hud-top">
          <span class="hf-badge">SCENE ${scene.sceneNumber} · ${escapeHtml(scene.timecode)}</span>
          <span class="hf-badge-muted">${escapeHtml(scene.selectedTransition)} · ${escapeHtml(scene.selectedEffect)}</span>
        </div>
        <div class="hf-caption-box">
          <p class="hf-caption-text">${escapeHtml(scene.scriptSnippet)}</p>
          <div class="hf-cue-row">
            <span>VO: ${escapeHtml(scene.voiceoverCue)}</span>
            <span>Grade: ${escapeHtml(scene.colorGrade)}</span>
          </div>
        </div>
      </section>`;
    })
    .join('\n');

  const audioHtml = options.audioSrc
    ? `<audio id="voiceover-master" src="${escapeHtml(options.audioSrc)}" data-clavion-audio="master" data-start="0" data-duration="${totalDuration}"></audio>`
    : '';

  const rawHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(project.projectTitle || 'Clavion HyperFrames Film')}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: ${dims.width}px;
      height: ${dims.height}px;
      overflow: hidden;
      background: #050508;
      color: #f8fafc;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    #root {
      position: relative;
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: #050508;
    }
    .hf-scene {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      overflow: hidden;
    }
    .hf-media-layer {
      position: absolute;
      inset: 0;
      transform-origin: center center;
    }
    .hf-backdrop {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .hf-grid-overlay {
      position: absolute;
      inset: 0;
      background-image: linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px),
                        linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px);
      background-size: 48px 48px;
    }
    .hf-asset-chip {
      position: relative;
      z-index: 2;
      padding: 10px 18px;
      border-radius: 999px;
      border: 1px solid rgba(255,255,255,0.22);
      background: rgba(10,12,20,0.72);
      font-size: 16px;
      letter-spacing: 0.04em;
      color: #e2e8f0;
      backdrop-filter: blur(8px);
    }
    .hf-vignette {
      position: absolute;
      inset: 0;
      background: linear-gradient(180deg, rgba(0,0,0,0.5) 0%, transparent 32%, rgba(0,0,0,0.86) 100%);
      pointer-events: none;
    }
    .hf-hud-top {
      position: absolute;
      top: 28px;
      left: 32px;
      right: 32px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      z-index: 5;
    }
    .hf-badge {
      padding: 6px 14px;
      border-radius: 10px;
      background: rgba(217, 179, 108, 0.22);
      border: 1px solid rgba(217, 179, 108, 0.55);
      color: #fde68a;
      font-size: 14px;
      font-weight: 700;
      letter-spacing: 0.06em;
    }
    .hf-badge-muted {
      padding: 6px 12px;
      border-radius: 10px;
      background: rgba(15, 23, 42, 0.72);
      border: 1px solid rgba(255,255,255,0.16);
      color: #cbd5e1;
      font-size: 13px;
    }
    .hf-caption-box {
      position: absolute;
      left: 36px;
      right: 36px;
      bottom: 36px;
      padding: 20px 24px;
      border-radius: 18px;
      background: rgba(8, 10, 18, 0.78);
      border: 1px solid rgba(255,255,255,0.14);
      backdrop-filter: blur(12px);
      z-index: 5;
    }
    .hf-caption-text {
      font-size: ${dims.width < 900 ? '24px' : '28px'};
      line-height: 1.32;
      font-weight: 700;
      color: #ffffff;
      text-shadow: 0 2px 12px rgba(0,0,0,0.65);
    }
    .hf-cue-row {
      margin-top: 10px;
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
      font-size: 13px;
      color: #94a3b8;
    }
    @keyframes kenBurns {
      0% { transform: scale(1) translate3d(0, 0, 0); }
      100% { transform: scale(1.09) translate3d(-1.2%, -1%, 0); }
    }
    .hf-ken-burns { animation: kenBurns 8s linear infinite alternate; }
  </style>
</head>
<body>
  <div id="root" data-composition-id="clavion-hyperframes" data-start="0" data-duration="${totalDuration}">
    ${sceneHtmlBlocks}
    ${audioHtml}
  </div>
  <script data-hyperframes-runtime="1">
    ${runtimeScript}
  </script>
  <script>
    (function () {
      var seekFns = [];
      window.addEventListener('message', function (ev) {
        if (ev.data && ev.data.type === 'hf:seek' && typeof ev.data.t === 'number') {
          if (window.__hf && typeof window.__hf.seek === 'function') {
            window.__hf.seek(ev.data.t);
          }
        }
      });
      if (!window.__hfSeekHandlers) window.__hfSeekHandlers = seekFns;
    })();
  </script>
</body>
</html>`;

  const compiled = compileTimingAttrs(rawHtml);

  // Validate compiled HTML structure via @hyperframes/sdk headless composition session
  let validHtml = compiled.html;
  try {
    const adapter = createMemoryAdapter();
    const session = await openComposition(compiled.html, { persist: adapter, history: false });
    validHtml = session.serialize() || compiled.html;
  } catch {
    validHtml = compiled.html;
  }

  return {
    html: validHtml,
    stats: {
      sceneCount: timedScenes.length,
      durationSec: totalDuration,
      resolution: dims.label,
      gradingPreset,
      vfxNodes: options.vfxId ? [options.vfxId] : [],
    },
  };
}
