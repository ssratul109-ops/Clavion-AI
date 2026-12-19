import { Type } from '@google/genai';
import {
  CLAVION_FALLBACK_MODELS,
  CLAVION_MODELS,
  generateContentWithModelFallback,
  getAiClient,
} from './config.ts';
import { compileProjectToHyperframesHtml } from './hyperframesCompiler.ts';

export interface VideoEditingRequestPayload {
  script: string;
  voiceoverInfo?: string;
  instructions: string;
  images: Array<{ name: string; url?: string; description?: string }>;
  videos: Array<{ name: string; url?: string; durationSec?: number }>;
  aspectRatio?: string;
  styleVibe?: string;
  gradingPreset?: string;
  vfxId?: string;
}

export async function produceAiVideoEditProject(payload: VideoEditingRequestPayload) {
  const ai = getAiClient();
  let modelUsed: string = CLAVION_MODELS.primary;

  const prompt = `You are Clavion AI — an expert Hollywood-grade AI Video Editor and Motion Director.
A creator has provided assets, voiceover/script notes, and custom editing instructions.

CREATOR SCRIPT / VOICE OVER:
${payload.script}

VOICE OVER / AUDIO NOTES:
${payload.voiceoverInfo || 'Standard voiceover narration aligned with script pacing.'}

CUSTOM EDITING INSTRUCTIONS:
${payload.instructions || 'Create an engaging, fast-paced professional edit with smooth pacing.'}

AVAILABLE IMAGE ASSETS (${payload.images.length}):
${payload.images.map((img, idx) => `[Image ${idx + 1}] ${img.name} ${img.description ? `(${img.description})` : ''}`).join('\n') || 'No static images provided (use generated visual suggestions).'}

AVAILABLE VIDEO CLIPS (${payload.videos.length}):
${payload.videos.map((vid, idx) => `[Video Clip ${idx + 1}] ${vid.name} ${vid.durationSec ? `~${vid.durationSec}s` : ''}`).join('\n') || 'No raw video clips provided (use cinematic b-roll suggestions).'}

ASPECT RATIO: ${payload.aspectRatio || '16:9 (YouTube)'}
STYLE VIBE: ${payload.styleVibe || 'Cinematic & High Retention'}

LIBRARY OF AVAILABLE FREE EFFECTS & TRANSITIONS:
- Transitions: Cinematic Fade, Whip Pan, Light Leak, Glitch Warp, Zoom Punch, Smooth Dissolve, Luma Fade, VHS Static Cut.
- Visual Effects: Color Grading (Teal & Orange, Moody Obsidian, Cyberpunk Neon, Vintage Film Grain), Ken Burns Motion, Slow Motion Ramp, Vignette Pulse, Chromatic Aberration, Sharpness Boost.

TASK:
Match the uploaded images and video clips chronologically or semantically to the script sections. Choose the best free cinematic transitions and visual effects for each scene based on the user's instructions.
Set exportFormats ONLY to formats Clavion directly exports: ["HyperFrames HTML5 Player (.html)", "Timeline EDL (.md)", "Project JSON (.json)"].
Produce a precise, professional Video Editing Project JSON structure and markdown breakdown.`;

  const response = await generateContentWithModelFallback(
    CLAVION_FALLBACK_MODELS.structuredChain,
    (model, attemptSignal) =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          ...(attemptSignal ? { abortSignal: attemptSignal } : {}),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              projectTitle: { type: Type.STRING },
              totalEstimatedDuration: { type: Type.STRING },
              aspectRatio: { type: Type.STRING },
              styleVibe: { type: Type.STRING },
              audioDuckingNote: { type: Type.STRING },
              scenes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    sceneNumber: { type: Type.NUMBER },
                    timecode: { type: Type.STRING },
                    assetType: { type: Type.STRING, enum: ['image', 'video', 'text_overlay'] },
                    assetName: { type: Type.STRING },
                    scriptSnippet: { type: Type.STRING },
                    voiceoverCue: { type: Type.STRING },
                    selectedTransition: { type: Type.STRING },
                    selectedEffect: { type: Type.STRING },
                    colorGrade: { type: Type.STRING },
                    motionInstruction: { type: Type.STRING },
                  },
                  required: [
                    'sceneNumber',
                    'timecode',
                    'assetType',
                    'assetName',
                    'scriptSnippet',
                    'voiceoverCue',
                    'selectedTransition',
                    'selectedEffect',
                    'colorGrade',
                    'motionInstruction',
                  ],
                },
              },
              appliedFreeEffects: { type: Type.ARRAY, items: { type: Type.STRING } },
              appliedTransitions: { type: Type.ARRAY, items: { type: Type.STRING } },
              exportFormats: { type: Type.ARRAY, items: { type: Type.STRING } },
              renderedMarkdownScript: { type: Type.STRING },
            },
            required: [
              'projectTitle',
              'totalEstimatedDuration',
              'aspectRatio',
              'styleVibe',
              'audioDuckingNote',
              'scenes',
              'appliedFreeEffects',
              'appliedTransitions',
              'exportFormats',
              'renderedMarkdownScript',
            ],
          },
        },
      }),
    (m) => {
      modelUsed = m;
    },
    16_000,
  );

  const rawJson = (response.text ?? '{}').trim();
  const cleanedJson = rawJson.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  let parsed: any;
  try {
    parsed = JSON.parse(cleanedJson);
  } catch {
    parsed = {
      projectTitle: 'AI Video Edit Timeline',
      totalEstimatedDuration: '00:45',
      aspectRatio: payload.aspectRatio || '16:9',
      styleVibe: payload.styleVibe || 'Cinematic',
      audioDuckingNote: 'Music ducked to -16dB during speech',
      scenes: [],
      appliedFreeEffects: ['Cinematic Teal & Orange', 'Ken Burns Motion'],
      appliedTransitions: ['Cross Dissolve', 'Smooth Zoom'],
      exportFormats: ['HyperFrames HTML5 Player (.html)', 'Timeline EDL (.md)', 'Project JSON (.json)'],
      renderedMarkdownScript: payload.script,
    };
  }

  const baseProject = {
    ...parsed,
    generatedAtMs: Date.now(),
  };

  const compiled = await compileProjectToHyperframesHtml(baseProject, {
    gradingPreset: payload.gradingPreset,
    vfxId: payload.vfxId,
  });

  return {
    modelUsed,
    project: {
      ...baseProject,
      hyperframesHtml: compiled.html,
      hyperframesStats: compiled.stats,
    },
  };
}
