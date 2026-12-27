import { AlertTriangle, Check, Copy, ExternalLink, RefreshCw, X } from 'lucide-react';
import { useState } from 'react';
import {
  detectMobileAuthEnvironment,
  type ClassifiedAuthIssue,
} from '../lib/mobileAuth';

interface AuthRecoveryBannerProps {
  issue: ClassifiedAuthIssue | null;
  signingIn?: boolean;
  onTryRedirect?: () => void;
  onTryPopup?: () => void;
  onDismiss?: () => void;
  inline?: boolean;
}

export function AuthRecoveryBanner({
  issue,
  signingIn = false,
  onTryRedirect,
  onTryPopup,
  onDismiss,
  inline = false,
}: AuthRecoveryBannerProps) {
  const [copied, setCopied] = useState(false);

  if (!issue || !issue.message) return null;

  const env = detectMobileAuthEnvironment();
  const showExternalChrome =
    (issue.actionHint === 'open_external_browser' || issue.actionHint === 'check_domain') &&
    Boolean(env.chromeIntentUrl);
  const showCopyUrl =
    issue.actionHint === 'open_external_browser' || issue.actionHint === 'check_domain';

  const handleCopyUrl = async () => {
    if (!env.currentUrl || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(env.currentUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <div
      role="alert"
      data-testid="auth-recovery-banner"
      style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
      className={
        inline
          ? 'rounded-2xl border border-[var(--clavion-warning-border)] bg-[var(--clavion-surface-elevated)] p-3.5 text-xs space-y-2.5'
          : 'fixed top-14 left-3 right-3 sm:left-1/2 sm:-translate-x-1/2 sm:w-[min(520px,calc(100vw-2rem))] z-[70] rounded-2xl border border-[var(--clavion-warning-border)] bg-[var(--clavion-surface-elevated)]/98 backdrop-blur-xl p-3.5 text-xs space-y-2.5 clavion-sheet-enter'
      }
    >
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 w-7 h-7 rounded-xl bg-[var(--clavion-warning-bg)] text-[var(--clavion-warning-ink)] flex items-center justify-center shrink-0">
          <AlertTriangle className="w-4 h-4" />
        </span>
        <div className="flex-1 min-w-0">
          <div className="font-semibold text-[var(--clavion-ink)] text-[12.5px]">
            Mobile Google Sign-In Notice
          </div>
          <p className="text-[var(--clavion-ink-muted)] mt-0.5 leading-relaxed">
            {issue.message}
          </p>
        </div>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss sign-in notice"
            className="p-1 rounded-lg text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 pl-9">
        {showExternalChrome && env.chromeIntentUrl && (
          <a
            href={env.chromeIntentUrl}
            data-testid="auth-open-chrome-btn"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] font-medium transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Open in Chrome</span>
          </a>
        )}

        {onTryRedirect && (
          <button
            type="button"
            data-testid="auth-try-redirect-btn"
            disabled={signingIn}
            onClick={onTryRedirect}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors disabled:opacity-60 cursor-pointer ${
              showExternalChrome
                ? 'border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface)] text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]'
                : 'bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)]'
            }`}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{signingIn ? 'Opening…' : 'Use Redirect Sign-In'}</span>
          </button>
        )}

        {onTryPopup && (
          <button
            type="button"
            data-testid="auth-try-popup-btn"
            disabled={signingIn}
            onClick={onTryPopup}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface)] hover:bg-[var(--clavion-surface-hover)] text-[var(--clavion-ink)] font-medium transition-colors disabled:opacity-60 cursor-pointer"
          >
            <span>Try Sign-In Anyway</span>
          </button>
        )}

        {showCopyUrl && (
          <button
            type="button"
            data-testid="auth-copy-url-btn"
            onClick={() => void handleCopyUrl()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:bg-[var(--clavion-surface-hover)] text-[var(--clavion-ink-muted)] font-medium transition-colors cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Link Copied' : 'Copy Link for Safari'}</span>
          </button>
        )}
      </div>
    </div>
  );
}
