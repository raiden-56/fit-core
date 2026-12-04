// Chart primitives (Recharts). Single-series charts use brand ink with a lime-tinted fill;
// multi-series charts use the validated categorical order below – never cycled, never by rank.
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useState } from 'react';
import { Table2, BarChart3 } from 'lucide-react';
import { Card, CardHeader, EmptyState, cn } from './index';

export const SERIES = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300'];
const INK = '#101827';
const GRID = '#e8ecf1';
const AXIS = { fontSize: 11, fill: '#64748b' };

function TooltipBox({ active, payload, label, format = (v) => v }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lift">
      {label && <p className="mb-1 font-semibold text-ink">{label}</p>}
      {payload.map((p) => (
        <p key={p.dataKey} className="flex items-center gap-2 text-slate-600">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color || p.payload?.fill }} />
          {p.name}: <span className="font-semibold text-ink">{format(p.value)}</span>
        </p>
      ))}
    </div>
  );
}

/** Card with a chart ↔ table toggle (accessible alternative to the visual). */
export function ChartCard({ title, subtitle, data, columns, children, action, height = 260, className }) {
  const [table, setTable] = useState(false);
  const empty = !data?.length || data.every((d) => columns.slice(1).every((c) => !d[c.key]));
  return (
    <Card className={cn('flex flex-col', className)}>
      <CardHeader title={title} subtitle={subtitle} action={
        <div className="flex items-center gap-1">
          {action}
          {columns && <button onClick={() => setTable((t) => !t)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-ink" aria-label={table ? 'Show chart' : 'Show data table'} title={table ? 'Show chart' : 'Show data table'}>{table ? <BarChart3 className="h-4 w-4" /> : <Table2 className="h-4 w-4" />}</button>}
        </div>
      } />
      <div className="flex-1 p-3 pt-4">
        {empty ? <EmptyState title="No data yet" body="This chart fills in as activity is recorded." className="py-8" />
          : table ? (
            <div className="max-h-[300px] overflow-auto scrollbar-thin">
              <table className="w-full text-sm"><thead className="text-xs text-slate-500"><tr>{columns.map((c) => <th key={c.key} className="px-2 py-1.5 text-left font-semibold">{c.header}</th>)}</tr></thead>
                <tbody>{data.map((d, i) => <tr key={i} className="border-t border-slate-100">{columns.map((c) => <td key={c.key} className="px-2 py-1.5">{c.format ? c.format(d[c.key]) : d[c.key]}</td>)}</tr>)}</tbody></table>
            </div>
          ) : <div style={{ height }}>{children}</div>}
      </div>
    </Card>
  );
}

export function TrendArea({ data, x = 'month', y = 'value', name = 'Value', format = (v) => v, axisFormat }) {
  const id = `g-${y}-${name.replace(/\W/g, '')}`;
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
        <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#c6ff4d" stopOpacity={0.55} /><stop offset="100%" stopColor="#c6ff4d" stopOpacity={0.02} /></linearGradient></defs>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey={x} tick={AXIS} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={16} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={axisFormat || format} width={56} />
        <Tooltip content={<TooltipBox format={format} />} cursor={{ stroke: INK, strokeDasharray: '3 3' }} />
        <Area type="monotone" dataKey={y} name={name} stroke={INK} strokeWidth={2} fill={`url(#${id})`} activeDot={{ r: 5, fill: '#c6ff4d', stroke: INK, strokeWidth: 2 }} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function Bars({ data, x = 'month', bars = [{ key: 'value', name: 'Value' }], format = (v) => v, layout = 'horizontal', stacked }) {
  const vertical = layout === 'vertical';
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout={vertical ? 'vertical' : 'horizontal'} margin={{ top: 8, right: 8, left: vertical ? 8 : -8, bottom: 0 }} barGap={2}>
        <CartesianGrid stroke={GRID} vertical={vertical} horizontal={!vertical} />
        {vertical ? <><XAxis type="number" tick={AXIS} tickLine={false} axisLine={false} tickFormatter={format} /><YAxis type="category" dataKey={x} tick={AXIS} tickLine={false} axisLine={false} width={110} /></>
          : <><XAxis dataKey={x} tick={AXIS} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={8} /><YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={format} width={56} /></>}
        <Tooltip content={<TooltipBox format={format} />} cursor={{ fill: 'rgba(198,255,77,0.18)' }} />
        {bars.length > 1 && <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />}
        {bars.map((b, i) => (
          <Bar key={b.key} dataKey={b.key} name={b.name} stackId={stacked ? 's' : undefined} fill={bars.length === 1 ? INK : SERIES[i]} radius={stacked && i < bars.length - 1 ? 0 : vertical ? [0, 4, 4, 0] : [4, 4, 0, 0]} maxBarSize={32} stroke="#fff" strokeWidth={stacked ? 2 : 0} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function Lines({ data, x = 'month', lines, format = (v) => v }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey={x} tick={AXIS} tickLine={false} axisLine={false} minTickGap={16} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={format} width={56} domain={['auto', 'auto']} />
        <Tooltip content={<TooltipBox format={format} />} />
        {lines.length > 1 && <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />}
        {lines.map((l, i) => <Line key={l.key} type="monotone" dataKey={l.key} name={l.name} stroke={lines.length === 1 ? INK : SERIES[i]} strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 6, fill: '#c6ff4d', stroke: INK }} connectNulls />)}
      </LineChart>
    </ResponsiveContainer>
  );
}

export function Donut({ data, format = (v) => v, center }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <div className="flex h-full flex-col items-center gap-4 sm:flex-row">
      <div className="relative h-full min-h-[180px] w-full sm:w-1/2">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="90%" paddingAngle={2} stroke="#fff" strokeWidth={2}>
              {data.map((d, i) => <Cell key={d.name} fill={SERIES[i % SERIES.length]} />)}
            </Pie>
            <Tooltip content={<TooltipBox format={format} />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><p className="text-xl font-extrabold text-ink">{center ?? format(total)}</p><p className="text-[11px] text-slate-500">total</p></div>
      </div>
      <ul className="w-full space-y-2 sm:w-1/2">
        {data.slice(0, 6).map((d, i) => (
          <li key={d.name} className="flex items-center justify-between gap-2 text-sm">
            <span className="flex min-w-0 items-center gap-2 text-slate-600"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: SERIES[i] }} /><span className="truncate">{d.name}</span></span>
            <span className="font-semibold text-ink">{format(d.value)} <span className="text-xs font-normal text-slate-400">{total ? Math.round((d.value / total) * 100) : 0}%</span></span>
          </li>
        ))}
      </ul>
    </div>
  );
}
