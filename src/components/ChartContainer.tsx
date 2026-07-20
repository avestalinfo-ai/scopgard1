import React from 'react';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  PieChart, Pie, Cell, AreaChart, Area, LabelList,
} from 'recharts';
import { useApp } from '../context/AppContext';

// ─── PALETTE ─────────────────────────────────────────────────────────────────
export const CHART_COLORS = {
  teal:   '#00a78c',
  navy:   '#1e4280',
  blue:   '#3a6fb3',
  amber:  '#f59e0b',
  green:  '#10b981',
  purple: '#8b5cf6',
  red:    '#ef4444',
  orange: '#f97316',
  slate:  '#64748b',
  gray:   '#9ca3af',
};

export const COLOR_SEQ = [
  CHART_COLORS.teal, CHART_COLORS.navy, CHART_COLORS.blue,
  CHART_COLORS.amber, CHART_COLORS.green, CHART_COLORS.purple,
  CHART_COLORS.orange, CHART_COLORS.slate,
];

// ─── AXIS HELPERS ────────────────────────────────────────────────────────────
// Per spec: chart axis figures are always rounded to whole units (no decimals)
// and the axis reserves enough width to fit its longest label instead of
// clipping/overlapping it.
const roundAxisLabel = (formatted: string): string => formatted.replace(/([.,]\d+)$/, '');

function useAdaptiveAxisWidth(values: number[], f: (v: number) => string, fallback = 60): number {
  const longest = values.reduce((max, v) => Math.max(max, roundAxisLabel(f(v)).length), 0);
  return Math.max(fallback, longest * 6.5 + 14);
}

// ─── SHARED TOOLTIP ──────────────────────────────────────────────────────────
const CustomTooltip: React.FC<any> = ({ active, payload, label, formatter }) => {
  if (!active || !payload?.length) return null;
  const visible = payload.filter((p: any) => p.dataKey !== 'base');
  return (
    <div className="bg-white border border-gray-200 rounded-xl shadow-xl p-3 min-w-[140px]">
      {label && <p className="text-xs font-semibold text-gray-700 mb-1.5 border-b border-gray-100 pb-1.5">{label}</p>}
      {visible.map((p: any, i: number) => (
        <div key={i} className="flex items-center justify-between gap-4 py-0.5">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: p.color }} />
            <span className="text-xs text-gray-600">{p.name}</span>
          </div>
          <span className="text-xs font-bold font-mono text-gray-800">
            {formatter ? formatter(p.value, p) : p.value?.toLocaleString()}
          </span>
        </div>
      ))}
    </div>
  );
};

// ─── CHART CARD WRAPPER ──────────────────────────────────────────────────────
export const ChartCard: React.FC<{ title: string; subtitle?: string; children: React.ReactNode; height?: number; className?: string }> = ({
  title, subtitle, children, height = 220, className = ''
}) => (
  <div
    className={`rounded-xl overflow-hidden ${className}`}
    style={{
      backgroundColor: 'var(--color-bg-card, #ffffff)',
      border: '1px solid var(--color-border, #f3f4f6)',
      boxShadow: 'var(--color-card-shadow, 0 1px 2px rgba(0,0,0,0.05))',
    }}
  >
    <div className="px-4 py-3 flex items-center justify-between" style={{ borderBottom: '1px solid var(--color-border, #f3f4f6)' }}>
      <div>
        <p className="text-xs font-semibold text-gray-700 leading-none">{title}</p>
        {subtitle && <p className="text-xs text-gray-400 leading-none mt-0.5">{subtitle}</p>}
      </div>
    </div>
    <div className="p-3" style={{ height }}>
      {children}
    </div>
  </div>
);

// ─── GROUPED BAR CHART ───────────────────────────────────────────────────────
interface GroupedBarProps {
  data: { name: string; [key: string]: number | string }[];
  keys: { key: string; label: string; color: string }[];
  formatter?: (v: number) => string;
  height?: number;
  title: string;
  subtitle?: string;
}

