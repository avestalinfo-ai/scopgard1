import { getSupabase, isCloudConfigured } from './client';
import type { AppNotification } from '../../types';

export async function pullNotifications(): Promise<AppNotification[] | null> {
  if (!isCloudConfigured()) return null;
  const client = getSupabase()!;
  const { data: session } = await client.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) return [];

  const { data, error } = await client
    .from('notifications')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error || !data) return null;

  return data.map((row: any) => ({
    id: row.id, userId: row.user_id, title: row.title, body: row.body,
    severity: row.severity, readAt: row.read_at, createdAt: row.created_at,
  }));
}

export async function markNotificationReadCloud(id: string): Promise<void> {
  if (!isCloudConfigured() || id.startsWith('demo-')) return;
  const client = getSupabase()!;
  await client.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id);
}

export async function markAllNotificationsReadCloud(ids: string[]): Promise<void> {
  if (!isCloudConfigured()) return;
  const real = ids.filter(id => !id.startsWith('demo-'));
  if (real.length === 0) return;
  const client = getSupabase()!;
  await client.from('notifications').update({ read_at: new Date().toISOString() }).in('id', real);
}
