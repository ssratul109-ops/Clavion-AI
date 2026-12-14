import type { IntelligenceMode } from '../types/clavion';
import { Tesseract4DCore } from './Tesseract4DCore';

interface IntelligenceOrbProps {
  mode: IntelligenceMode;
  onCoreTap?: () => void;
}

export function IntelligenceOrb({ mode, onCoreTap }: IntelligenceOrbProps) {
  return (
    <div className="flex flex-col items-center select-none" data-testid="intelligence-orb">
      <div className="clavion-orb-wrap relative w-[clamp(58px,7vh,74px)] h-[clamp(58px,7vh,74px)] flex items-center justify-center">
        <Tesseract4DCore mode={mode} variant="orb" onCoreTap={onCoreTap} />
      </div>
    </div>
  );
}
