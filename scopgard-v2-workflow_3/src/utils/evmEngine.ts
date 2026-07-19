/**
 * EVM & Production Calculation Engine
 *
 * Implements the algebraic formulas from the API specification:
 *
 *   Total Base Cost = Material + (Total_m² / Target_Production) × (Labour/day + Equipment/day)
 *   Final Lump Sum  = (Total Base Cost + Contingency) × (1 + Markup%) × (1 + Tax%)
 *   Per_m² Rate     = Final Lump Sum / Total_m²
 *
 *   SPI = EV / PV    (>1 ahead of schedule, <1 behind)
 *   CPI = EV / AC    (>1 under budget, <1 over budget)
 *   SV  = EV − PV
 *   CV  = EV − AC
 *   EAC = BAC / CPI  (Estimate at Completion)
 *   ETC = EAC − AC   (Estimate to Complete)
 */

import type { DailyProgressLog, EVMSnapshot } from '../types';

// ─── ESTIMATOR FORMULA (from API doc §1 & §2) ───────────────────────────────

export interface EstimateInputs {
  totalSquareMeters: number;
  targetDailyProduction: number;    // m²/day
  rawMaterialCost: number;          // NGN
  rawLabourCostPerDay: number;      // NGN/day
  rawEquipmentCostPerDay: number;   // NGN/day
  markupPercentage: number;         // %
  taxPercentage: number;            // % (VAT)
  contingencyBuffer: number;        // NGN lump sum
}

export interface EstimateOutput {
  projectDurationDays: number;
  totalLabourCost: number;
  totalEquipmentCost: number;
  totalBaseCost: number;
  afterContingency: number;
  afterMarkup: number;
  finalLumpSum: number;
  perM2Rate: number;
}

/**
 * Exact formula from API doc §2:
 * Total Base Cost = Material + (Total_m² / TargetProduction) × (Labour/day + Equip/day)
 * Final Lump Sum  = (Total Base Cost + Contingency) × (1 + Markup) × (1 + Tax)
 */
export function calcEstimate(inputs: EstimateInputs): EstimateOutput {
  const {
    totalSquareMeters, targetDailyProduction,
    rawMaterialCost, rawLabourCostPerDay, rawEquipmentCostPerDay,
    markupPercentage, taxPercentage, contingencyBuffer,
  } = inputs;

  const projectDurationDays = targetDailyProduction > 0
    ? totalSquareMeters / targetDailyProduction
    : 0;

  const totalLabourCost    = projectDurationDays * rawLabourCostPerDay;
  const totalEquipmentCost = projectDurationDays * rawEquipmentCostPerDay;

  // API doc formula exactly:
  const totalBaseCost = rawMaterialCost
    + (totalSquareMeters / Math.max(targetDailyProduction, 0.001))
    * (rawLabourCostPerDay + rawEquipmentCostPerDay);

  const afterContingency = totalBaseCost + contingencyBuffer;
  const afterMarkup      = afterContingency * (1 + markupPercentage / 100);
  const finalLumpSum     = afterMarkup * (1 + taxPercentage / 100);
  const perM2Rate        = totalSquareMeters > 0 ? finalLumpSum / totalSquareMeters : 0;

  return {
    projectDurationDays,
    totalLabourCost,
    totalEquipmentCost,
    totalBaseCost,
    afterContingency,
    afterMarkup,
    finalLumpSum,
    perM2Rate,
  };
}

// ─── DAILY PRODUCTION CHECK (API doc §3 + algebraic check) ──────────────────

export interface DailyCheck {
  date: string;
  planned: number;       // target_daily_production (estimator's figure)
  actual: number;        // square_meters_completed (field tracker's figure)
  variance: number;      // actual − planned  (+ve = ahead, -ve = behind)
  variancePct: number;   // variance / planned × 100
  status: 'ahead' | 'on-track' | 'behind' | 'critical';
  productivity: number;  // m²/hour = actual / hours_worked
}

export function calcDailyCheck(
  squareMetersCompleted: number,
  hoursWorked: number,
  targetDailyProduction: number,
): DailyCheck {
  const variance    = squareMetersCompleted - targetDailyProduction;
  const variancePct = targetDailyProduction > 0 ? (variance / targetDailyProduction) * 100 : 0;
  const productivity = hoursWorked > 0 ? squareMetersCompleted / hoursWorked : 0;

  let status: DailyCheck['status'];
  if (variancePct >= 5)        status = 'ahead';
  else if (variancePct >= -5)  status = 'on-track';
  else if (variancePct >= -20) status = 'behind';
  else                         status = 'critical';

  return {
    date: new Date().toISOString().slice(0, 10),
    planned: targetDailyProduction,
    actual: squareMetersCompleted,
    variance,
    variancePct,
    status,
    productivity,
  };
}

// ─── CUMULATIVE EVM ENGINE ────────────────────────────────────────────────────

export interface EVMResult {
  // Core metrics
  totalAreaLogged: number;
  pctComplete: number;        // %
  plannedPctComplete: number; // % that should be done by today (time-based)
  ev: number;                 // Earned Value = pctComplete × BAC
  pv: number;                 // Planned Value = plannedPctComplete × BAC
  ac: number;                 // Actual Cost (estimated from daily data)
  spi: number;                // Schedule Performance Index
  cpi: number;                // Cost Performance Index
  sv: number;                 // Schedule Variance (NGN)
  cv: number;                 // Cost Variance (NGN)
  svDays: number;             // Schedule variance in days
  eac: number;                // Estimate at Completion
  etc: number;                // Estimate to Complete
  vac: number;                // Variance at Completion
  // Projections
  projectedEndDate: string;
  daysAheadOrBehind: number;  // +ve = ahead, -ve = behind
  // Status
  scheduleStatus: 'ahead' | 'on-track' | 'behind' | 'critical';
  costStatus: 'under' | 'on-track' | 'over' | 'critical';
  // Chart data
  history: EVMSnapshot[];
}

