import { useId } from 'react';

interface ClavionLogoProps {
  size?: number;
  className?: string;
  active?: boolean;
  monochrome?: boolean;
}

const ORBIT_A_PATH =
  'M 64.1 64.1 L 61.1 67.2 L 58.7 69.4 L 56.5 71.4 L 54.4 73.2 L 52.4 74.8 L 50.4 76.3 L 48.5 77.6 L 46.6 78.8 L 44.7 79.9 L 42.9 80.9 L 41.1 81.7 L 39.4 82.4 L 37.7 83.0 L 36.1 83.5 L 34.5 83.8 L 32.9 84.0 L 31.4 84.1 L 30.0 84.1 L 28.6 83.9 L 27.2 83.6 L 25.9 83.1 L 24.7 82.5 L 23.4 81.7 L 22.2 80.8 L 20.7 79.3 L 19.2 77.8 L 18.3 76.6 L 17.5 75.3 L 16.9 74.1 L 16.4 72.8 L 16.1 71.4 L 15.9 70.0 L 15.9 68.6 L 16.0 67.1 L 16.2 65.5 L 16.5 63.9 L 17.0 62.3 L 17.6 60.6 L 18.3 58.9 L 19.1 57.1 L 20.1 55.3 L 21.2 53.4 L 22.4 51.5 L 23.7 49.6 L 25.2 47.6 L 26.8 45.6 L 28.6 43.5 L 30.6 41.3 L 32.8 38.9 L 35.9 35.9 L 38.9 32.8 L 41.3 30.6 L 43.5 28.6 L 45.6 26.8 L 47.6 25.2 L 49.6 23.7 L 51.5 22.4 L 53.4 21.2 L 55.3 20.1 L 57.1 19.1 L 58.9 18.3 L 60.6 17.6 L 62.3 17.0 L 63.9 16.5 L 65.5 16.2 L 67.1 16.0 L 68.6 15.9 L 70.0 15.9 L 71.4 16.1 L 72.8 16.4 L 74.1 16.9 L 75.3 17.5 L 76.6 18.3 L 77.8 19.2 L 79.3 20.7 L 80.8 22.2 L 81.7 23.4 L 82.5 24.7 L 83.1 25.9 L 83.6 27.2 L 83.9 28.6 L 84.1 30.0 L 84.1 31.4 L 84.0 32.9 L 83.8 34.5 L 83.5 36.1 L 83.0 37.7 L 82.4 39.4 L 81.7 41.1 L 80.9 42.9 L 79.9 44.7 L 78.8 46.6 L 77.6 48.5 L 76.3 50.4 L 74.8 52.4 L 73.2 54.4 L 71.4 56.5 L 69.4 58.7 L 67.2 61.1 Z';

const ORBIT_B_PATH =
  'M 64.1 35.9 L 67.2 38.9 L 69.4 41.3 L 71.4 43.5 L 73.2 45.6 L 74.8 47.6 L 76.3 49.6 L 77.6 51.5 L 78.8 53.4 L 79.9 55.3 L 80.9 57.1 L 81.7 58.9 L 82.4 60.6 L 83.0 62.3 L 83.5 63.9 L 83.8 65.5 L 84.0 67.1 L 84.1 68.6 L 84.1 70.0 L 83.9 71.4 L 83.6 72.8 L 83.1 74.1 L 82.5 75.3 L 81.7 76.6 L 80.8 77.8 L 79.3 79.3 L 77.8 80.8 L 76.6 81.7 L 75.3 82.5 L 74.1 83.1 L 72.8 83.6 L 71.4 83.9 L 70.0 84.1 L 68.6 84.1 L 67.1 84.0 L 65.5 83.8 L 63.9 83.5 L 62.3 83.0 L 60.6 82.4 L 58.9 81.7 L 57.1 80.9 L 55.3 79.9 L 53.4 78.8 L 51.5 77.6 L 49.6 76.3 L 47.6 74.8 L 45.6 73.2 L 43.5 71.4 L 41.3 69.4 L 38.9 67.2 L 35.9 64.1 L 32.8 61.1 L 30.6 58.7 L 28.6 56.5 L 26.8 54.4 L 25.2 52.4 L 23.7 50.4 L 22.4 48.5 L 21.2 46.6 L 20.1 44.7 L 19.1 42.9 L 18.3 41.1 L 17.6 39.4 L 17.0 37.7 L 16.5 36.1 L 16.2 34.5 L 16.0 32.9 L 15.9 31.4 L 15.9 30.0 L 16.1 28.6 L 16.4 27.2 L 16.9 25.9 L 17.5 24.7 L 18.3 23.4 L 19.2 22.2 L 20.7 20.7 L 22.2 19.2 L 23.4 18.3 L 24.7 17.5 L 25.9 16.9 L 27.2 16.4 L 28.6 16.1 L 30.0 15.9 L 31.4 15.9 L 32.9 16.0 L 34.5 16.2 L 36.1 16.5 L 37.7 17.0 L 39.4 17.6 L 41.1 18.3 L 42.9 19.1 L 44.7 20.1 L 46.6 21.2 L 48.5 22.4 L 50.4 23.7 L 52.4 25.2 L 54.4 26.8 L 56.5 28.6 L 58.7 30.6 L 61.1 32.8 Z';

