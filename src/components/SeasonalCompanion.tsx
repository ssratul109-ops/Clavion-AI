import { useId, useState, type CSSProperties } from 'react';
import type {
  SeasonalButtonCharm,
  SeasonalEvent,
  SeasonalLedgeStyle,
  SeasonalMascotType,
} from '../data/seasonalEvents';

export function dispatchSeasonalBurstAt(clientX: number, clientY: number, event: SeasonalEvent) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent('clavion:seasonal-burst', {
      detail: {
        clientX,
        clientY,
        style: event.burstStyle,
        intensity: 1.25,
      },
    }),
  );
}

interface MascotSvgProps {
  mascot: SeasonalMascotType;
  accent: string;
  accentSecondary: string;
  className?: string;
}

/**
 * Dimensional, studio-shaded kawaii companion peeking over the Composer's top rim.
 * Multi-stop SVG gradients, glossy eye highlights, cast paw shadows, and GPU micro-animations.
 */
export function SeasonalMascotSvg({
  mascot,
  accent,
  accentSecondary,
  className = 'w-15 h-13',
}: MascotSvgProps) {
  const uid = useId().replace(/:/g, '');

  const renderEyes = (cxLeft = 24, cxRight = 40, cy = 31.5) => (
    <g className="clavion-pet-eyes" style={{ transformOrigin: `32px ${cy}px` }}>
      <circle cx={cxLeft} cy={cy} r="2.8" fill="#0F172A" />
      <circle cx={cxRight} cy={cy} r="2.8" fill="#0F172A" />
      <circle cx={cxLeft - 0.85} cy={cy - 0.95} r="1.05" fill="#FFFFFF" />
      <circle cx={cxRight - 0.85} cy={cy - 0.95} r="1.05" fill="#FFFFFF" />
      <circle cx={cxLeft + 0.8} cy={cy + 0.9} r="0.45" fill="#FFFFFF" opacity="0.7" />
      <circle cx={cxRight + 0.8} cy={cy + 0.9} r="0.45" fill="#FFFFFF" opacity="0.7" />
      <ellipse cx={cxLeft - 4.4} cy={cy + 3.2} rx="3.4" ry="1.9" fill="#FDA4AF" opacity="0.78" />
      <ellipse cx={cxRight + 4.4} cy={cy + 3.2} rx="3.4" ry="1.9" fill="#FDA4AF" opacity="0.78" />
    </g>
  );

  const renderPaws = (fill = '#F8FAFC', stroke = '#94A3B8') => (
    <g className="clavion-pet-paws">
      <ellipse cx="18" cy="51.2" rx="6" ry="2.6" fill="rgba(15,23,42,0.22)" />
      <ellipse cx="46" cy="51.2" rx="6" ry="2.6" fill="rgba(15,23,42,0.22)" />
      <ellipse cx="18" cy="49.5" rx="5.6" ry="3.8" fill={fill} stroke={stroke} strokeWidth="0.95" />
      <ellipse cx="46" cy="49.5" rx="5.6" ry="3.8" fill={fill} stroke={stroke} strokeWidth="0.95" />
      <ellipse cx="17.2" cy="48.2" rx="2.6" ry="1.1" fill="#FFFFFF" opacity="0.55" />
      <ellipse cx="45.2" cy="48.2" rx="2.6" ry="1.1" fill="#FFFFFF" opacity="0.55" />
    </g>
  );

  return (
    <svg
      viewBox="0 0 64 56"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${className} overflow-visible select-none`}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`${uid}-slate`} cx="35%" cy="30%" r="72%">
          <stop offset="0%" stopColor="#334155" />
          <stop offset="65%" stopColor="#1E293B" />
          <stop offset="100%" stopColor="#0F172A" />
        </radialGradient>
        <radialGradient id={`${uid}-snow`} cx="38%" cy="28%" r="75%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="72%" stopColor="#F1F5F9" />
          <stop offset="100%" stopColor="#CBD5E1" />
        </radialGradient>
        <linearGradient id={`${uid}-knit`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="55%" stopColor="#0EA5E9" />
          <stop offset="100%" stopColor="#0369A1" />
        </linearGradient>
        <linearGradient id={`${uid}-gold`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
      </defs>

      {mascot === 'penguin' && (
        <g>
          {/* Dimensional chubby winter penguin with icy sky-blue beanie & scarf (Zero Christmas) */}
          <ellipse cx="32" cy="37" rx="19" ry="17.5" fill={`url(#${uid}-slate)`} />
          <ellipse cx="32" cy="38.5" rx="13.8" ry="13.8" fill={`url(#${uid}-snow)`} />
          {/* Glossy flippers */}
          <ellipse cx="12.2" cy="38.5" rx="4.2" ry="8.4" transform="rotate(14 12.2 38.5)" fill={`url(#${uid}-slate)`} />
          <ellipse cx="51.8" cy="38.5" rx="4.2" ry="8.4" transform="rotate(-14 51.8 38.5)" fill={`url(#${uid}-slate)`} />
          {/* Ribbed icy-blue knitted winter hat & pom-pom */}
          <g className="clavion-pet-sway" style={{ transformOrigin: '32px 22px' }}>
            <path d="M16 23.5 C17 10.5, 47 10.5, 48 23.5 Z" fill={`url(#${uid}-knit)`} />
            <path d="M22 14.5 C26 18.5, 38 18.5, 42 14.5" stroke="#E0F2FE" strokeWidth="1.9" strokeLinecap="round" opacity="0.82" />
            <rect x="14.5" y="20.5" width="35" height="6.4" rx="3.2" fill={`url(#${uid}-snow)`} stroke="#BAE6FD" strokeWidth="0.9" />
            <line x1="21" y1="21.5" x2="21" y2="25.8" stroke="#CBD5E1" strokeWidth="1" />
            <line x1="28" y1="21.5" x2="28" y2="25.8" stroke="#CBD5E1" strokeWidth="1" />
            <line x1="36" y1="21.5" x2="36" y2="25.8" stroke="#CBD5E1" strokeWidth="1" />
            <line x1="43" y1="21.5" x2="43" y2="25.8" stroke="#CBD5E1" strokeWidth="1" />
            <circle cx="32" cy="9.5" r="4.5" fill={`url(#${uid}-snow)`} stroke="#BAE6FD" strokeWidth="0.9" />
          </g>
          {renderEyes(24.5, 39.5, 32)}
          <path d="M29 34.5 Q32 32.8 35 34.5 L32 38.4 Z" fill={`url(#${uid}-gold)`} />
          {/* Cozy layered scarf */}
          <path d="M16 42.5 Q32 47 48 42.5 Q47 47.6 32 49.2 Q17 47.6 16 42.5 Z" fill="#38BDF8" />
          <rect x="37" y="44" width="6.6" height="8.2" rx="2.5" transform="rotate(-10 37 44)" fill="#0284C7" />
          {renderPaws('#F8FAFC', '#94A3B8')}
        </g>
      )}

      {mascot === 'snowman' && (
        <g>
          <circle cx="32" cy="40" r="16" fill={`url(#${uid}-snow)`} stroke="#CBD5E1" strokeWidth="1" />
          <circle cx="32" cy="27" r="13.2" fill={`url(#${uid}-snow)`} stroke="#CBD5E1" strokeWidth="1" />
          <g className="clavion-pet-sway" style={{ transformOrigin: '32px 17px' }}>
            <path d="M20 18 C21 8, 43 8, 44 18 Z" fill={`url(#${uid}-knit)`} />
            <rect x="18.5" y="16" width="27" height="5.2" rx="2.6" fill="#E0F2FE" />
            <circle cx="32" cy="7.5" r="3.8" fill={`url(#${uid}-snow)`} stroke="#BAE6FD" strokeWidth="0.9" />
          </g>
          {renderEyes(26, 38, 27)}
          <path d="M31.5 29 L38.8 31.2 L31.5 32.8 Z" fill="#F97316" />
          <path d="M19 37.5 Q32 41.5 45 37.5 L44 41.5 Q32 45.2 20 41.5 Z" fill="#38BDF8" />
          <rect x="20.5" y="39.5" width="5.5" height="9" rx="2.2" transform="rotate(8 20.5 39.5)" fill="#0284C7" />
          {renderPaws('#FFFFFF', '#CBD5E1')}
        </g>
      )}

      {mascot === 'arctic_fox' && (
        <g>
          <path d="M16 26 L12 10 L26 18 Z" fill={`url(#${uid}-snow)`} stroke="#CBD5E1" strokeWidth="1" />
          <path d="M15.5 22 L14 13.5 L22 18.5 Z" fill="#FDBA74" opacity="0.68" />
          <path d="M48 26 L52 10 L38 18 Z" fill={`url(#${uid}-snow)`} stroke="#CBD5E1" strokeWidth="1" />
          <path d="M48.5 22 L50 13.5 L42 18.5 Z" fill="#FDBA74" opacity="0.68" />
          <ellipse cx="32" cy="34.5" rx="18" ry="15.8" fill={accent === '#D97706' ? '#FB923C' : `url(#${uid}-snow)`} stroke="#CBD5E1" strokeWidth="1" />
          <path d="M15 34.5 Q24 44.5 32 46.5 Q40 44.5 49 34.5 Q46 47.5 32 49.5 Q18 47.5 15 34.5 Z" fill="#FFFFFF" />
          {renderEyes(24.5, 39.5, 30)}
          <circle cx="32" cy="34.8" r="2.2" fill="#1E293B" />
          <path d="M29.8 38 Q32 40 34.2 38" stroke="#334155" strokeWidth="1.3" strokeLinecap="round" />
          <path d="M16 42 Q32 45.8 48 42 Q46 46.5 32 48 Q18 46.5 16 42 Z" fill={accent} />
          {renderPaws('#FFFFFF', '#CBD5E1')}
        </g>
      )}

      {mascot === 'snow_bunny' && (
        <g>
          <g className="clavion-pet-sway" style={{ transformOrigin: '24px 20px' }}>
            <ellipse cx="22.5" cy="13" rx="5" ry="11.5" transform="rotate(-10 22.5 13)" fill={`url(#${uid}-snow)`} stroke="#CBD5E1" strokeWidth="1" />
            <ellipse cx="22.5" cy="14" rx="2.6" ry="7.5" transform="rotate(-10 22.5 14)" fill="#FBCFE8" />
          </g>
          <g className="clavion-pet-sway" style={{ transformOrigin: '40px 20px' }}>
            <ellipse cx="41.5" cy="13" rx="5" ry="11.5" transform="rotate(10 41.5 13)" fill={`url(#${uid}-snow)`} stroke="#CBD5E1" strokeWidth="1" />
            <ellipse cx="41.5" cy="14" rx="2.6" ry="7.5" transform="rotate(10 41.5 14)" fill="#FBCFE8" />
          </g>
          <ellipse cx="32" cy="36" rx="17.5" ry="15" fill={`url(#${uid}-snow)`} stroke="#CBD5E1" strokeWidth="1" />
          {renderEyes(24.5, 39.5, 32.5)}
          <ellipse cx="32" cy="35.6" rx="2" ry="1.4" fill="#F472B6" />
          <path d="M29.8 38.2 Q32 40.2 34.2 38.2" stroke="#64748B" strokeWidth="1.3" strokeLinecap="round" />
          <circle cx="44" cy="21" r="3.4" fill={accent} />
          <circle cx="44" cy="21" r="1.4" fill="#FEF08A" />
          {renderPaws('#FFFFFF', '#CBD5E1')}
        </g>
      )}

      {mascot === 'kitty' && (
        <g>
          <path d="M16 26 L14 11 L27 19 Z" fill="#FFFBEB" stroke="#E2E8F0" strokeWidth="1" />
          <path d="M17 23 L16 14.5 L24 19.5 Z" fill="#FDA4AF" opacity="0.72" />
          <path d="M48 26 L50 11 L37 19 Z" fill="#FFFBEB" stroke="#E2E8F0" strokeWidth="1" />
          <path d="M47 23 L48 14.5 L40 19.5 Z" fill="#FDA4AF" opacity="0.72" />
          <ellipse cx="32" cy="35" rx="17.5" ry="15.5" fill="#FFFBEB" stroke="#E5E7EB" strokeWidth="1" />
          <path d="M32 20 L32 24 M28 21 L29 24.5 M36 21 L35 24.5" stroke="#F59E0B" strokeWidth="1.6" strokeLinecap="round" opacity="0.7" />
          {renderEyes(24.5, 39.5, 32)}
          <path d="M30.4 35.2 L33.6 35.2 L32 37 Z" fill="#FB7185" />
          <path d="M29 38.2 Q30.5 40 32 38.4 Q33.5 40 35 38.2" stroke="#52525B" strokeWidth="1.3" strokeLinecap="round" />
          <path d="M13 33 L19 34 M13 37 L19 36.5 M51 33 L45 34 M51 37 L45 36.5" stroke="#94A3B8" strokeWidth="1.1" strokeLinecap="round" />
          <path d="M19 44 Q32 47 45 44" stroke={accent} strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="32" cy="46.5" r="2.8" fill={`url(#${uid}-gold)`} />
          {renderPaws('#FFFBEB', '#D1D5DB')}
        </g>
      )}

      {mascot === 'frog' && (
        <g>
          <circle cx="22.5" cy="21.5" r="6.8" fill="#4ADE80" stroke="#16A34A" strokeWidth="1" />
          <circle cx="41.5" cy="21.5" r="6.8" fill="#4ADE80" stroke="#16A34A" strokeWidth="1" />
          <ellipse cx="32" cy="36" rx="18.5" ry="14" fill="#4ADE80" stroke="#16A34A" strokeWidth="1" />
          <ellipse cx="32" cy="40.5" rx="13.5" ry="8.5" fill="#DCFCE7" />
          <path d="M15 41 Q32 45 49 41 L47 46.5 Q32 49.5 17 46.5 Z" fill="#FACC15" />
          {renderEyes(22.5, 41.5, 21.5)}
          <path d="M27.5 34.5 Q32 38 36.5 34.5" stroke="#14532D" strokeWidth="1.6" strokeLinecap="round" />
          {renderPaws('#4ADE80', '#16A34A')}
        </g>
      )}

      {mascot === 'owl' && (
        <g>
          <path d="M17 21 L12 13 L23 17 Z" fill={accent} />
          <path d="M47 21 L52 13 L41 17 Z" fill={accent} />
          <ellipse cx="32" cy="34" rx="17.5" ry="16.5" fill={accent} />
          <ellipse cx="32" cy="38.5" rx="12" ry="11" fill="#FEF3C7" />
          <circle cx="24.5" cy="29.5" r="6.4" fill="#FFFFFF" />
          <circle cx="39.5" cy="29.5" r="6.4" fill="#FFFFFF" />
          {renderEyes(24.5, 39.5, 29.5)}
          <path d="M29.5 32.5 L34.5 32.5 L32 36 Z" fill={`url(#${uid}-gold)`} />
          {renderPaws('#FEF3C7', '#D97706')}
        </g>
      )}

      {mascot === 'squirrel' && (
        <g>
          <path d="M44 43 C57 42, 60 22, 49 17 C43 15, 42 23, 45 27" fill="#EA580C" stroke="#C2410C" strokeWidth="1" />
          <path d="M19 23 L16 12 L25 18 Z" fill="#EA580C" />
          <path d="M41 23 L44 12 L35 18 Z" fill="#EA580C" />
          <ellipse cx="30" cy="35" rx="16.5" ry="15" fill="#F97316" />
          <ellipse cx="30" cy="39" rx="11.5" ry="10.5" fill="#FFEDD5" />
          {renderEyes(23.5, 36.5, 31.5)}
          <circle cx="30" cy="35" r="2" fill="#7C2D12" />
          <path d="M28 38 Q30 40 32 38" stroke="#7C2D12" strokeWidth="1.3" strokeLinecap="round" />
          {renderPaws('#FFEDD5', '#EA580C')}
        </g>
      )}

      {mascot === 'hedgehog' && (
        <g>
          <path d="M13 38 L10 30 L16 25 L16 16 L24 16 L32 10 L40 16 L48 16 L48 25 L54 30 L51 38 Z" fill="#78350F" />
          <ellipse cx="32" cy="36" rx="16" ry="14" fill="#FDE68A" />
          {renderEyes(25, 39, 32)}
          <circle cx="32" cy="36" r="2.2" fill="#451A03" />
          <path d="M30 39 Q32 41 34 39" stroke="#451A03" strokeWidth="1.3" strokeLinecap="round" />
          {renderPaws('#FDE68A', '#B45309')}
        </g>
      )}

      {mascot === 'panda' && (
        <g>
          <circle cx="17" cy="18" r="6" fill="#18181B" />
          <circle cx="47" cy="18" r="6" fill="#18181B" />
          <ellipse cx="32" cy="34.5" rx="18" ry="16" fill={`url(#${uid}-snow)`} stroke="#CBD5E1" strokeWidth="1" />
          <ellipse cx="24" cy="31" rx="5.5" ry="6.5" transform="rotate(-14 24 31)" fill="#18181B" />
          <ellipse cx="40" cy="31" rx="5.5" ry="6.5" transform="rotate(14 40 31)" fill="#18181B" />
          <g className="clavion-pet-eyes" style={{ transformOrigin: '32px 31px' }}>
            <circle cx="24.4" cy="30.5" r="2.2" fill="#FFFFFF" />
            <circle cx="39.6" cy="30.5" r="2.2" fill="#FFFFFF" />
            <circle cx="24.6" cy="30.5" r="1.1" fill="#18181B" />
            <circle cx="39.4" cy="30.5" r="1.1" fill="#18181B" />
          </g>
          <ellipse cx="19.5" cy="36" rx="2.8" ry="1.6" fill="#FDA4AF" opacity="0.82" />
          <ellipse cx="44.5" cy="36" rx="2.8" ry="1.6" fill="#FDA4AF" opacity="0.82" />
          <ellipse cx="32" cy="36" rx="2.6" ry="1.8" fill="#18181B" />
          <path d="M29.5 39 Q32 41 34.5 39" stroke="#18181B" strokeWidth="1.3" strokeLinecap="round" />
          {renderPaws('#18181B', '#09090B')}
        </g>
      )}

      {mascot === 'bear' && (
        <g>
          <circle cx="17.5" cy="18.5" r="5.8" fill="#92400E" />
          <circle cx="17.5" cy="18.5" r="3" fill="#FDE68A" />
          <circle cx="46.5" cy="18.5" r="5.8" fill="#92400E" />
          <circle cx="46.5" cy="18.5" r="3" fill="#FDE68A" />
          <ellipse cx="32" cy="34.5" rx="18" ry="16" fill="#B45309" />
          <ellipse cx="32" cy="37" rx="7.5" ry="5.8" fill="#FDE68A" />
          {renderEyes(24, 40, 30.5)}
          <ellipse cx="32" cy="35" rx="2.6" ry="1.8" fill="#451A03" />
          <path d="M29.5 38 Q32 40 34.5 38" stroke="#451A03" strokeWidth="1.3" strokeLinecap="round" />
          {renderPaws('#B45309', '#78350F')}
        </g>
      )}

      {mascot === 'bee' && (
        <g>
          <ellipse cx="14" cy="28" rx="7" ry="4.5" transform="rotate(-24 14 28)" fill="#E0F2FE" opacity="0.9" stroke="#7DD3FC" strokeWidth="1" />
          <ellipse cx="50" cy="28" rx="7" ry="4.5" transform="rotate(24 50 28)" fill="#E0F2FE" opacity="0.9" stroke="#7DD3FC" strokeWidth="1" />
          <circle cx="25" cy="14" r="2.2" fill="#18181B" />
          <path d="M27 19 Q26 15 25 14" stroke="#18181B" strokeWidth="1.4" />
          <circle cx="39" cy="14" r="2.2" fill="#18181B" />
          <path d="M37 19 Q38 15 39 14" stroke="#18181B" strokeWidth="1.4" />
          <ellipse cx="32" cy="34.5" rx="17" ry="15.5" fill="#FACC15" />
          <path d="M18 41 Q32 44.5 46 41 L45 44.8 Q32 48 19 44.8 Z" fill="#18181B" />
          {renderEyes(24.5, 39.5, 31.5)}
          <path d="M29.5 35.5 Q32 37.5 34.5 35.5" stroke="#18181B" strokeWidth="1.4" strokeLinecap="round" />
          {renderPaws('#FACC15', '#CA8A04')}
        </g>
      )}

      {mascot === 'deer' && (
        <g>
          <path d="M21 19 L17 9 M19 14 L14 13 M43 19 L47 9 M45 14 L50 13" stroke="#F59E0B" strokeWidth="2.2" strokeLinecap="round" />
          <ellipse cx="18" cy="21" rx="5" ry="2.8" transform="rotate(-20 18 21)" fill="#D97706" />
          <ellipse cx="46" cy="21" rx="5" ry="2.8" transform="rotate(20 46 21)" fill="#D97706" />
          <ellipse cx="32" cy="35" rx="16.5" ry="15" fill="#D97706" />
          <ellipse cx="32" cy="38.5" rx="10" ry="8" fill="#FEF3C7" />
          {renderEyes(24.5, 39.5, 31)}
          <circle cx="32" cy="35.5" r="2.2" fill="#451A03" />
          {renderPaws('#FEF3C7', '#D97706')}
        </g>
      )}

      {mascot === 'bird' && (
        <g>
          <path d="M30 14 Q32 8 36 12 Q34 15 32 17 Z" fill={accent} />
          <ellipse cx="13.5" cy="36" rx="4.5" ry="7.5" transform="rotate(18 13.5 36)" fill={accentSecondary} />
          <ellipse cx="50.5" cy="36" rx="4.5" ry="7.5" transform="rotate(-18 50.5 36)" fill={accentSecondary} />
          <ellipse cx="32" cy="34.5" rx="17" ry="15.5" fill={`url(#${uid}-snow)`} stroke="#CBD5E1" strokeWidth="1" />
          <ellipse cx="32" cy="40" rx="12.5" ry="9" fill="#E0F2FE" />
          {renderEyes(24.5, 39.5, 31)}
          <path d="M29.5 33.8 L34.5 33.8 L32 37 Z" fill={`url(#${uid}-gold)`} />
          {renderPaws('#F8FAFC', '#CBD5E1')}
        </g>
      )}

      {mascot === 'tiger' && (
        <g>
          <circle cx="17.5" cy="18.5" r="5.5" fill="#F97316" />
          <circle cx="46.5" cy="18.5" r="5.5" fill="#F97316" />
          <ellipse cx="32" cy="34.5" rx="18" ry="16" fill="#FB923C" />
          <path d="M32 19 L32 23 M28 20 L29 23.5 M36 20 L35 23.5 M16 32 L20 32.5 M48 32 L44 32.5" stroke="#18181B" strokeWidth="1.8" strokeLinecap="round" />
          <ellipse cx="32" cy="38" rx="8" ry="6" fill="#FFF7ED" />
          {renderEyes(24.5, 39.5, 31.5)}
          <path d="M30.2 35.5 L33.8 35.5 L32 37.5 Z" fill="#18181B" />
          {renderPaws('#FFF7ED', '#EA580C')}
        </g>
      )}
    </svg>
  );
}

