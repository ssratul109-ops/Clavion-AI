import { useEffect, useRef, useState } from 'react';

export type CompanionMood =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'happy'
  | 'curious'
  | 'focused';

interface AnimatedPersonalityProps {
  mood?: CompanionMood;
  /** Optional 0..1 normalized audio amplitude for live mouth & halo sync */
  amplitude?: number;
  size?: number;
  name?: string;
  showLabel?: boolean;
  onClick?: () => void;
  className?: string;
}

const MOOD_LABEL: Record<CompanionMood, string> = {
  idle: 'Ready',
  listening: 'Listening',
  thinking: 'Thinking',
  speaking: 'Speaking',
  happy: 'Happy',
  curious: 'Curious',
  focused: 'Focused',
};

export function AnimatedPersonality({
  mood = 'idle',
  amplitude = 0,
  size = 92,
  name = 'Clavion',
  showLabel = false,
  onClick,
  className = '',
}: AnimatedPersonalityProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [gaze, setGaze] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [blink, setBlink] = useState(false);
  const [wavePhase, setWavePhase] = useState(0);
  const [tapped, setTapped] = useState(false);

  const effectiveMood: CompanionMood = tapped ? 'happy' : mood;

  // Natural blinking loop
  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    let timer = 0;
    const schedule = () => {
      const delay = 2600 + Math.random() * 3400;
      timer = window.setTimeout(() => {
        setBlink(true);
        window.setTimeout(() => setBlink(false), 130);
        schedule();
      }, delay);
    };
    schedule();
    return () => window.clearTimeout(timer);
  }, []);

  // Gentle cursor tracking
  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const onMove = (e: PointerEvent) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = (e.clientX - cx) / Math.max(180, window.innerWidth * 0.45);
      const dy = (e.clientY - cy) / Math.max(160, window.innerHeight * 0.45);
      setGaze({
        x: Math.max(-1, Math.min(1, dx)) * 3.8,
        y: Math.max(-1, Math.min(1, dy)) * 2.6,
      });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  // Animation loop for speaking / listening / thinking cadence
  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;
    if (
      effectiveMood !== 'speaking' &&
      effectiveMood !== 'listening' &&
      effectiveMood !== 'thinking'
    ) {
      return;
    }

    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      setWavePhase((now - start) * 0.0085);
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [effectiveMood]);

  const handleTap = () => {
    setTapped(true);
    window.setTimeout(() => setTapped(false), 900);
    onClick?.();
  };

  // Compute subtle facial geometry from mood
  const eyeScaleY =
    blink
      ? 0.1
      : effectiveMood === 'happy'
        ? 0.35
        : effectiveMood === 'focused'
          ? 0.72
          : effectiveMood === 'curious'
            ? 1.08
            : 1;

  const browOffsetY =
    effectiveMood === 'curious'
      ? -2.8
      : effectiveMood === 'focused'
        ? 1.8
        : effectiveMood === 'thinking'
          ? -1.6
          : effectiveMood === 'happy'
            ? -1.5
            : 0;

  const browTiltRight =
    effectiveMood === 'curious' || effectiveMood === 'thinking' ? -4.5 : 0;

  const speakOpen =
    effectiveMood === 'speaking'
      ? Math.max(0.22, Math.min(1, amplitude > 0.05 ? amplitude * 1.45 : 0.48 + Math.sin(wavePhase * 1.6) * 0.35))
      : 0;

  const headOffsetY =
    effectiveMood === 'speaking'
      ? -Math.sin(wavePhase * 1.1) * 1.8
      : effectiveMood === 'thinking'
        ? Math.sin(wavePhase * 0.45) * 1.4
        : 0;

  const headTilt =
    effectiveMood === 'curious'
      ? -5
      : effectiveMood === 'thinking'
        ? 4
        : effectiveMood === 'happy'
          ? -2.5
          : 0;

  const lookX =
    effectiveMood === 'thinking' ? -2.6 + Math.sin(wavePhase * 0.4) * 1.5 : gaze.x;
  const lookY = effectiveMood === 'thinking' ? -2.4 : gaze.y;

  // Dynamic mouth path
  const mouthPath = (() => {
    if (effectiveMood === 'happy') return 'M 38 64 Q 50 75 62 64';
    if (effectiveMood === 'curious') return 'M 43 66 Q 50 62 56 66';
    if (effectiveMood === 'focused') return 'M 41 66 L 59 66';
    if (effectiveMood === 'thinking') return 'M 42 66 Q 49 63.5 57 65';
    if (effectiveMood === 'listening') return 'M 43 65.5 Q 50 69.5 57 65.5';
    if (effectiveMood === 'speaking') {
      const h = 4 + speakOpen * 9.5;
      return `M 40 65 Q 50 ${(65 - h * 0.32).toFixed(1)} 60 65 Q 50 ${(65 + h).toFixed(1)} 40 65 Z`;
    }
    return 'M 40 65 Q 50 71 60 65';
  })();

  const auraOpacity =
    effectiveMood === 'speaking'
      ? 0.24 + speakOpen * 0.2
      : effectiveMood === 'listening'
        ? 0.22 + Math.sin(wavePhase) * 0.08
        : effectiveMood === 'thinking'
          ? 0.16
          : 0.08;

  const auraScale =
    effectiveMood === 'speaking'
      ? 1 + speakOpen * 0.08
      : effectiveMood === 'listening'
        ? 1 + Math.sin(wavePhase) * 0.04
        : 1;

  return (
    <div
      ref={containerRef}
      className={`inline-flex flex-col items-center gap-1.5 select-none ${className}`}
    >
      <button
        type="button"
        onClick={handleTap}
        aria-label={`${name} companion — ${MOOD_LABEL[effectiveMood]}`}
        title={`${name} · ${MOOD_LABEL[effectiveMood]} (tap to say hi)`}
        style={{ width: size, height: size }}
        className="relative flex items-center justify-center rounded-full cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] transition-transform duration-200 hover:scale-[1.03] active:scale-[0.97]"
      >
        <svg
          viewBox="0 0 100 100"
          className="w-full h-full overflow-visible"
          aria-hidden="true"
        >
          {/* Subtle atmospheric ring matching active mood */}
          <circle
            cx="50"
            cy="50"
            r="46"
            fill="var(--clavion-accent)"
            fillOpacity={auraOpacity}
            style={{
              transform: `scale(${auraScale.toFixed(3)})`,
              transformOrigin: '50px 50px',
              transition: 'fill-opacity 220ms ease',
            }}
          />

          {/* Main ceramic head sphere */}
          <g
            style={{
              transform: `translate(0px, ${headOffsetY.toFixed(2)}px) rotate(${headTilt}deg)`,
              transformOrigin: '50px 50px',
              transition: 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            <circle
              cx="50"
              cy="50"
              r="39"
              fill="var(--clavion-surface)"
              stroke="var(--clavion-border-strong)"
              strokeWidth="1.6"
            />

            {/* Soft top sheen */}
            <ellipse
              cx="42"
              cy="28"
              rx="17"
              ry="7.5"
              fill="var(--clavion-specular)"
              fillOpacity="0.45"
              transform="rotate(-14 42 28)"
            />

            {/* Cheek warmth when happy or speaking */}
            {(effectiveMood === 'happy' || effectiveMood === 'speaking') && (
              <>
                <ellipse cx="26" cy="60" rx="5.5" ry="3.2" fill="var(--clavion-accent)" fillOpacity="0.16" />
                <ellipse cx="74" cy="60" rx="5.5" ry="3.2" fill="var(--clavion-accent)" fillOpacity="0.16" />
              </>
            )}

            {/* Eyebrows */}
            <g
              stroke="var(--clavion-ink)"
              strokeWidth="2.4"
              strokeLinecap="round"
              fill="none"
              strokeOpacity="0.72"
            >
              <path
                d="M 29 37 Q 36 33.5 43 37"
                style={{
                  transform: `translate(0px, ${browOffsetY.toFixed(1)}px)`,
                  transition: 'transform 200ms ease',
                }}
              />
              <path
                d="M 57 37 Q 64 33.5 71 37"
                style={{
                  transform: `translate(0px, ${browOffsetY.toFixed(1)}px) rotate(${browTiltRight}deg)`,
                  transformOrigin: '64px 36px',
                  transition: 'transform 200ms ease',
                }}
              />
            </g>

            {/* Expressive eyes */}
            <g
              style={{
                transform: `translate(${lookX.toFixed(2)}px, ${lookY.toFixed(2)}px)`,
                transition: 'transform 120ms ease-out',
              }}
            >
              {/* Left eye */}
              <g
                style={{
                  transform: `scale(1, ${eyeScaleY.toFixed(2)})`,
                  transformOrigin: '36px 49px',
                  transition: 'transform 110ms ease',
                }}
              >
                {effectiveMood === 'happy' ? (
                  <path
                    d="M 30 50 Q 36 43 42 50"
                    fill="none"
                    stroke="var(--clavion-ink)"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                  />
                ) : (
                  <>
                    <ellipse cx="36" cy="49" rx="5" ry="6.2" fill="var(--clavion-ink)" />
                    <circle cx="34.2" cy="46.6" r="1.65" fill="var(--clavion-surface)" />
                  </>
                )}
              </g>

              {/* Right eye */}
              <g
                style={{
                  transform: `scale(1, ${eyeScaleY.toFixed(2)})`,
                  transformOrigin: '64px 49px',
                  transition: 'transform 110ms ease',
                }}
              >
                {effectiveMood === 'happy' ? (
                  <path
                    d="M 58 50 Q 64 43 70 50"
                    fill="none"
                    stroke="var(--clavion-ink)"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                  />
                ) : (
                  <>
                    <ellipse cx="64" cy="49" rx="5" ry="6.2" fill="var(--clavion-ink)" />
                    <circle cx="62.2" cy="46.6" r="1.65" fill="var(--clavion-surface)" />
                  </>
                )}
              </g>
            </g>

            {/* Mouth */}
            <path
              d={mouthPath}
              fill={effectiveMood === 'speaking' ? 'var(--clavion-ink)' : 'none'}
              fillOpacity={effectiveMood === 'speaking' ? 0.85 : 0}
              stroke="var(--clavion-ink)"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ transition: effectiveMood === 'speaking' ? 'none' : 'd 180ms ease' }}
            />

            {/* Subtle orbiting thought beads when thinking */}
            {effectiveMood === 'thinking' && (
              <g fill="var(--clavion-accent)">
                {[0, 1, 2].map((idx) => {
                  const angle = wavePhase * 0.95 + idx * ((Math.PI * 2) / 3);
                  const cx = 50 + Math.cos(angle) * 44;
                  const cy = 50 + Math.sin(angle) * 44;
                  return <circle key={idx} cx={cx} cy={cy} r={2.2 - idx * 0.35} opacity={0.85 - idx * 0.2} />;
                })}
              </g>
            )}
          </g>
        </svg>
      </button>

      {showLabel && (
        <span className="text-[12px] text-[var(--clavion-ink-muted)] leading-none">
          {name} · {MOOD_LABEL[effectiveMood]}
        </span>
      )}
    </div>
  );
}
