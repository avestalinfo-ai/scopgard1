import { getSupabase, isCloudConfigured } from './client';
import type { ProjectData, ProjectMeta, Snapshot } from '../../types';
import type { ProjectSummary } from '../persistence/projectService';

// ─── PROJECT CLOUD SYNC (Phase 1 completion) ──────────────────────────────────
// This was the biggest gap in the original Phase 1 delivery: the `projects`
// table existed in the schema, but nothing in the frontend ever read from or
// wrote to it — every estimate lived only in the local browser's IndexedDB,
// which is NOT a cloud collaboration platform, it's just local storage with
// extra steps. These functions close that gap the same way the HR module
// already works: local IndexedDB stays the fast, offline-first source of
// truth, and every save/load/delete/snapshot action additionally syncs to
// Supabase in the background whenever cloud mode is configured.

function toRow(project: ProjectData, ownerId: string) {
  return {
    id: project.meta.id,
    name: project.meta.name,
    client_name: project.meta.clientName,
    project_number: project.meta.projectNumber,
    location: project.meta.location,
    status: project.meta.status,
    owner_id: ownerId,
    data: project,
    updated_at: project.meta.updatedAt,
  };
}

function fromRow(row: any): ProjectData {
  // `data` is the full ProjectData blob; top-level columns (name, status, ...)
  // are denormalized copies kept in sync for cheap SQL-side filtering, but the
  // jsonb blob is always the source of truth for the frontend.
  return row.data as ProjectData;
}

/** Upserts the full project blob. `creatorAuthUserId` is only used as the
 *  `owner_id` on first creation — if the row already exists, the existing
 *  owner is preserved, so a collaborator saving a shared project never
 *  silently reassigns ownership to themselves. */
export async function pushProjectToCloud(project: ProjectData, creatorAuthUserId: string): Promise<void> {
  if (!isCloudConfigured()) return;
  const client = getSupabase()!;
  const { data: existing } = await client.from('projects').select('owner_id').eq('id', project.meta.id).maybeSingle();
  const ownerId = existing?.owner_id ?? creatorAuthUserId;
  await client.from('projects').upsert(toRow(project, ownerId));
}

/** Every project the current user can see per RLS (owned + shared via project_members + all, if admin). */
export async function pullCloudProjectSummaries(): Promise<ProjectSummary[] | null> {
  if (!isCloudConfigured()) return null;
  const client = getSupabase()!;
  const { data, error } = await client
    .from('projects')
    .select('id, name, client_name, project_number, location, status, owner_id, created_at, updated_at')
    .order('updated_at', { ascending: false });
  if (error || !data) return null;

  return data.map((row: any): ProjectSummary => ({
    id: row.id,
    name: row.name,
    clientName: row.client_name ?? '',
    projectNumber: row.project_number ?? '',
    location: row.location ?? '',
    currency: 'NGN',
    usdRate: 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    createdBy: row.owner_id,
    status: row.status,
  }));
}

export async function pullCloudProject(id: string): Promise<ProjectData | null> {
  if (!isCloudConfigured()) return null;
  const client = getSupabase()!;
  const { data, error } = await client.from('projects').select('data').eq('id', id).single();
  if (error || !data) return null;
  return fromRow(data);
}

/** Lightweight check for the conflict warning on save — just the timestamp,
 *  not the full project blob, since this runs on every save attempt. */
export async function getCloudProjectUpdatedAt(id: string): Promise<string | null> {
  if (!isCloudConfigured()) return null;
  const client = getSupabase()!;
  const { data, error } = await client.from('projects').select('updated_at').eq('id', id).maybeSingle();
  if (error || !data) return null;
  return data.updated_at;
}

export async function deleteCloudProject(id: string): Promise<void> {
  if (!isCloudConfigured()) return;
  const client = getSupabase()!;
  await client.from('projects').delete().eq('id', id);
}

// ─── SNAPSHOTS ────────────────────────────────────────────────────────────────
export async function pushSnapshotToCloud(snapshot: Snapshot, createdByAuthUserId: string | null): Promise<void> {
  if (!isCloudConfigured()) return;
  const client = getSupabase()!;
  await client.from('project_snapshots').insert({
    id: snapshot.id,
    project_id: snapshot.projectId,
    label: snapshot.label,
    data: snapshot.data,
    created_by: createdByAuthUserId,
    created_at: snapshot.createdAt,
  });
}

export async function pullCloudSnapshots(projectId: string): Promise<Snapshot[] | null> {
  if (!isCloudConfigured()) return null;
  const client = getSupabase()!;
  const { data, error } = await client
    .from('project_snapshots')
    .select('*')
    .eq('project_id', projectId)
    .order('created_at', { ascending: false });
  if (error || !data) return null;

  return data.map((row: any): Snapshot => ({
    id: row.id,
    projectId: row.project_id,
    label: row.label,
    createdAt: row.created_at,
    createdBy: row.created_by ?? 'system',
    // project_snapshots doesn't store a separate total column; the caller
    // recomputes it from `data` via calcGrandTotal() if it needs to display one.
    totalNGN: 0,
    data: row.data as ProjectData,
  }));
}

export async function deleteCloudSnapshot(id: string): Promise<void> {
  if (!isCloudConfigured()) return;
  const client = getSupabase()!;
  await client.from('project_snapshots').delete().eq('id', id);
}

// ─── PROJECT COLLABORATORS (project_members) ──────────────────────────────────
export interface ProjectMemberRow {
  userId: string;
  email: string;
  fullName: string;
  addedAt: string;
}

/** Exact-match email lookup via a security-definer RPC — see migration
 *  20260705010000_phase1_completion_project_cloud_sync.sql. Regular
 *  `profiles` RLS only allows reading your own row, so a normal `select`
 *  can't be used to find a collaborator to invite by email. */
export async function findProfileByEmail(email: string): Promise<{ id: string; fullName: string; email: string } | null> {
  if (!isCloudConfigured()) return null;
  const client = getSupabase()!;
  const { data, error } = await client.rpc('find_profile_by_email', { lookup_email: email });
  if (error || !data || data.length === 0) return null;
  const row = data[0];
  return { id: row.id, fullName: row.full_name, email: row.email };
}

export async function listProjectMembers(projectId: string): Promise<ProjectMemberRow[]> {
  if (!isCloudConfigured()) return [];
  const client = getSupabase()!;
  const { data, error } = await client
    .from('project_members')
    .select('user_id, added_at, profiles:user_id(email, full_name)')
    .eq('project_id', projectId);
  if (error || !data) return [];
  return data.map((row: any) => ({
    userId: row.user_id,
    email: row.profiles?.email ?? '',
    fullName: row.profiles?.full_name ?? '',
    addedAt: row.added_at,
  }));
}

export async function addProjectMember(projectId: string, userId: string): Promise<void> {
  if (!isCloudConfigured()) return;
  const client = getSupabase()!;
  await client.from('project_members').upsert({ project_id: projectId, user_id: userId });
}

export async function removeProjectMember(projectId: string, userId: string): Promise<void> {
  if (!isCloudConfigured()) return;
  const client = getSupabase()!;
  await client.from('project_members').delete().eq('project_id', projectId).eq('user_id', userId);
}
