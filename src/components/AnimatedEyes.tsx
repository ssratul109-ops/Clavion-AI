import { useEffect, useRef, useState } from 'react';
import type { IntelligenceMode } from '../types/clavion';

interface AnimatedEyesProps {
  mode?: IntelligenceMode;
  onTap?: () => void;
}

interface EyeThemeColors {
  isDark: boolean;
  sclera: string;
  scleraShade: string;
  vein: string;
  lidStroke: string;
  lidCrease: string;
  irisOuter: string;
  irisInner: string;
  pupil: string;
  catchlight: string;
  brow: string;
  orbitalGlow: string;
}

function readEyeThemeColors(mode: IntelligenceMode): EyeThemeColors {
  if (typeof document === 'undefined') {
    return {
      isDark: true,
      sclera: '#231C2E',
      scleraShade: '#09070D',
      vein: '#8B0000',
      lidStroke: '#A6CFFF',
      lidCrease: '#7654B8',
      irisOuter: '#8B0000',
      irisInner: '#7654B8',
      pupil: '#030206',
      catchlight: '#A6CFFF',
      brow: '#E4E1E9',
      orbitalGlow: 'rgba(139, 0, 0, 0.45)',
    };
  }

  const root = document.documentElement;
  const isDark = root.classList.contains('dark');
  const isGolden = root.classList.contains('golden');

  if (isDark) {
    const modeIris =
      mode === 'deep_think'
        ? { outer: '#5B1178', inner: '#A6CFFF', glow: 'rgba(118, 84, 184, 0.45)' }
        : mode === 'research'
          ? { outer: '#0E5B6E', inner: '#A6CFFF', glow: 'rgba(166, 207, 255, 0.35)' }
          : mode === 'creative'
            ? { outer: '#8B0000', inner: '#9E5AD4', glow: 'rgba(139, 0, 0, 0.48)' }
            : mode === 'expert'
              ? { outer: '#6A0DAD', inner: '#A6CFFF', glow: 'rgba(118, 84, 184, 0.42)' }
              : { outer: '#8B0000', inner: '#D9383A', glow: 'rgba(139, 0, 0, 0.5)' };

    return {
      isDark: true,
      sclera: '#241D2E',
      scleraShade: '#08060C',
      vein: '#991B1B',
      lidStroke: '#C8C2D6',
      lidCrease: '#7654B8',
      irisOuter: modeIris.outer,
      irisInner: modeIris.inner,
      pupil: '#030206',
      catchlight: '#A6CFFF',
      brow: '#B8B0C8',
      orbitalGlow: modeIris.glow,
    };
  }

  const modeLightIris =
    mode === 'deep_think'
      ? { outer: '#4338CA', inner: '#818CF8' }
      : mode === 'research'
        ? { outer: '#0F766E', inner: '#2DD4BF' }
        : mode === 'creative'
          ? { outer: '#BE185D', inner: '#F472B6' }
          : mode === 'expert'
            ? { outer: '#0369A1', inner: '#38BDF8' }
            : isGolden
              ? { outer: '#92400E', inner: '#D97706' }
              : { outer: '#1D4ED8', inner: '#60A5FA' };

  if (isGolden) {
    return {
      isDark: false,
      sclera: '#FFFDF7',
      scleraShade: '#E7D5AE',
      vein: '#92400E',
      lidStroke: '#6D4C1D',
      lidCrease: '#B08D52',
      irisOuter: modeLightIris.outer,
      irisInner: modeLightIris.inner,
      pupil: '#221506',
      catchlight: '#FFFFFF',
      brow: '#765D35',
      orbitalGlow: 'rgba(167, 123, 39, 0.16)',
    };
  }

  return {
    isDark: false,
    sclera: '#FFFFFF',
    scleraShade: '#DCE3F0',
    vein: '#1E293B',
    lidStroke: '#1E293B',
    lidCrease: '#94A3B8',
    irisOuter: modeLightIris.outer,
    irisInner: modeLightIris.inner,
    pupil: '#0B1020',
    catchlight: '#FFFFFF',
    brow: '#64748B',
    orbitalGlow: 'rgba(37, 78, 219, 0.14)',
  };
}

