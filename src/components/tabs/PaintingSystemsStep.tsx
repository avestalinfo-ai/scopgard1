import React, { useState } from 'react';
import { Plus, Copy, Pencil, Trash2, FileSpreadsheet } from 'lucide-react';
import { useStore } from '../../store';
import { useApp } from '../../context/AppContext';
import { calcSystemCostPerM2 } from '../../utils/calculations';
import { PaintingSystemBuilder } from '../shared/PaintingSystemBuilder';
import { ExcelImportModal } from '../shared/ExcelImportModal';
import { Button, EmptyState, Badge } from '../shared/UI';

const MAX_SYSTEMS = 30;

export const PaintingSystemsStep: React.FC = () => {
  const { project, can, deletePaintingSystem } = useStore();
  const { fmt } = useApp();
  const canEdit = can('editCalculations');
  const canPrices = can('editPricesOnly');
  const canImport = can('importExcel');

  const [builderOpen, setBuilderOpen] = useState(false);
  const [builderId, setBuilderId] = useState<string | null>(null);
  const [copySystem, setCopySystem] = useState<any>(null);
  const [excelModalOpen, setExcelModalOpen] = useState(false);

  const openNew = () => {
    if (project.paintingSystems.length >= MAX_SYSTEMS) { alert(`Maximum ${MAX_SYSTEMS} Painting Systems per project.`); return; }
    setBuilderId(null); setCopySystem(null); setBuilderOpen(true);
  };
  const openEdit = (id: string) => { setBuilderId(id); setCopySystem(null); setBuilderOpen(true); };
  const duplicate = (sys: typeof project.paintingSystems[0]) => {
    if (project.paintingSystems.length >= MAX_SYSTEMS) { alert(`Maximum ${MAX_SYSTEMS} Painting Systems per project.`); return; }
    setCopySystem({
      name: `Copy of ${sys.name}`, description: sys.description, surface: sys.surface, environment: sys.environment,
      layers: sys.layers.map(l => ({ ...l, id: Math.random().toString(36).slice(2, 10) })),
    });
    setBuilderId(null); setBuilderOpen(true);
  };

  return (
    <div className="h-full overflow-y-auto p-3">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h2 className="text-sm font-bold text-gray-800 dark:text-navy-50">Painting System Library</h2>
          <p className="text-xs text-gray-500 dark:text-navy-300 mt-0.5">{project.paintingSystems.length}/{MAX_SYSTEMS} systems · up to 10 layers each · used by Painting scope items</p>
        </div>
        <div className="flex gap-1.5">
          {canImport && (
            <Button variant="ghost" size="sm" onClick={() => setExcelModalOpen(true)} icon={<FileSpreadsheet className="w-3.5 h-3.5" />}>
              Import
            </Button>
          )}
          {(canEdit || canPrices) && (
            <Button variant="primary" size="sm" onClick={openNew} icon={<Plus className="w-3.5 h-3.5" />}>
              New System
            </Button>
          )}
        </div>
      </div>

      {project.paintingSystems.length === 0 ? (
        <EmptyState
          title="No painting systems yet"
          description="A painting system defines the coating build-up (primer, intermediate, topcoat layers) that Painting scope items reference for cost calculation."
          action={(canEdit || canPrices) ? <Button size="sm" onClick={openNew}>Create First System</Button> : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
          {project.paintingSystems.map(sys => {
            const sc = calcSystemCostPerM2(sys, project.wastagePercent);
            return (
              <div key={sys.id} className="p-3 bg-white dark:bg-navy-800 rounded-xl border border-gray-100 dark:border-navy-700 hover:border-gray-200 dark:hover:border-teal-500/50 hover:shadow-sm transition-all">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap mb-1">
                      <p className="text-xs font-semibold text-gray-800 dark:text-navy-50 truncate">{sys.name}</p>
                      {sys.isTemplate && <Badge color="teal">Template</Badge>}
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Badge color="gray">{sys.environment}</Badge>
                      <Badge color="navy">{sys.layers.length} layers</Badge>
                    </div>
                  </div>
                  {(canEdit || canPrices) && (
                    <div className="flex gap-0.5 flex-shrink-0">
                      <button onClick={() => duplicate(sys)} title="Duplicate as new" className="p-1 text-gray-300 dark:text-navy-500 hover:text-teal-600 dark:hover:text-teal-400 rounded"><Copy className="w-3.5 h-3.5" /></button>
                      <button onClick={() => openEdit(sys.id)} title="Edit" className="p-1 text-gray-300 dark:text-navy-500 hover:text-navy-600 dark:hover:text-teal-400 rounded"><Pencil className="w-3.5 h-3.5" /></button>
                      {!sys.isTemplate && (
                        <button onClick={() => { if (confirm(`Delete "${sys.name}"?`)) deletePaintingSystem(sys.id); }} title="Delete" className="p-1 text-gray-300 dark:text-navy-500 hover:text-red-500 rounded"><Trash2 className="w-3.5 h-3.5" /></button>
                      )}
                    </div>
                  )}
                </div>
                <p className="text-xs text-gray-400 dark:text-navy-400 mt-2 line-clamp-2">{sys.layers.map(l => l.paintName || l.layerType).join(' → ')}</p>
                <p className="text-xs font-semibold text-gray-700 dark:text-navy-100 mt-1.5">{fmt(sc.totalMaterialCostPerM2)}/m² material</p>
              </div>
            );
          })}
        </div>
      )}

      <PaintingSystemBuilder open={builderOpen} onClose={() => { setBuilderOpen(false); setCopySystem(null); }} systemId={builderId} initialSystem={copySystem ?? undefined} />
      {canImport && <ExcelImportModal open={excelModalOpen} onClose={() => setExcelModalOpen(false)} type="painting" />}
    </div>
  );
};
