import { getSupabase, isCloudConfigured } from './client';
import type {
  ResourceTeam, TeamMember, ScopeItem,
  CostBaseline, BaselineHistoryEntry, BaselineManpowerLine, ProjectEvmSnapshot,
} from '../../types';

// ─── BASELINE + EVM CLOUD SYNC ─────────────────────────────────────────────────
// Same shape/conventions as hrService.ts: HrResult for mutations, T | null for
// reads (null = "not available / demo mode", not a hard error), everything
// try/catch'd and a no-op when isCloudConfigured() is false.
//
// This is what closes the gap in evmEngine.ts / ProgressTab.tsx: BAC there is
// currently read live from `totals.grandTotal` (the editable estimate), which
// means editing the estimate after work has started silently moves the
// goalposts on CPI/SPI. Once a project has a baseline, ProgressTab should use
// getActiveBaseline(projectId)?.totalBaselineCost as BAC instead.

export type HrResult = { ok: boolean; error?: string };

function errorMessage(err: unknown): string {
  if (err && typeof err === 'object' && 'message' in err && typeof (err as any).message === 'string') {
    return (err as any).message;
  }
  return err instanceof Error ? err.message : 'Unknown error contacting the server.';
}

/**
 * Builds the manpower snapshot the baseline RPCs expect, from the project's
 * live ResourceTeam / TeamMember state. Team output (m²/day) is derived from
 * whichever scope(s) the team is linked to via `scopeIds`; if a team is
 * linked to more than one scope, the highest estimatedDailyProductionRate
 * among them is used (team output is a team-level figure, not per-scope).
 */
export function buildManpowerSnapshotFromEstimate(
  teams: ResourceTeam[],
  members: TeamMember[],
  scopes: ScopeItem[]
): BaselineManpowerLine[] {
  const scopeById = new Map(scopes.map((s) => [s.id, s]));

  return members.map((m) => {
    const team = teams.find((t) => t.id === m.teamId);
    const linkedScopeIds = team?.scopeIds?.length ? team.scopeIds : team?.scopeId ? [team.scopeId] : [];
    const outputRate = linkedScopeIds
      .map((id) => scopeById.get(id)?.estimatedDailyProductionRate ?? 0)
      .reduce((max, r) => Math.max(max, r), 0);

    return {
      employeeId: null, // TeamMember isn't linked to a specific Employee record — see note below
      designation: m.role || m.trade || 'Unspecified role',
      dailyRate: m.dailyRate,
      teamOutputM2: outputRate,
      numberOfWorkers: m.count,
      totalCost: m.dailyRate * m.count * m.durationDays,
      notes: team ? `Team: ${team.name}` : null,
    };
  });
}
// NOTE: TeamMember (estimation resourcing) and Employee (HR directory) are
// separate models in this codebase — a TeamMember row doesn't carry an
// employeeId today. If you want baseline manpower lines linked to real HR
// records (e.g. for the Employee Directory to show "currently baselined
// on Project X"), add an optional `employeeId` field to TeamMember and
// thread it through here.

export async function createInitialBaseline(
  projectId: string,
  manpower: BaselineManpowerLine[],
  reason?: string
): Promise<HrResult & { baselineId?: string }> {
  if (!isCloudConfigured()) return { ok: false, error: 'Baselines require cloud mode.' };
  try {
    const client = getSupabase()!;
    const { data, error } = await client.rpc('create_initial_baseline', {
      p_project_id: projectId,
      p_manpower: manpower.map(toRpcRow),
      p_reason: reason ?? null,
      p_snapshot_source: { manpower_source: 'estimation' },
    });
    if (error) return { ok: false, error: errorMessage(error) };
    return { ok: true, baselineId: data as string };
  } catch (err) {
    return { ok: false, error: errorMessage(err) };
  }
}

export async function createRebaseline(
  projectId: string,
  reason: string,
  manpower: BaselineManpowerLine[]
): Promise<HrResult & { baselineId?: string }> {
  if (!isCloudConfigured()) return { ok: false, error: 'Baselines require cloud mode.' };
  if (!reason.trim()) return { ok: false, error: 'A reason is required to re-baseline.' };
  try {
    const client = getSupabase()!;
    const { data, error } = await client.rpc('create_rebaseline', {
      p_project_id: projectId,
      p_reason: reason.trim(),
      p_manpower: manpower.map(toRpcRow),
      p_snapshot_source: { manpower_source: 'estimation' },
    });
    if (error) return { ok: false, error: errorMessage(error) };
    return { ok: true, baselineId: data as string };
  } catch (err) {
    return { ok: false, error: errorMessage(err) };
  }
}

