export type BioTimePhase = 'dawn' | 'day' | 'dusk' | 'night';

export type CosmicMood =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'joy'
  | 'wonder'
  | 'science'
  | 'poetry'
  | 'history'
  | 'code'
  | 'nature';

export interface CosmicTopicStyle {
  mood: CosmicMood;
  label: string;
  orbCore: [number, number, number];
  orbMid: [number, number, number];
  orbEdge: [number, number, number];
  auroraA: [number, number, number];
  auroraB: [number, number, number];
  tendrilHex: string;
  speed: number;
  morphFreq: number;
  ambientMotif: 'stars' | 'pollen' | 'rain' | 'embers' | 'constellation' | 'petals';
}

export interface BioThemePalette {
  phase: BioTimePhase;
  label: string;
  isDark: boolean;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  horizonGlow: string;
  ink: string;
  inkMuted: string;
  inkSubtle: string;
  glassBg: string;
  glassBgFocused: string;
  glassBorder: string;
  glassBorderHover: string;
  glassShadow: string;
  controlBg: string;
  controlHover: string;
  starTint: string;
}

export interface CosmicToolTrace {
  name: string;
  summary: string;
}

export interface CosmicCitation {
  title: string;
  url: string;
}

export interface CosmicNode {
  id: string;
  parentId: string | null;
  orderIndex?: number;
  x: number;
  y: number;
  depth: number;
  prompt: string;
  answer: string;
  status: 'streaming' | 'done' | 'error';
  stage?: string;
  toolCalls?: CosmicToolTrace[];
  citations?: CosmicCitation[];
  mood: CosmicMood;
  followUps: string[];
  createdAtMs: number;
  modelUsed?: string;
}

export interface CosmicCamera {
  x: number;
  y: number;
  zoom: number;
}

export interface CosmicWorkspaceState {
  nodes: CosmicNode[];
  camera: CosmicCamera;
  timeOverride: BioTimePhase | null;
}

export const COSMIC_STORAGE_KEY = 'clavion_cosmic_canvas_v1';

export const BIO_THEMES: Record<BioTimePhase, BioThemePalette> = {
  dawn: {
    phase: 'dawn',
    label: 'Dawn',
    isDark: false,
    skyTop: '#F7F5F2',
    skyMid: '#F4F1EE',
    skyBottom: '#F1EDE8',
    horizonGlow: 'rgba(217, 152, 114, 0.14)',
    ink: '#141318',
    inkMuted: '#4A4652',
    inkSubtle: '#736D7C',
    glassBg: 'rgba(255, 255, 255, 0.92)',
    glassBgFocused: 'rgba(255, 255, 255, 0.98)',
    glassBorder: 'rgba(20, 19, 24, 0.10)',
    glassBorderHover: 'rgba(20, 19, 24, 0.22)',
    glassShadow: '0 1px 2px rgba(20, 19, 24, 0.04), 0 12px 32px -12px rgba(20, 19, 24, 0.10)',
    controlBg: 'rgba(255, 255, 255, 0.86)',
    controlHover: 'rgba(255, 255, 255, 1)',
    starTint: '70, 62, 82',
  },
  day: {
    phase: 'day',
    label: 'Day',
    isDark: false,
    skyTop: '#F8F9FB',
    skyMid: '#F5F7FA',
    skyBottom: '#F2F4F8',
    horizonGlow: 'rgba(59, 130, 246, 0.09)',
    ink: '#0E1117',
    inkMuted: '#424B5A',
    inkSubtle: '#6B7687',
    glassBg: 'rgba(255, 255, 255, 0.94)',
    glassBgFocused: 'rgba(255, 255, 255, 1)',
    glassBorder: 'rgba(15, 23, 42, 0.09)',
    glassBorderHover: 'rgba(15, 23, 42, 0.20)',
    glassShadow: '0 1px 3px rgba(15, 23, 42, 0.05), 0 14px 34px -14px rgba(15, 23, 42, 0.10)',
    controlBg: 'rgba(255, 255, 255, 0.88)',
    controlHover: 'rgba(255, 255, 255, 1)',
    starTint: '51, 65, 85',
  },
  dusk: {
    phase: 'dusk',
    label: 'Dusk',
    isDark: true,
    skyTop: '#111018',
    skyMid: '#181421',
    skyBottom: '#1F1826',
    horizonGlow: 'rgba(217, 119, 87, 0.16)',
    ink: '#F4F1F7',
    inkMuted: '#C7BFCF',
    inkSubtle: '#91879B',
    glassBg: 'rgba(24, 21, 32, 0.88)',
    glassBgFocused: 'rgba(30, 26, 40, 0.96)',
    glassBorder: 'rgba(255, 244, 234, 0.10)',
    glassBorderHover: 'rgba(255, 244, 234, 0.22)',
    glassShadow: '0 1px 0 rgba(255,255,255,0.05) inset, 0 20px 48px -16px rgba(0, 0, 0, 0.56)',
    controlBg: 'rgba(26, 22, 34, 0.82)',
    controlHover: 'rgba(38, 32, 50, 0.96)',
    starTint: '235, 220, 210',
  },
  night: {
    phase: 'night',
    label: 'Night',
    isDark: true,
    skyTop: '#0A0D14',
    skyMid: '#0D111A',
    skyBottom: '#0F141F',
    horizonGlow: 'rgba(59, 130, 246, 0.12)',
    ink: '#F2F5FA',
    inkMuted: '#B6C0D2',
    inkSubtle: '#7D899E',
    glassBg: 'rgba(17, 22, 34, 0.90)',
    glassBgFocused: 'rgba(21, 27, 42, 0.97)',
    glassBorder: 'rgba(255, 255, 255, 0.09)',
    glassBorderHover: 'rgba(255, 255, 255, 0.20)',
    glassShadow: '0 1px 0 rgba(255,255,255,0.06) inset, 0 22px 52px -18px rgba(0, 0, 0, 0.68)',
    controlBg: 'rgba(17, 22, 34, 0.84)',
    controlHover: 'rgba(27, 34, 52, 0.98)',
    starTint: '198, 214, 240',
  },
};

