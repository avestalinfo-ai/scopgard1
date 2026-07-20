// ─────────────────────────────────────────────────────────────────────────
// Snapshot (version history) persistence service.
// ─────────────────────────────────────────────────────────────────────────
import { db, isIndexedDBAvailable } from '../db/schema';
import type { ProjectData, Snapshot } from '../../types';
import { calcGrandTotal } from '../../utils/calculations'; // existing engine — reused, not reimplemented

// Neutral multipliers so a snapshot's recorded total reflects the project's
// own baseline numbers, not whatever What-If sliders happen to be active
// in the UI at save time.
const NEUTRAL_WHATIF = { labourMultiplier: 1, materialMultiplier: 1, overheadMultiplier: 1 };


const AUTO_SNAPSHOT_MIN_INTERVAL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_AUTO_SNAPSHOTS_PER_PROJECT = 50; // manual/labelled snapshots are never auto-pruned

function uid() {
  return crypto.randomUUID();
}

// Dexie range bounds for compound-index queries on a variable first key.
const Dexie_MIN = '';
const Dexie_MAX = '\uffff';

export async function listSnapshots(projectId: string): Promise<Snapshot[]> {
  if (!(await isIndexedDBAvailable())) return [];
  return db.snapshots
    .where('[projectId+createdAt]')
    .between([projectId, Dexie_MIN], [projectId, Dexie_MAX])
    .reverse()
    .toArray();
}

/** Manual, user-labelled snapshot — always created, never auto-pruned. */
export async function createManualSnapshot(project: ProjectData, label: string, createdBy: string): Promise<Snapshot> {
  if (!(await isIndexedDBAvailable())) throw new Error('IndexedDB unavailable');
  const snapshot: Snapshot = {
    id: uid(),
    projectId: project.meta.id,
    label,
    createdAt: new Date().toISOString(),
    createdBy,
    totalNGN: calcGrandTotal(project, NEUTRAL_WHATIF).grandTotal,
    data: JSON.parse(JSON.stringify(project)),
  };
  await db.snapshots.put(snapshot);
  return snapshot;
}

/**
 * Automatic snapshot taken on save. Throttled to at most one every
 * AUTO_SNAPSHOT_MIN_INTERVAL_MS per project so that rapid successive saves
 * (e.g. a user hammering the Save button) don't flood version history.
 * Older auto-snapshots beyond MAX_AUTO_SNAPSHOTS_PER_PROJECT are pruned;
 * manually-labelled snapshots are never touched.
 */
export async function takeAutoSnapshot(project: ProjectData, label?: string): Promise<Snapshot | null> {
  if (!(await isIndexedDBAvailable())) return null;

  const recent = await db.snapshots
    .where('[projectId+createdAt]')
    .between([project.meta.id, Dexie_MIN], [project.meta.id, Dexie_MAX])
    .reverse()
    .first();

  if (recent && !label) {
    const elapsed = Date.now() - new Date(recent.createdAt).getTime();
    if (elapsed < AUTO_SNAPSHOT_MIN_INTERVAL_MS) return null; // throttled
  }

  const snapshot: Snapshot = {
    id: uid(),
    projectId: project.meta.id,
    label: label ?? 'Auto-save',
    createdAt: new Date().toISOString(),
    createdBy: 'system',
    totalNGN: calcGrandTotal(project, NEUTRAL_WHATIF).grandTotal,
    data: JSON.parse(JSON.stringify(project)),
  };
  await db.snapshots.put(snapshot);
  await pruneAutoSnapshots(project.meta.id);
  return snapshot;
}

async function pruneAutoSnapshots(projectId: string): Promise<void> {
  const all = await db.snapshots.where('projectId').equals(projectId).toArray();
  const autos = all
    .filter((s) => s.createdBy === 'system')
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  if (autos.length <= MAX_AUTO_SNAPSHOTS_PER_PROJECT) return;
  const toDelete = autos.slice(MAX_AUTO_SNAPSHOTS_PER_PROJECT);
  await db.snapshots.bulkDelete(toDelete.map((s) => s.id));
}

export async function restoreSnapshot(snapshotId: string): Promise<ProjectData | undefined> {
  if (!(await isIndexedDBAvailable())) throw new Error('IndexedDB unavailable');
  const snap = await db.snapshots.get(snapshotId);
  if (!snap) return undefined;
  // Restoring doesn't overwrite the project directly here — the caller
  // (store action) decides whether to save it, so a restore can be
  // previewed/discarded without side effects.
  return JSON.parse(JSON.stringify(snap.data));
}

export async function deleteSnapshot(snapshotId: string): Promise<void> {
  if (!(await isIndexedDBAvailable())) return;
  await db.snapshots.delete(snapshotId);
}