export const GroupedBarChartCard: React.FC<GroupedBarProps> = ({ data, keys, formatter, height = 220, title, subtitle }) => {
  const { fmt } = useApp();
  const f = formatter ?? fmt;
  const allValues = data.flatMap(d => keys.map(k => Number(d[k.key]) || 0));
  const yWidth = useAdaptiveAxisWidth(allValues, f);
  return (
    <ChartCard title={title} subtitle={subtitle} height={height}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 4, right: 8, left: -10, bottom: 20 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
          <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false}
            angle={data.length > 4 ? -30 : 0} textAnchor={data.length > 4 ? 'end' : 'middle'} />
          <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false}
            tickFormatter={v => roundAxisLabel(f(v))} width={yWidth} />
          <Tooltip content={<CustomTooltip formatter={f} />} cursor={{ fill: '#f8fafc' }} />
          <Legend iconSize={8} wrapperStyle={{ fontSize: 10, paddingTop: 8 }} />
          {keys.map(k => (
            <Bar key={k.key} dataKey={k.key} name={k.label} fill={k.color} radius={[3, 3, 0, 0]} maxBarSize={40} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
};

// ─── DONUT / PIE CHART ───────────────────────────────────────────────────────
interface DonutProps {
  data: { name: string; value: number }[];
  title: string;
  subtitle?: string;
  formatter?: (v: number) => string;
  height?: number;
  innerRadius?: number;
}

const RADIAN = Math.PI / 180;
const renderCustomLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, percent }: any) => {
  if (percent < 0.05) return null;
  const r = innerRadius + (outerRadius - innerRadius) * 0.5;
  const x = cx + r * Math.cos(-midAngle * RADIAN);
  const y = cy + r * Math.sin(-midAngle * RADIAN);
  return <text x={x} y={y} fill="white" textAnchor="middle" dominantBaseline="central" fontSize={9} fontWeight={600}>{`${(percent * 100).toFixed(0)}%`}</text>;
};

export const DonutChartCard: React.FC<DonutProps> = ({ data, title, subtitle, formatter, height = 220, innerRadius = 55 }) => {
  const { fmt } = useApp();
  const f = formatter ?? fmt;
  const nonZero = data.filter(d => d.value > 0);

  return (
    <ChartCard title={title} subtitle={subtitle} height={height}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={nonZero} cx="40%" cy="50%" innerRadius={innerRadius} outerRadius={innerRadius + 35}
            dataKey="value" labelLine={false} label={renderCustomLabel}
          >
            {nonZero.map((_, i) => <Cell key={i} fill={COLOR_SEQ[i % COLOR_SEQ.length]} />)}
          </Pie>
          <Legend iconSize={8} iconType="circle" wrapperStyle={{ fontSize: 10, paddingLeft: 8 }}
            layout="vertical" align="right" verticalAlign="middle"
            formatter={(value) => <span style={{ color: '#475569', fontSize: 10 }}>{value}</span>}
          />
          <Tooltip content={<CustomTooltip formatter={f} />} />
        </PieChart>
      </ResponsiveContainer>
    </ChartCard>
  );
};

