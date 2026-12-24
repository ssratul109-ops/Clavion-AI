import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Atom,
  Bot,
  Calculator,
  Eye,
  EyeOff,
  Film,
  Kanban,
  Radio,
  SlidersHorizontal,
} from 'lucide-react';
import { useState } from 'react';
import type { ConversationRecord, IntelligenceMode } from '../types/clavion';
import {
  applyPersonaPreset,
  PERSONA_PROFILES,
  WIDGET_CATALOG,
  type AdaptiveWidgetId,
  type PersonalizationState,
  type UserPersonaId,
} from '../lib/personalizationStore';
import { AnimatedPersonality } from './AnimatedPersonality';
import type { LabTab } from './WorkbenchModal';

interface AdaptiveDesktopProps {
  personalization: PersonalizationState;
  onUpdatePersonalization: (next: PersonalizationState) => void;
  recentConversations: ConversationRecord[];
  onSelectConversation: (id: string) => void;
  onOpenWorkbench: (tab: LabTab) => void;
  onOpenLiveStudio: () => void;
  onSelectStarter: (prompt: string, mode: IntelligenceMode) => void;
}

export function AdaptiveDesktop({
  personalization,
  onUpdatePersonalization,
  recentConversations,
  onSelectConversation,
  onOpenWorkbench,
  onOpenLiveStudio,
  onSelectStarter,
}: AdaptiveDesktopProps) {
  const [customizing, setCustomizing] = useState(false);
  const [companionMood, setCompanionMood] = useState<'idle' | 'happy' | 'curious'>('idle');

  const activeProfile = PERSONA_PROFILES[personalization.persona];
  const visibleWidgets = personalization.widgetOrder.filter(
    (id) => !personalization.hiddenWidgets.includes(id),
  );

  const toggleWidget = (id: AdaptiveWidgetId) => {
    const isHidden = personalization.hiddenWidgets.includes(id);
    onUpdatePersonalization({
      ...personalization,
      hiddenWidgets: isHidden
        ? personalization.hiddenWidgets.filter((x) => x !== id)
        : [...personalization.hiddenWidgets, id],
    });
  };

  const moveWidget = (id: AdaptiveWidgetId, dir: -1 | 1) => {
    const order = [...personalization.widgetOrder];
    const idx = order.indexOf(id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= order.length) return;
    [order[idx], order[target]] = [order[target], order[idx]];
    onUpdatePersonalization({ ...personalization, widgetOrder: order });
  };

  const renderWidget = (id: AdaptiveWidgetId) => {
    const meta = WIDGET_CATALOG[id];
    switch (id) {
      case 'personality':
        return (
          <>
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-2 min-w-0">
                <p className="text-[14.5px] font-semibold tracking-[-0.015em] text-[var(--clavion-ink)]">
                  {personalization.companionName} Companion
                </p>
                <p className="text-[13px] text-[var(--clavion-ink-muted)] leading-relaxed">
                  {activeProfile.accentHint}.
                </p>
              </div>
              <AnimatedPersonality
                size={68}
                name={personalization.companionName}
                mood={companionMood}
                className="shrink-0"
              />
            </div>
            <div className="flex items-center gap-4 pt-2 border-t border-[var(--clavion-border)]/70 text-[12px]">
              {(['idle', 'curious', 'happy'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setCompanionMood(m)}
                  className={`capitalize pb-0.5 transition-colors cursor-pointer ${
                    companionMood === m
                      ? 'text-[var(--clavion-ink)] font-medium border-b border-[var(--clavion-ink)]'
                      : 'text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </>
        );

      case 'intelligent_ui':
        return (
          <>
            <div className="space-y-2">
              <p className="text-[14.5px] font-semibold tracking-[-0.015em] text-[var(--clavion-ink)] flex items-center gap-2">
                <Calculator className="w-4 h-4 text-[var(--clavion-ink-subtle)]" />
                <span>{meta.title}</span>
              </p>
              <p className="text-[13px] text-[var(--clavion-ink-muted)] leading-relaxed">
                {meta.description}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-[var(--clavion-border)]/70 text-[12.5px] font-medium">
              <button
                type="button"
                onClick={() => onOpenWorkbench('intelligent_ui')}
                className="inline-flex items-center gap-1.5 text-[var(--clavion-ink)] hover:text-[var(--clavion-accent-ink)] transition-colors cursor-pointer"
              >
                <span>Open apps</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onOpenWorkbench('data_lab')}
                className="text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] transition-colors cursor-pointer"
              >
                Data & charts
              </button>
            </div>
          </>
        );

      case 'live_voice':
        return (
          <>
            <div className="space-y-2">
              <p className="text-[14.5px] font-semibold tracking-[-0.015em] text-[var(--clavion-ink)] flex items-center gap-2">
                <Radio className="w-4 h-4 text-[var(--clavion-accent-ink)]" />
                <span>{meta.title}</span>
              </p>
              <p className="text-[13px] text-[var(--clavion-ink-muted)] leading-relaxed">
                {meta.description}
              </p>
            </div>
            <div className="pt-2">
              <button
                type="button"
                onClick={onOpenLiveStudio}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] hover:bg-[var(--clavion-accent-hover)] text-[12.5px] font-medium transition-colors cursor-pointer"
              >
                <span>Start voice & video</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </>
        );

      case 'virtual_lab':
        return (
          <>
            <div className="space-y-2">
              <p className="text-[14.5px] font-semibold tracking-[-0.015em] text-[var(--clavion-ink)] flex items-center gap-2">
                <Atom className="w-4 h-4 text-[var(--clavion-ink-subtle)]" />
                <span>{meta.title}</span>
              </p>
              <p className="text-[13px] text-[var(--clavion-ink-muted)] leading-relaxed">
                {meta.description}
              </p>
            </div>
            <div className="pt-2 border-t border-[var(--clavion-border)]/70">
              <button
                type="button"
                onClick={() => onOpenWorkbench('virtual_lab')}
                className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--clavion-ink)] hover:text-[var(--clavion-accent-ink)] transition-colors cursor-pointer"
              >
                <span>Launch 3D lab</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </>
        );

      case 'creative_studio':
        return (
          <>
            <div className="space-y-2">
              <p className="text-[14.5px] font-semibold tracking-[-0.015em] text-[var(--clavion-ink)] flex items-center gap-2">
                <Film className="w-4 h-4 text-[var(--clavion-ink-subtle)]" />
                <span>{meta.title}</span>
              </p>
              <p className="text-[13px] text-[var(--clavion-ink-muted)] leading-relaxed">
                {meta.description}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-[var(--clavion-border)]/70 text-[12.5px] font-medium">
              <button
                type="button"
                onClick={() => onOpenWorkbench('creative_studio')}
                className="inline-flex items-center gap-1.5 text-[var(--clavion-ink)] hover:text-[var(--clavion-accent-ink)] transition-colors cursor-pointer"
              >
                <span>Open studio</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onOpenWorkbench('video_editor')}
                className="text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] transition-colors cursor-pointer"
              >
                Video editor
              </button>
            </div>
          </>
        );

      case 'clavion_space':
        return (
          <>
            <div className="space-y-2">
              <p className="text-[14.5px] font-semibold tracking-[-0.015em] text-[var(--clavion-ink)] flex items-center gap-2">
                <Kanban className="w-4 h-4 text-[var(--clavion-ink-subtle)]" />
                <span>{meta.title}</span>
              </p>
              <p className="text-[13px] text-[var(--clavion-ink-muted)] leading-relaxed">
                {meta.description}
              </p>
            </div>
            <div className="pt-2 border-t border-[var(--clavion-border)]/70">
              <button
                type="button"
                onClick={() => onOpenWorkbench('clavion_space')}
                className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--clavion-ink)] hover:text-[var(--clavion-accent-ink)] transition-colors cursor-pointer"
              >
                <span>Enter workspace</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </>
        );

      case 'agents_work':
        return (
          <>
            <div className="space-y-2">
              <p className="text-[14.5px] font-semibold tracking-[-0.015em] text-[var(--clavion-ink)] flex items-center gap-2">
                <Bot className="w-4 h-4 text-[var(--clavion-ink-subtle)]" />
                <span>{meta.title}</span>
              </p>
              <p className="text-[13px] text-[var(--clavion-ink-muted)] leading-relaxed">
                {meta.description}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-[var(--clavion-border)]/70 text-[12.5px] font-medium">
              <button
                type="button"
                onClick={() => onOpenWorkbench('action_runner')}
                className="inline-flex items-center gap-1.5 text-[var(--clavion-ink)] hover:text-[var(--clavion-accent-ink)] transition-colors cursor-pointer"
              >
                <span>Action Runner</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onOpenWorkbench('custom_agents')}
                className="text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] transition-colors cursor-pointer"
              >
                Agents
              </button>
            </div>
          </>
        );

      case 'scratchpad':
        return (
          <div className="space-y-3 h-full flex flex-col">
            <p className="text-[14.5px] font-semibold tracking-[-0.015em] text-[var(--clavion-ink)]">
              {meta.title}
            </p>
            <textarea
              value={personalization.scratchpad}
              onChange={(e) =>
                onUpdatePersonalization({ ...personalization, scratchpad: e.target.value })
              }
              rows={3}
              placeholder="Jot quick ideas or reminders..."
              className="flex-1 w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)]/80 px-3.5 py-2.5 text-[13px] text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)] resize-none"
            />
          </div>
        );

      case 'recent_chats':
        return (
          <div className="space-y-3">
            <p className="text-[14.5px] font-semibold tracking-[-0.015em] text-[var(--clavion-ink)]">
              {meta.title}
            </p>
            {recentConversations.length === 0 ? (
              <p className="text-[13px] text-[var(--clavion-ink-muted)]">No saved conversations yet.</p>
            ) : (
              <div className="space-y-1">
                {recentConversations.slice(0, 3).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onSelectConversation(c.id)}
                    className="w-full text-left px-2.5 py-2 rounded-lg text-[13px] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] truncate cursor-pointer"
                  >
                    {c.title}
                  </button>
                ))}
              </div>
            )}
          </div>
        );
    }
  };

  return (
    <div className="w-full max-w-[1040px] mx-auto mt-12 space-y-8">
      {/* Spacious persona bar with clean bottom hairline */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--clavion-border)]/80 pb-4">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          {(Object.keys(PERSONA_PROFILES) as UserPersonaId[]).map((pid) => {
            const p = PERSONA_PROFILES[pid];
            const active = personalization.persona === pid;
            return (
              <button
                key={pid}
                type="button"
                onClick={() => onUpdatePersonalization(applyPersonaPreset(personalization, pid))}
                className={`px-3 py-1.5 rounded-lg text-[12.5px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? 'bg-[var(--clavion-surface-hover)] text-[var(--clavion-ink)]'
                    : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]/50'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setCustomizing((c) => !c)}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12.5px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
            customizing
              ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
              : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]/60'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>{customizing ? 'Done' : 'Customize'}</span>
        </button>
      </div>

      {/* Airy persona starter suggestions */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px]">
        <span className="text-[var(--clavion-ink-subtle)] text-[12px]">Try:</span>
        {activeProfile.starters.map((st) => (
          <button
            key={st.label}
            type="button"
            onClick={() => onSelectStarter(st.prompt, st.mode)}
            className="text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] underline-offset-4 hover:underline cursor-pointer transition-colors"
          >
            {st.label}
          </button>
        ))}
      </div>

      {/* Customize drawer */}
      {customizing && (
        <div className="rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)]/92 backdrop-blur-sm p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-4 border-b border-[var(--clavion-border)]">
            <label className="space-y-1.5 text-xs">
              <span className="text-[var(--clavion-ink-muted)]">Companion name</span>
              <input
                type="text"
                value={personalization.companionName}
                onChange={(e) =>
                  onUpdatePersonalization({
                    ...personalization,
                    companionName: e.target.value.slice(0, 24),
                  })
                }
                className="w-full h-9 px-3 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-xs text-[var(--clavion-ink)]"
              />
            </label>
            <label className="space-y-1.5 text-xs">
              <span className="text-[var(--clavion-ink-muted)]">Preferred AI tone</span>
              <select
                value={personalization.responseTone}
                onChange={(e) =>
                  onUpdatePersonalization({
                    ...personalization,
                    responseTone: e.target.value as PersonalizationState['responseTone'],
                  })
                }
                className="w-full h-9 px-3 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-xs text-[var(--clavion-ink)]"
              >
                <option value="concise">Concise & direct</option>
                <option value="warm">Warm & conversational</option>
                <option value="analytical">Analytical & structured</option>
                <option value="creative">Creative & exploratory</option>
              </select>
            </label>
          </div>

          <div className="space-y-1.5">
            {personalization.widgetOrder.map((wid, idx) => {
              const hidden = personalization.hiddenWidgets.includes(wid);
              return (
                <div
                  key={wid}
                  className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[var(--clavion-bg)]/80 border border-[var(--clavion-border)] text-xs"
                >
                  <span className={hidden ? 'text-[var(--clavion-ink-subtle)] line-through' : 'text-[var(--clavion-ink)] font-medium'}>
                    {WIDGET_CATALOG[wid].title}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveWidget(wid, -1)}
                      aria-label={`Move ${WIDGET_CATALOG[wid].title} up`}
                      className="p-1.5 rounded-md hover:bg-[var(--clavion-surface-hover)] disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === personalization.widgetOrder.length - 1}
                      onClick={() => moveWidget(wid, 1)}
                      aria-label={`Move ${WIDGET_CATALOG[wid].title} down`}
                      className="p-1.5 rounded-md hover:bg-[var(--clavion-surface-hover)] disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleWidget(wid)}
                      aria-label={hidden ? `Show ${WIDGET_CATALOG[wid].title}` : `Hide ${WIDGET_CATALOG[wid].title}`}
                      className="p-1.5 rounded-md hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                    >
                      {hidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Gallery-grade spacious 3-column frosted card grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6 items-stretch">
        {visibleWidgets.map((wid) => (
          <div
            key={wid}
            data-seasonal-ledge="true"
            className="rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)]/82 backdrop-blur-sm p-6 flex flex-col justify-between gap-6 transition-colors duration-200 hover:border-[var(--clavion-border-strong)] hover:bg-[var(--clavion-surface)]/95"
          >
            {renderWidget(wid)}
          </div>
        ))}
      </div>
    </div>
  );
}
