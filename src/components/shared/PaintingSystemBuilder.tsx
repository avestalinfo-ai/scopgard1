import React, { useState } from 'react';
import { useStore } from '../../store';
import { useApp } from '../../context/AppContext';
import { calcLayerCostPerM2, calcPSR } from '../../utils/calculations';
import { Modal, Button, Badge } from '../shared/UI';
import { Field, FieldRow, NumRaw } from '../FormField';
import type { PaintingSystem, PaintingLayer, LayerType } from '../../types';

const LAYER_TYPES: { value: LayerType; label: string }[] = [
  { value: 'primer',  label: 'Primer' },
  { value: 'midcoat', label: 'Mid Coat' },
  { value: 'topcoat', label: 'Top Coat' },
  { value: 'custom',  label: 'Custom (Stripe/Holiday)' },
];

const ABRASIVE_TYPES = [
  { value: 'garnet',          label: 'Garnet' },
  { value: 'copper_slag',     label: 'Copper Slag' },
  { value: 'aluminium_oxide', label: 'Aluminium Oxide' },
  { value: 'steel_shot',      label: 'Steel Shot' },
  { value: 'steel_grit',      label: 'Steel Grit' },
  { value: 'custom',          label: 'Custom / User-defined' },
];

const ENVS  = ['C1','C2','C3','C4','C5-M','C5-I','Im1','Im2','Im3','CX','HT'];
const SURFS = ['Carbon Steel','Stainless Steel','Galvanised Steel','Aluminium','GRP/FRP','Concrete'];

const MAX_LAYERS = 10;

const emptyLayer = (type: LayerType = 'midcoat'): Omit<PaintingLayer,'id'> => ({
  layerType: type, customLabel: '', paintName: '',
  costPerLitre: 0, dftMicrons: 0, tsr: 0, lossFactor: 15,
  thinnerRatioPct: 10, costPerLitreTinner: 0,
  abrasive: { enabled: type==='primer', type:'steel_grit', customType:'', rateM2PerKg:0, costPerKg:0 },
});

interface Props {
  open: boolean;
  onClose: () => void;
  systemId: string | null; // null = creating new
  initialSystem?: Partial<Omit<PaintingSystem,'id'|'createdAt'>>;
}

