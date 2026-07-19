import jsPDF from 'jspdf';
import type { ScaffoldScenarioResult } from '../types';
import { SCAFFOLD_SYSTEM_DEFAULTS, SCAFFOLD_CONFIG_LABELS } from '../data/scaffoldDefaults';

const download = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
};

const pdfSafeSymbol = (symbol: string) => (symbol === '₦' ? 'NGN ' : symbol);
const fmtN = (n: number, symbol = '₦') => `${pdfSafeSymbol(symbol)}${n.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function exportScaffoldJSON(result: ScaffoldScenarioResult, projectName: string) {
  const payload = { project: projectName, exportedAt: new Date().toISOString(), ...result };
  download(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }), `${result.scenario.name.replace(/\s+/g, '_')}_scaffold.json`);
}

export function exportScaffoldCSV(result: ScaffoldScenarioResult) {
  const rows = [
    ['Category', 'Component', 'Unit', 'Quantity', 'Unit Weight (kg)', 'Total Weight (kg)', 'Unit Cost', 'Total Cost'],
    ...result.boq.lines.map(l => [l.category, l.label, l.unit, l.quantity, l.unitWeightKg, l.totalWeightKg, l.unitCost, l.totalCost]),
  ];
  const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
  download(new Blob([csv], { type: 'text/csv' }), `${result.scenario.name.replace(/\s+/g, '_')}_BOQ.csv`);
}

export function exportScaffoldPDF(result: ScaffoldScenarioResult, projectName: string, currencySymbol = '₦') {
  const { scenario, boq, labour, cost, compliance } = result;
  const sys = SCAFFOLD_SYSTEM_DEFAULTS[scenario.systemType];
  const doc = new jsPDF();
  const pw = doc.internal.pageSize.getWidth();
  let y = 18;

  doc.setFillColor(15, 35, 60); doc.rect(0, 0, pw, 26, 'F');
  doc.setTextColor(255, 255, 255); doc.setFontSize(14); doc.setFont('helvetica', 'bold');
  doc.text('Scaffold Bill of Quantities & Cost Estimate', 10, 12);
  doc.setFontSize(9); doc.setFont('helvetica', 'normal');
  doc.text(`${projectName} — ${scenario.name}`, 10, 19);
  y = 34;

  doc.setTextColor(20, 20, 20); doc.setFontSize(10); doc.setFont('helvetica', 'bold');
  doc.text(`System: ${sys.label}  ·  Config: ${SCAFFOLD_CONFIG_LABELS[scenario.configuration]}`, 10, y); y += 6;
  doc.setFont('helvetica', 'normal');
  doc.text(`Dimensions: ${scenario.dimensions.length}m (L) × ${scenario.dimensions.height}m (H) × ${scenario.dimensions.width}m (W)`, 10, y); y += 6;
  doc.text(`Standard reference: ${sys.standardEn}`, 10, y); y += 8;

  doc.setFont('helvetica', 'bold'); doc.text('Bill of Quantities', 10, y); y += 5;
  doc.setFontSize(8); doc.setFont('helvetica', 'normal');
  boq.lines.forEach(l => {
    if (y > 275) { doc.addPage(); y = 15; }
    doc.text(l.label.slice(0, 46), 10, y);
    doc.text(`${l.quantity} ${l.unit}`, 110, y, { align: 'right' });
    doc.text(fmtN(l.totalCost, currencySymbol), 195, y, { align: 'right' });
    y += 4.5;
  });
  y += 4;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(9);
  doc.text(`Total weight: ${boq.totalWeightKg.toLocaleString()} kg   ·   Est. volume: ${boq.totalVolumeM3.toFixed(1)} m³`, 10, y); y += 8;

  doc.text('Labour', 10, y); y += 5;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8);
  doc.text(`Erection: ${labour.erectionManHours.toFixed(1)} man-hrs   Dismantle: ${labour.dismantleManHours.toFixed(1)} man-hrs   Crew days: ${labour.crewDays.toFixed(1)}`, 10, y); y += 8;

  doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.text('Cost Summary', 10, y); y += 5;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8);
  const costLines: [string, number][] = [
    [scenario.procurementMode === 'hire' ? 'Hire Cost' : 'Material Cost', cost.materialOrHireCost],
    ['Loss / Damage Allowance', cost.wasteAndDamageCost],
    ['Labour', cost.labourCost],
    ['Supervision', cost.supervisionCost],
    ...(cost.salvageCredit ? [['Salvage Credit', cost.salvageCredit] as [string, number]] : []),
    ['Overhead', cost.overhead], ['Profit', cost.profit], ['Contingency', cost.contingency],
    ...(cost.vat ? [['VAT', cost.vat] as [string, number]] : []),
  ];
  costLines.forEach(([label, val]) => {
    doc.text(label, 10, y); doc.text(fmtN(val, currencySymbol), 195, y, { align: 'right' }); y += 4.5;
  });
  y += 2;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10);
  doc.text('GRAND TOTAL', 10, y); doc.text(fmtN(cost.grandTotal, currencySymbol), 195, y, { align: 'right' }); y += 5;
  doc.setFontSize(8); doc.setFont('helvetica', 'normal');
  doc.text(`Cost per m² of facade: ${fmtN(cost.costPerM2Facade, currencySymbol)}`, 10, y); y += 8;

  doc.setFont('helvetica', 'bold'); doc.text('Compliance & Safety Notes', 10, y); y += 5;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5);
  compliance.forEach(n => {
    if (y > 280) { doc.addPage(); y = 15; }
    const prefix = n.level === 'critical' ? '[!] ' : n.level === 'warning' ? '[~] ' : '[i] ';
    const text = doc.splitTextToSize(`${prefix}${n.code}: ${n.message}`, pw - 20);
    doc.text(text, 10, y); y += text.length * 3.6 + 1.5;
  });

  doc.save(`${scenario.name.replace(/\s+/g, '_')}_scaffold_estimate.pdf`);
}
