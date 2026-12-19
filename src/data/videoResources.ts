export type VideoResourceCategory =
  | 'Open-Source Editors'
  | 'Code & Motion'
  | 'AI Enhancement & Cut'
  | 'Subtitles & Captions'
  | 'Audio & Noise Cleanup'
  | 'Recording & Capture'
  | 'Stock Footage'
  | 'Music & SFX'
  | 'Color, LUTs & Shaders'
  | 'VFX & Overlays'
  | 'Commercial-Safe Fonts';

export type VideoResourceSourceType = 'GitHub' | 'Web Library' | 'Free App';

export interface VideoResource {
  id: string;
  name: string;
  category: VideoResourceCategory;
  sourceType: VideoResourceSourceType;
  url: string;
  license: string;
  bestFor: string;
  description: string;
  platforms?: string;
  tip?: string;
  tags: string[];
}

export const VIDEO_RESOURCE_CATEGORIES: VideoResourceCategory[] = [
  'Open-Source Editors',
  'Code & Motion',
  'AI Enhancement & Cut',
  'Subtitles & Captions',
  'Audio & Noise Cleanup',
  'Recording & Capture',
  'Stock Footage',
  'Music & SFX',
  'Color, LUTs & Shaders',
  'VFX & Overlays',
  'Commercial-Safe Fonts',
];