// ─── STACKED BAR CHART ───────────────────────────────────────────────────────
export const StackedBarChartCard: React.FC<GroupedBarProps> = ({ data, keys, formatter, height = 220, title, subtitle }) => {
  const { fmt } = useApp();
  const f = formatter ?? fmt;
  const stackTotals = data.map(d => keys.reduce((s, k) => s + (Number(d[k.key]) || 0), 0));
  const yWidth = useAdaptiveAxisWidth(stackTotals, f);
  return (
    <ChartCard title={title} subtitle={subtitle} height={height}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 4, right: 8, left: -10, bottom: 20 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
          <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false}
            angle={data.length > 4 ? -30 : 0} textAnchor={data.length > 4 ? 'end' : 'middle'} />
          <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false}
            tickFormatter={v => roundAxisLabel(f(v))} width={yWidth} />
          <Tooltip content={<CustomTooltip formatter={f} />} cursor={{ fill: '#f8fafc' }} />
          <Legend iconSize={8} wrapperStyle={{ fontSize: 10, paddingTop: 8 }} />
          {keys.map((k, i) => (
            <Bar key={k.key} dataKey={k.key} name={k.label} fill={k.color}
              stackId="stack" radius={i === keys.length - 1 ? [3, 3, 0, 0] : [0, 0, 0, 0]} maxBarSize={60} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
};

// ─── AREA / LINE CHART ───────────────────────────────────────────────────────
interface AreaProps {
  data: { name: string; value: number }[];
  title: string;
  subtitle?: string;
  color?: string;
  formatter?: (v: number) => string;
  height?: number;
}

export const AreaChartCard: React.FC<AreaProps> = ({ data, title, subtitle, color = CHART_COLORS.teal, formatter, height = 200 }) => {
  const { fmt } = useApp();
  const f = formatter ?? fmt;
  const yWidth = useAdaptiveAxisWidth(data.map(d => d.value), f);
  return (
    <ChartCard title={title} subtitle={subtitle} height={height}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 4, right: 8, left: -10, bottom: 4 }}>
          <defs>
            <linearGradient id={`grad-${color.replace('#', '')}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={color} stopOpacity={0.15} />
              <stop offset="95%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
          <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
          <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false}
            tickFormatter={v => roundAxisLabel(f(v))} width={yWidth} />
          <Tooltip content={<CustomTooltip formatter={f} />} />
          <Area type="monotone" dataKey="value" stroke={color} strokeWidth={2}
            fill={`url(#grad-${color.replace('#', '')})`} dot={{ fill: color, r: 3, strokeWidth: 0 }}
            activeDot={{ r: 5, fill: color }} name="Total" />
        </AreaChart>
      </ResponsiveContainer>
    </ChartCard>
  );
};

// ─── HORIZONTAL BAR (for rankings) ───────────────────────────────────────────
interface HBarProps {
  data: { name: string; value: number }[];
  title: string;
  subtitle?: string;
  color?: string;
  formatter?: (v: number) => string;
  height?: number;
}

export const HorizontalBarCard: React.FC<HBarProps> = ({ data, title, subtitle, color = CHART_COLORS.navy, formatter, height = 220 }) => {
  const { fmt } = useApp();
  const f = formatter ?? fmt;
  return (
    <ChartCard title={title} subtitle={subtitle} height={height}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 60, left: 0, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" horizontal={false} />
          <XAxis type="number" tick={{ fontSize: 9, fill: '#94a3b8' }} tickLine={false} axisLine={false}
            tickFormatter={v => roundAxisLabel(f(v))} />
          <YAxis type="category" dataKey="name" tick={{ fontSize: 10, fill: '#475569' }} tickLine={false} axisLine={false} width={100} />
          <Tooltip content={<CustomTooltip formatter={f} />} cursor={{ fill: '#f8fafc' }} />
          <Bar dataKey="value" fill={color} radius={[0, 4, 4, 0]} maxBarSize={18}>
            <LabelList dataKey="value" position="right" formatter={(v: number) => roundAxisLabel(f(v))} style={{ fontSize: 9, fill: '#64748b' }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
};

// ─── WATERFALL CHART (manual via bars) ───────────────────────────────────────
interface WaterfallItem { name: string; value: number; isTotal?: boolean; }

export const WaterfallChartCard: React.FC<{ data: WaterfallItem[]; title: string; subtitle?: string; height?: number }> = ({
  data, title, subtitle, height = 240
}) => {
  const { fmt } = useApp();
  let running = 0;
  // A tiny visible sliver is used for genuinely-zero steps so every category
  // stays visible on the axis (instead of silently vanishing), with the real
  // zero value still shown in the tooltip/label.
  const maxVal = Math.max(1, ...data.map(d => Math.abs(d.value)));
  const minSliver = maxVal * 0.006;
  const chartData = data.map(d => {
    if (d.isTotal) {
      return { name: d.name, base: 0, bar: Math.max(d.value, minSliver), realValue: d.value, isTotal: true };
    }
    const base = running;
    running += d.value;
    return { name: d.name, base, bar: Math.max(d.value, minSliver), realValue: d.value, isTotal: false, runningTotal: running };
  });
  const yWidth = useAdaptiveAxisWidth(data.map(d => d.value), fmt, 64);

  return (
    <ChartCard title={title} subtitle={subtitle} height={height}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} margin={{ top: 20, right: 8, left: -10, bottom: 24 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
          <XAxis dataKey="name" tick={{ fontSize: 9, fill: '#94a3b8' }} tickLine={false} axisLine={false}
            angle={-25} textAnchor="end" />
          <YAxis tick={{ fontSize: 9, fill: '#94a3b8' }} tickLine={false} axisLine={false}
            tickFormatter={v => roundAxisLabel(fmt(v))} width={yWidth} />
          <Tooltip content={<CustomTooltip formatter={(v: number, p: any) => fmt(p?.payload?.realValue ?? v)} />} cursor={{ fill: '#f8fafc' }} />
          {/* Invisible base bar — positions each step at its correct cumulative height */}
          <Bar dataKey="base" stackId="wf" fill="transparent" />
          {/* Visible value bar */}
          <Bar dataKey="bar" stackId="wf" radius={[3, 3, 0, 0]} maxBarSize={48}
            name="Amount"
            fill={CHART_COLORS.teal}
          >
            {chartData.map((d, i) => (
              <Cell key={i} fill={d.isTotal ? CHART_COLORS.navy : (d.realValue === 0 ? CHART_COLORS.gray : CHART_COLORS.teal)} />
            ))}
            <LabelList
              dataKey="realValue"
              position="top"
              formatter={(v: number) => roundAxisLabel(fmt(v))}
              style={{ fontSize: 9, fill: '#475569', fontWeight: 600 }}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
};
