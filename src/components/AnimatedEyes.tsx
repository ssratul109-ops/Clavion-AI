import { useEffect, useRef, useState } from 'react';
import type { IntelligenceMode } from '../types/clavion';

interface AnimatedEyesProps {
  mode?: IntelligenceMode;
  onTap?: () => void;
}

interface EyeThemeColors {
  sclera: string;
  scleraShade: string;
  lidStroke: string;
  lidCrease: string;
  irisOuter: string;
  irisInner: string;
  pupil: string;
  brow: string;
}

function readEyeThemeColors(mode: IntelligenceMode): EyeThemeColors {
  if (typeof document === 'undefined') {
    return {
      sclera: '#F8FAFC',
      scleraShade: '#CBD5E1',
      lidStroke: '#60A5FA',
      lidCrease: '#334155',
      irisOuter: '#1D4ED8',
      irisInner: '#60A5FA',
      pupil: '#050814',
      brow: '#94A3B8',
    };
  }

  const root = document.documentElement;
  const isDark = root.classList.contains('dark');
  const isGolden = root.classList.contains('golden');

  const modeIris =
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

  if (isDark) {
    return {
      sclera: '#F1F5F9',
      scleraShade: '#94A3B8',
      lidStroke: modeIris.inner,
      lidCrease: '#3F3F46',
      irisOuter: modeIris.outer,
      irisInner: modeIris.inner,
      pupil: '#040711',
      brow: '#71717A',
    };
  }

  if (isGolden) {
    return {
      sclera: '#FFFDF7',
      scleraShade: '#E7D5AE',
      lidStroke: '#6D4C1D',
      lidCrease: '#B08D52',
      irisOuter: modeIris.outer,
      irisInner: modeIris.inner,
      pupil: '#221506',
      brow: '#765D35',
    };
  }

  return {
    sclera: '#FFFFFF',
    scleraShade: '#DCE3F0',
    lidStroke: '#1E293B',
    lidCrease: '#94A3B8',
    irisOuter: modeIris.outer,
    irisInner: modeIris.inner,
    pupil: '#0B1020',
    brow: '#64748B',
  };
}

function buildLidPaths(openness: number): {
  aperturePath: string;
  upperLidCurve: string;
  lowerLidCurve: string;
} {
  // Eye center at (42, 34), horizontal bounds x: 6 .. 78
  const clamped = Math.max(0.02, Math.min(1.16, openness));
  const upperLift = 19.5 * clamped;
  const lowerDrop = 16.5 * Math.min(1.05, clamped);
  const topY = 34 - upperLift;
  const botY = 34 + lowerDrop;

  const aperturePath = `M 6 34 C 22 ${topY.toFixed(2)}, 62 ${topY.toFixed(2)}, 78 34 C 62 ${botY.toFixed(2)}, 22 ${botY.toFixed(2)}, 6 34 Z`;
  const upperLidCurve = `M 5 34.4 C 22 ${(topY - 0.6).toFixed(2)}, 62 ${(topY - 0.6).toFixed(2)}, 79 34.4`;
  const lowerLidCurve = `M 8 34.6 C 24 ${(botY + 0.5).toFixed(2)}, 60 ${(botY + 0.5).toFixed(2)}, 76 34.6`;

  return { aperturePath, upperLidCurve, lowerLidCurve };
}

