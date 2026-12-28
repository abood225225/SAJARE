import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import ErrorBoundary from './components/ErrorBoundary';
import { LanguageProvider } from './utils/i18n';
import { registerServiceWorker } from './sw-register';
import '@fontsource-variable/vazirmatn';
import './index.css';

const win = window as unknown as {
  __bootStage?: string;
  __showSplashRecovery?: (detail: string) => void;
};

win.__bootStage = 'main-loaded';

try {
  const rootEl = document.getElementById('root');
  if (!rootEl) {
    throw new Error('Root element #root not found in document');
  }
  win.__bootStage = 'rendering';
  createRoot(rootEl).render(
    <StrictMode>
      <LanguageProvider>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </LanguageProvider>
    </StrictMode>,
  );
  win.__bootStage = 'render-scheduled';
} catch (err) {
  const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  if (typeof win.__showSplashRecovery === 'function') {
    win.__showSplashRecovery(`[mount] ${msg}`);
  } else {
    console.error('Fatal mount error:', err);
  }
}

// Register Service Worker after mount so it never blocks first render
setTimeout(() => {
  try {
    registerServiceWorker();
  } catch (err) {
    console.warn('[PWA] Deferred SW registration skipped:', err);
  }
}, 0);
