interface ClavionLogoProps {
  size?: number;
  className?: string;
  active?: boolean;
  monochrome?: boolean;
}

const APERTURE_BLADE_PATH =
  'M 15.2 4.1 Q 15.2 3.0 16.3 3.0 A 13 13 0 0 1 28.49 12.4 Q 28.72 13.4 27.6 13.4 L 24.9 13.4 Q 24.05 13.4 23.81 12.4 A 8.6 8.6 0 0 0 16.3 7.41 Q 15.2 7.41 15.2 6.3 Z';

const COMPASS_CORE_PATH =
  'M 16 9.9 C 16.55 14.35 17.65 15.45 22.1 16 C 17.65 16.55 16.55 17.65 16 22.1 C 15.45 17.65 14.35 16.55 9.9 16 C 14.35 15.45 15.45 14.35 16 9.9 Z';

export function ClavionLogo({
  size = 26,
  className = '',
  active = false,
}: ClavionLogoProps) {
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
      <g
        className={active ? 'animate-clavion-breathe' : ''}
        style={{ transformOrigin: '16px 16px' }}
      >
        <path d={APERTURE_BLADE_PATH} fill="currentColor" />
        <path d={APERTURE_BLADE_PATH} fill="currentColor" transform="rotate(90 16 16)" />
        <path d={APERTURE_BLADE_PATH} fill="currentColor" transform="rotate(180 16 16)" />
        <path d={APERTURE_BLADE_PATH} fill="currentColor" transform="rotate(270 16 16)" />
        <path d={COMPASS_CORE_PATH} fill="currentColor" />
      </g>
    </svg>
  );
}
