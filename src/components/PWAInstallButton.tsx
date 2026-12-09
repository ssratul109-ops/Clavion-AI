import { Check, Share, Smartphone, X } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'settings';
}

export function PWAInstallButton({ variant = 'header' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled && variant === 'header') {
    return null;
  }

  const handleAction = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuideModal(true);
  };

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
                ? 'Install Clavion directly onto your Android, iOS, or desktop home screen.'
                : isIOS
                  ? 'In Safari, tap Share and choose "Add to Home Screen" for full-screen mobile use.'
                  : 'Open in Chrome/Edge and select "Install app" or "Add to Home screen" for standalone mobile use.'}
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
            <Smartphone className="w-3.5 h-3.5" />
            <span>{isInstallable ? 'Install App' : isIOS ? 'iOS Setup' : 'How to Install'}</span>
          </button>
        )}

        {showGuideModal && (
          <GuideModal
            isIOS={isIOS}
            isAndroid={isAndroid}
            onClose={() => setShowGuideModal(false)}
          />
        )}
      </div>
    );
  }

  // Header button: shows whenever Chromium exposes native install prompt OR on iOS Safari
  if (!isInstallable && !isIOS) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void handleAction()}
        aria-label="Install Clavion mobile app"
        title="Install Clavion App"
        className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 min-h-[38px] rounded-xl border border-[var(--clavion-accent)]/40 bg-[var(--clavion-accent-soft)] hover:bg-[var(--clavion-accent)] hover:text-[var(--clavion-accent-contrast)] text-xs font-medium text-[var(--clavion-accent-ink)] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
      >
        <Smartphone className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline">{isIOS && !isInstallable ? 'Install on iOS' : 'Install App'}</span>
      </button>

      {showGuideModal && (
        <GuideModal
          isIOS={isIOS}
          isAndroid={isAndroid}
          onClose={() => setShowGuideModal(false)}
        />
      )}
    </>
  );
}

function GuideModal({
  isIOS,
  isAndroid,
  onClose,
}: {
  isIOS: boolean;
  isAndroid: boolean;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'var(--clavion-overlay)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-guide-title"
      onClick={onClose}
    >
      <div
        style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
        className="w-full max-w-sm rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-[var(--clavion-accent-ink)]" />
            <h3
              id="pwa-install-guide-title"
              className="font-display text-base font-semibold text-[var(--clavion-ink)]"
            >
              {isIOS ? 'Install Clavion on iPhone / iPad' : 'Install Clavion Mobile App'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)] cursor-pointer"
            aria-label="Close install guide"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isIOS ? (
          <ol className="space-y-2.5 text-xs text-[var(--clavion-ink-muted)] leading-relaxed list-decimal list-inside">
            <li>
              Open this page in <strong className="text-[var(--clavion-ink)]">Safari</strong> (outside in-app browsers).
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
              Open the <strong className="text-[var(--clavion-ink)]">Shared App URL</strong> directly in{' '}
              <strong className="text-[var(--clavion-ink)]">{isAndroid ? 'Android Chrome' : 'Chrome or Edge'}</strong>.
            </li>
            <li>
              Tap the browser menu (<strong className="text-[var(--clavion-ink)]">⋮</strong>) or install icon in the address bar.
            </li>
            <li>
              Select <strong className="text-[var(--clavion-ink)]">Install app</strong> /{' '}
              <strong className="text-[var(--clavion-ink)]">Add to Home screen</strong>.
            </li>
          </ol>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2 rounded-xl text-xs font-medium bg-[var(--clavion-surface)] border border-[var(--clavion-border)] hover:border-[var(--clavion-border-strong)] text-[var(--clavion-ink)] transition-colors cursor-pointer"
        >
          Done
        </button>
      </div>
    </div>
  );
}
