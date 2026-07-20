// ─── PROFESSIONAL EXCEL REPORT GENERATOR ─────────────────────────────────────
// Builds a fully-styled, multi-sheet .xlsx workbook covering every discipline
// in the project (Painting, Insulation, Resources, Additional Scopes,
// Scaffolding) plus a branded cover sheet and a Grand Total breakdown —
// suitable to hand directly to a client or procurement team.
//
// Loaded via dynamic import() from SummaryTab so the (fairly heavy) exceljs
// library never ships in the main bundle for users who never export.

import ExcelJS from 'exceljs';
import type { ProjectData, WhatIfConfig, CompanyProfile } from '../types';
import {
  calcPaintingCosts, calcInsulationCosts, calcResourceCosts, calcGrandTotal,
} from './calculations';
import { runScaffoldScenario, type ScaffoldMarkupConfig } from './scaffoldEngine';
import { buildDefaultScaffoldCatalog, SCAFFOLD_SYSTEM_DEFAULTS, SCAFFOLD_CONFIG_LABELS } from '../data/scaffoldDefaults';

const NAVY = 'FF071C4D';
const NAVY_LIGHT = 'FF122F66';
const TEAL = 'FF00A78C';
const LIGHT_GREY = 'FFF3F4F6';
const WHITE = 'FFFFFFFF';

const money = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

function titleBanner(ws: ExcelJS.Worksheet, title: string, subtitle: string, cols: number) {
  ws.mergeCells(1, 1, 1, cols);
  const cell = ws.getCell(1, 1);
  cell.value = title;
  cell.font = { bold: true, size: 16, color: { argb: WHITE } };
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } };
  cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(1).height = 28;
  ws.mergeCells(2, 1, 2, cols);
  const sub = ws.getCell(2, 1);
  sub.value = subtitle;
  sub.font = { italic: true, size: 10, color: { argb: WHITE } };
  sub.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY_LIGHT } };
  sub.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(2).height = 18;
}

function headerRow(ws: ExcelJS.Worksheet, rowNum: number, headers: string[]) {
  const row = ws.getRow(rowNum);
  headers.forEach((h, i) => {
    const cell = row.getCell(i + 1);
    cell.value = h;
    cell.font = { bold: true, color: { argb: WHITE }, size: 10 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: TEAL } };
    cell.alignment = { vertical: 'middle', horizontal: i === 0 ? 'left' : 'right' };
    cell.border = { bottom: { style: 'thin', color: { argb: NAVY } } };
  });
  row.height = 20;
}

function dataRow(ws: ExcelJS.Worksheet, rowNum: number, values: (string | number)[], moneyCols: number[] = [], zebra = false) {
  const row = ws.getRow(rowNum);
  values.forEach((v, i) => {
    const cell = row.getCell(i + 1);
    cell.value = v;
    cell.font = { size: 10 };
    cell.alignment = { horizontal: i === 0 ? 'left' : 'right', vertical: 'middle' };
    if (moneyCols.includes(i)) cell.numFmt = '#,##0.00';
    if (zebra) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: LIGHT_GREY } };
  });
}

function totalRow(ws: ExcelJS.Worksheet, rowNum: number, label: string, value: number, cols: number, moneyCol: number) {
  ws.mergeCells(rowNum, 1, rowNum, moneyCol);
  const labelCell = ws.getCell(rowNum, 1);
  labelCell.value = label;
  labelCell.font = { bold: true, size: 10 };
  labelCell.alignment = { horizontal: 'right' };
  const valCell = ws.getCell(rowNum, moneyCol + 1);
  valCell.value = value;
  valCell.numFmt = '#,##0.00';
  valCell.font = { bold: true, size: 11, color: { argb: NAVY } };
  valCell.border = { top: { style: 'medium', color: { argb: NAVY } } };
  labelCell.border = { top: { style: 'medium', color: { argb: NAVY } } };
}

