import type { PwaState, UiStore } from '../app/uiStore';

/**
 * Service worker registration, update handling and the install prompt.
 * A new version installs in the background and waits; the player chooses when to switch,
 * and the game is saved before the page reloads.
 */

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
}

let waiting: ServiceWorker | null = null;
let installEvent: InstallPromptEvent | null = null;

export function pwaEnabled(): boolean {
  return import.meta.env.PROD && import.meta.env.VITE_PWA !== 'off' && typeof navigator !== 'undefined' && 'serviceWorker' in navigator && window.isSecureContext;
}

export function setupPwa(store: UiStore): () => void {
  const patch = (p: Partial<PwaState>): void => store.patch({ pwa: { ...store.get().pwa, ...p } });
  const onInstallable = (e: Event): void => {
    e.preventDefault();
    installEvent = e as InstallPromptEvent;
    patch({ canInstall: true });
  };
  const onInstalled = (): void => {
    installEvent = null;
    patch({ canInstall: false });
  };
  window.addEventListener('beforeinstallprompt', onInstallable);
  window.addEventListener('appinstalled', onInstalled);
  let timer: ReturnType<typeof setInterval> | null = null;

  if (pwaEnabled()) {
    navigator.serviceWorker
      .register('./sw.js')
      .then((reg) => {
        const check = (): void => {
          waiting = reg.waiting;
          patch({ offlineReady: !!reg.active, updateReady: !!reg.waiting && !!navigator.serviceWorker.controller });
        };
        reg.addEventListener('updatefound', () => reg.installing?.addEventListener('statechange', check));
        void navigator.serviceWorker.ready.then(check);
        check();
        // Look for a new version every hour while the game is open.
        timer = setInterval(() => void reg.update().catch(() => undefined), 60 * 60 * 1000);
      })
      .catch(() => patch({ offlineReady: false }));
  }

  return () => {
    window.removeEventListener('beforeinstallprompt', onInstallable);
    window.removeEventListener('appinstalled', onInstalled);
    if (timer) clearInterval(timer);
  };
}

/** Saves, then switches to the waiting version and reloads once it takes control. */
export async function applyUpdate(beforeReload: () => Promise<void>): Promise<void> {
  if (!waiting) return;
  await beforeReload();
  navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true });
  waiting.postMessage('skip-waiting');
}

export async function promptInstall(): Promise<void> {
  const e = installEvent;
  if (!e) return;
  installEvent = null;
  await e.prompt();
}
