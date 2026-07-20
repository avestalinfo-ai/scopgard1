// ─────────────────────────────────────────────────────────────────────────
// .scopgard export/import.
//
// An .scopgard file is just JSON with a recognizable extension and an
// envelope (format/version/exportedAt) around the real ProjectData, so we
// can validate structure and evolve the format later without breaking
// old exports.
// ─────────────────────────────────────────────────────────────────────────
import { z } from 'zod';
import type { ProjectData } from '../../types';

const SCOPGARD_FORMAT = 'scopgard-project';
const LEGACY_ESTCOPE_FORMAT = 'estcope-project'; // pre-rebrand exports — still accepted on import
const SCOPGARD_FORMAT_VERSION = 1;

interface ScopgardFile {
  format: typeof SCOPGARD_FORMAT;
  formatVersion: number;
  exportedAt: string;
  appVersion: string;
  project: ProjectData;
}

// Deliberately loose/structural rather than exhaustively matching every
// field in ProjectData — the goal is to catch "this isn't an Scopgard file"
// and "this is missing something calculations.ts will crash on," not to
// duplicate the full type system in a second schema that drifts over time.
const projectDataShape = z.object({
  meta: z.object({
    id: z.string(),
    name: z.string(),
    clientName: z.string(),
    projectNumber: z.string(),
    status: z.enum(['draft', 'review', 'approved', 'submitted', 'won', 'lost']),
  }).passthrough(),
  setup: z.object({}).passthrough(),
  scopes: z.array(z.any()),
  paintingItems: z.array(z.any()),
  pipeItems: z.array(z.any()),
  paintingSystems: z.array(z.any()),
  insulationItems: z.array(z.any()),
  insulationSpecs: z.array(z.any()),
  resourceTeams: z.array(z.any()),
  teamMembers: z.array(z.any()),
  equipment: z.array(z.any()),
  consumables: z.array(z.any()),
  additionalScopes: z.array(z.any()),
  scaffoldScenarios: z.array(z.any()).optional(),
}).passthrough();

const scopgardFileSchema = z.object({
  format: z.union([z.literal(SCOPGARD_FORMAT), z.literal(LEGACY_ESTCOPE_FORMAT)]),
  formatVersion: z.number(),
  exportedAt: z.string(),
  appVersion: z.string(),
  project: projectDataShape,
});

export class ImportValidationError extends Error {
  constructor(public issues: string[]) {
    super(`Invalid .scopgard file:\n${issues.join('\n')}`);
    this.name = 'ImportValidationError';
  }
}

/** Builds a clean, shareable filename: "AcmeCorp_MSP-Metering-Skid_2026-07-03.scopgard" */
function buildFilename(project: ProjectData): string {
  const safe = (s: string) => s.replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '');
  const date = new Date().toISOString().slice(0, 10);
  const parts = [safe(project.meta.clientName), safe(project.meta.name), date].filter(Boolean);
  return `${parts.join('_')}.scopgard`;
}

export function exportProject(project: ProjectData): void {
  const file: ScopgardFile = {
    format: SCOPGARD_FORMAT,
    formatVersion: SCOPGARD_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    appVersion: '1.0.0',
    project,
  };

  const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = buildFilename(project);
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * Parses and validates an uploaded .scopgard/.json file.
 * Throws ImportValidationError with human-readable issues on failure —
 * callers should catch and show these in the UI, never let a bad import
 * silently reach the store.
 */
export async function parseImportedFile(file: File): Promise<ProjectData> {
  const text = await file.text();

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ImportValidationError(['File is not valid JSON.']);
  }

  // Accept both the full .scopgard envelope AND a bare ProjectData object,
  // since a user might hand-export just the `project` field or receive a
  // file from an older/ad-hoc export path.
  const candidate =
    typeof raw === 'object' && raw !== null && 'format' in raw
      ? raw
      : { format: SCOPGARD_FORMAT, formatVersion: SCOPGARD_FORMAT_VERSION, exportedAt: '', appVersion: 'unknown', project: raw };

  const result = scopgardFileSchema.safeParse(candidate);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`);
    throw new ImportValidationError(issues);
  }

  if (result.data.formatVersion > SCOPGARD_FORMAT_VERSION) {
    throw new ImportValidationError([
      `This file was exported by a newer version of Scopgard (format v${result.data.formatVersion}). Update the app before importing.`,
    ]);
  }

  // Re-id on import to avoid silently colliding with an existing project.
  // zod's inferred type here is intentionally loose (see projectDataShape) —
  // cast through unknown since we've already validated the real shape we need.
  const project = result.data.project as unknown as ProjectData;
  return {
    ...project,
    scaffoldScenarios: project.scaffoldScenarios ?? [],
    meta: { ...project.meta, id: crypto.randomUUID(), updatedAt: new Date().toISOString() },
  };
}
