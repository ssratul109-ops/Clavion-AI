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
   Container-Scoped Canvas2D Ambient Particle + Interactive Explosion Engine
   (Never clips behind the sidebar; responds instantaneously to sidebar resize)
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
}

interface FireworkRocket {
  x: number;
  y: number;
  vy: number;
  targetY: number;
  color: string;
  trail: Array<{ x: number; y: number }>;
}

type BurstPieceKind = 'spark' | 'star' | 'crystal' | 'petal' | 'leaf' | 'confetti';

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
  trail: Array<{ x: number; y: number }>;
}

interface ShockwaveRing {
  x: number;
  y: number;
  r: number;
  maxR: number;
  alpha: number;
  color: string;
  lineWidth: number;
}

interface FlashGlow {
  x: number;
  y: number;
  r: number;
  alpha: number;
  color: string;
}

function drawCrystalFlake(ctx: CanvasRenderingContext2D, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i;
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    const bx = Math.cos(a) * r * 0.6;
    const by = Math.sin(a) * r * 0.6;
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(a + 0.58) * r * 0.32, by + Math.sin(a + 0.58) * r * 0.32);
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(a - 0.58) * r * 0.32, by + Math.sin(a - 0.58) * r * 0.32);
  }
  ctx.stroke();
}

function drawFourPointStar(ctx: CanvasRenderingContext2D, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : r * 0.32;
    const a = (Math.PI / 4) * i;
    if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fill();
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

    const resize = () => {
      width = Math.max(1, parent.clientWidth);
      height = Math.max(1, parent.clientHeight);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(parent);

    const effect = event.effect;
    const c1 = hexToRgb(event.accent);
    const c2 = hexToRgb(event.accentSecondary);
    const burstRgbs = event.burstPalette.map(hexToRgb);

    const isCompact = width < 640;
    const count =
      effect === 'snowfall'
        ? isCompact
          ? 48
          : 92
        : effect === 'rain'
          ? isCompact
            ? 52
            : 100
          : effect === 'fireworks'
            ? isCompact
              ? 26
              : 44
            : effect === 'petals' || effect === 'blossoms' || effect === 'leaves'
              ? isCompact
                ? 22
                : 34
              : effect === 'lanterns' || effect === 'diyas'
                ? isCompact
                  ? 14
                  : 24
                : isCompact
                  ? 22
                  : 40;

    const particles: Particle[] = [];
    const rockets: FireworkRocket[] = [];
    const pieces: BurstPiece[] = [];
    const rings: ShockwaveRing[] = [];
    const flashes: FlashGlow[] = [];

    const spawnParticle = (randomY = true): Particle => {
      const depth = Math.random();
      const baseColor =
        effect === 'snowfall'
          ? isDark
            ? Math.random() > 0.25
              ? '255,255,255'
              : '186,230,253'
            : Math.random() > 0.35
              ? '116,166,216'
              : '56,128,198'
          : effect === 'blossoms'
            ? Math.random() > 0.35
              ? '244,114,182'
              : '251,207,232'
            : effect === 'petals'
              ? Math.random() > 0.5
                ? c1
                : c2
              : effect === 'leaves'
                ? Math.random() > 0.5
                  ? '234,88,12'
                  : '245,158,11'
                : effect === 'lanterns' || effect === 'diyas'
                  ? Math.random() > 0.35
                    ? '245,158,11'
                    : '239,68,68'
                  : effect === 'crescent_stars'
                    ? Math.random() > 0.4
                      ? '245,158,11'
                      : c2
                    : burstRgbs[Math.floor(Math.random() * burstRgbs.length)];

      return {
        x: Math.random() * width,
        y: randomY
          ? Math.random() * height
          : effect === 'lanterns' || effect === 'diyas'
            ? height + 30
            : -25,
        r:
          effect === 'snowfall'
            ? 1.1 + depth * 3.8
            : effect === 'lanterns' || effect === 'diyas'
              ? 4 + depth * 7
              : effect === 'petals' || effect === 'blossoms' || effect === 'leaves'
                ? 4 + depth * 5
                : effect === 'fireflies'
                  ? 1.8 + depth * 2.6
                  : 1 + depth * 2.2,
        vx:
          effect === 'rain'
            ? -2.2 - depth * 1.4
            : effect === 'petals' || effect === 'blossoms' || effect === 'leaves'
              ? 0.4 + Math.random() * 0.85
              : (Math.random() - 0.5) * 0.42,
        vy:
          effect === 'snowfall'
            ? 0.42 + depth * 1.25
            : effect === 'rain'
              ? 11 + depth * 9
              : effect === 'lanterns' || effect === 'diyas'
                ? -(0.35 + depth * 0.55)
                : effect === 'petals' || effect === 'blossoms' || effect === 'leaves'
                  ? 0.65 + depth * 0.85
                  : effect === 'fireflies'
                    ? (Math.random() - 0.5) * 0.25
                    : effect === 'fireworks'
                      ? 0.25 + depth * 0.55
                      : (Math.random() - 0.5) * 0.16,
        alpha:
          effect === 'snowfall'
            ? isDark
              ? 0.34 + depth * 0.56
              : 0.38 + depth * 0.42
            : effect === 'rain'
              ? isDark
                ? 0.18 + depth * 0.18
                : 0.15 + depth * 0.16
              : 0.32 + depth * 0.44,
        phase: Math.random() * Math.PI * 2,
        speed: 0.008 + Math.random() * 0.022,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.032,
        depth,
        color: baseColor,
        length: 12 + depth * 15,
      };
    };

    for (let i = 0; i < count; i++) particles.push(spawnParticle(true));

    const triggerExplosion = (x: number, y: number, style: SeasonalBurstStyle, intensity = 1) => {
      const pick = () => burstRgbs[Math.floor(Math.random() * burstRgbs.length)];

      flashes.push({
        x,
        y,
        r: (style === 'firework_grand' ? 120 : 88) * intensity,
        alpha: isDark ? 0.55 : 0.36,
        color: style === 'frost_shatter' || style === 'rain_ripple' ? '125,211,252' : pick(),
      });

      if (style === 'rain_ripple') {
        for (let r = 0; r < 3; r++) {
          rings.push({
            x,
            y,
            r: 8 + r * 14,
            maxR: (95 + r * 42) * intensity,
            alpha: 0.72 - r * 0.18,
            color: r === 0 ? '2,132,199' : '56,189,248',
            lineWidth: 2 - r * 0.4,
          });
        }
      } else {
        rings.push({
          x,
          y,
          r: 10,
          maxR: (style === 'firework_grand' ? 150 : 112) * intensity,
          alpha: 0.78,
          color: pick(),
          lineWidth: 2.2,
        });
        if (
          style === 'firework_grand' ||
          style === 'crimson_emerald_salute' ||
          style === 'diya_supernova'
        ) {
          rings.push({
            x,
            y,
            r: 6,
            maxR: 96 * intensity,
            alpha: 0.62,
            color: '245,158,11',
            lineWidth: 1.5,
          });
        }
      }

      const mainCount = Math.round(
        (style === 'firework_grand' || style === 'crimson_emerald_salute'
          ? isCompact
            ? 56
            : 92
          : style === 'diya_supernova' || style === 'holiday_ornament'
            ? isCompact
              ? 48
              : 76
            : isCompact
              ? 36
              : 62) * intensity,
      );

      for (let i = 0; i < mainCount; i++) {
        const angle = (Math.PI * 2 * i) / mainCount + (Math.random() - 0.5) * 0.25;
        const speedBase =
          style === 'rain_ripple'
            ? 1.8 + Math.random() * 4.2
            : style === 'petal_bloom' || style === 'blossom_scatter' || style === 'leaf_swirl'
              ? 1.6 + Math.random() * 5.2
              : 2.2 + Math.random() * 6.4;
        const speed = speedBase * (0.85 + (i % 3) * 0.18) * intensity;

        let kind: BurstPieceKind = 'spark';
        if (style === 'frost_shatter') {
          kind = Math.random() > 0.45 ? 'crystal' : 'star';
        } else if (style === 'petal_bloom' || style === 'blossom_scatter') {
          kind = Math.random() > 0.3 ? 'petal' : 'star';
        } else if (style === 'leaf_swirl') {
          kind = Math.random() > 0.28 ? 'leaf' : 'spark';
        } else if (style === 'holiday_ornament') {
          kind = Math.random() > 0.62 ? 'crystal' : Math.random() > 0.45 ? 'star' : 'confetti';
        } else if (style === 'crescent_starburst' || style === 'aurora_sparkle') {
          kind = Math.random() > 0.42 ? 'star' : 'spark';
        } else if (style === 'firework_grand' || style === 'crimson_emerald_salute') {
          kind = Math.random() > 0.72 ? 'confetti' : Math.random() > 0.5 ? 'star' : 'spark';
        }

        const rawColor = pick();
        const color =
          !isDark && rawColor === '255,255,255'
            ? style === 'frost_shatter'
              ? '2,132,199'
              : '217,119,6'
            : rawColor;

        pieces.push({
          kind,
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (style === 'lantern_ember' ? 1.6 : 0.4),
          alpha: 1,
          decay:
            kind === 'petal' || kind === 'leaf' || kind === 'confetti'
              ? 0.008 + Math.random() * 0.007
              : 0.012 + Math.random() * 0.011,
          r:
            kind === 'petal' || kind === 'leaf'
              ? 5 + Math.random() * 5.5
              : kind === 'crystal'
                ? 4.5 + Math.random() * 5
                : kind === 'confetti'
                  ? 3.2 + Math.random() * 3.5
                  : kind === 'star'
                    ? 3.6 + Math.random() * 4.2
                    : 1.8 + Math.random() * 2.2,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.16,
          color,
          gravity:
            kind === 'petal' || kind === 'leaf' || kind === 'confetti'
              ? 0.055
              : style === 'lantern_ember'
                ? -0.025
                : style === 'frost_shatter'
                  ? 0.045
                  : 0.085,
          drag: kind === 'petal' || kind === 'leaf' ? 0.96 : 0.968,
          twinkle: Math.random() * Math.PI * 2,
          trail: [],
        });
      }

      if (
        style === 'firework_grand' ||
        style === 'crimson_emerald_salute' ||
        style === 'diya_supernova'
      ) {
        const innerCount = isCompact ? 22 : 36;
        const coreColor = burstRgbs[0] || '245,158,11';
        for (let k = 0; k < innerCount; k++) {
          const angle = (Math.PI * 2 * k) / innerCount;
          const speed = (1.3 + Math.random() * 2.4) * intensity;
          pieces.push({
            kind: 'spark',
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            alpha: 1,
            decay: 0.018 + Math.random() * 0.012,
            r: 2.2,
            rot: 0,
            vrot: 0,
            color: k % 2 === 0 ? (isDark ? '254,240,138' : '217,119,6') : coreColor,
            gravity: 0.045,
            drag: 0.955,
            twinkle: Math.random() * Math.PI * 2,
            trail: [],
          });
        }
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
      triggerExplosion(x, y, bStyle, detail.intensity ?? 1);
      playBurstSound(bStyle);
    };
    window.addEventListener(BURST_EVENT_NAME, onBurstEvent);

    let lastFireworkMs = 0;
    const launchRocket = () => {
      const startX = width * (0.14 + Math.random() * 0.72);
      rockets.push({
        x: startX,
        y: height + 10,
        vy: -(5.6 + Math.random() * 2.2),
        targetY: height * (0.14 + Math.random() * 0.3),
        color: burstRgbs[Math.floor(Math.random() * burstRgbs.length)],
        trail: [],
      });
    };

    if (effect === 'fireworks') {
      launchRocket();
      lastFireworkMs = performance.now();
    }

    let running = true;
    const onVisibility = () => {
      running = document.visibilityState === 'visible';
    };
    document.addEventListener('visibilitychange', onVisibility);

    let time = 0;
    const frame = (ts: number) => {
      rafId = window.requestAnimationFrame(frame);
      if (!running) return;
      time += 0.016;

      ctx.clearRect(0, 0, width, height);

      if (effect === 'crescent_stars') {
        const cx = width - (isCompact ? 56 : 108);
        const cy = isCompact ? 96 : 122;
        const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, isCompact ? 86 : 132);
        grad.addColorStop(0, isDark ? `rgba(${c1},0.25)` : `rgba(${c1},0.18)`);
        grad.addColorStop(1, `rgba(${c1},0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, isCompact ? 86 : 132, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.translate(cx, cy);
        ctx.beginPath();
        ctx.arc(0, 0, isCompact ? 20 : 26, 0, Math.PI * 2);
        ctx.fillStyle = isDark ? `rgba(${c1},0.84)` : `rgba(${c1},0.65)`;
        ctx.fill();
        ctx.globalCompositeOperation = 'destination-out';
        ctx.beginPath();
        ctx.arc(isCompact ? 8 : 10, isCompact ? -5 : -6, isCompact ? 17 : 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.phase += p.speed;
        p.rot += p.vrot;

        if (effect === 'snowfall') {
          p.x += p.vx + Math.sin(time * 1.15 + p.phase) * (0.28 + p.depth * 0.45);
          p.y += p.vy;
          if (p.y > height + 16) {
            particles[i] = spawnParticle(false);
            continue;
          }
          if (p.x < -16) p.x = width + 16;
          if (p.x > width + 16) p.x = -16;

          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          if (p.depth > 0.7 && p.r > 2.9) {
            ctx.strokeStyle = `rgba(${p.color},${Math.min(1, p.alpha * 1.05)})`;
            ctx.lineWidth = 1.08;
            drawCrystalFlake(ctx, p.r * 1.65);
          } else {
            const g = ctx.createRadialGradient(0, 0, 0, 0, 0, p.r * 1.45);
            g.addColorStop(0, `rgba(${p.color},${p.alpha})`);
            g.addColorStop(0.55, `rgba(${p.color},${p.alpha * 0.55})`);
            g.addColorStop(1, `rgba(${p.color},0)`);
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(0, 0, p.r * 1.45, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        } else if (effect === 'rain') {
          p.x += p.vx;
          p.y += p.vy;
          if (p.y > height + 20 || p.x < -20) {
            particles[i] = spawnParticle(false);
            continue;
          }
          ctx.strokeStyle = `rgba(${isDark ? '186,230,253' : '56,112,172'},${p.alpha})`;
          ctx.lineWidth = 0.85 + p.depth * 0.5;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 1.5, p.y - p.length);
          ctx.stroke();
        } else if (effect === 'petals' || effect === 'blossoms' || effect === 'leaves') {
          p.x += p.vx + Math.sin(time * 1.4 + p.phase) * 0.58;
          p.y += p.vy;
          if (p.y > height + 24 || p.x > width + 30) {
            particles[i] = spawnParticle(false);
            continue;
          }
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.scale(1, 0.55 + Math.abs(Math.sin(p.phase)) * 0.45);
          ctx.fillStyle = `rgba(${p.color},${p.alpha * (isDark ? 0.86 : 0.74)})`;
          ctx.beginPath();
          if (effect === 'leaves') {
            ctx.moveTo(0, -p.r * 1.3);
            ctx.quadraticCurveTo(p.r, -p.r * 0.2, 0, p.r * 1.3);
            ctx.quadraticCurveTo(-p.r, -p.r * 0.2, 0, -p.r * 1.3);
          } else {
            ctx.ellipse(0, 0, p.r, p.r * 0.58, 0, 0, Math.PI * 2);
          }
          ctx.fill();
          ctx.restore();
        } else if (effect === 'lanterns' || effect === 'diyas') {
          p.x += Math.sin(time * 0.9 + p.phase) * 0.35;
          p.y += p.vy;
          if (p.y < -36) {
            particles[i] = spawnParticle(false);
            continue;
          }
          const pulse = 0.78 + Math.sin(time * 3.2 + p.phase) * 0.22;
          const auraR = p.r * (effect === 'diyas' ? 3.2 : 3.6);
          const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, auraR);
          g.addColorStop(0, `rgba(255,247,205,${p.alpha * pulse})`);
          g.addColorStop(0.35, `rgba(${p.color},${p.alpha * 0.55 * pulse})`);
          g.addColorStop(1, `rgba(${p.color},0)`);
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(p.x, p.y, auraR, 0, Math.PI * 2);
          ctx.fill();

          if (effect === 'lanterns') {
            ctx.fillStyle = `rgba(${p.color},${p.alpha * 0.88})`;
            ctx.beginPath();
            ctx.roundRect(p.x - p.r * 0.55, p.y - p.r * 0.7, p.r * 1.1, p.r * 1.4, 3);
            ctx.fill();
          } else {
            ctx.fillStyle = `rgba(255,251,235,${Math.min(1, p.alpha * 1.1 * pulse)})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, Math.max(1.8, p.r * 0.32), 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          if (effect === 'fireworks') {
            p.x += Math.sin(time + p.phase) * 0.32;
            p.y += p.vy;
            if (p.y > height + 10) particles[i] = spawnParticle(false);
          } else {
            p.x += p.vx + Math.sin(time * 0.7 + p.phase) * 0.25;
            p.y += p.vy + Math.cos(time * 0.6 + p.phase) * 0.18;
            if (p.x < -10) p.x = width + 10;
            if (p.x > width + 10) p.x = -10;
            if (p.y < -10) p.y = height + 10;
            if (p.y > height + 10) p.y = -10;
          }

          const twinkle = 0.35 + Math.abs(Math.sin(time * 1.9 + p.phase)) * 0.65;
          const drawColor =
            effect === 'fireworks'
              ? isDark
                ? '255,255,255'
                : '116,166,216'
              : p.color;
          const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 2.8);
          g.addColorStop(0, `rgba(${drawColor},${p.alpha * twinkle})`);
          g.addColorStop(1, `rgba(${drawColor},0)`);
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (effect === 'fireworks') {
        if (ts - lastFireworkMs > (isCompact ? 2200 : 1650) + Math.random() * 1200) {
          launchRocket();
          lastFireworkMs = ts;
        }
        for (let i = rockets.length - 1; i >= 0; i--) {
          const r = rockets[i];
          r.trail.push({ x: r.x, y: r.y });
          if (r.trail.length > 9) r.trail.shift();
          r.y += r.vy;
          r.vy += 0.045;

          ctx.strokeStyle = `rgba(${r.color},${isDark ? 0.62 : 0.48})`;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          r.trail.forEach((pt, idx) => {
            if (idx === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          ctx.stroke();

          if (r.y <= r.targetY || r.vy >= -0.6) {
            triggerExplosion(r.x, r.y, event.burstStyle, 0.72);
            rockets.splice(i, 1);
          }
        }
      }

      for (let i = flashes.length - 1; i >= 0; i--) {
        const f = flashes[i];
        f.alpha -= 0.032;
        f.r += 3.2;
        if (f.alpha <= 0.01) {
          flashes.splice(i, 1);
          continue;
        }
        const fg = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
        fg.addColorStop(0, `rgba(255,255,255,${f.alpha * 0.9})`);
        fg.addColorStop(0.35, `rgba(${f.color},${f.alpha * 0.6})`);
        fg.addColorStop(1, `rgba(${f.color},0)`);
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }

      for (let i = rings.length - 1; i >= 0; i--) {
        const rg = rings[i];
        rg.r += (rg.maxR - rg.r) * 0.095 + 1.1;
        rg.alpha -= 0.019;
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

      for (let i = pieces.length - 1; i >= 0; i--) {
        const b = pieces[i];
        b.trail.push({ x: b.x, y: b.y });
        if (b.trail.length > 7) b.trail.shift();

        b.vx *= b.drag;
        b.vy = b.vy * b.drag + b.gravity;
        b.x += b.vx;
        b.y += b.vy;
        b.rot += b.vrot;
        b.twinkle += 0.28;
        b.alpha -= b.decay;

        if (b.alpha <= 0.015) {
          pieces.splice(i, 1);
          continue;
        }

        const flicker = 0.72 + Math.sin(b.twinkle) * 0.28;
        const a = Math.min(1, b.alpha * flicker);

        if (b.kind === 'spark' && b.trail.length > 1) {
          ctx.strokeStyle = `rgba(${b.color},${a * 0.75})`;
          ctx.lineWidth = Math.max(1, b.r * 0.9);
          ctx.lineCap = 'round';
          ctx.beginPath();
          b.trail.forEach((pt, idx) => {
            if (idx === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          ctx.stroke();
        }

        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.rot);

        if (b.kind === 'crystal') {
          ctx.strokeStyle = `rgba(${b.color},${a})`;
          ctx.lineWidth = 1.25;
          drawCrystalFlake(ctx, b.r * 1.4);
        } else if (b.kind === 'star') {
          ctx.fillStyle = `rgba(${b.color},${a})`;
          drawFourPointStar(ctx, b.r * 1.35);
        } else if (b.kind === 'petal') {
          ctx.fillStyle = `rgba(${b.color},${a})`;
          ctx.scale(1, 0.5 + Math.abs(Math.sin(b.twinkle * 0.35)) * 0.5);
          ctx.beginPath();
          ctx.ellipse(0, 0, b.r, b.r * 0.58, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (b.kind === 'leaf') {
          ctx.fillStyle = `rgba(${b.color},${a})`;
          ctx.beginPath();
          ctx.moveTo(0, -b.r * 1.25);
          ctx.quadraticCurveTo(b.r, -b.r * 0.15, 0, b.r * 1.25);
          ctx.quadraticCurveTo(-b.r, -b.r * 0.15, 0, -b.r * 1.25);
          ctx.fill();
        } else if (b.kind === 'confetti') {
          ctx.fillStyle = `rgba(${b.color},${a})`;
          ctx.fillRect(-b.r, -b.r * 0.45, b.r * 2, b.r * 0.9);
        } else {
          const sg = ctx.createRadialGradient(0, 0, 0, 0, 0, b.r * 2.5);
          sg.addColorStop(0, `rgba(255,255,255,${a})`);
          sg.addColorStop(0.35, `rgba(${b.color},${a * 0.9})`);
          sg.addColorStop(1, `rgba(${b.color},0)`);
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.arc(0, 0, b.r * 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener(BURST_EVENT_NAME, onBurstEvent);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [event, enabled, isDark]);

  if (!enabled) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="absolute inset-0 z-10 pointer-events-none select-none"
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
    sizeClass: 'text-[26px] sm:text-[31px]',
    weight: 400,
    tracking: 'tracking-wide',
  },
  {
    fontFamily: "'Cinzel', serif",
    sizeClass: 'text-[12.5px] sm:text-[14.5px]',
    weight: 600,
    tracking: 'tracking-[0.2em] uppercase',
  },
  {
    fontFamily: "'Playfair Display', serif",
    sizeClass: 'text-[17px] sm:text-[20px] italic',
    weight: 600,
    tracking: 'tracking-tight',
  },
  {
    fontFamily: "'Space Grotesk', sans-serif",
    sizeClass: 'text-[13px] sm:text-[15px]',
    weight: 700,
    tracking: 'tracking-[0.14em] uppercase',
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

  // Balanced, strictly non-overlapping lane centers computed from ACTUAL container width
  const laneConfigs = useMemo(() => {
    const w = size.w;
    if (w >= 1120) {
      // Wide workspace: calm editorial framing strictly in left & right open sky + upper-left/right corners
      // Wait: 2 clean outer sky lanes GUARANTEES 0 overlap with the centered hero/composer AND 0 clipping!
      return [
        { laneId: 0, centerPx: Math.round(w * 0.125), maxWidthPx: Math.max(150, Math.min(230, Math.round(w * 0.21))), startDelayMs: 0 },
        { laneId: 1, centerPx: Math.round(w * 0.875), maxWidthPx: Math.max(150, Math.min(230, Math.round(w * 0.21))), startDelayMs: 3600 },
      ];
    }
    if (w >= 760) {
      // Medium desktop / tablet landscape: 2 crisp wing lanes well inside edges
      return [
        { laneId: 0, centerPx: Math.round(w * 0.15), maxWidthPx: Math.max(140, Math.min(200, Math.round(w * 0.24))), startDelayMs: 0 },
        { laneId: 1, centerPx: Math.round(w * 0.85), maxWidthPx: Math.max(140, Math.min(200, Math.round(w * 0.24))), startDelayMs: 3800 },
      ];
    }
    // Compact / mobile: single serene centered top-to-bottom lane (or left-right alternating) — never clipped!
    return [
      { laneId: 0, centerPx: Math.round(w * 0.5), maxWidthPx: Math.max(180, Math.round(w - 48)), startDelayMs: 200 },
    ];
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
        durationSec: 15.5 + ((laneId * 2.3 + step * 1.9) % 4.5),
        swayPx: (laneId % 2 === 0 ? 1 : -1) * (10 + ((step * 3) % 8)),
        tiltDeg: (laneId % 2 === 0 ? -1 : 1) * (1.5 + (step % 3)),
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
      className="absolute inset-0 z-[15] pointer-events-none overflow-hidden select-none"
      aria-hidden="false"
    >
      <style>{`
        @keyframes clavion-elegant-drift {
          0% {
            transform: translate3d(-50%, -64px, 0) rotate(var(--tilt, 0deg));
            opacity: 0;
          }
          10% {
            opacity: var(--max-op, 0.92);
          }
          50% {
            transform: translate3d(calc(-50% + var(--sway, 12px)), calc(var(--travel, 700px) * 0.5), 0) rotate(calc(var(--tilt, 0deg) * -0.7));
            opacity: var(--max-op, 0.92);
          }
          86% {
            opacity: var(--max-op, 0.92);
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
                ? `0 0 20px ${textColor}70, 0 2px 10px rgba(0,0,0,0.42)`
                : `0 2px 12px ${textColor}24, 0 1px 0 rgba(255,255,255,0.92)`,
              ['--sway' as string]: `${slot.swayPx}px`,
              ['--tilt' as string]: `${slot.tiltDeg}deg`,
              ['--travel' as string]: `${travelPx}px`,
              ['--max-op' as string]: isDark ? '0.94' : '0.9',
            }}
            className={`clavion-elegant-phrase absolute pointer-events-auto cursor-pointer text-center leading-tight px-3 py-1.5 rounded-2xl transition-[filter,transform] duration-150 hover:brightness-110 active:scale-95 focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] ${fontStyle.sizeClass} ${fontStyle.tracking}`}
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
