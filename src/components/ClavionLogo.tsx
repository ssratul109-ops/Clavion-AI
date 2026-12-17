import { useId } from 'react';

interface ClavionLogoProps {
  size?: number;
  className?: string;
  active?: boolean;
}

export function ClavionLogo({ size = 26, className = '', active = false }: ClavionLogoProps) {
  const uid = useId().replace(/:/g, '');
  const earthClipId = `clavion-earth-clip-${uid}`;
  const oceanGradId = `clavion-ocean-grad-${uid}`;
  const atmoGradId = `clavion-atmo-grad-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <defs>
        <clipPath id={earthClipId}>
          <circle cx="24.4" cy="18" r="3.65" />
        </clipPath>
        <radialGradient id={oceanGradId} cx="36%" cy="32%" r="72%">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="48%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#0C2D6B" />
        </radialGradient>
        <radialGradient id={atmoGradId} cx="32%" cy="28%" r="70%">
          <stop offset="0%" stopColor="#E0F2FE" stopOpacity="0.65" />
          <stop offset="55%" stopColor="#38BDF8" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#020617" stopOpacity="0.28" />
        </radialGradient>
      </defs>

      {/* Arcane obsidian seal */}
      <rect
        x="2"
        y="2"
        width="32"
        height="32"
        rx="9.5"
        fill="var(--clavion-surface-elevated)"
        stroke="var(--clavion-border-strong)"
        strokeWidth="1.4"
      />

      {/* Subtle inner sigil diamond */}
      <path
        d="M18 5.2 L30.8 18 L18 30.8 L5.2 18 Z"
        stroke="var(--clavion-accent)"
        strokeOpacity={active ? '0.68' : '0.28'}
        strokeWidth="0.9"
      />

      {/* Open geometric crescent / C-aperture */}
      <path
        d="M21.8 11.2C20.1 10.05 18.1 9.4 15.95 9.4C10.95 9.4 6.9 13.25 6.9 18C6.9 22.75 10.95 26.6 15.95 26.6C18.1 26.6 20.1 25.95 21.8 24.8"
        transform="translate(1.8 0)"
        stroke="var(--clavion-ink)"
        strokeWidth="2.35"
        strokeLinecap="round"
      />

      {/* Planet Earth nested inside the C's chest */}
      <g className={active ? 'animate-clavion-breathe' : ''} style={{ transformOrigin: '24.4px 18px' }}>
        <circle cx="24.4" cy="18" r="3.65" fill={`url(#${oceanGradId})`} />

        <g clipPath={`url(#${earthClipId})`}>
          {/* Continents */}
          <path
            d="M21.6 15.4 C22.5 14.9, 23.4 15.5, 23.3 16.5 C23.2 17.2, 22.6 17.6, 22.8 18.4 C23.0 19.3, 22.3 20.4, 21.7 20.7 L20.8 19.2 Z"
            fill="#34D399"
          />
          <path
            d="M24.2 14.9 C25.4 14.6, 26.9 15.2, 27.5 16.4 C27.8 17.1, 26.9 17.8, 26.2 17.6 C25.6 17.4, 25.2 18.1, 25.8 18.9 C26.2 19.5, 25.6 20.8, 24.8 20.9 C24.3 20.9, 24.0 19.8, 24.3 18.9 C24.6 18.1, 23.8 17.5, 24.0 16.4 Z"
            fill="#22C55E"
          />
          <path
            d="M26.8 18.8 C27.5 18.6, 28.0 19.3, 27.7 20.1 C27.3 20.7, 26.5 20.3, 26.5 19.6 Z"
            fill="#4ADE80"
          />
          {/* Polar ice & soft cloud wisp */}
          <path
            d="M22.2 14.7 Q24.4 15.2 26.6 14.7 L26.6 14.0 L22.2 14.0 Z"
            fill="#F0F9FF"
            fillOpacity="0.85"
          />
          <path
            d="M21.9 17.3 Q24.0 16.8 26.4 17.5"
            stroke="#FFFFFF"
            strokeOpacity="0.55"
            strokeWidth="0.45"
            strokeLinecap="round"
            fill="none"
          />
          {/* Atmospheric shading */}
          <circle cx="24.4" cy="18" r="3.65" fill={`url(#${atmoGradId})`} />
        </g>

        {/* Crisp planetary horizon rim */}
        <circle
          cx="24.4"
          cy="18"
          r="3.65"
          stroke="#93C5FD"
          strokeOpacity="0.72"
          strokeWidth="0.55"
        />
      </g>
    </svg>
  );
}
