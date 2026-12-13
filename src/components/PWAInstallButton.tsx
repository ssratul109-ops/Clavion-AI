import { Check, Copy, Download, ExternalLink, Share, Smartphone, X } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'settings' | 'banner';
}

const BANNER_DISMISSED_KEY = 'clavion_pwa_banner_dismissed_v1';

export function PWAInstallButton({ variant = 'header' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, isMobile, isInIframe, install } =
    usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(() => {
    try {
      return typeof window !== 'undefined' && window.sessionStorage.getItem(BANNER_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });

  if (isInstalled && variant !== 'settings') {
    return null;
  }

  const handleAction = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setShowGuideModal(true);
  };

  const dismissBanner = () => {
    setBannerDismissed(true);
    try {
      window.sessionStorage.setItem(BANNER_DISMISSED_KEY, '1');
    } catch {
      // Ignore storage failures
    }
  };

  if (variant === 'banner') {
    const shouldShowBanner =
      !isInstalled && !bannerDismissed && (isInstallable || (isMobile && (isInIframe || isIOS || isAndroid)));
    if (!shouldShowBanner) return null;

    const currentUrl = typeof window !== 'undefined' ? window.location.href : '/';

    return (
      <>
        <div
          role="region"
          aria-label="Install Clavion mobile app"
          style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
          className="fixed top-[60px] right-3 left-3 sm:left-auto sm:right-6 sm:max-w-sm z-40 flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-2xl border border-[var(--clavion-accent)]/40 bg-[var(--clavion-surface-elevated)] text-xs"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[var(--clavion-accent-soft)] flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4 text-[var(--clavion-accent-ink)]" />
            </div>
            <div className="min-w-0">
              <div className="font-semibold text-[var(--clavion-ink)] truncate">Clavion Mobile App</div>
              <div className="text-[11px] text-[var(--clavion-ink-muted)] truncate">
                {isInstallable
                  ? 'Tap once to install on your device'
                  : isInIframe
                    ? 'Open direct tab to install in 1 tap'
                    : isIOS
                      ? 'Add to iPhone Home Screen'
                      : 'Install for full-screen mobile access'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {isInstallable ? (
              <button
                type="button"
                onClick={() => void handleAction()}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl font-medium bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Install</span>
              </button>
            ) : isInIframe ? (
              <a
                href={currentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl font-medium bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={() => setShowGuideModal(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl font-medium bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Install</span>
              </button>
            )}

            <button
              type="button"
              onClick={dismissBanner}
              aria-label="Dismiss install banner"
              className="p-1.5 rounded-lg text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {showGuideModal && (
          <GuideModal
            isIOS={isIOS}
            isAndroid={isAndroid}
            isInIframe={isInIframe}
            onClose={() => setShowGuideModal(false)}
          />
        )}
      </>
    );
  }

  if (variant === 'settings') {
    return (
      <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-medium text-[var(--clavion-ink)]">
            <Smartphone className="w-4 h-4 text-[var(--clavion-accent-ink)] shrink-0" />
            <span>Clavion Mobile App</span>
          </div>
          <p className="text-xs text-[var(--clavion-ink-muted)] mt-1 leading-relaxed">
            {isInstalled
              ? 'Running in installed standalone app mode.'
              : isInstallable
                ? 'Ready for 1-click install onto your phone or desktop home screen.'
                : isInIframe
                  ? 'Open this app in a full browser tab to enable 1-click phone installation.'
                  : isIOS
                    ? 'In Safari, tap Share and choose "Add to Home Screen" for full-screen mobile use.'
                    : 'Install as a full-screen mobile or desktop app directly from Chrome, Edge, or Safari.'}
          </p>
        </div>

        {isInstalled ? (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)] shrink-0 self-start sm:self-center">
            <Check className="w-3.5 h-3.5" />
            <span>Installed</span>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => void handleAction()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] whitespace-nowrap transition-colors shrink-0 self-start sm:self-center cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isInstallable ? 'Install App' : isIOS ? 'iOS Setup' : 'Install Phone App'}</span>
          </button>
        )}

        {showGuideModal && (
          <GuideModal
            isIOS={isIOS}
            isAndroid={isAndroid}
            isInIframe={isInIframe}
            onClose={() => setShowGuideModal(false)}
          />
        )}
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void handleAction()}
        aria-label="Install Clavion mobile app"
        title={isInstallable ? 'Install Clavion App in 1 click' : 'Install Clavion Phone App'}
        className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 min-h-[38px] rounded-xl border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] ${
          isInstallable
            ? 'border-[var(--clavion-accent)] bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)]'
            : 'border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-border-strong)] text-[var(--clavion-ink)]'
        }`}
      >
        {isInstallable ? (
          <Download className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <Smartphone className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)] shrink-0" />
        )}
        <span className={isInstallable || isMobile ? 'inline' : 'hidden md:inline'}>
          {isInstallable ? 'Install' : isIOS || isAndroid ? 'Install' : 'Get App'}
        </span>
      </button>

      {showGuideModal && (
        <GuideModal
          isIOS={isIOS}
          isAndroid={isAndroid}
          isInIframe={isInIframe}
          onClose={() => setShowGuideModal(false)}
        />
      )}
    </>
  );
}

function GuideModal({
  isIOS,
  isAndroid,
  isInIframe,
  onClose,
}: {
  isIOS: boolean;
  isAndroid: boolean;
  isInIframe: boolean;
  onClose: () => void;
}) {
  const [copiedUrl, setCopiedUrl] = useState(false);
  const appUrl = typeof window !== 'undefined' ? window.location.href : '';

  const handleCopyUrl = async () => {
    if (!appUrl) return;
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleShareUrl = async () => {
    if (!appUrl || typeof navigator === 'undefined' || !('share' in navigator)) {
      await handleCopyUrl();
      return;
    }
    try {
      await navigator.share({
        title: 'Clavion AI',
        text: 'Install Clavion AI as a phone app',
        url: appUrl,
      });
    } catch {
      // Share cancelled
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
      style={{ backgroundColor: 'var(--clavion-overlay)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-guide-title"
      onClick={onClose}
    >
      <div
        style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
        className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-[var(--clavion-border-strong)] mx-auto sm:hidden" />

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-[var(--clavion-accent-ink)]" />
            <h3
              id="pwa-install-guide-title"
              className="font-display text-base font-semibold text-[var(--clavion-ink)]"
            >
              {isIOS ? 'Install Clavion on iPhone / iPad' : 'Install Clavion Phone App'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)] cursor-pointer"
            aria-label="Close install guide"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isInIframe && appUrl && (
          <div className="rounded-xl border border-[var(--clavion-accent)]/40 bg-[var(--clavion-accent-soft)] p-3 space-y-2">
            <p className="text-xs text-[var(--clavion-ink)] leading-relaxed">
              This preview is running inside an embedded frame, so your phone browser hides the native 1-click install button. Open it directly in a browser tab to install in 1 tap:
            </p>
            <a
              href={appUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-semibold bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open in Browser to Install</span>
            </a>
          </div>
        )}

        <p className="text-xs text-[var(--clavion-ink-muted)] leading-relaxed">
          Install Clavion as a standalone full-screen app on Android, iOS, or Desktop with offline cache &amp; home-screen shortcuts.
        </p>

        {isIOS ? (
          <ol className="space-y-2.5 text-xs text-[var(--clavion-ink-muted)] leading-relaxed list-decimal list-inside">
            <li>
              Open this app URL directly in <strong className="text-[var(--clavion-ink)]">Safari</strong>.
            </li>
            <li className="flex items-start gap-1.5">
              <span>2. Tap the</span>
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-ink)] font-medium">
                <Share className="w-3 h-3" /> Share
              </span>
              <span>button in Safari toolbar.</span>
            </li>
            <li>
              Scroll down and tap <strong className="text-[var(--clavion-ink)]">Add to Home Screen</strong>.
            </li>
          </ol>
        ) : (
          <ol className="space-y-2.5 text-xs text-[var(--clavion-ink-muted)] leading-relaxed list-decimal list-inside">
            <li>
              Open this URL in{' '}
              <strong className="text-[var(--clavion-ink)]">{isAndroid ? 'Android Chrome' : 'Chrome or Edge'}</strong> (outside preview frames).
            </li>
            <li>
              Tap the <strong className="text-[var(--clavion-ink)]">Install</strong> button or browser menu (<strong className="text-[var(--clavion-ink)]">⋮</strong>).
            </li>
            <li>
              Tap <strong className="text-[var(--clavion-ink)]">Add to home screen</strong> &rarr; <strong className="text-[var(--clavion-ink)]">Install</strong>.
            </li>
          </ol>
        )}

        {appUrl && (
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => void handleCopyUrl()}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-medium bg-[var(--clavion-surface)] border border-[var(--clavion-border)] hover:border-[var(--clavion-border-strong)] text-[var(--clavion-ink)] transition-colors cursor-pointer"
            >
              {copiedUrl ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[var(--clavion-success)]" />
                  <span>Copied Link</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy App Link</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => void handleShareUrl()}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-medium bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] transition-colors cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Send to Phone</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
