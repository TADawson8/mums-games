let deferredPrompt = null;
const listeners = new Set();

function notify() {
  const available = Boolean(deferredPrompt);
  listeners.forEach((cb) => {
    try {
      cb(available);
    } catch {
      // ignore listener errors
    }
  });
}

export function initPWA() {
  if (typeof window === 'undefined') return;

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event;
    notify();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    notify();
  });

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
        // Service worker registration failed silently
      });
    });
  }
}

export function isInstallAvailable() {
  return Boolean(deferredPrompt) && !isStandalone();
}

export function isStandalone() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

export function onInstallAvailable(callback) {
  listeners.add(callback);
  callback(isInstallAvailable());
  return () => listeners.delete(callback);
}

export async function promptInstall() {
  if (!deferredPrompt) return false;
  const promptEvent = deferredPrompt;
  deferredPrompt = null;
  notify();
  try {
    await promptEvent.prompt();
    const result = await promptEvent.userChoice;
    return result?.outcome === 'accepted';
  } catch {
    return false;
  }
}
