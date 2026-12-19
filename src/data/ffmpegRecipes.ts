export type FfmpegCategory =
  | 'All'
  | 'Cut & Merge'
  | 'Social 9:16'
  | 'Export'
  | 'Audio'
  | 'Subtitles'
  | 'Color & FX';

export interface FfmpegRecipeVars {
  input: string;
  output: string;
  start: string;
  duration: string;
  crf: string;
  subFile: string;
  lutFile: string;
  musicFile: string;
}

export interface FfmpegRecipe {
  id: string;
  title: string;
  category: Exclude<FfmpegCategory, 'All'>;
  description: string;
  build: (v: FfmpegRecipeVars) => string;
}

export const FFMPEG_CATEGORIES: FfmpegCategory[] = [
  'All',
  'Cut & Merge',
  'Social 9:16',
  'Export',
  'Audio',
  'Subtitles',
  'Color & FX',
];

function q(val: string, fallback: string): string {
  const clean = (val || fallback).trim().replace(/"/g, '\\"');
  return clean || fallback;
}

// Escape backslashes, colons (Windows drive letters), and single quotes for FFmpeg filtergraph paths
function escFilterPath(val: string, fallback: string): string {
  const raw = (val || fallback).trim() || fallback;
  return raw.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
}

function hevcCrf(raw: string): string {
  const n = Number(raw);
  const base = Number.isFinite(n) && n >= 0 && n <= 51 ? n : 18;
  return String(Math.min(34, Math.max(18, Math.round(base + 5))));
}

function x264Crf(raw: string, fallback: number): string {
  const n = Number(raw);
  if (Number.isFinite(n) && n >= 0 && n <= 51) return String(Math.round(n));
  return String(fallback);
}

export const FFMPEG_RECIPES: FfmpegRecipe[] = [
  {
    id: 'lossless-trim',
    title: 'Instant Lossless Cut (Zero Re-encode)',
    category: 'Cut & Merge',
    description: 'Trims a clip in under a second while preserving 100% original video & audio quality.',
    build: (v) =>
      `ffmpeg -ss ${q(v.start, '00:00:05')} -i "${q(v.input, 'input.mp4')}" -t ${q(v.duration, '30')} -c copy -avoid_negative_ts make_zero "${q(v.output, 'output.mp4')}"`,
  },
  {
    id: 'concat-clips',
    title: 'Merge Multiple Clips Seamlessly',
    category: 'Cut & Merge',
    description: "Joins clips listed in files.txt (each line: file 'clip1.mp4') with zero quality loss.",
    build: (v) =>
      `ffmpeg -f concat -safe 0 -i files.txt -c copy "${q(v.output, 'merged.mp4')}"`,
  },
  {
    id: 'crossfade',
    title: 'Smooth 0.6s Crossfade Between 2 Clips',
    category: 'Cut & Merge',
    description: 'Blends a 5s clip1.mp4 into clip2.mp4 (change offset=4.4 to clip1_sec - 0.6).',
    build: (v) =>
      `ffmpeg -i clip1.mp4 -i clip2.mp4 -filter_complex "[0:v][1:v]xfade=transition=fade:duration=0.6:offset=4.4[v];[0:a][1:a]acrossfade=d=0.6[a]" -map "[v]" -map "[a]" -c:v libx264 -crf ${x264Crf(v.crf, 20)} -pix_fmt yuv420p -c:a aac "${q(v.output, 'crossfade.mp4')}"`,
  },
  {
    id: 'reels-blur-bg',
    title: '16:9 → 9:16 Reels/Shorts (Blurred Backdrop)',
    category: 'Social 9:16',
    description: 'Converts horizontal YouTube video to crisp 1080×1920 vertical with a soft blurred fill behind it.',
    build: (v) =>
      `ffmpeg -i "${q(v.input, 'input.mp4')}" -vf "split[original][copy];[copy]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=24:6[bg];[original]scale=1080:-2[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2" -c:v libx264 -crf ${x264Crf(v.crf, 20)} -pix_fmt yuv420p -preset medium -c:a copy "${q(v.output, 'reels_9x16.mp4')}"`,
  },
  {
    id: 'reels-center-crop',
    title: '16:9 → 9:16 Direct Center Crop',
    category: 'Social 9:16',
    description: 'Fills the full vertical frame cleanly centered on the speaker or subject.',
    build: (v) =>
      `ffmpeg -i "${q(v.input, 'input.mp4')}" -vf "crop=ih*9/16:ih,scale=1080:1920" -c:v libx264 -crf ${x264Crf(v.crf, 20)} -pix_fmt yuv420p -preset fast -c:a copy "${q(v.output, 'vertical.mp4')}"`,
  },
  {
    id: 'youtube-h264',
    title: 'YouTube Upload Master (H.264 Crisp)',
    category: 'Export',
    description: 'Balanced high-retention MP4 with faststart metadata so streaming begins immediately.',
    build: (v) =>
      `ffmpeg -i "${q(v.input, 'input.mp4')}" -c:v libx264 -preset slow -crf ${x264Crf(v.crf, 18)} -pix_fmt yuv420p -movflags +faststart -c:a aac -b:a 192k "${q(v.output, 'youtube_master.mp4')}"`,
  },
  {
    id: 'tiny-h265',
    title: 'Shrink File Size 50–70% (H.265 / HEVC)',
    category: 'Export',
    description: 'Uses CRF+5 automatically for HEVC efficiency. Great for archiving 4K or Drive delivery.',
    build: (v) =>
      `ffmpeg -i "${q(v.input, 'input.mp4')}" -c:v libx265 -crf ${hevcCrf(v.crf)} -preset medium -pix_fmt yuv420p -tag:v hvc1 -c:a aac -b:a 160k "${q(v.output, 'compact_hevc.mp4')}"`,
  },
  {
    id: 'proxy-720p',
    title: 'Fast 720p Proxy Clip for Lag-Free Editing',
    category: 'Export',
    description: 'Creates an ultra-responsive intra-frame edit proxy for smooth scrubbing in Kdenlive/Shotcut.',
    build: (v) =>
      `ffmpeg -i "${q(v.input, 'input.mp4')}" -vf "scale=-2:720" -c:v libx264 -g 1 -crf 24 -pix_fmt yuv420p -preset ultrafast -c:a aac -b:a 128k "${q(v.output, 'proxy_720p.mp4')}"`,
  },
  {
    id: 'high-quality-gif',
    title: 'Smooth High-Quality Loop GIF',
    category: 'Export',
    description: 'Two-pass palette GIF with clean colors and no blotchy compression bands.',
    build: (v) =>
      `ffmpeg -ss ${q(v.start, '00:00:02')} -t ${q(v.duration, '5')} -i "${q(v.input, 'input.mp4')}" -vf "fps=15,scale=640:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse" -loop 0 "${q(v.output, 'clip.gif')}"`,
  },
  {
    id: 'loudnorm-yt',
    title: 'Normalize Voice Loudness (-14 LUFS)',
    category: 'Audio',
    description: 'Broadcast-standard loudness balancing matched specifically for YouTube & Spotify.',
    build: (v) =>
      `ffmpeg -i "${q(v.input, 'input.mp4')}" -c:v copy -af "loudnorm=I=-14:TP=-1.5:LRA=11" -c:a aac -b:a 192k "${q(v.output, 'loudnorm.mp4')}"`,
  },
  {
    id: 'auto-ducking',
    title: 'Auto-Duck Background Music Under Voice',
    category: 'Audio',
    description: 'Automatically lowers music volume smoothly whenever your voiceover speaks.',
    build: (v) =>
      `ffmpeg -i "${q(v.input, 'voiceover_video.mp4')}" -i "${q(v.musicFile, 'music.mp3')}" -filter_complex "[1:a]volume=0.35[bg];[bg][0:a]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=350[ducked];[0:a][ducked]amix=inputs=2:duration=first[aout]" -map 0:v -map "[aout]" -c:v copy -c:a aac -b:a 192k "${q(v.output, 'ducked.mp4')}"`,
  },
  {
    id: 'extract-wav',
    title: 'Extract Clean 48kHz WAV for Cleanup',
    category: 'Audio',
    description: 'Dumps uncompressed stereo audio ready for DeepFilterNet, Demucs, or Audacity.',
    build: (v) =>
      `ffmpeg -i "${q(v.input, 'input.mp4')}" -vn -acodec pcm_s16le -ar 48000 -ac 2 "${q(v.output, 'audio.wav')}"`,
  },
  {
    id: 'burn-subtitles',
    title: 'Burn-In Stylish SRT Subtitles',
    category: 'Subtitles',
    description: 'Hard-burns readable outlined captions with Hind Siliguri/sans styling (Windows path safe).',
    build: (v) =>
      `ffmpeg -i "${q(v.input, 'input.mp4')}" -vf "subtitles='${escFilterPath(v.subFile, 'captions.srt')}':force_style='FontName=Hind Siliguri,FontSize=20,PrimaryColour=&HFFFFFF&,OutlineColour=&H000000&,Outline=2,Shadow=1,MarginV=36'" -c:v libx264 -crf ${x264Crf(v.crf, 19)} -pix_fmt yuv420p -c:a copy "${q(v.output, 'subtitled.mp4')}"`,
  },
  {
    id: 'soft-subtitles',
    title: 'Embed Toggleable Soft Captions (CC)',
    category: 'Subtitles',
    description: 'Muxes SRT inside MP4 instantly with zero re-encoding so viewers can toggle CC on/off.',
    build: (v) =>
      `ffmpeg -i "${q(v.input, 'input.mp4')}" -i "${q(v.subFile, 'captions.srt')}" -c copy -c:s mov_text "${q(v.output, 'with_cc.mp4')}"`,
  },
  {
    id: 'apply-lut',
    title: 'Apply Cinematic 3D .cube LUT Grade',
    category: 'Color & FX',
    description: 'Applies a DaVinci/Mixkit .cube color lookup table safely (Windows path safe).',
    build: (v) =>
      `ffmpeg -i "${q(v.input, 'input.mp4')}" -vf "lut3d='${escFilterPath(v.lutFile, 'grade.cube')}'" -c:v libx264 -crf ${x264Crf(v.crf, 18)} -pix_fmt yuv420p -c:a copy "${q(v.output, 'graded.mp4')}"`,
  },
  {
    id: 'denoise-sharpen',
    title: 'Clean Low-Light Noise + Crisp Sharpen',
    category: 'Color & FX',
    description: 'Removes grainy sensor noise gently and restores crisp edges on dim phone/webcam footage.',
    build: (v) =>
      `ffmpeg -i "${q(v.input, 'input.mp4')}" -vf "hqdn3d=1.5:1.5:6:6,unsharp=5:5:0.65:3:3:0.0" -c:v libx264 -crf ${x264Crf(v.crf, 19)} -pix_fmt yuv420p -c:a copy "${q(v.output, 'denoised.mp4')}"`,
  },
  {
    id: 'slow-motion-half',
    title: '2x Smooth Slow Motion (0.5x Speed)',
    category: 'Color & FX',
    description: 'Halves speed while preserving audio pitch (requires audio track; omit [0:a] for silent clips).',
    build: (v) =>
      `ffmpeg -i "${q(v.input, 'input.mp4')}" -filter_complex "[0:v]setpts=2.0*PTS[v];[0:a]atempo=0.5[a]" -map "[v]" -map "[a]" -c:v libx264 -crf ${x264Crf(v.crf, 19)} -pix_fmt yuv420p -c:a aac "${q(v.output, 'slowmo.mp4')}"`,
  },
];
