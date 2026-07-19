import { getSupabase, isCloudConfigured } from './client';
import type { AuditLogEntry } from '../../types';

// Fire-and-forget by design: logging must never block or crash the calling
// action. Failures (offline, project not yet synced to the cloud so the
// project_id FK doesn't resolve, etc.) are swallowed after a console warning —
// the entry still lives in the local store's `auditLogs` cache regardless,
// so nothing is lost from the user's point of view.
export async function logAuditEventCloud(entry: AuditLogEntry): Promise<void> {
  if (!isCloudConfigured()) return;
  try {
    const client = getSupabase()!;
    const { data: session } = await client.auth.getSession();
    const userId = session.session?.user.id;
    if (!userId) return;
    await client.from('audit_logs').insert({
      id: entry.id,
      project_id: entry.projectId,
      user_id: userId,
      user_name: entry.userName,
      user_email: entry.userEmail ?? null,
      user_role: entry.userRole ?? null,
      action: entry.action,
      entity_type: entry.entityType,
      entity_id: entry.entityId ?? null,
      entity_label: entry.entityLabel ?? null,
      module: entry.module,
      old_value: entry.oldValue ?? null,
      new_value: entry.newValue ?? null,
      metadata: entry.metadata ?? null,
      created_at: entry.createdAt,
    });
  } catch (err) {
    console.warn('Audit log cloud write failed (non-fatal):', err);
  }
}

export interface AuditLogFilters {
  scope: 'project' | 'all';    // 'all' only actually returns cross-project rows for admins — RLS enforces this
  projectId?: string | null;
  userId?: string;
  module?: string;
  action?: string;
  entityType?: string;
  search?: string;             // matches against entity_label
  from?: string;                // ISO date
  to?: string;                  // ISO date
  limit?: number;
}

export async function pullAuditLogs(filters: AuditLogFilters): Promise<AuditLogEntry[] | null> {
  if (!isCloudConfigured()) return null;
  try {
    const client = getSupabase()!;
    let query = client.from('audit_logs').select('*, projects(name)').order('created_at', { ascending: false }).limit(filters.limit ?? 200);
    if (filters.scope === 'project' && filters.projectId) query = query.eq('project_id', filters.projectId);
    if (filters.userId) query = query.eq('user_id', filters.userId);
    if (filters.module) query = query.eq('module', filters.module);
    if (filters.action) query = query.eq('action', filters.action);
    if (filters.entityType) query = query.eq('entity_type', filters.entityType);
    if (filters.search) query = query.ilike('entity_label', `%${filters.search}%`);
    if (filters.from) query = query.gte('created_at', filters.from);
    if (filters.to) query = query.lte('created_at', filters.to);

    const { data, error } = await query;
    if (error || !data) { if (error) console.warn('pullAuditLogs error:', error.message); return null; }

    return data.map((row: any) => ({
      id: row.id, projectId: row.project_id, projectName: row.projects?.name,
      userId: row.user_id, userName: row.user_name, userEmail: row.user_email, userRole: row.user_role,
      action: row.action, entityType: row.entity_type, entityId: row.entity_id, entityLabel: row.entity_label,
      module: row.module, oldValue: row.old_value, newValue: row.new_value, metadata: row.metadata,
      createdAt: row.created_at,
    }));
  } catch (err) {
    console.warn('pullAuditLogs failed (non-fatal):', err);
    return null;
  }
}
