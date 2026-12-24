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

const SEASONAL_PREFS_KEY = 'clavion_seasonal_prefs_v1';

interface SeasonalPrefs {
  disabled: boolean;
}

function loadSeasonalPrefs(): SeasonalPrefs {
  if (typeof window === 'undefined') return { disabled: false };
  try {
    const raw = window.localStorage.getItem(SEASONAL_PREFS_KEY);
    if (!raw) return { disabled: false };
    const parsed = JSON.parse(raw) as Partial<SeasonalPrefs>;
    return { disabled: parsed.disabled === true };
  } catch {
    return { disabled: false };
  }
}

function saveSeasonalPrefs(prefs: SeasonalPrefs) {
  try {
    window.localStorage.setItem(SEASONAL_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function useSeasonalController() {
  const [now, setNow] = useState<Date>(() => new Date());
  const [prefs, setPrefs] = useState<SeasonalPrefs>(() => loadSeasonalPrefs());
  const [previewEventId, setPreviewEventId] = useState<string | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);

  // Auto-update at midnight / month rollover every 60s and when tab regains focus
  useEffect(() => {
    const tick = () => setNow(new Date());
    const id = window.setInterval(tick, 60_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const autoEvent = useMemo(() => resolveActiveSeasonalEvent(now), [now]);
  const activeEvent = useMemo(() => {
    if (previewEventId) {
      return SEASONAL_EVENTS.find((ev) => ev.id === previewEventId) || autoEvent;
    }
    return autoEvent;
  }, [previewEventId, autoEvent]);

  const title = useMemo(() => formatSeasonalTitle(activeEvent, now), [activeEvent, now]);
  const fallingPhrases = useMemo(
    () => formatFallingPhrases(activeEvent, now),
    [activeEvent, now],
  );

  const disableEffects = useCallback(() => {
    setCalendarOpen(false);
    setPreviewEventId(null);
    const next: SeasonalPrefs = { disabled: true };
    setPrefs(next);
    saveSeasonalPrefs(next);
  }, []);

  const enableEffects = useCallback(() => {
    const next: SeasonalPrefs = { disabled: false };
    setPrefs(next);
    saveSeasonalPrefs(next);
  }, []);

  const selectPreviewEvent = useCallback((eventId: string | null) => {
    setPreviewEventId(eventId);
    setPrefs((prev) => {
      if (!prev.disabled) return prev;
      const next: SeasonalPrefs = { disabled: false };
      saveSeasonalPrefs(next);
      return next;
    });
  }, []);

  return {
    now,
    autoEvent,
    activeEvent,
    title,
    fallingPhrases,
    disabled: prefs.disabled,
    isPreviewing: Boolean(previewEventId),
    calendarOpen,
    setCalendarOpen,
    disableEffects,
    enableEffects,
    selectPreviewEvent,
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

/* ============================================================================
   Subtle Click Burst Sound Synthesizer (Zero external files, gentle volume)
   ============================================================================ */

let sharedAudioCtx: AudioContext | null = null;

function playBurstSound(style: SeasonalBurstStyle) {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedAudioCtx) sharedAudioCtx = new AudioCtx();
    const ctx = sharedAudioCtx;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const now = ctx.currentTime;

    if (
      style === 'frost_shatter' ||
      style === 'aurora_sparkle' ||
      style === 'crescent_starburst'
    ) {
      const freqs = style === 'frost_shatter' ? [1318, 1760, 2349] : [880, 1174, 1567];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now + idx * 0.02);
        osc.frequency.exponentialRampToValueAtTime(f * 1.12, now + 0.34 + idx * 0.03);
        gain.gain.setValueAtTime(0.001, now + idx * 0.02);
        gain.gain.linearRampToValueAtTime(0.048, now + idx * 0.02 + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.4 + idx * 0.04);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.02);
        osc.stop(now + 0.48 + idx * 0.04);
      });
      return;
    }

    if (style === 'rain_ripple') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(1040, now + 0.14);
      gain.gain.setValueAtTime(0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.26);
      return;
    }

    // Crisp filtered firework pop + warm subtle sub thump
    const bufferSize = Math.floor(ctx.sampleRate * 0.36);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const env = Math.pow(1 - i / bufferSize, 2.35);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(
      style === 'firework_grand' || style === 'crimson_emerald_salute' ? 680 : 1200,
      now,
    );
    filter.Q.setValueAtTime(0.85, now);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.11, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);

    const sub = ctx.createOscillator();
    const sGain = ctx.createGain();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(150, now);
    sub.frequency.exponentialRampToValueAtTime(42, now + 0.18);
    sGain.gain.setValueAtTime(0.085, now);
    sGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.2);
    sub.connect(sGain);
    sGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.22);
  } catch {
    // Audio silently skipped when unavailable
  }
}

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

    // Tasteful, serene particle densities (matches Claude's calm atmospheric snowfall!)
    const count =
      effect === 'snowfall'
        ? isCompact
          ? 56
          : 108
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

    // Pointer state for Claude-signature breeze wake & interactive snow/petal brushing
    const pointer = {
      x: -9999,
      y: -9999,
      vx: 0,
      vy: 0,
      active: false,
      lastMoveTs: 0,
    };

    const maxDepthForLedge = (isHeading: boolean) => {
      if (effect === 'snowfall') return isHeading ? 4.4 : 7.0;
      if (effect === 'rain') return 3.6;
      if (effect === 'blossoms' || effect === 'petals' || effect === 'leaves') {
        return isHeading ? 4.2 : 6.4;
      }
      return isHeading ? 3.2 : 4.2;
    };

    const seedLedge = (ledge: SurfaceLedge) => {
      // Gentle instant dusting so the effect looks alive within the very first frame!
      const len = ledge.bins.length;
      if (len < 3) return;
      const clusterCount = effect === 'rain' ? Math.max(2, Math.floor(len / 8)) : Math.max(1, Math.floor(len / 9));
      for (let c = 0; c < clusterCount; c++) {
        const center = Math.floor(Math.random() * len);
        const radius = effect === 'rain' ? 1.5 : 2 + Math.random() * (ledge.isHeading ? 3.5 : 5);
        const peak =
          effect === 'snowfall'
            ? 2.2 + Math.random() * (ledge.isHeading ? 2.8 : 4.2)
            : effect === 'rain'
              ? 1.6 + Math.random() * 1.9
              : 1.5 + Math.random() * 2.6;
        for (let i = Math.max(0, Math.floor(center - radius)); i <= Math.min(len - 1, Math.ceil(center + radius)); i++) {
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

      // Only accumulate on real physical card surfaces & composer — never across unboxed text links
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
        // Must sit visibly inside the canvas below header bar
        if (ly < 54 || ly > height - 24 || lx + r.width < 8 || lx > width - 8) return;

        // Avoid stacked/duplicate edges on the same horizontal line
        for (const s of seenRects) {
          const overlapX = Math.max(0, Math.min(lx + r.width, s.x + s.w) - Math.max(lx, s.x));
          const sameY = Math.abs(ly - s.y) < 18;
          if (sameY && overlapX > Math.min(r.width, s.w) * 0.45) return;
        }
        seenRects.push({ x: lx, y: ly, w: r.width, h: r.height });

        // Stable per-element key so identical cards/chips each keep their own independent drift
        const key = `${getElKey(el)}-${priority}`;
        const binWidth = effect === 'rain' ? 9 : 7;
        const pad = isHeading ? 4 : 10;
        const usableW = Math.max(28, r.width - pad * 2);
        const usableX = lx + pad;
        const binCount = Math.max(5, Math.min(96, Math.round(usableW / binWidth)));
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
          // Soft taper toward rounded corners so drifts never hang awkwardly past corners!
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
      const depth = Math.pow(Math.random(), 1.35); // More delicate distant specks, fewer foreground flakes (matches Claude!)
      const isGlint =
        (effect === 'sparkles' || effect === 'crescent_stars' || effect === 'fireworks') &&
        depth > 0.78;
      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : isRising ? height + 18 : -16,
        r:
          effect === 'snowfall'
            ? 0.68 + depth * 2.15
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
              : (Math.random() - 0.5) * 0.28,
        vy:
          effect === 'snowfall'
            ? 0.34 + depth * 0.92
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
              ? 0.28 + depth * 0.62
              : 0.3 + depth * 0.48
            : effect === 'rain'
              ? isDark
                ? 0.14 + depth * 0.22
                : 0.13 + depth * 0.19
              : isDark
                ? 0.3 + depth * 0.58
                : 0.32 + depth * 0.46,
        phase: Math.random() * Math.PI * 2,
        speed: 0.008 + Math.random() * 0.02,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.028,
        depth,
        color: pickPaletteColor(effect, isDark, c1, c2, burstRgbs),
        length: 10 + depth * 13,
        isGlint,
      };
    };

    for (let i = 0; i < count; i++) particles.push(spawnParticle(true));

    const depositOnLedge = (ledge: SurfaceLedge, px: number, amount: number) => {
      const idx = Math.floor((px - ledge.x) / ledge.binWidth);
      if (idx < 0 || idx >= ledge.bins.length) return;
      // Smooth Gaussian spread across adjacent bins so drifts stay silky & rounded!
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
          color:
            effect === 'snowfall'
              ? isDark
                ? '255,255,255'
                : '148,163,184'
              : pickPaletteColor(effect, isDark, c1, c2, burstRgbs),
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

    const onPointerMove = (e: PointerEvent) => {
      const nx = e.clientX - canvasRect.left;
      const ny = e.clientY - canvasRect.top;
      if (nx < 0 || ny < 0 || nx > width || ny > height) {
        pointer.active = false;
        return;
      }
      pointer.vx = pointer.active ? Math.max(-28, Math.min(28, nx - pointer.x)) : 0;
      pointer.vy = pointer.active ? Math.max(-28, Math.min(28, ny - pointer.y)) : 0;
      pointer.x = nx;
      pointer.y = ny;
      pointer.active = true;
      pointer.lastMoveTs = performance.now();

      // Tactile Claude brush: sweeping the cursor across piled snow/petals/beads scatters them!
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
          if (scattered && pieces.length < 220) {
            spawnBurst(nx, ledge.y - 2, event.burstStyle, 0.72, true);
          }
        });
      }
    };

    const onPointerLeave = () => {
      pointer.active = false;
    };

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[role="dialog"]') || target?.closest('header')) return;
      const nx = e.clientX - canvasRect.left;
      const ny = e.clientY - canvasRect.top;
      if (nx < 0 || ny < 0 || nx > width || ny > height) return;

      // Plant a soft puff on the nearest ledge top edge if clicking right on/near it, plus subtle burst!
      ledges.forEach((ledge) => {
        if (Math.abs(ny - ledge.y) < 34 && nx >= ledge.x && nx <= ledge.x + ledge.w) {
          depositOnLedge(ledge, nx, effect === 'snowfall' ? 3.8 : 2.6);
        }
      });
      spawnBurst(nx, ny, event.burstStyle, 0.65, false);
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
      playBurstSound(bStyle);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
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
        // Shimmering translucent glass water droplets perched delicately on top edges!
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

          // Occasionally detach a realistic dripping water bead!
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
        // Soft layered micro-petal / autumn-leaf clusters resting along UI edges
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
        // Signature Claude-style smooth matte powdery snow drift!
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
        const base = ledge.y + 0.5;
        ctx.moveTo(ledge.x, base);
        for (let i = 0; i < len; i++) {
          const px = ledge.x + (i + 0.5) * ledge.binWidth;
          const py = base - ledge.bins[i];
          if (i === 0) {
            ctx.lineTo(ledge.x, py + ledge.bins[0] * 0.55);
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

        // Subtle powdery gradient (crisp white crown + soft cool underside)
        const grad = ctx.createLinearGradient(0, base - 10, 0, base + 1);
        if (isDark) {
          grad.addColorStop(0, 'rgba(255,255,255,0.92)');
          grad.addColorStop(0.65, 'rgba(241,245,249,0.82)');
          grad.addColorStop(1, 'rgba(203,213,225,0.5)');
        } else {
          grad.addColorStop(0, 'rgba(255,255,255,0.96)');
          grad.addColorStop(0.62, 'rgba(241,245,249,0.9)');
          grad.addColorStop(1, 'rgba(148,163,184,0.42)');
        }
        ctx.fillStyle = grad;
        ctx.fill();

        // Delicate rim highlight so mounds look tangible on light themes too
        ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.42)' : 'rgba(148,163,184,0.34)';
        ctx.lineWidth = 0.7;
        ctx.stroke();
        ctx.restore();
        return;
      }

      // Luminous festive frost / starlight / ember dust rim (Eid, Diwali, New Year, Lanterns, Fireflies, Sparkles)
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

      // Delicate twinkling micro-beads perched along the rim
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

    let time = 0;
    const frame = (ts: number) => {
      rafId = window.requestAnimationFrame(frame);
      if (!running) return;
      time += 0.016;

      // Decay pointer velocity smoothly
      pointer.vx *= 0.88;
      pointer.vy *= 0.88;
      if (pointer.active && ts - pointer.lastMoveTs > 1200) pointer.active = false;

      ctx.clearRect(0, 0, width, height);

      // Subtle minimalist crescent watermark for crescent_stars events (Eid / Ramadan)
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

      // Update & draw ambient atmospheric particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.phase += p.speed;
        p.rot += p.vrot;

        // Soft cursor breeze wake (parts flakes gently around cursor just like real wind!)
        if (pointer.active && !p.isDrip) {
          const dx = p.x - pointer.x;
          const dy = p.y - pointer.y;
          const distSq = dx * dx + dy * dy;
          const radius = 64;
          if (distSq < radius * radius && distSq > 1) {
            const dist = Math.sqrt(distSq);
            const force = (1 - dist / radius) * 0.45 * (0.45 + p.depth * 0.55);
            p.x += (dx / dist) * force + pointer.vx * 0.03 * (1 - dist / radius);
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
          p.x += p.vx + Math.sin(time * 0.95 + p.phase) * (0.16 + p.depth * 0.34);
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

        // Physical collision / gentle landing onto UI ledge top edges!
        let landed = false;
        if (!isRising && effect !== 'fireflies' && p.y > 54) {
          for (const ledge of ledges.values()) {
            if (p.x >= ledge.x && p.x <= ledge.x + ledge.w) {
              if (prevY <= ledge.y + 2 && p.y >= ledge.y - 1) {
                const chance =
                  effect === 'snowfall' ? 0.58 : effect === 'rain' ? 0.24 : 0.42;
                if (Math.random() < chance) {
                  depositOnLedge(
                    ledge,
                    p.x,
                    effect === 'snowfall' ? 0.65 + p.depth * 0.55 : effect === 'rain' ? 0.55 : 0.75,
                  );
                  landed = true;
                  break;
                }
              }
            }
          }
        } else if (isRising && Math.random() < 0.004) {
          // Rising embers gently warm ledge tops as they pass
          for (const ledge of ledges.values()) {
            if (p.x >= ledge.x && p.x <= ledge.x + ledge.w && Math.abs(p.y - ledge.y) < 8) {
              depositOnLedge(ledge, p.x, 0.42);
              break;
            }
          }
        }

        if (landed || p.y > height + 20 || p.y < -30 || p.x < -28 || p.x > width + 28) {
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

        // Draw crisp, calm, Claude-level micro-particles!
        if (effect === 'snowfall') {
          if (p.depth > 0.78) {
            const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 1.45);
            g.addColorStop(0, `rgba(${p.color},${p.alpha})`);
            g.addColorStop(0.55, `rgba(${p.color},${p.alpha * 0.52})`);
            g.addColorStop(1, `rgba(${p.color},0)`);
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r * 1.45, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = `rgba(${p.color},${p.alpha})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fill();
          }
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

      // Render calm, refined surface drifts on top of UI ledges
      ledges.forEach((ledge) => drawLedgeAccumulation(ledge, time));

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

      // Update & draw brushed/popped burst particles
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
      parent.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('pointerdown', onPointerDown);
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
      setSize({ w: el.clientWidth || 1024, h: el.clientHeight || 720 });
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
      setSlots([]);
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
