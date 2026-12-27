import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildAndroidChromeIntentUrl,
  classifyFirebaseAuthError,
  detectMobileAuthEnvironment,
} from '../src/lib/mobileAuth.ts';

describe('Mobile Google Sign-In & WebView Recovery', () => {
  it('detects Android System WebView and in-app browsers accurately without false positives on Chrome/Safari', () => {
    const androidWebView = detectMobileAuthEnvironment({
      userAgent:
        'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.6099.144 Mobile Safari/537.36',
      href: 'https://example.run.app/',
    });
    assert.equal(androidWebView.isAndroid, true);
    assert.equal(androidWebView.isEmbeddedWebView, true);
    assert.ok(androidWebView.chromeIntentUrl?.startsWith('intent://example.run.app/'));
    assert.ok(androidWebView.chromeIntentUrl?.includes('package=com.android.chrome'));

    const whatsappAndroid = detectMobileAuthEnvironment({
      userAgent: 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Mobile Safari/537.36 WhatsApp/2.24',
      href: 'https://example.run.app/',
    });
    assert.equal(whatsappAndroid.isEmbeddedWebView, true);

    const chromeAndroid = detectMobileAuthEnvironment({
      userAgent:
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Mobile Safari/537.36',
      href: 'https://example.run.app/',
    });
    assert.equal(chromeAndroid.isAndroid, true);
    assert.equal(chromeAndroid.isEmbeddedWebView, false);

    const iosSafari = detectMobileAuthEnvironment({
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
      href: 'https://example.run.app/',
      isStandalone: false,
    });
    assert.equal(iosSafari.isIOS, true);
    assert.equal(iosSafari.isEmbeddedWebView, false);
  });

  it('triggers redirect fallback on popup-blocked and classifies WebView disallowed_useragent cleanly', () => {
    const mobileEnv = detectMobileAuthEnvironment({
      userAgent:
        'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Mobile Safari/537.36',
      href: 'https://example.run.app/',
    });

    const popupBlocked = classifyFirebaseAuthError({ code: 'auth/popup-blocked' }, mobileEnv);
    assert.equal(popupBlocked.shouldFallbackToRedirect, true);
    assert.equal(popupBlocked.actionHint, 'try_redirect');

    const unsupported = classifyFirebaseAuthError(
      { code: 'auth/operation-not-supported-in-this-environment' },
      mobileEnv,
    );
    assert.equal(unsupported.shouldFallbackToRedirect, true);

    const webViewErr = classifyFirebaseAuthError(
      new Error('Error 403: disallowed_useragent'),
      mobileEnv,
    );
    assert.equal(webViewErr.actionHint, 'open_external_browser');
    assert.equal(webViewErr.shouldFallbackToRedirect, false);

    const closed = classifyFirebaseAuthError({ code: 'auth/popup-closed-by-user' }, mobileEnv);
    assert.equal(closed.ignore, true);
  });

  it('builds valid Android Chrome intent URLs', () => {
    const url = buildAndroidChromeIntentUrl('https://clavion.example.com/chat?m=1');
    assert.equal(
      url,
      'intent://clavion.example.com/chat?m=1#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=https%3A%2F%2Fclavion.example.com%2Fchat%3Fm%3D1;end',
    );
  });

  it('separates basic login provider from Workspace scopes and excludes /__/ from SW navigateFallback', () => {
    const firebaseSrc = fs.readFileSync(path.resolve('src/lib/firebase.ts'), 'utf8');
    const useAuthSrc = fs.readFileSync(path.resolve('src/hooks/useAuth.ts'), 'utf8');
    const viteSrc = fs.readFileSync(path.resolve('vite.config.ts'), 'utf8');

    assert.equal(firebaseSrc.includes('export const basicGoogleAuthProvider'), true);
    assert.equal(useAuthSrc.includes('basicGoogleAuthProvider'), true);
    assert.equal(useAuthSrc.includes('getRedirectResult'), true);
    assert.equal(useAuthSrc.includes('signInWithRedirect'), true);
    assert.equal(viteSrc.includes('/^\\/__\\//'), true);
  });
});
