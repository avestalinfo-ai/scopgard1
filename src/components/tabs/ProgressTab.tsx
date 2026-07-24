import React, { useState, useMemo } from 'react';
import { useStore } from '../../store';
import { useApp } from '../../context/AppContext';
import { calcGrandTotal } from '../../utils/calculations';
import { calcEVM, calcDailyCheck, fmtSPI, fmtVariance, fmtDays } from '../../utils/evmEngine';
import { SplitLayout, PanelLabel } from '../layout/SplitLayout';
import { SectionCard, Field, FieldRow, KpiCard, NumRaw } from '../FormField';
import { Button, Modal, EmptyState, Badge } from '../shared/UI';
import { ChartCard, CHART_COLORS } from '../ChartContainer';
import {
  ResponsiveContainer, ComposedChart, Line, Area, XAxis, YAxis,
  CartesianGrid, Tooltip, Legend, BarChart, Bar, Cell,
} from 'recharts';
import type { ProductionTarget, DailyLogDiscipline, WeatherCondition, CostBaseline } from '../../types';
import { BaselineBar } from '../BaselineBar';

const DISCIPLINES: { value: DailyLogDiscipline; label: string }[] = [
  { value: 'painting',   label: 'Painting' },
  { value: 'insulation', label: 'Insulation' },
  { value: 'blasting',   label: 'Blasting' },
  { value: 'general',    label: 'General' },
];
const WEATHER: { value: WeatherCondition; label: string; icon: string }[] = [
  { value: 'clear',   label: 'Clear',   icon: '☀️' },
  { value: 'cloudy',  label: 'Cloudy',  icon: '☁️' },
  { value: 'rain',    label: 'Rain',    icon: '🌧' },
  { value: 'wind',    label: 'Windy',   icon: '💨' },
  { value: 'extreme', label: 'Extreme', icon: '⚠️' },
];

const STATUS_COLOR: Record<string, string> = {
  ahead: 'green', 'on-track': 'blue', behind: 'amber', critical: 'red',
  under: 'green', over: 'amber',
};