export const COSMIC_MOOD_STYLES: Record<CosmicMood, CosmicTopicStyle> = {
  idle: {
    mood: 'idle',
    label: 'Serene',
    orbCore: [224, 240, 255],
    orbMid: [96, 148, 246],
    orbEdge: [112, 86, 214],
    auroraA: [76, 134, 232],
    auroraB: [122, 92, 208],
    tendrilHex: '#7AA7F8',
    speed: 0.75,
    morphFreq: 1.0,
    ambientMotif: 'stars',
  },
  listening: {
    mood: 'listening',
    label: 'Listening',
    orbCore: [240, 252, 255],
    orbMid: [82, 198, 228],
    orbEdge: [74, 132, 235],
    auroraA: [64, 182, 220],
    auroraB: [98, 128, 240],
    tendrilHex: '#5CCCE8',
    speed: 1.35,
    morphFreq: 1.4,
    ambientMotif: 'stars',
  },
  thinking: {
    mood: 'thinking',
    label: 'Deep Thought',
    orbCore: [212, 206, 255],
    orbMid: [82, 102, 236],
    orbEdge: [132, 64, 214],
    auroraA: [62, 82, 216],
    auroraB: [128, 56, 204],
    tendrilHex: '#8E7BFF',
    speed: 1.5,
    morphFreq: 1.65,
    ambientMotif: 'constellation',
  },
  joy: {
    mood: 'joy',
    label: 'Bright',
    orbCore: [255, 248, 212],
    orbMid: [250, 186, 68],
    orbEdge: [238, 114, 78],
    auroraA: [248, 178, 72],
    auroraB: [236, 118, 108],
    tendrilHex: '#F4B653',
    speed: 1.45,
    morphFreq: 1.35,
    ambientMotif: 'pollen',
  },
  wonder: {
    mood: 'wonder',
    label: 'Cosmos',
    orbCore: [236, 228, 255],
    orbMid: [118, 92, 232],
    orbEdge: [52, 148, 212],
    auroraA: [98, 74, 212],
    auroraB: [48, 138, 204],
    tendrilHex: '#9C8CFF',
    speed: 0.9,
    morphFreq: 1.15,
    ambientMotif: 'constellation',
  },
  science: {
    mood: 'science',
    label: 'Science',
    orbCore: [224, 252, 255],
    orbMid: [42, 190, 222],
    orbEdge: [38, 108, 224],
    auroraA: [36, 176, 212],
    auroraB: [46, 112, 218],
    tendrilHex: '#3EC4DF',
    speed: 1.05,
    morphFreq: 1.25,
    ambientMotif: 'constellation',
  },
  poetry: {
    mood: 'poetry',
    label: 'Poetry',
    orbCore: [255, 236, 244],
    orbMid: [236, 126, 168],
    orbEdge: [226, 152, 92],
    auroraA: [228, 112, 162],
    auroraB: [232, 148, 96],
    tendrilHex: '#EC8FB5',
    speed: 0.65,
    morphFreq: 0.85,
    ambientMotif: 'petals',
  },
  history: {
    mood: 'history',
    label: 'History',
    orbCore: [255, 240, 206],
    orbMid: [208, 148, 78],
    orbEdge: [148, 86, 62],
    auroraA: [194, 134, 68],
    auroraB: [138, 82, 58],
    tendrilHex: '#D59C5A',
    speed: 0.6,
    morphFreq: 0.9,
    ambientMotif: 'embers',
  },
  code: {
    mood: 'code',
    label: 'Systems',
    orbCore: [218, 255, 244],
    orbMid: [34, 184, 176],
    orbEdge: [38, 118, 198],
    auroraA: [28, 172, 168],
    auroraB: [42, 112, 194],
    tendrilHex: '#2DC1B6',
    speed: 1.15,
    morphFreq: 1.3,
    ambientMotif: 'constellation',
  },
  nature: {
    mood: 'nature',
    label: 'Nature',
    orbCore: [228, 255, 236],
    orbMid: [58, 186, 134],
    orbEdge: [52, 136, 168],
    auroraA: [52, 176, 126],
    auroraB: [48, 132, 164],
    tendrilHex: '#48C294',
    speed: 0.7,
    morphFreq: 0.95,
    ambientMotif: 'rain',
  },
};

