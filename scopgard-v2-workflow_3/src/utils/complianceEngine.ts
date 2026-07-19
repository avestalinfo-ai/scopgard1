import type { Certification, Employee, AppNotification, CertificationStatus } from '../types';

export interface ComplianceRow {
  employee: Employee;
  requiredCertName: string;
  category: Certification['category'];
  heldCertification: Certification | null;
  isCompliant: boolean;
}

/**
 * Single source of truth for turning an expiry date into a status, computed
 * live at render/read time. Mirrors the Postgres `refresh_certification_statuses()`
 * function (60-day "expiring soon" window) so the client never disagrees with
 * the server about the same certification's state, and never trusts a
 * `status` column that may be stale until the next cron refresh.
 */
export function deriveCertificationStatus(expiryDate: string | null | undefined): CertificationStatus {
  if (!expiryDate) return 'valid';
  const days = (new Date(expiryDate).getTime() - Date.now()) / 86400000;
  if (days < 0) return 'expired';
  if (days < 60) return 'expiring_soon';
  return 'valid';
}

/** Requirement-template rows are certifications with employeeId === null. */
export function getRequirementTemplates(certifications: Certification[]): Certification[] {
  return certifications.filter(c => c.employeeId === null);
}

/** Every (employee, required cert) pair, with whether they currently hold a valid instance. */
export function computeComplianceRows(employees: Employee[], certifications: Certification[]): ComplianceRow[] {
  const templates = getRequirementTemplates(certifications);
  const instances = certifications.filter(c => c.employeeId !== null);
  const rows: ComplianceRow[] = [];

  for (const employee of employees) {
    const applicable = templates.filter(t => t.requiredForRoles?.includes(employee.roleId));
    for (const t of applicable) {
      const held = instances
        .filter(c => c.employeeId === employee.id && c.name === t.name)
        .sort((a, b) => (b.expiryDate ?? '9999-99-99').localeCompare(a.expiryDate ?? '9999-99-99'))[0] ?? null;
      rows.push({
        employee,
        requiredCertName: t.name,
        category: t.category,
        heldCertification: held,
        // Derived live from expiryDate rather than trusting held.status, which
        // is only refreshed server-side once a day (see refresh_certification_statuses()).
        // Without this, the compliance %, the SkillsCertifications badge, and the
        // at-risk list (which already computes live via daysLeft) could disagree
        // about whether the very same certification is current.
        isCompliant: held !== null && deriveCertificationStatus(held.expiryDate) === 'valid',
      });
    }
  }
  return rows;
}

export function computeOrgCompliancePercent(rows: ComplianceRow[]): number {
  if (rows.length === 0) return 100;
  const compliant = rows.filter(r => r.isCompliant).length;
  return Math.round((compliant / rows.length) * 100);
}

export function groupComplianceBy<K extends string>(
  rows: ComplianceRow[],
  keyFn: (r: ComplianceRow) => K,
): Record<K, { total: number; compliant: number; percent: number }> {
  const out = {} as Record<K, { total: number; compliant: number; percent: number }>;
  for (const row of rows) {
    const key = keyFn(row);
    if (!out[key]) out[key] = { total: 0, compliant: 0, percent: 0 };
    out[key].total += 1;
    if (row.isCompliant) out[key].compliant += 1;
  }
  for (const key of Object.keys(out) as K[]) {
    out[key].percent = out[key].total ? Math.round((out[key].compliant / out[key].total) * 100) : 100;
  }
  return out;
}

/** Certifications (actual instances, not templates) expiring within N days, most urgent first. */
export function getAtRiskCertifications(certifications: Certification[], withinDays = 30): (Certification & { daysLeft: number })[] {
  const today = Date.now();
  return certifications
    .filter(c => c.employeeId !== null && c.expiryDate)
    .map(c => ({ ...c, daysLeft: Math.round((new Date(c.expiryDate as string).getTime() - today) / 86400000) }))
    .filter(c => c.daysLeft <= withinDays)
    .sort((a, b) => a.daysLeft - b.daysLeft);
}

// ─── DEMO-MODE NOTIFICATIONS ────────────────────────────────────────────────
// In local/demo mode there's no Edge Function running against a real
// database, so this reproduces the same 90/60/30/7-day threshold logic
// client-side, scoped to the current user, purely so the notification bell
// has something real to show during a demo/offline session. It is
// recomputed on each load rather than persisted — cloud mode is the source
// of truth for real notification history.
const THRESHOLDS = [90, 60, 30, 7];

export function computeDemoNotifications(
  employees: Employee[],
  certifications: Certification[],
  currentUserEmployeeId: string | undefined,
): AppNotification[] {
  if (!currentUserEmployeeId) return [];
  const atRisk = getAtRiskCertifications(certifications, 90)
    .filter(c => c.employeeId === currentUserEmployeeId);

  return atRisk.map(c => {
    const threshold = THRESHOLDS.find(t => c.daysLeft <= t) ?? 90;
    const severity = c.daysLeft <= 7 ? 'critical' : c.daysLeft <= 30 ? 'warning' : 'info';
    return {
      id: `demo-${c.id}-${threshold}`,
      userId: currentUserEmployeeId,
      title: `Certification expiring: ${c.name}`,
      body: `Your "${c.name}" certification expires in ${c.daysLeft} day(s) (${c.expiryDate}).`,
      severity: severity as AppNotification['severity'],
      readAt: null,
      createdAt: new Date().toISOString(),
    };
  });
}