export async function exportProjectExcelReport(
  project: ProjectData, whatIf: WhatIfConfig, company: CompanyProfile, currencySymbol: string,
) {
  const wb = new ExcelJS.Workbook();
  wb.creator = company.name || 'Scopgard';
  wb.created = new Date();

  const totals = calcGrandTotal(project, whatIf);

  // ── Cover / Summary ─────────────────────────────────────────────────────
  const cover = wb.addWorksheet('Cover');
  cover.columns = [{ width: 26 }, { width: 34 }];
  titleBanner(cover, `${project.meta.name || 'Project'} — Cost Estimate Report`, `Generated ${new Date().toLocaleDateString()} · ${currencySymbol} ${project.setup.currency}`, 2);
  const info: [string, string][] = [
    ['Client', project.meta.clientName || '—'],
    ['Project Number', project.meta.projectNumber || '—'],
    ['Location', project.meta.location || '—'],
    ['Currency', `${project.setup.currency} (${currencySymbol})`],
    ['Prepared By', company.name || '—'],
    ['Status', project.meta.status],
  ];
  info.forEach(([k, v], i) => {
    const r = cover.getRow(4 + i);
    r.getCell(1).value = k; r.getCell(1).font = { bold: true, size: 10, color: { argb: NAVY } };
    r.getCell(2).value = v; r.getCell(2).font = { size: 10 };
  });
  const headlineRow = 4 + info.length + 2;
  cover.mergeCells(headlineRow, 1, headlineRow, 2);
  const hl = cover.getCell(headlineRow, 1);
  hl.value = `GRAND TOTAL:  ${currencySymbol}${totals.grandTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  hl.font = { bold: true, size: 14, color: { argb: WHITE } };
  hl.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: TEAL } };
  hl.alignment = { vertical: 'middle', horizontal: 'center' };
  cover.getRow(headlineRow).height = 26;

  // ── Grand Total breakdown ───────────────────────────────────────────────
  const gt = wb.addWorksheet('Grand Total');
  gt.columns = [{ width: 32 }, { width: 20 }];
  titleBanner(gt, 'Grand Total Breakdown', `All figures in ${currencySymbol}`, 2);
  headerRow(gt, 4, ['Line Item', 'Amount']);
  const lines: [string, number][] = [
    ['Painting — Material', totals.paintingMaterial], ['Painting — Labour', totals.paintingLabour],
    ['Insulation — Material', totals.insulationMaterial], ['Insulation — Labour', totals.insulationLabour],
    ['Resources — Labour', totals.resourcesLabour], ['Resources — Equipment', totals.resourcesEquipment],
    ['Additional Scopes', totals.additionalScopes], ['Scaffolding', totals.scaffolding],
  ];
  let r = 5;
  lines.forEach(([label, val], i) => { dataRow(gt, r, [label, money(val)], [1], i % 2 === 1); r++; });
  r++;
  dataRow(gt, r, ['Subtotal', money(totals.subtotal)], [1]); gt.getRow(r).font = { bold: true, size: 10 }; r++;
  dataRow(gt, r, ['Overhead', money(totals.overhead)], [1]); r++;
  dataRow(gt, r, ['Profit', money(totals.profit)], [1]); r++;
  dataRow(gt, r, ['Contingency', money(totals.contingency)], [1]); r++;
  if (project.vatEnabled) { dataRow(gt, r, [`VAT (${project.vatPercent}%)`, money(totals.vat)], [1]); r++; }
  r++;
  totalRow(gt, r, 'GRAND TOTAL', money(totals.grandTotal), 2, 0);

  // ── Painting BOQ ─────────────────────────────────────────────────────────
  if (project.paintingItems.length) {
    const ws = wb.addWorksheet('Painting BOQ');
    ws.columns = [{ width: 4 }, { width: 34 }, { width: 22 }, { width: 14 }, { width: 12 }, { width: 15 }, { width: 15 }, { width: 15 }, { width: 15 }];
    titleBanner(ws, 'Painting — Bill of Quantities', `${project.paintingItems.length} item(s)`, 9);
    headerRow(ws, 4, ['#', 'Description', 'System', 'Blast Std.', 'Area (m²)', 'Material', 'Labour', 'Abrasive', 'Total']);
    const costs = calcPaintingCosts(project, whatIf);
    let row = 5;
    project.paintingItems.forEach((item, i) => {
      const c = costs.find(x => x.itemId === item.id);
      const sys = project.paintingSystems.find(s => s.id === item.paintingSystemId);
      dataRow(ws, row, [i + 1, item.description, sys?.name ?? '—', item.blastStandard, item.surfaceArea, money(c?.materialCost ?? 0), money(c?.labourCost ?? 0), money(c?.abrasiveCost ?? 0), money(c?.total ?? 0)], [5, 6, 7, 8], i % 2 === 1);
      row++;
    });
    totalRow(ws, row + 1, 'TOTAL', money(costs.reduce((s, c) => s + c.total, 0)), 9, 7);
  }

  // ── Insulation BOQ ───────────────────────────────────────────────────────
  if (project.insulationItems.length) {
    const ws = wb.addWorksheet('Insulation BOQ');
    ws.columns = [{ width: 4 }, { width: 34 }, { width: 16 }, { width: 12 }, { width: 10 }, { width: 15 }, { width: 15 }, { width: 15 }];
    titleBanner(ws, 'Insulation — Bill of Quantities', `${project.insulationItems.length} item(s)`, 8);
    headerRow(ws, 4, ['#', 'Description', 'Type', 'Material', 'Area (m²)', 'Material Cost', 'Labour Cost', 'Total']);
    const costs = calcInsulationCosts(project, whatIf);
    let row = 5;
    project.insulationItems.forEach((item, i) => {
      const c: any = costs.find((x: any) => x.itemId === item.id);
      dataRow(ws, row, [i + 1, item.description, item.itemType, item.customMaterial || item.insulationMaterial, item.surfaceArea, money(c?.materialCost ?? 0), money(c?.labourCost ?? 0), money(c?.total ?? 0)], [5, 6, 7], i % 2 === 1);
      row++;
    });
    totalRow(ws, row + 1, 'TOTAL', money(costs.reduce((s: number, c: any) => s + (c?.total ?? 0), 0)), 8, 6);
  }

  // ── Resources ────────────────────────────────────────────────────────────
  if (project.resourceTeams.length) {
    const ws = wb.addWorksheet('Resources');
    ws.columns = [{ width: 26 }, { width: 16 }, { width: 26 }, { width: 12 }, { width: 15 }, { width: 15 }];
    titleBanner(ws, 'Resources — Labour & Equipment', `${project.resourceTeams.length} team(s)`, 6);
    headerRow(ws, 4, ['Team', 'Discipline', 'Resource', 'Count/Qty', 'Rate/Unit', 'Total']);
    const resCosts = calcResourceCosts(project, whatIf);
    let row = 5;
    project.resourceTeams.forEach((team, i) => {
      const members = project.teamMembers.filter(m => m.teamId === team.id);
      const equip = project.equipment.filter(e => e.teamId === team.id);
      const cons = (project.consumables ?? []).filter(c => c.teamId === team.id);
      dataRow(ws, row, [team.name, team.discipline, `— ${members.length + equip.length + cons.length} resource line(s)`, '', '', money(resCosts.find(rc => rc.teamId === team.id)?.total ?? 0)], [5], i % 2 === 1);
      row++;
      members.forEach(m => { dataRow(ws, row, ['', '', `${m.trade} (${m.role})`, m.count, money(m.dailyRate), money(m.count * m.dailyRate * m.durationDays)], [4, 5]); row++; });
      equip.forEach(e => { dataRow(ws, row, ['', '', e.name, e.count, money(e.dailyRate), money(e.count * e.dailyRate * e.durationDays)], [4, 5]); row++; });
      cons.forEach(c => { dataRow(ws, row, ['', '', c.itemName, c.quantityPerDay, money(c.unitCost), money(c.quantityPerDay * c.unitCost * c.durationDays)], [4, 5]); row++; });
    });
    totalRow(ws, row + 1, 'TOTAL', money(resCosts.reduce((s, c) => s + c.total, 0)), 6, 4);
  }

  // ── Additional Scopes ────────────────────────────────────────────────────
  if (project.additionalScopes.length) {
    const ws = wb.addWorksheet('Additional Scopes');
    ws.columns = [{ width: 4 }, { width: 26 }, { width: 32 }, { width: 12 }, { width: 10 }, { width: 15 }, { width: 15 }];
    titleBanner(ws, 'Additional Scopes', `${project.additionalScopes.length} scope(s)`, 7);
    headerRow(ws, 4, ['#', 'Scope', 'Item', 'Qty', 'Unit', 'Rate', 'Total']);
    let row = 5, n = 1, grand = 0;
    project.additionalScopes.forEach(scope => {
      scope.items.forEach(item => {
        const total = item.scopeKnown ? (item.quantity * item.unitRate) : (item.unitRate * item.quantity);
        grand += scope.included ? total : 0;
        dataRow(ws, row, [n, scope.name, item.description, item.quantity, item.unit, money(item.unitRate), money(total)], [5, 6], (n % 2) === 0);
        row++; n++;
      });
    });
    totalRow(ws, row + 1, 'TOTAL (Included Scopes)', money(grand), 7, 5);
  }

  // ── Scaffolding ──────────────────────────────────────────────────────────
  const scenarios = project.scaffoldScenarios ?? [];
  if (scenarios.length) {
    const catalog = buildDefaultScaffoldCatalog();
    const markup: ScaffoldMarkupConfig = {
      overheadPercent: project.overheadPercent, profitPercent: project.profitPercent,
      contingencyPercent: project.contingencyPercent, vatPercent: project.vatPercent, vatEnabled: project.vatEnabled,
      labourMultiplier: whatIf.labourMultiplier, materialMultiplier: whatIf.materialMultiplier,
    };
    const ws = wb.addWorksheet('Scaffolding');
    ws.columns = [{ width: 30 }, { width: 16 }, { width: 12 }, { width: 14 }, { width: 15 }, { width: 15 }];
    titleBanner(ws, 'Scaffolding — BOQ & Cost Estimate', `${scenarios.length} scenario(s)`, 6);
    let row = 4;
    scenarios.forEach(sc => {
      const result = runScaffoldScenario(sc, catalog, markup);
      const sys = SCAFFOLD_SYSTEM_DEFAULTS[sc.systemType];
      row += 2;
      ws.mergeCells(row, 1, row, 6);
      const hdr = ws.getCell(row, 1);
      hdr.value = `${sc.name}  —  ${sys.label} · ${SCAFFOLD_CONFIG_LABELS[sc.configuration]}${sc.included ? '' : '  (excluded from Grand Total)'}`;
      hdr.font = { bold: true, size: 11, color: { argb: WHITE } };
      hdr.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY_LIGHT } };
      hdr.alignment = { vertical: 'middle', indent: 1 };
      ws.getRow(row).height = 20;
      row++;
      headerRow(ws, row, ['Component', 'Category', 'Qty', 'Unit', 'Weight (kg)', 'Cost']);
      row++;
      result.boq.lines.forEach((l, i) => {
        dataRow(ws, row, [l.label, l.category, l.quantity, l.unit, l.totalWeightKg, money(l.totalCost)], [4, 5], i % 2 === 1);
        row++;
      });
      row++;
      dataRow(ws, row, ['Total Weight', '', '', '', money(result.boq.totalWeightKg), '']); row++;
      dataRow(ws, row, ['Erection / Dismantle Man-Hours', '', '', '', money(result.labour.totalManHours), '']); row++;
      totalRow(ws, row, `Scenario Grand Total (${sc.procurementMode})`, money(result.cost.grandTotal), 6, 4);
      row += 1;
      if (result.compliance.some(c => c.level !== 'info')) {
        row++;
        ws.getCell(row, 1).value = 'Compliance flags:';
        ws.getCell(row, 1).font = { italic: true, bold: true, size: 9, color: { argb: NAVY } };
        row++;
        result.compliance.filter(c => c.level !== 'info').forEach(c => {
          ws.mergeCells(row, 1, row, 6);
          const cell = ws.getCell(row, 1);
          cell.value = `[${c.level.toUpperCase()}] ${c.code}: ${c.message}`;
          cell.font = { size: 9, color: { argb: c.level === 'critical' ? 'FFB91C1C' : 'FF92400E' } };
          row++;
        });
      }
    });
  }

  // ── Download ─────────────────────────────────────────────────────────────
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `${(project.meta.name || 'Scopgard_Project').replace(/\s+/g, '_')}_Report.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}