function buildLidPaths(
  openness: number,
  side: 'left' | 'right',
  predatory: boolean,
): {
  aperturePath: string;
  upperLidCurve: string;
  lowerLidCurve: string;
} {
  const clamped = Math.max(0.02, Math.min(1.16, openness));
  const upperLift = 18.8 * clamped;
  const lowerDrop = 15.2 * Math.min(1.04, clamped);
  const topY = 34 - upperLift;
  const botY = 34 + lowerDrop;

  if (predatory) {
    const isLeft = side === 'left';
    const xOuter = isLeft ? 5 : 79;
    const yOuter = 29;
    const xInner = isLeft ? 77 : 7;
    const yInner = 37;
    const c1x = isLeft ? 23 : 24;
    const c2x = isLeft ? 60 : 61;

    const aperturePath = `M ${xOuter} ${yOuter} C ${c1x} ${topY.toFixed(2)}, ${c2x} ${topY.toFixed(2)}, ${xInner} ${yInner} C ${c2x} ${botY.toFixed(2)}, ${c1x} ${botY.toFixed(2)}, ${xOuter} ${yOuter} Z`;
    const upperLidCurve = `M ${xOuter - (isLeft ? 1 : -1)} ${yOuter - 0.5} C ${c1x} ${(topY - 0.7).toFixed(2)}, ${c2x} ${(topY - 0.7).toFixed(2)}, ${xInner + (isLeft ? 1 : -1)} ${yInner}`;
    const lowerLidCurve = `M ${xOuter + (isLeft ? 2 : -2)} ${yOuter + 1.2} C ${c1x} ${(botY + 0.5).toFixed(2)}, ${c2x} ${(botY + 0.5).toFixed(2)}, ${xInner - (isLeft ? 1 : -1)} ${yInner + 0.4}`;
    return { aperturePath, upperLidCurve, lowerLidCurve };
  }

  const aperturePath = `M 6 34 C 22 ${topY.toFixed(2)}, 62 ${topY.toFixed(2)}, 78 34 C 62 ${botY.toFixed(2)}, 22 ${botY.toFixed(2)}, 6 34 Z`;
  const upperLidCurve = `M 5 34.4 C 22 ${(topY - 0.6).toFixed(2)}, 62 ${(topY - 0.6).toFixed(2)}, 79 34.4`;
  const lowerLidCurve = `M 8 34.6 C 24 ${(botY + 0.5).toFixed(2)}, 60 ${(botY + 0.5).toFixed(2)}, 76 34.6`;

  return { aperturePath, upperLidCurve, lowerLidCurve };
}