export const FREE_VIDEO_RESOURCES: VideoResource[] = [
  // ── 1. Open-Source Editors (NLEs) ───────────────────────────────────────────
  {
    id: 'kdenlive',
    name: 'Kdenlive',
    category: 'Open-Source Editors',
    sourceType: 'GitHub',
    url: 'https://github.com/KDE/kdenlive',
    license: 'GPL-3.0 (Free)',
    bestFor: 'Full multi-track timeline editing',
    description:
      'Professional open-source NLE built on MLT and FFmpeg with proxy editing for smooth 4K timelines, keyframes, masking, audio mixer, and customizable layouts.',
    platforms: 'Windows · macOS · Linux',
    tip: 'Turn on Proxy Clips in Project Settings for butter-smooth 4K editing on low-spec laptops.',
    tags: ['nle', 'timeline', 'premiere alternative', 'proxy', '4k', 'kde', 'open source'],
  },
  {
    id: 'shotcut',
    name: 'Shotcut',
    category: 'Open-Source Editors',
    sourceType: 'GitHub',
    url: 'https://github.com/mltframework/shotcut',
    license: 'GPL-3.0 (Free)',
    bestFor: 'Lightweight, rock-solid everyday edits',
    description:
      'Cross-platform FFmpeg-powered editor supporting native timeline editing without slow imports, hundreds of codecs, hardware encoding, and modular dock panels.',
    platforms: 'Windows · macOS · Linux',
    tip: 'Supports direct 3D .cube LUT filter and native hardware encode (NVENC / QuickSync).',
    tags: ['nle', 'ffmpeg', 'lightweight', 'mlt', 'hardware encoding', 'open source'],
  },
  {
    id: 'blender',
    name: 'Blender (VSE & Compositor)',
    category: 'Open-Source Editors',
    sourceType: 'GitHub',
    url: 'https://github.com/blender/blender',
    license: 'GPL-3.0 (Free)',
    bestFor: '3D VFX, motion tracking & compositing',
    description:
      'Industry-grade 3D suite with built-in Video Sequence Editor, planar/camera motion tracking, node compositor, chroma keying, and filmic/AgX color management.',
    platforms: 'Windows · macOS · Linux',
    tip: 'Use the Compositor with AgX view transform for realistic cinematic highlights.',
    tags: ['3d', 'vfx', 'compositing', 'tracking', 'vse', 'agx', 'open source'],
  },
  {
    id: 'openshot',
    name: 'OpenShot',
    category: 'Open-Source Editors',
    sourceType: 'GitHub',
    url: 'https://github.com/OpenShot/openshot-qt',
    license: 'GPL-3.0 (Free)',
    bestFor: 'Quick beginner drag-and-drop edits',
    description:
      'Beginner-friendly multi-platform editor with simple drag-and-drop cuts, slow motion, time remapping, audio waveforms, and animated 3D titles.',
    platforms: 'Windows · macOS · Linux',
    tip: 'Best for short, clean social cuts and quick presentations.',
    tags: ['beginner', 'drag and drop', 'simple', 'python', 'open source'],
  },
  {
    id: 'olive',
    name: 'Olive Video Editor',
    category: 'Open-Source Editors',
    sourceType: 'GitHub',
    url: 'https://github.com/olive-editor/olive',
    license: 'GPL-3.0 (Free)',
    bestFor: 'Node-based open NLE architecture',
    description:
      'Ambitious open-source node-graph editor engineered for high-speed color pipelines and flexible effect routing.',
    platforms: 'Windows · macOS · Linux',
    tip: 'Development pace is slow — test stability on small projects before heavy production.',
    tags: ['node-based', 'nle', 'open source'],
  },
  {
    id: 'natron',
    name: 'Natron',
    category: 'Open-Source Editors',
    sourceType: 'GitHub',
    url: 'https://github.com/NatronGitHub/Natron',
    license: 'GPL-2.0 (Free)',
    bestFor: 'After Effects / Nuke-style node VFX',
    description:
      'Open-source node-based compositor specializing in rotoscoping, keying, 2D tracking, wire removal, and OpenFX plugin chains.',
    platforms: 'Windows · macOS · Linux',
    tip: 'Pair with Kdenlive or Shotcut: finish heavy VFX shots in Natron, assemble on the NLE timeline.',
    tags: ['vfx', 'compositing', 'roto', 'nuke alternative', 'after effects alternative', 'openfx'],
  },
  {
    id: 'davinci-resolve-free',
    name: 'DaVinci Resolve (Free)',
    category: 'Open-Source Editors',
    sourceType: 'Free App',
    url: 'https://www.blackmagicdesign.com/products/davinciresolve',
    license: 'Free Tier (No Watermark)',
    bestFor: 'Hollywood-grade color grading & Fusion VFX',
    description:
      'The free edition of Blackmagic’s pro NLE includes Edit, Cut, Color, Fusion VFX, and Fairlight audio mixing up to 4K UHD 60fps with zero watermark.',
    platforms: 'Windows · macOS · Linux',
    tip: 'Use Color Space Transform (CST) instead of stacking heavy LUTs for cleaner skin tones.',
    tags: ['color grading', 'fusion', 'fairlight', 'pro', 'no watermark', '4k'],
  },

  // ── 2. Code & Programmatic Video ────────────────────────────────────────────
  {
    id: 'ffmpeg',
    name: 'FFmpeg',
    category: 'Code & Motion',
    sourceType: 'GitHub',
    url: 'https://github.com/FFmpeg/FFmpeg',
    license: 'LGPL / GPL (Free)',
    bestFor: 'Core engine for every cut, filter & encode',
    description:
      'The universal command-line multimedia framework used by almost every editor on earth for trimming, concat, color LUTs, audio ducking, subtitles, and codec conversion.',
    platforms: 'Windows · macOS · Linux',
    tip: 'Use the built-in FFmpeg Builder tab right next to this library for instant copy-paste commands.',
    tags: ['ffmpeg', 'cli', 'codec', 'h264', 'h265', 'av1', 'filters', 'automation'],
  },
  {
    id: 'ffmpeg-wasm',
    name: 'FFmpeg.wasm',
    category: 'Code & Motion',
    sourceType: 'GitHub',
    url: 'https://github.com/ffmpegwasm/ffmpeg.wasm',
    license: 'MIT (Free)',
    bestFor: 'Client-side browser video processing',
    description:
      'WebAssembly port of FFmpeg that runs transcoding, trimming, compression, and filter graphs directly inside the user’s browser without server uploads.',
    platforms: 'Web / Browser',
    tags: ['wasm', 'browser', 'client-side', 'javascript', 'ffmpeg'],
  },
  {
    id: 'remotion',
    name: 'Remotion',
    category: 'Code & Motion',
    sourceType: 'GitHub',
    url: 'https://github.com/remotion-dev/remotion',
    license: 'Source-available (Free for individuals & small teams)',
    bestFor: 'React-driven programmatic videos & captions',
    description:
      'Write reusable video templates, animated charts, dynamic YouTube intros, and automated short-form clips using React, TypeScript, and CSS.',
    platforms: 'Node.js · Web',
    tip: 'Combine with Whisper JSON output for animated word-by-word karaoke captions.',
    tags: ['react', 'typescript', 'programmatic', 'captions', 'templates'],
  },
  {
    id: 'hyperframes',
    name: 'HyperFrames',
    category: 'Code & Motion',
    sourceType: 'GitHub',
    url: 'https://github.com/heygen-com/hyperframes',
    license: 'Open Source',
    bestFor: 'HTML & GSAP motion graphics for AI agents',
    description:
      'Open-source HTML-to-video motion graphics infrastructure designed for AI workflows — powers Clavion’s own live film preview and LUT/VFX player.',
    platforms: 'Web · Node.js',
    tags: ['html', 'gsap', 'ai video', 'motion graphics', 'clavion'],
  },
  {
    id: 'motion-canvas',
    name: 'Motion Canvas',
    category: 'Code & Motion',
    sourceType: 'GitHub',
    url: 'https://github.com/motion-canvas/motion-canvas',
    license: 'MIT (Free)',
    bestFor: 'Visual explainer & vector animations',
    description:
      'TypeScript animation framework with a live browser timeline scrubber engineered for crisp coding tutorials, math diagrams, and narrated explainers.',
    platforms: 'Web · Node.js',
    tags: ['typescript', 'explainer', 'vector', 'animation', 'timeline'],
  },
  {
    id: 'theatre-js',
    name: 'Theatre.js',
    category: 'Code & Motion',
    sourceType: 'GitHub',
    url: 'https://github.com/theatre-js/theatre',
    license: 'Apache-2.0 (Free)',
    bestFor: 'Keyframe GUI for Three.js & web motion',
    description:
      'JavaScript motion library pairing a visual curve editor with Three.js, DOM, and SVG choreography so you can keyframe camera moves visually.',
    platforms: 'Web · React · Three.js',
    tags: ['keyframes', 'camera', 'threejs', 'animation', 'curves'],
  },
  {
    id: 'manim',
    name: 'Manim Community',
    category: 'Code & Motion',
    sourceType: 'GitHub',
    url: 'https://github.com/ManimCommunity/manim',
    license: 'MIT (Free)',
    bestFor: '3Blue1Brown-style math & science explainers',
    description:
      'Community-maintained Python animation engine for ultra-clean equations, graphs, algorithms, and educational storytelling.',
    platforms: 'Windows · macOS · Linux',
    tags: ['python', 'math', 'education', 'explainer', '3blue1brown'],
  },
  {
    id: 'three-js',
    name: 'Three.js',
    category: 'Code & Motion',
    sourceType: 'GitHub',
    url: 'https://github.com/mrdoob/three.js',
    license: 'MIT (Free)',
    bestFor: 'WebGL/WebGPU 3D scenes & visual loops',
    description:
      'The standard JavaScript 3D library for creating glowing particles, animated product orbits, custom shader backgrounds, and interactive intros.',
    platforms: 'Web · Browser',
    tags: ['3d', 'webgl', 'shaders', 'background', 'intro'],
  },
  {
    id: 'lottie-web',
    name: 'Lottie-Web',
    category: 'Code & Motion',
    sourceType: 'GitHub',
    url: 'https://github.com/airbnb/lottie-web',
    license: 'MIT (Free)',
    bestFor: 'Crisp vector overlays & subscribe badges',
    description:
      'Lightweight vector animation player for JSON motion graphics exported from After Effects or community Lottie libraries.',
    platforms: 'Web · iOS · Android',
    tags: ['lottie', 'json', 'vector', 'overlays', 'icons'],
  },
  {
    id: 'opentimelineio',
    name: 'OpenTimelineIO',
    category: 'Code & Motion',
    sourceType: 'GitHub',
    url: 'https://github.com/AcademySoftwareFoundation/OpenTimelineIO',
    license: 'Apache-2.0 (Free)',
    bestFor: 'Moving timelines between editors (EDL/XML)',
    description:
      'Academy Software Foundation open interchange format to transfer cuts, markers, and tracks cleanly across Premiere, Resolve, Kdenlive, and scripts.',
    platforms: 'Python · C++',
    tags: ['edl', 'xml', 'interchange', 'pipeline', 'academy'],
  },

  // ── 3. AI Enhancement & Smart Cutting ───────────────────────────────────────
  {
    id: 'lossless-cut',
    name: 'LosslessCut',
    category: 'AI Enhancement & Cut',
    sourceType: 'GitHub',
    url: 'https://github.com/mifi/lossless-cut',
    license: 'GPL-2.0 (Free)',
    bestFor: 'Instant zero-quality-loss cutting & merging',
    description:
      'FFmpeg-powered Swiss-army knife that trims, splits, rearranges, and extracts tracks from huge 4K/8K videos in seconds with zero re-encoding loss.',
    platforms: 'Windows · macOS · Linux',
    tip: 'Ideal first step before opening a heavy NLE — strip bad takes cleanly at original bitrate.',
    tags: ['lossless', 'fast cut', 'trim', 'merge', 'ffmpeg', 'no re-encode'],
  },
  {
    id: 'auto-editor',
    name: 'Auto-Editor',
    category: 'AI Enhancement & Cut',
    sourceType: 'GitHub',
    url: 'https://github.com/WyattBlue/auto-editor',
    license: 'Public Domain / Unlicense',
    bestFor: 'Automatically removing silence & dead air',
    description:
      'Command-line tool that detects silent or still sections in raw recordings and exports either a finished jump-cut video or an XML timeline for Resolve/Premiere.',
    platforms: 'Windows · macOS · Linux',
    tip: 'Run with --export resolve to keep every cut editable inside DaVinci Resolve.',
    tags: ['silence removal', 'jump cut', 'automation', 'xml', 'talking head'],
  },
  {
    id: 'pyscenedetect',
    name: 'PySceneDetect',
    category: 'AI Enhancement & Cut',
    sourceType: 'GitHub',
    url: 'https://github.com/Breakthrough/PySceneDetect',
    license: 'BSD-3-Clause (Free)',
    bestFor: 'Auto shot/scene change splitting',
    description:
      'Python & OpenCV tool that automatically detects hard cuts and fades in long videos and splits them into individual scene clips with timestamps.',
    platforms: 'Windows · macOS · Linux',
    tags: ['scene detection', 'split', 'b-roll', 'opencv', 'python'],
  },
  {
    id: 'real-esrgan',
    name: 'Real-ESRGAN',
    category: 'AI Enhancement & Cut',
    sourceType: 'GitHub',
    url: 'https://github.com/xinntao/Real-ESRGAN',
    license: 'BSD-3-Clause (Free)',
    bestFor: 'AI 2x/4x video & image upscaling',
    description:
      'Blind super-resolution AI model that restores sharpness and detail in blurry 480p/720p footage, anime clips, and thumbnails up to crisp 4K.',
    platforms: 'Windows · macOS · Linux (GPU)',
    tags: ['upscale', '4k', 'super resolution', 'restoration', 'ai'],
  },
  {
    id: 'upscayl',
    name: 'Upscayl',
    category: 'AI Enhancement & Cut',
    sourceType: 'GitHub',
    url: 'https://github.com/upscayl/upscayl',
    license: 'AGPL-3.0 (Free)',
    bestFor: 'Easy GUI AI upscaling for thumbnails & stills',
    description:
      'Beautiful desktop wrapper for Real-ESRGAN/Vulkan AI upscaling — zero coding required for crisp thumbnails, frame grabs, and poster art.',
    platforms: 'Windows · macOS · Linux',
    tags: ['upscale', 'thumbnails', 'gui', 'no code', 'vulkan'],
  },
  {
    id: 'rife',
    name: 'RIFE (Frame Interpolation)',
    category: 'AI Enhancement & Cut',
    sourceType: 'GitHub',
    url: 'https://github.com/hzwer/ECCV2022-RIFE',
    license: 'MIT (Free)',
    bestFor: 'Silky 60fps conversion & smooth slow-mo',
    description:
      'Real-Time Intermediate Flow Estimation neural network that synthesizes in-between frames to turn 24/30fps footage into fluid 60fps or slow-motion B-roll.',
    platforms: 'Windows · macOS · Linux (GPU)',
    tags: ['slow motion', '60fps', 'interpolation', 'optical flow', 'ai'],
  },
  {
    id: 'robust-video-matting',
    name: 'RobustVideoMatting (RVM)',
    category: 'AI Enhancement & Cut',
    sourceType: 'GitHub',
    url: 'https://github.com/PeterL1n/RobustVideoMatting',
    license: 'GPL-3.0 (Free)',
    bestFor: 'Hair-level background removal (no green screen)',
    description:
      'Real-time human video matting network with temporal memory that cleanly separates speakers from messy backgrounds without flickering edges.',
    platforms: 'PyTorch · ONNX · Web',
    tags: ['background removal', 'rotoscoping', 'green screen', 'matting', 'ai'],
  },
  {
    id: 'gyroflow',
    name: 'Gyroflow',
    category: 'AI Enhancement & Cut',
    sourceType: 'GitHub',
    url: 'https://github.com/gyroflow/gyroflow',
    license: 'GPL-3.0 (Free)',
    bestFor: 'Cinema-smooth gyro video stabilization',
    description:
      'Open-source hardware-accelerated video stabilization tool using camera/phone IMU gyro data for Sony, GoPro, DJI, Insta360, and Blackmagic footage.',
    platforms: 'Windows · macOS · Linux · iOS · Android',
    tags: ['stabilization', 'gopro', 'drone', 'sony', 'gimbal', 'open source'],
  },
  {
    id: 'handbrake',
    name: 'HandBrake',
    category: 'AI Enhancement & Cut',
    sourceType: 'GitHub',
    url: 'https://github.com/HandBrake/HandBrake',
    license: 'GPL-2.0 (Free)',
    bestFor: 'Visual compression & batch transcoding',
    description:
      'The most popular open-source video transcoder for shrinking huge exports with clean H.264/H.265/AV1 presets, constant quality RF sliders, and batch queues.',
    platforms: 'Windows · macOS · Linux',
    tip: 'RF 18–20 (H.264, Fast/Slow preset) usually shrinks file size 50–70% with near-identical sharpness.',
    tags: ['compress', 'transcode', 'av1', 'h265', 'batch', 'youtube export'],
  },

  // ── 4. Subtitles & Transcription ────────────────────────────────────────────
  {
    id: 'faster-whisper',
    name: 'faster-whisper',
    category: 'Subtitles & Captions',
    sourceType: 'GitHub',
    url: 'https://github.com/SYSTRAN/faster-whisper',
    license: 'MIT (Free)',
    bestFor: '4x faster multilingual auto-captions',
    description:
      'CTranslate2-accelerated implementation of OpenAI Whisper supporting Bangla, English, and 99 languages with tiny memory usage and accurate timestamps.',
    platforms: 'Python · Windows · macOS · Linux',
    tip: 'Use large-v3-turbo model for the strongest Bengali & Banglish transcription accuracy.',
    tags: ['whisper', 'subtitles', 'srt', 'bangla', 'transcription', 'ai'],
  },
  {
    id: 'whisper-cpp',
    name: 'whisper.cpp',
    category: 'Subtitles & Captions',
    sourceType: 'GitHub',
    url: 'https://github.com/ggml-org/whisper.cpp',
    license: 'MIT (Free)',
    bestFor: 'Fast offline CPU/Metal transcription',
    description:
      'Zero-dependency C/C++ port of Whisper that runs blazingly fast locally on laptops, Apple Silicon, or modest CPUs with built-in SRT/VTT export.',
    platforms: 'Windows · macOS · Linux · Web',
    tags: ['offline', 'cpp', 'whisper', 'srt', 'vtt', 'local'],
  },
  {
    id: 'whisperx',
    name: 'WhisperX',
    category: 'Subtitles & Captions',
    sourceType: 'GitHub',
    url: 'https://github.com/m-bain/whisperX',
    license: 'BSD-4-Clause (Free)',
    bestFor: 'Word-level timestamps & speaker labels',
    description:
      'Forced-alignment Whisper pipeline giving millisecond-accurate word timing for animated Shorts/Reels captions plus multi-speaker diarization for podcasts.',
    platforms: 'Python · GPU',
    tags: ['word timestamps', 'diarization', 'podcast', 'karaoke', 'reels'],
  },
  {
    id: 'subtitle-edit',
    name: 'Subtitle Edit',
    category: 'Subtitles & Captions',
    sourceType: 'GitHub',
    url: 'https://github.com/SubtitleEdit/subtitleedit',
    license: 'GPL-3.0 (Free)',
    bestFor: 'Complete visual SRT/ASS subtitle editor',
    description:
      'Best-in-class free desktop subtitle workbench with waveform sync, auto-translate, Whisper integration, Netflix-grade CPS checks, and 300+ formats.',
    platforms: 'Windows · Linux (via Mono)',
    tip: 'Built-in "Audio to text (Whisper)" runs offline right inside the editor.',
    tags: ['srt', 'ass', 'waveform', 'subtitles', 'whisper', 'translate'],
  },
  {
    id: 'aegisub',
    name: 'Aegisub',
    category: 'Subtitles & Captions',
    sourceType: 'GitHub',
    url: 'https://github.com/Aegisub/Aegisub',
    license: 'BSD-3-Clause (Free)',
    bestFor: 'Styled karaoke & animated ASS captions',
    description:
      'Precision typesetting tool for custom kinetic subtitle styles, drop shadows, outlines, karaoke highlight sweeps, and exact frame-locked positioning.',
    platforms: 'Windows · macOS · Linux',
    tags: ['ass', 'karaoke', 'styled captions', 'typesetting', 'anime'],
  },
  {
    id: 'whisper-remotion',
    name: 'whisper-remotion',
    category: 'Subtitles & Captions',
    sourceType: 'GitHub',
    url: 'https://github.com/imtiaj-007/whisper-remotion',
    license: 'Open Source',
    bestFor: 'Auto Reels/TikTok karaoke caption pipeline',
    description:
      'Web app template combining FFmpeg audio extraction, Whisper word transcription, and Remotion dynamic caption rendering.',
    platforms: 'Node.js · Web',
    tags: ['tiktok', 'reels', 'karaoke', 'remotion', 'whisper'],
  },

  // ── 5. Audio Cleanup & Mixing ───────────────────────────────────────────────
  {
    id: 'deepfilternet',
    name: 'DeepFilterNet',
    category: 'Audio & Noise Cleanup',
    sourceType: 'GitHub',
    url: 'https://github.com/Rikorose/DeepFilterNet',
    license: 'MIT / Apache-2.0 (Free)',
    bestFor: 'Free local AI voice noise removal',
    description:
      'Full-band 48kHz deep learning noise suppressor that strips fan hum, traffic, and background hiss from voiceovers — a local alternative to paid podcast enhancers.',
    platforms: 'Windows · macOS · Linux · OBS/VST',
    tip: 'Works both as a CLI batch cleaner and as a real-time LADSPA/VST plugin.',
    tags: ['denoise', 'voice enhance', 'podcast', 'noise removal', 'ai'],
  },
  {
    id: 'demucs',
    name: 'Demucs (Meta)',
    category: 'Audio & Noise Cleanup',
    sourceType: 'GitHub',
    url: 'https://github.com/facebookresearch/demucs',
    license: 'MIT (Free)',
    bestFor: 'Separating clean vocals from music/noise',
    description:
      'State-of-the-art stem separation model that splits any audio track into clean vocals, drums, bass, and instruments — perfect for saving dialogue buried in music.',
    platforms: 'Python · Windows · macOS · Linux',
    tags: ['stem separation', 'vocal isolation', 'meta', 'music removal', 'ai'],
  },
  {
    id: 'audacity',
    name: 'Audacity',
    category: 'Audio & Noise Cleanup',
    sourceType: 'GitHub',
    url: 'https://github.com/audacity/audacity',
    license: 'GPL-3.0 (Free)',
    bestFor: 'Multi-track voiceover editing & mastering',
    description:
      'Iconic free audio editor for recording clean narration, EQ, compression, noise reduction, de-essing, and loudness normalization to -14 LUFS.',
    platforms: 'Windows · macOS · Linux',
    tip: 'Voiceover chain: High-Pass 80Hz → Noise Reduction → Compressor (3:1) → Loudness Norm (-14 LUFS).',
    tags: ['voiceover', 'eq', 'compressor', 'lufs', 'audio editing'],
  },
  {
    id: 'tenacity',
    name: 'Tenacity',
    category: 'Audio & Noise Cleanup',
    sourceType: 'GitHub',
    url: 'https://github.com/tenacityteam/tenacity',
    license: 'GPL-2.0+ (Free)',
    bestFor: 'Privacy-first Audacity fork',
    description:
      'Clean, telemetry-free community fork of Audacity focused on fast, reliable offline voice editing and podcast mastering.',
    platforms: 'Windows · macOS · Linux',
    tags: ['audio', 'offline', 'privacy', 'audacity fork'],
  },
  {
    id: 'yt-dlp',
    name: 'yt-dlp',
    category: 'Audio & Noise Cleanup',
    sourceType: 'GitHub',
    url: 'https://github.com/yt-dlp/yt-dlp',
    license: 'Unlicense (Free)',
    bestFor: 'Saving your own or licensed reference media',
    description:
      'Feature-rich FFmpeg companion CLI for archiving your own uploaded footage, CC-licensed reference clips, subtitles, and metadata across 1,000+ sites.',
    platforms: 'Windows · macOS · Linux',
    tip: 'Only archive content you own or hold clear permission/Creative Commons rights to use.',
    tags: ['download', 'archive', 'subtitles', 'cli', 'ffmpeg'],
  },

  // ── 6. Recording & Capture ──────────────────────────────────────────────────
  {
    id: 'obs-studio',
    name: 'OBS Studio',
    category: 'Recording & Capture',
    sourceType: 'GitHub',
    url: 'https://github.com/obsproject/obs-studio',
    license: 'GPL-2.0 (Free)',
    bestFor: '4K screen recording, multi-cam & streaming',
    description:
      'The gold-standard open-source capture studio with separate audio track recording (mic vs desktop), GPU encoding, scene transitions, and virtual camera.',
    platforms: 'Windows · macOS · Linux',
    tip: 'Always record to MKV (crash-safe) and enable "Auto-remux to MP4" in Advanced Settings.',
    tags: ['screen record', 'streaming', 'tutorials', 'multi-track audio', 'gaming'],
  },
  {
    id: 'sharex',
    name: 'ShareX',
    category: 'Recording & Capture',
    sourceType: 'GitHub',
    url: 'https://github.com/ShareX/ShareX',
    license: 'GPL-3.0 (Free)',
    bestFor: 'Instant screen GIFs, callouts & region clips',
    description:
      'Ultra-light Windows capture suite for quick region recordings, scrolling screenshots, animated GIFs, and annotated tutorial graphics.',
    platforms: 'Windows',
    tags: ['screenshot', 'gif', 'region capture', 'tutorial', 'windows'],
  },

  // ── 7. Stock Footage & B-Roll ───────────────────────────────────────────────
  {
    id: 'pexels-video',
    name: 'Pexels Video',
    category: 'Stock Footage',
    sourceType: 'Web Library',
    url: 'https://www.pexels.com/videos/',
    license: 'Free Commercial (No Attribution)',
    bestFor: 'Cinematic 4K & vertical 9:16 B-roll',
    description:
      'Thousands of curated, high-resolution horizontal and vertical stock clips shot by real filmmakers — safe for monetized YouTube and client ads.',
    tags: ['stock video', '4k', 'b-roll', 'vertical', 'reels', 'no copyright'],
  },
  {
    id: 'pixabay-video',
    name: 'Pixabay Video',
    category: 'Stock Footage',
    sourceType: 'Web Library',
    url: 'https://pixabay.com/videos/',
    license: 'Pixabay Content License (Free)',
    bestFor: 'Huge B-roll, abstract loops & green screens',
    description:
      'Massive free catalog of 4K footage, timelapses, animated backgrounds, particles, and green-screen overlays cleared for commercial use.',
    tags: ['stock video', 'loops', 'green screen', 'timelapse', 'no copyright'],
  },
  {
    id: 'mixkit-video',
    name: 'Mixkit Stock Video',
    category: 'Stock Footage',
    sourceType: 'Web Library',
    url: 'https://mixkit.co/free-stock-video/',
    license: 'Mixkit Free License',
    bestFor: 'Curated polished clips with zero signup',
    description:
      'Envato-curated collection of clean HD/4K lifestyle, tech, drone, and nature video clips downloadable instantly without creating an account.',
    tags: ['stock video', 'curated', 'no signup', '4k', 'commercial'],
  },
  {
    id: 'coverr',
    name: 'Coverr',
    category: 'Stock Footage',
    sourceType: 'Web Library',
    url: 'https://coverr.co/',
    license: 'Free Commercial (No Attribution)',
    bestFor: 'Moody modern hero clips & workspace B-roll',
    description:
      'Hand-picked aesthetic stock video clips great for documentary intros, tech explainers, and looping ambient backgrounds.',
    tags: ['aesthetic', 'documentary', 'loop', 'tech', 'b-roll'],
  },
  {
    id: 'dareful',
    name: 'Dareful',
    category: 'Stock Footage',
    sourceType: 'Web Library',
    url: 'https://dareful.com/',
    license: 'CC BY 4.0 (Free)',
    bestFor: 'Ultra-sharp 4K aerial & nature shots',
    description:
      'High-bitrate 4K drone, landscape, ocean, and starry night footage shot specifically for clean color grading in editing timelines.',
    tags: ['4k', 'drone', 'nature', 'aerial', 'raw look'],
  },
  {
    id: 'videvo',
    name: 'Videvo',
    category: 'Stock Footage',
    sourceType: 'Web Library',
    url: 'https://www.videvo.net/',
    license: 'Mixed Free / CC (Check badge)',
    bestFor: 'Standard B-roll & motion background plates',
    description:
      'Large archive mixing royalty-free clips and Creative Commons shots — filter specifically for "Free" and verify the license badge before commercial publish.',
    tip: 'Always check whether an individual clip requires attribution.',
    tags: ['stock video', 'motion background', 'b-roll'],
  },
  {
    id: 'nasa-library',
    name: 'NASA Image & Video Library',
    category: 'Stock Footage',
    sourceType: 'Web Library',
    url: 'https://images.nasa.gov/',
    license: 'Public Domain (Free)',
    bestFor: 'Space, rockets, Earth & science documentaries',
    description:
      'Official NASA archive of breathtaking HD/4K rocket launches, spacewalks, nebulae, and Earth-from-orbit video free for documentaries and explainers.',
    tags: ['space', 'science', 'public domain', 'documentary', '4k', 'nasa'],
  },
  {
    id: 'internet-archive',
    name: 'Internet Archive (Prelinger)',
    category: 'Stock Footage',
    sourceType: 'Web Library',
    url: 'https://archive.org/details/prelinger',
    license: 'Public Domain / CC',
    bestFor: 'Vintage archival film & retro documentary B-roll',
    description:
      'Thousands of classic archival films, historical newsreels, and 16mm educational reels ideal for nostalgic essays and mystery videos.',
    tags: ['vintage', 'archival', 'documentary', 'public domain', 'history'],
  },
  {
    id: 'wikimedia-commons',
    name: 'Wikimedia Commons',
    category: 'Stock Footage',
    sourceType: 'Web Library',
    url: 'https://commons.wikimedia.org/',
    license: 'Public Domain / CC',
    bestFor: 'Historical photos, maps & educational video',
    description:
      'Open repository of millions of public-domain historical photos, country maps, diagrams, and recordings ideal for Ken Burns documentary pans.',
    tags: ['history', 'maps', 'documentary', 'photos', 'public domain'],
  },

  // ── 8. Music & Sound Effects (SFX) ──────────────────────────────────────────
  {
    id: 'youtube-audio-lib',
    name: 'YouTube Audio Library',
    category: 'Music & SFX',
    sourceType: 'Web Library',
    url: 'https://studio.youtube.com/',
    license: 'Free (Zero Content ID claims)',
    bestFor: '100% claim-safe monetized YouTube videos',
    description:
      'Google’s built-in catalog of thousands of music tracks and foley sound effects searchable by mood, genre, tempo, and attribution requirement.',
    tip: 'Filter "Attribution not required" for effortless clean uploads.',
    tags: ['music', 'sfx', 'youtube safe', 'no copyright', 'monetization'],
  },
  {
    id: 'freesound',
    name: 'Freesound',
    category: 'Music & SFX',
    sourceType: 'Web Library',
    url: 'https://freesound.org/',
    license: 'Creative Commons (CC0 / BY)',
    bestFor: 'Huge community foley, ambience & real SFX',
    description:
      'University-run collaborative database of over half a million real-world sound recordings — wind, footsteps, risers, UI clicks, doors, and horror atmospheres.',
    tip: 'Click the "Creative Commons 0" filter on the left for unrestricted commercial use with no credit needed.',
    tags: ['sfx', 'foley', 'cc0', 'ambience', 'whoosh', 'riser'],
  },
  {
    id: 'mixkit-audio',
    name: 'Mixkit SFX & Music',
    category: 'Music & SFX',
    sourceType: 'Web Library',
    url: 'https://mixkit.co/free-sound-effects/',
    license: 'Mixkit Free License',
    bestFor: 'Punchy whooshes, hits, transitions & beats',
    description:
      'Clean, instantly downloadable sound effects and royalty-free background music categorized for video transitions, vlogs, gaming, and cinematic trailers.',
    tags: ['sfx', 'whoosh', 'transition', 'music', 'no signup'],
  },
  {
    id: 'pixabay-audio',
    name: 'Pixabay Music & SFX',
    category: 'Music & SFX',
    sourceType: 'Web Library',
    url: 'https://pixabay.com/music/',
    license: 'Pixabay Content License (Free)',
    bestFor: 'Background scores, lo-fi & dramatic tracks',
    description:
      'Rich library of royalty-free instrumental tracks and sound effects covering cinematic tension, lo-fi, upbeat creator hooks, and documentary beds.',
    tags: ['music', 'sfx', 'lofi', 'cinematic', 'royalty free'],
  },
  {
    id: 'sonniss-gdc',
    name: 'Sonniss GDC Audio Archive',
    category: 'Music & SFX',
    sourceType: 'Web Library',
    url: 'https://sonniss.com/gameaudiogdc',
    license: 'Royalty-Free Commercial (No Attribution)',
    bestFor: 'Hollywood-tier gigabytes of WAV sound effects',
    description:
      'Famous annual multi-gigabyte free bundles of studio-grade 96kHz/24-bit WAV impacts, cinematic swooshes, mechanical clicks, and ambiences from pro sound houses.',
    tip: 'One of the single highest-value free SFX archives on the entire internet.',
    tags: ['sfx', 'wav', 'gdc', 'cinematic', 'commercial', 'bundle'],
  },
  {
    id: 'bbc-sfx',
    name: 'BBC Sound Effects',
    category: 'Music & SFX',
    sourceType: 'Web Library',
    url: 'https://sound-effects.bbcrewind.co.uk/',
    license: 'RemArc (Free personal/educational/research)',
    bestFor: '33,000+ vintage & authentic ambient sounds',
    description:
      'Historic BBC archive of authentic city ambiences, weather, crowds, animals, and broadcast foley.',
    tip: 'Free for personal, educational, and research projects; verify license before commercial ads.',
    tags: ['ambience', 'archive', 'foley', 'bbc', 'documentary'],
  },
  {
    id: 'openverse',
    name: 'Openverse',
    category: 'Music & SFX',
    sourceType: 'Web Library',
    url: 'https://openverse.org/',
    license: 'CC / Public Domain',
    bestFor: 'Unified search for open-licensed images & audio',
    description:
      'Open-source search engine indexing hundreds of millions of Creative Commons and public-domain images, illustrations, and audio files from one bar.',
    tags: ['search', 'creative commons', 'audio', 'images', 'public domain'],
  },
  {
    id: 'incompetech',
    name: 'Incompetech (Kevin MacLeod)',
    category: 'Music & SFX',
    sourceType: 'Web Library',
    url: 'https://incompetech.com/music/royalty-free/music.html',
    license: 'CC BY 4.0 (Credit required)',
    bestFor: 'Iconic YouTube storytelling & mystery music',
    description:
      'Classic creator-loved library of suspense, comedy, documentary, and storytelling background tracks organized by mood and BPM.',
    tip: 'Paste the short attribution line into your video description to stay strike-free.',
    tags: ['storytelling', 'mystery', 'youtube music', 'cc by', 'mood'],
  },
  {
    id: 'free-music-archive',
    name: 'Free Music Archive',
    category: 'Music & SFX',
    sourceType: 'Web Library',
    url: 'https://freemusicarchive.org/',
    license: 'Creative Commons (Varies by track)',
    bestFor: 'Indie songs, acoustic beds & ambient scores',
    description:
      'Curated open music library from independent artists across electronic, classical, jazz, folk, and documentary ambient genres.',
    tags: ['indie', 'ambient', 'music', 'creative commons'],
  },

  // ── 9. Color Grading, LUTs & Shaders ────────────────────────────────────────
  {
    id: 'opencolorio',
    name: 'OpenColorIO',
    category: 'Color, LUTs & Shaders',
    sourceType: 'GitHub',
    url: 'https://github.com/AcademySoftwareFoundation/OpenColorIO',
    license: 'BSD-3-Clause (Free)',
    bestFor: 'ACES & Hollywood-grade color management',
    description:
      'The industry-standard open color management engine powering film pipelines across Blender, Natron, Houdini, and major VFX studios.',
    platforms: 'Windows · macOS · Linux',
    tags: ['aces', 'color management', 'cinema', 'pipeline', 'vfx'],
  },
  {
    id: 'lutgen-rs',
    name: 'lutgen-rs',
    category: 'Color, LUTs & Shaders',
    sourceType: 'GitHub',
    url: 'https://github.com/ozwaldorf/lutgen-rs',
    license: 'MIT (Free)',
    bestFor: 'Generating custom color palettes & Hald CLUTs',
    description:
      'Fast Rust CLI tool to generate custom filmic lookup tables and color-palette LUTs for consistent visual branding across footage and graphics.',
    platforms: 'Windows · macOS · Linux',
    tags: ['lut', 'palette', 'rust', 'color grading', 'clut'],
  },
  {
    id: 'gl-transitions',
    name: 'GL Transitions',
    category: 'Color, LUTs & Shaders',
    sourceType: 'GitHub',
    url: 'https://github.com/gl-transitions/gl-transitions',
    license: 'MIT (Free)',
    bestFor: '100+ open GPU GLSL video transitions',
    description:
      'Community-curated collection of smooth GPU-accelerated transitions (zooms, light warps, ripples, page flips, directional wipes) usable in WebGL, FFmpeg, and apps.',
    platforms: 'WebGL · FFmpeg · Apps',
    tags: ['transitions', 'glsl', 'shader', 'gpu', 'wipe', 'zoom'],
  },
  {
    id: 'shadertoy',
    name: 'Shadertoy',
    category: 'Color, LUTs & Shaders',
    sourceType: 'Web Library',
    url: 'https://www.shadertoy.com/',
    license: 'CC BY-NC-SA (Check individual shader)',
    bestFor: 'Procedural sci-fi, plasma & abstract backdrops',
    description:
      'Massive WebGL shader playground for learning and creating hypnotic looping abstract backgrounds, glitch effects, and optical distortions.',
    tip: 'Always verify the specific license inside each shader header before commercial use.',
    tags: ['shader', 'webgl', 'abstract', 'glitch', 'loops'],
  },
  {
    id: 'mixkit-luts',
    name: 'Mixkit Free LUTs',
    category: 'Color, LUTs & Shaders',
    sourceType: 'Web Library',
    url: 'https://mixkit.co/free-premiere-pro-templates/discover/luts/',
    license: 'Mixkit Free License',
    bestFor: 'Drop-in cinematic .cube LUT packs',
    description:
      'Ready-to-use free .cube LUT packs for teal-and-orange, moody night, warm vintage, and high-contrast cinema grades in Resolve, Premiere, or FFmpeg.',
    tags: ['lut', 'cube', 'color grading', 'davinci', 'premiere'],
  },
  {
    id: 'poly-haven',
    name: 'Poly Haven',
    category: 'Color, LUTs & Shaders',
    sourceType: 'Web Library',
    url: 'https://polyhaven.com/',
    license: 'CC0 (Public Domain)',
    bestFor: 'Free 8K/16K HDRIs, PBR textures & 3D props',
    description:
      '100% CC0 library of studio HDRI lighting maps, grunge/concrete/paper textures, and photorealistic 3D assets ideal for Blender intros and motion backgrounds.',
    tags: ['cc0', 'hdri', 'textures', 'blender', '3d', 'backgrounds'],
  },

  // ── 10. VFX, Overlays & Motion Assets ───────────────────────────────────────
  {
    id: 'mixkit-templates',
    name: 'Mixkit Templates & Overlays',
    category: 'VFX & Overlays',
    sourceType: 'Web Library',
    url: 'https://mixkit.co/free-video-templates/',
    license: 'Mixkit Free License',
    bestFor: 'Free lower thirds, titles & transitions',
    description:
      'Downloadable templates for DaVinci Resolve, Premiere Pro, After Effects, and Final Cut Pro covering openers, callouts, and social titles.',
    tags: ['templates', 'lower thirds', 'titles', 'davinci', 'premiere', 'transitions'],
  },
  {
    id: 'productioncrate',
    name: 'ProductionCrate (Free Tier)',
    category: 'VFX & Overlays',
    sourceType: 'Web Library',
    url: 'https://footagecrate.com/',
    license: 'Free Account Tier (5 downloads/day)',
    bestFor: 'Pro smoke, sparks, dust, fire & light leaks',
    description:
      'Studio-quality transparent VFX elements including fog plumes, embers, flashes, lens flares, and sci-fi HUDs designed to blend in Screen/Add mode.',
    tags: ['vfx', 'smoke', 'sparks', 'light leaks', 'overlays', 'alpha'],
  },
  {
    id: 'premiumbeat-freebies',
    name: 'PremiumBeat Free Packs',
    category: 'VFX & Overlays',
    sourceType: 'Web Library',
    url: 'https://www.premiumbeat.com/blog/category/free-for-video/',
    license: 'Free Commercial Downloads',
    bestFor: 'Film grain, dust scratches & light-leak packs',
    description:
      'Curated free downloads including real 4K film grain scans, anamorphic lens flares, 8mm dust overlays, and cinematic LUT bundles.',
    tags: ['film grain', 'light leaks', 'overlays', '8mm', 'dust'],
  },
  {
    id: 'lottiefiles-free',
    name: 'LottieFiles (Free Animations)',
    category: 'VFX & Overlays',
    sourceType: 'Web Library',
    url: 'https://lottiefiles.com/free-animations',
    license: 'Lottie Simple License (Free)',
    bestFor: 'Clean animated icons, arrows & subscribe CTAs',
    description:
      'Thousands of crisp, transparent vector motion animations you can export as MP4, WebM, GIF, or JSON overlays for explainer videos.',
    tags: ['lottie', 'icons', 'cta', 'arrows', 'motion', 'explainer'],
  },
  {
    id: 'mycreativefx',
    name: 'MyCreativeFX',
    category: 'VFX & Overlays',
    sourceType: 'Web Library',
    url: 'https://mycreativefx.com/',
    license: 'Free Downloads (Check pack notes)',
    bestFor: 'Quick explosions, glitches & particle overlays',
    description:
      'Creator-oriented VFX packs with ready-to-composite sparks, film burns, glitch transitions, and dramatic energy elements.',
    tags: ['vfx', 'glitch', 'film burn', 'particles', 'overlays'],
  },

  // ── 11. Commercial-Safe Fonts ───────────────────────────────────────────────
  {
    id: 'google-fonts',
    name: 'Google Fonts (inc. বাংলা)',
    category: 'Commercial-Safe Fonts',
    sourceType: 'Web Library',
    url: 'https://fonts.google.com/',
    license: 'OFL / Apache-2.0 (100% Commercial Free)',
    bestFor: 'Subtitles, thumbnails & Bangla typography',
    description:
      'Gold-standard open font directory — grab Hind Siliguri, Noto Sans Bengali, and Baloo Da 2 for ultra-sharp Bangla video titles, plus Poppins, Bebas Neue, and Manrope for English.',
    tip: 'Pair Bebas Neue or Archivo Black (bold hooks) with Hind Siliguri (clean Bangla captions).',
    tags: ['fonts', 'bangla', 'hind siliguri', 'noto sans bengali', 'thumbnails', 'ofl'],
  },
  {
    id: 'fontshare',
    name: 'Fontshare',
    category: 'Commercial-Safe Fonts',
    sourceType: 'Web Library',
    url: 'https://www.fontshare.com/',
    license: 'ITF Free Font License (Commercial Free)',
    bestFor: 'Modern agency-grade display & title fonts',
    description:
      'Curated foundry-level fonts (Satoshi, Clash Display, Cabinet Grotesk, General Sans) completely free for commercial thumbnails, YouTube intros, and client edits.',
    tags: ['fonts', 'display', 'modern', 'satoshi', 'clash display', 'titles'],
  },
  {
    id: 'font-squirrel',
    name: 'Font Squirrel',
    category: 'Commercial-Safe Fonts',
    sourceType: 'Web Library',
    url: 'https://www.fontsquirrel.com/',
    license: 'Commercial-Cleared Free Licenses',
    bestFor: 'Hand-verified serif, condensed & retro fonts',
    description:
      'Directory that filters exclusively for genuinely free commercial-use fonts, saving you from accidental font-license disputes on monetized channels.',
    tags: ['fonts', 'commercial free', 'serif', 'condensed', 'thumbnails'],
  },
  {
    id: 'dafont-free',
    name: 'DaFont (100% Free filter)',
    category: 'Commercial-Safe Fonts',
    sourceType: 'Web Library',
    url: 'https://www.dafont.com/themes.php',
    license: 'Mixed — Filter strictly to "100% Free"',
    bestFor: 'Horror, brush, pixel & expressive thumbnail fonts',
    description:
      'Huge collection of stylized display fonts for eye-catching YouTube thumbnails and mystery titles.',
    tip: 'Click "More options" → check "100% Free" and "Public domain" before using in monetized videos.',
    tags: ['fonts', 'thumbnail', 'horror', 'brush', 'stylized'],
  },
];