export function AnimatedEyes({ mode = 'auto', onTap }: AnimatedEyesProps) {
  const [colors, setColors] = useState<EyeThemeColors>(() => readEyeThemeColors(mode));

  const leftIrisRef = useRef<SVGGElement | null>(null);
  const rightIrisRef = useRef<SVGGElement | null>(null);
  const leftPupilRef = useRef<SVGCircleElement | null>(null);
  const rightPupilRef = useRef<SVGCircleElement | null>(null);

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

  const animRef = useRef({
    // Start gently closed, then open eyes on mount ("chokh khule dekhbe")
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
    pupilScale: 1,
    targetPupilScale: 1,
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
    state.nextSaccadeMs = nowInit + 780;
    state.nextBlinkMs = nowInit + 3200;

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
      state.targetGazeY = Math.max(-1, Math.min(1, dy * clampedMag)) * 5.2;
      state.pointerActiveUntil = performance.now() + 2200;
    };

    const handlePointerDown = (e: PointerEvent) => {
      handlePointerMove(e);
      state.targetPupilScale = 1.12;
      state.curiosityUntil = performance.now() + 700;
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

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    window.addEventListener('focusin', handleFocusIn, { passive: true });
    window.addEventListener('input', handleInput, { passive: true });

    const applyToDom = () => {
      const { aperturePath, upperLidCurve, lowerLidCurve } = buildLidPaths(state.openness);

      if (leftClipPathRef.current) leftClipPathRef.current.setAttribute('d', aperturePath);
      if (rightClipPathRef.current) rightClipPathRef.current.setAttribute('d', aperturePath);
      if (leftScleraRef.current) leftScleraRef.current.setAttribute('d', aperturePath);
      if (rightScleraRef.current) rightScleraRef.current.setAttribute('d', aperturePath);
      if (leftUpperLidRef.current) leftUpperLidRef.current.setAttribute('d', upperLidCurve);
      if (rightUpperLidRef.current) rightUpperLidRef.current.setAttribute('d', upperLidCurve);
      if (leftLowerLidRef.current) leftLowerLidRef.current.setAttribute('d', lowerLidCurve);
      if (rightLowerLidRef.current) rightLowerLidRef.current.setAttribute('d', lowerLidCurve);

      const gx = state.gazeX;
      const gy = state.gazeY;
      // Subtle stereo convergence when looking close/inward
      const irisTransformL = `translate(${(gx + 0.35).toFixed(2)} ${gy.toFixed(2)})`;
      const irisTransformR = `translate(${(gx - 0.35).toFixed(2)} ${gy.toFixed(2)})`;
      if (leftIrisRef.current) leftIrisRef.current.setAttribute('transform', irisTransformL);
      if (rightIrisRef.current) rightIrisRef.current.setAttribute('transform', irisTransformR);

      const pScale = state.pupilScale.toFixed(3);
      if (leftPupilRef.current) leftPupilRef.current.setAttribute('transform', `scale(${pScale})`);
      if (rightPupilRef.current) rightPupilRef.current.setAttribute('transform', `scale(${pScale})`);

      const browLift = ((state.openness - 1) * 5 + (state.gazeY < -1 ? -1.4 : 0)).toFixed(2);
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
      };
    }

    let rafId = 0;
    let lastTime = performance.now();

    const idleWaypoints: ReadonlyArray<readonly [number, number]> = [
      [0, 0],
      [-7.2, -0.8],
      [7.4, -0.5],
      [0, -1.6],
      [-4.8, 2.8],
      [5.4, 2.2],
      [0, 0],
    ];

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
      lastTime = now;

      const sinceWake = now - state.wakeStartMs;

      // Natural awakening: eyelids open smoothly over the first ~850ms
      if (sinceWake < 180) {
        state.targetOpenness = 0.05;
      } else if (sinceWake < 950) {
        state.targetOpenness = 1.07;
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
          state.nextBlinkMs = now + 3000 + Math.random() * 2800;
        }
      }

      // Idle looking-around gaze when pointer is idle & composer not active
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
        state.targetPupilScale = 1;
      }

      const lidSpeed = state.blinkState !== 'idle' ? 28 : sinceWake < 1000 ? 6.2 : 12;
      state.openness += (state.targetOpenness - state.openness) * (1 - Math.exp(-lidSpeed * dt));

      const gazeFollowSpeed = now < state.pointerActiveUntil ? 14 : 7.5;
      state.gazeX += (state.targetGazeX - state.gazeX) * (1 - Math.exp(-gazeFollowSpeed * dt));
      state.gazeY += (state.targetGazeY - state.gazeY) * (1 - Math.exp(-gazeFollowSpeed * dt));
      state.pupilScale += (state.targetPupilScale - state.pupilScale) * (1 - Math.exp(-10 * dt));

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
    };
  }, []);

  const handleEyeInteraction = () => {
    const state = animRef.current;
    const now = performance.now();
    state.blinkState = 'closing';
    state.doubleBlinkQueued = false;
    state.targetPupilScale = 1.18;
    state.curiosityUntil = now + 900;
    state.tapImpulseUntil = now + 550;
    state.targetGazeX = 0;
    state.targetGazeY = 0;
    state.pointerActiveUntil = now + 1200;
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
        className="w-[74px] sm:w-[86px] h-[54px] sm:h-[62px] overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <clipPath id={clipId}>
            <path
              ref={isLeft ? leftClipPathRef : rightClipPathRef}
              d="M 6 34 C 22 33.4, 62 33.4, 78 34 C 62 34.5, 22 34.5, 6 34 Z"
            />
          </clipPath>

          <radialGradient id={scleraGradId} cx="50%" cy="42%" r="60%">
            <stop offset="0%" stopColor={colors.sclera} />
            <stop offset="78%" stopColor={colors.sclera} />
            <stop offset="100%" stopColor={colors.scleraShade} />
          </radialGradient>

          <radialGradient id={irisGradId} cx="50%" cy="45%" r="54%">
            <stop offset="0%" stopColor={colors.irisInner} />
            <stop offset="68%" stopColor={colors.irisOuter} />
            <stop offset="100%" stopColor={colors.pupil} />
          </radialGradient>
        </defs>

        {/* Expressive brow arc */}
        <path
          ref={isLeft ? leftBrowRef : rightBrowRef}
          d={isLeft ? 'M 14 11 Q 42 4 70 12' : 'M 14 12 Q 42 4 70 11'}
          fill="none"
          stroke={colors.brow}
          strokeOpacity="0.45"
          strokeWidth="1.6"
          strokeLinecap="round"
        />

        {/* Sclera */}
        <path
          ref={isLeft ? leftScleraRef : rightScleraRef}
          d="M 6 34 C 22 33.4, 62 33.4, 78 34 C 62 34.5, 22 34.5, 6 34 Z"
          fill={`url(#${scleraGradId})`}
        />

        {/* Clipped Iris + Pupil + Specular Catchlights */}
        <g clipPath={`url(#${clipId})`}>
          <g ref={isLeft ? leftIrisRef : rightIrisRef} transform="translate(0 0)">
            <g transform="translate(42 34)">
              {/* Iris body */}
              <circle r="13.5" fill={`url(#${irisGradId})`} />

              {/* Subtle radial iris fibers */}
              <g stroke={colors.irisInner} strokeOpacity="0.34" strokeWidth="0.75">
                <line x1="0" y1="-12" x2="0" y2="-7.2" />
                <line x1="6" y1="-10.4" x2="3.6" y2="-6.2" />
                <line x1="10.4" y1="-6" x2="6.2" y2="-3.6" />
                <line x1="12" y1="0" x2="7.2" y2="0" />
                <line x1="10.4" y1="6" x2="6.2" y2="3.6" />
                <line x1="6" y1="10.4" x2="3.6" y2="6.2" />
                <line x1="0" y1="12" x2="0" y2="7.2" />
                <line x1="-6" y1="10.4" x2="-3.6" y2="6.2" />
                <line x1="-10.4" y1="6" x2="-6.2" y2="3.6" />
                <line x1="-12" y1="0" x2="-7.2" y2="0" />
                <line x1="-10.4" y1="-6" x2="-6.2" y2="-3.6" />
                <line x1="-6" y1="-10.4" x2="-3.6" y2="-6.2" />
              </g>

              {/* Pupil */}
              <circle ref={isLeft ? leftPupilRef : rightPupilRef} r="6.4" fill={colors.pupil} />

              {/* Bright specular catchlights */}
              <circle cx="-4.3" cy="-4.3" r="2.7" fill="#FFFFFF" fillOpacity="0.94" />
              <circle cx="3.8" cy="3.6" r="1.1" fill="#FFFFFF" fillOpacity="0.7" />
            </g>
          </g>
        </g>

        {/* Crisp upper & lower eyelid contours */}
        <path
          ref={isLeft ? leftUpperLidRef : rightUpperLidRef}
          d="M 5 34.4 C 22 33.4, 62 33.4, 79 34.4"
          fill="none"
          stroke={colors.lidStroke}
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <path
          ref={isLeft ? leftLowerLidRef : rightLowerLidRef}
          d="M 8 34.6 C 24 35.1, 60 35.1, 76 34.6"
          fill="none"
          stroke={colors.lidCrease}
          strokeOpacity="0.6"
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
      aria-label="Clavion AI Eyes — animated gaze that opens and looks around"
      title="Clavion AI Eyes — move pointer or tap to blink"
      className="group inline-flex items-center justify-center gap-1.5 sm:gap-2 px-2 py-0.5 rounded-2xl cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
    >
      {renderSingleEye('left')}
      {renderSingleEye('right')}
    </div>
  );
}
