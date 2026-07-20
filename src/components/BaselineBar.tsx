import React, { useEffect, useState } from 'react';
import { useStore } from '../store';
import { Button, Modal, Badge } from './shared/UI';
import { isCloudConfigured } from '../lib/supabase/client';
import {
  getActiveBaseline, createInitialBaseline, createRebaseline,
  buildManpowerSnapshotFromEstimate,
} from '../lib/supabase/baselineService';
import type { CostBaseline, BaselineManpowerLine } from '../types';
import type { ResourceTeam, TeamMember, ScopeItem } from '../types';

interface BaselineBarProps {
  projectId: string;
  resourceTeams: ResourceTeam[];
  teamMembers: TeamMember[];
  scopes: ScopeItem[];
  /** Called with the locked baseline total whenever it loads/changes, so the
   *  caller (ProgressTab) can use it as BAC instead of the live estimate total. */
  onBaselineLoaded: (baseline: CostBaseline | null) => void;
}

function fmtNaira(n: number) {
  return n.toLocaleString('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 });
}

export const BaselineBar: React.FC<BaselineBarProps> = ({
  projectId, resourceTeams, teamMembers, scopes, onBaselineLoaded,
}) => {
  const [baseline, setBaseline] = useState<CostBaseline | null>(null);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingManpower, setPendingManpower] = useState<BaselineManpowerLine[]>([]);
  const logAuditEvent = useStore(s => s.logAuditEvent);

  const cloud = isCloudConfigured();

  async function refetch() {
    if (!cloud) { setLoading(false); return; }
    setLoading(true);
    const b = await getActiveBaseline(projectId);
    setBaseline(b);
    onBaselineLoaded(b);
    setLoading(false);
  }

  useEffect(() => { refetch(); /* eslint-disable-next-line */ }, [projectId, cloud]);

  function openModal() {
    setError(null);
    setReason('');
    setPendingManpower(buildManpowerSnapshotFromEstimate(resourceTeams, teamMembers, scopes));
    setModalOpen(true);
  }

  async function handleConfirm() {
    setSubmitting(true);
    setError(null);
    const result = baseline
      ? await createRebaseline(projectId, reason, pendingManpower)
      : await createInitialBaseline(projectId, pendingManpower, reason || undefined);
    setSubmitting(false);

    if (!result.ok) {
      setError(result.error ?? 'Failed to save baseline');
      return;
    }
    logAuditEvent({
      action: 'baseline_change', entityType: baseline ? 'rebaseline' : 'baseline', entityId: projectId,
      entityLabel: reason || (baseline ? 'Re-baseline' : 'Initial baseline'), module: 'progress',
      newValue: { totalCost: newTotal, reason },
    });
    setModalOpen(false);
    await refetch();
  }

  if (!cloud) return null; // baselines are a cloud-only feature — no-op in local/demo mode

  const newTotal = pendingManpower.reduce((s, m) => s + m.totalCost, 0);
  const canSubmit = !submitting && pendingManpower.length > 0 && (!baseline || reason.trim().length > 0);

  return (
    <div className="flex items-center gap-3 p-3 rounded-xl border border-gray-100 bg-white">
      {loading ? (
        <span className="text-xs text-gray-400">Checking baseline…</span>
      ) : baseline ? (
        <>
          <Badge color={baseline.baselineType === 'rebaseline' ? 'amber' : 'green'}>
            Baseline v{baseline.baselineVersion}
          </Badge>
          <span className="text-xs text-gray-500">
            BAC locked at {fmtNaira(baseline.totalBaselineCost)}
          </span>
          <div className="flex-1" />
          <Button size="xs" variant="secondary" onClick={openModal}>Re-baseline</Button>
        </>
      ) : (
        <>
          <Badge color="gray">No baseline</Badge>
          <span className="text-xs text-gray-500">EVM is using the live estimate total until a baseline is set.</span>
          <div className="flex-1" />
          <Button size="xs" variant="primary" onClick={openModal}>Set Baseline</Button>
        </>
      )}

      <Modal
        open={modalOpen}
        onClose={() => !submitting && setModalOpen(false)}
        title={baseline ? `Re-baseline (→ v${baseline.baselineVersion + 1})` : 'Set the initial baseline'}
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setModalOpen(false)} disabled={submitting}>Cancel</Button>
            <Button size="sm" variant="primary" onClick={handleConfirm} loading={submitting} disabled={!canSubmit}>
              {baseline ? `Create v${baseline.baselineVersion + 1}` : 'Create v1'}
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <p className="text-xs text-gray-500">
            {baseline
              ? 'This locks a new Budget At Completion from the current resourcing/estimate. The old baseline is kept for history — nothing is deleted.'
              : 'This locks in the current resourcing/estimate as the Budget At Completion (BAC) for EVM tracking.'}
          </p>
          <div className="rounded-lg bg-gray-50 p-3 text-xs text-gray-700 flex justify-between">
            <span>{pendingManpower.length} manpower line(s) from current estimate</span>
            <span className="font-semibold">{fmtNaira(newTotal)}</span>
          </div>
          {pendingManpower.length === 0 && (
            <p className="text-xs text-amber-600">
              No resource teams/members found on this project's Resources tab — add manpower there first.
            </p>
          )}
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Reason {baseline ? <span className="text-red-500">*</span> : '(optional)'}
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              placeholder="e.g. Client approved VO-003 — added 2 tanks to insulation scope"
              className="w-full text-xs rounded-lg border border-gray-200 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-navy-200"
              disabled={submitting}
            />
          </div>
          {error && <p className="text-xs text-red-600">{error}</p>}
        </div>
      </Modal>
    </div>
  );
};