/**
 * Dimensional sculpted ledge trim hugging the top lip of `.clavion-composer-shell`.
 */
export function ComposerLedgeTrim({
  ledgeStyle,
  accent,
  accentSecondary,
  isDark,
}: {
  ledgeStyle: SeasonalLedgeStyle;
  accent: string;
  accentSecondary: string;
  isDark: boolean;
}) {
  const uid = useId().replace(/:/g, '');

  if (ledgeStyle === 'snow_drift') {
    const fillMid = isDark ? '#F1F5F9' : '#FFFFFF';
    const fillShadow = isDark ? '#BFDBFE' : '#CBD5E1';
    return (
      <svg
        viewBox="0 0 720 28"
        preserveAspectRatio="none"
        className="w-full h-[20px] block select-none drop-shadow-[0_2px_4px_rgba(15,23,42,0.18)]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`${uid}-snow`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="68%" stopColor={fillMid} />
            <stop offset="100%" stopColor={fillShadow} stopOpacity="0.95" />
          </linearGradient>
        </defs>
        {/* Left sculpted snowbank under the peeking penguin */}
        <path
          d="M10 23 C26 7, 56 5, 86 11 C112 16, 136 9, 166 17 C186 21, 200 22, 212 23 Z"
          fill={`url(#${uid}-snow)`}
        />
        <path
          d="M14 23 C36 21, 90 19, 164 21 C188 22, 202 23, 210 23 Z"
          fill={fillShadow}
          opacity="0.45"
        />
        {/* Soft center curve snow puff */}
        <path
          d="M276 23 C300 13, 330 11, 360 16 C384 20, 408 14, 434 23 Z"
          fill={`url(#${uid}-snow)`}
          opacity="0.95"
        />
        {/* Right fluffy snow mound */}
        <path
          d="M522 23 C548 15, 578 8, 610 12 C636 16, 672 7, 706 20 L710 23 Z"
          fill={`url(#${uid}-snow)`}
        />
        {/* Twinkling ice diamond glints */}
        <path d="M96 4 L97.5 7 L100.5 8.5 L97.5 10 L96 13 L94.5 10 L91.5 8.5 L94.5 7 Z" fill="#E0F2FE" opacity="0.9" />
        <path d="M622 4 L623.3 6.6 L626 7.8 L623.3 9 L622 11.6 L620.7 9 L618 7.8 L620.7 6.6 Z" fill="#FFFFFF" opacity="0.9" />
      </svg>
    );
  }

  if (ledgeStyle === 'frost_icicles') {
    return (
      <svg
        viewBox="0 0 720 26"
        preserveAspectRatio="none"
        className="w-full h-[18px] block select-none"
        aria-hidden="true"
      >
        <path
          d="M16 19 Q70 7 132 15 Q186 20 224 19 Z"
          fill={isDark ? '#E0F2FE' : '#BAE6FD'}
          opacity="0.9"
        />
        <path
          d="M520 19 Q590 7 654 14 Q688 18 706 19 Z"
          fill={isDark ? '#E0F2FE' : '#BAE6FD'}
          opacity="0.9"
        />
        <polygon points="48,16 54,25 60,16" fill="#7DD3FC" opacity="0.88" />
        <polygon points="94,14 99,23 104,14" fill="#BAE6FD" opacity="0.92" />
        <polygon points="622,15 628,25 634,15" fill="#7DD3FC" opacity="0.88" />
        <polygon points="664,16 669,23 674,16" fill="#BAE6FD" opacity="0.92" />
      </svg>
    );
  }

  if (ledgeStyle === 'cherry_petals') {
    return (
      <svg
        viewBox="0 0 720 24"
        preserveAspectRatio="none"
        className="w-full h-[16px] block select-none"
        aria-hidden="true"
      >
        {[46, 86, 134, 346, 580, 628, 672].map((cx, idx) => (
          <g key={cx} transform={`translate(${cx}, ${idx % 2 === 0 ? 12 : 14})`}>
            <circle cx="-3.2" cy="0" r="3.2" fill={idx % 2 === 0 ? '#F9A8D4' : '#F472B6'} />
            <circle cx="3.2" cy="0" r="3.2" fill={idx % 2 === 0 ? '#FBCFE8' : '#F9A8D4'} />
            <circle cx="0" cy="-3.2" r="3.2" fill="#FDF2F8" />
            <circle cx="0" cy="0" r="1.4" fill="#FDE047" />
          </g>
        ))}
      </svg>
    );
  }

  if (ledgeStyle === 'rain_drops') {
    return (
      <svg
        viewBox="0 0 720 24"
        preserveAspectRatio="none"
        className="w-full h-[16px] block select-none"
        aria-hidden="true"
      >
        {[58, 118, 174, 360, 548, 614, 668].map((cx, idx) => (
          <g key={cx} transform={`translate(${cx}, ${idx % 2 === 0 ? 13 : 15})`}>
            <ellipse cx="0" cy="0" rx="5.8" ry="3.3" fill={isDark ? '#7DD3FC' : '#38BDF8'} opacity="0.78" />
            <circle cx="-1.6" cy="-1.1" r="1.3" fill="#FFFFFF" opacity="0.95" />
          </g>
        ))}
      </svg>
    );
  }

  if (ledgeStyle === 'autumn_leaves') {
    return (
      <svg
        viewBox="0 0 720 24"
        preserveAspectRatio="none"
        className="w-full h-[16px] block select-none"
        aria-hidden="true"
      >
        {[52, 98, 146, 355, 574, 620, 668].map((cx, idx) => (
          <path
            key={cx}
            d="M0 0 C5 -7.5, 13 -5.5, 16.5 0 C11.5 5.5, 4 6.5, 0 0 Z"
            transform={`translate(${cx}, 14) rotate(${idx % 2 === 0 ? -14 : 16})`}
            fill={idx % 3 === 0 ? '#F59E0B' : idx % 3 === 1 ? '#EA580C' : '#D97706'}
            opacity="0.92"
          />
        ))}
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 720 24"
      preserveAspectRatio="none"
      className="w-full h-[16px] block select-none"
      aria-hidden="true"
    >
      <path
        d="M24 17 Q190 9 360 15 Q530 9 696 17"
        stroke={accent}
        strokeWidth="1.25"
        strokeOpacity="0.45"
        fill="none"
      />
      {[64, 152, 260, 360, 464, 572, 664].map((cx, idx) => (
        <circle
          key={cx}
          cx={cx}
          cy={idx % 2 === 0 ? 13 : 11}
          r={idx % 2 === 0 ? 2.7 : 2.2}
          fill={idx % 2 === 0 ? accent : accentSecondary}
          opacity="0.92"
        />
      ))}
    </svg>
  );
}

/**
 * Dimensional corner charm sitting on the top-right shoulder of the Send/Voice circle.
 */
export function ActionButtonSeasonalCharm({
  charm,
  accent,
  accentSecondary,
}: {
  charm: SeasonalButtonCharm;
  accent: string;
  accentSecondary: string;
}) {
  const uid = useId().replace(/:/g, '');
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none select-none absolute -top-2.5 -right-2 z-20 w-7 h-7 clavion-charm-bob transition-transform duration-200 group-hover/action-btn:rotate-12 group-hover/action-btn:scale-110"
    >
      <svg viewBox="0 0 32 32" fill="none" className="w-full h-full drop-shadow-[0_2px_4px_rgba(0,0,0,0.28)]">
        <defs>
          <linearGradient id={`${uid}-beanie`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="60%" stopColor="#0EA5E9" />
            <stop offset="100%" stopColor="#0369A1" />
          </linearGradient>
        </defs>
        {charm === 'knit_beanie' && (
          <g transform="rotate(20 16 16)">
            <path d="M6 21 C7 9, 25 9, 26 21 Z" fill={`url(#${uid}-beanie)`} />
            <path d="M10 13 Q16 16 22 13" stroke="#E0F2FE" strokeWidth="1.6" strokeLinecap="round" />
            <rect x="4.5" y="19" width="23" height="5.2" rx="2.6" fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="0.9" />
            <circle cx="16" cy="7.5" r="3.6" fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="0.85" />
          </g>
        )}
        {charm === 'snowflake' && (
          <g stroke="#7DD3FC" strokeWidth="2.1" strokeLinecap="round">
            <line x1="16" y1="5" x2="16" y2="27" />
            <line x1="6.5" y1="10.5" x2="25.5" y2="21.5" />
            <line x1="25.5" y1="10.5" x2="6.5" y2="21.5" />
            <circle cx="16" cy="16" r="2.2" fill="#FFFFFF" stroke="none" />
          </g>
        )}
        {charm === 'blossom' && (
          <g transform="rotate(14 16 16)">
            <circle cx="16" cy="10" r="4.5" fill="#F472B6" />
            <circle cx="21.5" cy="14.5" r="4.5" fill="#F9A8D4" />
            <circle cx="19.5" cy="20.5" r="4.5" fill="#FBCFE8" />
            <circle cx="12.5" cy="20.5" r="4.5" fill="#F9A8D4" />
            <circle cx="10.5" cy="14.5" r="4.5" fill="#F472B6" />
            <circle cx="16" cy="16" r="2.6" fill="#FDE047" />
          </g>
        )}
        {charm === 'leaf_umbrella' && (
          <g transform="rotate(18 16 16)">
            <path d="M5 17 C8 7, 24 7, 27 17 Q16 14 5 17 Z" fill="#22C55E" />
            <path d="M16 15 L16 25 Q16 27 13.5 27" stroke="#15803D" strokeWidth="1.9" strokeLinecap="round" fill="none" />
          </g>
        )}
        {charm === 'maple_leaf' && (
          <g transform="rotate(18 16 16)">
            <path
              d="M16 5 L19 12 L26 11 L21 17 L24 23 L16 20 L8 23 L11 17 L6 11 L13 12 Z"
              fill="#F97316"
              stroke="#EA580C"
              strokeWidth="0.9"
            />
          </g>
        )}
        {charm === 'crescent' && (
          <g transform="rotate(-14 16 16)">
            <path
              d="M21 7 C13 7, 8 13, 10 20 C12 26, 20 27, 24 22 C18 23, 14 19, 15 14 C15.5 10.5, 18 8.5, 21 7 Z"
              fill="#FBBF24"
            />
            <circle cx="22.5" cy="12" r="1.7" fill="#FEF08A" />
          </g>
        )}
        {charm === 'lantern' && (
          <g transform="rotate(14 16 16)">
            <line x1="16" y1="5" x2="16" y2="9" stroke="#F59E0B" strokeWidth="1.5" />
            <ellipse cx="16" cy="17" rx="7" ry="8" fill={accent} />
            <ellipse cx="16" cy="17" rx="3.4" ry="6" fill="#FDE047" opacity="0.72" />
            <rect x="12" y="8" width="8" height="2" rx="1" fill="#F59E0B" />
            <rect x="12.5" y="24.5" width="7" height="2" rx="1" fill="#F59E0B" />
          </g>
        )}
        {charm === 'sprout' && (
          <g transform="rotate(16 16 16)">
            <path d="M16 25 Q16 17 16 14" stroke="#16A34A" strokeWidth="2" strokeLinecap="round" />
            <path d="M16 16 C11 10, 6 12, 8 17 C10 20, 14 19, 16 16 Z" fill="#4ADE80" />
            <path d="M16 14 C21 8, 26 10, 24 15 C22 18, 18 17, 16 14 Z" fill="#22C55E" />
          </g>
        )}
        {charm === 'spark_star' && (
          <g transform="rotate(12 16 16)">
            <path
              d="M16 5 L18.8 13.2 L27 16 L18.8 18.8 L16 27 L13.2 18.8 L5 16 L13.2 13.2 Z"
              fill={accentSecondary || '#FBBF24'}
            />
            <circle cx="16" cy="16" r="2.6" fill="#FEF08A" />
          </g>
        )}
      </svg>
    </span>
  );
}

/**
 * Full Composer top-edge decorative companion + dimensional rim sculpture.
 */
export function ComposerSeasonalDecor({
  event,
  enabled,
  isDark,
}: {
  event: SeasonalEvent;
  enabled: boolean;
  isDark: boolean;
}) {
  const [popping, setPopping] = useState(false);

  if (!enabled) return null;

  return (
    <>
      {/* Sculpted rim trim resting tangibly on the Composer top border */}
      <div
        className="pointer-events-none select-none absolute -top-[16px] inset-x-3 sm:inset-x-5 z-10 overflow-visible"
        aria-hidden="true"
      >
        <ComposerLedgeTrim
          ledgeStyle={event.ledgeStyle}
          accent={event.accent}
          accentSecondary={event.accentSecondary}
          isDark={isDark}
        />
      </div>

      {/* Cute peeking interactive companion perched over top-left mound */}
      <button
        type="button"
        data-testid="composer-seasonal-mascot"
        title={`${event.mascotLabel} · ${event.title} (Tap to celebrate!)`}
        aria-label={`${event.mascotLabel} seasonal companion`}
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          dispatchSeasonalBurstAt(rect.left + rect.width / 2, rect.top + rect.height / 3, event);
          setPopping(true);
          window.setTimeout(() => setPopping(false), 520);
        }}
        style={{ ['--pet-accent' as string]: event.accent } as CSSProperties}
        className={`group/pet absolute -top-[44px] left-5 sm:left-8 z-20 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] rounded-full transition-transform duration-200 ${
          popping ? '-translate-y-2.5 scale-110' : 'hover:-translate-y-1 hover:scale-105'
        }`}
      >
        <div className="clavion-pet-breathe">
          <SeasonalMascotSvg
            mascot={event.mascot}
            accent={event.accent}
            accentSecondary={event.accentSecondary}
            className="w-[58px] h-[52px] drop-shadow-[0_4px_10px_rgba(0,0,0,0.28)]"
          />
        </div>
      </button>
    </>
  );
}