export const PaintingSystemBuilder: React.FC<Props> = ({ open, onClose, systemId, initialSystem }) => {
  const { project, addPaintingSystem, updatePaintingSystem, addLayer, updateLayer, deleteLayer } = useStore();
  const { fmt, currencyConfig } = useApp();

  const existingSystem = systemId ? project.paintingSystems.find(s => s.id === systemId) : null;

  const [name, setName] = useState(existingSystem?.name ?? initialSystem?.name ?? '');
  const [description, setDescription] = useState(existingSystem?.description ?? initialSystem?.description ?? '');
  const [surface, setSurface] = useState(existingSystem?.surface ?? initialSystem?.surface ?? 'Carbon Steel');
  const [environment, setEnvironment] = useState(existingSystem?.environment ?? initialSystem?.environment ?? 'C3');
  const [layers, setLayers] = useState<PaintingLayer[]>(
    existingSystem?.layers ?? (initialSystem?.layers as PaintingLayer[]) ?? []
  );
  const [expandedLayer, setExpandedLayer] = useState<string | null>(null);

  // Reset form state when the modal opens for a (possibly different) record.
  //
  // `existingSystem` is deliberately excluded from this dependency array,
  // even though it's read inside the effect. It's re-derived from the store
  // via .find() on every render, so if it were a dependency, this effect
  // would re-fire — and silently overwrite the user's in-progress edits —
  // any time an unrelated part of the project changes while this modal is
  // open (e.g. another tab's edit causes a project-wide state update).
  // `open`, `systemId`, and `initialSystem` (backed by stable useState in
  // the parent, see PaintingTab.tsx's `copySystem`) together capture every
  // case where the form should actually reset: every call site resets
  // systemId and/or replaces initialSystem exactly when the user picks a
  // different record to edit or duplicate.
  React.useEffect(() => {
    if (open) {
      setName(existingSystem?.name ?? initialSystem?.name ?? '');
      setDescription(existingSystem?.description ?? initialSystem?.description ?? '');
      setSurface(existingSystem?.surface ?? initialSystem?.surface ?? 'Carbon Steel');
      setEnvironment(existingSystem?.environment ?? initialSystem?.environment ?? 'C3');
      setLayers(existingSystem?.layers ?? (initialSystem?.layers as PaintingLayer[]) ?? []);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, systemId, initialSystem]);

  const addNewLayer = (type: LayerType) => {
    if (layers.length >= MAX_LAYERS) { alert(`Maximum ${MAX_LAYERS} layers per Painting System.`); return; }
    const newLayer: PaintingLayer = { ...emptyLayer(type), id: Math.random().toString(36).slice(2,10) };
    setLayers([...layers, newLayer]);
    setExpandedLayer(newLayer.id);
  };

  const updateLocalLayer = (id: string, updates: Partial<PaintingLayer>) => {
    setLayers(layers.map(l => l.id === id ? { ...l, ...updates } : l));
  };

  const removeLocalLayer = (id: string) => setLayers(layers.filter(l => l.id !== id));

  const moveLayer = (id: string, dir: -1 | 1) => {
    const idx = layers.findIndex(l => l.id === id);
    const newIdx = idx + dir;
    if (newIdx < 0 || newIdx >= layers.length) return;
    const newLayers = [...layers];
    [newLayers[idx], newLayers[newIdx]] = [newLayers[newIdx], newLayers[idx]];
    setLayers(newLayers);
  };

  const handleSave = () => {
    if (!name.trim()) { alert('Painting System name is required.'); return; }
    if (layers.length === 0) { alert('Add at least one painting layer.'); return; }

    if (existingSystem) {
      updatePaintingSystem(existingSystem.id, { name, description, surface, environment, layers });
    } else {
      addPaintingSystem({ name, description, surface, environment, layers, isTemplate: false });
    }
    onClose();
  };

  const totalCostPerM2 = layers.reduce((sum, l) => sum + calcLayerCostPerM2(l, project.wastagePercent).totalCostPerM2, 0);
  const totalDFT = layers.reduce((sum, l) => sum + l.dftMicrons, 0);

  const inp = 'w-full border border-gray-200 dark:border-navy-700 rounded-lg text-xs px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-navy-500 dark:focus:ring-teal-500 bg-white dark:bg-[var(--color-bg-input,#0d2359)] dark:text-navy-50 hover:border-gray-300 dark:hover:border-navy-600 transition-all';

  const LAYER_COLORS: Record<LayerType, string> = {
    primer: 'amber', midcoat: 'blue', topcoat: 'teal', custom: 'purple',
  };

  return (
    <Modal open={open} onClose={onClose} title={existingSystem ? `Edit Painting System` : 'New Painting System'} size="xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={handleSave}>{existingSystem ? 'Save System' : 'Create System'}</Button>
        </>
      }
    >
      <div className="space-y-4">
        {/* System header fields */}
        <div className="grid grid-cols-2 gap-3">
          <Field label="System Name" required>
            <input className={inp} value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Marine Grade 3-Coat System" />
          </Field>
          <Field label="Description">
            <input className={inp} value={description} onChange={e => setDescription(e.target.value)} placeholder="Brief description" />
          </Field>
        </div>
        <FieldRow cols={2}>
          <Field label="Surface Type">
            <select className={inp} value={surface} onChange={e => setSurface(e.target.value)}>
              {SURFS.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </Field>
          <Field label="Corrosivity Category">
            <select className={inp} value={environment} onChange={e => setEnvironment(e.target.value)}>
              {ENVS.map(e => <option key={e} value={e}>{e}</option>)}
            </select>
          </Field>
        </FieldRow>

        {/* Summary bar */}
        <div className="flex items-center gap-3 p-2.5 bg-navy-50 rounded-xl border border-navy-100">
          <Badge color="navy">{layers.length}/{MAX_LAYERS} layers</Badge>
          <Badge color="blue">{totalDFT}μm total DFT</Badge>
          <div className="flex-1" />
          <span className="text-xs text-navy-600">Material cost/m²:</span>
          <span className="text-sm font-bold font-mono text-navy-800">{fmt(totalCostPerM2)}</span>
        </div>

        {/* Layer list */}
        <div className="space-y-2">
          {layers.length === 0 && (
            <div className="text-center py-6 border-2 border-dashed border-gray-200 dark:border-navy-700 rounded-xl">
              <p className="text-xs text-gray-400 dark:text-navy-400">No layers yet. Add a primer, mid coat, or top coat below.</p>
            </div>
          )}
          {layers.map((layer, idx) => {
            const cost = calcLayerCostPerM2(layer, project.wastagePercent);
            const isExpanded = expandedLayer === layer.id;
            const color = LAYER_COLORS[layer.layerType];
            return (
              <div key={layer.id} className="border border-gray-100 dark:border-navy-700 rounded-xl overflow-hidden">
                {/* Layer header — always visible */}
                <div className={`flex items-center gap-2 px-3 py-2 bg-gray-50 dark:bg-navy-900 cursor-pointer hover:bg-gray-100 dark:hover:bg-navy-700 transition-colors`}
                  onClick={() => setExpandedLayer(isExpanded ? null : layer.id)}>
                  <span className="text-xs font-bold text-gray-400 dark:text-navy-400 w-5">{idx + 1}</span>
                  <Badge color={color}>{LAYER_TYPES.find(t=>t.value===layer.layerType)?.label}</Badge>
                  <p className="text-xs font-medium text-gray-700 dark:text-navy-100 flex-1 truncate">
                    {layer.customLabel || layer.paintName || 'Unnamed layer'}
                  </p>
                  <span className="text-xs text-gray-400 dark:text-navy-400">{layer.dftMicrons}μm</span>
                  <span className="text-xs font-mono font-semibold text-navy-600">{fmt(cost.totalCostPerM2)}/m²</span>
                  {/* Reorder buttons */}
                  <div className="flex gap-0.5" onClick={e => e.stopPropagation()}>
                    <button onClick={() => moveLayer(layer.id, -1)} disabled={idx===0} className="p-1 text-gray-300 dark:text-navy-500 hover:text-navy-600 dark:hover:text-teal-400 disabled:opacity-20 rounded">
                      <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7"/></svg>
                    </button>
                    <button onClick={() => moveLayer(layer.id, 1)} disabled={idx===layers.length-1} className="p-1 text-gray-300 dark:text-navy-500 hover:text-navy-600 dark:hover:text-teal-400 disabled:opacity-20 rounded">
                      <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7"/></svg>
                    </button>
                    <button onClick={() => removeLocalLayer(layer.id)} className="p-1 text-gray-300 dark:text-navy-500 hover:text-red-500 rounded">
                      <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg>
                    </button>
                  </div>
                  <svg className={`w-3.5 h-3.5 text-gray-400 dark:text-navy-400 transition-transform ${isExpanded?'rotate-180':''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7"/>
                  </svg>
                </div>

                {/* Layer detail — expanded */}
                {isExpanded && (
                  <div className="p-3 space-y-3 bg-white dark:bg-navy-800">
                    <FieldRow cols={2}>
                      <Field label="Layer Type">
                        <select className={inp} value={layer.layerType} onChange={e => {
                          const lt = e.target.value as LayerType;
                          updateLocalLayer(layer.id, { layerType: lt, abrasive: { ...layer.abrasive, enabled: lt === 'primer' } });
                        }}>
                          {LAYER_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                        </select>
                      </Field>
                      <Field label="Custom Label (optional)">
                        <input className={inp} value={layer.customLabel} onChange={e => updateLocalLayer(layer.id, { customLabel: e.target.value })} placeholder="e.g. Stripe Coat" />
                      </Field>
                    </FieldRow>
                    <Field label="Paint Product Name" required>
                      <input className={inp} value={layer.paintName} onChange={e => updateLocalLayer(layer.id, { paintName: e.target.value })} placeholder="e.g. Interzinc 22 / Hempel HB Epoxy" />
                    </Field>

                    {/* Core spread rate fields */}
                    <FieldRow cols={4}>
                      <Field label={`Cost/Litre (${currencyConfig.symbol})`}>
                        <NumRaw className={inp} value={layer.costPerLitre} min={0} onChange={v => updateLocalLayer(layer.id, { costPerLitre: v })} />
                      </Field>
                      <Field label="DFT (μm)">
                        <NumRaw className={inp} value={layer.dftMicrons} min={0} onChange={v => updateLocalLayer(layer.id, { dftMicrons: v })} />
                      </Field>
                      <Field label="TSR (m²/L)" hint="Theoretical">
                        <NumRaw className={inp} value={layer.tsr} min={0} step={0.1} onChange={v => updateLocalLayer(layer.id, { tsr: v })} />
                      </Field>
                      <Field label="Loss Factor %">
                        <NumRaw className={inp} value={layer.lossFactor} min={0} max={80} onChange={v => updateLocalLayer(layer.id, { lossFactor: v })} />
                      </Field>
                    </FieldRow>

                    {/* PSR live calc */}
                    <div className="bg-blue-50 rounded-lg p-2 border border-blue-100 flex items-center gap-4 text-xs">
                      <span className="text-blue-600">PSR (Practical Spread Rate):</span>
                      <span className="font-bold font-mono text-blue-800">{calcPSR(layer.tsr, layer.lossFactor).toFixed(2)} m²/L</span>
                    </div>

                    {/* Thinner */}
                    <FieldRow cols={2}>
                      <Field label="Thinner Mixing Ratio %">
                        <NumRaw className={inp} value={layer.thinnerRatioPct} min={0} max={50} onChange={v => updateLocalLayer(layer.id, { thinnerRatioPct: v })} />
                      </Field>
                      <Field label={`Thinner Cost/Litre (${currencyConfig.symbol})`}>
                        <NumRaw className={inp} value={layer.costPerLitreTinner} min={0} onChange={v => updateLocalLayer(layer.id, { costPerLitreTinner: v })} />
                      </Field>
                    </FieldRow>

                    {/* Abrasive — primer only */}
                    {layer.layerType === 'primer' && (
                      <div className="border border-amber-200 bg-amber-50 rounded-xl p-3">
                        <div className="flex items-center justify-between mb-2">
                          <p className="text-xs font-semibold text-amber-800">Abrasive Blasting</p>
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input type="checkbox" checked={layer.abrasive.enabled}
                              onChange={e => updateLocalLayer(layer.id, { abrasive: { ...layer.abrasive, enabled: e.target.checked } })}
                              className="w-3.5 h-3.5 rounded border-amber-300 text-amber-600" />
                            <span className="text-xs text-amber-700">Required</span>
                          </label>
                        </div>
                        {layer.abrasive.enabled && (
                          <FieldRow cols={3}>
                            <Field label="Abrasive Type">
                              <select className={inp} value={layer.abrasive.type} onChange={e => updateLocalLayer(layer.id, { abrasive: { ...layer.abrasive, type: e.target.value as any } })}>
                                {ABRASIVE_TYPES.map(a => <option key={a.value} value={a.value}>{a.label}</option>)}
                              </select>
                            </Field>
                            <Field label="Rate (m²/kg)">
                              <NumRaw className={inp} value={layer.abrasive.rateM2PerKg} min={0} step={0.1} onChange={v => updateLocalLayer(layer.id, { abrasive: { ...layer.abrasive, rateM2PerKg: v } })} />
                            </Field>
                            <Field label={`Cost/kg (${currencyConfig.symbol})`}>
                              <NumRaw className={inp} value={layer.abrasive.costPerKg} min={0} onChange={v => updateLocalLayer(layer.id, { abrasive: { ...layer.abrasive, costPerKg: v } })} />
                            </Field>
                          </FieldRow>
                        )}
                        {layer.abrasive.type === 'custom' && layer.abrasive.enabled && (
                          <Field label="Custom Abrasive Name" className="mt-2">
                            <input className={inp} value={layer.abrasive.customType} onChange={e => updateLocalLayer(layer.id, { abrasive: { ...layer.abrasive, customType: e.target.value } })} placeholder="Name your abrasive" />
                          </Field>
                        )}
                      </div>
                    )}

                    {/* Live cost preview */}
                    <div className="grid grid-cols-4 gap-2 pt-2 border-t border-gray-100 dark:border-navy-700">
                      <div className="bg-gray-50 dark:bg-navy-900 rounded-lg p-2 text-center">
                        <p className="text-xs text-gray-400 dark:text-navy-400">Paint</p>
                        <p className="text-xs font-bold font-mono text-gray-700 dark:text-navy-100">{fmt(cost.paintCostPerM2)}</p>
                      </div>
                      <div className="bg-gray-50 dark:bg-navy-900 rounded-lg p-2 text-center">
                        <p className="text-xs text-gray-400 dark:text-navy-400">Thinner</p>
                        <p className="text-xs font-bold font-mono text-gray-700 dark:text-navy-100">{fmt(cost.thinnerCostPerM2)}</p>
                      </div>
                      <div className="bg-gray-50 dark:bg-navy-900 rounded-lg p-2 text-center">
                        <p className="text-xs text-gray-400 dark:text-navy-400">Abrasive</p>
                        <p className="text-xs font-bold font-mono text-gray-700 dark:text-navy-100">{fmt(cost.abrasiveCostPerM2)}</p>
                      </div>
                      <div className="bg-teal-50 rounded-lg p-2 text-center border border-teal-100">
                        <p className="text-xs text-teal-600">Layer Total/m²</p>
                        <p className="text-xs font-bold font-mono text-teal-800">{fmt(cost.totalCostPerM2)}</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Add layer buttons */}
        {layers.length < MAX_LAYERS && (
          <div className="flex flex-wrap gap-2">
            {LAYER_TYPES.map(t => (
              <Button key={t.value} variant="secondary" size="sm" onClick={() => addNewLayer(t.value)}
                icon={<svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4"/></svg>}>
                Add {t.label}
              </Button>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
};
