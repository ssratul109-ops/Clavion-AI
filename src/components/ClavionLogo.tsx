import { useId } from 'react';

interface ClavionLogoProps {
  size?: number;
  className?: string;
  active?: boolean;
  monochrome?: boolean;
}

export function ClavionLogo({
  size = 26,
  className = '',
  active = false,
  monochrome = false,
}: ClavionLogoProps) {
  const uid = useId().replace(/:/g, '');
  const orbGradId = `clavion-orb-grad-${uid}`;
  const wingGradId = `clavion-wing-grad-${uid}`;
  const orbMaskId = `clavion-orb-mask-${uid}`;

  const wingPath =
    'M 12.6 20.1 Q 18.8 13.7 28.6 11.4 Q 20.4 17.5 12.6 20.1 Z';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 text-[var(--clavion-ink)] ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id={orbGradId}
          x1="15.2"
          y1="11.2"
          x2="24.2"
          y2="20.8"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#A5B4FC" />
          <stop offset="46%" stopColor="#5B61DC" />
          <stop offset="100%" stopColor="#312E81" />
        </linearGradient>

        <linearGradient
          id={wingGradId}
          x1="12.6"
          y1="20.1"
          x2="28.6"
          y2="11.4"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.85" />
          <stop offset="55%" stopColor="currentColor" />
          <stop offset="100%" stopColor="#818CF8" />
        </linearGradient>

        {/* Precision halo cut keeps the piercing orbital wing razor-separate from the sphere */}
        <mask id={orbMaskId}>
          <circle cx="19.6" cy="15.9" r="4.65" fill="#FFFFFF" />
          <path
            d={wingPath}
            fill="#000000"
            stroke="#000000"
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
        </mask>
      </defs>

      {/* Machined forward-wing C-crest (5.3px spine tapering cleanly to 2.27px bevels) */}
      <path
        d="M 24.92 7.39 A 12.4 12.4 0 1 0 24.92 24.61 L 23.52 22.82 A 8.9 8.9 0 1 1 23.52 9.18 Z"
        fill="currentColor"
      />

      {/* Sovereign split planetary core + piercing kinetic orbital blade */}
      <g
        className={active ? 'animate-clavion-breathe' : ''}
        style={{ transformOrigin: '19.6px 15.9px' }}
      >
        <circle
          cx="19.6"
          cy="15.9"
          r="4.65"
          fill={monochrome ? 'currentColor' : `url(#${orbGradId})`}
          mask={`url(#${orbMaskId})`}
        />
        <path
          d={wingPath}
          fill={monochrome ? 'currentColor' : `url(#${wingGradId})`}
        />
      </g>
    </svg>
  );
}
