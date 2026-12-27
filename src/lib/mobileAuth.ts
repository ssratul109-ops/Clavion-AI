export interface MobileAuthEnvironment {
  isMobile: boolean;
  isAndroid: boolean;
  isIOS: boolean;
  isStandalone: boolean;
  isEmbeddedWebView: boolean;
  chromeIntentUrl: string | null;
  currentUrl: string;
}

export type AuthActionHint =
  | 'open_external_browser'
  | 'try_redirect'
  | 'retry_popup'
  | 'check_domain'
  | 'none';

export interface ClassifiedAuthIssue {
  code: string | null;
  message: string;
  actionHint: AuthActionHint;
  shouldFallbackToRedirect: boolean;
  ignore?: boolean;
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

export function detectMobileAuthEnvironment(overrides?: {
  userAgent?: string;
  platform?: string;
  maxTouchPoints?: number;
  isStandalone?: boolean;
  href?: string;
}): MobileAuthEnvironment {
  if (typeof window === 'undefined' && !overrides) {
    return {
      isMobile: false,
      isAndroid: false,
      isIOS: false,
      isStandalone: false,
      isEmbeddedWebView: false,
      chromeIntentUrl: null,
      currentUrl: '',
    };
  }

  const uaRaw =
    overrides?.userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  const ua = uaRaw.toLowerCase();
  const platform =
    overrides?.platform ?? (typeof navigator !== 'undefined' ? navigator.platform : '');
  const touchPoints =
    overrides?.maxTouchPoints ??
    (typeof navigator !== 'undefined' ? navigator.maxTouchPoints : 0);

  const touchMac = platform === 'MacIntel' && typeof touchPoints === 'number' && touchPoints > 1;
  const isIOS = /iphone|ipad|ipod/.test(ua) || touchMac;
  const isAndroid = /android/.test(ua);
  const isMobile = isIOS || isAndroid || /mobile/.test(ua);

  const isStandalone =
    overrides?.isStandalone ??
    (typeof window !== 'undefined'
      ? Boolean(window.__clavionAppInstalled) ||
        window.matchMedia?.('(display-mode: standalone)')?.matches ||
        (window.navigator as unknown as { standalone?: boolean })?.standalone === true
      : false);

  const inAppSocialOrGenericWebView =
    /\bwv\b|; wv\)|fbav|fban|instagram|line\/|micromessenger|snapchat|gsa\/|bytedance|tiktok|whatsapp|telegram/i.test(
      ua,
    );
  const androidLegacyWebView = isAndroid && /version\/\d+\.\d+.*chrome\//i.test(ua);
  const iosEmbeddedWebView =
    isIOS && !isStandalone && /applewebkit/i.test(ua) && !/safari\//i.test(ua);

  const isEmbeddedWebView =
    inAppSocialOrGenericWebView || androidLegacyWebView || iosEmbeddedWebView;

  const currentUrl =
    overrides?.href ?? (typeof window !== 'undefined' ? window.location.href : '');
  const chromeIntentUrl =
    isAndroid && currentUrl ? buildAndroidChromeIntentUrl(currentUrl) : null;

  return {
    isMobile,
    isAndroid,
    isIOS,
    isStandalone,
    isEmbeddedWebView,
    chromeIntentUrl,
    currentUrl,
  };
}

function extractFirebaseErrorCode(err: unknown): string | null {
  if (!err || typeof err !== 'object') return null;
  const code = (err as { code?: unknown }).code;
  if (typeof code === 'string' && code.trim()) return code.trim();
  const msg = (err as { message?: unknown }).message;
  if (typeof msg === 'string') {
    const match = msg.match(/\((auth\/[a-z0-9-]+)\)/i);
    if (match?.[1]) return match[1].toLowerCase();
  }
  return null;
}

export function classifyFirebaseAuthError(
  err: unknown,
  env: MobileAuthEnvironment = detectMobileAuthEnvironment(),
): ClassifiedAuthIssue {
  const code = extractFirebaseErrorCode(err);
  const rawMessage = err instanceof Error ? err.message : String(err || '');
  const lower = rawMessage.toLowerCase();

  if (code === 'auth/popup-closed-by-user') {
    return {
      code,
      message: '',
      actionHint: 'none',
      shouldFallbackToRedirect: false,
      ignore: true,
    };
  }

  if (
    lower.includes('disallowed_useragent') ||
    lower.includes('secure browsers policy') ||
    env.isEmbeddedWebView
  ) {
    return {
      code: code || 'auth/disallowed-useragent',
      message: env.isAndroid
        ? 'Google blocks sign-in inside embedded WebViews or in-app browsers. Open Clavion in Chrome to sign in.'
        : 'Google blocks sign-in inside in-app browsers. Open this page in Safari or Chrome to sign in.',
      actionHint: 'open_external_browser',
      shouldFallbackToRedirect: false,
    };
  }

  if (
    code === 'auth/popup-blocked' ||
    code === 'auth/operation-not-supported-in-this-environment' ||
    code === 'auth/web-storage-unsupported'
  ) {
    return {
      code,
      message:
        'Mobile browser or installed app blocked the sign-in popup. Switch to full-page Redirect Sign-In or open in your browser.',
      actionHint: 'try_redirect',
      shouldFallbackToRedirect: true,
    };
  }

  if (code === 'auth/cancelled-popup-request') {
    return {
      code,
      message: 'The popup sign-in was interrupted on mobile. Try Redirect Sign-In instead.',
      actionHint: 'try_redirect',
      shouldFallbackToRedirect: env.isMobile,
    };
  }

  if (code === 'auth/unauthorized-domain' || lower.includes('unauthorized-domain')) {
    return {
      code: code || 'auth/unauthorized-domain',
      message:
        'This domain is not yet authorized for Google Sign-In in Firebase Authentication settings, or open in Chrome.',
      actionHint: 'check_domain',
      shouldFallbackToRedirect: false,
    };
  }

  if (code === 'auth/network-request-failed') {
    return {
      code,
      message: 'Network error during Google Sign-In. Check your mobile connection and try again.',
      actionHint: 'retry_popup',
      shouldFallbackToRedirect: false,
    };
  }

  if (lower.includes('access_denied') || lower.includes('verification')) {
    return {
      code: code || 'auth/access-denied',
      message: 'Google sign-in access was declined or blocked. Please retry with your Google account.',
      actionHint: 'try_redirect',
      shouldFallbackToRedirect: false,
    };
  }

  return {
    code,
    message: rawMessage || 'Google sign-in could not be completed on this device.',
    actionHint: env.isMobile ? 'try_redirect' : 'retry_popup',
    shouldFallbackToRedirect: false,
  };
}