export function AnimatedEyes({ mode = 'auto', onTap }: AnimatedEyesProps) {
  const [colors, setColors] = useState<EyeThemeColors>(() => readEyeThemeColors(mode));
  const [lightningFlare, setLightningFlare] = useState(false);
  const [isHypnotized, setIsHypnotized] = useState(false);

  const leftIrisRef = useRef<SVGGElement | null>(null);
  const rightIrisRef = useRef<SVGGElement | null>(null);
  const leftPupilRef = useRef<SVGEllipseElement | null>(null);
  const rightPupilRef = useRef<SVGEllipseElement | null>(null);

  const leftClipPathRef = useRef<SVGPathElement | null>(null);
  const rightClipPathRef = useRef<SVGPathElement | null>(null);
  const leftScleraRef = useRef<SVGPathElement | null>(null);
  const rightScleraRef = useRef<SVGPathElement | null>(null);
  const leftUpperLidRef = useRef<SVGPathElement | null>(null);
  const rightUpperLidRef = useRef<SVGPathElement | null>(null);
  const leftLowerLidRef = useRef<SVGPathElement | null>(null);
  const rightLowerLidRef = useRef<SVGPathElement | null>(null);
  const leftBrowRef = useRef<SVGPathElement | null>(null);
  const rightBrowRef = useRef<SVGPathElement | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const isDarkRef = useRef(colors.isDark);
  isDarkRef.current = colors.isDark;

  const animRef = useRef({
    openness: 0.03,
    targetOpenness: 1.0,
    wakeStartMs: 0,
    gazeX: 0,
    gazeY: -0.6,
    targetGazeX: 0,
    targetGazeY: 0,
    pointerActiveUntil: 0,
    composerFocusedUntil: 0,
    nextSaccadeMs: 0,
    saccadeStep: 0,
    nextBlinkMs: 0,
    blinkState: 'idle' as 'idle' | 'closing' | 'opening',
    doubleBlinkQueued: false,
    slitWidth: 2.8,
    targetSlitWidth: 2.8,
    curiosityUntil: 0,
    tapImpulseUntil: 0,
  });

  useEffect(() => {
    setColors(readEyeThemeColors(mode));
    const root = document.documentElement;
    const observer = new MutationObserver(() => {
      setColors(readEyeThemeColors(mode));
    });
    observer.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, [mode]);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const state = animRef.current;
    const nowInit = performance.now();
    state.openness = prefersReducedMotion ? 1 : 0.03;
    state.targetOpenness = 1;
    state.wakeStartMs = nowInit;
    state.nextSaccadeMs = nowInit + 880;
    state.nextBlinkMs = nowInit + 3600;

    const handlePointerMove = (e: PointerEvent) => {
      const box = containerRef.current?.getBoundingClientRect();
      if (!box) return;
      const cx = box.left + box.width * 0.5;
      const cy = box.top + box.height * 0.5;
      const dx = (e.clientX - cx) / Math.max(180, window.innerWidth * 0.36);
      const dy = (e.clientY - cy) / Math.max(140, window.innerHeight * 0.38);
      const mag = Math.hypot(dx, dy);
      const clampedMag = mag > 1 ? 1 / mag : 1;
      state.targetGazeX = Math.max(-1, Math.min(1, dx * clampedMag)) * 9.5;
      state.targetGazeY = Math.max(-1, Math.min(1, dy * clampedMag)) * 5.0;
      state.pointerActiveUntil = performance.now() + 2400;
    };

    const handlePointerDown = (e: PointerEvent) => {
      handlePointerMove(e);
      state.targetSlitWidth = 1.65;
      state.curiosityUntil = performance.now() + 800;
    };

    const handleFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT')) {
        state.targetGazeX = 0;
        state.targetGazeY = 4.2;
        state.composerFocusedUntil = performance.now() + 3000;
      }
    };

    const handleInput = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target && target.tagName === 'TEXTAREA') {
        state.targetGazeX = (Math.sin(performance.now() * 0.004) || 0) * 3.2;
        state.targetGazeY = 4.4;
        state.composerFocusedUntil = performance.now() + 1800;
      }
    };

    const handleLightning = () => {
      state.targetSlitWidth = 1.4;
      state.curiosityUntil = performance.now() + 650;
      setLightningFlare(true);
      window.setTimeout(() => setLightningFlare(false), 320);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    window.addEventListener('focusin', handleFocusIn, { passive: true });
    window.addEventListener('input', handleInput, { passive: true });
    window.addEventListener('clavion:lightning', handleLightning);

    const applyToDom = () => {
      const predatory = isDarkRef.current;
      const leftPaths = buildLidPaths(state.openness, 'left', predatory);
      const rightPaths = buildLidPaths(state.openness, 'right', predatory);

      if (leftClipPathRef.current) leftClipPathRef.current.setAttribute('d', leftPaths.aperturePath);
      if (rightClipPathRef.current) rightClipPathRef.current.setAttribute('d', rightPaths.aperturePath);
      if (leftScleraRef.current) leftScleraRef.current.setAttribute('d', leftPaths.aperturePath);
      if (rightScleraRef.current) rightScleraRef.current.setAttribute('d', rightPaths.aperturePath);
      if (leftUpperLidRef.current) leftUpperLidRef.current.setAttribute('d', leftPaths.upperLidCurve);
      if (rightUpperLidRef.current) rightUpperLidRef.current.setAttribute('d', rightPaths.upperLidCurve);
      if (leftLowerLidRef.current) leftLowerLidRef.current.setAttribute('d', leftPaths.lowerLidCurve);
      if (rightLowerLidRef.current) rightLowerLidRef.current.setAttribute('d', rightPaths.lowerLidCurve);

      const gx = state.gazeX;
      const gy = state.gazeY;
      const irisTransformL = `translate(${(gx + 0.35).toFixed(2)} ${gy.toFixed(2)})`;
      const irisTransformR = `translate(${(gx - 0.35).toFixed(2)} ${gy.toFixed(2)})`;
      if (leftIrisRef.current) leftIrisRef.current.setAttribute('transform', irisTransformL);
      if (rightIrisRef.current) rightIrisRef.current.setAttribute('transform', irisTransformR);

      const rx = predatory ? state.slitWidth.toFixed(2) : (state.slitWidth * 2.25).toFixed(2);
      const ry = predatory ? '10.6' : (state.slitWidth * 2.25).toFixed(2);
      if (leftPupilRef.current) {
        leftPupilRef.current.setAttribute('rx', rx);
        leftPupilRef.current.setAttribute('ry', ry);
      }
      if (rightPupilRef.current) {
        rightPupilRef.current.setAttribute('rx', rx);
        rightPupilRef.current.setAttribute('ry', ry);
      }

      const browLift = ((state.openness - 1) * 4.5 + (state.gazeY < -1 ? -1.4 : 0)).toFixed(2);
      if (leftBrowRef.current) leftBrowRef.current.setAttribute('transform', `translate(0 ${browLift})`);
      if (rightBrowRef.current) rightBrowRef.current.setAttribute('transform', `translate(0 ${browLift})`);
    };

    applyToDom();

    if (prefersReducedMotion) {
      return () => {
        window.removeEventListener('pointermove', handlePointerMove);
        window.removeEventListener('pointerdown', handlePointerDown);
        window.removeEventListener('focusin', handleFocusIn);
        window.removeEventListener('input', handleInput);
        window.removeEventListener('clavion:lightning', handleLightning);
      };
    }

    let rafId = 0;
    let lastTime = performance.now();

    const idleWaypoints: ReadonlyArray<readonly [number, number]> = [
      [0, 0],
      [-7.2, -0.8],
      [7.4, -0.5],
      [0, -1.6],
      [-4.8, 2.5],
      [5.4, 2.0],
      [0, 0],
    ];

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
      lastTime = now;

      const sinceWake = now - state.wakeStartMs;

      if (sinceWake < 220) {
        state.targetOpenness = 0.04;
      } else if (sinceWake < 1100) {
        state.targetOpenness = 1.04;
      } else if (now < state.tapImpulseUntil) {
        state.targetOpenness = 1.12;
      } else if (state.blinkState === 'closing') {
        state.targetOpenness = 0.02;
        if (state.openness <= 0.08) {
          state.blinkState = 'opening';
        }
      } else if (state.blinkState === 'opening') {
        state.targetOpenness = 1.0;
        if (state.openness >= 0.94) {
          if (state.doubleBlinkQueued) {
            state.doubleBlinkQueued = false;
            state.blinkState = 'closing';
          } else {
            state.blinkState = 'idle';
          }
        }
      } else {
        state.targetOpenness = 1.0;
        if (now >= state.nextBlinkMs) {
          state.blinkState = 'closing';
          state.doubleBlinkQueued = Math.random() < 0.24;
          state.nextBlinkMs = now + 3200 + Math.random() * 2900;
        }
      }

      if (now > state.pointerActiveUntil && now > state.composerFocusedUntil) {
        if (now >= state.nextSaccadeMs) {
          state.saccadeStep = (state.saccadeStep + 1) % idleWaypoints.length;
          const [wx, wy] = idleWaypoints[state.saccadeStep];
          state.targetGazeX = wx + (Math.random() - 0.5) * 1.4;
          state.targetGazeY = wy + (Math.random() - 0.5) * 1.0;
          state.nextSaccadeMs = now + 1500 + Math.random() * 1700;
        }
      }

      if (now > state.curiosityUntil) {
        state.targetSlitWidth = 2.75 + Math.sin(now * 0.0014) * 0.32;
      }

      const lidSpeed = state.blinkState !== 'idle' ? 28 : sinceWake < 1150 ? 4.8 : 11;
      state.openness += (state.targetOpenness - state.openness) * (1 - Math.exp(-lidSpeed * dt));

      const gazeFollowSpeed = now < state.pointerActiveUntil ? 14 : 6.8;
      state.gazeX += (state.targetGazeX - state.gazeX) * (1 - Math.exp(-gazeFollowSpeed * dt));
      state.gazeY += (state.targetGazeY - state.gazeY) * (1 - Math.exp(-gazeFollowSpeed * dt));
      state.slitWidth += (state.targetSlitWidth - state.slitWidth) * (1 - Math.exp(-9 * dt));

      applyToDom();
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('focusin', handleFocusIn);
      window.removeEventListener('input', handleInput);
      window.removeEventListener('clavion:lightning', handleLightning);
    };
  }, []);

  const handleEyeInteraction = () => {
    const state = animRef.current;
    const now = performance.now();
    state.blinkState = 'closing';
    state.doubleBlinkQueued = false;
    state.targetSlitWidth = 1.45;
    state.curiosityUntil = now + 1100;
    state.tapImpulseUntil = now + 620;
    state.targetGazeX = 0;
    state.targetGazeY = 0;
    state.pointerActiveUntil = now + 1400;

    // Toggle hypnotic trance mode!
    setIsHypnotized((prev) => !prev);
    window.dispatchEvent(new CustomEvent('clavion:hypnotize', { detail: { active: !isHypnotized } }));

    onTap?.();
  };

  const renderSingleEye = (side: 'left' | 'right') => {
    const isLeft = side === 'left';
    const clipId = isLeft ? 'clavion-eye-clip-left' : 'clavion-eye-clip-right';
    const irisGradId = isLeft ? 'clavion-iris-grad-left' : 'clavion-iris-grad-right';
    const scleraGradId = isLeft ? 'clavion-sclera-grad-left' : 'clavion-sclera-grad-right';

    return (
      <svg
        viewBox="0 0 84 64"
        className="w-[80px] sm:w-[94px] h-[58px] sm:h-[66px] overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <clipPath id={clipId}>
            <path
              ref={isLeft ? leftClipPathRef : rightClipPathRef}
              d="M 6 34 C 22 33.4, 62 33.4, 78 34 C 62 34.5, 22 34.5, 6 34 Z"
            />
          </clipPath>

          <radialGradient id={scleraGradId} cx="50%" cy="46%" r="62%">
            <stop offset="0%" stopColor={colors.sclera} />
            <stop offset="68%" stopColor={colors.sclera} />
            <stop offset="100%" stopColor={colors.scleraShade} />
          </radialGradient>

          <radialGradient id={irisGradId} cx="50%" cy="48%" r="54%">
            <stop offset="0%" stopColor={isHypnotized ? '#FF007F' : colors.irisInner} />
            <stop offset="56%" stopColor={isHypnotized ? '#7F00FF' : colors.irisOuter} />
            <stop offset="100%" stopColor={isHypnotized ? '#00FFFF' : colors.pupil} />
          </radialGradient>
        </defs>

        {/* Hypnotic aura glow */}
        {isHypnotized && (
          <ellipse
            cx="42"
            cy="34"
            rx="40"
            ry="22"
            fill="rgba(255, 0, 127, 0.45)"
            style={{ filter: 'blur(10px)', animation: 'pulse 1.2s infinite' }}
          />
        )}

        {colors.isDark && !isHypnotized && (
          <ellipse
            cx="42"
            cy="34"
            rx="38"
            ry="20"
            fill={colors.orbitalGlow}
            style={{ filter: 'blur(9px)' }}
          />
        )}

        <path
          ref={isLeft ? leftBrowRef : rightBrowRef}
          d={
            colors.isDark
              ? isLeft
                ? 'M 6 12 Q 42 13 76 22'
                : 'M 8 22 Q 42 13 78 12'
              : isLeft
                ? 'M 14 11 Q 42 4 70 12'
                : 'M 14 12 Q 42 4 70 11'
          }
          fill="none"
          stroke={isHypnotized ? '#FF007F' : colors.brow}
          strokeOpacity={colors.isDark ? '0.68' : '0.45'}
          strokeWidth={colors.isDark ? '2.0' : '1.6'}
          strokeLinecap="round"
        />

        <path
          ref={isLeft ? leftScleraRef : rightScleraRef}
          d="M 6 34 C 22 33.4, 62 33.4, 78 34 C 62 34.5, 22 34.5, 6 34 Z"
          fill={`url(#${scleraGradId})`}
        />

        <g clipPath={`url(#${clipId})`}>
          {colors.isDark && (
            <g stroke={colors.vein} strokeOpacity="0.58" strokeWidth="0.8" fill="none">
              <path d="M 8 31 Q 18 33 24 31" />
              <path d="M 10 38 Q 19 36 26 39" />
              <path d="M 76 32 Q 66 34 59 31" />
              <path d="M 74 39 Q 65 37 58 40" />
            </g>
          )}

          <g ref={isLeft ? leftIrisRef : rightIrisRef} transform="translate(0 0)">
            <g transform="translate(42 34)">
              <circle r="14.2" fill={`url(#${irisGradId})`} />

              <circle
                r="13.8"
                fill="none"
                stroke={isHypnotized ? '#00FFFF' : colors.isDark ? '#A6CFFF' : colors.irisInner}
                strokeOpacity={lightningFlare || isHypnotized ? '0.95' : '0.36'}
                strokeWidth="0.9"
              />

              {/* Hypnotic Spiral Rings when Hypnotized */}
              {isHypnotized ? (
                <g className="origin-center animate-spin" style={{ animationDuration: '3s' }}>
                  <circle r="11" fill="none" stroke="#FF007F" strokeWidth="1.2" strokeDasharray="3 3" />
                  <circle r="8" fill="none" stroke="#00FFFF" strokeWidth="1.2" strokeDasharray="4 2" />
                  <circle r="5" fill="none" stroke="#FFFF00" strokeWidth="1.2" strokeDasharray="2 2" />
                  <ellipse rx="3" ry="8" fill="#030206" />
                </g>
              ) : (
                <>
                  <g stroke={colors.irisInner} strokeOpacity="0.46" strokeWidth="0.8">
                    <line x1="0" y1="-13" x2="0" y2="-7.6" />
                    <line x1="6.5" y1="-11.2" x2="3.8" y2="-6.5" />
                    <line x1="11.2" y1="-6.5" x2="6.5" y2="-3.8" />
                    <line x1="13" y1="0" x2="7.6" y2="0" />
                    <line x1="11.2" y1="6.5" x2="6.5" y2="3.8" />
                    <line x1="6.5" y1="11.2" x2="3.8" y2="6.5" />
                    <line x1="0" y1="13" x2="0" y2="7.6" />
                    <line x1="-6.5" y1="11.2" x2="-3.8" y2="6.5" />
                    <line x1="-11.2" y1="6.5" x2="-6.5" y2="3.8" />
                    <line x1="-13" y1="0" x2="-7.6" y2="0" />
                    <line x1="-11.2" y1="-6.5" x2="-6.5" y2="-3.8" />
                    <line x1="-6.5" y1="-11.2" x2="-3.8" y2="-6.5" />
                  </g>

                  <ellipse
                    ref={isLeft ? leftPupilRef : rightPupilRef}
                    rx={colors.isDark ? '2.8' : '6.3'}
                    ry={colors.isDark ? '10.6' : '6.3'}
                    fill={colors.pupil}
                  />
                </>
              )}

              <circle
                cx="-4.2"
                cy="-4.6"
                r={colors.isDark ? '1.85' : '2.7'}
                fill={colors.catchlight}
                fillOpacity="0.95"
              />
              <circle
                cx="3.6"
                cy="3.9"
                r="0.95"
                fill={colors.catchlight}
                fillOpacity="0.72"
              />
            </g>
          </g>
        </g>

        <path
          ref={isLeft ? leftUpperLidRef : rightUpperLidRef}
          d="M 5 34.4 C 22 33.4, 62 33.4, 79 34.4"
          fill="none"
          stroke={isHypnotized ? '#FF007F' : colors.lidStroke}
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <path
          ref={isLeft ? leftLowerLidRef : rightLowerLidRef}
          d="M 8 34.6 C 24 35.1, 60 35.1, 76 34.6"
          fill="none"
          stroke={colors.lidCrease}
          strokeOpacity="0.65"
          strokeWidth="1.25"
          strokeLinecap="round"
        />
      </svg>
    );
  };

  return (
    <div
      ref={containerRef}
      role="button"
      tabIndex={0}
      onClick={handleEyeInteraction}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleEyeInteraction();
        }
      }}
      aria-label="Clavion Hypnotic Gaze — click to toggle hypnotic trance"
      title={isHypnotized ? 'Hypnotic Trance Active — click to restore' : 'The Entity Watches — click to activate Hypnotize mode'}
      className="group relative inline-flex items-center justify-center gap-2 sm:gap-3 px-3 py-1 rounded-2xl cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
    >
      {renderSingleEye('left')}
      {renderSingleEye('right')}
      {isHypnotized && (
        <span className="absolute -bottom-4 text-[10px] font-bold text-pink-500 tracking-wider uppercase animate-pulse">
          HYPNOTIZING…
        </span>
      )}
    </div>
  );
}

