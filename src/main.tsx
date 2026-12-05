import { createRoot } from 'react-dom/client';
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
    root.classList.toggle('dark', theme === 'dark' || (theme === 'system' && mediaDark));
    root.classList.toggle('golden', theme === 'golden');
  } catch {
    // Ignore storage access errors
  }
}

applyInitialThemeBeforeRender();

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);
