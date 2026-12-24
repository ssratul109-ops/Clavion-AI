import { Check, ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';

interface ActivityTimelineProps {
  stages: string[];
  activeStage: string;
  hasStreamingText: boolean;
  startedAtMs?: number;
}

/**
 * Minimal, Claude-inspired breathing starburst glyph.
 * Calm monochrome/accent tone with zero harsh red or noisy spinning rings.
 */
export function SupernaturalThinkingSigil({ size = 15 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className="shrink-0 clavion-thinking-glyph text-[var(--clavion-accent-ink)]"
      aria-hidden="true"
    >
      <path
        d="M12 2.5V8.5M12 15.5V21.5M2.5 12H8.5M15.5 12H21.5M5.28 5.28L9.52 9.52M14.48 14.48L18.72 18.72M18.72 5.28L14.48 9.52M9.52 14.48L5.28 18.72"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function formatCalmStageLabel(rawStage: string, hasStreamingText: boolean): string {
  if (hasStreamingText) return 'Writing…';
  const stage = (rawStage || '').trim();
  if (!stage || stage === 'Understanding request') return 'Thinking…';
  return stage.endsWith('…') || stage.endsWith('...') ? stage : `${stage}…`;
}

/**
 * Unboxed, whisper-quiet thinking indicator.
 * Renders as a single calm shimmering line with subtle elapsed time and step disclosure.
 */
export function ActivityTimeline({
  stages,
  activeStage,
  hasStreamingText,
  startedAtMs,
}: ActivityTimelineProps) {
  const [expanded, setExpanded] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!startedAtMs || hasStreamingText) {
      setElapsedSec(0);
      return;
    }
    const update = () => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000)));
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [startedAtMs, hasStreamingText]);

  const displayStages = stages.length > 0 ? stages : activeStage ? [activeStage] : [];
  const label = formatCalmStageLabel(activeStage || displayStages[displayStages.length - 1] || '', hasStreamingText);
  const canExpand = displayStages.length > 1;
  const elapsedLabel = !hasStreamingText && elapsedSec >= 2 ? `${elapsedSec}s` : null;

  return (
    <div className="py-0.5 select-none" aria-live="polite">
      {canExpand ? (
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="group/think inline-flex items-center gap-2 py-0.5 text-[13.5px] font-medium leading-snug text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] rounded-md"
        >
          <SupernaturalThinkingSigil size={14} />
          <span className="clavion-thinking-text">{label}</span>
          {elapsedLabel && (
            <span className="text-[12px] font-normal text-[var(--clavion-ink-subtle)] tabular-nums">
              {elapsedLabel}
            </span>
          )}
          <ChevronRight
            className={`w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] opacity-60 group-hover/think:opacity-100 transition-transform duration-150 ${
              expanded ? 'rotate-90' : ''
            }`}
            aria-hidden="true"
          />
        </button>
      ) : (
        <div className="inline-flex items-center gap-2 py-0.5 text-[13.5px] font-medium leading-snug">
          <SupernaturalThinkingSigil size={14} />
          <span className="clavion-thinking-text">{label}</span>
          {elapsedLabel && (
            <span className="text-[12px] font-normal text-[var(--clavion-ink-subtle)] tabular-nums">
              {elapsedLabel}
            </span>
          )}
        </div>
      )}

      {canExpand && expanded && (
        <ul className="mt-2 ml-1.5 pl-3.5 border-l border-[var(--clavion-border)] space-y-1.5">
          {displayStages.map((step, index) => {
            const isCurrent = index === displayStages.length - 1 && !hasStreamingText;
            return (
              <li
                key={`${step}_${index}`}
                className="flex items-center gap-2 text-[12.5px] leading-snug text-[var(--clavion-ink-subtle)]"
              >
                {isCurrent ? (
                  <SupernaturalThinkingSigil size={11} />
                ) : (
                  <Check className="w-3 h-3 text-[var(--clavion-ink-subtle)] opacity-70 shrink-0" />
                )}
                <span className={isCurrent ? 'text-[var(--clavion-ink-muted)]' : ''}>
                  {step}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
