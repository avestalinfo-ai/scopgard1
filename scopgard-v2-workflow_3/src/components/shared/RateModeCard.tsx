import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';

type Mode = 'lump_sum' | 'daily_rate' | 'per_m2';

interface Props {
  totalMaterial: number;   // ₦, material-only cost for this discipline
  totalAllIn: number;      // ₦, grand total incl. labour/resources/markup/VAT for this discipline
  totalArea: number;       // m², total scope area for this discipline
  totalManDays: number;    // total labour man-days across this discipline's crews
}

// "Display Mode" toggle shown on the Painting & Insulation tabs — lets the
// user see the section's blended rate as a Lump Sum total, a Daily Rate
// (spread across the crew's total man-days), or a Per m² rate.
export const RateModeCard: React.FC<Props> = ({ totalMaterial, totalAllIn, totalArea, totalManDays }) => {
  const { fmt } = useApp();
  const [mode, setMode] = useState<Mode>('lump_sum');

  let matVal: number, allInVal: number, matLabel: string, allInLabel: string;
  if (mode === 'lump_sum') {
    matVal = totalMaterial; allInVal = totalAllIn;
    matLabel = 'MATERIAL (LUMP SUM)'; allInLabel = 'ALL-IN (LUMP SUM)';
  } else if (mode === 'daily_rate') {
    matVal = totalManDays > 0 ? totalMaterial / totalManDays : 0;
    allInVal = totalManDays > 0 ? totalAllIn / totalManDays : 0;
    matLabel = 'MATERIAL / DAY'; allInLabel = 'ALL-IN / DAY';
  } else {
    matVal = totalArea > 0 ? totalMaterial / totalArea : 0;
    allInVal = totalArea > 0 ? totalAllIn / totalArea : 0;
    matLabel = 'MATERIAL / M²'; allInLabel = 'ALL-IN / M²';
  }

  return (
    <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-3">
      <div className="flex items-center justify-center mb-2">
        <div className="flex items-center gap-4 border-b border-gray-100 w-full justify-center pb-1.5">
          <span className="text-xs font-semibold text-teal-600 border-b-2 border-teal-500 pb-1.5 -mb-[7px]">Mode / View</span>
        </div>
      </div>
      <div className="bg-blue-50 border border-blue-100 rounded-lg p-2 mb-2">
        <p className="text-xs text-blue-700">ℹ Markup, VAT & Payment Terms are on the <strong>Summary</strong> page.</p>
      </div>
      <p className="text-xs text-gray-400 mb-1.5">DISPLAY MODE</p>
      <div className="grid grid-cols-3 gap-1.5 mb-3">
        {([
          ['lump_sum', 'Lump Sum'],
          ['daily_rate', 'Daily Rate'],
          ['per_m2', 'Per m²'],
        ] as [Mode, string][]).map(([m, label]) => (
          <button key={m} onClick={() => setMode(m)}
            className={`py-1.5 text-xs font-medium rounded-lg border transition-all
              ${mode === m ? 'border-teal-500 text-teal-700 bg-teal-50' : 'border-gray-200 text-gray-500 hover:border-gray-300'}`}>
            {label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="bg-gray-50 rounded-lg p-2 border border-gray-100 text-center">
          <p className="text-xs text-gray-400">{matLabel}</p>
          <p className="text-sm font-bold font-mono text-gray-800">{fmt(matVal)}</p>
          <p className="text-xs text-gray-300">excl. extras</p>
        </div>
        <div className="bg-gray-50 rounded-lg p-2 border border-gray-100 text-center">
          <p className="text-xs text-gray-400">{allInLabel}</p>
          <p className="text-sm font-bold font-mono text-gray-800">{fmt(allInVal)}</p>
          <p className="text-xs text-gray-300">incl. add. materials</p>
        </div>
      </div>
    </div>
  );
};