export function resolveBioTimePhase(date: Date = new Date()): BioTimePhase {
  const hour = date.getHours();
  if (hour >= 5 && hour < 10) return 'dawn';
  if (hour >= 10 && hour < 16) return 'day';
  if (hour >= 16 && hour < 20) return 'dusk';
  return 'night';
}

export function detectMoodAndTopic(text: string): CosmicMood {
  const t = text.toLowerCase();
  if (!t.trim()) return 'idle';

  // Joy / humor / warmth (English + Bengali)
  if (
    /(\bjoke|\bfunny|\blaugh|\bhaha|\blol\b|\bhappy|\bcelebrat|love you|\bawesome|\byay\b|মজা|হাসি|কৌতুক|আনন্দ|খুশি|দারুণ|ভালোবাসা|শুভেচ্ছা|উৎসব)/.test(
      t,
    )
  ) {
    return 'joy';
  }

  // Poetry / art / music / literature (English + Bengali)
  if (
    /(\bpoem|\bpoetry|\bpoet|\bhaiku|\bverse|\bstory\b|\bnovel|\bsong|\bmusic|\bmelody|\bart\b|\bpaint|\bdream|কবিতা|গল্প|গান|সুর|সাহিত্য|উপন্যাস|ছবি|শিল্প|স্বপ্ন|কবি|রবীন্দ্রনাথ|নজরুল)/.test(
      t,
    )
  ) {
    return 'poetry';
  }

  // History / civilization / heritage (English + Bengali)
  if (
    /(\bhistory|\bhistoric|\bancient|\bempire|\bwar\b|\bcentury|\bcivilization|\begypt|\brome\b|\bmughal|\bdynasty|\barchaeolog|\brevolution|ইতিহাস|প্রাচীন|সভ্যতা|যুদ্ধ|মুঘল|সম্রাট|বাংলা|স্বাধীনতা|মুক্তিযুদ্ধ|ঐতিহ্য)/.test(
      t,
    )
  ) {
    return 'history';
  }

  // Nature / weather / calm (English + Bengali)
  if (
    /(\brain\b|\bforest|\bocean|\bsea\b|\bmountain|\briver|\btree\b|\bflower|\bbird|\bgarden|\bbreeze|\bnature|\bearth|\bclimate|বৃষ্টি|বন|সমুদ্র|পাহাড়|নদী|গাছ|ফুল|পাখি|বাতাস|প্রকৃতি|আকাশ|মেঘ|ভোর)/.test(
      t,
    )
  ) {
    return 'nature';
  }

  // Code / engineering / software (English + Bengali)
  if (
    /(\bcode\b|\bcoding|\bprogram|\balgorithm|\breact\b|\btypescript|\bpython|\bjavascript|\bapi\b|\bserver|\bdatabase|\bdebug|\bfunction|\bsoftware|কোড|প্রোগ্রাম|সফটওয়্যার|অ্যাপ|ওয়েব|ডাটাবেস|সার্ভার)/.test(
      t,
    )
  ) {
    return 'code';
  }

  // Science / physics / math / biology (English + Bengali)
  if (
    /(\bscience|\bphysics|\bquantum|\bmath\b|\bequation|\bbiology|\bchemistry|\batom\b|\bdna\b|\bneuro|\bbrain\b|\brelativity|\benergy|\bgravity|\bexperiment|বিজ্ঞান|পদার্থ|কোয়ান্টাম|গণিত|রসায়ন|জীববিজ্ঞান|পরমাণু|মস্তিষ্ক|মহাকর্ষ|শক্তি)/.test(
      t,
    )
  ) {
    return 'science';
  }

  // Cosmos / philosophy / deep wonder (English + Bengali)
  if (
    /(\buniverse|\bcosmos|\bgalaxy|\bstar\b|\bblack hole|\bspace\b|\btime\b|\bconsciousness|\bphilosophy|\bmeaning|\bsoul\b|\binfinity|\bexist|মহাকাশ|মহাবিশ্ব|তারা|নক্ষত্র|ব্ল্যাক হোল|দর্শন|চেতনা|অসীম|সময়|অস্তিত্ব|পৃথিবী)/.test(
      t,
    )
  ) {
    return 'wonder';
  }

  return 'thinking';
}

