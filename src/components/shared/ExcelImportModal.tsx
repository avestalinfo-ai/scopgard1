import React, { useState, useRef } from 'react';
import { useStore } from '../../store';
import { Modal, Button, Badge } from '../shared/UI';
import type { PaintingSystem, PaintingLayer } from '../../types';

interface Props {
  open: boolean;
  onClose: () => void;
  type: 'painting' | 'insulation';
}

interface ParsedRow {
  systemName: string;
  layerType: string;
  paintName: string;
  costPerLitre: number;
  dft: number;
  tsr: number;
  lossFactor: number;
  thinnerRatio: number;
  thinnerCost: number;
  abrasiveType: string;
  abrasiveRate: number;
  abrasiveCost: number;
}

const REQUIRED_COLUMNS = [
  'System Name', 'Layer Type', 'Paint Name', 'Cost Per Litre',
  'DFT (microns)', 'TSR (m2/L)', 'Loss Factor (%)',
  'Thinner Ratio (%)', 'Thinner Cost', 'Abrasive Type', 'Abrasive Rate (m2/kg)', 'Abrasive Cost (per kg)',
];

function parseCSV(text: string): ParsedRow[] {
  const lines = text.split(/\r?\n/).filter(l => l.trim());
  if (lines.length < 2) return [];
  const headers = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, ''));

  const idx = (name: string) => headers.findIndex(h => h.toLowerCase().includes(name.toLowerCase()));
  const colSystem  = idx('system');
  const colLayer   = idx('layer type');
  const colPaint   = idx('paint name');
  const colCost    = idx('cost per litre');
  const colDFT     = idx('dft');
  const colTSR     = idx('tsr');
  const colLoss    = idx('loss');
  const colThinR   = idx('thinner ratio');
  const colThinC   = idx('thinner cost');
  const colAbrT    = idx('abrasive type');
  const colAbrR    = idx('abrasive rate');
  const colAbrC    = idx('abrasive cost');

  const rows: ParsedRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cells = lines[i].split(',').map(c => c.trim().replace(/^"|"$/g, ''));
    if (!cells[colSystem]) continue;
    rows.push({
      systemName:   cells[colSystem]   ?? '',
      layerType:    (cells[colLayer]   ?? 'midcoat').toLowerCase(),
      paintName:    cells[colPaint]    ?? '',
      costPerLitre: parseFloat(cells[colCost])  || 0,
      dft:          parseFloat(cells[colDFT])   || 0,
      tsr:          parseFloat(cells[colTSR])   || 0,
      lossFactor:   parseFloat(cells[colLoss])  || 15,
      thinnerRatio: parseFloat(cells[colThinR]) || 10,
      thinnerCost:  parseFloat(cells[colThinC]) || 0,
      abrasiveType: cells[colAbrT] ?? '',
      abrasiveRate: parseFloat(cells[colAbrR]) || 0,
      abrasiveCost: parseFloat(cells[colAbrC]) || 0,
    });
  }
  return rows;
}

function rowsToSystems(rows: ParsedRow[]): Omit<PaintingSystem, 'id' | 'createdAt'>[] {
  const grouped: Record<string, ParsedRow[]> = {};
  const order: string[] = [];
  rows.forEach(r => {
    if (!grouped[r.systemName]) { grouped[r.systemName] = []; order.push(r.systemName); }
    grouped[r.systemName].push(r);
  });

  // Preserve system order as they first appear in the file, and within each
  // system preserve row order — EXCEPT Primer, which is always pinned first
  // regardless of where it appears in the sheet (painting sequence rule).
  return order.map(name => {
    const layerRows = grouped[name];
    const primers = layerRows.filter(r => r.layerType === 'primer');
    const rest    = layerRows.filter(r => r.layerType !== 'primer');
    const ordered = [...primers, ...rest];
    return {
      name, description: `Imported from Excel — ${layerRows.length} layers`,
      surface: 'Carbon Steel', environment: 'C4', isTemplate: false,
      layers: ordered.map((r, i): PaintingLayer => ({
        id: `imp-${Date.now()}-${name.replace(/\s+/g,'')}-${i}`,
        layerType: (['primer','midcoat','topcoat'].includes(r.layerType) ? r.layerType : 'midcoat') as any,
        customLabel: '', paintName: r.paintName,
        costPerLitre: r.costPerLitre, dftMicrons: r.dft, tsr: r.tsr, lossFactor: r.lossFactor,
        thinnerRatioPct: r.thinnerRatio, costPerLitreTinner: r.thinnerCost,
        abrasive: {
          enabled: r.layerType === 'primer' && r.abrasiveRate > 0,
          type: 'custom', customType: r.abrasiveType,
          rateM2PerKg: r.abrasiveRate, costPerKg: r.abrasiveCost,
        },
      })),
    };
  });
}

