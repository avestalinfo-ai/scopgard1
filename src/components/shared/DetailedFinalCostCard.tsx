import React from 'react';
import { useApp } from '../../context/AppContext';

// ─── DETAILED FINAL COST CARD ────────────────────────────────────────────────
// Replaces the old single-figure "Invoice Preview" list with a breakdown that
// always shows each cost line in all three rate views at once — Lump Sum,
// Per m², and Daily Rate — instead of hiding them behind a toggle, plus a
// Scope Summary table so the user can see where the cost sits scope-by-scope
// before generating the PDF.

export interface CostLine {
  label: string;
  value: number;       // ₦, lump-sum value for this line
  emphasis?: boolean;   // bold row (e.g. TOTAL DUE)
  accent?: boolean;     // highlighted row (e.g. TOTAL DUE)
}

export interface ScopeSummaryRow {
  name: string;
  area?: number;        // m², if applicable
  cost: number;         // ₦
}

interface Props {
  title: string;
  invoiceNumber: string;
  lines: CostLine[];
  totalArea: number;      // total scope area (m²) for this section — Per m² divisor
  totalManDays: number;   // total man-days for this section — Daily Rate divisor
  scopeRows: ScopeSummaryRow[];
  areaUnit?: string;
  onGeneratePDF?: () => void;
  generateButton?: React.ReactNode;
  /**
   * Scope Summary shows each scope's PRE-markup subtotal — deliberately not
   * the same number as this card's own TOTAL DUE (which includes overhead/
   * profit/contingency/VAT). Shown together, that reads as an inconsistency
   * rather than the two different-but-correct figures they are, so it's
   * off by default on pages where that confusion showed up. The Summary
   * page's Grand Total already sources from the same calcSectionTotal()
   * this card uses — nothing about totals sourcing needed to change there.
   */
  showScopeSummary?: boolean;
}

export const DetailedFinalCostCard: React.FC<Props> = ({
  title, invoiceNumber, lines, totalArea, totalManDays, scopeRows, areaUnit = 'm²', generateButton, showScopeSummary = true,
}) => {
  const { fmt } = useApp();
  const grand = lines.find(l => l.emphasis)?.value ?? lines.reduce((s, l) => s + l.value, 0);
  const scopeTotal = scopeRows.reduce((s, r) => s + r.cost, 0);

  return (
    <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
      <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold text-gray-700">{title} — Detailed Final Cost</p>
          <p className="text-xs text-gray-400">{invoiceNumber}</p>
        </div>
        {generateButton}
      </div>

      {/* Always-visible rate columns — Lump Sum / Per m² / Daily Rate, side by
          side, so the user never has to toggle a view to see any one of them. */}
      <div className="p-3">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px]">
            <thead>
              <tr className="border-b border-gray-100">
                <th className="text-left py-1 text-xs text-gray-400">Line Item</th>
                <th className="text-right py-1 text-xs font-semibold text-navy-600">Lump Sum</th>
                <th className="text-right py-1 text-xs font-semibold text-teal-600">Per {areaUnit}</th>
                <th className="text-right py-1 text-xs font-semibold text-amber-600">Daily Rate</th>
              </tr>
            </thead>
            <tbody>
              {lines.map(l => {
                const perArea = totalArea > 0 ? l.value / totalArea : 0;
                const perDay  = totalManDays > 0 ? l.value / totalManDays : 0;
                return (
                  <tr key={l.label} className={`border-t border-gray-50 ${l.accent ? 'bg-teal-50' : ''}`}>
                    <td className={`py-1 text-xs ${l.emphasis ? 'font-bold text-gray-800' : 'text-gray-500'}`}>{l.label}</td>
                    <td className={`py-1 text-right text-xs font-mono ${l.emphasis ? 'font-bold text-teal-700' : 'text-gray-700'}`}>{fmt(l.value)}</td>
                    <td className="py-1 text-right text-xs font-mono text-gray-600">{fmt(perArea)}</td>
                    <td className="py-1 text-right text-xs font-mono text-gray-600">{totalManDays > 0 ? fmt(perDay) : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-gray-300 mt-2">
          Per {areaUnit} = value ÷ {totalArea.toLocaleString('en-US',{maximumFractionDigits:2})} {areaUnit} total scope area.
          {totalManDays > 0 ? ` Daily Rate = value ÷ ${totalManDays.toLocaleString('en-US')} total man-days.` : ' Daily Rate n/a — no man-days recorded for this section.'}
        </p>
      </div>

      {/* Scope Summary — cost attributable to each scope within this section */}
      {showScopeSummary && scopeRows.length > 0 && (
        <div className="border-t border-gray-100 p-3">
          <p className="text-xs font-semibold text-gray-700 mb-1.5">Scope Summary</p>
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-100">
                <th className="text-left py-1 text-xs text-gray-400">Scope</th>
                <th className="text-right py-1 text-xs text-gray-400">Area</th>
                <th className="text-right py-1 text-xs text-gray-400">Cost</th>
                <th className="text-right py-1 text-xs text-gray-400">%</th>
              </tr>
            </thead>
            <tbody>
              {scopeRows.map(r => (
                <tr key={r.name} className="border-t border-gray-50">
                  <td className="py-1 text-xs text-gray-700">{r.name}</td>
                  <td className="py-1 text-right text-xs font-mono text-gray-500">{r.area != null ? `${r.area.toLocaleString('en-US',{maximumFractionDigits:2})} ${areaUnit}` : '—'}</td>
                  <td className="py-1 text-right text-xs font-mono text-gray-700">{fmt(r.cost)}</td>
                  <td className="py-1 text-right text-xs font-mono text-gray-400">{scopeTotal > 0 ? `${((r.cost / scopeTotal) * 100).toFixed(1)}%` : '—'}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-gray-200 bg-gray-50">
                <td className="py-1 text-xs font-semibold text-gray-600">Total</td>
                <td/>
                <td className="py-1 text-right text-xs font-bold font-mono text-gray-800">{fmt(scopeTotal)}</td>
                <td className="py-1 text-right text-xs font-mono text-gray-400">100%</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      <div className="px-4 py-2.5 border-t border-gray-200 bg-gray-50 flex justify-between items-center">
        <span className="text-sm font-bold text-gray-700">TOTAL DUE</span>
        <span className="text-sm font-bold font-mono text-teal-700">{fmt(grand)}</span>
      </div>
    </div>
  );
};
