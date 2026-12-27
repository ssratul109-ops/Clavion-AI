import React, { useEffect, useRef } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'neutral';
  busy?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const cancelBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    cancelBtnRef.current?.focus();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] bg-[var(--clavion-overlay)] backdrop-blur-[2px] flex items-center justify-center p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="clavion-confirm-title"
      aria-describedby="clavion-confirm-desc"
      onClick={() => {
        if (!busy) onCancel();
      }}
    >
      <div
        className="w-full max-w-[400px] rounded-2xl bg-[var(--clavion-surface)] border border-[var(--clavion-border-strong)] shadow-[var(--clavion-shadow-elevated)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 pt-5 pb-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              {tone === 'danger' && (
                <div className="w-9 h-9 rounded-xl bg-[var(--clavion-error-bg)] border border-[var(--clavion-error-border)] flex items-center justify-center shrink-0 text-[var(--clavion-error-accent)] mt-0.5">
                  <AlertTriangle className="w-4 h-4" />
                </div>
              )}
              <div>
                <h2
                  id="clavion-confirm-title"
                  className="text-[15.5px] font-semibold text-[var(--clavion-ink)] leading-snug"
                >
                  {title}
                </h2>
                <p
                  id="clavion-confirm-desc"
                  className="mt-1.5 text-[13px] text-[var(--clavion-ink-muted)] leading-relaxed"
                >
                  {description}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onCancel}
              disabled={busy}
              aria-label="Close confirmation dialog"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer shrink-0 disabled:opacity-50"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[var(--clavion-border)] bg-[var(--clavion-surface-subtle)]/50 flex items-center justify-end gap-2">
          <button
            ref={cancelBtnRef}
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="min-h-[38px] px-4 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[13px] font-medium text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={() => void onConfirm()}
            disabled={busy}
            className={`min-h-[38px] px-4 rounded-xl text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 ${
              tone === 'danger'
                ? 'bg-[var(--clavion-error)] hover:opacity-90 text-white'
                : 'bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)]'
            }`}
          >
            {busy ? 'Working...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
