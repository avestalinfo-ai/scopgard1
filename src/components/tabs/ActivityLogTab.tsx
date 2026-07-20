import React, { useEffect, useMemo, useState } from 'react';
import { useStore } from '../../store';
import { Card, Button, Badge, EmptyState, SectionHeader } from '../shared/UI';
import { isCloudConfigured } from '../../lib/supabase/client';
import type { AuditLogEntry, AuditAction } from '../../types';

const ACTION_COLOR: Record<AuditAction, string> = {
  create: 'green', update: 'blue', delete: 'red', status_change: 'amber',
  baseline_change: 'purple', import: 'teal', export: 'teal', sign_off: 'navy',
  approve: 'green', reject: 'red', login: 'gray',
};
const ACTION_OPTIONS: { value: AuditAction | ''; label: string }[] = [
  { value: '', label: 'All Actions' },
  { value: 'create', label: 'Create' }, { value: 'update', label: 'Update' }, { value: 'delete', label: 'Delete' },
  { value: 'status_change', label: 'Status Change' }, { value: 'baseline_change', label: 'Baseline Change' },
  { value: 'approve', label: 'Approve' }, { value: 'reject', label: 'Reject' },
  { value: 'import', label: 'Import' }, { value: 'export', label: 'Export' }, { value: 'sign_off', label: 'Sign-off' },
];
const MODULE_OPTIONS = ['', 'painting', 'insulation', 'resources', 'additional', 'scaffolding', 'summary', 'progress', 'library', 'team', 'hr', 'preferences', 'dashboard'];

function fmtDate(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

const DiffValue: React.FC<{ value: unknown }> = ({ value }) => {
  if (value === undefined || value === null) return <span className="text-gray-300">—</span>;
  const text = typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value);
  return <pre className="text-[10px] bg-gray-50 border border-gray-100 rounded-md p-1.5 max-w-xs overflow-x-auto whitespace-pre-wrap">{text}</pre>;
};

