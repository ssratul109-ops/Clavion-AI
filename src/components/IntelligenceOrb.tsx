import type { IntelligenceMode } from '../types/clavion';

interface IntelligenceOrbProps {
  mode: IntelligenceMode;
}

export function IntelligenceOrb({ mode }: IntelligenceOrbProps) {
  return (
    <div className="flex flex-col items-center select-none" data-testid="intelligence-orb">
      <div className="clavion-orb-wrap relative w-[clamp(52px,6.4vh,68px)] h-[clamp(52px,6.4vh,68px)] flex items-center justify-center">
        <svg
          width="80"
          height="80"
          viewBox="0 0 80 80"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          className="relative w-full h-full"
        >
          <g className="animate-clavion-orbit">
            <circle
              cx="40"
              cy="40"
              r="34"
              stroke="var(--clavion-border-strong)"
              strokeWidth="1"
              strokeDasharray="3 5"
            />
            <circle cx="40" cy="6" r="2.2" fill="var(--clavion-accent)" />
          </g>

          <g className="animate-clavion-orbit-reverse">
            <circle
              cx="40"
              cy="40"
              r="24"
              stroke="var(--clavion-accent)"
              strokeOpacity="0.38"
              strokeWidth="1.2"
              strokeDasharray={mode === 'deep_think' ? '14 6' : mode === 'research' ? '4 4' : '22 10'}
            />
            <circle cx="64" cy="40" r="1.8" fill="var(--clavion-ink-muted)" />
          </g>

          <circle
            cx="40"
            cy="40"
            r="14"
            fill="var(--clavion-surface)"
            stroke="var(--clavion-border)"
            strokeWidth="1.25"
          />
          <path
            d="M44.2 34.4C42.9 33.4 41.3 32.8 39.6 32.8C35.5 32.8 32.2 35.9 32.2 40C32.2 44.1 35.5 47.2 39.6 47.2C41.3 47.2 42.9 46.6 44.2 45.6"
            stroke="var(--clavion-ink)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle
            cx="46.2"
            cy="40"
            r="2.3"
            fill="var(--clavion-accent)"
            className="animate-clavion-breathe"
          />
        </svg>
      </div>
    </div>
  );
}
