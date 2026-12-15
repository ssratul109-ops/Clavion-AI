import { Check, Copy, Download, ExternalLink, Share, Smartphone, X } from 'lucide-react';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'settings' | 'banner';
}

const BANNER_DISMISSED_KEY = 'clavion_pwa_banner_dismissed_v2';

export function PWAInstallButton({ variant = 'header' }: PWAInstallButtonProps) {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isAndroid,
    isMobile,
    isInIframe,
    isWebView,
    isProtectedPreviewHost,
    androidChromeIntentUrl,
    install,
  } = usePWAInstall();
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
    const needsChromeBreakout = isAndroid && (isInIframe || isWebView);
    const shouldShowBanner =
      !isInstalled && !bannerDismissed && (isInstallable || (isMobile && (isInIframe || isWebView || isIOS || isAndroid)));
    if (!shouldShowBanner) return null;

    const currentUrl = typeof window !== 'undefined' ? window.location.href : '/';

    return (
      <>
        <div
          role="region"
          aria-label="Install Clavion mobile app"
          style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
          className="fixed top-[58px] right-3 left-3 sm:left-auto sm:right-6 sm:max-w-sm z-40 flex items-center justify-between gap-2.5 px-3 py-2 rounded-2xl border border-[var(--clavion-accent)]/40 bg-[var(--clavion-surface-elevated)] text-xs"
        >
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-xl bg-[var(--clavion-accent-soft)] flex items-center justify-center shrink-0">
              <Smartphone className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />
            </div>
            <div className="min-w-0">
              <div className="font-semibold text-[var(--clavion-ink)] truncate">Clavion Phone App</div>
              <div className="text-[11px] text-[var(--clavion-ink-muted)] truncate">
                {isInstallable
                  ? 'Tap Install for 1-click home screen app'
                  : needsChromeBreakout
                    ? 'Open in Chrome to enable install'
                    : isIOS
                      ? 'Add to iPhone Home Screen'
                      : 'Install from Chrome menu (⋮)'}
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
            ) : needsChromeBreakout ? (
              <a
                href={androidChromeIntentUrl}
                data-testid="open-in-chrome-btn"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl font-medium bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Chrome</span>
              </a>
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
                <span>Guide</span>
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
            isWebView={isWebView}
            isProtectedPreviewHost={isProtectedPreviewHost}
            androidChromeIntentUrl={androidChromeIntentUrl}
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
                : isAndroid && (isInIframe || isWebView)
                  ? 'Open directly in Google Chrome using the button to unlock phone installation.'
                  : isInIframe
                    ? 'Open this app in a full browser tab to enable phone installation.'
                    : isIOS
                      ? 'In Safari, tap Share and choose "Add to Home Screen" for full-screen mobile use.'
                      : 'Install to your home screen via Chrome menu (⋮ → Add to home screen).'}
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
            isWebView={isWebView}
            isProtectedPreviewHost={isProtectedPreviewHost}
            androidChromeIntentUrl={androidChromeIntentUrl}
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
        className={`inline-flex items-center gap-1.5 px-2 sm:px-2.5 min-h-[36px] sm:min-h-[38px] rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] ${
          isInstallable
            ? 'border border-[var(--clavion-accent)] bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)]'
            : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]'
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
          isWebView={isWebView}
          isProtectedPreviewHost={isProtectedPreviewHost}
          androidChromeIntentUrl={androidChromeIntentUrl}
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
  isWebView,
  isProtectedPreviewHost,
  androidChromeIntentUrl,
  onClose,
}: {
  isIOS: boolean;
  isAndroid: boolean;
  isInIframe: boolean;
  isWebView: boolean;
  isProtectedPreviewHost: boolean;
  androidChromeIntentUrl: string;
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

  const modalContent = (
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

        {(isInIframe || isWebView) && appUrl && (
          <div className="rounded-xl border border-[var(--clavion-accent)]/40 bg-[var(--clavion-accent-soft)] p-3 space-y-2">
            <p className="text-xs text-[var(--clavion-ink)] leading-relaxed">
              {isAndroid
                ? 'You are viewing inside an in-app browser or preview frame, which blocks phone installation. Tap below to break out directly into Google Chrome:'
                : 'This preview is inside an embedded frame, so the browser hides native installation. Open directly in a browser tab:'}
            </p>
            <a
              href={isAndroid ? androidChromeIntentUrl : appUrl}
              target={isAndroid ? undefined : '_blank'}
              rel={isAndroid ? undefined : 'noopener noreferrer'}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-semibold bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>{isAndroid ? 'Open in Google Chrome' : 'Open in Browser to Install'}</span>
            </a>
          </div>
        )}

        {isProtectedPreviewHost && (
          <div className="rounded-xl border border-[var(--clavion-warning-border)] bg-[var(--clavion-warning-bg)] p-3 text-[11.5px] text-[var(--clavion-warning-ink)] leading-relaxed">
            <strong>Why 1-tap APK install pauses on preview URLs:</strong> AI Studio preview links sit behind Google login, which prevents Google Play WebAPK from fetching icons anonymously. You can still add it right now in Chrome via{' '}
            <strong>⋮ &rarr; Add to home screen &rarr; Install</strong>, or deploy publicly without login for automatic 1-tap install.
          </div>
        )}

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
              Open this URL directly in{' '}
              <strong className="text-[var(--clavion-ink)]">{isAndroid ? 'Google Chrome' : 'Chrome or Edge'}</strong>.
            </li>
            <li>
              Tap browser menu (<strong className="text-[var(--clavion-ink)]">⋮</strong>) in the top right corner.
            </li>
            <li>
              Tap <strong className="text-[var(--clavion-ink)]">Add to home screen</strong> &rarr;{' '}
              <strong className="text-[var(--clavion-ink)]">Install</strong> (or <strong className="text-[var(--clavion-ink)]">Create shortcut</strong>).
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

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
