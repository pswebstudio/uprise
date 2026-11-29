"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const tip = {
  contentStyle: {
    background: "var(--surface2)",
    border: "1px solid var(--line)",
    borderRadius: 10,
    fontSize: 12,
    color: "var(--fg)",
    boxShadow: "0 8px 24px rgba(0,0,0,.25)",
  },
  labelStyle: { color: "var(--muted)", marginBottom: 2 },
  itemStyle: { color: "var(--fg)" },
  cursor: { stroke: "var(--line)", fill: "var(--accent-soft)" },
};

const axis = { stroke: "var(--line)", tickLine: false, axisLine: false, tick: { fill: "var(--muted)", fontSize: 11 } } as const;

export const PALETTE = ["var(--accent)", "var(--info)", "var(--warn)", "var(--danger)", "#a78bfa"];

type Series = { key: string; name: string; color?: string };

export function TrendArea({ data, xKey = "label", series, height = 220, domain, unit = "" }: { data: Record<string, unknown>[]; xKey?: string; series: Series[]; height?: number; domain?: [number, number]; unit?: string }) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
          <defs>
            {series.map((s, i) => (
              <linearGradient key={s.key} id={`g-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={s.color ?? PALETTE[i]} stopOpacity={0.28} />
                <stop offset="100%" stopColor={s.color ?? PALETTE[i]} stopOpacity={0} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey={xKey} {...axis} minTickGap={24} />
          <YAxis {...axis} domain={domain} width={44} tickFormatter={(v) => `${v}${unit}`} />
          <Tooltip {...tip} formatter={(v) => `${v}${unit}`} />
          {series.map((s, i) => (
            <Area key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color ?? PALETTE[i]} strokeWidth={2} fill={`url(#g-${s.key})`} connectNulls dot={false} />
          ))}
          {series.length > 1 && <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Bars({ data, xKey = "label", series, height = 220, unit = "", stacked, radius = 4 }: { data: Record<string, unknown>[]; xKey?: string; series: Series[]; height?: number; unit?: string; stacked?: boolean; radius?: number }) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
          <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey={xKey} {...axis} minTickGap={12} />
          <YAxis {...axis} width={44} allowDecimals={false} tickFormatter={(v) => `${v}${unit}`} />
          <Tooltip {...tip} formatter={(v) => `${v}${unit}`} />
          {series.map((s, i) => (
            <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color ?? PALETTE[i]} radius={[radius, radius, 0, 0]} stackId={stacked ? "a" : undefined} maxBarSize={32} />
          ))}
          {series.length > 1 && <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Lines({ data, xKey = "label", series, height = 220, unit = "", domain }: { data: Record<string, unknown>[]; xKey?: string; series: Series[]; height?: number; unit?: string; domain?: [number, number] }) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
          <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey={xKey} {...axis} minTickGap={24} />
          <YAxis {...axis} width={44} domain={domain} tickFormatter={(v) => `${v}${unit}`} />
          <Tooltip {...tip} formatter={(v) => `${v}${unit}`} />
          {series.map((s, i) => (
            <Line key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color ?? PALETTE[i]} strokeWidth={2} dot={false} connectNulls />
          ))}
          {series.length > 1 && <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Heatmap({ cells, weekStart = 1, label = "completion" }: { cells: { date: string; pct: number | null }[]; weekStart?: number; label?: string }) {
  if (!cells.length) return null;
  const first = new Date(cells[0].date + "T00:00:00Z").getUTCDay();
  const pad = (first - weekStart + 7) % 7;
  const padded: ({ date: string; pct: number | null } | null)[] = [...Array(pad).fill(null), ...cells];
  const cols: (typeof padded)[] = [];
  for (let i = 0; i < padded.length; i += 7) cols.push(padded.slice(i, i + 7));
  const colorFor = (pct: number | null) => (pct === null ? "var(--surface2)" : `color-mix(in srgb, var(--accent) ${Math.round(18 + (pct / 100) * 82)}%, var(--surface2))`);
  return (
    <div>
      <div className="overflow-x-auto pb-1">
        <div className="flex gap-[3px]">
          {cols.map((col, ci) => (
            <div key={ci} className="flex flex-col gap-[3px]">
              {col.map((c, ri) => (
                <div key={ri} title={c ? `${c.date}: ${c.pct === null ? "no data" : c.pct + "% " + label}` : ""} className="size-3 rounded-[3px]" style={{ background: c ? colorFor(c.pct) : "transparent" }} />
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2 flex items-center justify-end gap-1.5 text-[11px] text-muted">
        Less
        {[null, 20, 45, 70, 100].map((p, i) => (
          <span key={i} className="size-3 rounded-[3px]" style={{ background: colorFor(p) }} />
        ))}
        More
      </div>
    </div>
  );
}

export function Ring({ value, size = 96, stroke = 8, label, sub }: { value: number; size?: number; stroke?: number; label?: string; sub?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface2)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--accent)" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c - (v / 100) * c} style={{ transition: "stroke-dashoffset .6s ease" }} />
      </svg>
      <div className="absolute text-center leading-tight">
        <div className="text-xl font-semibold tabular-nums">{label ?? Math.round(v)}</div>
        {sub && <div className="text-[10.5px] text-muted">{sub}</div>}
      </div>
    </div>
  );
}