export const ActivityLogTab: React.FC = () => {
  const { project, auditLogs, fetchCloudAuditLogs, can, users } = useStore();
  const canExport = can('exportAuditLog');
  const cloud = isCloudConfigured();

  const [scope, setScope] = useState<'project' | 'all'>('project');
  const [action, setAction] = useState('');
  const [module, setModule] = useState('');
  const [userFilter, setUserFilter] = useState('');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [cloudRows, setCloudRows] = useState<AuditLogEntry[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);

  const runCloudFetch = async () => {
    if (!cloud) return;
    setLoading(true);
    const rows = await fetchCloudAuditLogs({
      scope, projectId: project.meta.id, module: module || undefined, action: action || undefined,
      search: search || undefined, from: from || undefined, to: to || undefined, limit: 300,
    });
    setCloudRows(rows);
    setLoading(false);
  };

  useEffect(() => { if (cloud) void runCloudFetch(); /* eslint-disable-next-line */ }, [cloud, scope]);

  // Local session cache (always available, even without cloud) — the only
  // source of truth in demo/local-only mode, and a useful "instant" overlay
  // for entries that may not have round-tripped to the cloud query yet.
  const localForThisProject = auditLogs.filter(e => e.projectId === project.meta.id);
  const base: AuditLogEntry[] = cloud
    ? (() => {
        const cloudList = cloudRows ?? [];
        const cloudIds = new Set(cloudList.map(r => r.id));
        const extraLocal = scope === 'project' ? localForThisProject.filter(e => !cloudIds.has(e.id)) : [];
        return [...extraLocal, ...cloudList].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      })()
    : localForThisProject;

  const filtered = useMemo(() => base.filter(e => {
    if (action && e.action !== action) return false;
    if (module && e.module !== module) return false;
    if (userFilter && e.userName !== userFilter) return false;
    if (search && !(e.entityLabel ?? '').toLowerCase().includes(search.toLowerCase())) return false;
    if (from && new Date(e.createdAt) < new Date(from)) return false;
    if (to && new Date(e.createdAt) > new Date(to + 'T23:59:59')) return false;
    return true;
  }), [base, action, module, userFilter, search, from, to]);

  const knownUsers = useMemo(() => Array.from(new Set(base.map(e => e.userName))).sort(), [base]);

  const handleExport = async () => {
    const ExcelJS = (await import('exceljs')).default;
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Activity Log');
    ws.columns = [
      { header: 'Timestamp', key: 'ts', width: 20 }, { header: 'User', key: 'user', width: 18 },
      { header: 'Role', key: 'role', width: 16 }, { header: 'Action', key: 'action', width: 14 },
      { header: 'Module', key: 'module', width: 14 }, { header: 'Entity Type', key: 'entityType', width: 18 },
      { header: 'Entity', key: 'entity', width: 30 }, { header: 'Project', key: 'project', width: 22 },
      { header: 'Old Value', key: 'oldValue', width: 30 }, { header: 'New Value', key: 'newValue', width: 30 },
    ];
    ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF00A78C' } };
    filtered.forEach(e => ws.addRow({
      ts: new Date(e.createdAt).toLocaleString(), user: e.userName, role: e.userRole ?? '', action: e.action,
      module: e.module, entityType: e.entityType, entity: e.entityLabel ?? e.entityId ?? '',
      project: e.projectName ?? (e.projectId ? e.projectId : 'Global'),
      oldValue: e.oldValue ? JSON.stringify(e.oldValue) : '', newValue: e.newValue ? JSON.stringify(e.newValue) : '',
    }));
    const buf = await wb.xlsx.writeBuffer();
    const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `activity_log_${scope}_${new Date().toISOString().slice(0, 10)}.xlsx`; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-4 space-y-4 h-full overflow-y-auto">
      <Card>
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <SectionHeader title="Activity Log" subtitle="Complete audit trail of create/update/delete, status, and baseline changes across the project." />
          </div>
          <div className="flex items-center gap-2">
            {cloud && (
              <div className="flex bg-gray-100 rounded-lg p-0.5 text-xs">
                <button onClick={() => setScope('project')} className={`px-2.5 py-1 rounded-md font-medium transition-colors ${scope === 'project' ? 'bg-white shadow-sm text-navy-700' : 'text-gray-500'}`}>This Project</button>
                <button onClick={() => setScope('all')} className={`px-2.5 py-1 rounded-md font-medium transition-colors ${scope === 'all' ? 'bg-white shadow-sm text-navy-700' : 'text-gray-500'}`}>All Projects</button>
              </div>
            )}
            {cloud && <Button onClick={runCloudFetch} disabled={loading}>{loading ? 'Refreshing…' : 'Refresh'}</Button>}
            {canExport && <Button onClick={handleExport} disabled={filtered.length === 0}>Export Excel</Button>}
          </div>
        </div>
        {!cloud && (
          <p className="mt-2 text-xs text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-2.5 py-1.5">
            Cloud sync isn't configured — showing this session's local activity only (not persisted across reloads). Connect Supabase to get durable, cross-device, cross-project history.
          </p>
        )}
      </Card>

      <Card>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search entity…"
            className="col-span-2 sm:col-span-1 text-xs border border-gray-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-teal-500" />
          <select value={action} onChange={e => setAction(e.target.value)} className="text-xs border border-gray-200 rounded-lg px-2 py-1.5">
            {ACTION_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <select value={module} onChange={e => setModule(e.target.value)} className="text-xs border border-gray-200 rounded-lg px-2 py-1.5">
            {MODULE_OPTIONS.map(m => <option key={m} value={m}>{m ? m.charAt(0).toUpperCase() + m.slice(1) : 'All Modules'}</option>)}
          </select>
          <select value={userFilter} onChange={e => setUserFilter(e.target.value)} className="text-xs border border-gray-200 rounded-lg px-2 py-1.5">
            <option value="">All Users</option>
            {knownUsers.map(u => <option key={u} value={u}>{u}</option>)}
          </select>
          <input type="date" value={from} onChange={e => setFrom(e.target.value)} className="text-xs border border-gray-200 rounded-lg px-2 py-1.5" />
          <input type="date" value={to} onChange={e => setTo(e.target.value)} className="text-xs border border-gray-200 rounded-lg px-2 py-1.5" />
        </div>
      </Card>

      <Card noPad>
        {filtered.length === 0 ? (
          <div className="p-4"><EmptyState title="No activity found" description="Nothing matches these filters yet — try widening the date range or clearing a filter." /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-gray-50 text-gray-400 text-left sticky top-0">
                <tr>
                  <th className="px-3 py-2 font-medium">When</th>
                  <th className="px-3 py-2 font-medium">User</th>
                  <th className="px-3 py-2 font-medium">Action</th>
                  <th className="px-3 py-2 font-medium">Module</th>
                  <th className="px-3 py-2 font-medium">Entity</th>
                  {scope === 'all' && <th className="px-3 py-2 font-medium">Project</th>}
                  <th className="px-3 py-2 font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(e => (
                  <React.Fragment key={e.id}>
                    <tr className="border-t border-gray-50 hover:bg-gray-50/60 cursor-pointer" onClick={() => setExpanded(expanded === e.id ? null : e.id)}>
                      <td className="px-3 py-2 text-gray-500 whitespace-nowrap">{fmtDate(e.createdAt)}</td>
                      <td className="px-3 py-2">
                        <p className="text-gray-700 font-medium">{e.userName}</p>
                        {e.userRole && <p className="text-gray-400 text-[10px]">{e.userRole}</p>}
                      </td>
                      <td className="px-3 py-2"><Badge color={ACTION_COLOR[e.action] ?? 'gray'}>{e.action.replace('_', ' ')}</Badge></td>
                      <td className="px-3 py-2 text-gray-500 capitalize">{e.module}</td>
                      <td className="px-3 py-2">
                        <p className="text-gray-700">{e.entityLabel ?? '—'}</p>
                        <p className="text-gray-400 text-[10px]">{e.entityType}</p>
                      </td>
                      {scope === 'all' && <td className="px-3 py-2 text-gray-500">{e.projectName ?? '—'}</td>}
                      <td className="px-3 py-2 text-gray-300">{expanded === e.id ? '▲' : '▼'}</td>
                    </tr>
                    {expanded === e.id && (e.oldValue !== undefined || e.newValue !== undefined || e.metadata) && (
                      <tr className="border-t border-gray-50 bg-gray-50/40">
                        <td colSpan={scope === 'all' ? 7 : 6} className="px-3 py-2">
                          <div className="grid grid-cols-2 gap-3">
                            <div><p className="text-[10px] font-semibold text-gray-400 mb-1">Before</p><DiffValue value={e.oldValue} /></div>
                            <div><p className="text-[10px] font-semibold text-gray-400 mb-1">After</p><DiffValue value={e.newValue} /></div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};