const CUT_A1 =
  'M 61.7 33.5 L 62.4 34.1 L 65.1 36.8 L 67.2 38.9 L 68.9 40.7 L 70.4 42.4 L 71.8 44.0 L 73.2 45.6 L 74.4 47.1 L 75.5 48.6 L 76.6 50.1 L 77.6 51.5 L 78.5 53.0 L 79.4 54.4 L 80.2 55.7 L 80.9 57.1 L 81.5 58.4 L 82.1 59.7 L 82.6 61.0 L 83.0 62.3 L 83.1 62.7';
const CUT_A2 =
  'M 38.3 66.5 L 37.6 65.9 L 34.9 63.2 L 32.8 61.1 L 31.1 59.3 L 29.6 57.6 L 28.2 56.0 L 26.8 54.4 L 25.6 52.9 L 24.5 51.4 L 23.4 49.9 L 22.4 48.5 L 21.5 47.0 L 20.6 45.6 L 19.8 44.3 L 19.1 42.9 L 18.5 41.6 L 17.9 40.3 L 17.4 39.0 L 17.0 37.7 L 16.9 37.3';
const CUT_B1 =
  'M 66.5 61.7 L 65.9 62.4 L 63.2 65.1 L 61.1 67.2 L 59.3 68.9 L 57.6 70.4 L 56.0 71.8 L 54.4 73.2 L 52.9 74.4 L 51.4 75.5 L 49.9 76.6 L 48.5 77.6 L 47.0 78.5 L 45.6 79.4 L 44.3 80.2 L 42.9 80.9 L 41.6 81.5 L 40.3 82.1 L 39.0 82.6 L 37.7 83.0 L 37.3 83.1';
const CUT_B2 =
  'M 33.5 38.3 L 34.1 37.6 L 36.8 34.9 L 38.9 32.8 L 40.7 31.1 L 42.4 29.6 L 44.0 28.2 L 45.6 26.8 L 47.1 25.6 L 48.6 24.5 L 50.1 23.4 L 51.5 22.4 L 53.0 21.5 L 54.4 20.6 L 55.7 19.8 L 57.1 19.1 L 58.4 18.5 L 59.7 17.9 L 61.0 17.4 L 62.3 17.0 L 62.7 16.9';

export function ClavionLogo({
  size = 26,
  className = '',
  active = false,
}: ClavionLogoProps) {
  const uid = useId().replace(/:/g, '');
  const maskA = `clv-m1-${uid}`;
  const maskB = `clv-m2-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 text-[var(--clavion-ink)] ${className}`}
      aria-hidden="true"
    >
      <defs>
        <mask id={maskA}>
          <rect width="100" height="100" fill="white" />
          <path d={CUT_A1} fill="none" stroke="black" strokeWidth="19.6" strokeLinecap="butt" />
          <path d={CUT_A2} fill="none" stroke="black" strokeWidth="19.6" strokeLinecap="butt" />
        </mask>
        <mask id={maskB}>
          <rect width="100" height="100" fill="white" />
          <path d={CUT_B1} fill="none" stroke="black" strokeWidth="19.6" strokeLinecap="butt" />
          <path d={CUT_B2} fill="none" stroke="black" strokeWidth="19.6" strokeLinecap="butt" />
        </mask>
      </defs>
      <g
        className={active ? 'animate-clavion-breathe' : ''}
        style={{ transformOrigin: '50px 50px' }}
        fill="none"
        stroke="currentColor"
        strokeWidth="11.4"
        strokeLinecap="round"
      >
        <path d={ORBIT_A_PATH} mask={`url(#${maskA})`} />
        <path d={ORBIT_B_PATH} mask={`url(#${maskB})`} />
      </g>
    </svg>
  );
}
