import React, { useEffect, useMemo, useState } from 'react';
import { useStore } from '../../store';
import { Button, Badge, Card, EmptyState } from '../shared/UI';
import { ProjectMembersModal } from './ProjectMembersModal';
import { BetaOnboardingChecklist } from './BetaOnboardingChecklist';
import { pullUsageEvents } from '../../lib/supabase/usageLogger';
import type { UsageEvent } from '../../types';

const STATUS_COLOR: Record<string, string> = {
  draft: 'gray', review: 'amber', approved: 'blue', submitted: 'purple', won: 'green', lost: 'red',
};

function timeAgo(iso: string): string {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

export const ProjectDashboard: React.FC = () => {
  const {
    projectLibrary, loadProjectFromLibrary, newProject, currentUser, roles, isCloudMode, can,
    employees, leaveRequests, certifications, signOffs, refreshLibrary,
  } = useStore();
  const cloud = isCloudMode();
  const [membersModalProject, setMembersModalProject] = useState<{ id: string; name: string } | null>(null);
  const [activity, setActivity] = useState<UsageEvent[]>([]);
  const canSeeActivity = cloud && can('manageHR'); // admin-equivalent — same permission gate as org-wide HR visibility

  const role = currentUser ? roles[currentUser.roleId] : undefined;
  const pendingLeave = leaveRequests.filter(l => l.status === 'pending').length;
  const expiringSoon = certifications.filter(c => c.status === 'expiring_soon' || c.status === 'expired').length;
  const openSignOffs = signOffs.filter(s => s.status === 'submitted').length;

  useEffect(() => { void refreshLibrary(); }, [refreshLibrary]);
  useEffect(() => {
    if (canSeeActivity) pullUsageEvents(200).then(rows => { if (rows) setActivity(rows); });
  }, [canSeeActivity]);

  // ─── Basic usage analytics — aggregated client-side from the same
  // usage_events feed the activity list already pulls, no extra queries.
  const analytics = useMemo(() => {
    if (activity.length === 0) return null;
    const uniqueUsers = new Set(activity.map(e => e.userId)).size;
    const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
    const last24h = activity.filter(e => e.createdAt && new Date(e.createdAt).getTime() >= dayAgo).length;
    const byType = new Map<string, number>();
    for (const e of activity) byType.set(e.eventType, (byType.get(e.eventType) ?? 0) + 1);
    const topEvents = [...byType.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
    return { uniqueUsers, last24h, topEvents, total: activity.length };
  }, [activity]);

  return (
    <div className="h-full overflow-y-auto p-4 space-y-5">
      {/* Cloud status banner */}
      <div className={`rounded-xl border px-4 py-3 flex items-center justify-between flex-wrap gap-2
        ${cloud ? 'bg-teal-50 border-teal-200' : 'bg-amber-50 border-amber-200'}`}>
        <div>
          <p className={`text-sm font-semibold ${cloud ? 'text-teal-800' : 'text-amber-800'}`}>
            {cloud ? 'Cloud mode active' : 'Running in local demo mode'}
          </p>
          <p className={`text-xs ${cloud ? 'text-teal-600' : 'text-amber-600'}`}>
            {cloud
              ? 'Signed in via Supabase Auth. Projects, snapshots, HR records, and usage events sync to Postgres — invite a collaborator from any project card below.'
              : 'No Supabase project connected — set VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY to enable multi-user cloud sync (see README_CLOUD.md).'}
          </p>
        </div>
        {currentUser && role && <Badge color={role.color}>{role.label}</Badge>}
      </div>

      <BetaOnboardingChecklist />

      {/* Quick stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card className="bg-white border border-gray-100">
          <p className="text-xs text-gray-400">Projects</p>
          <p className="text-2xl font-bold text-gray-800">{projectLibrary.length}</p>
        </Card>
        <Card className="bg-white border border-gray-100">
          <p className="text-xs text-gray-400">Employees</p>
          <p className="text-2xl font-bold text-gray-800">{employees.length}</p>
        </Card>
        <Card className="bg-white border border-gray-100">
          <p className="text-xs text-gray-400">Pending leave</p>
          <p className="text-2xl font-bold text-amber-600">{pendingLeave}</p>
        </Card>
        <Card className="bg-white border border-gray-100">
          <p className="text-xs text-gray-400">Certs expiring/expired</p>
          <p className="text-2xl font-bold text-red-600">{expiringSoon}</p>
        </Card>
      </div>

      {openSignOffs > 0 && (
        <p className="text-xs text-gray-500">{openSignOffs} sign-off{openSignOffs > 1 ? 's' : ''} awaiting countersignature — see the HR tab.</p>
      )}

      {/* Project list */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <p className="text-sm font-semibold text-gray-700">Your Projects</p>
          <Button size="sm" variant="primary" onClick={() => newProject(false)}>+ New Project</Button>
        </div>
        {projectLibrary.length === 0 ? (
          <EmptyState title="No projects yet" description="Create your first project, or load the sample project from the Library tab." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {projectLibrary.map(p => (
              <Card key={p.id} className="border border-gray-100 bg-white hover:shadow-md transition-shadow">
                <div onClick={() => loadProjectFromLibrary(p.id)} className="cursor-pointer">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold text-gray-800 truncate">{p.name}</p>
                    <Badge color={STATUS_COLOR[p.status]}>{p.status}</Badge>
                  </div>
                  <p className="text-xs text-gray-400 mt-1">{p.clientName || 'No client set'} · {p.projectNumber || '—'}</p>
                  <p className="text-xs text-gray-300 mt-1">Updated {new Date(p.updatedAt).toLocaleDateString()}</p>
                </div>
                {cloud && (
                  <button
                    onClick={() => setMembersModalProject({ id: p.id, name: p.name })}
                    className="mt-2 text-xs text-teal-600 hover:text-teal-700 font-medium"
                  >
                    Manage Access
                  </button>
                )}
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Usage analytics — admin-only, cloud mode only */}
      {canSeeActivity && analytics && (
        <div>
          <p className="text-sm font-semibold text-gray-700 mb-2">Usage Analytics</p>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-3">
            <Card className="bg-white border border-gray-100">
              <p className="text-xs text-gray-400">Active users tracked</p>
              <p className="text-2xl font-bold text-gray-800">{analytics.uniqueUsers}</p>
            </Card>
            <Card className="bg-white border border-gray-100">
              <p className="text-xs text-gray-400">Events (last 24h)</p>
              <p className="text-2xl font-bold text-gray-800">{analytics.last24h}</p>
            </Card>
            <Card className="bg-white border border-gray-100">
              <p className="text-xs text-gray-400">Events tracked (window)</p>
              <p className="text-2xl font-bold text-gray-800">{analytics.total}</p>
            </Card>
          </div>
          {analytics.topEvents.length > 0 && (
            <div className="bg-white border border-gray-100 rounded-lg px-3 py-2 mb-3">
              <p className="text-xs font-medium text-gray-500 mb-1.5">Most common events</p>
              <div className="space-y-1">
                {analytics.topEvents.map(([type, count]) => (
                  <div key={type} className="flex items-center justify-between text-xs">
                    <span className="text-gray-600">{type.replace(/_/g, ' ')}</span>
                    <span className="text-gray-400 font-mono">{count}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Activity log — admin-only, cloud mode only */}
      {canSeeActivity && (
        <div>
          <p className="text-sm font-semibold text-gray-700 mb-2">Recent Activity</p>
          {activity.length === 0 ? (
            <p className="text-xs text-gray-300">No usage events recorded yet.</p>
          ) : (
            <div className="space-y-1">
              {activity.slice(0, 15).map(e => (
                <div key={e.id} className="flex items-center justify-between text-xs bg-white border border-gray-100 rounded-lg px-3 py-1.5">
                  <span className="text-gray-600 truncate">
                    <span className="font-medium">{e.userName}</span> ({e.userRole}) — {e.eventType.replace(/_/g, ' ')}
                  </span>
                  <span className="text-gray-300 flex-shrink-0 ml-2">{e.createdAt ? timeAgo(e.createdAt) : ''}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {membersModalProject && (
        <ProjectMembersModal
          open={!!membersModalProject}
          onClose={() => setMembersModalProject(null)}
          projectId={membersModalProject.id}
          projectName={membersModalProject.name}
        />
      )}
    </div>
  );
};
