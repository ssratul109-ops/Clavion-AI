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
registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);
