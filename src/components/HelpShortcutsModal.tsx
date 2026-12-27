import React, { useEffect } from 'react';
import { Keyboard, HelpCircle, ShieldCheck, MessageSquare, Sparkles, X } from 'lucide-react';

interface HelpShortcutsModalProps {
  open: boolean;
  onClose: () => void;
  onOpenSettingsTab?: (tab: 'data' | 'personalization' | 'usage') => void;
}

const SHORTCUTS: Array<{ keys: string[]; action: string }> = [
  { keys: ['⌘ / Ctrl', 'K'], action: 'Search conversations & commands' },
  { keys: ['⌘ / Ctrl', 'Shift', 'O'], action: 'Start a new chat' },
  { keys: ['⌘ / Ctrl', 'Shift', 'C'], action: 'Copy last assistant reply' },
  { keys: ['Alt', 'M'], action: 'Switch intelligence mode' },
  { keys: ['/'], action: 'Open quick workspace commands in composer' },
  { keys: ['Enter'], action: 'Send prompt' },
  { keys: ['Shift', 'Enter'], action: 'Insert new line in prompt' },
  { keys: ['Esc'], action: 'Close open menu or modal' },
];

export function HelpShortcutsModal({
  open,
  onClose,
  onOpenSettingsTab,
}: HelpShortcutsModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[65] bg-[var(--clavion-overlay)] backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Help & Keyboard Shortcuts"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl bg-[var(--clavion-surface)] border border-[var(--clavion-border-strong)] shadow-[var(--clavion-shadow-elevated)] overflow-hidden flex flex-col max-h-[88dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[var(--clavion-border)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[var(--clavion-surface-subtle)] border border-[var(--clavion-border)] flex items-center justify-center text-[var(--clavion-ink)]">
              <HelpCircle className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-[15.5px] font-semibold text-[var(--clavion-ink)]">
                Help &amp; Shortcuts
              </h2>
              <p className="text-[12px] text-[var(--clavion-ink-subtle)]">
                Clavion keyboard controls and workspace guidance
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close help"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          <section>
            <div className="flex items-center gap-2 text-[12px] font-semibold text-[var(--clavion-ink-muted)] mb-2.5">
              <Keyboard className="w-3.5 h-3.5" />
              Keyboard shortcuts
            </div>
            <div className="rounded-xl border border-[var(--clavion-border)] divide-y divide-[var(--clavion-border)] overflow-hidden">
              {SHORTCUTS.map((item) => (
                <div
                  key={item.action}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-[13px]"
                >
                  <span className="text-[var(--clavion-ink)]">{item.action}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    {item.keys.map((key) => (
                      <kbd
                        key={key}
                        className="px-2 py-0.5 rounded-md border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface-subtle)] text-[11px] font-mono-code text-[var(--clavion-ink-muted)]"
                      >
                        {key}
                      </kbd>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-2">
            <div className="flex items-center gap-2 text-[12px] font-semibold text-[var(--clavion-ink-muted)]">
              <Sparkles className="w-3.5 h-3.5" />
              Workspace essentials
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="p-3.5 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-subtle)]/50 space-y-1">
                <div className="flex items-center gap-1.5 text-[13px] font-medium text-[var(--clavion-ink)]">
                  <MessageSquare className="w-3.5 h-3.5 text-[var(--clavion-ink-muted)]" />
                  Temporary Chats
                </div>
                <p className="text-[12px] text-[var(--clavion-ink-muted)] leading-relaxed">
                  Temporary threads stay off your sidebar history and do not save memories.
                </p>
              </div>
              <div className="p-3.5 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-subtle)]/50 space-y-1">
                <div className="flex items-center gap-1.5 text-[13px] font-medium text-[var(--clavion-ink)]">
                  <ShieldCheck className="w-3.5 h-3.5 text-[var(--clavion-ink-muted)]" />
                  Cloud &amp; Local Sync
                </div>
                <p className="text-[12px] text-[var(--clavion-ink-muted)] leading-relaxed">
                  Signed-in sessions sync threads to Firebase; guest sessions stay locally in this browser.
                </p>
              </div>
            </div>
          </section>

          {onOpenSettingsTab && (
            <div className="pt-1 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSettingsTab('data');
                }}
                className="min-h-[36px] px-3.5 rounded-xl border border-[var(--clavion-border)] hover:bg-[var(--clavion-surface-hover)] text-[12.5px] font-medium text-[var(--clavion-ink)] transition-colors cursor-pointer whitespace-nowrap"
              >
                Export or manage chat data
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSettingsTab('usage');
                }}
                className="min-h-[36px] px-3.5 rounded-xl border border-[var(--clavion-border)] hover:bg-[var(--clavion-surface-hover)] text-[12.5px] font-medium text-[var(--clavion-ink)] transition-colors cursor-pointer whitespace-nowrap"
              >
                View usage &amp; limits
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
