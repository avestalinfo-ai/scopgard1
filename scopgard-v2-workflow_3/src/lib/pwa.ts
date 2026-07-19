// ─── PWA SERVICE WORKER REGISTRATION ─────────────────────────────────────────
// Uses vite-plugin-pwa's virtual module. registerType is 'prompt' (see
// vite.config.ts) so a new build never silently replaces the app under a
// field user mid-edit — instead we surface a dismissible banner
// (PWAUpdateBanner) and let them choose when to reload.
import { registerSW } from 'virtual:pwa-register';

let applyUpdate: (() => Promise<void>) | null = null;

export function initPWA() {
  applyUpdate = registerSW({
    immediate: true,
    onNeedRefresh() {
      window.dispatchEvent(new CustomEvent('pwa-update-available'));
    },
    onOfflineReady() {
      window.dispatchEvent(new CustomEvent('pwa-offline-ready'));
    },
    onRegisterError(error) {
      console.warn('Service worker registration failed (non-fatal — app still works without offline shell caching):', error);
    },
  });
}

export async function applyPWAUpdate() {
  if (applyUpdate) await applyUpdate();
}
