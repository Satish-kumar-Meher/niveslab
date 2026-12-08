import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { date, monthYear } from '../lib/format';

export const COLORS = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)'];
const DASHES = ['', '7 3', '2 3', '10 3 2 3', '4 4'];
const axis = { stroke: 'rgb(var(--sub))', fontSize: 12, tickLine: false, axisLine: false } as const;
const grid = <CartesianGrid stroke="rgb(var(--line))" strokeDasharray="3 4" vertical={false} />;
const tip = {
  contentStyle: { background: 'rgb(var(--card))', border: '1px solid rgb(var(--line))', borderRadius: 10, fontSize: 13 },
  labelStyle: { color: 'rgb(var(--sub))' }, itemStyle: { color: 'rgb(var(--fg))' },
};
export type Series = { key: string; name: string; color?: string };
type Row = Record<string, number | string | null>;

/** Line chart over `x`. With `time`, x holds day numbers and is spaced proportionally. */
export function Lines({ data, series, format, height = 320, x = 'd', time = true, area = false, reference }: {
  data: Row[]; series: Series[]; format: (v: number) => string; height?: number; x?: string; time?: boolean; area?: boolean; reference?: number;
}) {
  const Chart = area ? AreaChart : LineChart;
  return (
    <div role="img" aria-label={`Chart of ${series.map((s) => s.name).join(', ')}`}>
      <ResponsiveContainer width="100%" height={height}>
        <Chart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          {grid}
          <XAxis dataKey={x} {...axis} minTickGap={32} {...(time ? { type: 'number' as const, domain: ['dataMin', 'dataMax'], tickFormatter: monthYear } : {})} />
          <YAxis {...axis} width={70} tickFormatter={format} domain={['auto', 'auto']} />
          <Tooltip {...tip} labelFormatter={(v) => (time ? date(Number(v)) : String(v))} formatter={(v) => format(Number(v))} />
          {series.length > 1 && <Legend wrapperStyle={{ fontSize: 13 }} />}
          {reference !== undefined && <ReferenceLine y={reference} stroke="rgb(var(--sub))" strokeDasharray="4 4" />}
          {series.map((s, i) => {
            const color = s.color ?? COLORS[i % COLORS.length];
            const common = { key: s.key, dataKey: s.key, name: s.name, stroke: color, strokeWidth: 2, dot: false, isAnimationActive: false, connectNulls: true, type: 'linear' as const };
            return area
              ? <Area {...common} fill={color} fillOpacity={i === 0 ? 0.16 : 0.05} />
              : <Line {...common} strokeDasharray={DASHES[i % DASHES.length]} />;
          })}
        </Chart>
      </ResponsiveContainer>
    </div>
  );
}

export function Bars({ data, x, series, format, height = 280, signed = false, horizontal = false }: {
  data: Row[]; x: string; series: Series[]; format: (v: number) => string; height?: number; signed?: boolean; horizontal?: boolean;
}) {
  return (
    <div role="img" aria-label={`Bar chart of ${series.map((s) => s.name).join(', ')}`}>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} layout={horizontal ? 'vertical' : 'horizontal'} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={2}>
          {grid}
          {horizontal ? (
            <>
              <XAxis type="number" {...axis} tickFormatter={format} />
              <YAxis type="category" dataKey={x} {...axis} width={120} />
            </>
          ) : (
            <>
              <XAxis dataKey={x} {...axis} />
              <YAxis {...axis} width={70} tickFormatter={format} />
            </>
          )}
          <Tooltip {...tip} cursor={{ fill: 'rgb(var(--muted))' }} formatter={(v) => format(Number(v))} />
          {series.length > 1 && <Legend wrapperStyle={{ fontSize: 13 }} />}
          {series.map((s, i) => (
            <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color ?? COLORS[i % COLORS.length]} radius={horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]} isAnimationActive={false}>
              {signed && data.map((r, j) => <Cell key={j} fill={Number(r[s.key]) >= 0 ? 'rgb(var(--up))' : 'rgb(var(--down))'} />)}
            </Bar>
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
