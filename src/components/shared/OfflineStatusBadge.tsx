import React, { useEffect, useState } from 'react';
import { Wifi, WifiOff, HardDrive, CloudOff } from 'lucide-react';
import { useStore } from '../../store';

/**
 * Scopgard has no network dependency for core functionality — everything
 * runs and saves locally. This badge exists purely to reassure the user
 * that "no internet" doesn't mean "not saving," which is the #1 anxiety
 * users have with an offline-first tool they're not used to.
 */
export const OfflineStatusBadge: React.FC = () => {
  const { storageAvailable } = useStore();
  const [online, setOnline] = useState(navigator.onLine);

  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  if (!storageAvailable) {
    return (
      <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-red-500/20 text-red-300 text-xs font-medium">
        <CloudOff size={12} /> Not saving
      </div>
    );
  }

  return (
    <div
      className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs ${
        online ? 'bg-navy-800 text-navy-300' : 'bg-amber-500/20 text-amber-300'
      }`}
      title={online ? 'Connected — Scopgard works fully offline too' : 'No internet connection — your work is still saving locally'}
    >
      {online ? <Wifi size={12} /> : <WifiOff size={12} />}
      <span className="hidden md:inline">{online ? 'Working locally' : 'Working offline'}</span>
      <HardDrive size={12} className="opacity-60" />
    </div>
  );
};
