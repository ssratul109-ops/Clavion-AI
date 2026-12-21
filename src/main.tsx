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
registerSW({
  immediate: true,
  onRegisteredSW(_swUrl, registration) {
    if (registration) {
      (window as Window & { __clavionSwReady?: boolean }).__clavionSwReady = true;
      window.dispatchEvent(new CustomEvent('clavion:sw-ready'));
    }
  },
  onRegisterError() {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .then(() => {
          (window as Window & { __clavionSwReady?: boolean }).__clavionSwReady = true;
          window.dispatchEvent(new CustomEvent('clavion:sw-ready'));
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
