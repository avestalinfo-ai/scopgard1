// ─────────────────────────────────────────────────────────────────────────
// Company-wide template library (reusable Painting Systems & Insulation
// Specs), independent of any single project.
//
// Note: PaintingSystem and InsulationSpec already carry an `isTemplate`
// flag in the type model — this service is what actually gives that flag
// somewhere durable to live, and a way to browse/import across projects.
// ─────────────────────────────────────────────────────────────────────────
import { db, isIndexedDBAvailable } from '../db/schema';
import type { TemplateRecord } from '../db/schema';
import type { PaintingSystem, InsulationSpec } from '../../types';

function uid() {
  return crypto.randomUUID();
}

export async function listTemplates(kind?: TemplateRecord['kind']): Promise<TemplateRecord[]> {
  if (!(await isIndexedDBAvailable())) return [];
  const all = kind ? await db.templates.where('kind').equals(kind).toArray() : await db.templates.toArray();
  return all.sort((a, b) => a.name.localeCompare(b.name));
}

/** Save the current in-project system/spec as a reusable template.
 *  Strips project-specific ids so it imports cleanly into any project later. */
export async function saveAsTemplate(
  kind: TemplateRecord['kind'],
  source: PaintingSystem | InsulationSpec
): Promise<TemplateRecord> {
  if (!(await isIndexedDBAvailable())) throw new Error('IndexedDB unavailable');
  const now = new Date().toISOString();
  const record: TemplateRecord = {
    id: uid(),
    kind,
    name: source.name,
    createdAt: now,
    updatedAt: now,
    data: { ...source, id: uid(), isTemplate: true },
  };
  await db.templates.put(record);
  return record;
}

export async function deleteTemplate(id: string): Promise<void> {
  if (!(await isIndexedDBAvailable())) return;
  await db.templates.delete(id);
}

export async function renameTemplate(id: string, name: string): Promise<void> {
  if (!(await isIndexedDBAvailable())) return;
  const existing = await db.templates.get(id);
  if (!existing) return;
  await db.templates.put({ ...existing, name, updatedAt: new Date().toISOString(), data: { ...existing.data, name } });
}

/** Returns a fresh-id'd copy ready to drop into a project's paintingSystems
 *  or insulationSpecs array — never mutate the stored template itself. */
export function instantiateTemplate(record: TemplateRecord): PaintingSystem | InsulationSpec {
  return { ...record.data, id: uid() };
}