export function calcEVM(
  logs: DailyProgressLog[],
  bac: number,              // Budget At Completion (final lump sum)
  totalArea: number,        // total m² planned
  targetDailyProduction: number,
  startDate: string,        // project start ISO date
  dailyCostRate: number,    // estimated NGN/day actual spend
): EVMResult {
  if (logs.length === 0 || bac === 0 || totalArea === 0) {
    return {
      totalAreaLogged: 0, pctComplete: 0, plannedPctComplete: 0,
      ev: 0, pv: 0, ac: 0,
      spi: 1, cpi: 1, sv: 0, cv: 0, svDays: 0,
      eac: bac, etc: bac, vac: 0,
      projectedEndDate: startDate,
      daysAheadOrBehind: 0,
      scheduleStatus: 'on-track', costStatus: 'on-track',
      history: [],
    };
  }

  // Sort logs chronologically
  const sorted = [...logs].sort((a, b) =>
    new Date(a.logDate).getTime() - new Date(b.logDate).getTime()
  );

  const today = new Date();
  const start = new Date(startDate);
  const calendarDaysElapsed = Math.max(1,
    Math.floor((today.getTime() - start.getTime()) / 86400000)
  );

  // Cumulative area completed
  const totalAreaLogged = sorted.reduce((s, l) => s + l.squareMetersCompleted, 0);
  const pctComplete = Math.min(100, (totalAreaLogged / totalArea) * 100);

  // Planned % complete based on calendar time and target production
  const totalPlannedDays = targetDailyProduction > 0 ? totalArea / targetDailyProduction : 1;
  const plannedPctComplete = Math.min(100, (calendarDaysElapsed / totalPlannedDays) * 100);

  // EVM core
  const ev  = (pctComplete / 100) * bac;
  const pv  = (plannedPctComplete / 100) * bac;
  const ac  = sorted.length * dailyCostRate;  // estimated actual cost
  const spi = pv > 0 ? ev / pv : 1;
  const cpi = ac > 0 ? ev / ac : 1;
  const sv  = ev - pv;
  const cv  = ev - ac;

  // Schedule variance in days
  const svDays = targetDailyProduction > 0 ? sv / (bac / totalPlannedDays) : 0;

  // Projections
  const eac = cpi > 0 ? bac / cpi : bac;
  const etc = eac - ac;
  const vac = bac - eac;

  // Projected end date
  const remainingArea = totalArea - totalAreaLogged;
  const avgDailyRate = sorted.length > 0
    ? totalAreaLogged / sorted.length
    : targetDailyProduction;
  const remainingDays = avgDailyRate > 0 ? Math.ceil(remainingArea / avgDailyRate) : totalPlannedDays;
  const projectedEnd = new Date(today);
  projectedEnd.setDate(projectedEnd.getDate() + remainingDays);
  const projectedEndDate = projectedEnd.toISOString().slice(0, 10);

  const plannedEndDate = new Date(start);
  plannedEndDate.setDate(plannedEndDate.getDate() + Math.ceil(totalPlannedDays));
  const daysAheadOrBehind = Math.round(
    (plannedEndDate.getTime() - projectedEnd.getTime()) / 86400000
  );

  // Status classifications
  const scheduleStatus: EVMResult['scheduleStatus'] =
    spi >= 1.05 ? 'ahead' : spi >= 0.95 ? 'on-track' : spi >= 0.80 ? 'behind' : 'critical';
  const costStatus: EVMResult['costStatus'] =
    cpi >= 1.05 ? 'under' : cpi >= 0.95 ? 'on-track' : cpi >= 0.80 ? 'over' : 'critical';

  // Build EVM history for charting
  let cumArea = 0;
  let cumAC   = 0;
  const history: EVMSnapshot[] = sorted.map(log => {
    cumArea += log.squareMetersCompleted;
    cumAC   += dailyCostRate;
    const dayNum = Math.max(1,
      Math.floor((new Date(log.logDate).getTime() - start.getTime()) / 86400000) + 1
    );
    const dayEV  = (Math.min(100, (cumArea / totalArea) * 100) / 100) * bac;
    const dayPV  = (Math.min(100, (dayNum / totalPlannedDays) * 100) / 100) * bac;
    const daySPI = dayPV > 0 ? dayEV / dayPV : 1;
    const dayCPI = cumAC > 0 ? dayEV / cumAC : 1;
    return {
      date: log.logDate,
      ev: dayEV, pv: dayPV, ac: cumAC,
      spi: daySPI, cpi: dayCPI,
      sv: dayEV - dayPV, cv: dayEV - cumAC,
      pctComplete: (cumArea / totalArea) * 100,
    };
  });

  return {
    totalAreaLogged, pctComplete, plannedPctComplete,
    ev, pv, ac, spi, cpi, sv, cv, svDays,
    eac, etc, vac,
    projectedEndDate, daysAheadOrBehind,
    scheduleStatus, costStatus, history,
  };
}

// ─── FORMATTERS ──────────────────────────────────────────────────────────────
export const fmtSPI = (v: number) => v.toFixed(3);
export const fmtVariance = (v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`;
export const fmtDays = (v: number) => `${v >= 0 ? '+' : ''}${Math.abs(Math.round(v))}d ${v >= 0 ? 'ahead' : 'behind'}`;
