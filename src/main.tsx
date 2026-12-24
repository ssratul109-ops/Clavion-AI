import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

function applyInitialThemeBeforeRender() {
  try {
    const raw = window.localStorage.getItem('clavion_workspace_prefs_v1');
    const parsed = raw ? (JSON.parse(raw) as { theme?: string }) : null;
    const theme = parsed?.theme || 'dark';
    const isDark = theme !== 'light';
    const root = document.documentElement;
    root.classList.toggle('dark', isDark);
    root.classList.remove('golden');

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#121214' : '#FAF9F6');
    }
  } catch {
    // Ignore storage access errors
  }
}

applyInitialThemeBeforeRender();

function enforceFreshTabFavicon() {
  if (typeof document === 'undefined') return;
  try {
    const version = '20261227';
    const existing = document.querySelectorAll("link[rel*='icon']");
    existing.forEach((el) => el.parentNode?.removeChild(el));

    const links: Array<Record<string, string>> = [
      { rel: 'icon', type: 'image/svg+xml', href: `/favicon.svg?v=${version}` },
      { rel: 'icon', type: 'image/png', sizes: '32x32', href: `/favicon-32x32.png?v=${version}` },
      { rel: 'icon', type: 'image/png', sizes: '16x16', href: `/favicon-16x16.png?v=${version}` },
      { rel: 'apple-touch-icon', sizes: '180x180', href: `/apple-touch-icon.png?v=${version}` },
      { rel: 'shortcut icon', href: `/favicon.ico?v=${version}` },
    ];
    for (const attrs of links) {
      const link = document.createElement('link');
      for (const [k, v] of Object.entries(attrs)) {
        link.setAttribute(k, v);
      }
      document.head.appendChild(link);
    }
  } catch {
    // Ignore in non-DOM contexts
  }
}

enforceFreshTabFavicon();

if (import.meta.env.PROD && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  let refreshingForUpdate = false;
  let pendingUpdateReload = false;

  const triggerSafeReload = () => {
    if (refreshingForUpdate) return;
    refreshingForUpdate = true;
    window.location.reload();
  };

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return;
    // Reload seamlessly on app startup or when switching back to the app; otherwise defer until next resume
    if (performance.now() < 12000 || document.visibilityState === 'hidden') {
      triggerSafeReload();
    } else {
      pendingUpdateReload = true;
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      if (pendingUpdateReload) {
        triggerSafeReload();
        return;
      }
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => reg?.update().catch(() => undefined))
        .catch(() => undefined);
    }
  });

  const markSwReadyIfActive = (registration?: ServiceWorkerRegistration) => {
    if (registration?.active || navigator.serviceWorker.controller) {
      (window as Window & { __clavionSwReady?: boolean }).__clavionSwReady = true;
      window.dispatchEvent(new CustomEvent('clavion:sw-ready'));
    }
  };

  registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      if (registration) {
        markSwReadyIfActive(registration);
        registration.update().catch(() => undefined);
      }
    },
    onRegisterError() {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .then((reg) => {
          markSwReadyIfActive(reg);
          reg.update().catch(() => undefined);
        })
        .catch(() => {
          // Ignore registration errors in restricted contexts
        });
    },
  });

  navigator.serviceWorker.ready
    .then((reg) => {
      markSwReadyIfActive(reg);
    })
    .catch(() => {
      // Ignore in unsupported modes (e.g. private WebView)
    });
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);

requestAnimationFrame(() => {
  requestAnimationFrame(() => {
    (window as Window & { __clavionDismissBootSplash?: () => void }).__clavionDismissBootSplash?.();
  });
});
