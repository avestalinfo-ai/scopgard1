import jsPDF from 'jspdf';
import type { ProjectData, CompanyProfile } from '../types';
import {
  calcPaintingCosts, calcInsulationCosts, calcResourceCosts, calcDisciplineResourceCosts,
  calcAdditionalScopesCost, calcGrandTotal,
  getIncludedScopeIds, filterCostsByIncludedScope, filterResourceCostsByIncludedScope
} from './calculations';
import type { WhatIfConfig } from '../types';

// ─── HELPERS ─────────────────────────────────────────────────────────────────
// jsPDF's built-in fonts (Helvetica/Times/Courier) use WinAnsi encoding, which
// does not include the ₦ (Naira) glyph — it was rendering as a garbled
// placeholder character in the exported PDF. Every other supported currency
// symbol (₦, $, £, €) prints fine except ₦, so swap that one for plain text.
const pdfSafeSymbol = (symbol: string) => (symbol === '₦' ? 'NGN ' : symbol);

const fmtN = (n: number, symbol = '₦') =>
  `${pdfSafeSymbol(symbol)}${n.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const today = () => new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' });

const invoiceNo = (mode: 'invoice' | 'quotation' = 'invoice') =>
  `${mode === 'quotation' ? 'QUO' : 'INV'}-${Date.now().toString().slice(-8)}`;

// ─── TEXT FIT HELPER — truncates text with an ellipsis so it never overflows
// its allotted width, which was the root cause of misaligned PDF output.
function fitText(doc: jsPDF, text: string, maxWidth: number): string {
  if (!text) return '';
  if (doc.getTextWidth(text) <= maxWidth) return text;
  let t = text;
  while (t.length > 1 && doc.getTextWidth(t + '…') > maxWidth) {
    t = t.slice(0, -1);
  }
  return t + '…';
}

// ─── SHARED PDF HEADER ────────────────────────────────────────────────────────
function drawHeader(doc: jsPDF, company: CompanyProfile, title: string, project: ProjectData, invNo: string) {
  const pw = doc.internal.pageSize.getWidth();

  // Navy header band
  doc.setFillColor(7, 28, 77);
  doc.rect(0, 0, pw, 38, 'F');

  // Company name
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(fitText(doc, company.name, pw * 0.55), 14, 14);

  // Tagline
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(160, 200, 220);
  doc.text(fitText(doc, company.tagline, pw * 0.55), 14, 20);

  // Contact
  doc.setTextColor(180, 210, 230);
  doc.setFontSize(7.5);
  doc.text(fitText(doc, company.address, pw * 0.55), 14, 26);
  doc.text(fitText(doc, `${company.phone}  |  ${company.email}  |  ${company.website}`, pw * 0.55), 14, 31);

  // Invoice title block (right)
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text(title, pw - 14, 16, { align: 'right' });
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(160, 210, 200);
  doc.text(`No: ${invNo}`, pw - 14, 22, { align: 'right' });
  doc.text(`Date: ${today()}`, pw - 14, 27, { align: 'right' });
  doc.text(`RC: ${company.rcNumber}`, pw - 14, 32, { align: 'right' });

  // Teal accent bar
  doc.setFillColor(0, 167, 140);
  doc.rect(0, 38, pw, 2, 'F');

  // Project info bar — three even columns, each value truncated to its
  // column width so long names never bleed into the next column.
  doc.setFillColor(232, 238, 247);
  doc.rect(0, 40, pw, 18, 'F');
  const col1 = 14, col2 = pw * 0.36, col3 = pw * 0.66;
  const colW = pw * 0.30 - 4;
  doc.setTextColor(30, 66, 128);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.text('PROJECT:', col1, 47);
  doc.text('CLIENT:', col2, 47);
  doc.text('REF NO:', col3, 47);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(50, 50, 80);
  doc.text(fitText(doc, project.meta.name || '—', colW), col1, 53);
  doc.text(fitText(doc, project.meta.clientName || '—', colW), col2, 53);
  doc.text(fitText(doc, project.meta.projectNumber || '—', colW), col3, 53);

  return 66; // y position after header
}

// ─── TABLE DRAWING ────────────────────────────────────────────────────────────
interface Col { header: string; key: string; width: number; align?: 'left' | 'right' | 'center' }

function drawTable(
  doc: jsPDF,
  rows: Record<string, string>[],
  colsIn: Col[],
  startY: number,
  symbol = '₦'
): number {
  const pw = doc.internal.pageSize.getWidth();
  const margin = 14;
  let y = startY;
  const rowH = 7.5;
  const cellPad = 2;

  // Column widths are authored per-table and don't always sum to the
  // printable page width (pw - margin*2) — when they exceed it, content
  // spills past the right margin and the totals box, producing the
  // misaligned / cut-off PDF output. Scale every column proportionally so
  // the table always fits exactly within the page margins.
  const availableWidth = pw - margin * 2;
  const totalColWidth = colsIn.reduce((s, c) => s + c.width, 0);
  const scale = totalColWidth > 0 ? availableWidth / totalColWidth : 1;
  const cols = colsIn.map(c => ({ ...c, width: c.width * scale }));

  const drawHeaderRow = () => {
    doc.setFillColor(30, 66, 128);
    doc.rect(margin, y, pw - margin * 2, rowH, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'bold');
    let hx = margin + cellPad;
    cols.forEach(col => {
      const label = fitText(doc, col.header, col.width - cellPad * 2);
      doc.text(label, col.align === 'right' ? hx + col.width - cellPad * 2 : hx, y + 5, { align: col.align ?? 'left' });
      hx += col.width;
    });
    y += rowH;
  };

  // Header row
  drawHeaderRow();

  // Data rows
  rows.forEach((row, i) => {
    if (y > 270) {
      doc.addPage();
      y = 20;
      drawHeaderRow(); // keep column context on every page
    }
    doc.setFillColor(i % 2 === 0 ? 248 : 255, i % 2 === 0 ? 250 : 255, i % 2 === 0 ? 252 : 255);
    doc.rect(margin, y, pw - margin * 2, rowH, 'F');
    doc.setTextColor(40, 40, 60);
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'normal');

    let x = margin + cellPad;
    cols.forEach(col => {
      const raw = row[col.key] ?? '';
      const val = fitText(doc, raw, col.width - cellPad * 2);
      doc.text(val, col.align === 'right' ? x + col.width - cellPad * 2 : x, y + 5, { align: col.align ?? 'left' });
      x += col.width;
    });
    y += rowH;
  });

  // Bottom border
  doc.setDrawColor(200, 210, 230);
  doc.setLineWidth(0.3);
  doc.line(margin, y, pw - margin, y);

  return y + 4;
}

// ─── TOTALS BOX ──────────────────────────────────────────────────────────────
// Quotation mode hides the internal Overhead/Profit/Contingency breakdown —
// a client shouldn't see your margin structure — while keeping every other
// line item (material, labour, equipment, subtotal, final total) exactly as
// they'd appear on a full Invoice. The final total itself is unaffected;
// only these three percentage-based markup rows are omitted from display.
function stripMarkupRows(
  lines: { label: string; value: string; bold?: boolean; accent?: boolean }[],
  mode: 'invoice' | 'quotation'
): { label: string; value: string; bold?: boolean; accent?: boolean }[] {
  if (mode !== 'quotation') return lines;
  return lines.filter(l => !/^(Overhead|Profit|Contingency)/.test(l.label));
}

function drawTotalsBox(
  doc: jsPDF,
  lines: { label: string; value: string; bold?: boolean; accent?: boolean }[],
  startY: number
): number {
  const pw = doc.internal.pageSize.getWidth();
  const boxW = 100;
  const x = pw - 14 - boxW;
  let y = startY + 6;

  lines.forEach(line => {
    if (line.accent) {
      doc.setFillColor(0, 167, 140);
      doc.rect(x - 2, y - 4, boxW + 4, 8, 'F');
      doc.setTextColor(255, 255, 255);
    } else {
      doc.setTextColor(60, 60, 90);
    }
    doc.setFont('helvetica', line.bold ? 'bold' : 'normal');
    doc.setFontSize(line.bold ? 8.5 : 7.5);
    doc.text(line.label, x, y);
    doc.text(line.value, x + boxW, y, { align: 'right' });
    y += 7;
  });

  return y + 4;
}

// ─── FOOTER ──────────────────────────────────────────────────────────────────
function drawFooter(doc: jsPDF, company: CompanyProfile) {
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  doc.setFillColor(7, 28, 77);
  doc.rect(0, ph - 14, pw, 14, 'F');
  doc.setTextColor(160, 180, 210);
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.text(`${company.name}  ·  ${company.rcNumber}  ·  Generated by Scopgard EPC v1.0`, pw / 2, ph - 5, { align: 'center' });
}

// ─── SECTION LABEL ───────────────────────────────────────────────────────────
function drawSectionLabel(doc: jsPDF, label: string, y: number): number {
  const pw = doc.internal.pageSize.getWidth();
  doc.setFillColor(232, 238, 247);
  doc.rect(14, y, pw - 28, 7, 'F');
  doc.setTextColor(30, 66, 128);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.text(label, 16, y + 5);
  return y + 10;
}

// ═══════════════════════════════════════════════════════════════════════════
// PUBLIC API
// ═══════════════════════════════════════════════════════════════════════════

export type InvoiceSection = 'painting' | 'insulation' | 'resources' | 'additional' | 'full';
export type DocumentMode = 'invoice' | 'quotation';

export function generateInvoice(
  section: InvoiceSection,
  project: ProjectData,
  company: CompanyProfile,
  whatIf: WhatIfConfig,
  currencySymbol = '$',
  mode: DocumentMode = 'invoice'
): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const invNo = invoiceNo(mode);
  const f = (n: number) => fmtN(n, currencySymbol);

  const paintCosts  = calcPaintingCosts(project, whatIf);
  const insCosts    = calcInsulationCosts(project, whatIf);
  const resCosts    = calcResourceCosts(project, whatIf);
  const totals      = calcGrandTotal(project, whatIf);

  // Scope Card toggle fix: each section's own subtotal box (Paint Material/
  // Labour, Insulation Material/Accessories/Labour, Resources Labour/Equip)
  // previously summed every item/team regardless of whether its Scope was
  // toggled off — inconsistent with the on-screen tabs (already fixed) and,
  // in a "full" invoice, inconsistent with this same PDF's own Grand
  // Summary at the bottom, which already used the correctly-filtered
  // `totals` from calcGrandTotal. Row-level item tables below intentionally
  // keep using the unfiltered arrays — every item still appears as a line
  // for reference, matching how the on-screen tabs work; only the rolled-up
  // subtotals need to respect the toggle.
  const includedScopeIds = getIncludedScopeIds(project);
  const paintCostsIncluded = filterCostsByIncludedScope(paintCosts, project.paintingItems, includedScopeIds);
  const insCostsIncluded   = filterCostsByIncludedScope(insCosts, project.insulationItems, includedScopeIds);
  const resCostsIncluded   = filterResourceCostsByIncludedScope(resCosts, project, includedScopeIds);

  const docWord = mode === 'quotation' ? 'QUOTATION' : 'INVOICE';
  const titleMap: Record<InvoiceSection, string> = {
    painting:   `PAINTING ${docWord}`,
    insulation: `INSULATION ${docWord}`,
    resources:  `RESOURCES ${docWord}`,
    additional: `ADDITIONAL WORKS ${docWord}`,
    full:       `PROJECT ${docWord}`,
  };

  let y = drawHeader(doc, company, titleMap[section], project, invNo);

  // ── PAINTING ──────────────────────────────────────────────────────────────
  if (section === 'painting' || section === 'full') {
    y = drawSectionLabel(doc, '1. PAINTING & COATING WORKS', y);

    const rows = project.paintingItems.map(item => {
      const c = paintCosts.find(x => x.itemId === item.id);
      const sys = project.paintingSystems.find(s => s.id === item.paintingSystemId);
      const scope = project.scopes.find(s => s.id === item.scopeId);
      return {
        desc:     item.description,
        scope:    scope?.name ?? '—',
        area:     `${item.surfaceArea.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})} m²`,
        system:   sys?.name.split('—')[0].trim() ?? '—',
        material: f(c?.materialCost ?? 0),
        labour:   f(c?.labourCost ?? 0),
        total:    f(c?.total ?? 0),
      };
    });

    y = drawTable(doc, rows, [
      { header: 'Description',    key: 'desc',     width: 52 },
      { header: 'Scope',          key: 'scope',    width: 36 },
      { header: 'Area',           key: 'area',     width: 20, align: 'right' },
      { header: 'System',         key: 'system',   width: 30 },
      { header: 'Material',       key: 'material', width: 28, align: 'right' },
      { header: 'Labour',         key: 'labour',   width: 28, align: 'right' },
      { header: 'Total',          key: 'total',    width: 28, align: 'right' },
    ], y, currencySymbol);

    const pm = paintCostsIncluded.reduce((s, c) => s + c.materialCost, 0);
    const pl = paintCostsIncluded.reduce((s, c) => s + c.labourCost, 0);
    const paintItemsTotal = paintCostsIncluded.reduce((s, c) => s + c.total, 0);

    // FIX: item-level labourCost (`pl` above) is always 0 by design — labour
    // for painting moved to the crew-based Resources & Manpower model, same
    // as the on-screen Painting tab's `resCosts`. Previously nothing added
    // that crew cost back in anywhere in this invoice, so both the "Labour"
    // column and the Total Due silently excluded it — hence "shows 0, 0" and
    // a Total Due that didn't match the on-screen Section Total.
    const paintCrew = calcDisciplineResourceCosts(project, whatIf, 'painting', includedScopeIds);
    const pt = paintItemsTotal + paintCrew.total;

    if (section === 'painting') {
      const oh = pt * (project.overheadPercent / 100);
      const pr = (pt + oh) * (project.profitPercent / 100);
      const co = (pt + oh + pr) * (project.contingencyPercent / 100);
      y = drawTotalsBox(doc, stripMarkupRows([
        { label: 'Paint Material',    value: f(pm) },
        { label: 'Paint Labour (per-item)', value: f(pl) },
        { label: 'Crew Labour (Resources & Manpower)', value: f(paintCrew.labourCost) },
        { label: 'Equipment',         value: f(paintCrew.equipmentCost) },
        { label: 'Subtotal',          value: f(pt), bold: true },
        { label: `Overhead (${project.overheadPercent}%)`, value: f(oh) },
        { label: `Profit (${project.profitPercent}%)`,     value: f(pr) },
        { label: `Contingency (${project.contingencyPercent}%)`, value: f(co) },
        { label: 'TOTAL DUE',         value: f(pt + oh + pr + co), bold: true, accent: true },
      ], mode), y);
    } else {
      y = drawTotalsBox(doc, stripMarkupRows([
        { label: 'Paint Material', value: f(pm) },
        { label: 'Paint Labour (per-item)', value: f(pl) },
        { label: 'Section Total (items only — crew shown in Resources section below)', value: f(paintItemsTotal), bold: true },
      ], mode), y);
    }
    y += 6;
  }

  // ── INSULATION ────────────────────────────────────────────────────────────
  if (section === 'insulation' || section === 'full') {
    if (y > 200) { doc.addPage(); y = 20; }
    y = drawSectionLabel(doc, section === 'full' ? '2. INSULATION WORKS' : '1. INSULATION WORKS', y);

    const rows = project.insulationItems.map(item => {
      const c = insCosts.find(x => x.itemId === item.id);
      const scope = project.scopes.find(s => s.id === item.scopeId);
      return {
        desc:     item.description,
        scope:    scope?.name ?? '—',
        type:     item.itemType,
        area:     `${item.surfaceArea.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})} m²`,
        thk:      `${item.thickness}mm`,
        material: f(c?.materialCost ?? 0),
        labour:   f(c?.labourCost ?? 0),
        total:    f(c?.total ?? 0),
      };
    });

    y = drawTable(doc, rows, [
      { header: 'Description', key: 'desc',     width: 50 },
      { header: 'Scope',       key: 'scope',    width: 32 },
      { header: 'Type',        key: 'type',     width: 16 },
      { header: 'Area',        key: 'area',     width: 18, align: 'right' },
      { header: 'Thk',         key: 'thk',      width: 12, align: 'right' },
      { header: 'Material',    key: 'material', width: 26, align: 'right' },
      { header: 'Labour',      key: 'labour',   width: 24, align: 'right' },
      { header: 'Total',       key: 'total',    width: 26, align: 'right' },
    ], y, currencySymbol);

    // Previously `im` (labelled "Insulation Material" below) was actually
    // cladding+banding+fasteners — the real insulation material (rock wool,
    // fibreglass, etc.) wasn't costed anywhere and this label didn't include
    // it. Now split into the two genuinely distinct figures they always
    // should have been.
    const insMat = insCostsIncluded.reduce((s, c) => s + c.insulationMaterialCost, 0);
    const accessories = insCostsIncluded.reduce((s, c) => s + c.accessoriesCost, 0);
    const il = insCostsIncluded.reduce((s, c) => s + c.labourCost, 0);
    const insItemsTotal = insCostsIncluded.reduce((s, c) => s + c.total, 0);

    // FIX: mirrors the Painting section fix above — the on-screen Insulation
    // tab adds crew cost from Resources & Manpower (discipline='insulation')
    // on top of per-item costs for its Section Total, but this invoice never
    // did, so Total Due understated the true cost by the whole crew amount.
    const insCrew = calcDisciplineResourceCosts(project, whatIf, 'insulation', includedScopeIds);
    const it = insItemsTotal + insCrew.total;

    if (section === 'insulation') {
      const oh = it * (project.overheadPercent / 100);
      const pr = (it + oh) * (project.profitPercent / 100);
      const co = (it + oh + pr) * (project.contingencyPercent / 100);
      y = drawTotalsBox(doc, stripMarkupRows([
        { label: 'Insulation Material', value: f(insMat) },
        { label: 'Accessories (Cladding/Banding/Fasteners/Sealant)', value: f(accessories) },
        { label: 'Insulation Labour (per-item)', value: f(il) },
        { label: 'Crew Labour (Resources & Manpower)', value: f(insCrew.labourCost) },
        { label: 'Equipment',           value: f(insCrew.equipmentCost) },
        { label: 'Subtotal',            value: f(it), bold: true },
        { label: `Overhead (${project.overheadPercent}%)`, value: f(oh) },
        { label: `Profit (${project.profitPercent}%)`,     value: f(pr) },
        { label: `Contingency (${project.contingencyPercent}%)`, value: f(co) },
        { label: 'TOTAL DUE',           value: f(it + oh + pr + co), bold: true, accent: true },
      ], mode), y);
    } else {
      y = drawTotalsBox(doc, stripMarkupRows([
        { label: 'Insul. Material',  value: f(insMat) },
        { label: 'Insul. Accessories', value: f(accessories) },
        { label: 'Insul. Labour (per-item)', value: f(il) },
        { label: 'Section Total (items only — crew shown in Resources section below)', value: f(insItemsTotal), bold: true },
      ], mode), y);
    }
    y += 6;
  }

  // ── RESOURCES ─────────────────────────────────────────────────────────────
  if (section === 'resources' || section === 'full') {
    if (y > 200) { doc.addPage(); y = 20; }
    const sec = section === 'full' ? '3' : '1';
    y = drawSectionLabel(doc, `${sec}. RESOURCES — LABOUR & EQUIPMENT`, y);

    // FIX: a standalone Resources invoice previously included EVERY resource
    // team regardless of discipline — painting and insulation crews included
    // — which double-bills those crews now that the Painting/Insulation
    // invoices also carry their own "Crew Labour" line (see fixes above).
    // The on-screen Resources tab only ever shows discipline==='general'
    // teams (painting/insulation crews are managed from their own tabs), so
    // a standalone Resources invoice matches that scope. A "full" combined
    // invoice still shows every discipline's crew here in one place, since
    // Painting/Insulation sections above only show item-level costs in a
    // full invoice, not crew.
    const resourceTeamIds = new Set(
      project.resourceTeams
        .filter(t => section === 'full' || t.discipline === 'general')
        .map(t => t.id)
    );

    const memberRows = project.teamMembers.filter(m => resourceTeamIds.has(m.teamId)).map(m => {
      const team = project.resourceTeams.find(t => t.id === m.teamId);
      return {
        team:  team?.name ?? '—',
        role:  m.role,
        count: String(m.count),
        rate:  f(m.dailyRate),
        days:  String(m.durationDays),
        total: f(m.count * m.dailyRate * m.durationDays),
      };
    });

    y = drawTable(doc, memberRows, [
      { header: 'Team',       key: 'team',  width: 48 },
      { header: 'Role',       key: 'role',  width: 46 },
      { header: 'Count',      key: 'count', width: 16, align: 'right' },
      { header: 'Rate/Day',   key: 'rate',  width: 32, align: 'right' },
      { header: 'Days',       key: 'days',  width: 16, align: 'right' },
      { header: 'Total',      key: 'total', width: 28, align: 'right' },
    ], y, currencySymbol);

    const equipRows = project.equipment.filter(e => resourceTeamIds.has(e.teamId)).map(e => {
      const team = project.resourceTeams.find(t => t.id === e.teamId);
      return {
        team:  team?.name ?? '—',
        name:  e.name,
        count: String(e.count),
        rate:  f(e.dailyRate),
        days:  String(e.durationDays),
        total: f(e.count * e.dailyRate * e.durationDays),
      };
    });

    if (equipRows.length > 0) {
      y += 4;
      y = drawSectionLabel(doc, 'Equipment & Plant', y);
      y = drawTable(doc, equipRows, [
        { header: 'Team',       key: 'team',  width: 48 },
        { header: 'Equipment',  key: 'name',  width: 46 },
        { header: 'Count',      key: 'count', width: 16, align: 'right' },
        { header: 'Rate/Day',   key: 'rate',  width: 32, align: 'right' },
        { header: 'Days',       key: 'days',  width: 16, align: 'right' },
        { header: 'Total',      key: 'total', width: 28, align: 'right' },
      ], y, currencySymbol);
    }

    const resCostsForSection = resCostsIncluded.filter(c => resourceTeamIds.has(c.teamId));
    const rl = resCostsForSection.reduce((s, c) => s + c.labourCost, 0);
    const re = resCostsForSection.reduce((s, c) => s + c.equipmentCost, 0);
    const rt = resCostsForSection.reduce((s, c) => s + c.total, 0);

    if (section === 'resources') {
      const oh = rt * (project.overheadPercent / 100);
      const pr = (rt + oh) * (project.profitPercent / 100);
      const co = (rt + oh + pr) * (project.contingencyPercent / 100);
      y = drawTotalsBox(doc, stripMarkupRows([
        { label: 'Labour Total',     value: f(rl) },
        { label: 'Equipment Total',  value: f(re) },
        { label: 'Subtotal',         value: f(rt), bold: true },
        { label: `Overhead (${project.overheadPercent}%)`, value: f(oh) },
        { label: `Profit (${project.profitPercent}%)`,     value: f(pr) },
        { label: `Contingency (${project.contingencyPercent}%)`, value: f(co) },
        { label: 'TOTAL DUE',        value: f(rt + oh + pr + co), bold: true, accent: true },
      ], mode), y);
    } else {
      y = drawTotalsBox(doc, stripMarkupRows([
        { label: 'Labour',        value: f(rl) },
        { label: 'Equipment',     value: f(re) },
        { label: 'Section Total', value: f(rt), bold: true },
      ], mode), y);
    }
    y += 6;
  }

  // ── ADDITIONAL SCOPES ─────────────────────────────────────────────────────
  if (section === 'additional' || section === 'full') {
    if (y > 200) { doc.addPage(); y = 20; }
    const sec = section === 'full' ? '4' : '1';
    y = drawSectionLabel(doc, `${sec}. ADDITIONAL SCOPES & WORKS`, y);

    const rows: Record<string, string>[] = [];
    project.additionalScopes.filter(s => s.included).forEach(scope => {
      scope.items.forEach(item => {
        rows.push({
          scope: scope.name,
          desc:  item.description,
          qty:   item.quantity.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}),
          unit:  item.unit,
          rate:  f(item.unitRate),
          total: f(item.quantity * item.unitRate),
        });
      });
    });

    y = drawTable(doc, rows, [
      { header: 'Scope',       key: 'scope', width: 42 },
      { header: 'Description', key: 'desc',  width: 60 },
      { header: 'Qty',         key: 'qty',   width: 18, align: 'right' },
      { header: 'Unit',        key: 'unit',  width: 16 },
      { header: 'Rate',        key: 'rate',  width: 28, align: 'right' },
      { header: 'Total',       key: 'total', width: 28, align: 'right' },
    ], y, currencySymbol);

    const at = calcAdditionalScopesCost(project, whatIf);
    if (section === 'additional') {
      const oh = at * (project.overheadPercent / 100);
      const pr = (at + oh) * (project.profitPercent / 100);
      const co = (at + oh + pr) * (project.contingencyPercent / 100);
      y = drawTotalsBox(doc, stripMarkupRows([
        { label: 'Additional Subtotal', value: f(at), bold: true },
        { label: `Overhead (${project.overheadPercent}%)`, value: f(oh) },
        { label: `Profit (${project.profitPercent}%)`,     value: f(pr) },
        { label: `Contingency (${project.contingencyPercent}%)`, value: f(co) },
        { label: 'TOTAL DUE',           value: f(at + oh + pr + co), bold: true, accent: true },
      ], mode), y);
    } else {
      y = drawTotalsBox(doc, stripMarkupRows([
        { label: 'Section Total', value: f(at), bold: true },
      ], mode), y);
    }
    y += 6;
  }

  // ── FULL PROJECT GRAND TOTALS ──────────────────────────────────────────────
  if (section === 'full') {
    if (y > 210) { doc.addPage(); y = 20; }
    y = drawSectionLabel(doc, '5. GRAND SUMMARY', y);
    y = drawTotalsBox(doc, stripMarkupRows([
      { label: 'Painting & Coating',     value: f(totals.paintingMaterial + totals.paintingLabour) },
      { label: 'Insulation Works',       value: f(totals.insulationMaterial + totals.insulationLabour) },
      { label: 'Resources & Equipment',  value: f(totals.resourcesLabour + totals.resourcesEquipment) },
      { label: 'Additional Scopes',      value: f(totals.additionalScopes) },
      { label: 'Scaffolding',            value: f(totals.scaffolding) },
      { label: 'SUBTOTAL',               value: f(totals.subtotal), bold: true },
      { label: `Overhead (${project.overheadPercent}%)`, value: f(totals.overhead) },
      { label: `Profit Margin (${project.profitPercent}%)`, value: f(totals.profit) },
      { label: `Contingency (${project.contingencyPercent}%)`, value: f(totals.contingency) },
      { label: 'GRAND TOTAL',            value: f(totals.grandTotal), bold: true, accent: true },
    ], mode), y);
  }

  // ── TERMS & PAYMENT ───────────────────────────────────────────────────────
  const ph = doc.internal.pageSize.getHeight();
  const termsY = Math.max(y + 10, ph - 60);
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(30, 66, 128);
  doc.text('BANK DETAILS & PAYMENT TERMS', 14, termsY);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(80, 80, 100);
  doc.setFontSize(7);
  const terms = [
    'Bank: First Bank of Nigeria PLC  |  Account Name: Avescor Limited  |  Account No: 3012345678',
    'Payment Terms: 50% mobilisation on award, 40% at midpoint, 10% on completion',
    'Quote validity: 30 days from invoice date. All prices inclusive of applicable taxes.',
    `This invoice was generated electronically by Scopgard EPC v1.0 on ${today()}.`,
  ];
  terms.forEach((t, i) => doc.text(t, 14, termsY + 6 + i * 5));

  drawFooter(doc, company);

  // Save
  const filename = `Scopgard_${section.toUpperCase()}_${project.meta.projectNumber}_${project.meta.name.replace(/\s+/g, '_')}.pdf`;
  doc.save(filename);
}
