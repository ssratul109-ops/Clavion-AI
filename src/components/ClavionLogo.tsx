interface ClavionLogoProps {
  size?: number;
  className?: string;
  active?: boolean;
}

export function ClavionLogo({ size = 26, className = '', active = false }: ClavionLogoProps) {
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
      {/* Precision architectural housing */}
      <rect
        x="2"
        y="2"
        width="32"
        height="32"
        rx="9.5"
        fill="var(--clavion-surface-elevated)"
        stroke="var(--clavion-border-strong)"
        strokeWidth="1.5"
      />
      {/* Open geometric C-aperture */}
      <path
        d="M22.2 11.4C20.5 10.2 18.45 9.5 16.25 9.5C11.14 9.5 7 13.3 7 18C7 22.7 11.14 26.5 16.25 26.5C18.45 26.5 20.5 25.8 22.2 24.6"
        transform="translate(2 0)"
        stroke="var(--clavion-ink)"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      {/* Accent focal node */}
      <circle
        cx="24.5"
        cy="18"
        r="2.7"
        fill="var(--clavion-accent)"
        className={active ? 'animate-clavion-breathe' : ''}
      />
    </svg>
  );
}
