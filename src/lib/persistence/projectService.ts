// ─────────────────────────────────────────────────────────────────────────
// Project persistence service.
// This is the ONLY module that should call db.projects.* directly — every
// store action and component goes through here, so we have one place to
// change storage strategy later (e.g. swap IndexedDB for a Supabase-backed
// implementation in Phase 4 without touching UI code).
// ─────────────────────────────────────────────────────────────────────────
import { db, isIndexedDBAvailable } from '../db/schema';
import type { ProjectData, ProjectMeta } from '../../types';
import { takeAutoSnapshot } from './snapshotService';

export class PersistenceUnavailableError extends Error {
  constructor() {
    super('IndexedDB is not available in this browser/mode. Changes will not be saved between sessions.');
    this.name = 'PersistenceUnavailableError';
  }
}

/** Lightweight summary shape used by the dashboard — avoids pulling full
 *  ProjectData (which can be large) just to render a list row. */
export interface ProjectSummary extends ProjectMeta {
  // Denormalized for fast dashboard sort/filter without loading full data.
}

export async function listProjects(): Promise<ProjectSummary[]> {
  if (!(await isIndexedDBAvailable())) return [];
  const all = await db.projects.toArray();
  return all
    .map((p) => p.meta)
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
}

export async function getProject(id: string): Promise<ProjectData | undefined> {
  if (!(await isIndexedDBAvailable())) throw new PersistenceUnavailableError();
  return db.projects.get(id);
}

/**
 * Saves (creates or overwrites) a project.
 * @param takeSnapshot  When true, also writes an auto-snapshot — used for
 *   the explicit "Save Project" button and periodic autosave, but skipped
 *   for high-frequency internal writes (e.g. debounced keystroke saves)
 *   to avoid flooding version history.
 */
export async function saveProject(project: ProjectData, opts: { takeSnapshot?: boolean; snapshotLabel?: string } = {}): Promise<void> {
  if (!(await isIndexedDBAvailable())) throw new PersistenceUnavailableError();

  const toSave: ProjectData = {
    ...project,
    meta: { ...project.meta, updatedAt: new Date().toISOString() },
  };

  await db.projects.put(toSave);

  if (opts.takeSnapshot) {
    await takeAutoSnapshot(toSave, opts.snapshotLabel);
  }
}

export async function deleteProject(id: string): Promise<void> {
  if (!(await isIndexedDBAvailable())) throw new PersistenceUnavailableError();
  // Cascade: a project's snapshots are meaningless once the project is gone.
  await db.transaction('rw', db.projects, db.snapshots, async () => {
    await db.projects.delete(id);
    await db.snapshots.where('projectId').equals(id).delete();
  });
}

/** Deep-clones a project under a new id/name — used by the dashboard's
 *  "Duplicate" action. Snapshots are intentionally NOT copied; a duplicate
 *  starts a fresh version history. */
export async function duplicateProject(id: string, newName?: string): Promise<ProjectData> {
  const original = await getProject(id);
  if (!original) throw new Error(`Project ${id} not found`);

  const clone: ProjectData = JSON.parse(JSON.stringify(original));
  const newId = crypto.randomUUID();
  const now = new Date().toISOString();

  clone.meta = {
    ...clone.meta,
    id: newId,
    name: newName ?? `${original.meta.name} (Copy)`,
    createdAt: now,
    updatedAt: now,
    status: 'draft',
  };

  await db.projects.put(clone);
  return clone;
}

/** Simple case-insensitive search across name/client/project number —
 *  sufficient for the dashboard's data volume (dozens–hundreds of projects,
 *  not thousands); revisit with a proper index only if that changes. */
export function filterProjects(projects: ProjectSummary[], query: string, statusFilter?: string): ProjectSummary[] {
  const q = query.trim().toLowerCase();
  return projects.filter((p) => {
    const matchesQuery =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.clientName.toLowerCase().includes(q) ||
      p.projectNumber.toLowerCase().includes(q);
    const matchesStatus = !statusFilter || statusFilter === 'all' || p.status === statusFilter;
    return matchesQuery && matchesStatus;
  });
}
