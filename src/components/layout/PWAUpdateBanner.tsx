import React, { useEffect, useState } from 'react';
import { applyPWAUpdate } from '../../lib/pwa';

/**
 * Mirrors the visual pattern of SessionRecoveryBanner/StorageStatusBanner.
 * Fires when vite-plugin-pwa detects a new build is available (registerType:
 * 'prompt' — see vite.config.ts) so a field user never gets the app swapped
 * out from under them mid-edit; they choose when to reload.
 */
export const PWAUpdateBanner: React.FC = () => {
  const [available, setAvailable] = useState(false);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    const onAvailable = () => setAvailable(true);
    window.addEventListener('pwa-update-available', onAvailable);
    return () => window.removeEventListener('pwa-update-available', onAvailable);
  }, []);

  if (!available) return null;

  return (
    <div className="bg-teal-50 border-b border-teal-200 px-4 py-2 flex items-center gap-3 flex-shrink-0">
      <svg className="w-4 h-4 text-teal-600 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
      <p className="text-teal-800 text-xs font-medium flex-1">A new version of Scopgard is available.</p>
      <button
        onClick={async () => { setUpdating(true); await applyPWAUpdate(); }}
        disabled={updating}
        className="text-xs font-semibold text-teal-700 hover:text-teal-900 bg-teal-100 hover:bg-teal-200 px-3 py-1 rounded-lg disabled:opacity-60"
      >
        {updating ? 'Updating…' : 'Reload to update'}
      </button>
      <button onClick={() => setAvailable(false)} className="text-xs text-teal-600 hover:text-teal-800">Later</button>
    </div>
  );
};