export const ExcelImportModal: React.FC<Props> = ({ open, onClose, type }) => {
  const { addPaintingSystem } = useStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [parsedSystems, setParsedSystems] = useState<Omit<PaintingSystem,'id'|'createdAt'>[]>([]);
  const [error, setError] = useState('');
  const [step, setStep] = useState<'instructions' | 'preview' | 'done'>('instructions');

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setError('');

    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const text = ev.target?.result as string;
        const rows = parseCSV(text);
        if (rows.length === 0) {
          setError('No valid rows found. Check the file format matches the template below.');
          return;
        }
        const systems = rowsToSystems(rows);
        setParsedSystems(systems);
        setStep('preview');
      } catch  {
        setError('Failed to parse file. Ensure it is a valid CSV exported from Excel.');
      }
    };
    reader.readAsText(file);
  };

  const handleImport = () => {
    parsedSystems.forEach(sys => addPaintingSystem(sys));
    setStep('done');
  };

  const handleClose = () => {
    setStep('instructions'); setFileName(''); setParsedSystems([]); setError('');
    if (fileRef.current) fileRef.current.value = '';
    onClose();
  };

  const downloadTemplate = () => {
    const header = REQUIRED_COLUMNS.join(',');
    const sample = [
      'Marine Grade 3-Coat,Primer,Inorganic Zinc Silicate,9200,75,5.8,25,5,1500,Garnet,6.0,280',
      'Marine Grade 3-Coat,Midcoat,Epoxy MIO,6500,125,5.2,20,10,1200,,0,0',
      'Marine Grade 3-Coat,Topcoat,Aliphatic PU,8500,65,7.0,20,12,1400,,0,0',
      'Tank Farm C4 System,Primer,Zinc Phosphate Epoxy,6600,75,6.5,20,5,1500,Steel Grit,5.5,260',
      'Tank Farm C4 System,Midcoat,High-Build Epoxy,7600,100,5.0,20,10,1200,,0,0',
      'Tank Farm C4 System,Topcoat,Polyurethane Topcoat,7200,65,7.2,20,12,1400,,0,0',
    ].join('\n');
    const csv = header + '\n' + sample;
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'Scopgard_Painting_Import_Template.csv'; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Modal open={open} onClose={handleClose} title="Import Technical Data" size="lg"
      footer={
        step === 'preview' ? (
          <>
            <Button variant="ghost" onClick={() => setStep('instructions')}>Back</Button>
            <Button variant="primary" onClick={handleImport}>Import {parsedSystems.length} System{parsedSystems.length !== 1 ? 's' : ''}</Button>
          </>
        ) : step === 'done' ? (
          <Button variant="primary" onClick={handleClose}>Done</Button>
        ) : (
          <Button variant="ghost" onClick={handleClose}>Cancel</Button>
        )
      }
    >
      {step === 'instructions' && (
        <div className="space-y-4">
          <div className="p-3 bg-blue-50 rounded-xl border border-blue-100">
            <p className="text-xs font-semibold text-blue-800 mb-2">📋 How Excel Import Works</p>
            <ol className="text-xs text-blue-700 space-y-1.5 list-decimal list-inside">
              <li>Download the CSV template below (or export your own Excel sheet as CSV)</li>
              <li>Each row represents one <strong>layer</strong> in a <strong>Painting System</strong></li>
              <li>Rows sharing the same "System Name" are grouped into <strong>one Painting System</strong> automatically — add as many systems as you like in one file</li>
              <li>Layers keep the order they appear in the sheet, except <strong>Primer always moves to the top</strong> of the sequence</li>
              <li>Upload the completed CSV — Scopgard will preview every system before importing</li>
            </ol>
          </div>

          <div>
            <p className="text-xs font-semibold text-gray-700 mb-2">Required Columns</p>
            <div className="grid grid-cols-2 gap-1.5">
              {REQUIRED_COLUMNS.map(col => (
                <div key={col} className="flex items-center gap-1.5 px-2 py-1 bg-gray-50 rounded-lg border border-gray-100">
                  <span className="w-1 h-1 rounded-full bg-teal-500" />
                  <span className="text-xs text-gray-600">{col}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="p-3 bg-amber-50 rounded-xl border border-amber-100">
            <p className="text-xs text-amber-700">
              💡 <strong>Tip:</strong> Leave "Abrasive Type/Rate/Cost" blank for Mid Coat and Top Coat rows —
              abrasive fields only apply to Primer layers.
            </p>
          </div>

          <Button variant="secondary" size="sm" onClick={downloadTemplate}
            icon={<svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg>}
          >
            Download CSV Template
          </Button>

          <div className="border-t border-gray-100 pt-4">
            <label className="block">
              <p className="text-xs font-semibold text-gray-700 mb-2">Upload Your File</p>
              <div className="border-2 border-dashed border-gray-200 rounded-xl p-6 text-center hover:border-navy-300 transition-colors cursor-pointer"
                onClick={() => fileRef.current?.click()}>
                <svg className="w-8 h-8 text-gray-300 mx-auto mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M9 19l3 3m0 0l3-3m-3 3V10" />
                </svg>
                <p className="text-xs text-gray-500">{fileName || 'Click to select CSV file'}</p>
                <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={handleFile} />
              </div>
            </label>
            {error && <p className="text-xs text-red-500 mt-2">{error}</p>}
          </div>
        </div>
      )}

      {step === 'preview' && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 p-2.5 bg-green-50 rounded-xl border border-green-100">
            <svg className="w-4 h-4 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7"/></svg>
            <p className="text-xs text-green-700">Found <strong>{parsedSystems.length}</strong> Painting System{parsedSystems.length !== 1 ? 's' : ''} in {fileName}</p>
          </div>
          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {parsedSystems.map((sys, i) => (
              <div key={i} className="p-2.5 bg-gray-50 rounded-xl border border-gray-100">
                <div className="flex items-center gap-2 mb-1">
                  <p className="text-xs font-semibold text-gray-800">{sys.name}</p>
                  <Badge color="navy">{sys.layers.length} layers</Badge>
                </div>
                <p className="text-xs text-gray-500">{sys.layers.map(l => l.layerType === 'primer' ? `🔹${l.paintName}` : l.paintName).join(' → ')}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {step === 'done' && (
        <div className="text-center py-6">
          <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-3">
            <svg className="w-6 h-6 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7"/></svg>
          </div>
          <p className="text-sm font-semibold text-gray-800">Import Complete</p>
          <p className="text-xs text-gray-500 mt-1">{parsedSystems.length} Painting System{parsedSystems.length !== 1 ? 's' : ''} added to your library</p>
        </div>
      )}
    </Modal>
  );
};
