import React, { useMemo } from 'react';
import { useStore } from '../../store';
import { EmptyState } from '../shared/UI';
import type { Employee } from '../../types';

interface Node { employee: Employee; children: Node[]; }

function buildTree(employees: Employee[]): Node[] {
  const byId = new Map(employees.map(e => [e.id, e]));
  const childMap = new Map<string, Employee[]>();
  const roots: Employee[] = [];

  for (const e of employees) {
    if (e.supervisorId && byId.has(e.supervisorId) && e.supervisorId !== e.id) {
      const list = childMap.get(e.supervisorId) ?? [];
      list.push(e);
      childMap.set(e.supervisorId, list);
    } else {
      roots.push(e);
    }
  }

  const toNode = (e: Employee): Node => ({
    employee: e,
    children: (childMap.get(e.id) ?? []).map(toNode),
  });

  return roots.map(toNode);
}

const NodeCard: React.FC<{ node: Node }> = ({ node }) => {
  const { employee, children } = node;
  return (
    <div className="flex flex-col items-center">
      <div className="rounded-lg border border-gray-200 bg-white shadow-sm px-3 py-2 min-w-[150px] text-center">
        <p className="text-sm font-semibold text-gray-800 truncate">{employee.name}</p>
        <p className="text-xs text-gray-400 truncate">{employee.jobTitle || 'No title set'}</p>
      </div>
      {children.length > 0 && (
        <>
          <div className="w-px h-4 bg-gray-200" />
          <div className="flex gap-6 relative">
            {children.length > 1 && (
              <div className="absolute top-0 left-0 right-0 h-px bg-gray-200"
                style={{ marginLeft: '75px', marginRight: '75px' }} />
            )}
            {children.map(child => (
              <div key={child.employee.id} className="flex flex-col items-center">
                <div className="w-px h-4 bg-gray-200" />
                <NodeCard node={child} />
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export const OrgChart: React.FC = () => {
  const { employees } = useStore();
  const activeEmployees = useMemo(() => employees.filter(e => e.status !== 'terminated'), [employees]);
  const tree = useMemo(() => buildTree(activeEmployees), [activeEmployees]);
  const unassignedCount = useMemo(
    () => activeEmployees.filter(e => e.supervisorId && !activeEmployees.some(o => o.id === e.supervisorId)).length,
    [activeEmployees]
  );

  if (activeEmployees.length === 0) {
    return <EmptyState title="No employees yet" description="Add employees with a Reports To manager to see the org chart here." />;
  }

  return (
    <div className="p-4 space-y-4">
      <div>
        <p className="text-sm font-semibold text-gray-700">Organogram</p>
        <p className="text-xs text-gray-400 mt-0.5">
          Built from each employee's "Reports To" field. Employees with no manager set appear as top-level roots.
        </p>
      </div>
      {unassignedCount > 0 && (
        <p className="text-xs text-amber-600">
          {unassignedCount} employee{unassignedCount > 1 ? 's' : ''} report to a manager who is no longer active, and appear as roots below.
        </p>
      )}
      <div className="overflow-x-auto">
        <div className="flex gap-10 min-w-max py-2">
          {tree.map(node => <NodeCard key={node.employee.id} node={node} />)}
        </div>
      </div>
    </div>
  );
};
