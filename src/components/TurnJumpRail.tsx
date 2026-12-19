import { useEffect, useMemo, useState } from 'react';
import type { ChatMessageRecord } from '../types/clavion';

interface TurnJumpRailProps {
  messages: ChatMessageRecord[];
  activeArtifactOpen: boolean;
}

export function TurnJumpRail({ messages, activeArtifactOpen }: TurnJumpRailProps) {
  const userTurns = useMemo(() => messages.filter((m) => m.role === 'user'), [messages]);
  const visibleTurns = useMemo(() => userTurns.slice(-14), [userTurns]);
  const [activeId, setActiveId] = useState<string | null>(null);

  useEffect(() => {
    if (visibleTurns.length < 3 || activeArtifactOpen) return;
    if (typeof IntersectionObserver === 'undefined') return;

    const elements = visibleTurns
      .map((t) => document.getElementById(`turn-${t.id}`))
      .filter((el): el is HTMLElement => Boolean(el));
    if (elements.length === 0) return;

    const ratios = new Map<string, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = entry.target.getAttribute('data-turn-id') || entry.target.id.replace(/^turn-/, '');
          if (entry.isIntersecting) {
            ratios.set(id, entry.intersectionRatio);
          } else {
            ratios.delete(id);
          }
        }
        let bestId: string | null = null;
        let bestRatio = -1;
        for (const [id, ratio] of ratios.entries()) {
          if (ratio > bestRatio) {
            bestRatio = ratio;
            bestId = id;
          }
        }
        if (bestId) setActiveId(bestId);
      },
      {
        rootMargin: '-18% 0px -45% 0px',
        threshold: [0, 0.25, 0.6, 1],
      },
    );

    for (const el of elements) observer.observe(el);
    return () => observer.disconnect();
  }, [visibleTurns, activeArtifactOpen]);

  if (visibleTurns.length < 3 || activeArtifactOpen) return null;

  const activeIndex = activeId ? visibleTurns.findIndex((t) => t.id === activeId) : -1;

  return (
    <nav
      aria-label="Jump to question"
      className="group/rail hidden xl:flex fixed right-4 top-1/2 -translate-y-1/2 z-20 flex-col items-end gap-2 py-2"
    >
      {activeIndex >= 0 && (
        <span className="opacity-0 group-hover/rail:opacity-100 transition-opacity text-[11px] font-medium tabular-nums text-[var(--clavion-ink-subtle)] pr-0.5 select-none">
          {activeIndex + 1} / {visibleTurns.length}
        </span>
      )}
      {visibleTurns.map((turn, idx) => {
        const isActive = turn.id === activeId;
        return (
          <button
            key={turn.id}
            type="button"
            onClick={() => {
              setActiveId(turn.id);
              document
                .getElementById(`turn-${turn.id}`)
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            aria-label={`Jump to question ${idx + 1}`}
            aria-current={isActive ? 'true' : undefined}
            title={turn.content.slice(0, 72)}
            className="group/tick flex items-center gap-2 py-0.5 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--clavion-accent)] rounded-sm"
          >
            <span className="opacity-0 group-hover/tick:opacity-100 group-focus-visible/tick:opacity-100 transition-opacity text-[11px] font-medium text-[var(--clavion-ink)] bg-[var(--clavion-surface-elevated)] border border-[var(--clavion-border-strong)] rounded-md px-2 py-0.5 max-w-[190px] truncate shadow-sm pointer-events-none">
              {idx + 1}. {turn.content.slice(0, 40)}
            </span>
            <span
              className={`block h-[3px] rounded-full transition-all ${
                isActive
                  ? 'w-6 bg-[var(--clavion-accent)]'
                  : 'w-3.5 group-hover/tick:w-6 bg-[var(--clavion-ink-subtle)]/40 group-hover/tick:bg-[var(--clavion-accent)]'
              }`}
            />
          </button>
        );
      })}
    </nav>
  );
}
