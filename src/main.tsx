import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

function applyInitialThemeBeforeRender() {
  try {
    const raw = window.localStorage.getItem('clavion_workspace_prefs_v1');
    const parsed = raw ? (JSON.parse(raw) as { theme?: string }) : null;
    const theme = parsed?.theme || 'system';
    const mediaDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const root = document.documentElement;
    const isDark = theme === 'dark' || (theme === 'system' && mediaDark);
    const isGolden = theme === 'golden';
    root.classList.toggle('dark', isDark);
    root.classList.toggle('golden', isGolden);

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#000000' : isGolden ? '#F4E3B5' : '#FAF8F4');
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