export function computeBranchPosition(
  parent: CosmicNode,
  existingNodes: CosmicNode[],
  cardWidth = 420,
  cardHeight = 460,
): { x: number; y: number } {
  const siblings = existingNodes.filter((n) => n.parentId === parent.id);
  const count = siblings.length;
  // Spread children cleanly outward from parent without card overlap
  const baseRadiusX = Math.max(490, cardWidth + 85);
  const baseRadiusY = Math.max(520, cardHeight + 70);

  const candidateAngles = [
    0,
    -0.58,
    0.58,
    -1.14,
    1.14,
    Math.PI,
    Math.PI - 0.58,
    Math.PI + 0.58,
    -1.57,
    1.57,
  ];

  // Try candidate positions radiating away from origin / parent direction
  const originAngle =
    Math.hypot(parent.x, parent.y) > 40 ? Math.atan2(parent.y, parent.x) : 0;

  for (let attempt = 0; attempt < 24; attempt++) {
    const ring = 1 + Math.floor(attempt / candidateAngles.length) * 0.65;
    const angleOffset = candidateAngles[(count + attempt) % candidateAngles.length];
    const angle = originAngle + angleOffset;
    const cx = parent.x + Math.cos(angle) * baseRadiusX * ring;
    const cy = parent.y + Math.sin(angle) * baseRadiusY * ring;

    const collides = existingNodes.some((n) => {
      const dx = Math.abs(n.x - cx);
      const dy = Math.abs(n.y - cy);
      return dx < cardWidth * 0.96 && dy < cardHeight * 0.96;
    });
    if (!collides) {
      return { x: Math.round(cx), y: Math.round(cy) };
    }
  }

  return {
    x: Math.round(parent.x + baseRadiusX * (count % 2 === 0 ? 1 : -1)),
    y: Math.round(parent.y + (count + 1) * (cardHeight + 48)),
  };
}

export function loadCosmicState(): CosmicWorkspaceState {
  if (typeof window === 'undefined') {
    return { nodes: [], camera: { x: 0, y: 0, zoom: 1 }, timeOverride: null };
  }
  try {
    const raw = window.localStorage.getItem(COSMIC_STORAGE_KEY);
    if (!raw) return { nodes: [], camera: { x: 0, y: 0, zoom: 1 }, timeOverride: null };
    const parsed = JSON.parse(raw) as Partial<CosmicWorkspaceState>;
    const nodes = Array.isArray(parsed.nodes)
      ? parsed.nodes
          .filter(
            (n): n is CosmicNode =>
              Boolean(n && typeof n.id === 'string' && typeof n.prompt === 'string'),
          )
          .map((n) => ({
            ...n,
            status: n.status === 'streaming' ? 'done' : n.status,
            followUps: Array.isArray(n.followUps) ? n.followUps.slice(0, 4) : [],
          }))
      : [];
    const cam = parsed.camera;
    const camera: CosmicCamera =
      cam &&
      Number.isFinite(cam.x) &&
      Number.isFinite(cam.y) &&
      Number.isFinite(cam.zoom)
        ? {
            x: cam.x,
            y: cam.y,
            zoom: Math.max(0.65, Math.min(1.45, cam.zoom)),
          }
        : { x: 0, y: 0, zoom: 1 };
    const timeOverride =
      parsed.timeOverride === 'dawn' ||
      parsed.timeOverride === 'day' ||
      parsed.timeOverride === 'dusk' ||
      parsed.timeOverride === 'night'
        ? parsed.timeOverride
        : null;
    return { nodes, camera, timeOverride };
  } catch {
    return { nodes: [], camera: { x: 0, y: 0, zoom: 1 }, timeOverride: null };
  }
}

export function saveCosmicState(state: CosmicWorkspaceState): void {
  try {
    const trimmed: CosmicWorkspaceState = {
      ...state,
      nodes: state.nodes.slice(-48).map((n) => ({
        ...n,
        answer: n.answer.length > 6000 ? n.answer.slice(0, 6000) : n.answer,
      })),
    };
    window.localStorage.setItem(COSMIC_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
}

export function lerpRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): [number, number, number] {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}
