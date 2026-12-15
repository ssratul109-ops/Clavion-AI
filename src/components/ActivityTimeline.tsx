import { Check } from 'lucide-react';
import { useEffect, useState } from 'react';

interface ActivityTimelineProps {
  stages: string[];
  activeStage: string;
  hasStreamingText: boolean;
  startedAtMs: number;
}

export function SupernaturalThinkingSigil({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className="shrink-0"
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="12"
        r="10"
        stroke="var(--clavion-accent)"
        strokeOpacity="0.55"
        strokeWidth="1.2"
        strokeDasharray="6 4"
        className="animate-clavion-orbit"
      />
      <path
        d="M12 4.5 L19.5 12 L12 19.5 L4.5 12 Z"
        stroke="var(--clavion-accent-ink)"
        strokeOpacity="0.65"
        strokeWidth="1.1"
        className="animate-clavion-orbit-reverse"
      />
      <circle
        cx="12"
        cy="12"
        r="2.6"
        fill="var(--clavion-crimson, var(--clavion-accent))"
        className="animate-clavion-breathe"
      />
    </svg>
  );
}

export function ActivityTimeline({
  stages,
  activeStage,
  hasStreamingText,
  startedAtMs,
}: ActivityTimelineProps) {
  const [elapsedTenths, setElapsedTenths] = useState(0);

  useEffect(() => {
    const update = () => {
      setElapsedTenths(Math.max(0, Math.floor((Date.now() - startedAtMs) / 100)));
    };
    update();
    const id = window.setInterval(update, 100);
    return () => window.clearInterval(id);
  }, [startedAtMs]);

  const elapsedFormatted = `${(elapsedTenths / 10).toFixed(1)}s`;

  // Only render stages actually emitted by the live request/SSE stream
  const displayStages = stages.length > 0 ? stages : activeStage ? [activeStage] : [];
  if (displayStages.length === 0) return null;

  return (
    <div
      className="clavion-glass-card rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3.5 py-2.5 space-y-2"
      aria-live="polite"
    >
      <div className="flex items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 text-[var(--clavion-ink)] font-medium min-w-0">
          <SupernaturalThinkingSigil size={16} />
          <span className="truncate">
            {hasStreamingText ? 'Channeling response' : activeStage || 'Channeling intelligence…'}
          </span>
        </div>
        <span className="text-[11.5px] font-mono-code text-[var(--clavion-ink-subtle)] tabular-nums shrink-0">
          {elapsedFormatted}
        </span>
      </div>

      {displayStages.length > 1 && (
        <ul className="space-y-1 pt-1 border-t border-[var(--clavion-border)]">
          {displayStages.map((step, index) => {
            const isCurrent = index === displayStages.length - 1 && !hasStreamingText;
            return (
              <li
                key={`${step}_${index}`}
                className="flex items-center gap-2 text-xs text-[var(--clavion-ink-muted)]"
              >
                {isCurrent ? (
                  <SupernaturalThinkingSigil size={13} />
                ) : (
                  <Check className="w-3 h-3 text-[var(--clavion-success)] shrink-0" />
                )}
                <span className={isCurrent ? 'text-[var(--clavion-ink)]' : ''}>{step}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
