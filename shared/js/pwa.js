let deferredPrompt = null;
const listeners = new Set();
let updateReady = false;
const updateListeners = new Set();
let reloadingForUpdate = false;
let lastUpdateCheckAt = 0;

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

function notifyUpdateReady() {
  updateListeners.forEach((cb) => {
    try {
      cb(true);
    } catch {
      // ignore listener errors
    }
  });
}

function isOnHubRoute() {
  const h = window.location.hash || '';
  return !h || h === '#/' || h.startsWith('#/?');
}

export function isUpdateReady() {
  return updateReady;
}

export function onUpdateReady(callback) {
  updateListeners.add(callback);
  if (updateReady) callback(true);
  return () => updateListeners.delete(callback);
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
    const hadController = Boolean(navigator.serviceWorker.controller);

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController) return;
      updateReady = true;
      notifyUpdateReady();
      if (isOnHubRoute() && !reloadingForUpdate) {
        reloadingForUpdate = true;
        window.location.reload();
      }
    });

    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('./sw.js', { scope: './', updateViaCache: 'none' })
        .then((registration) => {
          const checkForUpdate = () => {
            const now = Date.now();
            if (now - lastUpdateCheckAt < 30000) return;
            lastUpdateCheckAt = now;
            registration.update().catch(() => {});
          };

          document.addEventListener('visibilitychange', () => {
            if (!document.hidden) checkForUpdate();
          });
          window.addEventListener('online', checkForUpdate);
        })
        .catch(() => {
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
