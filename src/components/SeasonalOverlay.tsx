import {
  CalendarDays,
  Check,
  CloudRain,
  Copy,
  Flame,
  Flower2,
  Leaf,
  MoonStar,
  RotateCcw,
  Send,
  Snowflake,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  formatFallingPhrases,
  formatSeasonalTitle,
  getEventsByMonth,
  resolveActiveSeasonalEvent,
  SEASONAL_EVENTS,
  type SeasonalBurstStyle,
  type SeasonalEffectType,
  type SeasonalEvent,
} from '../data/seasonalEvents';

export const SEASONAL_PREFS_KEY = 'clavion_seasonal_prefs_v1';
export const SEASONAL_PREFS_UPDATED_EVENT = 'clavion:seasonal-prefs-updated';

export interface SeasonalPrefs {
  enabled: boolean;
  selectedThemeId: string | null;
}

export function loadSeasonalPrefs(): SeasonalPrefs {
  if (typeof window === 'undefined') return { enabled: true, selectedThemeId: null };
  try {
    const raw = window.localStorage.getItem(SEASONAL_PREFS_KEY);
    if (!raw) return { enabled: true, selectedThemeId: null };
    const parsed = JSON.parse(raw) as Partial<SeasonalPrefs> & { disabled?: boolean };
    const enabled =
      typeof parsed.enabled === 'boolean' ? parsed.enabled : parsed.disabled !== true;
    const selectedThemeId =
      typeof parsed.selectedThemeId === 'string' && parsed.selectedThemeId.trim()
        ? parsed.selectedThemeId
        : null;
    return { enabled, selectedThemeId };
  } catch {
    return { enabled: true, selectedThemeId: null };
  }
}

