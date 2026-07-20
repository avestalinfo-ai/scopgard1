import React, { useEffect, useRef, useState } from 'react';
import { useStore } from '../../store';

const SEVERITY_DOT: Record<string, string> = {
  info: 'bg-blue-400', warning: 'bg-amber-400', critical: 'bg-red-500',
};

function timeAgo(iso: string): string {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

export const NotificationBell: React.FC = () => {
  const { notifications, refreshNotifications, refreshProjectNotifications, markNotificationRead, markAllNotificationsRead, currentUser, project } = useStore();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => { if (currentUser) void refreshNotifications(); }, [currentUser, refreshNotifications]);

  // Project-derived notifications (scaffold compliance, data-quality flags,
  // setup completeness) are cheap to recompute and don't need a cloud round
  // trip — refresh them locally whenever the data they depend on changes.
  useEffect(() => { refreshProjectNotifications(); }, [
    project.scaffoldScenarios, project.additionalScopes, project.paintingItems, project.insulationItems, project.meta.status,
    refreshProjectNotifications,
  ]);

  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  const unread = notifications.filter(n => !n.readAt);

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(v => !v)}
        title="Notifications"
        className="relative flex items-center justify-center w-7 h-7 rounded-lg text-navy-300 hover:text-white hover:bg-navy-800 transition-colors"
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 17h5l-1.4-1.4A2 2 0 0118 14.2V11a6 6 0 10-12 0v3.2a2 2 0 01-.6 1.4L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
        </svg>
        {unread.length > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-0.5 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center">
            {unread.length > 9 ? '9+' : unread.length}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-1.5 w-80 max-h-96 overflow-y-auto bg-white rounded-xl shadow-xl border border-gray-100 z-50">
          <div className="flex items-center justify-between px-3 py-2 border-b border-gray-100 sticky top-0 bg-white">
            <p className="text-xs font-semibold text-gray-700">Notifications</p>
            {unread.length > 0 && (
              <button onClick={markAllNotificationsRead} className="text-xs text-teal-600 hover:text-teal-700 font-medium">
                Mark all read
              </button>
            )}
          </div>
          {notifications.length === 0 ? (
            <div className="px-4 py-8 text-center">
              <p className="text-xs text-gray-400">No notifications right now.</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-50">
              {notifications.map(n => (
                <button
                  key={n.id}
                  onClick={() => markNotificationRead(n.id)}
                  className={`w-full text-left px-3 py-2.5 flex gap-2 hover:bg-gray-50 transition-colors ${!n.readAt ? 'bg-blue-50/40' : ''}`}
                >
                  <span className={`mt-1.5 w-1.5 h-1.5 rounded-full flex-shrink-0 ${SEVERITY_DOT[n.severity] ?? 'bg-gray-300'}`} />
                  <div className="min-w-0">
                    <p className={`text-xs ${!n.readAt ? 'font-semibold text-gray-800' : 'font-medium text-gray-500'}`}>{n.title}</p>
                    <p className="text-xs text-gray-400 mt-0.5 line-clamp-2">{n.body}</p>
                    <p className="text-[10px] text-gray-300 mt-1">{timeAgo(n.createdAt)}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
