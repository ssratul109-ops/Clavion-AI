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

if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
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
}

registerSW({
  immediate: true,
  onRegisteredSW(_swUrl, registration) {
    if (registration) {
      (window as Window & { __clavionSwReady?: boolean }).__clavionSwReady = true;
      window.dispatchEvent(new CustomEvent('clavion:sw-ready'));
      registration.update().catch(() => undefined);
    }
  },
  onRegisterError() {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .then((reg) => {
          (window as Window & { __clavionSwReady?: boolean }).__clavionSwReady = true;
          window.dispatchEvent(new CustomEvent('clavion:sw-ready'));
          reg.update().catch(() => undefined);
        })
        .catch(() => {
          // Ignore registration errors in restricted contexts
        });
    }
  },
});

if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.ready
    .then(() => {
      (window as Window & { __clavionSwReady?: boolean }).__clavionSwReady = true;
      window.dispatchEvent(new CustomEvent('clavion:sw-ready'));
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
