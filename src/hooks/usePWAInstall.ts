import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface Window {
    __clavionInstallPrompt?: BeforeInstallPromptEvent | null;
    __clavionAppInstalled?: boolean;
  }
}

export function buildAndroidChromeIntentUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const scheme = parsed.protocol.replace(':', '') || 'https';
    const pathAndQuery = `${parsed.host}${parsed.pathname}${parsed.search}${parsed.hash}`;
    const fallback = encodeURIComponent(rawUrl);
    return `intent://${pathAndQuery}#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=${fallback};end`;
  } catch {
    return rawUrl;
  }
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() =>
    typeof window !== 'undefined' ? window.__clavionInstallPrompt ?? null : null,
  );
  const [isInstalled, setIsInstalled] = useState(() => {
    if (typeof window === 'undefined') return false;
    return (
      Boolean(window.__clavionAppInstalled) ||
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true
    );
  });
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [isInIframe, setIsInIframe] = useState(false);
  const [isWebView, setIsWebView] = useState(false);
  const [isProtectedPreviewHost, setIsProtectedPreviewHost] = useState(false);

  useEffect(() => {
    const checkStandalone = () =>
      Boolean(window.__clavionAppInstalled) ||
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    setIsInstalled(checkStandalone());

    if (window.__clavionInstallPrompt) {
      setDeferredPrompt(window.__clavionInstallPrompt);
    }

    try {
      setIsInIframe(window.self !== window.top);
    } catch {
      setIsInIframe(true);
    }

    const ua = window.navigator.userAgent.toLowerCase();
    const touchMac =
      navigator.platform === 'MacIntel' &&
      typeof navigator.maxTouchPoints === 'number' &&
      navigator.maxTouchPoints > 1;
    const ios = /iphone|ipad|ipod/.test(ua) || touchMac;
    const android = /android/.test(ua);
    const webView =
      /\bwv\b|fbav|fban|instagram|line\/|micromessenger|snapchat|gsa\/|bytedance|whatsapp/i.test(
        ua,
      ) ||
      (ios && !/safari/i.test(ua) && /applewebkit/i.test(ua));

    setIsIOS(ios);
    setIsAndroid(android);
    setIsWebView(webView);
    setIsProtectedPreviewHost(/ais-(?:dev|pre)-.*\.run\.app$/i.test(window.location.hostname));

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      const bip = e as BeforeInstallPromptEvent;
      window.__clavionInstallPrompt = bip;
      setDeferredPrompt(bip);
    };

    const handleEarlyPromptReady = () => {
      if (window.__clavionInstallPrompt) {
        setDeferredPrompt(window.__clavionInstallPrompt);
      }
    };

    const handleAppInstalled = () => {
      window.__clavionInstallPrompt = null;
      window.__clavionAppInstalled = true;
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const handleDisplayModeChange = (ev: MediaQueryListEvent) => {
      if (ev.matches) {
        window.__clavionAppInstalled = true;
        setIsInstalled(true);
      }
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('clavion:install-ready', handleEarlyPromptReady);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('clavion:app-installed', handleAppInstalled);
    mediaQuery.addEventListener('change', handleDisplayModeChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('clavion:install-ready', handleEarlyPromptReady);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('clavion:app-installed', handleAppInstalled);
      mediaQuery.removeEventListener('change', handleDisplayModeChange);
    };
  }, []);

  const install = useCallback(async (): Promise<boolean> => {
    const promptEvent = deferredPrompt || window.__clavionInstallPrompt || null;
    if (!promptEvent) return false;
    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      window.__clavionInstallPrompt = null;
      setDeferredPrompt(null);
      if (outcome === 'accepted') {
        window.__clavionAppInstalled = true;
        setIsInstalled(true);
        return true;
      }
      return false;
    } catch {
      window.__clavionInstallPrompt = null;
      setDeferredPrompt(null);
      return false;
    }
  }, [deferredPrompt]);

  const currentUrl = typeof window !== 'undefined' ? window.location.href : '';
  const androidChromeIntentUrl =
    isAndroid && currentUrl ? buildAndroidChromeIntentUrl(currentUrl) : currentUrl;

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    isAndroid,
    isMobile: isIOS || isAndroid,
    isInIframe,
    isWebView,
    isProtectedPreviewHost,
    androidChromeIntentUrl,
    install,
  };
}
