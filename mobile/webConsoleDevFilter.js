/**
 * Install before `expo-router/entry`. Complements +html.tsx: by default React skips DevTools inject
 * (see EXPO_PUBLIC_REACT_DEVTOOLS). This file filters extension noise and Chrome "Violation" hints
 * that cannot be fixed in application code.
 */
(function installWebConsoleDevFilter() {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
    return;
  }

  window._frameTimestamp = null;

  function webDevNoiseText(s) {
    const t = String(s ?? '');
    return (
      t.includes('[api-error]') && (t.includes('timeout') || t.includes('ECONNABORTED') || t.includes('network')) ||
      t.includes('Failed to decode downloaded font') ||
      t.includes('OTS parsing error') ||
      t.includes('invalid sfntVersion') ||
      t.includes('Could not establish connection') ||
      t.includes('Receiving end does not exist') ||
      t.includes('content-script.js') ||
      t.includes('props.pointerEvents is deprecated') ||
      t.includes('Use style.pointerEvents') ||
      (t.includes('shadow') && t.includes('deprecated')) ||
      t.includes('@import rules are not allowed here') ||
      t.includes('[Violation]') ||
      t.includes('XHR failed loading') ||
      t.includes('disconnected port') ||
      t.includes('Attempting to use a disconnected port') ||
      t.includes('handleMessageFromPage') ||
      t.includes('proxy.js') ||
      t.includes('react_devtools_backend') ||
      t.includes('backendManager.js') ||
      t.includes('installHook.js') ||
      t.includes('scheduler.development.js') ||
      t.includes('scheduler.production.js') ||
      t.includes('chunk-mgcl-') ||
      t.includes('all-frames-ui.js') ||
      t.includes('message channel closed') ||
      t.includes('asynchronous response') ||
      t.includes('runtime.lastError') ||
      t.includes('Extension context invalidated')
    );
  }

  function argsToNoiseString(args) {
    return args
      .map((a) => {
        if (a == null) return '';
        if (typeof a === 'string') return a;
        if (a instanceof Error) return `${a.message} ${a.stack ?? ''}`;
        try {
          return JSON.stringify(a);
        } catch {
          return String(a);
        }
      })
      .join(' ');
  }

  function isExtensionOrDevtoolsScriptSource(src) {
    const u = String(src ?? '');
    return (
      u.includes('proxy.js') ||
      u.includes('react_devtools_backend') ||
      u.includes('backendManager.js') ||
      u.includes('chrome-extension://') ||
      u.includes('moz-extension://') ||
      u.includes('safari-extension://') ||
      u.includes('edge-extension://')
    );
  }

  function shouldSuppressErrorReport(message, source, error) {
    const msg = String(message ?? '');
    const src = String(source ?? '');
    const errMsg = error && error.message ? String(error.message) : '';
    const errStack = error && error.stack ? String(error.stack) : '';
    const blob = `${msg} ${src} ${errMsg} ${errStack}`;
    return (
      webDevNoiseText(blob) ||
      isExtensionOrDevtoolsScriptSource(src) ||
      (errMsg && webDevNoiseText(errMsg))
    );
  }

  const _error = console.error;
  console.error = (...args) => {
    if (webDevNoiseText(argsToNoiseString(args))) return;
    _error.apply(console, args);
  };

  const _warn = console.warn;
  console.warn = (...args) => {
    const msg = argsToNoiseString(args);
    if (
      webDevNoiseText(msg) ||
      msg.includes('Download the React DevTools') ||
      msg.includes('Forced reflow') ||
      msg.includes('Cannot record touch end without a touch start') ||
      msg.includes('non-passive event listener') ||
      msg.includes('Added non-passive event listener') ||
      (msg.includes('direction') && msg.includes('writingDirection')) ||
      msg.includes('Did you mean "writingDirection"') ||
      msg.includes('useNativeDriver') ||
      msg.includes('native animated module')
    ) {
      return;
    }
    _warn.apply(console, args);
  };

  const _log = console.log;
  console.log = (...args) => {
    const msg = argsToNoiseString(args);
    if (
      msg.includes('Running application ') ||
      msg.includes('Development-level warnings') ||
      msg.includes('Performance optimizations')
    ) {
      return;
    }
    _log.apply(console, args);
  };

  const prevOnError = window.onerror;
  window.onerror = function onErrorFilter(message, source, lineno, colno, error) {
    if (shouldSuppressErrorReport(message, source, lineno, error)) {
      return true;
    }
    if (typeof prevOnError === 'function') {
      return prevOnError.call(this, message, source, lineno, colno, error);
    }
    return false;
  };

  window.addEventListener(
    'error',
    (event) => {
      const msg =
        event.message ||
        (event.error && event.error.message) ||
        '';
      const src = String(event.filename || '');
      if (shouldSuppressErrorReport(msg, src, event.lineno, event.error)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        event.stopPropagation();
      }
    },
    true
  );

  window.addEventListener('unhandledrejection', (event) => {
    const r = event.reason;
    const text = r instanceof Error ? `${r.message} ${r.stack ?? ''}` : String(r ?? '');
    if (webDevNoiseText(text)) {
      event.preventDefault();
    }
  });
})();
