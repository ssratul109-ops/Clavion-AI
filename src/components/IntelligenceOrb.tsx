import type { IntelligenceMode } from '../types/clavion';
import { AnimatedEyes } from './AnimatedEyes';

interface IntelligenceOrbProps {
  mode: IntelligenceMode;
  onCoreTap?: () => void;
}

export function IntelligenceOrb({ mode, onCoreTap }: IntelligenceOrbProps) {
  return (
    <div className="flex flex-col items-center select-none" data-testid="intelligence-orb">
      <div className="clavion-orb-wrap relative flex items-center justify-center">
        <AnimatedEyes mode={mode} onTap={onCoreTap} />
      </div>
    </div>
  );
}
