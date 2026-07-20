import React, { useMemo, useState } from 'react';
import { useStore } from '../../store';
import { Button, Badge, Card, EmptyState } from '../shared/UI';
import {
  computeComplianceRows, computeOrgCompliancePercent, groupComplianceBy, getAtRiskCertifications,
} from '../../utils/complianceEngine';
import type { CertificationCategory } from '../../types';

const CATEGORY_FILTERS: ('all' | CertificationCategory)[] = ['all', 'NACE', 'NDT', 'welding', 'rigging', 'ISO', 'HSE', 'other'];

function percentColor(pct: number): string {
  if (pct >= 90) return 'green';
  if (pct >= 70) return 'amber';
  return 'red';
}

export const ComplianceDashboard: React.FC = () => {
  const { employees, certifications, roles, company, can } = useStore();
  const [categoryFilter, setCategoryFilter] = useState<'all' | CertificationCategory>('all');
  const canView = can('viewHR') || can('manageHR') || can('manageCertifications') || can('manageRisk');

  const rows = useMemo(() => computeComplianceRows(employees, certifications), [employees, certifications]);
  const filteredRows = categoryFilter === 'all' ? rows : rows.filter(r => r.category === categoryFilter);

  const orgPercent = computeOrgCompliancePercent(filteredRows);
  const byDepartment = groupComplianceBy(filteredRows, r => r.employee.department || 'Unassigned');
  const byRole = groupComplianceBy(filteredRows, r => roles[r.employee.roleId]?.label ?? r.employee.roleId);
  const bySite = groupComplianceBy(filteredRows, r => r.employee.siteLocation || 'Unspecified');

  const atRisk = getAtRiskCertifications(certifications, 30);

  if (!canView) {
    return (
      <div className="p-4">
        <EmptyState title="Not available" description="Compliance data is visible to Risk Managers, Quality Inspectors, Field Supervisors, and Admins." />
      </div>
    );
  }

  return (
    <div className="p-4 space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex gap-1.5 flex-wrap">
          {CATEGORY_FILTERS.map(f => (
            <button key={f} onClick={() => setCategoryFilter(f)}
              className={`text-xs font-medium px-2.5 py-1 rounded-full border ${categoryFilter === f ? 'bg-navy-700 text-white border-navy-700' : 'bg-white text-gray-500 border-gray-200 hover:bg-gray-50'}`}>
              {f === 'all' ? 'All categories' : f}
            </button>
          ))}
        </div>
        <Button size="sm" variant="primary" onClick={async () => {
          const { generateComplianceReport } = await import('../../utils/complianceReportGenerator');
          generateComplianceReport(employees, certifications, roles, company);
        }}>
          Export Compliance Report (PDF)
        </Button>
      </div>

      {/* Org-wide compliance */}
      <Card className="border border-gray-100 bg-white">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-gray-400">Org-wide compliance</p>
            <p className={`text-3xl font-bold ${orgPercent >= 90 ? 'text-green-600' : orgPercent >= 70 ? 'text-amber-600' : 'text-red-600'}`}>{orgPercent}%</p>
          </div>
          <Badge color={percentColor(orgPercent)}>{filteredRows.filter(r => r.isCompliant).length} / {filteredRows.length} requirements met</Badge>
        </div>
      </Card>

      {/* Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <Card className="border border-gray-100 bg-white">
          <p className="text-xs font-semibold text-gray-600 mb-2">By Department</p>
          <div className="space-y-1.5">
            {Object.entries(byDepartment).map(([k, v]) => (
              <div key={k} className="flex items-center justify-between text-xs">
                <span className="text-gray-500 truncate">{k}</span>
                <Badge color={percentColor(v.percent)}>{v.percent}%</Badge>
              </div>
            ))}
            {Object.keys(byDepartment).length === 0 && <p className="text-xs text-gray-300">No data</p>}
          </div>
        </Card>
        <Card className="border border-gray-100 bg-white">
          <p className="text-xs font-semibold text-gray-600 mb-2">By Role</p>
          <div className="space-y-1.5">
            {Object.entries(byRole).map(([k, v]) => (
              <div key={k} className="flex items-center justify-between text-xs">
                <span className="text-gray-500 truncate">{k}</span>
                <Badge color={percentColor(v.percent)}>{v.percent}%</Badge>
              </div>
            ))}
            {Object.keys(byRole).length === 0 && <p className="text-xs text-gray-300">No data</p>}
          </div>
        </Card>
        <Card className="border border-gray-100 bg-white">
          <p className="text-xs font-semibold text-gray-600 mb-2">By Site</p>
          <div className="space-y-1.5">
            {Object.entries(bySite).map(([k, v]) => (
              <div key={k} className="flex items-center justify-between text-xs">
                <span className="text-gray-500 truncate">{k}</span>
                <Badge color={percentColor(v.percent)}>{v.percent}%</Badge>
              </div>
            ))}
            {Object.keys(bySite).length === 0 && <p className="text-xs text-gray-300">No data</p>}
          </div>
        </Card>
      </div>

      {/* At-risk list */}
      <div>
        <p className="text-sm font-semibold text-gray-700 mb-2">At Risk — expiring within 30 days</p>
        {atRisk.length === 0 ? (
          <p className="text-xs text-gray-300">Nothing expiring in the next 30 days.</p>
        ) : (
          <div className="space-y-1.5">
            {atRisk.map(c => {
              const emp = employees.find(e => e.id === c.employeeId);
              return (
                <div key={c.id} className="flex items-center justify-between bg-white border border-gray-100 rounded-lg px-3 py-2">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-gray-700 truncate">{emp?.name ?? 'Unknown'} — {c.name}</p>
                    <p className="text-xs text-gray-400">{c.category} · expires {c.expiryDate}</p>
                  </div>
                  <Badge color={c.daysLeft <= 7 ? 'red' : 'amber'}>{c.daysLeft <= 0 ? 'Expired' : `${c.daysLeft}d left`}</Badge>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
