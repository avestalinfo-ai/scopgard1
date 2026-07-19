import { getSupabase, isCloudConfigured } from './client';
import type { Employee, TeamRecord, LeaveRequest, Certification, DigitalSignOff, Designation } from '../../types';

// ─── HR MODULE CLOUD SYNC (Phase 1) ────────────────────────────────────────────
// The store (src/store/index.ts) remains the single source of truth for the
// UI and keeps working fully offline. These helpers are called *in addition*
// to local store updates whenever isCloudConfigured() is true, so the
// Postgres tables in supabase/schema.sql stay in sync. Every function is a
// no-op in demo mode.
//
// Every mutating function returns an HrResult instead of swallowing failures
// via a bare `void someCall(...)` — a rejected write (RLS denial, FK
// violation, network drop, etc.) needs to be visible to the caller so the
// store can surface it in the UI rather than silently drifting from local
// state. Pull functions keep their existing `T[] | null` shape (null = "use
// local/demo data instead", not a hard error) but are now defensively
// try/catch'd too, since a thrown network error would otherwise crash
// bootstrapPersistence()/hydrateHRFromCloud().

export type HrResult = { ok: boolean; error?: string };

function errorMessage(err: unknown): string {
  if (err && typeof err === 'object' && 'message' in err && typeof (err as any).message === 'string') {
    return (err as any).message;
  }
  return err instanceof Error ? err.message : 'Unknown error contacting the server.';
}

export async function pullEmployees(): Promise<Employee[] | null> {
  if (!isCloudConfigured()) return null;
  try {
    const client = getSupabase()!;
    const { data, error } = await client.from('employees').select('*').order('created_at');
    if (error || !data) return null;
    return data.map((row: any) => ({
      id: row.id, userId: row.user_id ?? undefined, name: row.name, email: row.email,
      phone: row.phone ?? '', jobTitle: row.job_title ?? '', department: row.department ?? '',
      roleId: row.role_id, supervisorId: row.supervisor_id ?? undefined,
      employmentType: row.employment_type, status: row.status, hireDate: row.hire_date,
      siteLocation: row.site_location ?? '', avatar: row.avatar ?? '', createdAt: row.created_at,
    }));
  } catch {
    return null;
  }
}

export async function pullTeams(): Promise<TeamRecord[] | null> {
  if (!isCloudConfigured()) return null;
  try {
    const client = getSupabase()!;
    const { data, error } = await client.from('teams').select('*').order('created_at');
    if (error || !data) return null;
    return data.map((row: any) => ({
      id: row.id, name: row.name, disciplineArea: row.discipline_area,
      supervisorId: row.supervisor_id, memberIds: row.member_ids ?? [],
      projectMeta: row.project_meta ?? undefined, createdAt: row.created_at,
    }));
  } catch {
    return null;
  }
}

export async function pullLeaveRequests(): Promise<LeaveRequest[] | null> {
  if (!isCloudConfigured()) return null;
  try {
    const client = getSupabase()!;
    const { data, error } = await client.from('leave_requests').select('*').order('requested_at', { ascending: false });
    if (error || !data) return null;
    return data.map((row: any) => ({
      id: row.id, employeeId: row.employee_id, leaveType: row.leave_type,
      startDate: row.start_date, endDate: row.end_date, daysRequested: row.days_requested,
      reason: row.reason ?? '', status: row.status, requestedAt: row.requested_at,
      decidedBy: row.decided_by ?? undefined, decidedAt: row.decided_at ?? undefined,
      decisionNotes: row.decision_notes ?? undefined,
    }));
  } catch {
    return null;
  }
}

export async function pullCertifications(): Promise<Certification[] | null> {
  if (!isCloudConfigured()) return null;
  try {
    const client = getSupabase()!;
    const { data, error } = await client.from('certifications').select('*').order('expiry_date');
    if (error || !data) return null;
    return data.map((row: any) => ({
      id: row.id, employeeId: row.employee_id ?? null, name: row.name, category: row.category,
      issuingBody: row.issuing_body ?? '', certificateNumber: row.certificate_number ?? '',
      issueDate: row.issue_date ?? '', expiryDate: row.expiry_date ?? null,
      fileUrl: row.file_url ?? undefined, status: row.status,
      requiredForRoles: row.required_for_roles ?? [],
    }));
  } catch {
    return null;
  }
}

export async function pullSignOffs(): Promise<DigitalSignOff[] | null> {
  if (!isCloudConfigured()) return null;
  try {
    const client = getSupabase()!;
    const { data, error } = await client.from('sign_offs').select('*').order('created_at', { ascending: false });
    if (error || !data) return null;
    return data.map((row: any) => ({
      id: row.id, type: row.type, referenceId: row.reference_id ?? undefined,
      title: row.title, description: row.description ?? '',
      signedByEmployeeId: row.signed_by_employee_id, signedByName: row.signed_by_name ?? '',
      signedByRole: row.signed_by_role, signatureHash: row.signature_hash,
      countersignedByEmployeeId: row.countersigned_by_employee_id ?? undefined,
      countersignedAt: row.countersigned_at ?? undefined, status: row.status,
      createdAt: row.created_at,
    }));
  } catch {
    return null;
  }
}

