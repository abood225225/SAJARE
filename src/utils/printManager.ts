/**
 * Unified Scoped Print Manager
 * Prevents global @media print collisions across different views/modals,
 * disables dark-mode contrast inversions during printing, and cleans up
 * temporary @page rules cleanly after every print job.
 */

export type PrintScope =
  | 'tree'
  | 'lineage-scroll'
  | 'heritage-card'
  | 'reunion-roster'
  | 'inheritance'
  | 'stats';

export interface PageRuleOptions {
  size?: string;
  margin?: string;
}

const DYNAMIC_PRINT_STYLE_ID = 'dynamic-print-page-style';

let activeCleanupTimer: ReturnType<typeof setTimeout> | null = null;
let isExplicitScopedPrintActive = false;

function applyTemporaryLightModeForPrint() {
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  if (html.classList.contains('dark')) {
    html.setAttribute('data-print-restore-dark', '1');
    html.classList.remove('dark');
  }
}

export function cleanupPrintState() {
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  html.removeAttribute('data-print-scope');
  if (html.getAttribute('data-print-restore-dark') === '1') {
    html.classList.add('dark');
    html.removeAttribute('data-print-restore-dark');
  }
  const styleEl = document.getElementById(DYNAMIC_PRINT_STYLE_ID);
  if (styleEl && styleEl.parentNode) {
    styleEl.parentNode.removeChild(styleEl);
  }
  isExplicitScopedPrintActive = false;
  if (activeCleanupTimer !== null) {
    clearTimeout(activeCleanupTimer);
    activeCleanupTimer = null;
  }
}

function injectDynamicPageStyle(pageRule?: PageRuleOptions) {
  if (typeof document === 'undefined') return;
  let styleEl = document.getElementById(DYNAMIC_PRINT_STYLE_ID) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = DYNAMIC_PRINT_STYLE_ID;
    document.head.appendChild(styleEl);
  }
  const size = pageRule?.size || 'A4 portrait';
  const margin = pageRule?.margin || '10mm';
  styleEl.textContent = `@media print { @page { size: ${size}; margin: ${margin}; } }`;
}

/**
 * Triggers browser print scoped exclusively to the requested printable target.
 */
export function triggerScopedPrint(
  scope: PrintScope,
  pageRule?: PageRuleOptions,
  delayMs = 180
) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  if (activeCleanupTimer !== null) {
    clearTimeout(activeCleanupTimer);
    activeCleanupTimer = null;
  }

  isExplicitScopedPrintActive = true;
  const html = document.documentElement;
  html.setAttribute('data-print-scope', scope);
  applyTemporaryLightModeForPrint();
  injectDynamicPageStyle(pageRule);

  const handleAfterPrint = () => {
    window.removeEventListener('afterprint', handleAfterPrint);
    // Defer slightly so Safari/iOS WebKit finishes snapshotting before dark class returns
    setTimeout(() => {
      cleanupPrintState();
    }, 150);
  };
  window.addEventListener('afterprint', handleAfterPrint);

  setTimeout(() => {
    requestAnimationFrame(() => {
      try {
        window.focus();
        window.print();
      } catch (err) {
        console.error('Print execution failed:', err);
        window.removeEventListener('afterprint', handleAfterPrint);
        cleanupPrintState();
        return;
      }

      // Safety fallback cleanup for browsers/iOS WebViews that omit afterprint
      activeCleanupTimer = setTimeout(() => {
        window.removeEventListener('afterprint', handleAfterPrint);
        cleanupPrintState();
      }, 2500);
    });
  }, delayMs);
}

/**
 * Resolves the most appropriate print scope when the user triggers native Ctrl+P / browser menu Print.
 */
export function resolveActivePrintScope(): PrintScope {
  if (typeof document === 'undefined') return 'tree';
  if (document.getElementById('modal-digital-heritage-card')) return 'heritage-card';
  if (document.getElementById('modal-family-reunion')) return 'reunion-roster';
  if (document.getElementById('shafii-inheritance-modal-overlay')) return 'inheritance';
  if (document.getElementById('lineage-scroll-print-area')) return 'lineage-scroll';
  if (document.getElementById('stats-view-root')) return 'stats';
  return 'tree';
}

let isFallbackInstalled = false;

/**
 * Installs a single global beforeprint/afterprint listener so native Ctrl+P also scopes cleanly
 * and avoids dark-mode print contrast bugs.
 */
export function installGlobalPrintFallback(): () => void {
  if (typeof window === 'undefined' || isFallbackInstalled) {
    return () => {};
  }
  isFallbackInstalled = true;

  const onBeforePrint = () => {
    if (!isExplicitScopedPrintActive) {
      const html = document.documentElement;
      if (!html.getAttribute('data-print-scope')) {
        html.setAttribute('data-print-scope', resolveActivePrintScope());
      }
      applyTemporaryLightModeForPrint();
    }
  };

  const onAfterPrint = () => {
    if (!isExplicitScopedPrintActive) {
      cleanupPrintState();
    }
  };

  window.addEventListener('beforeprint', onBeforePrint);
  window.addEventListener('afterprint', onAfterPrint);

  return () => {
    window.removeEventListener('beforeprint', onBeforePrint);
    window.removeEventListener('afterprint', onAfterPrint);
    isFallbackInstalled = false;
  };
}
