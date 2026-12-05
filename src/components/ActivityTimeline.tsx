import { Check, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';

interface ActivityTimelineProps {
  stages: string[];
  activeStage: string;
  hasStreamingText: boolean;
  startedAtMs: number;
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
      className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3.5 py-2.5 space-y-2"
      aria-live="polite"
    >
      <div className="flex items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 text-[var(--clavion-ink)] font-medium min-w-0">
          <span
            className="w-1.5 h-1.5 rounded-full bg-[var(--clavion-accent)] animate-pulse shrink-0"
            aria-hidden="true"
          />
          <span className="truncate">
            {hasStreamingText ? 'Generating response' : activeStage || 'Processing request'}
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
                  <Loader2 className="w-3 h-3 text-[var(--clavion-accent)] animate-spin shrink-0" />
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
