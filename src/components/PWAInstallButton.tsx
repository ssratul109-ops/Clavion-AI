import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Package,
  Share,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useApkStatus, usePWAInstall, type PublicApkStatus } from '../hooks/usePWAInstall';
import {
  buildPwabuilderUrl,
  downloadAndroidApkKitZip,
  isAiStudioPrivatePreviewHost,
  sanitizeAndroidPackageId,
} from '../lib/apkBuilder';

interface PWAInstallButtonProps {
  variant?: 'header' | 'settings' | 'banner';
}

const BANNER_DISMISSED_KEY = 'clavion_pwa_banner_dismissed_v2';

function formatApkSize(bytes: number | null): string | null {
  if (!bytes || bytes <= 0) return null;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function PWAInstallButton({ variant = 'header' }: PWAInstallButtonProps) {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isAndroid,
    isChromeAndroid,
    isMobile,
    isInIframe,
    isWebView,
    isProtectedPreviewHost,
    swReady,
    androidChromeIntentUrl,
    install,
  } = usePWAInstall();
  const apkStatus = useApkStatus();
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [initialModalTab, setInitialModalTab] = useState<'install' | 'apk'>('install');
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

  const handleAction = async (preferredTab?: 'install' | 'apk') => {
    if (preferredTab !== 'apk' && isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setInitialModalTab(preferredTab ?? 'install');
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
    const needsChromeBreakout = isAndroid && (isInIframe || isWebView) && !isInstallable;
    const shouldShowBanner =
      !isInstalled &&
      !bannerDismissed &&
      isMobile &&
      (isInstallable || apkStatus.available || isInIframe || isWebView || isIOS || isAndroid);
    if (!shouldShowBanner) return null;

    const currentUrl = typeof window !== 'undefined' ? window.location.href : '/';

    return (
      <>
        <div
          role="region"
          aria-label="Install Clavion mobile app"
          style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
          className="fixed top-[60px] right-3.5 left-3.5 sm:top-[64px] sm:left-auto sm:right-6 sm:w-[372px] z-40 flex items-center justify-between gap-2.5 px-3 py-2 sm:px-3.5 sm:py-2.5 rounded-2xl border border-[var(--clavion-border-strong)] sm:border-[var(--clavion-accent)]/40 bg-[var(--clavion-surface-elevated)]/95 backdrop-blur-md text-xs"
        >
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-xl bg-[var(--clavion-accent-soft)] flex items-center justify-center shrink-0">
              <Smartphone className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />
            </div>
            <div className="min-w-0">
              <div className="font-semibold text-[var(--clavion-ink)] truncate">
                {isInstallable
                  ? 'Install Clavion App'
                  : apkStatus.available
                    ? 'Clavion Android App (.APK)'
                    : 'Install Clavion on Phone'}
              </div>
              <div className="text-[11px] text-[var(--clavion-ink-muted)] truncate">
                {isInstallable
                  ? 'Tap Install for 1-tap home screen app'
                  : needsChromeBreakout
                    ? 'Open in Chrome to install Clavion'
                    : apkStatus.available && isAndroid
                      ? 'Tap Download APK or install via Chrome'
                      : isIOS
                        ? 'Add to iPhone Home Screen'
                        : 'Get standalone Clavion phone app'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {isInstallable ? (
              <button
                type="button"
                onClick={() => void handleAction('install')}
                data-testid="banner-install-app-btn"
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
            ) : apkStatus.available && apkStatus.downloadUrl && isAndroid ? (
              <a
                href={apkStatus.downloadUrl}
                download={apkStatus.fileName}
                data-testid="banner-direct-apk-btn"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl font-medium bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download APK</span>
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
                onClick={() => void handleAction('install')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl font-medium bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Install App</span>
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
            initialTab={initialModalTab}
            apkStatus={apkStatus}
            isInstallable={isInstallable}
            onInstallPwa={() => void install()}
            isIOS={isIOS}
            isAndroid={isAndroid}
            isChromeAndroid={isChromeAndroid}
            isInIframe={isInIframe}
            isWebView={isWebView}
            isProtectedPreviewHost={isProtectedPreviewHost}
            swReady={swReady}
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
            <span>Clavion Mobile App &amp; Android .APK</span>
          </div>
          <p className="text-xs text-[var(--clavion-ink-muted)] mt-1 leading-relaxed">
            {apkStatus.available
              ? 'Official Clavion-AI.apk is live! Anyone can download and install it directly on Android, or install instantly via browser.'
              : isInstalled
                ? 'Running in installed standalone app mode.'
                : isInstallable
                  ? 'Ready for 1-click home screen install on this device.'
                  : 'Install directly to your phone or desktop home screen, or open the Android .APK section.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-center">
          {apkStatus.available && apkStatus.downloadUrl ? (
            <a
              href={apkStatus.downloadUrl}
              download={apkStatus.fileName}
              data-testid="settings-direct-apk-link"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] whitespace-nowrap transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Android .APK</span>
            </a>
          ) : null}

          {isInstalled ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]">
              <Check className="w-3.5 h-3.5" />
              <span>Installed</span>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => void handleAction()}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                apkStatus.available
                  ? 'border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] hover:border-[var(--clavion-accent)] text-[var(--clavion-ink)]'
                  : 'bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)]'
              }`}
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isInstallable ? 'Install App' : isIOS ? 'iOS Setup' : 'Install App'}</span>
            </button>
          )}

          {!apkStatus.available && (
            <button
              type="button"
              data-testid="settings-apk-hub-btn"
              onClick={() => void handleAction('apk')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] hover:border-[var(--clavion-accent)] text-[var(--clavion-ink)] whitespace-nowrap transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />
              <span>Android .APK</span>
            </button>
          )}
        </div>

        {showGuideModal && (
          <GuideModal
            initialTab={initialModalTab}
            apkStatus={apkStatus}
            isInstallable={isInstallable}
            onInstallPwa={() => void install()}
            isIOS={isIOS}
            isAndroid={isAndroid}
            isChromeAndroid={isChromeAndroid}
            isInIframe={isInIframe}
            isWebView={isWebView}
            isProtectedPreviewHost={isProtectedPreviewHost}
            swReady={swReady}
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
        aria-label="Install Clavion mobile app or download Android APK"
        title={isInstallable ? 'Install Clavion App' : apkStatus.available ? 'Download Clavion App (.APK) or Install' : 'Get Clavion App'}
        className={`inline-flex items-center justify-center gap-1.5 w-10 h-10 sm:w-auto sm:h-auto sm:px-2.5 sm:min-h-[38px] rounded-full sm:rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] ${
          isInstallable || apkStatus.available
            ? 'sm:border sm:border-[var(--clavion-accent)] sm:bg-[var(--clavion-accent)] sm:hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-ink)] sm:text-[var(--clavion-accent-contrast)] hover:bg-[var(--clavion-surface-hover)]'
            : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]'
        }`}
      >
        {isInstallable || apkStatus.available ? (
          <Download className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
        ) : (
          <Smartphone className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[var(--clavion-accent-ink)] shrink-0" />
        )}
        <span className={isInstallable || apkStatus.available ? 'hidden sm:inline' : 'hidden md:inline'}>
          {isInstallable ? 'Install' : apkStatus.available ? 'Download App' : 'Get App'}
        </span>
      </button>

      {showGuideModal && (
        <GuideModal
          initialTab={initialModalTab}
          apkStatus={apkStatus}
          isInstallable={isInstallable}
          onInstallPwa={() => void install()}
          isIOS={isIOS}
          isAndroid={isAndroid}
          isChromeAndroid={isChromeAndroid}
          isInIframe={isInIframe}
          isWebView={isWebView}
          isProtectedPreviewHost={isProtectedPreviewHost}
          swReady={swReady}
          androidChromeIntentUrl={androidChromeIntentUrl}
          onClose={() => setShowGuideModal(false)}
        />
      )}
    </>
  );
}

function GuideModal({
  initialTab = 'install',
  apkStatus,
  isInstallable,
  onInstallPwa,
  isIOS,
  isAndroid,
  isChromeAndroid,
  isInIframe,
  isWebView,
  isProtectedPreviewHost,
  swReady,
  androidChromeIntentUrl,
  onClose,
}: {
  initialTab?: 'install' | 'apk';
  apkStatus: PublicApkStatus;
  isInstallable: boolean;
  onInstallPwa: () => void;
  isIOS: boolean;
  isAndroid: boolean;
  isChromeAndroid: boolean;
  isInIframe: boolean;
  isWebView: boolean;
  isProtectedPreviewHost: boolean;
  swReady: boolean;
  androidChromeIntentUrl: string;
  onClose: () => void;
}) {
  const [modalTab, setModalTab] = useState<'install' | 'apk'>(initialTab);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [showOwnerTools, setShowOwnerTools] = useState(false);

  const defaultOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const appUrl = typeof window !== 'undefined' ? window.location.href : '';

  const [publicUrlInput, setPublicUrlInput] = useState(defaultOrigin);
  const [packageIdInput, setPackageIdInput] = useState('ai.clavion.twa');
  const [checkingPwa, setCheckingPwa] = useState(false);
  const [pwaReadiness, setPwaReadiness] = useState<{
    manifestOk: boolean;
    assetLinksOk: boolean;
    iconsOk: boolean;
    message: string;
  } | null>(null);
  const [downloadingKit, setDownloadingKit] = useState(false);
  const [kitDownloaded, setKitDownloaded] = useState(false);

  const safePackageId = sanitizeAndroidPackageId(packageIdInput);
  const pwabuilderHref = buildPwabuilderUrl(publicUrlInput || defaultOrigin);
  const targetLooksPrivate = isAiStudioPrivatePreviewHost(publicUrlInput || defaultOrigin);
  const sizeLabel = formatApkSize(apkStatus.fileSizeBytes);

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

  const handleVerifyPwaReady = async () => {
    setCheckingPwa(true);
    try {
      const [mRes, aRes, iRes] = await Promise.all([
        fetch('/manifest.webmanifest').catch(() => fetch('/manifest.json').catch(() => null)),
        fetch('/.well-known/assetlinks.json').catch(() => null),
        fetch('/pwa-512x512.png').catch(() => null),
      ]);
      const manifestOk = Boolean(mRes?.ok);
      const iconsOk = Boolean(iRes?.ok);
      let assetLinksOk = false;
      if (aRes?.ok) {
        try {
          const parsed = (await aRes.json()) as Array<{
            target?: { sha256_cert_fingerprints?: string[] };
          }>;
          assetLinksOk =
            Array.isArray(parsed) &&
            parsed.some((entry) =>
              entry?.target?.sha256_cert_fingerprints?.some(
                (fp) =>
                  typeof fp === 'string' &&
                  !/REPLACE_WITH_/i.test(fp) &&
                  fp.replace(/[^0-9a-fA-F]/g, '').length === 64,
              ),
            );
        } catch {
          assetLinksOk = false;
        }
      }
      setPwaReadiness({
        manifestOk,
        assetLinksOk,
        iconsOk,
        message:
          manifestOk && assetLinksOk && iconsOk
            ? 'Manifest, 512px icons, Service Worker, and Digital Asset Links SHA-256 are verified — Android APK hides the Chrome URL bar!'
            : manifestOk && iconsOk && !assetLinksOk
              ? 'PWA standalone install (Chrome -> Install App) has NO URL bar. For a custom .APK, set your SHA-256 fingerprint in Admin Settings -> AssetLinks so Android hides the URL bar.'
              : 'Some PWA assets could not be verified on this host yet.',
      });
    } finally {
      setCheckingPwa(false);
    }
  };

  const handleDownloadApkKit = async () => {
    setDownloadingKit(true);
    try {
      await downloadAndroidApkKitZip({
        appUrl: publicUrlInput || defaultOrigin,
        packageId: safePackageId,
      });
      setKitDownloaded(true);
      setTimeout(() => setKitDownloaded(false), 2500);
    } finally {
      setDownloadingKit(false);
    }
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 backdrop-blur-xs"
      style={{ backgroundColor: 'var(--clavion-overlay)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-guide-title"
      onClick={onClose}
    >
      <div
        style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 max-h-[88vh] overflow-y-auto"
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
              Get Clavion App &amp; .APK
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

        {/* Mode Switcher: Quick Browser Install vs Direct Android APK Download */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)]">
          <button
            type="button"
            onClick={() => setModalTab('install')}
            className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              modalTab === 'install'
                ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)] font-semibold'
                : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>Instant Phone App</span>
          </button>
          <button
            type="button"
            data-testid="modal-tab-apk"
            onClick={() => setModalTab('apk')}
            className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              modalTab === 'apk'
                ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)] font-semibold'
                : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            <span>Android .APK</span>
            {apkStatus.available && (
              <span className="text-[10px] font-mono-code text-emerald-500">· Ready</span>
            )}
          </button>
        </div>

        {modalTab === 'install' ? (
          <div className="space-y-4">
            {isInstallable && (
              <button
                type="button"
                onClick={onInstallPwa}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-semibold bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Install Clavion App Now (1 Tap)</span>
              </button>
            )}

            {(isInIframe || isWebView || (isAndroid && !isChromeAndroid && !isInstallable)) && appUrl && (
              <div className="rounded-xl border border-[var(--clavion-accent)]/40 bg-[var(--clavion-accent-soft)] p-3 space-y-2">
                <p className="text-xs text-[var(--clavion-ink)] leading-relaxed">
                  {isAndroid
                    ? isInIframe || isWebView
                      ? 'You are inside an in-app browser (WhatsApp / Messenger / Facebook), where app install is hidden. Tap below to open directly in Google Chrome:'
                      : 'App install works best in Google Chrome on Android. Tap below to open this page in Chrome:'
                    : 'This preview is inside an embedded frame. Open directly in a browser tab to install:'}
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
                <strong>Preview Notice:</strong> Private preview links sit behind Google login. Use your public site URL so every visitor can install cleanly.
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
              <div className="space-y-3">
                <ol className="space-y-2.5 text-xs text-[var(--clavion-ink-muted)] leading-relaxed list-decimal list-inside">
                  <li>
                    Open in a regular (non-Incognito) tab in{' '}
                    <strong className="text-[var(--clavion-ink)]">{isAndroid ? 'Google Chrome' : 'Chrome or Edge'}</strong>.
                  </li>
                  <li>
                    Tap browser menu (<strong className="text-[var(--clavion-ink)]">⋮</strong>) in the top-right corner.
                  </li>
                  <li>
                    Tap <strong className="text-[var(--clavion-ink)]">Install app</strong>{' '}
                    <span className="text-[var(--clavion-ink-subtle)]">(or</span>{' '}
                    <strong className="text-[var(--clavion-ink)]">Add to home screen</strong> &rarr;{' '}
                    <strong className="text-[var(--clavion-ink)]">Install</strong>
                    <span className="text-[var(--clavion-ink-subtle)]">)</span>.
                  </li>
                </ol>

                {isAndroid && !isInstallable && (
                  <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-2.5 text-[11px] text-[var(--clavion-ink-muted)] flex items-center justify-between gap-2">
                    <span>
                      {swReady
                        ? 'App engine ready — if menu shows neither option, open in regular Chrome (not Incognito).'
                        : 'Preparing offline app engine…'}
                    </span>
                    <a
                      href={androidChromeIntentUrl}
                      className="shrink-0 font-semibold text-[var(--clavion-accent-ink)] hover:underline"
                    >
                      Open Chrome
                    </a>
                  </div>
                )}
              </div>
            )}

            {apkStatus.available && apkStatus.downloadUrl && (
              <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[var(--clavion-ink)]">Want the Android .APK file?</div>
                  <div className="text-[11px] text-[var(--clavion-ink-muted)]">Direct download for any Android phone</div>
                </div>
                <a
                  href={apkStatus.downloadUrl}
                  download={apkStatus.fileName}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download APK</span>
                </a>
              </div>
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
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-medium bg-[var(--clavion-surface)] border border-[var(--clavion-border)] hover:border-[var(--clavion-accent)] text-[var(--clavion-ink)] transition-colors cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Share Link</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3.5" data-testid="android-apk-hub">
            {apkStatus.available && apkStatus.downloadUrl ? (
              <div className="space-y-3.5">
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-emerald-500/20 flex items-center justify-center shrink-0">
                      <Package className="w-4 h-4 text-emerald-500" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--clavion-ink)]">Clavion AI Android App (.APK)</div>
                      <div className="text-[11px] text-[var(--clavion-ink-muted)] mt-0.5">
                        {apkStatus.fileName}
                        {sizeLabel ? ` · ${sizeLabel}` : ''} · Ready for any Android phone
                      </div>
                    </div>
                  </div>

                  <a
                    href={apkStatus.downloadUrl}
                    download={apkStatus.fileName}
                    data-testid="direct-apk-download-btn"
                    className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-xs font-semibold bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download Clavion AI (.APK){sizeLabel ? ` · ${sizeLabel}` : ''}</span>
                  </a>
                </div>

                <ol className="text-xs text-[var(--clavion-ink-muted)] leading-relaxed list-decimal list-inside space-y-1.5 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3.5">
                  <li>
                    Tap <strong className="text-[var(--clavion-ink)]">Download Clavion AI (.APK)</strong> above to save the installer to your phone.
                  </li>
                  <li>
                    Open the downloaded <code className="font-mono-code text-[var(--clavion-ink)]">{apkStatus.fileName}</code> file and allow{' '}
                    <strong className="text-[var(--clavion-ink)]">&ldquo;Install unknown apps&rdquo;</strong> if Android asks.
                  </li>
                  <li>
                    Tap <strong className="text-[var(--clavion-ink)]">Install</strong> &rarr; open <strong className="text-[var(--clavion-ink)]">Clavion AI</strong> from your home screen!
                  </li>
                </ol>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3.5 space-y-2.5">
                  <div className="text-xs font-semibold text-[var(--clavion-ink)]">
                    Direct .APK file is not uploaded by the site owner yet
                  </div>
                  <p className="text-[11.5px] text-[var(--clavion-ink-muted)] leading-relaxed">
                    You can still install Clavion right now in 1 tap using your browser&apos;s built-in app installer (no APK file needed):
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      if (isInstallable) {
                        onInstallPwa();
                      } else {
                        setModalTab('install');
                      }
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-semibold bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] transition-colors cursor-pointer"
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>{isInstallable ? 'Install Clavion Now (1 Tap)' : 'Open Instant App Install Steps'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Collapsible Owner / Developer Tools so regular users only see 1-click download */}
            <div className="pt-1 border-t border-[var(--clavion-border)]">
              <button
                type="button"
                data-testid="toggle-owner-apk-tools"
                onClick={() => setShowOwnerTools((prev) => !prev)}
                className="w-full flex items-center justify-between py-1.5 text-[11px] font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] cursor-pointer"
              >
                <span>Site Owner: Publish / Build .APK for All Visitors</span>
                {showOwnerTools ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>

              {showOwnerTools && (
                <div className="mt-2 space-y-3 pt-2 border-t border-[var(--clavion-border)]/60">
                  <div className="rounded-xl border border-[var(--clavion-accent)]/35 bg-[var(--clavion-accent-soft)] p-3 text-[11px] text-[var(--clavion-ink)] leading-relaxed">
                    Build your signed <strong>.apk</strong> once below, then upload it in{' '}
                    <strong>Admin Dashboard &rarr; Settings</strong> (or set a GitHub Release URL /{' '}
                    <code>public/downloads/clavion-ai.apk</code>) so every visitor sees a 1-click{' '}
                    <strong>Download Clavion AI (.APK)</strong> button!
                  </div>

                  {targetLooksPrivate && (
                    <div className="rounded-xl border border-[var(--clavion-warning-border)] bg-[var(--clavion-warning-bg)] p-2.5 text-[11px] text-[var(--clavion-warning-ink)] leading-relaxed flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <div>
                        Paste your public <code>https://...</code> site URL below (avoid private preview URLs behind login).
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--clavion-ink)] mb-1">
                        Public App URL (for APK target)
                      </label>
                      <input
                        type="url"
                        value={publicUrlInput}
                        onChange={(e) => setPublicUrlInput(e.target.value)}
                        placeholder="https://clavion-ai-1.onrender.com"
                        className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--clavion-ink)] mb-1">
                        Android Package ID
                      </label>
                      <input
                        type="text"
                        value={packageIdInput}
                        onChange={(e) => setPackageIdInput(e.target.value)}
                        placeholder="ai.clavion.twa"
                        className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2 text-xs font-mono-code text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleVerifyPwaReady()}
                    disabled={checkingPwa}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-medium border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] text-[var(--clavion-ink)] transition-colors cursor-pointer"
                  >
                    {checkingPwa ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                    )}
                    <span>{checkingPwa ? 'Checking Manifest & Icons…' : 'Check APK / PWA Readiness'}</span>
                  </button>

                  {pwaReadiness && (
                    <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-2.5 text-[11px] space-y-1">
                      <div className="flex flex-wrap gap-2 font-medium">
                        <span className={pwaReadiness.manifestOk ? 'text-emerald-500' : 'text-rose-500'}>
                          {pwaReadiness.manifestOk ? '✓ Manifest OK' : '✕ Manifest Missing'}
                        </span>
                        <span className={pwaReadiness.iconsOk ? 'text-emerald-500' : 'text-rose-500'}>
                          {pwaReadiness.iconsOk ? '✓ 512px Icons OK' : '✕ Icons Missing'}
                        </span>
                        <span className={pwaReadiness.assetLinksOk ? 'text-emerald-500' : 'text-rose-500'}>
                          {pwaReadiness.assetLinksOk ? '✓ assetlinks.json OK' : '✕ AssetLinks Missing'}
                        </span>
                      </div>
                      <p className="text-[var(--clavion-ink-muted)]">{pwaReadiness.message}</p>
                    </div>
                  )}

                  <div className="space-y-2">
                    <a
                      href={pwabuilderHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-testid="pwabuilder-apk-link"
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-semibold bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Generate .APK via PWABuilder</span>
                    </a>

                    <button
                      type="button"
                      data-testid="download-apk-kit-btn"
                      disabled={downloadingKit}
                      onClick={() => void handleDownloadApkKit()}
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-medium border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] text-[var(--clavion-ink)] transition-colors cursor-pointer"
                    >
                      {downloadingKit ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : kitDownloaded ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <Download className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />
                      )}
                      <span>
                        {kitDownloaded
                          ? 'Downloaded clavion-android-apk-kit.zip'
                          : 'Download Bubblewrap Build Kit (.zip)'}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
