import type { ClavionCorePluginCategory, ClavionPluginDefinition } from '../types/clavion';
import {
  ECOSYSTEM_CATEGORY_LABELS,
  ECOSYSTEM_CATEGORY_ORDER,
  ECOSYSTEM_CLAVION_PLUGINS,
} from './ecosystemPlugins';

export const PLUGIN_CATEGORY_LABELS: Record<ClavionCorePluginCategory, string> = {
  search: 'Web, Books & Live Search',
  video: 'HyperFrames & Video FX',
  youtube: 'YouTube & Social Growth',
  audio: 'Voice, TTS & Audio Studio',
  compute: 'Python, Math & Finance',
  developer: '3D WebGL, Charts & Code',
  documents: '50-File Reader & Maps',
  apex: '8-Pillar Apex & Edge',
};

export { ECOSYSTEM_CATEGORY_LABELS, ECOSYSTEM_CATEGORY_ORDER, ECOSYSTEM_CLAVION_PLUGINS };

export const FREE_CLAVION_PLUGINS: ClavionPluginDefinition[] = [
  {
    id: 'frontier_chain',
    name: 'Frontier Stateful Interactions',
    category: 'apex',
    tagline: 'Stateful multi-turn reasoning with live thought trace & tools',
    description:
      'Runs Google Gemini Interactions API with server-side previous_interaction_id chaining, live thought summaries, deterministic web search, URL fetch, Python Code Execution, and engineering tools.',
    badge: 'Free Tier',
    directive:
      'Frontier Stateful Reasoning Active: Ground claims with live tools, expose assumptions clearly, and execute deterministic checks.',
    quickPrompt:
      'Stress-test a zero-trust webhook ingestion pipeline with HMAC, idempotency keys, exponential backoff, and SSRF protection.',
    targetTab: 'frontier',
    isDefaultEnabled: true,
  },
  {
    id: 'adversarial_multi_ai_council',
    name: '3-AI Adversarial Council & Synthesis',
    category: 'apex',
    tagline: 'Concurrently debates 3 distinct AI minds & audits contradictions',
    description:
      'Runs Primary Strategist (Gemini Helium), Adversarial Skeptic (Gemini 4 Hydrogen), and Open-Weights Lateral Thinker (Gemma 4 31B) in parallel with live web grounding, conflict matrix, and calibrated Decision audit.',
    badge: '1-of-1 Engine',
    directive:
      'Multi-AI Adversarial Council Active: Surface hidden assumptions, failure modes, and verifiable trade-offs clearly.',
    quickPrompt:
      'Stress-test my SaaS or YouTube product strategy by surfacing hidden technical, financial, and retention blind spots.',
    targetTab: 'autopilot',
    isDefaultEnabled: true,
  },
  {
    id: 'one_click_creation_factory',
    name: '1-Click Complete Media Factory',
    category: 'video',
    tagline: 'One prompt -> Research, Script, Video Player, .SRT & MP3 Voiceover',
    description:
      'Executes live web grounding, full high-retention script, scene timeline, interactive HyperFrames HTML5 video composition, .srt subtitles, and real narrator MP3 synthesis in a single automated run.',
    badge: 'All-in-One',
    directive:
      'One-Click Media Factory Active: Package ideas directly into scenes, timecodes, clean narrator script, and SEO metadata.',
    quickPrompt:
      'Turn my topic into a complete short film bundle with script, subtitles, voiceover narration, and visual cuts.',
    targetTab: 'autopilot',
    isDefaultEnabled: true,
  },
  {
    id: 'hyperframes_studio',
    name: 'HyperFrames Video Engine',
    category: 'video',
    tagline: 'HTML/CSS/GSAP composable video runtime & live scrub player',
    description:
      'Powered by heygen-com/hyperframes (@hyperframes/core, @hyperframes/sdk, @hyperframes/player). Builds deterministic time-synced scenes with real WebGL2 VFX shaders & LUT color grading.',
    badge: 'Installed',
    directive:
      'HyperFrames Video Plugin Active: Generate seekable HyperFrames composition blocks or matched EDL timelines with free color grading presets and transitions.',
    quickPrompt:
      'Build a 15-second futuristic HyperFrames promo composition with kinetic typography and cinematic transitions in Canvas.',
    targetTab: 'video_editor',
    isDefaultEnabled: true,
  },
  {
    id: 'free_vfx_lut_pack',
    name: 'Free Cinema Transitions & VFX Pack',
    category: 'video',
    tagline: '20+ free transitions, color grades & shader effects',
    description:
      'Includes Whip Pan, Light Leak, Zoom Punch, Luma Fade, VHS Static Cut, Teal & Orange, Cyberpunk Neon, Film Grain, Bloom, and Chromatic Aberration.',
    badge: 'Free Pack',
    directive:
      'Free VFX & Transitions Plugin Active: Auto-select optimal free transitions (Whip Pan, Light Leak, Zoom Punch, Luma Fade, Cross Dissolve) and color grades for every scene.',
    quickPrompt:
      'Plan a high-retention 45-second video edit matching 4 images and 2 clips with free transitions and Teal & Orange color grading.',
    targetTab: 'video_editor',
    isDefaultEnabled: true,
  },
  {
    id: 'voice_sync_edl',
    name: 'Voiceover Script-to-Timeline Matcher',
    category: 'video',
    tagline: 'Syncs uploaded images, videos & MP3 voiceovers chronologically',
    description:
      'Matches uploaded audio narration beats, pauses, and dialogue hooks directly to visual keyframes with -16dB audio ducking cues.',
    badge: 'Free',
    directive:
      'Voice-Sync EDL Plugin Active: Align uploaded image, video, and MP3/WAV voiceover filenames strictly beat-by-beat with script timecodes.',
    quickPrompt:
      'I will upload my images, videos, and voiceover script — build a beat-synced video timeline table right in chat.',
    targetTab: 'video_editor',
    isDefaultEnabled: true,
  },
  {
    id: 'live_web_search',
    name: 'Live Web Search & Citations',
    category: 'search',
    tagline: 'Real-time Google Search grounding & source verification',
    description:
      'Verifies breaking news, live prices, recent releases, documentation, and current world facts with clickable source links.',
    badge: 'Live Grounded',
    directive:
      'Web Grounding Plugin Active: Cross-check empirical facts and time-sensitive claims via search_web_sources and cite authoritative URLs.',
    quickPrompt: 'Search the latest AI breakthroughs and verified tech headlines from this week.',
    recommendedTool: 'search',
    isDefaultEnabled: true,
  },
  {
    id: 'deep_research_waves',
    name: 'Multi-Wave Deep Research',
    category: 'search',
    tagline: 'Parallel multi-angle investigation & executive reports',
    description:
      'Launches concurrent research waves across primary docs, academic citations, and competing viewpoints to synthesize comprehensive briefings.',
    badge: 'Free Lab',
    directive:
      'Deep Research Plugin Active: Decompose complex topics into multiple independent research angles and synthesize cited insights.',
    quickPrompt: 'Run a structured deep research analysis comparing edge AI vs cloud inference in 2026.',
    targetTab: 'deep_research',
    isDefaultEnabled: true,
  },
  {
    id: 'free_books_archive',
    name: 'Open Books, Scriptures & Archives',
    category: 'search',
    tagline: 'Internet Archive, Open Library, Wikisource, Quran & Gita APIs',
    description:
      'Retrieves verified public-domain books, Bengali/English Wikisource chapters, historical constitutions, philosophy, and Crossref papers.',
    badge: 'Open Library',
    directive:
      'Scholarly & Books Plugin Active: Use search_free_books and fetch_webpage to verify exact editions, authors, and passages.',
    quickPrompt: 'Find verified free open-access editions and core ideas of Kautilya’s Arthashastra and Ibn Khaldun’s Muqaddimah.',
    recommendedTool: 'search',
    isDefaultEnabled: true,
  },
  {
    id: 'webpage_reader',
    name: 'Full Webpage & Article Scraper',
    category: 'search',
    tagline: 'Reads full clean text from any public URL on demand',
    description:
      'Extracts structured content from articles, docs, blogs, and landing pages directly into your conversation context.',
    badge: 'Free Tool',
    directive:
      'Webpage Reader Plugin Active: Call fetch_webpage whenever the user provides a URL or needs exact webpage text.',
    quickPrompt: 'Summarize the core features and architecture from https://github.com/heygen-com/hyperframes',
    recommendedTool: 'search',
    isDefaultEnabled: true,
  },
  {
    id: 'youtube_dna_cloner',
    name: 'YouTube Channel DNA Cloner',
    category: 'youtube',
    tagline: 'Extracts creator hook style, niche gaps & winning formats',
    description:
      'Inspects any public YouTube channel to extract tone signature, audience persona, viral topics, and growth bottlenecks without inventing stats.',
    badge: 'Creator Pro',
    directive:
      'YouTube DNA Plugin Active: Ground channel audits strictly in inspect_channel_or_business and deliver high-retention hook formulas.',
    quickPrompt: 'Audit my YouTube channel strategy and give 5 viral high-CTR video packaging angles.',
    targetTab: 'youtube',
    isDefaultEnabled: true,
  },
  {
    id: 'viral_script_packager',
    name: 'Viral Shorts & Long Script Packager',
    category: 'youtube',
    tagline: 'Hook variations, scene prompts, SEO tags & thumbnail concepts',
    description:
      'Generates ready-to-shoot Shorts or long-form scripts paired with image/video prompts, clean voiceover narration, chapters, and pinned comments.',
    badge: 'Free Pack',
    directive:
      'Viral Script Plugin Active: Include retention hooks, visual b-roll prompts, and CTR-optimized metadata when writing YouTube scripts.',
    quickPrompt: 'Write a 60-second viral YouTube Shorts script with scene-by-scene AI image prompts and thumbnail text.',
    targetTab: 'youtube',
    isDefaultEnabled: true,
  },
  {
    id: 'social_business_auditor',
    name: 'Facebook & Business Growth Auditor',
    category: 'youtube',
    tagline: 'Social page positioning, funnel design & monetization sprints',
    description:
      'Audits public social links or business websites and builds 7-day action sprints for audience acquisition and monetization.',
    badge: 'Free Growth',
    directive:
      'Business & Social Auditor Plugin Active: Inspect social/business URLs safely and produce concrete 7-day execution playbooks.',
    quickPrompt: 'Build a 7-day social + Reels growth funnel for an online digital creator brand.',
    recommendedTool: 'search',
    isDefaultEnabled: false,
  },
  {
    id: 'voice_tts_mp3',
    name: '2,000+ Realistic Voices & MP3 Studio',
    category: 'audio',
    tagline: 'Bangla (bn-IN), English & global studio narrators with MP3 export',
    description:
      'Synthesizes crisp voiceovers in Bengali, English, Hindi, Arabic, and dozens of accents with instant MP3 & WAV downloads.',
    badge: 'MP3 Export',
    directive:
      'Voice TTS Plugin Active: When drafting voiceovers, format clean speakable narration scripts ready for Voice Studio MP3 synthesis.',
    quickPrompt: 'Draft a clean 30-second dramatic Bengali & English voiceover narration ready for MP3 synthesis.',
    targetTab: 'tts',
    isDefaultEnabled: true,
  },
  {
    id: 'dual_host_podcast',
    name: 'Two-Host AI Podcast Generator',
    category: 'audio',
    tagline: 'Turns notes, articles, or docs into natural multi-speaker audio',
    description:
      'Writes an engaging dialogue between two distinct voice personas and renders a downloadable MP3 podcast episode.',
    badge: 'Free Audio',
    directive:
      'Podcast Synthesizer Plugin Active: Structure conversational two-speaker dialogues cleanly when podcast scripts are requested.',
    quickPrompt: 'Create a lively 2-host podcast script debating whether AI browsers will replace traditional apps.',
    targetTab: 'podcast',
    isDefaultEnabled: false,
  },
  {
    id: 'audio_transcriber',
    name: 'Universal Audio & Voice Transcriber',
    category: 'audio',
    tagline: 'Transcribes MP3, WAV, M4A, WebM & live mic recordings',
    description:
      'Converts voice notes or uploaded audio files into clean structured transcripts with action items or subtitles.',
    badge: 'Free Mic',
    directive:
      'Audio Transcriber Plugin Active: Extract accurate timestamps, speaker dialogue, and clean summaries from attached audio files.',
    quickPrompt: 'I am attaching an audio voice note — transcribe it cleanly and summarize key action points.',
    isDefaultEnabled: true,
  },
  {
    id: 'python_sandbox',
    name: 'Python Code Execution Sandbox',
    category: 'compute',
    tagline: 'Runs live Python to verify math, algorithms & CSV data',
    description:
      'Executes real Python code in a server sandbox so calculations, regressions, simulations, and data checks never rely on guesswork.',
    badge: 'Verified Code',
    directive:
      'Python Sandbox Plugin Active: Run Python code execution whenever exact numerical verification, statistics, or algorithmic checks help.',
    quickPrompt: 'Use Python to compute compound growth scenarios and print a verified comparison table.',
    recommendedTool: 'python',
    isDefaultEnabled: true,
  },
  {
    id: 'precision_math_calc',
    name: 'Scientific Expression Evaluator',
    category: 'compute',
    tagline: 'Zero-hallucination deterministic symbolic & numeric math',
    description:
      'Evaluates complex equations, trigonometry, logarithms, and unit conversions deterministically without LLM rounding mistakes.',
    badge: 'Exact Math',
    directive:
      'Deterministic Math Plugin Active: Use evaluate_math and convert_units for all non-trivial calculations and unit conversions.',
    quickPrompt: 'Calculate exact orbital velocity, energy conversion, and compound percentages deterministically.',
    isDefaultEnabled: true,
  },
  {
    id: 'finance_emi_cagr',
    name: 'Finance Calculator (EMI, CAGR, LTV)',
    category: 'compute',
    tagline: 'Exact financial modeling for loans, investments & unit economics',
    description:
      'Computes EMI schedules, CAGR returns, SaaS LTV/CAC payback, and ROI cashflows using audited financial formulas.',
    badge: 'Free Finance',
    directive:
      'Finance Plugin Active: Call solve_finance_math for loans, EMI, CAGR, ROI, or unit economics modeling.',
    quickPrompt: 'Model a 5-year business investment CAGR, monthly EMI schedule, and break-even sensitivity.',
    isDefaultEnabled: true,
  },
  {
    id: 'dataset_stats_engine',
    name: 'Dataset Statistics & Outlier Profiler',
    category: 'compute',
    tagline: 'Mean, median, std-dev, percentiles & anomaly detection',
    description:
      'Analyzes numeric arrays, CSV tables, and metrics to surface percentiles, variance, and statistical outliers accurately.',
    badge: 'Free Data',
    directive:
      'Dataset Profiler Plugin Active: Call analyze_dataset_stats whenever analyzing numeric series or performance metrics.',
    quickPrompt: 'Analyze a dataset of daily active users and compute p50, p95, standard deviation, and outliers.',
    isDefaultEnabled: false,
  },
  {
    id: 'canvas_webapp_builder',
    name: 'Clavion Live HTML/App Canvas',
    category: 'developer',
    tagline: 'Side-by-side live interactive HTML5/Tailwind app runner',
    description:
      'Renders complete interactive apps, calculators, dashboards, games, and landing pages instantaneously inside Clavion Canvas.',
    badge: 'Live Canvas',
    directive:
      'Canvas Builder Plugin Active: Deliver complete, self-contained interactive ```html``` artifacts ready for immediate Canvas preview.',
    quickPrompt: 'Build a sleek interactive Pomodoro + Kanban productivity app in a single Canvas HTML artifact.',
    isDefaultEnabled: true,
  },
  {
    id: 'threejs_webgl_studio',
    name: 'Three.js 3D WebGL Engine',
    category: 'developer',
    tagline: 'Built-in local Three.js ES modules + OrbitControls',
    description:
      'Creates interactive 3D visualizations, particle worlds, product showcases, and spatial simulations natively inside Canvas.',
    badge: '3D Built-In',
    directive:
      'Three.js 3D Plugin Active: Use native local ES modules ("three" and "three/addons/controls/OrbitControls.js") to render interactive 3D WebGL scenes.',
    quickPrompt: 'Build an interactive 3D solar system with orbiting planets, starfield, and OrbitControls in Canvas.',
    isDefaultEnabled: true,
  },
  {
    id: 'chartjs_visualizer',
    name: 'Chart.js & Visual Diagram Studio',
    category: 'developer',
    tagline: 'Interactive charts, SVG infographics & PNG/SVG exporters',
    description:
      'Builds interactive bar/line/radar/doughnut Chart.js dashboards and custom editorial SVGs with one-click PNG download.',
    badge: 'Free Charts',
    directive:
      'Chart.js & SVG Plugin Active: Build rich Chart.js dashboards inside HTML artifacts or custom SVGs for diagrams.',
    quickPrompt: 'Create an interactive multi-chart financial dashboard using Chart.js in Canvas.',
    targetTab: 'visual_studio',
    isDefaultEnabled: true,
  },
  {
    id: 'regex_diff_devtools',
    name: 'Regex Tester & Code Diff Inspector',
    category: 'developer',
    tagline: 'Validates regular expressions and compares code patches',
    description:
      'Tests regex patterns against edge-case strings and computes structured diffs before you deploy production code.',
    badge: 'Dev Utility',
    directive:
      'Regex & Diff Plugin Active: Use validate_regex_and_diff whenever debugging regex rules or comparing code revisions.',
    quickPrompt: 'Test an email + Unicode URL extraction regex against tricky edge cases and verify all matches.',
    isDefaultEnabled: false,
  },
  {
    id: 'google_maps_places',
    name: 'Google Maps Places & Local Finder',
    category: 'documents',
    tagline: 'Real-time local spots, restaurants, routes & coordinates',
    description:
      'Grounds local discovery queries with live Google Maps place cards, reviews, and location context.',
    badge: 'Live Maps',
    directive:
      'Google Maps Plugin Active: Prioritize verified real-world local places, neighborhoods, and map snippets.',
    quickPrompt: 'Find top-rated specialty coffee workspaces and bookstores near Gulshan & Banani, Dhaka.',
    recommendedTool: 'maps',
    isDefaultEnabled: true,
  },
  {
    id: 'universal_50_files',
    name: 'Universal 50-File Reader (PDF/DOCX/XLSX/MP4)',
    category: 'documents',
    tagline: 'Batch-ingest up to 50 mixed files per prompt',
    description:
      'Parses Word DOCX, Excel XLSX, PDF, JSON, CSV, code files, images, MP3 audio, and MP4 clips in one unified prompt.',
    badge: '50 Files',
    directive:
      'Universal 50-File Plugin Active: Cross-reference all attached images, audio, video, PDF, DOCX, and XLSX sources carefully.',
    quickPrompt: 'Extract key findings and structured tables from all my attached files.',
    targetTab: 'structured',
    isDefaultEnabled: true,
  },
  {
    id: 'vision_ui_to_code',
    name: 'UI Screenshot-to-Code Vision',
    category: 'documents',
    tagline: 'Converts any UI screenshot or sketch into live responsive HTML',
    description:
      'Analyzes uploaded interface screenshots or hand-drawn wireframes and outputs clean production-ready HTML/CSS in Canvas.',
    badge: 'Vision AI',
    directive:
      'UI Vision Plugin Active: Translate attached UI screenshots faithfully into clean responsive HTML/CSS components.',
    quickPrompt: 'Convert an attached UI screenshot into a clean, responsive HTML5 + Tailwind web layout.',
    targetTab: 'vision_ui',
    isDefaultEnabled: true,
  },
  {
    id: 'apex_dag_vector_memory',
    name: 'Apex 8-Pillar DAG & Vector Memory',
    category: 'apex',
    tagline: 'Parallel DAG solver, synthetic trainer & lifelong vector recall',
    description:
      'Decomposes hard tasks into parallel reasoning waves, recalls lifelong vector memories, and self-heals failed model routes.',
    badge: 'Apex Core',
    directive:
      'Apex 8-Pillar Plugin Active: Apply parallel decomposition, cross-session memory recall, and predictive next-step synthesis.',
    quickPrompt: 'Solve a complex system architecture problem using Parallel DAG reasoning waves.',
    targetTab: 'apex_core',
    isDefaultEnabled: true,
  },
  {
    id: 'edge_offline_compute',
    name: 'On-Device Vector Recall & Local Sandbox',
    category: 'apex',
    tagline: 'Browser arithmetic evaluator & local 128-dim memory recall',
    description:
      'Probes browser hardware capabilities, runs 128-dim local trigram memory search, evaluates safe math expressions locally, and preserves offline access to saved chats.',
    badge: 'On-Device',
    directive:
      'Edge Compute Plugin Active: Respect local device constraints and deliver crisp low-latency responses.',
    quickPrompt: 'Inspect my browser hardware capabilities and run a local vector recall check.',
    targetTab: 'apex_core',
    isDefaultEnabled: true,
  },
  {
    id: 'decision_safety_audit',
    name: 'Autonomous Safety & Decision Calibrator',
    category: 'apex',
    tagline: 'Zero-token calibrated scoring + PII redaction shield',
    description:
      'Evaluates outputs for factuality, groundedness, and PII hygiene using calibrated classification and rubric scoring.',
    badge: 'Guardrail',
    directive:
      'Safety & Decision Plugin Active: Flag sensitive PII cleanly and double-check factual reliability before responding.',
    quickPrompt: 'Audit a draft public announcement for PII leaks, risk level, and factual clarity.',
    targetTab: 'decision',
    isDefaultEnabled: true,
  },
  {
    id: 'ethical_hacking_lab',
    name: 'Ethical Hacking & Visual Cyber Lab',
    category: 'developer',
    tagline: 'Interactive Kali terminal simulator, OWASP web exploits & packet flow visualizer',
    description:
      'Teaches ethical hacking visually with live interactive Canvas simulators, Kali Linux toolguides, network packet visualizers, SQLi/XSS playgrounds, CTF walkthroughs, and defense strategies.',
    badge: 'CyberSec',
    directive:
      'Ethical Hacking Visual Lab Plugin Active: Teach ethical hacking, penetration testing, Kali Linux, and OWASP defense visually with interactive HTML/SVG Canvas simulators, packet flow diagrams, and blue-team mitigation blueprints.',
    quickPrompt: 'Teach me ethical hacking visually with an interactive Kali terminal simulator and network packet flow.',
    isDefaultEnabled: true,
  },
  {
    id: 'autonomous_intellect',
    name: 'Autonomous Intellect & Creative Studio',
    category: 'apex',
    tagline: 'Innate reasoning, creative problem-solving & universal task execution',
    description:
      'Endows Clavion with autonomous problem deconstruction, creative architectural design, first-principles synthesis, and 100% complete execution on any assigned task.',
    badge: 'Intellect',
    directive:
      'Autonomous Intellect Plugin Active: Use creative problem-solving, think from first principles, anticipate edge cases, and execute any software, security, 3D, math, or creative task with 100% completeness.',
    quickPrompt: 'Deconstruct and solve my task with autonomous creativity and complete production execution.',
    targetTab: 'apex_core',
    isDefaultEnabled: true,
  },
  {
    id: 'principal_engineer_audit',
    name: 'Principal Engineer & Security Code Auditor',
    category: 'developer',
    tagline: 'Root-cause tracing, live npm/PyPI/GitHub checks & OWASP static audit',
    description:
      'Verifies exact npm/PyPI versions and GitHub repos live, audits code for XSS/SQLi/SSRF/secret leaks and delimiter bugs, and writes complete zero-placeholder production architectures.',
    badge: 'Engineering',
    directive:
      'Principal Engineer Plugin Active: Verify package versions with search_package_registry and inspect_github_repo, self-audit code with analyze_code_and_security, trace root causes end-to-end, and write complete production implementations.',
    quickPrompt:
      'Audit my architecture for security vulnerabilities, verify package versions, and deliver a complete production fix.',
    isDefaultEnabled: true,
  },
  {
    id: 'design_system_architect',
    name: 'Production UI/UX & Anti-Slop Design Architect',
    category: 'developer',
    tagline: 'WCAG AA contrast, 60-30-10 color balance & bespoke interactive layouts',
    description:
      'Crafts editorial web interfaces, SaaS dashboards, and interactive Canvas apps with strict typographic hierarchy, accessible controls, responsive grids, and zero template clutter.',
    badge: 'UI/UX Craft',
    directive:
      'Design Architect Plugin Active: Enforce clean 60-30-10 palette discipline, WCAG contrast, crisp typography, keyboard accessibility, and polished responsive Canvas builds with realistic domain copy.',
    quickPrompt:
      'Design a complete, responsive SaaS analytics dashboard in HTML/Tailwind with refined typography and Chart.js visualizations.',
    targetTab: 'visual_studio',
    isDefaultEnabled: true,
  },
];

export const ALL_CLAVION_PLUGINS: ClavionPluginDefinition[] = [
  ...FREE_CLAVION_PLUGINS,
  ...ECOSYSTEM_CLAVION_PLUGINS,
];
