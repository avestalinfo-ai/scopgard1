// ─────────────────────────────────────────────────────────────────────────
// One-time migration: legacy localStorage ('estcope-v92', written by the
// Zustand persist middleware under the app's pre-rebrand name) → IndexedDB.
//
// Runs once on app boot. Legacy localStorage is left in place afterward as
// a safety net — it is NOT cleared automatically. Clean it up in a later
// release once we're confident the migration has held up in the field.
// ─────────────────────────────────────────────────────────────────────────
import { db, isIndexedDBAvailable } from './schema';
import type { ProjectData, Snapshot, ProjectMeta } from '../../types';

// Deliberately NOT renamed to the current 'scopgard-*' key scheme — this is
// the literal, historical localStorage key already sitting in real users'
// browsers from before the Scopgard rebrand (and before that, from before
// the IndexedDB migration existed at all). Renaming this to match the new
// brand would make it impossible to ever find and recover that old data.
const LEGACY_KEY = 'estcope-v92';
const MIGRATION_FLAG = 'migration_v1_complete';

interface LegacyPersistedShape {
  state: {
    project: ProjectData;
    snapshots: Snapshot[];
    projectLibrary: ProjectMeta[]; // meta-only stubs — data behind these was never actually saved
  };
}

export interface MigrationResult {
  ran: boolean;
  migratedProject: boolean;
  migratedSnapshots: number;
  unrecoverableLibraryEntries: string[]; // names only — the underlying data never existed
  error?: string;
}

export async function runMigrationIfNeeded(): Promise<MigrationResult> {
  const empty: MigrationResult = { ran: false, migratedProject: false, migratedSnapshots: 0, unrecoverableLibraryEntries: [] };

  if (!(await isIndexedDBAvailable())) return empty;

  const existingFlag = await db.appMeta.get(MIGRATION_FLAG);
  if (existingFlag) return empty;

  const raw = localStorage.getItem(LEGACY_KEY);
  if (!raw) {
    await db.appMeta.put({ key: MIGRATION_FLAG, value: new Date().toISOString() });
    return empty;
  }

  try {
    const parsed: LegacyPersistedShape = JSON.parse(raw);
    const legacyProject = parsed.state?.project;
    const legacySnapshots = parsed.state?.snapshots ?? [];
    const legacyLibrary = parsed.state?.projectLibrary ?? [];

    let migratedProject = false;
    let migratedSnapshots = 0;

    await db.transaction('rw', db.projects, db.snapshots, db.appMeta, async () => {
      // The one real project that ever existed under the old model.
      if (legacyProject?.meta?.id) {
        await db.projects.put(legacyProject);
        migratedProject = true;

        // Snapshots already carry projectId — link them to the migrated project.
        for (const snap of legacySnapshots) {
          await db.snapshots.put({ ...snap, projectId: legacyProject.meta.id });
          migratedSnapshots++;
        }
      }

      await db.appMeta.put({ key: MIGRATION_FLAG, value: new Date().toISOString() });
    });

    // Anything in the old "library" whose id doesn't match the migrated
    // project's id was metadata for data that was never actually saved
    // (the bug this whole phase fixes). Surface it honestly rather than
    // pretending those projects exist.
    const unrecoverableLibraryEntries = legacyLibrary
      .filter((m) => m.id !== legacyProject?.meta?.id)
      .map((m) => m.name);

    return { ran: true, migratedProject, migratedSnapshots, unrecoverableLibraryEntries };
  } catch (err) {
    return { ...empty, ran: true, error: err instanceof Error ? err.message : String(err) };
  }
}
