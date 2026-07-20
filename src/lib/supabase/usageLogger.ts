import { getSupabase, isCloudConfigured } from './client';
import type { User, UsageEvent } from '../../types';

// ─── USAGE EVENT LOGGING ────────────────────────────────────────────────────────
// Fire-and-forget logging into the `usage_events` table described in the
// Phase 1 schema. In demo/local mode this simply writes to console so the
// call sites don't need to special-case anything.

export async function pullUsageEvents(limit = 30): Promise<UsageEvent[] | null> {
  if (!isCloudConfigured()) return null;
  const client = getSupabase();
  if (!client) return null;
  const { data, error } = await client
    .from('usage_events')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error || !data) return null;
  return data.map((row: any) => ({
    id: row.id, userId: row.user_id, userName: row.user_name, userEmail: row.user_email,
    userRole: row.user_role, projectId: row.project_id ?? undefined,
    eventType: row.event_type, eventMetadata: row.event_metadata ?? undefined, createdAt: row.created_at,
  }));
}
export async function logUsageEvent(
  user: User | null,
  eventType: string,
  projectId?: string,
  eventMetadata?: Record<string, unknown>,
): Promise<void> {
  if (!user) return;

  const event: UsageEvent = {
    userId: user.authUserId ?? user.id,
    userName: user.name,
    userEmail: user.email,
    userRole: user.roleId,
    projectId,
    eventType,
    eventMetadata,
  };

  if (!isCloudConfigured()) {
    // Demo mode: no backend to write to. Keep a lightweight trail in the
    // console so the behaviour is visible during local development.
    // eslint-disable-next-line no-console
    console.debug('[usage_events:demo]', event);
    return;
  }

  try {
    const client = getSupabase();
    if (!client) return;
    await client.from('usage_events').insert({
      user_id: event.userId,
      user_name: event.userName,
      user_email: event.userEmail,
      user_role: event.userRole,
      project_id: event.projectId ?? null,
      event_type: event.eventType,
      event_metadata: event.eventMetadata ?? {},
    });
  } catch (err) {
    // Usage logging must never break the app.
    // eslint-disable-next-line no-console
    console.warn('usage_events insert failed', err);
  }
}
