// ─── PROJECT-WIDE NOTIFICATIONS ──────────────────────────────────────────────
// Generates AppNotification rows straight out of the current project's data —
// not just HR/certification alerts. This is what makes the bell useful to an
// estimator day-to-day: a critical scaffold compliance flag, a scenario
// quietly excluded from the Grand Total, or a priced item with no rate all
// surface here automatically, recomputed live as the project changes.
//
// IDs are deterministic (derived from stable entity ids + a short discriminator)
// so the store can preserve `readAt` across recomputes — see mergeNotifications
// in store/index.ts.

import type { AppNotification, ProjectData } from '../types';
import { runScaffoldScenario } from './scaffoldEngine';
import { buildDefaultScaffoldCatalog } from '../data/scaffoldDefaults';

const CATALOG = buildDefaultScaffoldCatalog();
const NOOP_MARKUP = { overheadPercent: 0, profitPercent: 0, contingencyPercent: 0, vatPercent: 0, vatEnabled: false };

export function computeProjectNotifications(project: ProjectData): AppNotification[] {
  const out: AppNotification[] = [];
  const now = new Date().toISOString();
  const push = (id: string, title: string, body: string, severity: AppNotification['severity']) => {
    out.push({ id: `proj-${id}`, userId: 'project', title, body, severity, readAt: null, createdAt: now });
  };

  // ── Scaffolding compliance ────────────────────────────────────────────────
  (project.scaffoldScenarios ?? []).forEach(sc => {
    const result = runScaffoldScenario(sc, CATALOG, NOOP_MARKUP);
    const criticals = result.compliance.filter(c => c.level === 'critical');
    const warnings = result.compliance.filter(c => c.level === 'warning');
    if (criticals.length) {
      push(`sf-crit-${sc.id}`, `Scaffold compliance: ${sc.name}`,
        `${criticals.length} critical flag(s) — ${criticals[0].message}`, 'critical');
    } else if (warnings.length) {
      push(`sf-warn-${sc.id}`, `Scaffold compliance: ${sc.name}`,
        `${warnings.length} warning(s) — ${warnings[0].message}`, 'warning');
    }
    if (!sc.included) {
      push(`sf-excl-${sc.id}`, `Scenario excluded: ${sc.name}`,
        `This scaffold scenario is currently excluded from the project Grand Total.`, 'info');
    }
  });

  // ── Data-quality checks ───────────────────────────────────────────────────
  const zeroAreaPainting = project.paintingItems.filter(p => p.surfaceArea <= 0);
  if (zeroAreaPainting.length) {
    push('pt-zero-area', 'Painting items with zero area',
      `${zeroAreaPainting.length} painting item(s) have a surface area of 0 and will cost nothing.`, 'warning');
  }
  const zeroAreaInsulation = project.insulationItems.filter(p => p.surfaceArea <= 0);
  if (zeroAreaInsulation.length) {
    push('in-zero-area', 'Insulation items with zero area',
      `${zeroAreaInsulation.length} insulation item(s) have a surface area of 0 and will cost nothing.`, 'warning');
  }
  const zeroRateAdditional = project.additionalScopes
    .filter(s => s.included)
    .flatMap(s => s.items.filter(it => it.unitRate <= 0 && it.quantity > 0));
  if (zeroRateAdditional.length) {
    push('ad-zero-rate', 'Additional scope items with no rate',
      `${zeroRateAdditional.length} included additional-scope item(s) have a quantity but a $0 rate.`, 'warning');
  }

  // ── Project setup completeness ────────────────────────────────────────────
  if (project.meta.status !== 'draft' && (!project.meta.clientName || !project.meta.projectNumber)) {
    push('setup-incomplete', 'Project setup incomplete',
      'Client name and/or project number is missing on a non-draft project.', 'info');
  }

  return out;
}
