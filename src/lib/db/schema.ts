// ─────────────────────────────────────────────────────────────────────────
// Scopgard IndexedDB schema (Dexie)
//
// Four independent tables. Projects and snapshots are kept separate so that
// a growing version history never risks bloating or corrupting reads of the
// active project list — the dashboard only ever queries `projects`.
// ─────────────────────────────────────────────────────────────────────────
import Dexie, { type Table } from 'dexie';
import type { ProjectData, Snapshot, PaintingSystem, InsulationSpec } from '../../types';

// A template record wraps either a PaintingSystem or an InsulationSpec.
// Storing both kinds in one table keeps the "Template Library" screen simple
// (one query, one list) while `kind` lets us discriminate at render time.
export interface TemplateRecord {
  id: string;
  kind: 'painting_system' | 'insulation_spec';
  name: string;
  createdAt: string;
  updatedAt: string;
  // The underlying saved object, ids stripped/regenerated on import into a project.
  data: PaintingSystem | InsulationSpec;
}

// Single-row table used for migration flags and schema bookkeeping.
export interface AppMetaRecord {
  key: string;              // e.g. 'migration_v1', 'schema_version'
  value: string;
}

export class ScopgardDB extends Dexie {
  projects!: Table<ProjectData, string>;
  snapshots!: Table<Snapshot, string>;
  templates!: Table<TemplateRecord, string>;
  appMeta!: Table<AppMetaRecord, string>;

  constructor() {
    super('scopgard-db');

    // Version 1 schema. Dexie indexes are declared as a comma-separated
    // string; the first field is always the primary key.
    // Compound index [projectId+createdAt] lets version-history queries
    // pull a project's snapshots newest-first without scanning the table.
    this.version(1).stores({
      projects: 'meta.id, meta.updatedAt, meta.status, meta.clientName, meta.name',
      snapshots: 'id, projectId, createdAt, [projectId+createdAt]',
      templates: 'id, kind, name, updatedAt',
      appMeta: 'key',
    });
  }
}

// Single shared instance across the app.
export const db = new ScopgardDB();

// ─────────────────────────────────────────────────────────────────────────
// IndexedDB availability check.
// Private browsing modes (notably older Safari) and some locked-down
// enterprise browser policies disable IndexedDB entirely. Every persistence
// call should go through this guard rather than assuming Dexie "just works."
// ─────────────────────────────────────────────────────────────────────────
let _availabilityCache: boolean | null = null;

export async function isIndexedDBAvailable(): Promise<boolean> {
  if (_availabilityCache !== null) return _availabilityCache;
  try {
    if (typeof indexedDB === 'undefined') {
      _availabilityCache = false;
      return false;
    }
    // Dexie's .open() will throw in environments where IndexedDB exists
    // but is non-functional (e.g. some private-browsing modes).
    await db.open();
    _availabilityCache = true;
    return true;
  } catch {
    _availabilityCache = false;
    return false;
  }
}