export const ProgressTab: React.FC = () => {
  const {
    project, currentUser, can, whatIf,
    progressLogs, productionTargets, fieldNotes,
    addProgressLog, deleteProgressLog,
    setProductionTarget, addFieldNote, resolveFieldNote, deleteFieldNote,
  } = useStore();
  const { fmt, fmtArea, units } = useApp();

  const canLog       = can('logDailyProgress');
  const canViewEVM   = can('viewEVM');
  const canSetTarget = can('editProductionTargets');
  const canDropNote  = can('dropFieldNotes');

  const totals = useMemo(() => calcGrandTotal(project, whatIf), [project, whatIf]);
  const [activeBaseline, setActiveBaseline] = useState<CostBaseline | null>(null);
  // BAC comes from the locked baseline once one exists — this is the fix for
  // the gap the whole baseline system exists to close: without it, editing
  // the estimate after work has started silently moves the CPI/SPI goalposts.
  // Pre-baseline (or in local/demo mode where baselines don't apply), fall
  // back to the live editable estimate total, same as before.
  const bac = activeBaseline?.totalBaselineCost ?? totals.grandTotal;

  const totalPlannedArea = project.paintingItems.reduce((s,p)=>s+p.surfaceArea,0)
    + project.insulationItems.reduce((s,i)=>s+i.surfaceArea,0);

  const blendedTarget = productionTargets.length > 0
    ? productionTargets.reduce((s,t)=>s+t.targetDailyProduction,0)
    : 150; // sensible default

  const projectStartDate = project.setup.startDate || new Date().toISOString().slice(0,10);
  const estimatedDailyCostRate = bac > 0 && totalPlannedArea > 0 && blendedTarget > 0
    ? (bac / (totalPlannedArea / blendedTarget))
    : 0;

  const evm = useMemo(() => calcEVM(
    progressLogs, bac, totalPlannedArea, blendedTarget, projectStartDate, estimatedDailyCostRate
  ), [progressLogs, bac, totalPlannedArea, blendedTarget, projectStartDate, estimatedDailyCostRate]);

  // S-curve chart data: cumulative PV vs EV vs AC
  const sCurveData = useMemo(() => evm.history.map(h => ({
    date: new Date(h.date).toLocaleDateString('en-GB',{day:'2-digit',month:'short'}),
    'Planned Value': h.pv, 'Earned Value': h.ev, 'Actual Cost': h.ac,
  })), [evm.history]);

  // Burn-up: cumulative area completed vs planned
  const burnUpData = useMemo(() => {
    let cum = 0;
    return evm.history.map((h,i) => {
      cum += progressLogs[progressLogs.length-1-i]?.squareMetersCompleted ?? 0;
      return { date: new Date(h.date).toLocaleDateString('en-GB',{day:'2-digit',month:'short'}), Completed: (h.pctComplete/100)*totalPlannedArea, Target: totalPlannedArea };
    });
  }, [evm.history, totalPlannedArea, progressLogs]);

  // Burn-down: remaining work
  const burnDownData = useMemo(() => evm.history.map(h => ({
    date: new Date(h.date).toLocaleDateString('en-GB',{day:'2-digit',month:'short'}),
    Remaining: totalPlannedArea - (h.pctComplete/100)*totalPlannedArea,
  })), [evm.history, totalPlannedArea]);

  // Daily variance bars (last 14 days)
  const dailyVarianceData = useMemo(() => {
    const sorted = [...progressLogs].sort((a,b)=>new Date(a.logDate).getTime()-new Date(b.logDate).getTime()).slice(-14);
    return sorted.map(log => {
      const check = calcDailyCheck(log.squareMetersCompleted, log.hoursWorked, blendedTarget);
      return { date: new Date(log.logDate).toLocaleDateString('en-GB',{day:'2-digit',month:'short'}), variance: check.variancePct, status: check.status };
    });
  }, [progressLogs, blendedTarget]);

  // ── Log entry modal ──────────────────────────────────────────────────────
  const [logModal, setLogModal] = useState(false);
  const [logForm, setLogForm] = useState({
    logDate: new Date().toISOString().slice(0,10),
    discipline: 'painting' as DailyLogDiscipline,
    squareMetersCompleted: 0, hoursWorked: 8, labourCount: 10,
    siteNotes: '', weatherCondition: 'clear' as WeatherCondition,
  });

  const openLogModal = () => {
    setLogForm({ logDate: new Date().toISOString().slice(0,10), discipline:'painting', squareMetersCompleted:0, hoursWorked:8, labourCount:10, siteNotes:'', weatherCondition:'clear' });
    setLogModal(true);
  };
  const saveLog = () => {
    if (!currentUser) return;
    addProgressLog({ projectId: project.meta.id, loggedBy: currentUser.id, loggedByName: currentUser.name, ...logForm });
    setLogModal(false);
  };

  // ── Production target modal ──────────────────────────────────────────────
  const [targetModal, setTargetModal] = useState(false);
  const [targetForm, setTargetForm] = useState<ProductionTarget>({
    discipline: 'painting', targetDailyProduction: 150, totalScopeArea: totalPlannedArea,
    startDate: projectStartDate, plannedEndDate: project.setup.endDate || '',
  });
  const saveTarget = () => { setProductionTarget(targetForm); setTargetModal(false); };

  // ── Field note modal ──────────────────────────────────────────────────────
  const [noteModal, setNoteModal] = useState(false);
  const [noteForm, setNoteForm] = useState<{ message: string; priority: 'info'|'action'|'urgent' }>({ message:'', priority:'action' });
  const saveNote = () => {
    if (!currentUser || !noteForm.message.trim()) return;
    addFieldNote({ projectId: project.meta.id, authorId: currentUser.id, authorName: currentUser.name, message: noteForm.message, priority: noteForm.priority, resolved:false });
    setNoteForm({ message:'', priority:'action' });
    setNoteModal(false);
  };

  const inp = 'w-full border border-gray-200 dark:border-navy-700 rounded-lg text-xs px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-navy-500 dark:focus:ring-teal-500 bg-white dark:bg-[var(--color-bg-input,#0d2359)] dark:text-navy-50 hover:border-gray-300 dark:hover:border-navy-600 transition-all';

  const unresolvedNotes = fieldNotes.filter(n => !n.resolved);

  // ── LEFT — Field input ──────────────────────────────────────────────────
  const Left = <>
    <PanelLabel label="Field Tracking — Input"/>

    {/* Production targets — set by estimator/PM */}
    {canSetTarget && (
      <SectionCard title="Production Targets" subtitle={`${productionTargets.length} discipline targets set`} accent="navy"
        action={<Button variant="primary" size="xs" onClick={()=>setTargetModal(true)}>+ Set Target</Button>}>
        {productionTargets.length === 0 ? (
          <EmptyState title="No production targets set" description="Set a target m²/day per discipline to enable EVM tracking." />
        ) : (
          <div className="space-y-1.5">
            {productionTargets.map(t => (
              <div key={t.discipline} className="flex items-center justify-between p-2 bg-gray-50 rounded-lg border border-gray-100">
                <div>
                  <p className="text-xs font-semibold text-gray-700">{DISCIPLINES.find(d=>d.value===t.discipline)?.label}</p>
                  <p className="text-xs text-gray-400">{fmtArea(t.totalScopeArea)} total · {t.startDate} → {t.plannedEndDate}</p>
                </div>
                <p className="text-xs font-bold font-mono text-navy-700">{t.targetDailyProduction} m²/day</p>
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    )}

    {/* Daily log entry — field tracker */}
    {canLog && (
      <SectionCard title="Log Daily Progress" subtitle="Record today's actuals" accent="orange"
        action={<Button variant="primary" size="xs" onClick={openLogModal} icon={<svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4"/></svg>}>New Entry</Button>}>
        <p className="text-xs text-gray-500">
          Logging compares your actual m² completed against the estimator's target ({blendedTarget} m²/day blended) —
          the EVM dashboard on the right updates automatically.
        </p>
      </SectionCard>
    )}

    {/* Recent logs */}
    <SectionCard title="Recent Daily Logs" subtitle={`${progressLogs.length} entries`} accent="teal">
      {progressLogs.length === 0 ? (
        <EmptyState title="No progress logged yet" />
      ) : (
        <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
          {progressLogs.slice(0,30).map(log => {
            const check = calcDailyCheck(log.squareMetersCompleted, log.hoursWorked, blendedTarget);
            return (
              <div key={log.id} className="p-2.5 bg-gray-50 rounded-lg border border-gray-100">
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-gray-700">{new Date(log.logDate).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'})}</span>
                    <Badge color={STATUS_COLOR[check.status]}>{check.status}</Badge>
                    <span className="text-xs">{WEATHER.find(w=>w.value===log.weatherCondition)?.icon}</span>
                  </div>
                  <button onClick={()=>deleteProgressLog(log.id)} className="p-0.5 text-gray-300 hover:text-red-500 rounded">
                    <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg>
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1.5 text-xs">
                  <div><span className="text-gray-400">Done:</span> <span className="font-mono font-semibold text-gray-700">{fmtArea(log.squareMetersCompleted)}</span></div>
                  <div><span className="text-gray-400">Hrs:</span> <span className="font-mono text-gray-600">{log.hoursWorked}</span></div>
                  <div><span className="text-gray-400">Crew:</span> <span className="font-mono text-gray-600">{log.labourCount}</span></div>
                </div>
                <p className="text-xs text-gray-400 mt-1">{log.loggedByName} · {fmtVariance(check.variancePct)} vs target</p>
                {log.siteNotes && <p className="text-xs text-gray-600 mt-1 italic">"{log.siteNotes}"</p>}
              </div>
            );
          })}
        </div>
      )}
    </SectionCard>

    {/* Field notes from PM */}
    <SectionCard title="Field Notes from PM" subtitle={`${unresolvedNotes.length} unresolved`} accent="amber"
      action={canDropNote && <Button variant="primary" size="xs" onClick={()=>setNoteModal(true)}>+ Drop Note</Button>}>
      {fieldNotes.length === 0 ? (
        <EmptyState title="No field notes yet" description="PM can drop notes here for the field team to action." />
      ) : (
        <div className="space-y-1.5">
          {fieldNotes.map(note => (
            <div key={note.id} className={`p-2.5 rounded-lg border ${note.resolved?'bg-gray-50 border-gray-100 opacity-60':note.priority==='urgent'?'bg-red-50 border-red-200':note.priority==='action'?'bg-amber-50 border-amber-200':'bg-blue-50 border-blue-100'}`}>
              <div className="flex items-center justify-between mb-1">
                <Badge color={note.priority==='urgent'?'red':note.priority==='action'?'amber':'blue'}>{note.priority}</Badge>
                <div className="flex gap-1">
                  {!note.resolved && canLog && <button onClick={()=>resolveFieldNote(note.id)} className="text-xs text-green-600 hover:text-green-800 font-medium">Mark Resolved</button>}
                  {canDropNote && <button onClick={()=>deleteFieldNote(note.id)} className="p-0.5 text-gray-300 hover:text-red-500 rounded"><svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg></button>}
                </div>
              </div>
              <p className="text-xs text-gray-700">{note.message}</p>
              <p className="text-xs text-gray-400 mt-1">{note.authorName} · {new Date(note.createdAt).toLocaleDateString('en-GB')}{note.resolved&&' · ✓ Resolved'}</p>
            </div>
          ))}
        </div>
      )}
    </SectionCard>
  </>;

  // ── RIGHT — EVM Dashboard ──────────────────────────────────────────────
  const Right = !canViewEVM ? (
    <div className="bg-white rounded-xl border border-gray-100 p-8 text-center">
      <p className="text-xs text-gray-400">You don't have permission to view the EVM dashboard.</p>
    </div>
  ) : (
    <>
      <PanelLabel label="EVM Dashboard — Live"/>

      <BaselineBar
        projectId={project.meta.id}
        resourceTeams={project.resourceTeams}
        teamMembers={project.teamMembers}
        scopes={project.scopes}
        onBaselineLoaded={setActiveBaseline}
      />

      {/* Hero KPIs */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2">
        <KpiCard label="% Complete" value={`${evm.pctComplete.toFixed(1)}%`} sub={`planned: ${evm.plannedPctComplete.toFixed(1)}%`} color="teal"/>
        <KpiCard label="SPI" value={fmtSPI(evm.spi)} sub={evm.scheduleStatus} color={evm.scheduleStatus==='ahead'?'green':evm.scheduleStatus==='critical'?'amber':'navy'}/>
        <KpiCard label="CPI" value={fmtSPI(evm.cpi)} sub={evm.costStatus} color={evm.costStatus==='under'?'green':evm.costStatus==='critical'?'amber':'blue'}/>
        <KpiCard label="Projected Finish" value={fmtDays(evm.daysAheadOrBehind)} sub={evm.projectedEndDate} color="purple"/>
      </div>

      {/* Status banner */}
      <div className={`p-3 rounded-xl border flex items-center gap-3
        ${evm.scheduleStatus==='critical'||evm.costStatus==='critical' ? 'bg-red-50 border-red-200' : evm.scheduleStatus==='behind'||evm.costStatus==='over' ? 'bg-amber-50 border-amber-200' : 'bg-green-50 border-green-200'}`}>
        <span className="text-lg">{evm.scheduleStatus==='critical'?'🔴':evm.scheduleStatus==='behind'?'🟡':evm.scheduleStatus==='ahead'?'🟢':'🔵'}</span>
        <div>
          <p className="text-xs font-semibold text-gray-800">
            Project is {evm.scheduleStatus} on schedule, {evm.costStatus} on budget
          </p>
          <p className="text-xs text-gray-500">
            EV {fmt(evm.ev)} · PV {fmt(evm.pv)} · AC {fmt(evm.ac)} · EAC {fmt(evm.eac)}
          </p>
        </div>
      </div>

      {/* S-Curve */}
      <ChartCard title="S-Curve — PV vs EV vs AC" subtitle="Cumulative value over time" height={260}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={sCurveData.length>0?sCurveData:[{date:'—','Planned Value':0,'Earned Value':0,'Actual Cost':0}]} margin={{top:4,right:8,left:-10,bottom:4}}>
            <defs>
              <linearGradient id="evGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor={CHART_COLORS.teal} stopOpacity={0.2}/><stop offset="95%" stopColor={CHART_COLORS.teal} stopOpacity={0}/></linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false}/>
            <XAxis dataKey="date" tick={{fontSize:9,fill:'#94a3b8'}} tickLine={false} axisLine={false}/>
            <YAxis tick={{fontSize:9,fill:'#94a3b8'}} tickLine={false} axisLine={false} tickFormatter={v=>fmt(v)} width={60}/>
            <Tooltip formatter={(v:number)=>fmt(v)}/>
            <Legend iconSize={8} wrapperStyle={{fontSize:10}}/>
            <Area type="monotone" dataKey="Earned Value" stroke={CHART_COLORS.teal} fill="url(#evGrad)" strokeWidth={2}/>
            <Line type="monotone" dataKey="Planned Value" stroke={CHART_COLORS.navy} strokeWidth={2} strokeDasharray="4 3" dot={false}/>
            <Line type="monotone" dataKey="Actual Cost" stroke={CHART_COLORS.red} strokeWidth={2} dot={false}/>
          </ComposedChart>
        </ResponsiveContainer>
      </ChartCard>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
        {/* Burn-up */}
        <ChartCard title="Burn-Up Chart" subtitle="Cumulative area completed" height={210}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={burnUpData.length>0?burnUpData:[{date:'—',Completed:0,Target:totalPlannedArea}]} margin={{top:4,right:8,left:-10,bottom:4}}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false}/>
              <XAxis dataKey="date" tick={{fontSize:9,fill:'#94a3b8'}} tickLine={false} axisLine={false}/>
              <YAxis tick={{fontSize:9,fill:'#94a3b8'}} tickLine={false} axisLine={false} tickFormatter={v=>fmtArea(v)} width={50}/>
              <Tooltip formatter={(v:number)=>fmtArea(v)}/>
              <Line type="monotone" dataKey="Target" stroke={CHART_COLORS.gray} strokeWidth={1.5} strokeDasharray="4 3" dot={false}/>
              <Area type="monotone" dataKey="Completed" stroke={CHART_COLORS.green} fill={CHART_COLORS.green} fillOpacity={0.15} strokeWidth={2}/>
            </ComposedChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* Burn-down */}
        <ChartCard title="Burn-Down Chart" subtitle="Remaining work" height={210}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={burnDownData.length>0?burnDownData:[{date:'—',Remaining:totalPlannedArea}]} margin={{top:4,right:8,left:-10,bottom:4}}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false}/>
              <XAxis dataKey="date" tick={{fontSize:9,fill:'#94a3b8'}} tickLine={false} axisLine={false}/>
              <YAxis tick={{fontSize:9,fill:'#94a3b8'}} tickLine={false} axisLine={false} tickFormatter={v=>fmtArea(v)} width={50}/>
              <Tooltip formatter={(v:number)=>fmtArea(v)}/>
              <Area type="monotone" dataKey="Remaining" stroke={CHART_COLORS.amber} fill={CHART_COLORS.amber} fillOpacity={0.15} strokeWidth={2}/>
            </ComposedChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Daily variance bars */}
      {dailyVarianceData.length > 0 && (
        <ChartCard title="Daily Production Variance" subtitle="Last 14 logged days — actual vs target %" height={200}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={dailyVarianceData} margin={{top:4,right:8,left:-10,bottom:4}}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false}/>
              <XAxis dataKey="date" tick={{fontSize:9,fill:'#94a3b8'}} tickLine={false} axisLine={false}/>
              <YAxis tick={{fontSize:9,fill:'#94a3b8'}} tickLine={false} axisLine={false} tickFormatter={v=>`${v}%`} width={40}/>
              <Tooltip formatter={(v:number)=>`${v.toFixed(1)}%`}/>
              <Bar dataKey="variance" radius={[3,3,0,0]} maxBarSize={30}>
                {dailyVarianceData.map((d,i)=>(
                  <Cell key={i} fill={d.status==='ahead'?CHART_COLORS.green:d.status==='on-track'?CHART_COLORS.blue:d.status==='behind'?CHART_COLORS.amber:CHART_COLORS.red}/>
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      )}

      {/* EAC/ETC/VAC table */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4">
        <p className="text-xs font-semibold text-gray-700 mb-3">Forecast Summary</p>
        <div className="grid grid-cols-3 gap-2">
          <div className="bg-gray-50 rounded-lg p-2.5 text-center">
            <p className="text-xs text-gray-400">EAC (Estimate at Completion)</p>
            <p className="text-sm font-bold font-mono text-gray-800">{fmt(evm.eac)}</p>
          </div>
          <div className="bg-gray-50 rounded-lg p-2.5 text-center">
            <p className="text-xs text-gray-400">ETC (Estimate to Complete)</p>
            <p className="text-sm font-bold font-mono text-gray-800">{fmt(evm.etc)}</p>
          </div>
          <div className={`rounded-lg p-2.5 text-center ${evm.vac>=0?'bg-green-50':'bg-red-50'}`}>
            <p className={`text-xs ${evm.vac>=0?'text-green-600':'text-red-600'}`}>VAC (Variance at Completion)</p>
            <p className={`text-sm font-bold font-mono ${evm.vac>=0?'text-green-700':'text-red-700'}`}>{fmt(evm.vac)}</p>
          </div>
        </div>
      </div>
    </>
  );

  return (
    <>
      <SplitLayout left={Left} right={Right}/>

      {/* Daily log modal */}
      <Modal open={logModal} onClose={()=>setLogModal(false)} title="Log Daily Progress" size="md"
        footer={<><Button variant="ghost" onClick={()=>setLogModal(false)}>Cancel</Button><Button variant="primary" onClick={saveLog}>Save Entry</Button></>}>
        <div className="space-y-3">
          <FieldRow>
            <Field label="Date"><input type="date" className={inp} value={logForm.logDate} onChange={e=>setLogForm(f=>({...f,logDate:e.target.value}))}/></Field>
            <Field label="Discipline"><select className={inp} value={logForm.discipline} onChange={e=>setLogForm(f=>({...f,discipline:e.target.value as any}))}>{DISCIPLINES.map(d=><option key={d.value} value={d.value}>{d.label}</option>)}</select></Field>
          </FieldRow>
          <Field label={`Square Meters Completed (${units.area})`} hint={`Target: ${blendedTarget} m²/day`}>
            <NumRaw className={inp} value={logForm.squareMetersCompleted} min={0} onChange={v=>setLogForm(f=>({...f,squareMetersCompleted:v}))}/>
          </Field>
          <FieldRow>
            <Field label="Hours Worked"><NumRaw className={inp} value={logForm.hoursWorked} min={0} max={24} step={0.5} onChange={v=>setLogForm(f=>({...f,hoursWorked:v}))}/></Field>
            <Field label="Labour Count"><NumRaw className={inp} value={logForm.labourCount} min={0} integer onChange={v=>setLogForm(f=>({...f,labourCount:v}))}/></Field>
          </FieldRow>
          <Field label="Weather Condition">
            <div className="grid grid-cols-5 gap-1">
              {WEATHER.map(w => (
                <button key={w.value} type="button" onClick={()=>setLogForm(f=>({...f,weatherCondition:w.value}))}
                  className={`flex flex-col items-center gap-0.5 py-2 rounded-lg border-2 transition-all ${logForm.weatherCondition===w.value?'border-navy-500 bg-navy-50':'border-gray-100 hover:border-gray-200'}`}>
                  <span>{w.icon}</span><span className="text-xs">{w.label}</span>
                </button>
              ))}
            </div>
          </Field>
          <Field label="Site Notes"><textarea className={inp} rows={3} value={logForm.siteNotes} onChange={e=>setLogForm(f=>({...f,siteNotes:e.target.value}))} placeholder="Weather, progress notes, issues encountered…"/></Field>
          {logForm.squareMetersCompleted > 0 && (() => {
            const check = calcDailyCheck(logForm.squareMetersCompleted, logForm.hoursWorked, blendedTarget);
            return (
              <div className={`p-2.5 rounded-lg border text-xs ${check.status==='ahead'||check.status==='on-track'?'bg-green-50 border-green-100 text-green-700':'bg-amber-50 border-amber-100 text-amber-700'}`}>
                vs Target: <strong>{fmtVariance(check.variancePct)}</strong> · Productivity: <strong>{check.productivity.toFixed(1)} m²/hr</strong> · Status: <strong>{check.status}</strong>
              </div>
            );
          })()}
        </div>
      </Modal>

      {/* Production target modal */}
      <Modal open={targetModal} onClose={()=>setTargetModal(false)} title="Set Production Target" size="sm"
        footer={<><Button variant="ghost" onClick={()=>setTargetModal(false)}>Cancel</Button><Button variant="primary" onClick={saveTarget}>Save Target</Button></>}>
        <div className="space-y-3">
          <Field label="Discipline"><select className={inp} value={targetForm.discipline} onChange={e=>setTargetForm(f=>({...f,discipline:e.target.value as any}))}>{DISCIPLINES.map(d=><option key={d.value} value={d.value}>{d.label}</option>)}</select></Field>
          <Field label={`Target Daily Production (${units.area}/day)`}><NumRaw className={inp} value={targetForm.targetDailyProduction} min={1} onChange={v=>setTargetForm(f=>({...f,targetDailyProduction:v}))}/></Field>
          <Field label={`Total Scope Area (${units.area})`}><NumRaw className={inp} value={targetForm.totalScopeArea} min={0} onChange={v=>setTargetForm(f=>({...f,totalScopeArea:v}))}/></Field>
          <FieldRow>
            <Field label="Start Date"><input type="date" className={inp} value={targetForm.startDate} onChange={e=>setTargetForm(f=>({...f,startDate:e.target.value}))}/></Field>
            <Field label="Planned End"><input type="date" className={inp} value={targetForm.plannedEndDate} onChange={e=>setTargetForm(f=>({...f,plannedEndDate:e.target.value}))}/></Field>
          </FieldRow>
        </div>
      </Modal>

      {/* Field note modal */}
      <Modal open={noteModal} onClose={()=>setNoteModal(false)} title="Drop Field Note" size="sm"
        footer={<><Button variant="ghost" onClick={()=>setNoteModal(false)}>Cancel</Button><Button variant="primary" onClick={saveNote}>Send Note</Button></>}>
        <div className="space-y-3">
          <Field label="Priority">
            <div className="grid grid-cols-3 gap-1.5">
              {(['info','action','urgent'] as const).map(p => (
                <button key={p} type="button" onClick={()=>setNoteForm(f=>({...f,priority:p}))}
                  className={`py-2 rounded-lg border-2 text-xs font-medium capitalize transition-all
                    ${noteForm.priority===p ? (p==='urgent'?'border-red-400 bg-red-50 text-red-700':p==='action'?'border-amber-400 bg-amber-50 text-amber-700':'border-blue-400 bg-blue-50 text-blue-700') : 'border-gray-100 text-gray-500 hover:border-gray-200'}`}>
                  {p}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Message"><textarea className={inp} rows={4} value={noteForm.message} onChange={e=>setNoteForm(f=>({...f,message:e.target.value}))} placeholder="Instructions or change of course for the field team…"/></Field>
        </div>
      </Modal>
    </>
  );
};