export async function pullDesignations(): Promise<Designation[] | null> {
  if (!isCloudConfigured()) return null;
  try {
    const client = getSupabase()!;
    const { data, error } = await client.from('designations').select('*').order('created_at');
    if (error || !data) return null;
    return data.map((row: any) => ({
      id: row.id, title: row.title, department: row.department ?? undefined,
      level: row.level ?? undefined, description: row.description ?? undefined,
      status: row.status, createdBy: row.created_by, createdAt: row.created_at,
      approvedBy: row.approved_by ?? undefined, approvedAt: row.approved_at ?? undefined,
      rejectionReason: row.rejection_reason ?? undefined,
    }));
  } catch {
    return null;
  }
}

export async function upsertDesignation(d: Designation): Promise<HrResult> {
  if (!isCloudConfigured()) return { ok: true };
  try {
    const client = getSupabase()!;
    const { error } = await client.from('designations').upsert({
      id: d.id, title: d.title, department: d.department ?? null, level: d.level ?? null,
      description: d.description ?? null, status: d.status, created_by: d.createdBy,
      approved_by: d.approvedBy ?? null, approved_at: d.approvedAt ?? null,
      rejection_reason: d.rejectionReason ?? null,
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: errorMessage(err) };
  }
}

export async function deleteDesignationCloud(id: string): Promise<HrResult> {
  if (!isCloudConfigured()) return { ok: true };
  try {
    const client = getSupabase()!;
    const { error } = await client.from('designations').delete().eq('id', id);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: errorMessage(err) };
  }
}

export async function upsertEmployee(e: Employee): Promise<HrResult> {
  if (!isCloudConfigured()) return { ok: true };
  try {
    const client = getSupabase()!;
    const { error } = await client.from('employees').upsert({
      id: e.id, user_id: e.userId ?? null, name: e.name, email: e.email, phone: e.phone,
      job_title: e.jobTitle, department: e.department, role_id: e.roleId,
      supervisor_id: e.supervisorId ?? null, employment_type: e.employmentType,
      status: e.status, hire_date: e.hireDate, site_location: e.siteLocation, avatar: e.avatar,
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: errorMessage(err) };
  }
}

export async function deleteEmployeeCloud(id: string): Promise<HrResult> {
  if (!isCloudConfigured()) return { ok: true };
  try {
    const client = getSupabase()!;
    const { error } = await client.from('employees').delete().eq('id', id);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: errorMessage(err) };
  }
}

export async function upsertTeam(t: TeamRecord): Promise<HrResult> {
  if (!isCloudConfigured()) return { ok: true };
  try {
    const client = getSupabase()!;
    const { error } = await client.from('teams').upsert({
      id: t.id, name: t.name, discipline_area: t.disciplineArea,
      supervisor_id: t.supervisorId, member_ids: t.memberIds, project_meta: t.projectMeta ?? null,
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: errorMessage(err) };
  }
}

export async function upsertLeaveRequest(l: LeaveRequest): Promise<HrResult> {
  if (!isCloudConfigured()) return { ok: true };
  try {
    const client = getSupabase()!;
    const { error } = await client.from('leave_requests').upsert({
      id: l.id, employee_id: l.employeeId, leave_type: l.leaveType, start_date: l.startDate,
      end_date: l.endDate, days_requested: l.daysRequested, reason: l.reason, status: l.status,
      decided_by: l.decidedBy ?? null, decided_at: l.decidedAt ?? null, decision_notes: l.decisionNotes ?? null,
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: errorMessage(err) };
  }
}

export async function upsertCertification(c: Certification): Promise<HrResult> {
  if (!isCloudConfigured()) return { ok: true };
  try {
    const client = getSupabase()!;
    const { error } = await client.from('certifications').upsert({
      id: c.id, employee_id: c.employeeId, name: c.name, category: c.category,
      issuing_body: c.issuingBody, certificate_number: c.certificateNumber,
      issue_date: c.issueDate || null, expiry_date: c.expiryDate,
      file_url: c.fileUrl ?? null, status: c.status,
      required_for_roles: c.requiredForRoles ?? [],
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: errorMessage(err) };
  }
}

export async function insertSignOff(s: DigitalSignOff): Promise<HrResult> {
  if (!isCloudConfigured()) return { ok: true };
  try {
    const client = getSupabase()!;
    const { error } = await client.from('sign_offs').insert({
      id: s.id, type: s.type, reference_id: s.referenceId ?? null, title: s.title,
      description: s.description, signed_by_employee_id: s.signedByEmployeeId,
      signed_by_name: s.signedByName, signed_by_role: s.signedByRole,
      signature_hash: s.signatureHash, status: s.status,
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: errorMessage(err) };
  }
}

export async function countersignSignOffCloud(id: string, employeeId: string): Promise<HrResult> {
  if (!isCloudConfigured()) return { ok: true };
  try {
    const client = getSupabase()!;
    const { error } = await client.from('sign_offs').update({
      countersigned_by_employee_id: employeeId,
      countersigned_at: new Date().toISOString(),
      status: 'countersigned',
    }).eq('id', id);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: errorMessage(err) };
  }
}