export function saveSeasonalPrefs(prefs: SeasonalPrefs) {
  try {
    window.localStorage.setItem(SEASONAL_PREFS_KEY, JSON.stringify(prefs));
    window.dispatchEvent(
      new CustomEvent<SeasonalPrefs>(SEASONAL_PREFS_UPDATED_EVENT, { detail: prefs }),
    );
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function useSeasonalController() {
  const [now, setNow] = useState<Date>(() => new Date());
  const [prefs, setPrefs] = useState<SeasonalPrefs>(() => loadSeasonalPrefs());
  const [calendarOpen, setCalendarOpen] = useState(false);

  // Auto-update at midnight / month rollover every 60s and sync Settings changes live
  useEffect(() => {
    const tick = () => setNow(new Date());
    const id = window.setInterval(tick, 60_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick();
    };
    const onPrefsUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<SeasonalPrefs>).detail;
      if (detail) {
        setPrefs(detail);
      } else {
        setPrefs(loadSeasonalPrefs());
      }
    };
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === SEASONAL_PREFS_KEY) setPrefs(loadSeasonalPrefs());
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener(SEASONAL_PREFS_UPDATED_EVENT, onPrefsUpdated);
    window.addEventListener('storage', onStorage);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener(SEASONAL_PREFS_UPDATED_EVENT, onPrefsUpdated);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const autoEvent = useMemo(() => resolveActiveSeasonalEvent(now), [now]);
  const activeEvent = useMemo(() => {
    if (prefs.selectedThemeId) {
      return SEASONAL_EVENTS.find((ev) => ev.id === prefs.selectedThemeId) || autoEvent;
    }
    return autoEvent;
  }, [prefs.selectedThemeId, autoEvent]);

  const title = useMemo(() => formatSeasonalTitle(activeEvent, now), [activeEvent, now]);
  const fallingPhrases = useMemo(
    () => formatFallingPhrases(activeEvent, now),
    [activeEvent, now],
  );

  const disableEffects = useCallback(() => {
    setCalendarOpen(false);
    setPrefs((prev) => {
      const next: SeasonalPrefs = { ...prev, enabled: false };
      saveSeasonalPrefs(next);
      return next;
    });
  }, []);

  const enableEffects = useCallback(() => {
    setPrefs((prev) => {
      const next: SeasonalPrefs = { ...prev, enabled: true };
      saveSeasonalPrefs(next);
      return next;
    });
  }, []);

  const selectPreviewEvent = useCallback((eventId: string | null) => {
    const next: SeasonalPrefs = {
      enabled: true,
      selectedThemeId: eventId,
    };
    setPrefs(next);
    saveSeasonalPrefs(next);
  }, []);

  const applySettings = useCallback((enabled: boolean, selectedThemeId: string | null) => {
    const next: SeasonalPrefs = { enabled, selectedThemeId };
    setPrefs(next);
    saveSeasonalPrefs(next);
  }, []);

  return {
    now,
    autoEvent,
    activeEvent,
    title,
    fallingPhrases,
    enabled: prefs.enabled,
    disabled: !prefs.enabled,
    selectedThemeId: prefs.selectedThemeId,
    isPreviewing: Boolean(prefs.selectedThemeId),
    calendarOpen,
    setCalendarOpen,
    disableEffects,
    enableEffects,
    selectPreviewEvent,
    applySettings,
  };
}

function EffectIcon({
  effect,
  className = 'w-3.5 h-3.5',
}: {
  effect: SeasonalEffectType;
  className?: string;
}) {
  switch (effect) {
    case 'snowfall':
      return <Snowflake className={className} />;
    case 'fireworks':
      return <Sparkles className={className} />;
    case 'crescent_stars':
      return <MoonStar className={className} />;
    case 'petals':
    case 'blossoms':
      return <Flower2 className={className} />;
    case 'lanterns':
    case 'diyas':
      return <Flame className={className} />;
    case 'rain':
      return <CloudRain className={className} />;
    case 'leaves':
      return <Leaf className={className} />;
    case 'fireflies':
      return <Sun className={className} />;
    default:
      return <Sparkles className={className} />;
  }
}

/* Click burst audio removed for calm, strictly silent UX. */

/* ============================================================================
   Burst Event Bus (supports viewport clientX/clientY OR relative rx/ry [0..1])
   ============================================================================ */

interface BurstRequest {
  clientX?: number;
  clientY?: number;
  rx?: number;
  ry?: number;
  style?: SeasonalBurstStyle;
  intensity?: number;
}

const BURST_EVENT_NAME = 'clavion:seasonal-burst';

function dispatchBurst(req: BurstRequest) {
  window.dispatchEvent(new CustomEvent<BurstRequest>(BURST_EVENT_NAME, { detail: req }));
}

/* ============================================================================
   Color Contrast Helper (guarantees crisp legibility on BOTH Light & Dark)
   ============================================================================ */

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return [217, 119, 6];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function hexToRgb(hex: string): string {
  const [r, g, b] = hexToRgbTuple(hex);
  return `${r},${g},${b}`;
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgbTuple(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function getReadablePhraseColor(hex: string, fallbackAccent: string, isDark: boolean): string {
  const lum = relativeLuminance(hex);
  if (!isDark) {
    // On clean white canvas: never render washed-out pale colors
    if (lum > 0.45) {
      const fbLum = relativeLuminance(fallbackAccent);
      if (fbLum <= 0.42) return fallbackAccent;
      return '#0369A1';
    }
    return hex;
  }
  // On dark slate canvas: lift very dark tones gently
  if (lum < 0.14) return '#93C5FD';
  return hex;
}

/* ============================================================================
   Claude-Grade Surface-Aware Atmospheric Physics Engine
   - Ultra-refined depth-layered micro-particles tailored to ALL 11 event types
   - Live DOM top-edge accumulation (headings, cards, chips, composer box)
   - Organic Gaussian height-map drifts: snow puffs, sakura/silk petals, autumn
     leaves, glass rain droplets that drip, golden ember/starlight rims
   - Interactive cursor wake + brush-to-scatter mounds + gentle click puff/burst
   - Theme-aware high-craft legibility on BOTH Light and Dark modes
   - Scoped cleanly inside the workspace (z-[14] above chat cards, below z-20 header)
   ============================================================================ */

interface Particle {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  alpha: number;
  phase: number;
  speed: number;
  rot: number;
  vrot: number;
  depth: number;
  color: string;
  length: number;
  isDrip?: boolean;
  isGlint?: boolean;
}

interface SurfaceLedge {
  key: string;
  x: number;
  y: number;
  w: number;
  h: number;
  radius: number;
  binWidth: number;
  bins: Float32Array;
  maxBins: Float32Array;
  colorHints: Uint8Array;
  isHeading: boolean;
}

interface FireworkRocket {
  x: number;
  y: number;
  vy: number;
  targetY: number;
  color: string;
  trail: Array<{ x: number; y: number }>;
}

type BurstPieceKind = 'dot' | 'spark' | 'star' | 'petal' | 'leaf' | 'droplet';

interface BurstPiece {
  kind: BurstPieceKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  decay: number;
  r: number;
  rot: number;
  vrot: number;
  color: string;
  gravity: number;
  drag: number;
  twinkle: number;
}

interface RippleRing {
  x: number;
  y: number;
  r: number;
  maxR: number;
  alpha: number;
  color: string;
  lineWidth: number;
}

interface SnowballGrain {
  a: number;
  d: number;
  s: number;
  alpha: number;
}

interface Snowball {
  id: number;
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  held: boolean;
  resting: boolean;
  dusting: number;
  seed: number;
  lastRollX: number;
  lastRollY: number;
  grains: SnowballGrain[];
}

interface SnowSplat {
  x: number;
  y: number;
  r: number;
  alpha: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  isCrystal?: boolean;
}

function makeSnowballGrains(seed: number, count = 12): SnowballGrain[] {
  const out: SnowballGrain[] = [];
  let s = (seed * 9301 + 49297) % 233280;
  const rnd = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  for (let i = 0; i < count; i++) {
    out.push({
      a: rnd() * Math.PI * 2,
      d: 0.18 + Math.sqrt(rnd()) * 0.68,
      s: 0.055 + rnd() * 0.075,
      alpha: 0.18 + rnd() * 0.28,
    });
  }
  return out;
}

function createSnowSprites(isDark: boolean): {
  soft: HTMLCanvasElement;
  bokeh: HTMLCanvasElement;
  crystal: HTMLCanvasElement;
  puff: HTMLCanvasElement;
} {
  const make = (size: number, draw: (c: CanvasRenderingContext2D, s: number) => void) => {
    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    const octx = off.getContext('2d');
    if (octx) draw(octx, size);
    return off;
  };

  // Soft matte falling snowflake (crisp center + natural fluffy falloff)
  const soft = make(48, (c, s) => {
    const mid = s / 2;
    const g = c.createRadialGradient(mid, mid, 0, mid, mid, mid);
    if (isDark) {
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.32, 'rgba(241,245,249,0.9)');
      g.addColorStop(0.68, 'rgba(226,232,240,0.28)');
      g.addColorStop(1, 'rgba(226,232,240,0)');
    } else {
      // Airy winter daylight snowflake — crisp pale frost core with gentle glacial slate falloff
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.26, 'rgba(226,232,240,0.92)');
      g.addColorStop(0.58, 'rgba(182,196,214,0.52)');
      g.addColorStop(1, 'rgba(148,163,184,0)');
    }
    c.fillStyle = g;
    c.beginPath();
    c.arc(mid, mid, mid, 0, Math.PI * 2);
    c.fill();
  });

  // Large out-of-focus foreground bokeh flake
  const bokeh = make(64, (c, s) => {
    const mid = s / 2;
    const g = c.createRadialGradient(mid, mid, 0, mid, mid, mid);
    if (isDark) {
      g.addColorStop(0, 'rgba(255,255,255,0.68)');
      g.addColorStop(0.45, 'rgba(226,232,240,0.34)');
      g.addColorStop(0.78, 'rgba(203,213,225,0.09)');
      g.addColorStop(1, 'rgba(203,213,225,0)');
    } else {
      g.addColorStop(0, 'rgba(226,232,240,0.8)');
      g.addColorStop(0.45, 'rgba(148,163,184,0.34)');
      g.addColorStop(0.78, 'rgba(148,163,184,0.09)');
      g.addColorStop(1, 'rgba(148,163,184,0)');
    }
    c.fillStyle = g;
    c.beginPath();
    c.arc(mid, mid, mid, 0, Math.PI * 2);
    c.fill();
  });

  // Delicate 6-point dendritic crystalline snowflake
  const crystal = make(64, (c, s) => {
    const mid = s / 2;
    const armLen = s * 0.4;
    c.save();
    c.translate(mid, mid);
    c.lineCap = 'round';
    c.strokeStyle = isDark ? 'rgba(241,245,249,0.92)' : 'rgba(100,116,139,0.68)';
    c.fillStyle = isDark ? 'rgba(255,255,255,0.95)' : 'rgba(148,163,184,0.62)';
    for (let i = 0; i < 6; i++) {
      c.save();
      c.rotate((Math.PI / 3) * i);
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(0, -armLen);
      c.stroke();

      c.lineWidth = 1.15;
      for (const frac of [0.42, 0.7]) {
        const y = -armLen * frac;
        const barb = armLen * (frac === 0.42 ? 0.34 : 0.23);
        c.beginPath();
        c.moveTo(0, y);
        c.lineTo(-barb, y - barb * 0.78);
        c.moveTo(0, y);
        c.lineTo(barb, y - barb * 0.78);
        c.stroke();
      }
      c.restore();
    }
    c.beginPath();
    c.arc(0, 0, 2.3, 0, Math.PI * 2);
    c.fill();
    c.restore();
  });

  // Soft snow powder puff for snowball rolls & bursts
  const puff = make(48, (c, s) => {
    const mid = s / 2;
    const g = c.createRadialGradient(mid, mid, 0, mid, mid, mid);
    if (isDark) {
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(0.42, 'rgba(226,232,240,0.62)');
      g.addColorStop(1, 'rgba(203,213,225,0)');
    } else {
      g.addColorStop(0, 'rgba(255,255,255,0.98)');
      g.addColorStop(0.38, 'rgba(203,213,225,0.72)');
      g.addColorStop(0.72, 'rgba(148,163,184,0.28)');
      g.addColorStop(1, 'rgba(148,163,184,0)');
    }
    c.fillStyle = g;
    c.beginPath();
    c.arc(mid, mid, mid, 0, Math.PI * 2);
    c.fill();
  });

  return { soft, bokeh, crystal, puff };
}

function drawMicroStar(ctx: CanvasRenderingContext2D, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : r * 0.28;
    const a = (Math.PI / 4) * i;
    if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fill();
}

function pickPaletteColor(
  effect: SeasonalEffectType,
  isDark: boolean,
  c1: string,
  c2: string,
  burstRgbs: string[],
): string {
  if (effect === 'snowfall') {
    if (isDark) return Math.random() > 0.22 ? '255,255,255' : '226,232,240';
    return Math.random() > 0.3 ? '148,163,184' : '100,116,139';
  }
  if (effect === 'rain') {
    return isDark
      ? Math.random() > 0.35
        ? '186,230,253'
        : '224,242,254'
      : Math.random() > 0.35
        ? '71,125,176'
        : '100,145,190';
  }
  if (effect === 'blossoms') {
    return Math.random() > 0.45
      ? isDark
        ? '251,207,232'
        : '244,114,182'
      : isDark
        ? '249,168,212'
        : '251,146,184';
  }
  if (effect === 'leaves') {
    const autumn = isDark
      ? ['251,146,60', '245,158,11', '234,88,12', '253,186,116']
      : ['217,119,6', '194,65,12', '180,83,9', '234,88,12'];
    return autumn[Math.floor(Math.random() * autumn.length)];
  }
  if (effect === 'lanterns' || effect === 'diyas') {
    const warm = isDark
      ? ['253,224,71', '251,191,36', '245,158,11', '254,243,199']
      : ['217,119,6', '234,88,12', '245,158,11', '180,83,9'];
    return warm[Math.floor(Math.random() * warm.length)];
  }
  if (effect === 'crescent_stars') {
    return Math.random() > 0.38
      ? isDark
        ? '253,230,138'
        : '180,130,36'
      : isDark
        ? '226,232,240'
        : c1;
  }
  if (effect === 'petals') {
    return Math.random() > 0.5 ? c1 : c2;
  }
  if (effect === 'fireflies') {
    return Math.random() > 0.35
      ? isDark
        ? '254,240,138'
        : '202,138,4'
      : isDark
        ? '190,242,100'
        : '101,163,13';
  }
  return burstRgbs[Math.floor(Math.random() * burstRgbs.length)] || c1;
}

function getLedgeColor(
  effect: SeasonalEffectType,
  isDark: boolean,
  c1: string,
  c2: string,
): { main: string; rim: string; shadow: string } {
  if (effect === 'snowfall') {
    return isDark
      ? { main: '248,250,252', rim: '255,255,255', shadow: '148,163,184' }
      : { main: '241,245,249', rim: '255,255,255', shadow: '148,163,184' };
  }
  if (effect === 'blossoms') {
    return isDark
      ? { main: '251,207,232', rim: '253,242,248', shadow: '244,114,182' }
      : { main: '249,168,212', rim: '253,242,248', shadow: '219,39,119' };
  }
  if (effect === 'petals') {
    return { main: c1, rim: isDark ? '255,255,255' : c2, shadow: c2 };
  }
  if (effect === 'leaves') {
    return isDark
      ? { main: '245,158,11', rim: '253,186,116', shadow: '194,65,12' }
      : { main: '217,119,6', rim: '251,191,36', shadow: '154,52,18' };
  }
  if (effect === 'rain') {
    return isDark
      ? { main: '186,230,253', rim: '240,249,255', shadow: '56,189,248' }
      : { main: '125,211,252', rim: '255,255,255', shadow: '2,132,199' };
  }
  if (effect === 'lanterns' || effect === 'diyas') {
    return isDark
      ? { main: '251,191,36', rim: '254,243,199', shadow: '217,119,6' }
      : { main: '245,158,11', rim: '254,243,199', shadow: '180,83,9' };
  }
  if (effect === 'crescent_stars') {
    return isDark
      ? { main: '253,230,138', rim: '255,251,235', shadow: '217,119,6' }
      : { main: '217,119,6', rim: '254,243,199', shadow: '146,64,14' };
  }
  if (effect === 'fireflies') {
    return isDark
      ? { main: '217,249,157', rim: '254,249,195', shadow: '132,204,22' }
      : { main: '132,204,22', rim: '254,249,195', shadow: '77,124,15' };
  }
  // fireworks / sparkles
  return isDark
    ? { main: '241,245,249', rim: '254,240,138', shadow: c1 }
    : { main: c1, rim: '255,255,255', shadow: c2 };
}

export function SeasonalCanvas({
  event,
  enabled,
  isDark,
}: {
  event: SeasonalEvent;
  enabled: boolean;
  isDark: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = Math.max(1, parent.clientWidth);
    let height = Math.max(1, parent.clientHeight);
    let canvasRect = parent.getBoundingClientRect();

    const resize = () => {
      width = Math.max(1, parent.clientWidth);
      height = Math.max(1, parent.clientHeight);
      canvasRect = parent.getBoundingClientRect();
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const ro = new ResizeObserver(() => {
      resize();
      scanLedges();
    });
    ro.observe(parent);

    const effect = event.effect;
    const c1 = hexToRgb(event.accent);
    const c2 = hexToRgb(event.accentSecondary);
    const burstRgbs = event.burstPalette.map(hexToRgb);
    const ledgePalette = getLedgeColor(effect, isDark, c1, c2);
    const isRising = effect === 'lanterns' || effect === 'diyas';
    const isCompact = width < 640;

    const isSnow = effect === 'snowfall';
    const snowSprites = isSnow ? createSnowSprites(isDark) : null;

    // Ground snowbank heightmap (for authentic Claude-style deep bottom drift + snowball scooping!)
    const groundBinW = 5;
    let groundBins = new Float32Array(0);
    let bgDriftBins = new Float32Array(0);
    let maxGroundH = isCompact ? 34 : 52;
    let nextBallId = 1;
    const snowballs: Snowball[] = [];
    const snowSplats: SnowSplat[] = [];
    let heldBallId: number | null = null;
    let pointerSamples: Array<{ x: number; y: number; t: number }> = [];
    let activeCursorStyle = '';
    const setGrabCursor = (mode: '' | 'grab' | 'grabbing') => {
      if (activeCursorStyle === mode) return;
      activeCursorStyle = mode;
      document.body.style.cursor = mode;
    };

    const initGroundDrift = (preserveExisting = false) => {
      maxGroundH = width < 640 ? 34 : 52;
      const countBins = Math.max(8, Math.ceil(width / groundBinW) + 2);
      const next = new Float32Array(countBins);
      const nextBg = new Float32Array(countBins);
      const baseH = width < 640 ? 11 : 17;
      for (let i = 0; i < countBins; i++) {
        const u = i / Math.max(1, countBins - 1);
        const wave =
          Math.sin(u * Math.PI * 2.1 + 0.4) * 3.4 +
          Math.sin(u * Math.PI * 5.3 + 1.8) * 1.9 +
          Math.cos(u * Math.PI * 9.7 + 0.9) * 0.9;
        // Soft natural drifts slightly deeper toward the left & right corners
        const edgeBank = Math.pow(Math.abs(u - 0.5) * 2, 2.2) * (width < 640 ? 6 : 11);
        const seeded = Math.max(5.5, Math.min(maxGroundH * 0.72, baseH + wave + edgeBank));
        if (preserveExisting && groundBins.length > 1) {
          const oldIdx = Math.min(
            groundBins.length - 1,
            Math.max(0, Math.round((u * (groundBins.length - 1)))),
          );
          next[i] = Math.min(maxGroundH, groundBins[oldIdx]);
        } else {
          next[i] = seeded;
        }
        nextBg[i] =
          seeded +
          (width < 640 ? 4 : 7) +
          Math.sin(u * Math.PI * 3.6 + 2.1) * 3.2 +
          Math.cos(u * Math.PI * 7.2) * 1.4;
      }
      groundBins = next;
      bgDriftBins = nextBg;
    };

    const getGroundHeightAt = (x: number): number => {
      if (groundBins.length === 0) return 0;
      const fx = Math.max(0, Math.min(groundBins.length - 1, x / groundBinW));
      const i0 = Math.floor(fx);
      const i1 = Math.min(groundBins.length - 1, i0 + 1);
      const t = fx - i0;
      return groundBins[i0] * (1 - t) + groundBins[i1] * t;
    };

    const depositOnGround = (x: number, amount: number, spreadPx = 14) => {
      if (!isSnow || groundBins.length === 0) return;
      const center = x / groundBinW;
      const spreadBins = Math.max(1, Math.round(spreadPx / groundBinW));
      const sigmaSq = Math.max(1, spreadBins * spreadBins * 0.42);
      const start = Math.max(0, Math.floor(center - spreadBins));
      const end = Math.min(groundBins.length - 1, Math.ceil(center + spreadBins));
      for (let i = start; i <= end; i++) {
        const d = i - center;
        const w = Math.exp(-(d * d) / (2 * sigmaSq));
        groundBins[i] = Math.min(maxGroundH, groundBins[i] + amount * w);
      }
    };

    const carveGround = (x: number, radiusPx: number, depthPx: number): number => {
      if (!isSnow || groundBins.length === 0) return 0;
      const center = x / groundBinW;
      const span = Math.max(1, Math.ceil(radiusPx / groundBinW));
      const start = Math.max(0, Math.floor(center - span));
      const end = Math.min(groundBins.length - 1, Math.ceil(center + span));
      let taken = 0;
      for (let i = start; i <= end; i++) {
        const dNorm = (i - center) / Math.max(0.5, radiusPx / groundBinW);
        if (Math.abs(dNorm) > 1) continue;
        const profile = Math.sqrt(Math.max(0, 1 - dNorm * dNorm));
        const want = depthPx * profile;
        const floorMin = 2.0; // leave a thin frosty crust so ground stays snowy
        const avail = Math.max(0, groundBins[i] - floorMin);
        const remove = Math.min(avail, want);
        groundBins[i] -= remove;
        taken += remove;
      }
      return taken;
    };

    const relaxGroundSnow = () => {
      const len = groundBins.length;
      if (len < 3) return;
      // Physical repose-angle slumping keeps drifts silky & rounded, never spiky
      const maxSlope = 1.65;
      for (let i = 0; i < len - 1; i++) {
        const diff = groundBins[i] - groundBins[i + 1];
        if (diff > maxSlope) {
          const transfer = (diff - maxSlope) * 0.24;
          groundBins[i] -= transfer;
          groundBins[i + 1] = Math.min(maxGroundH, groundBins[i + 1] + transfer);
        } else if (diff < -maxSlope) {
          const transfer = (-diff - maxSlope) * 0.24;
          groundBins[i] = Math.min(maxGroundH, groundBins[i] + transfer);
          groundBins[i + 1] -= transfer;
        }
      }
      // Subtle gentle evening wind smoothing so deep divots soften naturally
      for (let i = 1; i < len - 1; i++) {
        const avg = (groundBins[i - 1] + groundBins[i + 1]) * 0.5;
        groundBins[i] += (avg - groundBins[i]) * 0.008;
      }
    };

    const spawnSnowPowder = (
      x: number,
      y: number,
      countPuffs: number,
      speedScale = 1,
      upwardBias = 1.4,
      baseVx = 0,
      baseVy = 0,
    ) => {
      if (!isSnow) return;
      const cap = 260;
      const room = Math.max(0, cap - snowSplats.length);
      const n = Math.min(countPuffs, room);
      for (let i = 0; i < n; i++) {
        const angle = -Math.PI + Math.random() * Math.PI * 1.45;
        const spd = (0.7 + Math.random() * 3.8) * speedScale;
        const isCrystal = Math.random() < 0.28;
        snowSplats.push({
          x: x + (Math.random() - 0.5) * 8,
          y: y + (Math.random() - 0.5) * 6,
          r: isCrystal ? 1.1 + Math.random() * 1.8 : 3.2 + Math.random() * 6.8,
          alpha: isCrystal ? 0.85 : 0.78,
          vx: Math.cos(angle) * spd + baseVx * 0.22,
          vy: Math.sin(angle) * spd - upwardBias + baseVy * 0.14,
          life: 0,
          maxLife: isCrystal ? 28 + Math.random() * 24 : 24 + Math.random() * 30,
          isCrystal,
        });
      }
    };

    const splatSnowball = (ball: Snowball, impactX: number, impactY: number, onLedge?: SurfaceLedge) => {
      const power = Math.min(2.2, 0.7 + ball.r / 18);
      spawnSnowPowder(
        impactX,
        impactY,
        Math.round(18 + ball.r * 1.1),
        power,
        2.0 + power * 0.8,
        ball.vx * 0.4,
        -Math.abs(ball.vy) * 0.2,
      );
      rings.push({
        x: impactX,
        y: impactY,
        r: Math.max(4, ball.r * 0.45),
        maxR: ball.r * 2.6 + 18,
        alpha: isDark ? 0.34 : 0.28,
        color: isDark ? '241,245,249' : '148,163,184',
        lineWidth: 1.1,
      });
      if (onLedge) {
        depositOnLedge(onLedge, impactX, Math.min(6.5, ball.r * 0.32));
      } else {
        depositOnGround(impactX, Math.min(11, ball.r * 0.48), Math.max(16, ball.r * 1.9));
      }
    };

    if (isSnow) initGroundDrift(false);

    // Re-wrap ResizeObserver so snowbank scales smoothly without resetting piled drifts
    // or dumping off-screen particles into a dense band at the top edge
    ro.disconnect();
    let prevW = width;
    let prevH = height;
    let particlesInitialized = false;
    const roSnowAware = new ResizeObserver(() => {
      resize();
      scanLedges();
      if (isSnow) initGroundDrift(true);
      if (particlesInitialized && prevW > 0 && prevH > 0) {
        const sx = width / prevW;
        const sy = height / prevH;
        for (let i = 0; i < particles.length; i++) {
          particles[i].x *= sx;
          particles[i].y *= sy;
        }
        const compactNow = width < 640;
        const targetCount =
          effect === 'snowfall'
            ? compactNow
              ? 92
              : 185
            : effect === 'rain'
              ? compactNow
                ? 68
                : 128
              : count;
        if (particles.length > targetCount) {
          particles.length = targetCount;
        } else {
          while (particles.length < targetCount) {
            particles.push(spawnParticle(true));
          }
        }
      }
      prevW = width;
      prevH = height;
    });
    roSnowAware.observe(parent);

    // Tasteful, serene particle densities (lush, authentic winter snowfall!)
    const count =
      effect === 'snowfall'
        ? isCompact
          ? 92
          : 185
        : effect === 'rain'
          ? isCompact
            ? 68
            : 128
          : effect === 'sparkles' || effect === 'crescent_stars' || effect === 'fireworks'
            ? isCompact
              ? 48
              : 88
            : effect === 'petals' || effect === 'blossoms' || effect === 'leaves'
              ? isCompact
                ? 28
                : 50
              : effect === 'fireflies'
                ? isCompact
                  ? 26
                  : 44
                : isCompact
                  ? 22
                  : 38;

    const particles: Particle[] = [];
    const rockets: FireworkRocket[] = [];
    const pieces: BurstPiece[] = [];
    const rings: RippleRing[] = [];
    const ledges = new Map<string, SurfaceLedge>();
    const elIds = new WeakMap<HTMLElement, number>();
    let nextElId = 1;
    const getElKey = (el: HTMLElement) => {
      let id = elIds.get(el);
      if (!id) {
        id = nextElId++;
        elIds.set(el, id);
      }
      return `el-${id}`;
    };

    // Pointer state for breeze wake, ledge brushing & interactive snowballs
    const pointer = {
      x: -9999,
      y: -9999,
      vx: 0,
      vy: 0,
      active: false,
      lastMoveTs: 0,
    };

    const maxDepthForLedge = (isHeading: boolean) => {
      if (effect === 'snowfall') return isHeading ? 6.4 : 9.6;
      if (effect === 'rain') return 3.6;
      if (effect === 'blossoms' || effect === 'petals' || effect === 'leaves') {
        return isHeading ? 4.2 : 6.4;
      }
      return isHeading ? 3.2 : 4.2;
    };

    const seedLedge = (ledge: SurfaceLedge) => {
      const len = ledge.bins.length;
      if (len < 3) return;
      const clusterCount =
        effect === 'rain'
          ? Math.max(2, Math.floor(len / 8))
          : effect === 'snowfall'
            ? Math.max(2, Math.floor(len / 6))
            : Math.max(1, Math.floor(len / 9));
      for (let c = 0; c < clusterCount; c++) {
        const center = Math.floor(Math.random() * len);
        const radius = effect === 'rain' ? 1.5 : 2.5 + Math.random() * (ledge.isHeading ? 4 : 6.5);
        const peak =
          effect === 'snowfall'
            ? 2.8 + Math.random() * (ledge.isHeading ? 3.2 : 5.4)
            : effect === 'rain'
              ? 1.6 + Math.random() * 1.9
              : 1.5 + Math.random() * 2.6;
        for (
          let i = Math.max(0, Math.floor(center - radius));
          i <= Math.min(len - 1, Math.ceil(center + radius));
          i++
        ) {
          const dist = Math.abs(i - center) / radius;
          const bump = Math.cos(dist * Math.PI * 0.5) * peak;
          ledge.bins[i] = Math.min(ledge.maxBins[i], ledge.bins[i] + bump);
          ledge.colorHints[i] = (c + i) % 3;
        }
      }
    };

    const scanLedges = () => {
      canvasRect = parent.getBoundingClientRect();
      const candidates = parent.querySelectorAll<HTMLElement>(
        'h1, form, [data-seasonal-ledge], [data-testid="composer-form"]',
      );
      const extraCandidates = parent.querySelectorAll<HTMLElement>(
        '[data-testid="message-item"] > div',
      );

      const seenRects: Array<{ x: number; y: number; w: number; h: number }> = [];
      const nextKeys = new Set<string>();

      const consider = (el: HTMLElement, isHeading: boolean, priority: number) => {
        if (nextKeys.size >= 14) return;
        if (el.closest('header') || el.closest('[role="dialog"]') || el.closest('aside')) return;
        const r = el.getBoundingClientRect();
        if (r.width < (isHeading ? 100 : 72) || r.height < 24 || r.height > 260) return;
        if (r.width > canvasRect.width - 12) return;
        const lx = r.left - canvasRect.left;
        const ly = r.top - canvasRect.top;
        if (ly < 54 || ly > height - 24 || lx + r.width < 8 || lx > width - 8) return;

        for (const s of seenRects) {
          const overlapX = Math.max(0, Math.min(lx + r.width, s.x + s.w) - Math.max(lx, s.x));
          const sameY = Math.abs(ly - s.y) < 18;
          if (sameY && overlapX > Math.min(r.width, s.w) * 0.45) return;
        }
        seenRects.push({ x: lx, y: ly, w: r.width, h: r.height });

        const key = `${getElKey(el)}-${priority}`;
        const binWidth = effect === 'rain' ? 9 : 6.5;
        const pad = isHeading ? 4 : 12;
        const usableW = Math.max(28, r.width - pad * 2);
        const usableX = lx + pad;
        const binCount = Math.max(5, Math.min(110, Math.round(usableW / binWidth)));
        const actualBinW = usableW / binCount;
        const maxH = maxDepthForLedge(isHeading);

        const existing = ledges.get(key);
        if (existing && existing.bins.length === binCount) {
          existing.x = usableX;
          existing.y = ly + (isHeading ? 3 : 0.5);
          existing.w = usableW;
          existing.h = r.height;
          existing.binWidth = actualBinW;
          nextKeys.add(key);
          return;
        }

        const bins = new Float32Array(binCount);
        const maxBins = new Float32Array(binCount);
        const colorHints = new Uint8Array(binCount);
        for (let i = 0; i < binCount; i++) {
          const u = binCount > 1 ? i / (binCount - 1) : 0.5;
          const edgeFade = Math.sin(Math.min(1, Math.min(u, 1 - u) * 5.2) * Math.PI * 0.5);
          maxBins[i] = maxH * (0.4 + 0.6 * edgeFade);
          colorHints[i] = Math.floor(Math.random() * 3);
        }

        const ledge: SurfaceLedge = {
          key,
          x: usableX,
          y: ly + (isHeading ? 3 : 0.5),
          w: usableW,
          h: r.height,
          radius: isHeading ? 2 : 12,
          binWidth: actualBinW,
          bins,
          maxBins,
          colorHints,
          isHeading,
        };
        seedLedge(ledge);
        ledges.set(key, ledge);
        nextKeys.add(key);
      };

      candidates.forEach((el) => {
        const tag = el.tagName.toLowerCase();
        consider(el, tag === 'h1', tag === 'form' ? 1 : 0);
      });
      extraCandidates.forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.width >= 140 && r.width <= 760 && r.height >= 44 && r.height <= 240) {
          consider(el, false, 2);
        }
      });

      for (const k of Array.from(ledges.keys())) {
        if (!nextKeys.has(k)) ledges.delete(k);
      }
    };

    scanLedges();
    const scanTimer = window.setInterval(scanLedges, 750);
    const onScroll = () => scanLedges();
    parent.addEventListener('scroll', onScroll, { passive: true, capture: true });

    const spawnParticle = (randomY = true): Particle => {
      const depth = Math.pow(Math.random(), 1.25); // Rich layered depth-of-field parallax
      const isGlint =
        (effect === 'sparkles' || effect === 'crescent_stars' || effect === 'fireworks') &&
        depth > 0.78;
      return {
        x: Math.random() * (width + 80) - 40,
        y: randomY ? Math.random() * height : isRising ? height + 18 : -20,
        r:
          effect === 'snowfall'
            ? 1.15 + depth * 3.8
            : effect === 'rain'
              ? 0.7 + depth * 0.65
              : effect === 'petals' || effect === 'blossoms' || effect === 'leaves'
                ? 2.2 + depth * 3.8
                : effect === 'lanterns' || effect === 'diyas'
                  ? 1.1 + depth * 3.2
                  : effect === 'fireflies'
                    ? 1.1 + depth * 2.2
                    : 0.75 + depth * 1.95,
        vx:
          effect === 'rain'
            ? -1.4 - depth * 1.2
            : effect === 'petals' || effect === 'blossoms' || effect === 'leaves'
              ? 0.28 + Math.random() * 0.65
              : (Math.random() - 0.5) * (effect === 'snowfall' ? 0.34 : 0.28),
        vy:
          effect === 'snowfall'
            ? 0.48 + depth * 1.55
            : effect === 'rain'
              ? 9.5 + depth * 8.5
              : isRising
                ? -(0.28 + depth * 0.56)
                : effect === 'petals' || effect === 'blossoms' || effect === 'leaves'
                  ? 0.48 + depth * 0.74
                  : effect === 'fireflies'
                    ? (Math.random() - 0.5) * 0.22
                    : 0.26 + depth * 0.62,
        alpha:
          effect === 'snowfall'
            ? isDark
              ? 0.34 + depth * 0.62
              : 0.44 + depth * 0.52
            : effect === 'rain'
              ? isDark
                ? 0.14 + depth * 0.22
                : 0.13 + depth * 0.19
              : isDark
                ? 0.3 + depth * 0.58
                : 0.32 + depth * 0.46,
        phase: Math.random() * Math.PI * 2,
        speed: 0.009 + Math.random() * 0.022,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * (effect === 'snowfall' ? 0.022 : 0.028),
        depth,
        color: pickPaletteColor(effect, isDark, c1, c2, burstRgbs),
        length: 10 + depth * 13,
        isGlint,
      };
    };

    for (let i = 0; i < count; i++) particles.push(spawnParticle(true));
    particlesInitialized = true;

    const depositOnLedge = (ledge: SurfaceLedge, px: number, amount: number) => {
      const idx = Math.floor((px - ledge.x) / ledge.binWidth);
      if (idx < 0 || idx >= ledge.bins.length) return;
      const spread = effect === 'rain' ? 1 : 2;
      for (let k = -spread; k <= spread; k++) {
        const j = idx + k;
        if (j < 0 || j >= ledge.bins.length) continue;
        const w = Math.exp(-(k * k) / (spread === 1 ? 1.0 : 2.1));
        ledge.bins[j] = Math.min(ledge.maxBins[j], ledge.bins[j] + amount * w);
      }
      if (Math.random() > 0.65) {
        ledge.colorHints[idx] = Math.floor(Math.random() * 3);
      }
    };

    const spawnBurst = (
      x: number,
      y: number,
      style: SeasonalBurstStyle,
      intensity = 1,
      fromBrush = false,
    ) => {
      if (isSnow) {
        spawnSnowPowder(x, y, fromBrush ? 7 : Math.round(18 * intensity), intensity, 1.1);
        if (!fromBrush) {
          rings.push({
            x,
            y,
            r: 5,
            maxR: 54 * intensity,
            alpha: isDark ? 0.28 : 0.24,
            color: isDark ? '241,245,249' : '148,163,184',
            lineWidth: 1.0,
          });
        }
        return;
      }

      const num = Math.round(
        (fromBrush ? 5 : style === 'firework_grand' || style === 'crimson_emerald_salute' ? 54 : 34) *
          intensity,
      );
      if (!fromBrush) {
        rings.push({
          x,
          y,
          r: 6,
          maxR: (style === 'rain_ripple' ? 68 : 82) * intensity,
          alpha: isDark ? 0.42 : 0.34,
          color: pickPaletteColor(effect, isDark, c1, c2, burstRgbs),
          lineWidth: 1.25,
        });
      }

      for (let i = 0; i < num; i++) {
        const angle = fromBrush
          ? -Math.PI * 0.85 + Math.random() * Math.PI * 0.7
          : (Math.PI * 2 * i) / num + (Math.random() - 0.5) * 0.38;
        const speed = (fromBrush ? 0.9 + Math.random() * 2.4 : 1.2 + Math.random() * 4.4) * intensity;
        let kind: BurstPieceKind = 'dot';
        if (effect === 'blossoms' || effect === 'petals') kind = Math.random() > 0.28 ? 'petal' : 'dot';
        else if (effect === 'leaves') kind = Math.random() > 0.25 ? 'leaf' : 'dot';
        else if (effect === 'rain') kind = 'droplet';
        else if (
          effect === 'crescent_stars' ||
          effect === 'sparkles' ||
          effect === 'fireworks'
        ) {
          kind = Math.random() > 0.55 ? 'star' : 'spark';
        }
        pieces.push({
          kind,
          x,
          y,
          vx: Math.cos(angle) * speed + (fromBrush ? pointer.vx * 0.14 : 0),
          vy: Math.sin(angle) * speed - (fromBrush ? 0.55 : isRising ? 1.1 : 0.3),
          alpha: fromBrush ? 0.86 : 0.96,
          decay: fromBrush ? 0.014 + Math.random() * 0.014 : 0.011 + Math.random() * 0.012,
          r:
            kind === 'petal' || kind === 'leaf'
              ? 3.2 + Math.random() * 3.8
              : kind === 'star'
                ? 2.2 + Math.random() * 2.8
                : 1.0 + Math.random() * 2.1,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.12,
          color: pickPaletteColor(effect, isDark, c1, c2, burstRgbs),
          gravity: isRising && !fromBrush ? -0.022 : kind === 'petal' || kind === 'leaf' ? 0.042 : 0.068,
          drag: 0.955,
          twinkle: Math.random() * Math.PI * 2,
        });
      }
    };

    const isInteractiveElement = (target: EventTarget | null) => {
      const el = target as HTMLElement | null;
      return Boolean(
        el?.closest(
          'button, a, input, textarea, select, [role="dialog"], [role="button"], [contenteditable="true"], header, aside, label',
        ),
      );
    };

    const findSnowballAt = (nx: number, ny: number): Snowball | null => {
      for (let i = snowballs.length - 1; i >= 0; i--) {
        const b = snowballs[i];
        const dist = Math.hypot(nx - b.x, ny - b.y);
        if (dist <= Math.max(16, b.r + 11)) return b;
      }
      return null;
    };

    const isOverSnowbank = (nx: number, ny: number): boolean => {
      if (!isSnow || nx < 0 || nx > width || ny < 0 || ny > height) return false;
      const gH = getGroundHeightAt(nx);
      return gH >= 4 && ny >= height - gH - 18;
    };

    const onPointerMove = (e: PointerEvent) => {
      const nx = e.clientX - canvasRect.left;
      const ny = e.clientY - canvasRect.top;
      const nowMs = performance.now();

      if (nx < 0 || ny < 0 || nx > width || ny > height) {
        pointer.active = false;
        if (heldBallId === null) setGrabCursor('');
        return;
      }
      pointer.vx = pointer.active ? Math.max(-32, Math.min(32, nx - pointer.x)) : 0;
      pointer.vy = pointer.active ? Math.max(-32, Math.min(32, ny - pointer.y)) : 0;
      pointer.x = nx;
      pointer.y = ny;
      pointer.active = true;
      pointer.lastMoveTs = nowMs;

      // Active snowball rolling & growing physics!
      if (isSnow && heldBallId !== null) {
        const ball = snowballs.find((b) => b.id === heldBallId);
        if (ball) {
          pointerSamples.push({ x: nx, y: ny, t: nowMs });
          const cutoff = nowMs - 115;
          while (pointerSamples.length > 1 && pointerSamples[0].t < cutoff) pointerSamples.shift();

          const dx = nx - ball.x;
          const dy = ny - ball.y;
          ball.x = Math.max(ball.r * 0.6, Math.min(width - ball.r * 0.6, nx));
          const groundTopY = height - getGroundHeightAt(ball.x);

          // If dragging along/into the bottom snowbank, ride the crest, carve a furrow, and GROW!
          const onGroundRoll = ny >= groundTopY - ball.r - 12;
          if (onGroundRoll) {
            ball.y = Math.min(ny, groundTopY - ball.r * 0.58);
            const rollDist = Math.hypot(ball.x - ball.lastRollX, ball.y - ball.lastRollY);
            if (rollDist > 2.2) {
              const scooped = carveGround(ball.x, Math.max(11, ball.r * 0.85), 1.4 + Math.min(3.5, rollDist * 0.14));
              // Even on thin frost, still let players grow a satisfying snowball
              const growth = scooped > 0.1 ? Math.sqrt(scooped) * 0.32 : rollDist * 0.015;
              ball.r = Math.min(30, ball.r + growth);
              ball.rot += dx / Math.max(6, ball.r);
              ball.lastRollX = ball.x;
              ball.lastRollY = ball.y;
              if (Math.random() < 0.72) {
                spawnSnowPowder(
                  ball.x - Math.sign(dx || 1) * ball.r * 0.45,
                  groundTopY - 2,
                  2,
                  0.62,
                  1.1,
                  -dx * 0.2,
                  0,
                );
              }
            }
          } else {
            ball.y = Math.max(ball.r * 0.6, ny);
            ball.rot += dx * 0.035;
            // Rolling along a snowy UI ledge also picks up snow!
            ledges.forEach((ledge) => {
              if (ball.x >= ledge.x && ball.x <= ledge.x + ledge.w && Math.abs(ball.y + ball.r - ledge.y) < 16) {
                const idx = Math.floor((ball.x - ledge.x) / ledge.binWidth);
                if (idx >= 0 && idx < ledge.bins.length && ledge.bins[idx] > 0.6) {
                  const take = Math.min(ledge.bins[idx], 1.1);
                  ledge.bins[idx] -= take;
                  ball.r = Math.min(30, ball.r + take * 0.24);
                  spawnSnowPowder(ball.x, ledge.y - 2, 1, 0.5, 0.9, -dx * 0.2, 0);
                }
              }
            });
            ball.lastRollX = ball.x;
            ball.lastRollY = ball.y;
          }
          setGrabCursor('grabbing');
          return;
        }
      }

      // Quiet cursor hover cue when over snowy ground or resting snowball
      if (isSnow) {
        const interactive = isInteractiveElement(e.target);
        if (!interactive && (findSnowballAt(nx, ny) || isOverSnowbank(nx, ny))) {
          setGrabCursor('grab');
        } else {
          setGrabCursor('');
        }
      }

      // Tactile cursor sweep across piled snow/petals/beads on ledges
      const speed = Math.hypot(pointer.vx, pointer.vy);
      if (speed > 2.2) {
        ledges.forEach((ledge) => {
          if (ny < ledge.y - 22 || ny > ledge.y + 18) return;
          if (nx < ledge.x - 16 || nx > ledge.x + ledge.w + 16) return;
          const idx = Math.floor((nx - ledge.x) / ledge.binWidth);
          let scattered = false;
          for (let k = -2; k <= 2; k++) {
            const j = idx + k;
            if (j < 0 || j >= ledge.bins.length) continue;
            if (ledge.bins[j] > 1.2) {
              const take = Math.min(ledge.bins[j], 1.6);
              ledge.bins[j] -= take;
              scattered = true;
            }
          }
          if (scattered && (isSnow ? snowSplats.length < 220 : pieces.length < 220)) {
            spawnBurst(nx, ledge.y - 2, event.burstStyle, 0.72, true);
          }
        });
      }
    };

    const onPointerLeave = () => {
      pointer.active = false;
      if (heldBallId === null) setGrabCursor('');
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (isInteractiveElement(e.target)) return;
      const nx = e.clientX - canvasRect.left;
      const ny = e.clientY - canvasRect.top;
      if (nx < 0 || ny < 0 || nx > width || ny > height) return;

      if (isSnow) {
        // 1. Grab existing resting or slow snowball first
        const hitBall = findSnowballAt(nx, ny);
        if (hitBall) {
          e.preventDefault();
          hitBall.held = true;
          hitBall.resting = false;
          hitBall.vx = 0;
          hitBall.vy = 0;
          hitBall.lastRollX = hitBall.x;
          hitBall.lastRollY = hitBall.y;
          heldBallId = hitBall.id;
          pointerSamples = [{ x: nx, y: ny, t: performance.now() }];
          setGrabCursor('grabbing');
          spawnSnowPowder(hitBall.x, hitBall.y, 6, 0.65, 1.0);
          return;
        }

        // 2. Scoop a brand-new snowball straight from the bottom ground snowbank!
        if (isOverSnowbank(nx, ny)) {
          e.preventDefault();
          const scooped = carveGround(nx, 18, 6.2);
          const initR = Math.max(8.5, Math.min(13, 8.2 + Math.sqrt(Math.max(0, scooped)) * 0.6));
          const groundTopY = height - getGroundHeightAt(nx);
          const id = nextBallId++;
          const ball: Snowball = {
            id,
            x: nx,
            y: Math.min(ny, groundTopY - initR * 0.45),
            r: initR,
            vx: 0,
            vy: 0,
            rot: 0,
            vrot: 0,
            held: true,
            resting: false,
            dusting: 0,
            seed: id * 17 + Math.floor(nx),
            lastRollX: nx,
            lastRollY: ny,
            grains: makeSnowballGrains(id * 31 + Math.floor(nx), 12),
          };
          if (snowballs.length >= 12) {
            const oldestIdx = snowballs.findIndex((b) => !b.held);
            if (oldestIdx >= 0) snowballs.splice(oldestIdx, 1);
          }
          snowballs.push(ball);
          heldBallId = id;
          pointerSamples = [{ x: nx, y: ny, t: performance.now() }];
          setGrabCursor('grabbing');
          spawnSnowPowder(nx, groundTopY - 2, 11, 0.88, 1.6);
          return;
        }

        // 3. Scoop from a thick UI ledge drift (e.g. composer top edge or heading!)
        for (const ledge of ledges.values()) {
          if (Math.abs(ny - ledge.y) < 18 && nx >= ledge.x && nx <= ledge.x + ledge.w) {
            const idx = Math.floor((nx - ledge.x) / ledge.binWidth);
            if (idx >= 0 && idx < ledge.bins.length && ledge.bins[idx] >= 2.8) {
              e.preventDefault();
              for (let k = -2; k <= 2; k++) {
                const j = idx + k;
                if (j >= 0 && j < ledge.bins.length) ledge.bins[j] = Math.max(0.5, ledge.bins[j] - 2.2);
              }
              const id = nextBallId++;
              const ball: Snowball = {
                id,
                x: nx,
                y: ledge.y - 8,
                r: 8.5,
                vx: 0,
                vy: 0,
                rot: 0,
                vrot: 0,
                held: true,
                resting: false,
                dusting: 0,
                seed: id * 23 + Math.floor(nx),
                lastRollX: nx,
                lastRollY: ledge.y - 8,
                grains: makeSnowballGrains(id * 41 + Math.floor(nx), 12),
              };
              if (snowballs.length >= 12) {
                const oldestIdx = snowballs.findIndex((b) => !b.held);
                if (oldestIdx >= 0) snowballs.splice(oldestIdx, 1);
              }
              snowballs.push(ball);
              heldBallId = id;
              pointerSamples = [{ x: nx, y: ny, t: performance.now() }];
              setGrabCursor('grabbing');
              spawnSnowPowder(nx, ledge.y - 2, 9, 0.8, 1.5);
              return;
            }
          }
        }
      }

      // Default tactile click puff/burst for ambient click anywhere on background
      ledges.forEach((ledge) => {
        if (Math.abs(ny - ledge.y) < 34 && nx >= ledge.x && nx <= ledge.x + ledge.w) {
          depositOnLedge(ledge, nx, effect === 'snowfall' ? 3.8 : 2.6);
        }
      });
      if (isSnow && ny > height - 80) {
        depositOnGround(nx, 2.2, 16);
      }
      spawnBurst(nx, ny, event.burstStyle, 0.65, false);
    };

    const releaseSnowball = () => {
      if (heldBallId === null) return;
      const ball = snowballs.find((b) => b.id === heldBallId);
      heldBallId = null;
      setGrabCursor('');
      if (!ball) return;
      ball.held = false;

      let vx = 0;
      let vy = 0;
      if (pointerSamples.length >= 2) {
        const first = pointerSamples[0];
        const last = pointerSamples[pointerSamples.length - 1];
        const dtMs = Math.max(12, last.t - first.t);
        vx = ((last.x - first.x) / dtMs) * 16.6;
        vy = ((last.y - first.y) / dtMs) * 16.6;
      }
      pointerSamples = [];

      const speed = Math.hypot(vx, vy);
      const groundTopY = height - getGroundHeightAt(ball.x);
      if (speed < 2.6 && ball.y >= groundTopY - ball.r - 24) {
        // Gentle release right on the snowbank → stays perched as a real snowball to play with!
        ball.vx = 0;
        ball.vy = 0;
        ball.vrot = 0;
        ball.y = groundTopY - ball.r * 0.66;
        ball.resting = true;
        spawnSnowPowder(ball.x, groundTopY - 2, 5, 0.55, 0.8);
      } else {
        ball.vx = Math.max(-26, Math.min(26, vx * 1.08));
        ball.vy = Math.max(-26, Math.min(26, vy * 1.08));
        ball.vrot = ball.vx * 0.045;
        ball.resting = false;
      }
    };

    const onBurstEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<BurstRequest>).detail;
      if (!detail) return;
      const rect = canvas.getBoundingClientRect();
      const x =
        typeof detail.clientX === 'number'
          ? detail.clientX - rect.left
          : width * (detail.rx ?? 0.5);
      const y =
        typeof detail.clientY === 'number'
          ? detail.clientY - rect.top
          : height * (detail.ry ?? 0.34);
      const bStyle = detail.style || event.burstStyle;
      spawnBurst(x, y, bStyle, detail.intensity ?? 1, false);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: !isSnow });
    window.addEventListener('pointerup', releaseSnowball, { passive: true });
    window.addEventListener('pointercancel', releaseSnowball, { passive: true });
    window.addEventListener(BURST_EVENT_NAME, onBurstEvent);

    let lastFireworkMs = performance.now();
    const launchRocket = () => {
      const startX = width * (0.16 + Math.random() * 0.68);
      rockets.push({
        x: startX,
        y: height + 10,
        vy: -(5.2 + Math.random() * 1.9),
        targetY: height * (0.16 + Math.random() * 0.24),
        color: burstRgbs[Math.floor(Math.random() * burstRgbs.length)] || c1,
        trail: [],
      });
    };

    let running = true;
    const onVisibility = () => {
      running = document.visibilityState === 'visible';
    };
    document.addEventListener('visibilitychange', onVisibility);

    // Draw organic accumulated ridge caps on every detected UI ledge
    const drawLedgeAccumulation = (ledge: SurfaceLedge, time: number) => {
      const len = ledge.bins.length;
      if (len < 3) return;

      if (effect === 'rain') {
        for (let i = 0; i < len; i++) {
          const h = ledge.bins[i];
          if (h < 1.1) continue;
          const bx = ledge.x + (i + 0.5) * ledge.binWidth;
          const r = Math.min(3.1, 0.9 + h * 0.55);
          ctx.save();
          ctx.fillStyle = `rgba(${ledgePalette.main},${isDark ? 0.52 : 0.48})`;
          ctx.beginPath();
          ctx.ellipse(bx, ledge.y - r * 0.35, r * 1.12, r * 0.85, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = `rgba(${ledgePalette.rim},${isDark ? 0.78 : 0.88})`;
          ctx.beginPath();
          ctx.arc(bx - r * 0.28, ledge.y - r * 0.6, Math.max(0.45, r * 0.28), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          if (h > 3.6 && particles.length < count + 24 && Math.random() < 0.004) {
            ledge.bins[i] *= 0.28;
            particles.push({
              x: bx,
              y: ledge.y + 1,
              r: 1.5,
              vx: 0,
              vy: 2.1,
              alpha: isDark ? 0.62 : 0.54,
              phase: 0,
              speed: 0.02,
              rot: 0,
              vrot: 0,
              depth: 0.9,
              color: ledgePalette.main,
              length: 7,
              isDrip: true,
            });
          }
        }
        return;
      }

      if (effect === 'blossoms' || effect === 'petals' || effect === 'leaves') {
        for (let i = 0; i < len; i++) {
          const h = ledge.bins[i];
          if (h < 1.0) continue;
          const bx = ledge.x + (i + 0.5) * ledge.binWidth;
          const rw = Math.min(6.4, 2.2 + h * 0.72);
          const rh = Math.min(3.5, 1.3 + h * 0.38);
          const col =
            ledge.colorHints[i] === 0
              ? ledgePalette.main
              : ledge.colorHints[i] === 1
                ? ledgePalette.rim
                : ledgePalette.shadow;
          const angle = Math.sin(i * 1.9 + ledge.w) * 0.35;
          ctx.save();
          ctx.translate(bx, ledge.y - rh * 0.38);
          ctx.rotate(angle);
          ctx.fillStyle = `rgba(${col},${isDark ? 0.8 : 0.72})`;
          ctx.beginPath();
          if (effect === 'leaves') {
            ctx.moveTo(-rw, 0);
            ctx.quadraticCurveTo(0, -rh * 1.55, rw, 0);
            ctx.quadraticCurveTo(0, rh * 1.1, -rw, 0);
          } else {
            ctx.ellipse(0, 0, rw, rh, 0, 0, Math.PI * 2);
          }
          ctx.fill();
          ctx.restore();
        }
        return;
      }

      if (effect === 'snowfall') {
        let hasSnow = false;
        for (let i = 0; i < len; i++) {
          if (ledge.bins[i] > 0.35) {
            hasSnow = true;
            break;
          }
        }
        if (!hasSnow) return;

        ctx.save();
        ctx.beginPath();
        const base = ledge.y + 0.8;
        ctx.moveTo(ledge.x, base);
        for (let i = 0; i < len; i++) {
          const px = ledge.x + (i + 0.5) * ledge.binWidth;
          const py = base - ledge.bins[i];
          if (i === 0) {
            ctx.lineTo(ledge.x, py + ledge.bins[0] * 0.6);
            ctx.quadraticCurveTo(px - ledge.binWidth * 0.2, py, px, py);
          } else {
            const prevX = ledge.x + (i - 0.5) * ledge.binWidth;
            const prevY = base - ledge.bins[i - 1];
            const midX = (prevX + px) * 0.5;
            const midY = (prevY + py) * 0.5;
            ctx.quadraticCurveTo(prevX, prevY, midX, midY);
          }
        }
        const lastX = ledge.x + (len - 0.5) * ledge.binWidth;
        const lastY = base - ledge.bins[len - 1];
        ctx.quadraticCurveTo(lastX, lastY, ledge.x + ledge.w, base);
        ctx.closePath();

        const grad = ctx.createLinearGradient(0, base - 12, 0, base + 1);
        if (isDark) {
          grad.addColorStop(0, 'rgba(255,255,255,0.96)');
          grad.addColorStop(0.55, 'rgba(226,232,240,0.9)');
          grad.addColorStop(1, 'rgba(148,163,184,0.62)');
        } else {
          grad.addColorStop(0, 'rgba(255,255,255,0.98)');
          grad.addColorStop(0.52, 'rgba(226,232,240,0.95)');
          grad.addColorStop(1, 'rgba(148,163,184,0.56)');
        }
        ctx.fillStyle = grad;
        ctx.fill();

        ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.45)' : 'rgba(148,163,184,0.46)';
        ctx.lineWidth = 0.85;
        ctx.stroke();
        ctx.restore();
        return;
      }

      // Luminous festive frost / starlight / ember dust rim
      let hasDust = false;
      for (let i = 0; i < len; i++) {
        if (ledge.bins[i] > 0.4) {
          hasDust = true;
          break;
        }
      }
      if (!hasDust) return;

      ctx.save();
      ctx.beginPath();
      const base = ledge.y + 0.4;
      ctx.moveTo(ledge.x, base);
      for (let i = 0; i < len; i++) {
        const px = ledge.x + (i + 0.5) * ledge.binWidth;
        const py = base - ledge.bins[i];
        if (i === 0) ctx.lineTo(px, py);
        else {
          const prevX = ledge.x + (i - 0.5) * ledge.binWidth;
          const prevY = base - ledge.bins[i - 1];
          ctx.quadraticCurveTo(prevX, prevY, (prevX + px) * 0.5, (prevY + py) * 0.5);
        }
      }
      ctx.lineTo(ledge.x + ledge.w, base);
      ctx.closePath();

      const glowGrad = ctx.createLinearGradient(0, base - 6, 0, base + 1);
      glowGrad.addColorStop(0, `rgba(${ledgePalette.rim},${isDark ? 0.62 : 0.48})`);
      glowGrad.addColorStop(0.55, `rgba(${ledgePalette.main},${isDark ? 0.42 : 0.34})`);
      glowGrad.addColorStop(1, `rgba(${ledgePalette.shadow},0)`);
      ctx.fillStyle = glowGrad;
      ctx.fill();

      for (let i = 0; i < len; i += 2) {
        const h = ledge.bins[i];
        if (h < 1.2) continue;
        const bx = ledge.x + (i + 0.5) * ledge.binWidth;
        const shimmer = 0.42 + Math.abs(Math.sin(time * 2.1 + i * 0.7)) * 0.58;
        ctx.fillStyle = `rgba(${ledgePalette.rim},${(isDark ? 0.78 : 0.64) * shimmer})`;
        ctx.beginPath();
        ctx.arc(bx, base - h * 0.78, Math.min(1.65, 0.75 + h * 0.14), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const drawGroundSnowbank = (time: number) => {
      const len = groundBins.length;
      if (len < 3) return;

      // Subtle background snow ridge for realistic parallax depth
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, height + 2);
      for (let i = 0; i < len; i++) {
        const px = i * groundBinW;
        const py = height - bgDriftBins[i] * 0.92;
        if (i === 0) ctx.lineTo(px, py);
        else {
          const prevX = (i - 1) * groundBinW;
          const prevY = height - bgDriftBins[i - 1] * 0.92;
          ctx.quadraticCurveTo(prevX, prevY, (prevX + px) * 0.5, (prevY + py) * 0.5);
        }
      }
      ctx.lineTo(width + 4, height + 2);
      ctx.closePath();
      const bgGrad = ctx.createLinearGradient(0, height - maxGroundH - 12, 0, height);
      if (isDark) {
        bgGrad.addColorStop(0, 'rgba(148,163,184,0.22)');
        bgGrad.addColorStop(1, 'rgba(71,85,105,0.14)');
      } else {
        bgGrad.addColorStop(0, 'rgba(226,232,240,0.68)');
        bgGrad.addColorStop(1, 'rgba(203,213,225,0.52)');
      }
      ctx.fillStyle = bgGrad;
      ctx.fill();
      ctx.restore();

      // Foreground deep interactive snowbank
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, height + 2);
      for (let i = 0; i < len; i++) {
        const px = i * groundBinW;
        const py = height - groundBins[i];
        if (i === 0) ctx.lineTo(px, py);
        else {
          const prevX = (i - 1) * groundBinW;
          const prevY = height - groundBins[i - 1];
          ctx.quadraticCurveTo(prevX, prevY, (prevX + px) * 0.5, (prevY + py) * 0.5);
        }
      }
      ctx.lineTo(width + 4, height + 2);
      ctx.closePath();

      const fgGrad = ctx.createLinearGradient(0, height - maxGroundH, 0, height);
      if (isDark) {
        fgGrad.addColorStop(0, 'rgba(255,255,255,0.96)');
        fgGrad.addColorStop(0.28, 'rgba(226,232,240,0.92)');
        fgGrad.addColorStop(0.72, 'rgba(148,163,184,0.78)');
        fgGrad.addColorStop(1, 'rgba(71,85,105,0.56)');
      } else {
        fgGrad.addColorStop(0, 'rgba(255,255,255,0.98)');
        fgGrad.addColorStop(0.32, 'rgba(241,245,249,0.96)');
        fgGrad.addColorStop(0.74, 'rgba(203,213,225,0.88)');
        fgGrad.addColorStop(1, 'rgba(148,163,184,0.56)');
      }
      ctx.fillStyle = fgGrad;
      ctx.fill();

      // Delicate contour stroke so the rolling snowbank reads crisply against white & dark backgrounds
      ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.55)' : 'rgba(148,163,184,0.44)';
      ctx.lineWidth = 1.05;
      ctx.stroke();

      // Quiet glistening snow crystal glints across the top surface
      for (let i = 3; i < len - 3; i += 14) {
        const h = groundBins[i];
        if (h < 6) continue;
        const sparkle = Math.sin(time * 2.4 + i * 1.73);
        if (sparkle < 0.78) continue;
        const sx = i * groundBinW;
        const sy = height - h + 2.5 + ((i * 7) % 5);
        const a = ((sparkle - 0.78) / 0.22) * (isDark ? 0.72 : 0.65);
        ctx.fillStyle = isDark ? `rgba(255,255,255,${a})` : `rgba(255,255,255,${a})`;
        ctx.beginPath();
        ctx.arc(sx, sy, 1.15, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const traceOrganicSnowball = (ctx2d: CanvasRenderingContext2D, r: number, seed: number) => {
      const steps = 24;
      const p1 = (seed % 7) * 0.9;
      const p2 = ((seed * 3) % 11) * 0.6;
      const pts: Array<{ x: number; y: number }> = [];
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const wobble =
          1 +
          Math.sin(a * 3 + p1) * 0.026 +
          Math.cos(a * 5 + p2) * 0.019 +
          Math.sin(a * 8 + seed) * 0.011;
        pts.push({ x: Math.cos(a) * r * wobble, y: Math.sin(a) * r * wobble });
      }
      ctx2d.beginPath();
      const last = pts[steps - 1];
      const first = pts[0];
      ctx2d.moveTo((last.x + first.x) * 0.5, (last.y + first.y) * 0.5);
      for (let i = 0; i < steps; i++) {
        const curr = pts[i];
        const next = pts[(i + 1) % steps];
        ctx2d.quadraticCurveTo(curr.x, curr.y, (curr.x + next.x) * 0.5, (curr.y + next.y) * 0.5);
      }
      ctx2d.closePath();
    };

    const drawSnowball = (ball: Snowball) => {
      const groundTopY = height - getGroundHeightAt(ball.x);
      const distAboveGround = groundTopY - (ball.y + ball.r * 0.55);

      // Soft ambient contact shadow beneath snowball when near or resting on ground
      if (distAboveGround < 68 && distAboveGround > -30) {
        const proximity = Math.max(0, 1 - Math.max(0, distAboveGround) / 68);
        ctx.save();
        ctx.fillStyle = isDark
          ? `rgba(15,23,42,${0.44 * proximity})`
          : `rgba(100,116,139,${0.22 * proximity})`;
        ctx.beginPath();
        ctx.ellipse(
          ball.x + 1.5,
          Math.min(height - 2, groundTopY + 1.5),
          ball.r * (0.76 + proximity * 0.28),
          Math.max(2.2, ball.r * 0.22 * proximity),
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();
        ctx.restore();
      }

      ctx.save();
      ctx.translate(ball.x, ball.y);

      // Subtle tactile hand-packed squash when resting gently on the snowbank
      if (ball.resting) ctx.scale(1.04, 0.95);

      // Soft powdery outer halo (matte snow scatters light softly — zero glossy glass rim!)
      const haloGrad = ctx.createRadialGradient(0, 0, ball.r * 0.72, 0, 0, ball.r * 1.16);
      if (isDark) {
        haloGrad.addColorStop(0, 'rgba(241,245,249,0.22)');
        haloGrad.addColorStop(1, 'rgba(241,245,249,0)');
      } else {
        haloGrad.addColorStop(0, 'rgba(203,213,225,0.28)');
        haloGrad.addColorStop(1, 'rgba(203,213,225,0)');
      }
      ctx.fillStyle = haloGrad;
      ctx.beginPath();
      ctx.arc(0, 0, ball.r * 1.16, 0, Math.PI * 2);
      ctx.fill();

      // Rotate organic hand-packed contour and snow texture together
      ctx.save();
      ctx.rotate(ball.rot);
      traceOrganicSnowball(ctx, ball.r, ball.seed);
      ctx.save();
      ctx.clip();

      // Broad, matte diffuse snow sphere shading (unrotated light direction from top-left)
      ctx.rotate(-ball.rot);
      const grad = ctx.createRadialGradient(
        -ball.r * 0.28,
        -ball.r * 0.34,
        ball.r * 0.14,
        0,
        0,
        ball.r * 1.06,
      );
      if (isDark) {
        grad.addColorStop(0, '#FFFFFF');
        grad.addColorStop(0.56, '#EDF2F7');
        grad.addColorStop(0.84, '#CBD5E1');
        grad.addColorStop(1, '#94A3B8');
      } else {
        grad.addColorStop(0, '#FFFFFF');
        grad.addColorStop(0.54, '#F8FAFC');
        grad.addColorStop(0.82, '#E2E8F0');
        grad.addColorStop(1, '#CBD5E1');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(-ball.r * 1.25, -ball.r * 1.25, ball.r * 2.5, ball.r * 2.5);

      // Subtle powdery snow clumps & soft crystalline glints (rotates with ball!)
      ctx.rotate(ball.rot);
      for (const g of ball.grains) {
        const gx = Math.cos(g.a) * ball.r * g.d;
        const gy = Math.sin(g.a) * ball.r * g.d;
        const rx = Math.max(0.9, ball.r * g.s * 1.45);
        const ry = Math.max(0.7, ball.r * g.s * 0.95);
        ctx.save();
        ctx.translate(gx, gy);
        ctx.rotate(g.a);
        ctx.fillStyle =
          g.d > 0.5
            ? isDark
              ? `rgba(148,163,184,${g.alpha * 0.55})`
              : `rgba(148,163,184,${g.alpha * 0.52})`
            : `rgba(255,255,255,${Math.min(0.9, g.alpha * 1.65)})`;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      // Whisper-soft outer matte contour so light-mode snowballs read crisply on white
      traceOrganicSnowball(ctx, ball.r, ball.seed);
      ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.34)' : 'rgba(148,163,184,0.38)';
      ctx.lineWidth = 0.75;
      ctx.stroke();

      ctx.restore();
      ctx.restore();
    };

    let time = 0;
    let frameNum = 0;
    const frame = (ts: number) => {
      rafId = window.requestAnimationFrame(frame);
      if (!running) return;
      time += 0.016;
      frameNum++;

      // Smooth organic global winter breeze gusts
      const globalWind = isSnow
        ? Math.sin(time * 0.22) * 0.56 + Math.sin(time * 0.58) * 0.26
        : 0;

      // Decay pointer velocity smoothly
      pointer.vx *= 0.88;
      pointer.vy *= 0.88;
      if (pointer.active && ts - pointer.lastMoveTs > 1200) pointer.active = false;

      ctx.clearRect(0, 0, width, height);

      // Subtle minimalist crescent watermark for crescent_stars events
      if (effect === 'crescent_stars') {
        const cx = width - (isCompact ? 48 : 96);
        const cy = isCompact ? 88 : 108;
        const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, isCompact ? 68 : 104);
        grad.addColorStop(0, isDark ? `rgba(${c1},0.16)` : `rgba(${c1},0.12)`);
        grad.addColorStop(1, `rgba(${c1},0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, isCompact ? 68 : 104, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.translate(cx, cy);
        ctx.beginPath();
        ctx.arc(0, 0, isCompact ? 15 : 20, 0, Math.PI * 2);
        ctx.fillStyle = isDark ? `rgba(253,230,138,0.62)` : `rgba(${c1},0.48)`;
        ctx.fill();
        ctx.globalCompositeOperation = 'destination-out';
        ctx.beginPath();
        ctx.arc(isCompact ? 6 : 8, isCompact ? -4 : -5, isCompact ? 13 : 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Relax piled ground snow smoothly every other frame
      if (isSnow && frameNum % 2 === 0) {
        relaxGroundSnow();
      }

      // Update & draw ambient atmospheric particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.phase += p.speed;
        p.rot += p.vrot;

        if (pointer.active && !p.isDrip) {
          const dx = p.x - pointer.x;
          const dy = p.y - pointer.y;
          const distSq = dx * dx + dy * dy;
          const radius = 74;
          if (distSq < radius * radius && distSq > 1) {
            const dist = Math.sqrt(distSq);
            const force = (1 - dist / radius) * 0.56 * (0.42 + p.depth * 0.58);
            p.x += (dx / dist) * force + pointer.vx * 0.045 * (1 - dist / radius);
            p.y += (dy / dist) * force * 0.5;
          }
        }

        const prevY = p.y;

        if (p.isDrip) {
          p.vy += 0.24;
          p.y += p.vy;
          if (p.y > height + 16) {
            particles.splice(i, 1);
            continue;
          }
          ctx.fillStyle = `rgba(${p.color},${p.alpha})`;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, 1.15, 2.8, 0, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }

        if (effect === 'rain') {
          p.x += p.vx;
          p.y += p.vy;
        } else if (effect === 'snowfall') {
          const sway = Math.sin(time * (0.9 + p.depth * 0.65) + p.phase) * (0.24 + p.depth * 0.44);
          p.x += p.vx + globalWind * (0.35 + p.depth * 0.72) + sway;
          p.y += p.vy;
        } else if (effect === 'petals' || effect === 'blossoms' || effect === 'leaves') {
          p.x += p.vx + Math.sin(time * 1.25 + p.phase) * 0.46;
          p.y += p.vy;
        } else if (isRising) {
          p.x += Math.sin(time * 0.85 + p.phase) * 0.32;
          p.y += p.vy;
        } else if (effect === 'fireflies') {
          p.x += p.vx + Math.sin(time * 0.72 + p.phase) * 0.34;
          p.y += p.vy + Math.cos(time * 0.64 + p.phase) * 0.26;
        } else {
          p.x += p.vx + Math.sin(time * 0.9 + p.phase) * 0.2;
          p.y += p.vy;
        }

        // Physical landing onto UI ledge top edges
        let landed = false;
        if (!isRising && effect !== 'fireflies' && p.y > 54) {
          for (const ledge of ledges.values()) {
            if (p.x >= ledge.x && p.x <= ledge.x + ledge.w) {
              if (prevY <= ledge.y + 3 && p.y >= ledge.y - 1) {
                const chance =
                  effect === 'snowfall' ? 0.42 : effect === 'rain' ? 0.24 : 0.42;
                if (Math.random() < chance) {
                  depositOnLedge(
                    ledge,
                    p.x,
                    effect === 'snowfall' ? 0.55 + p.depth * 0.62 : effect === 'rain' ? 0.55 : 0.75,
                  );
                  landed = true;
                  break;
                }
              }
            }
          }
        } else if (isRising && Math.random() < 0.004) {
          for (const ledge of ledges.values()) {
            if (p.x >= ledge.x && p.x <= ledge.x + ledge.w && Math.abs(p.y - ledge.y) < 8) {
              depositOnLedge(ledge, p.x, 0.42);
              break;
            }
          }
        }

        // Landing on the real full-width bottom ground snowbank!
        if (!landed && isSnow && p.x >= 0 && p.x <= width) {
          const groundTopY = height - getGroundHeightAt(p.x);
          if (p.y >= groundTopY - 1) {
            depositOnGround(p.x, 0.16 + p.depth * 0.32, 12 + p.depth * 10);
            landed = true;
          }
        }

        // Wrap horizontally on wind drift so flakes never bunch at the ceiling
        if (!landed && effect !== 'fireflies' && (p.x < -48 || p.x > width + 48)) {
          p.x = p.x < -48 ? width + 36 : -36;
        }

        if (landed || p.y > height + 24 || p.y < -34) {
          if (effect === 'fireflies') {
            if (p.x < -12) p.x = width + 12;
            if (p.x > width + 12) p.x = -12;
            if (p.y < -12) p.y = height + 12;
            if (p.y > height + 12) p.y = -12;
          } else {
            particles[i] = spawnParticle(false);
            continue;
          }
        }

        // Draw realistic sprites / particles
        if (effect === 'snowfall' && snowSprites) {
          ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha));
          if (p.depth > 0.88 && p.r > 3.6) {
            // Soft out-of-focus foreground bokeh puff
            const sz = p.r * 5.2;
            ctx.drawImage(snowSprites.bokeh, p.x - sz * 0.5, p.y - sz * 0.5, sz, sz);
          } else if (p.depth > 0.58 && (i % 8 === 0)) {
            // Delicate tumbling 6-point dendritic snow crystal
            const sz = p.r * 3.8;
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.drawImage(snowSprites.crystal, -sz * 0.5, -sz * 0.5, sz, sz);
            ctx.restore();
          } else {
            const sz = p.r * 3.4;
            ctx.drawImage(snowSprites.soft, p.x - sz * 0.5, p.y - sz * 0.5, sz, sz);
          }
          ctx.globalAlpha = 1;
        } else if (effect === 'rain') {
          ctx.strokeStyle = `rgba(${p.color},${p.alpha})`;
          ctx.lineWidth = 0.65 + p.depth * 0.5;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 1.45, p.y - p.length);
          ctx.stroke();
        } else if (effect === 'petals' || effect === 'blossoms' || effect === 'leaves') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.scale(1, 0.45 + Math.abs(Math.sin(p.phase)) * 0.55);
          ctx.fillStyle = `rgba(${p.color},${p.alpha})`;
          ctx.beginPath();
          if (effect === 'leaves') {
            ctx.moveTo(0, -p.r * 1.25);
            ctx.quadraticCurveTo(p.r * 0.85, -p.r * 0.1, 0, p.r * 1.25);
            ctx.quadraticCurveTo(-p.r * 0.85, -p.r * 0.1, 0, -p.r * 1.25);
          } else {
            ctx.ellipse(0, 0, p.r, p.r * 0.58, 0, 0, Math.PI * 2);
          }
          ctx.fill();
          ctx.restore();
        } else if (isRising) {
          const pulse = 0.72 + Math.sin(time * 2.8 + p.phase) * 0.28;
          const haloR = p.r * 3.1;
          const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, haloR);
          g.addColorStop(0, `rgba(255,248,214,${p.alpha * pulse})`);
          g.addColorStop(0.4, `rgba(${p.color},${p.alpha * 0.45 * pulse})`);
          g.addColorStop(1, `rgba(${p.color},0)`);
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(p.x, p.y, haloR, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const twinkle = 0.4 + Math.abs(Math.sin(time * 1.85 + p.phase)) * 0.6;
          if (p.isGlint) {
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.fillStyle = `rgba(${p.color},${p.alpha * twinkle})`;
            drawMicroStar(ctx, p.r * 1.55);
            ctx.restore();
          } else {
            const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 2.4);
            g.addColorStop(0, `rgba(${p.color},${p.alpha * twinkle})`);
            g.addColorStop(1, `rgba(${p.color},0)`);
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r * 2.4, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Render organic surface drifts on top of UI ledges
      ledges.forEach((ledge) => drawLedgeAccumulation(ledge, time));

      // Render real bottom ground snowbank
      if (isSnow) {
        drawGroundSnowbank(time);
      }

      // Update & draw interactive snowballs (flying, bouncing, resting, colliding!)
      if (isSnow) {
        for (let i = snowballs.length - 1; i >= 0; i--) {
          const b = snowballs[i];
          if (!b.held && !b.resting) {
            const prevY = b.y;
            b.vx *= 0.994;
            b.vy = b.vy * 0.994 + 0.38;
            b.x += b.vx;
            b.y += b.vy;
            b.rot += b.vrot;

            // Delicate air powder trail behind fast thrown snowballs
            const spd = Math.hypot(b.vx, b.vy);
            if (spd > 5 && snowSplats.length < 220 && Math.random() < 0.65) {
              snowSplats.push({
                x: b.x + (Math.random() - 0.5) * b.r * 0.7,
                y: b.y + (Math.random() - 0.5) * b.r * 0.7,
                r: 2.2 + Math.random() * 3.8,
                alpha: 0.42,
                vx: -b.vx * 0.08,
                vy: -0.25,
                life: 0,
                maxLife: 18 + Math.random() * 14,
              });
            }

            // Side viewport wall bounce
            if (b.x - b.r < 0) {
              b.x = b.r;
              b.vx = Math.abs(b.vx) * 0.52;
              spawnSnowPowder(b.r * 0.5, b.y, 7, 0.7, 0.6, Math.abs(b.vx) * 0.2, 0);
            } else if (b.x + b.r > width) {
              b.x = width - b.r;
              b.vx = -Math.abs(b.vx) * 0.52;
              spawnSnowPowder(width - b.r * 0.5, b.y, 7, 0.7, 0.6, -Math.abs(b.vx) * 0.2, 0);
            }

            // Collide with UI ledges when falling onto them
            let destroyed = false;
            if (b.vy > 1.5) {
              for (const ledge of ledges.values()) {
                if (
                  b.x >= ledge.x &&
                  b.x <= ledge.x + ledge.w &&
                  prevY + b.r <= ledge.y + 8 &&
                  b.y + b.r >= ledge.y
                ) {
                  splatSnowball(b, b.x, ledge.y, ledge);
                  snowballs.splice(i, 1);
                  destroyed = true;
                  break;
                }
              }
            }
            if (destroyed) continue;

            // Collide with another snowball!
            for (let j = i - 1; j >= 0; j--) {
              const other = snowballs[j];
              if (other.held) continue;
              const dx = b.x - other.x;
              const dy = b.y - other.y;
              const minD = b.r + other.r;
              if (dx * dx + dy * dy < minD * minD) {
                const mx = (b.x + other.x) * 0.5;
                const my = (b.y + other.y) * 0.5;
                splatSnowball(b, mx, my);
                splatSnowball(other, mx, my);
                snowballs.splice(i, 1);
                snowballs.splice(j, 1);
                i = Math.min(i - 1, snowballs.length);
                destroyed = true;
                break;
              }
            }
            if (destroyed) continue;

            // Bottom ground snowbank impact
            const groundTopY = height - getGroundHeightAt(b.x);
            if (b.y + b.r * 0.72 >= groundTopY) {
              if (b.vy > 5.8 || spd > 8.5) {
                splatSnowball(b, b.x, groundTopY - 2);
                snowballs.splice(i, 1);
                continue;
              } else {
                // Soft landing / gentle roll to rest on the snowbank
                b.y = groundTopY - b.r * 0.68;
                b.vy = -b.vy * 0.24;
                b.vx *= 0.64;
                b.vrot = b.vx * 0.04;
                if (Math.hypot(b.vx, b.vy) < 1.35) {
                  b.vx = 0;
                  b.vy = 0;
                  b.vrot = 0;
                  b.resting = true;
                }
                spawnSnowPowder(b.x, groundTopY - 2, 6, 0.55, 0.9);
              }
            }
          } else if (b.resting) {
            // Keep resting snowball nestled cleanly atop the live snowbank heightmap
            const groundTopY = height - getGroundHeightAt(b.x);
            b.y += (groundTopY - b.r * 0.66 - b.y) * 0.25;
          }

          drawSnowball(b);
        }

        // Update & draw soft matte snow powder bursts & splats
        for (let i = snowSplats.length - 1; i >= 0; i--) {
          const sp = snowSplats[i];
          sp.life++;
          if (sp.life >= sp.maxLife) {
            snowSplats.splice(i, 1);
            continue;
          }
          sp.vx *= 0.94;
          sp.vy = sp.vy * 0.94 + (sp.isCrystal ? 0.19 : 0.11);
          sp.x += sp.vx;
          sp.y += sp.vy;
          const fade = 1 - sp.life / sp.maxLife;
          const a = sp.alpha * fade * fade;
          if (sp.isCrystal) {
            ctx.fillStyle = isDark ? `rgba(255,255,255,${a})` : `rgba(148,163,184,${a})`;
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
            ctx.fill();
          } else if (snowSprites) {
            ctx.globalAlpha = Math.max(0, Math.min(1, a));
            const sz = sp.r * 2.6;
            ctx.drawImage(snowSprites.puff, sp.x - sz * 0.5, sp.y - sz * 0.5, sz, sz);
            ctx.globalAlpha = 1;
          }
        }
      }

      // Gentle occasional distant rockets for fireworks events
      if (effect === 'fireworks') {
        if (ts - lastFireworkMs > (isCompact ? 3400 : 2800) + Math.random() * 1400) {
          launchRocket();
          lastFireworkMs = ts;
        }
        for (let i = rockets.length - 1; i >= 0; i--) {
          const r = rockets[i];
          r.trail.push({ x: r.x, y: r.y });
          if (r.trail.length > 8) r.trail.shift();
          r.y += r.vy;
          r.vy += 0.042;
          ctx.strokeStyle = `rgba(${r.color},${isDark ? 0.36 : 0.28})`;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          r.trail.forEach((pt, idx) => {
            if (idx === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          ctx.stroke();
          if (r.y <= r.targetY || r.vy >= -0.6) {
            spawnBurst(r.x, r.y, event.burstStyle, 0.72, false);
            rockets.splice(i, 1);
          }
        }
      }

      // Update & draw subtle click/burst ripple rings
      for (let i = rings.length - 1; i >= 0; i--) {
        const rg = rings[i];
        rg.r += (rg.maxR - rg.r) * 0.08 + 0.9;
        rg.alpha -= 0.018;
        if (rg.alpha <= 0.01 || rg.r >= rg.maxR) {
          rings.splice(i, 1);
          continue;
        }
        ctx.strokeStyle = `rgba(${rg.color},${rg.alpha})`;
        ctx.lineWidth = rg.lineWidth;
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Update & draw brushed/popped burst particles (non-snow events)
      for (let i = pieces.length - 1; i >= 0; i--) {
        const b = pieces[i];
        b.vx *= b.drag;
        b.vy = b.vy * b.drag + b.gravity;
        b.x += b.vx;
        b.y += b.vy;
        b.rot += b.vrot;
        b.twinkle += 0.24;
        b.alpha -= b.decay;
        if (b.alpha <= 0.015) {
          pieces.splice(i, 1);
          continue;
        }
        const a = Math.min(1, b.alpha * (0.76 + Math.sin(b.twinkle) * 0.24));
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.rot);
        if (b.kind === 'petal') {
          ctx.fillStyle = `rgba(${b.color},${a})`;
          ctx.beginPath();
          ctx.ellipse(0, 0, b.r, b.r * 0.56, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (b.kind === 'leaf') {
          ctx.fillStyle = `rgba(${b.color},${a})`;
          ctx.beginPath();
          ctx.moveTo(0, -b.r * 1.2);
          ctx.quadraticCurveTo(b.r * 0.85, 0, 0, b.r * 1.2);
          ctx.quadraticCurveTo(-b.r * 0.85, 0, 0, -b.r * 1.2);
          ctx.fill();
        } else if (b.kind === 'star') {
          ctx.fillStyle = `rgba(${b.color},${a})`;
          drawMicroStar(ctx, b.r * 1.3);
        } else if (b.kind === 'droplet') {
          ctx.fillStyle = `rgba(${b.color},${a * 0.8})`;
          ctx.beginPath();
          ctx.ellipse(0, 0, b.r * 0.65, b.r * 1.2, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(${b.color},${a})`;
          ctx.beginPath();
          ctx.arc(0, 0, b.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearInterval(scanTimer);
      ro.disconnect();
      roSnowAware.disconnect();
      setGrabCursor('');
      parent.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', releaseSnowball);
      window.removeEventListener('pointercancel', releaseSnowball);
      window.removeEventListener(BURST_EVENT_NAME, onBurstEvent);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [event, enabled, isDark]);

  if (!enabled) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="absolute inset-0 z-[14] pointer-events-none select-none"
    />
  );
}

/* ============================================================================
   Collision-Free, Viewport-Clamped Falling Stylish Event Typography
   - Scoped strictly inside the main workspace pane (NEVER clips behind sidebar!)
   - Exactly ONE phrase per non-overlapping lane at a time (zero text overlap!)
   - Centered inside generous safe margins so NO letter is ever cut off on edges!
   - Smooth float + instant pixel-accurate click-to-burst firework explosion!
   ============================================================================ */

const LUXURY_FONT_STYLES = [
  {
    fontFamily: "'Great Vibes', cursive",
    sizeClass: 'text-[20px] sm:text-[24px]',
    weight: 400,
    tracking: 'tracking-wide',
  },
  {
    fontFamily: "'Cinzel', serif",
    sizeClass: 'text-[11px] sm:text-[12px]',
    weight: 500,
    tracking: 'tracking-[0.22em] uppercase',
  },
  {
    fontFamily: "'Playfair Display', serif",
    sizeClass: 'text-[14px] sm:text-[16px] italic',
    weight: 500,
    tracking: 'tracking-tight',
  },
  {
    fontFamily: "'Space Grotesk', sans-serif",
    sizeClass: 'text-[11px] sm:text-[12.5px]',
    weight: 600,
    tracking: 'tracking-[0.16em] uppercase',
  },
];

interface LaneSlot {
  laneId: number;
  phraseIdx: number;
  fontIdx: number;
  colorIdx: number;
  generation: number;
  durationSec: number;
  swayPx: number;
  tiltDeg: number;
  hidden: boolean;
}

export function FallingEventPhrases({
  event,
  phrases,
  enabled,
  dimmed,
  isDark,
}: {
  event: SeasonalEvent;
  phrases: string[];
  enabled: boolean;
  dimmed: boolean;
  isDark: boolean;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 1024, h: 720 });
  const timersRef = useRef<Record<number, number>>({});

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const nw = el.clientWidth || 1024;
      const nh = el.clientHeight || 720;
      setSize((prev) => (prev.w === nw && prev.h === nh ? prev : { w: nw, h: nh }));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [enabled, dimmed]);

  const laneConfigs = useMemo(() => {
    const w = size.w;
    if (w >= 1260) {
      return [
        { laneId: 0, centerPx: Math.round(w * 0.085), maxWidthPx: Math.max(130, Math.min(185, Math.round(w * 0.14))), startDelayMs: 0 },
        { laneId: 1, centerPx: Math.round(w * 0.915), maxWidthPx: Math.max(130, Math.min(185, Math.round(w * 0.14))), startDelayMs: 4200 },
      ];
    }
    if (w >= 960) {
      return [
        { laneId: 0, centerPx: Math.round(w * 0.09), maxWidthPx: 145, startDelayMs: 0 },
        { laneId: 1, centerPx: Math.round(w * 0.91), maxWidthPx: 145, startDelayMs: 4200 },
      ];
    }
    return [];
  }, [size.w]);

  const [slots, setSlots] = useState<LaneSlot[]>([]);

  const makeSlot = useCallback(
    (laneId: number, step: number): LaneSlot => {
      const phraseLen = Math.max(1, phrases.length);
      return {
        laneId,
        phraseIdx: (laneId * 2 + step) % phraseLen,
        fontIdx: (laneId + step) % LUXURY_FONT_STYLES.length,
        colorIdx: (laneId * 3 + step) % Math.max(1, event.burstPalette.length),
        generation: step,
        durationSec: 18 + ((laneId * 2.1 + step * 1.7) % 5),
        swayPx: (laneId % 2 === 0 ? 1 : -1) * (8 + ((step * 3) % 6)),
        tiltDeg: (laneId % 2 === 0 ? -1 : 1) * (1 + (step % 2)),
        hidden: false,
      };
    },
    [event.burstPalette.length, phrases.length],
  );

  // Reset lanes cleanly when event changes or lane count changes
  useEffect(() => {
    Object.values(timersRef.current).forEach((t) => window.clearTimeout(t));
    timersRef.current = {};

    if (!enabled || dimmed || phrases.length === 0) {
      setSlots((prev) => (prev.length === 0 ? prev : []));
      return;
    }

    const initial: LaneSlot[] = laneConfigs.map((cfg, idx) => ({
      ...makeSlot(cfg.laneId, 0),
      hidden: cfg.startDelayMs > 0,
    }));
    setSlots(initial);

    laneConfigs.forEach((cfg) => {
      if (cfg.startDelayMs > 0) {
        timersRef.current[cfg.laneId] = window.setTimeout(() => {
          setSlots((prev) =>
            prev.map((s) => (s.laneId === cfg.laneId ? { ...s, hidden: false } : s)),
          );
        }, cfg.startDelayMs);
      }
    });

    return () => {
      Object.values(timersRef.current).forEach((t) => window.clearTimeout(t));
      timersRef.current = {};
    };
  }, [event.id, enabled, dimmed, phrases.length, laneConfigs, makeSlot]);

  const recycleLane = useCallback(
    (laneId: number, delayMs: number) => {
      if (timersRef.current[laneId]) window.clearTimeout(timersRef.current[laneId]);
      setSlots((prev) =>
        prev.map((s) => (s.laneId === laneId ? { ...s, hidden: true } : s)),
      );
      timersRef.current[laneId] = window.setTimeout(() => {
        setSlots((prev) =>
          prev.map((s) =>
            s.laneId === laneId ? makeSlot(laneId, s.generation + 1) : s,
          ),
        );
      }, delayMs);
    },
    [makeSlot],
  );

  const handlePop = (e: React.MouseEvent<HTMLButtonElement>, slot: LaneSlot) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    dispatchBurst({
      clientX: rect.left + rect.width / 2,
      clientY: rect.top + rect.height / 2,
      style: event.burstStyle,
      intensity: 1.22,
    });
    // Calm breathing room before a fresh stylish phrase enters this lane
    recycleLane(slot.laneId, 1100);
  };

  if (!enabled || dimmed || phrases.length === 0) return null;

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 z-[8] pointer-events-none overflow-hidden select-none"
      aria-hidden="false"
    >
      <style>{`
        @keyframes clavion-elegant-drift {
          0% {
            transform: translate3d(-50%, -64px, 0) rotate(var(--tilt, 0deg));
            opacity: 0;
          }
          10% {
            opacity: var(--max-op, 0.65);
          }
          50% {
            transform: translate3d(calc(-50% + var(--sway, 10px)), calc(var(--travel, 700px) * 0.5), 0) rotate(calc(var(--tilt, 0deg) * -0.6));
            opacity: var(--max-op, 0.65);
          }
          86% {
            opacity: var(--max-op, 0.65);
          }
          100% {
            transform: translate3d(-50%, var(--travel, 700px), 0) rotate(var(--tilt, 0deg));
            opacity: 0;
          }
        }
        .clavion-elegant-phrase {
          animation-name: clavion-elegant-drift;
          animation-timing-function: linear;
          animation-fill-mode: forwards;
          will-change: transform, opacity;
        }
        .clavion-elegant-phrase:hover {
          animation-play-state: paused;
        }
        @media (prefers-reduced-motion: reduce) {
          .clavion-elegant-phrase {
            display: none !important;
          }
        }
      `}</style>

      {slots.map((slot) => {
        if (slot.hidden) return null;
        const cfg = laneConfigs.find((c) => c.laneId === slot.laneId);
        if (!cfg) return null;

        const text = phrases[slot.phraseIdx % phrases.length];
        const fontStyle = LUXURY_FONT_STYLES[slot.fontIdx];
        const rawHex = event.burstPalette[slot.colorIdx % event.burstPalette.length] || event.accent;
        const textColor = getReadablePhraseColor(rawHex, event.accent, isDark);

        // Travel safely from top below header to bottom edge of workspace
        const travelPx = Math.max(420, size.h + 40);

        return (
          <button
            key={`${event.id}-${slot.laneId}-${slot.generation}`}
            type="button"
            onClick={(e) => handlePop(e, slot)}
            onAnimationEnd={() => recycleLane(slot.laneId, 900)}
            title={`Click to burst "${text}"`}
            aria-label={`Burst ${text}`}
            style={{
              left: `${cfg.centerPx}px`,
              top: '56px',
              maxWidth: `${cfg.maxWidthPx}px`,
              animationDuration: `${slot.durationSec}s`,
              fontFamily: fontStyle.fontFamily,
              fontWeight: fontStyle.weight,
              color: textColor,
              textShadow: isDark
                ? '0 1px 6px rgba(0,0,0,0.28)'
                : '0 1px 0 rgba(255,255,255,0.72)',
              ['--sway' as string]: `${slot.swayPx}px`,
              ['--tilt' as string]: `${slot.tiltDeg}deg`,
              ['--travel' as string]: `${travelPx}px`,
              ['--max-op' as string]: isDark ? '0.44' : '0.38',
            }}
            className={`clavion-elegant-phrase absolute pointer-events-auto cursor-pointer text-center leading-tight px-2.5 py-1 rounded-2xl transition-[opacity,transform] duration-200 hover:opacity-95 active:scale-95 focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] ${fontStyle.sizeClass} ${fontStyle.tracking}`}
          >
            {text}
          </button>
        );
      })}
    </div>
  );
}

/* ============================================================================
   Top-Right Corner Control Pill (Instant Cut / Dismiss 'X' & 12-Month Hub)
   ============================================================================ */

interface SeasonalCornerControlProps {
  activeEvent: SeasonalEvent;
  autoEvent: SeasonalEvent;
  title: string;
  disabled: boolean;
  isPreviewing: boolean;
  calendarOpen: boolean;
  onToggleCalendar: () => void;
  onCloseCalendar: () => void;
  onDisable: () => void;
  onEnable: () => void;
  onSelectPreview: (id: string | null) => void;
  onSendWishInChat: (wishPrompt: string) => void;
  onToast?: (msg: string) => void;
}

export function SeasonalCornerControl({
  activeEvent,
  autoEvent,
  title,
  disabled,
  isPreviewing,
  calendarOpen,
  onToggleCalendar,
  onCloseCalendar,
  onDisable,
  onEnable,
  onSelectPreview,
  onSendWishInChat,
  onToast,
}: SeasonalCornerControlProps) {
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const months = useMemo(() => getEventsByMonth(), []);

  useEffect(() => {
    if (!calendarOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        onCloseCalendar();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseCalendar();
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [calendarOpen, onCloseCalendar]);

  const handleCopyWish = (ev: SeasonalEvent) => {
    const formatted = `${formatSeasonalTitle(ev)} — ${ev.wish}`;
    void navigator.clipboard
      .writeText(formatted)
      .then(() => {
        setCopiedId(ev.id);
        onToast?.('Wish copied');
        window.setTimeout(() => setCopiedId((prev) => (prev === ev.id ? null : prev)), 1600);
      })
      .catch(() => undefined);
  };

  if (disabled) {
    return (
      <button
        type="button"
        onClick={onEnable}
        data-testid="seasonal-enable-btn"
        title="Show seasonal animations & 12-month events"
        aria-label="Enable seasonal effects"
        className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] opacity-65 hover:opacity-100 transition-all cursor-pointer shrink-0"
      >
        <CalendarDays className="w-4 h-4" />
      </button>
    );
  }

  return (
    <div className="relative shrink-0" ref={popoverRef}>
      <div
        className="inline-flex items-center rounded-full border border-[var(--clavion-border)] bg-[var(--clavion-surface)]/85 backdrop-blur-md shadow-[0_1px_4px_rgba(0,0,0,0.06)] overflow-hidden"
        data-testid="seasonal-corner-pill"
      >
        <button
          type="button"
          onClick={onToggleCalendar}
          title={`${title} — Click to view all 12 months of events & wishes`}
          aria-expanded={calendarOpen}
          className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 h-8 text-[12px] font-medium text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
        >
          <span
            className="inline-flex items-center justify-center shrink-0"
            style={{ color: activeEvent.accent }}
          >
            <EffectIcon effect={activeEvent.effect} className="w-3.5 h-3.5" />
          </span>
          <span className="hidden md:inline max-w-[110px] truncate">{activeEvent.shortLabel}</span>
          {isPreviewing && (
            <span className="hidden md:inline w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
          )}
        </button>
        <button
          type="button"
          onClick={() => {
            onDisable();
            onToast?.('Seasonal effects turned off');
          }}
          data-testid="seasonal-dismiss-btn"
          title="Turn off seasonal effects"
          aria-label="Turn off seasonal effects"
          className="w-7 h-8 inline-flex items-center justify-center border-l border-[var(--clavion-border)] text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {calendarOpen && (
        <div
          role="dialog"
          aria-label="12-Month Events and Wishes"
          style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
          className="absolute right-0 mt-2 w-[320px] sm:w-[376px] max-h-[78vh] flex flex-col rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] z-50 overflow-hidden clavion-sheet-enter"
        >
          <div
            className="p-4 border-b border-[var(--clavion-border)] relative overflow-hidden"
            style={{
              background: `linear-gradient(135deg, ${activeEvent.accent}18 0%, ${activeEvent.accentSecondary}12 100%)`,
            }}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1 min-w-0">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-[var(--clavion-ink-muted)]">
                  <span style={{ color: activeEvent.accent }}>
                    <EffectIcon effect={activeEvent.effect} className="w-3.5 h-3.5" />
                  </span>
                  <span>
                    {isPreviewing ? 'Preview' : 'Active Today'} · {activeEvent.dateLabel}
                  </span>
                </div>
                <div className="text-[16px] font-semibold tracking-tight text-[var(--clavion-ink)] leading-snug">
                  {title}
                </div>
                <p className="text-[12px] text-[var(--clavion-ink-muted)] leading-relaxed">
                  {activeEvent.wish}
                </p>
              </div>
              <button
                type="button"
                onClick={onCloseCalendar}
                aria-label="Close events panel"
                className="w-7 h-7 rounded-full inline-flex items-center justify-center text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 mt-3">
              <button
                type="button"
                onClick={() => handleCopyWish(activeEvent)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface)] text-[11.5px] font-medium text-[var(--clavion-ink)] hover:border-[var(--clavion-accent)] transition-colors cursor-pointer"
              >
                {copiedId === activeEvent.id ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-500" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy wish</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  onCloseCalendar();
                  onSendWishInChat(
                    `Write a heartfelt, original ${title} wish message in stylish English suitable for friends, family, and social media.`,
                  );
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--clavion-ink)] text-[var(--clavion-bg)] text-[11.5px] font-medium hover:opacity-90 transition-opacity cursor-pointer"
              >
                <Send className="w-3 h-3" />
                <span>Craft custom wish</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  dispatchBurst({
                    rx: 0.5,
                    ry: 0.3,
                    style: activeEvent.burstStyle,
                    intensity: 1.28,
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--clavion-border)] text-[11.5px] font-medium text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
              >
                <Sparkles className="w-3 h-3" style={{ color: activeEvent.accent }} />
                <span>Pop</span>
              </button>
              {isPreviewing && (
                <button
                  type="button"
                  onClick={() => onSelectPreview(null)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--clavion-border)] text-[11.5px] font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Auto</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--clavion-ink-subtle)]">
                12-Month Calendar
              </span>
              <span className="text-[11px] text-[var(--clavion-ink-subtle)]">
                Tap falling text to burst
              </span>
            </div>

            {months.map((group) => (
              <div key={group.month} className="space-y-1">
                <div className="px-1.5 text-[11.5px] font-semibold text-[var(--clavion-ink-muted)]">
                  {group.label}
                </div>
                <div className="space-y-0.5">
                  {group.events.map((ev) => {
                    const selected = activeEvent.id === ev.id;
                    const isTodayAuto = autoEvent.id === ev.id;
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => {
                          onSelectPreview(ev.id === autoEvent.id ? null : ev.id);
                          window.setTimeout(() => {
                            dispatchBurst({
                              rx: 0.48,
                              ry: 0.32,
                              style: ev.burstStyle,
                              intensity: 1.08,
                            });
                          }, 80);
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-ink)]'
                            : 'hover:bg-[var(--clavion-surface-hover)] text-[var(--clavion-ink)]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border border-black/5 dark:border-white/10"
                            style={{
                              backgroundColor: `${ev.accent}18`,
                              color: ev.accent,
                            }}
                          >
                            <EffectIcon effect={ev.effect} className="w-3.5 h-3.5" />
                          </span>
                          <div className="min-w-0">
                            <div className="text-[12.5px] font-medium truncate leading-tight">
                              {formatSeasonalTitle(ev)}
                            </div>
                            <div className="text-[11px] text-[var(--clavion-ink-subtle)] truncate">
                              {ev.dateLabel}
                              {isTodayAuto ? ' · Today' : ''}
                            </div>
                          </div>
                        </div>
                        {selected && (
                          <Check className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)] shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="p-2.5 border-t border-[var(--clavion-border)] flex items-center justify-between bg-[var(--clavion-surface)]">
            <span className="text-[11px] text-[var(--clavion-ink-subtle)] pl-1">
              Updates automatically every day
            </span>
            <button
              type="button"
              onClick={() => {
                onDisable();
                onToast?.('Seasonal effects turned off');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-medium text-[var(--clavion-ink-muted)] hover:text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
            >
              <X className="w-3 h-3" />
              <span>Turn off</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