export async function getActiveBaseline(projectId: string): Promise<CostBaseline | null> {
  if (!isCloudConfigured()) return null;
  try {
    const client = getSupabase()!;
    const { data, error } = await client.rpc('get_active_baseline', { p_project_id: projectId });
    if (error || !data) return null;
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) return null;
    return {
      baselineId: row.baseline_id,
      baselineVersion: row.baseline_version,
      baselineType: row.baseline_type,
      reason: row.reason,
      totalBaselineCost: Number(row.total_baseline_cost),
      createdAt: row.created_at,
      manpower: (row.manpower ?? []).map((m: any) => ({
        employeeId: m.employee_id,
        designation: m.designation,
        dailyRate: Number(m.baseline_daily_rate),
        teamOutputM2: Number(m.baseline_team_output_m2),
        numberOfWorkers: Number(m.baseline_number_of_workers),
        totalCost: Number(m.baseline_total_cost),
        notes: m.notes,
      })),
    };
  } catch {
    return null;
  }
}

export async function getBaselineHistory(projectId: string): Promise<BaselineHistoryEntry[] | null> {
  if (!isCloudConfigured()) return null;
  try {
    const client = getSupabase()!;
    const { data, error } = await client.rpc('get_baseline_history', { p_project_id: projectId });
    if (error || !data) return null;
    return (data as any[]).map((r) => ({
      baselineId: r.baseline_id,
      baselineVersion: r.baseline_version,
      baselineType: r.baseline_type,
      reason: r.reason,
      totalBaselineCost: Number(r.total_baseline_cost),
      manpowerLineCount: Number(r.manpower_line_count),
      isActive: r.is_active,
      createdAt: r.created_at,
      createdByName: r.created_by_name,
    }));
  } catch {
    return null;
  }
}

export async function logProjectProgress(
  projectId: string,
  percentComplete: number,
  actualCostToDate: number,
  entryDate?: string,
  notes?: string
): Promise<HrResult> {
  if (!isCloudConfigured()) return { ok: false, error: 'Progress logging requires cloud mode.' };
  try {
    const client = getSupabase()!;
    const { error } = await client.rpc('log_project_progress', {
      p_project_id: projectId,
      p_percent_complete: percentComplete,
      p_actual_cost_to_date: actualCostToDate,
      p_entry_date: entryDate ?? new Date().toISOString().slice(0, 10),
      p_notes: notes ?? null,
    });
    if (error) return { ok: false, error: errorMessage(error) };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: errorMessage(err) };
  }
}

export async function getProjectEvm(projectId: string, asOfDate?: string): Promise<ProjectEvmSnapshot | null> {
  if (!isCloudConfigured()) return null;
  try {
    const client = getSupabase()!;
    const { data, error } = await client.rpc('get_project_evm', {
      p_project_id: projectId,
      p_as_of_date: asOfDate ?? new Date().toISOString().slice(0, 10),
    });
    if (error || !data) return null;
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) return null;
    return {
      baselineId: row.baseline_id,
      baselineVersion: row.baseline_version,
      asOfDate: row.as_of_date,
      bac: Number(row.bac),
      pv: row.pv === null ? null : Number(row.pv),
      ev: Number(row.ev),
      ac: Number(row.ac),
      cv: Number(row.cv),
      sv: row.sv === null ? null : Number(row.sv),
      cpi: row.cpi === null ? null : Number(row.cpi),
      spi: row.spi === null ? null : Number(row.spi),
      eac: Number(row.eac),
      percentComplete: Number(row.percent_complete),
      lastProgressDate: row.last_progress_date,
    };
  } catch {
    return null;
  }
}

function toRpcRow(m: BaselineManpowerLine) {
  return {
    employee_id: m.employeeId,
    designation: m.designation,
    baseline_daily_rate: m.dailyRate,
    baseline_team_output_m2: m.teamOutputM2,
    baseline_number_of_workers: m.numberOfWorkers,
    baseline_total_cost: m.totalCost,
    notes: m.notes ?? null,
  };
}
