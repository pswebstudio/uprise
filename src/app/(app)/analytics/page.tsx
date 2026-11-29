import Link from "next/link";
import { Bars, Heatmap, Lines, TrendArea } from "@/components/charts";
import { Card, Delta, PageHeader, Progress, Tabs } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { loadSnapshot, type Snap } from "@/lib/data";
import { addDays, addMonths, daysBetween, dateRange, endOfMonth, fmtDate, startOfMonth, startOfWeek } from "@/lib/dates";
import { avgPct, consistencySeries, dayRoutine, habitRate, ix, periodProductivity } from "@/lib/metrics";

export const metadata = { title: "Analytics" };

function stats(snap: Snap, from: string, to: string) {
  const p = periodProductivity(snap, from, to);
  const days = dateRange(from, to).filter((d) => d <= snap.today);
  let planned = 0;
  let done = 0;
  for (const d of days) {
    const r = dayRoutine(snap, d);
    planned += r.planned;
    done += r.done;
  }
  return {
    completion: avgPct(consistencySeries(snap, from, to)) ?? 0,
    checkins: snap.habitLogs.filter((l) => l.logDate >= from && l.logDate <= to).length,
    focusH: Math.round((p.focusMin / 60) * 10) / 10,
    tasks: p.tasksDone,
    journal: p.journalDays,
    incidents: snap.incidents.filter((i) => i.kind === "incident" && i.day >= from && i.day <= to).length,
    routine: planned ? Math.round((done / planned) * 100) : 0,
  };
}

const RANGES = [14, 30, 90];

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ range?: string; compare?: string }> }) {
  const sp = await searchParams;
  const range = RANGES.includes(Number(sp.range)) ? Number(sp.range) : 30;
  const compare = sp.compare === "month" ? "month" : "week";
  const user = await requireUser();
  const snap = await loadSnapshot(user);
  const { today, weekStart } = snap;
  const index = ix(snap);

  /* comparison */
  let curFrom: string, prevFrom: string, elapsed: number, curLabel: string, prevLabel: string;
  if (compare === "week") {
    curFrom = startOfWeek(today, weekStart);
    prevFrom = addDays(curFrom, -7);
    elapsed = daysBetween(curFrom, today);
    curLabel = "This week";
    prevLabel = "Last week";
  } else {
    curFrom = startOfMonth(today);
    prevFrom = addMonths(curFrom, -1);
    elapsed = daysBetween(curFrom, today);
    curLabel = "This month";
    prevLabel = "Last month";
  }
  const prevTo = (() => {
    const t = addDays(prevFrom, elapsed);
    return compare === "month" && t > endOfMonth(prevFrom) ? endOfMonth(prevFrom) : t;
  })();
  const cur = stats(snap, curFrom, today);
  const prev = stats(snap, prevFrom, prevTo);
  const rows: { label: string; key: keyof typeof cur; suffix: string; invert?: boolean }[] = [
    { label: "Average daily completion", key: "completion", suffix: "%" },
    { label: "Routine adherence", key: "routine", suffix: "%" },
    { label: "Habit check-ins", key: "checkins", suffix: "" },
    { label: "Focus hours", key: "focusH", suffix: "h" },
    { label: "Tasks completed", key: "tasks", suffix: "" },
    { label: "Journal days", key: "journal", suffix: "" },
    { label: "Bad-habit incidents", key: "incidents", suffix: "", invert: true },
  ];

  /* series */
  const from = addDays(today, -(range - 1));
  const daily = consistencySeries(snap, from, today);
  const consistency = daily.map((d) => ({ label: fmtDate(d.date), pct: d.pct }));
  const routineSeries = dateRange(from, today).map((d) => {
    const r = dayRoutine(snap, d);
    return { label: fmtDate(d), pct: r.planned ? Math.round((r.done / r.planned) * 100) : null };
  });
  const focusSeries = dateRange(from, today).map((d) => ({ label: fmtDate(d), hours: Math.round(((index.focusByDay.get(d)?.minutes ?? 0) / 60) * 10) / 10 }));

  const thisWs = startOfWeek(today, weekStart);
  const weeks = Array.from({ length: 12 }, (_, i) => addDays(thisWs, -7 * (11 - i)));
  const weeklyRates = weeks.map((ws) => ({ label: fmtDate(ws), pct: avgPct(consistencySeries(snap, ws, addDays(ws, 6) > today ? today : addDays(ws, 6))) ?? 0 }));
  const weeklyTasks = weeks.map((ws) => ({ label: fmtDate(ws), tasks: periodProductivity(snap, ws, addDays(ws, 6)).tasksDone, focus: Math.round((periodProductivity(snap, ws, addDays(ws, 6)).focusMin / 60) * 10) / 10 }));

  const habits = snap.habits.filter((h) => !h.archived);
  const mStart = startOfMonth(today);
  const pMStart = addMonths(mStart, -1);
  const monthly = habits.map((h) => {
    const a = habitRate(snap, h, mStart, today).pct;
    const b = habitRate(snap, h, pMStart, endOfMonth(pMStart)).pct;
    return { label: h.name.length > 14 ? h.name.slice(0, 13) + "…" : h.name, thisMonth: a === null ? 0 : Math.round(a * 100), lastMonth: b === null ? 0 : Math.round(b * 100) };
  });

  const last8 = weeks.slice(-8);
  const habitTrend = last8.map((ws) => ({ label: fmtDate(ws), checkins: snap.habitLogs.filter((l) => l.logDate >= ws && l.logDate <= addDays(ws, 6)).length }));
  const bad = snap.bad.filter((b) => !b.archived);
  const badTrend = last8.map((ws) => {
    const row: Record<string, string | number> = { label: fmtDate(ws) };
    for (const b of bad) row[b.id] = snap.incidents.filter((i) => i.badHabitId === b.id && i.kind === "incident" && i.day >= ws && i.day <= addDays(ws, 6)).length;
    return row;
  });

  const heat = dateRange(addDays(thisWs, -7 * 25), today).map((d) => ({ date: d, pct: consistencySeries(snap, d, d)[0].pct }));

  const goalsDone = snap.goals.filter((g) => g.status === "completed").length;
  const goalsActive = snap.goals.filter((g) => g.status === "active");

  return (
    <div>
      <PageHeader
        title="Analytics"
        subtitle="Trends over time, with honest comparisons."
        actions={
          <div className="inline-flex rounded-[9px] border border-line bg-bg p-0.5">
            {RANGES.map((r) => (
              <Link key={r} href={`/analytics?range=${r}&compare=${compare}`} className={`rounded-[7px] px-3 py-1 text-[12px] font-medium ${range === r ? "bg-surface2 text-fg" : "text-muted hover:text-fg"}`}>
                {r}d
              </Link>
            ))}
          </div>
        }
      />

      <Card title="Performance comparison" className="mb-6" action={<span className="text-[11.5px] text-muted">Same number of elapsed days</span>}>
        <Tabs current={compare} tabs={[{ key: "week", label: "This week vs last", href: `/analytics?range=${range}&compare=week` }, { key: "month", label: "This month vs last", href: `/analytics?range=${range}&compare=month` }]} />
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-left text-[11.5px] uppercase tracking-wide text-muted">
                <th className="pb-2 font-medium">Metric</th>
                <th className="pb-2 text-right font-medium">{curLabel}</th>
                <th className="pb-2 text-right font-medium">{prevLabel}</th>
                <th className="pb-2 text-right font-medium">Change</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.key}>
                  <td className="py-2.5">{r.label}</td>
                  <td className="py-2.5 text-right font-semibold tabular-nums">
                    {cur[r.key]}
                    {r.suffix}
                  </td>
                  <td className="py-2.5 text-right tabular-nums text-muted">
                    {prev[r.key]}
                    {r.suffix}
                  </td>
                  <td className="py-2.5 text-right">
                    <Delta current={cur[r.key]} previous={prev[r.key]} suffix={r.suffix} invert={r.invert} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title={`Daily consistency · ${range} days`} className="lg:col-span-2">
          <TrendArea data={consistency} series={[{ key: "pct", name: "Completion" }]} domain={[0, 100]} unit="%" />
        </Card>
        <Card title="Weekly completion rate · 12 weeks">
          <Bars data={weeklyRates} series={[{ key: "pct", name: "Avg completion" }]} unit="%" />
        </Card>
        <Card title="Routine adherence">
          <Lines data={routineSeries} series={[{ key: "pct", name: "Adherence", color: "var(--info)" }]} unit="%" domain={[0, 100]} />
        </Card>
        <Card title="Monthly habit performance" className="lg:col-span-2">
          {monthly.length ? <Bars data={monthly} series={[{ key: "lastMonth", name: "Last month", color: "var(--line)" }, { key: "thisMonth", name: "This month" }]} unit="%" height={240} /> : <p className="text-[13px] text-muted">Add habits to see monthly performance.</p>}
        </Card>
        <Card title="Positive habit trend · check-ins per week">
          <TrendArea data={habitTrend} series={[{ key: "checkins", name: "Check-ins" }]} />
        </Card>
        <Card title="Bad habit frequency · incidents per week">
          {bad.length ? (
            <Lines data={badTrend} series={bad.map((b, i) => ({ key: b.id, name: b.name, color: ["var(--warn)", "var(--danger)", "var(--info)", "#a78bfa"][i % 4] }))} />
          ) : (
            <p className="text-[13px] text-muted">Track a bad habit to see its trend.</p>
          )}
        </Card>
        <Card title="Focus hours">
          <Bars data={focusSeries} series={[{ key: "hours", name: "Focus" }]} unit="h" />
        </Card>
        <Card title="Productivity trend · tasks per week">
          <Bars data={weeklyTasks} series={[{ key: "tasks", name: "Tasks completed", color: "var(--info)" }]} />
        </Card>
        <Card title="Consistency heatmap · 26 weeks" className="lg:col-span-2">
          <Heatmap cells={heat} weekStart={weekStart} />
        </Card>
        <Card title={`Goals · ${goalsDone} completed, ${goalsActive.length} active`} className="lg:col-span-2">
          {goalsActive.length === 0 ? (
            <p className="text-[13px] text-muted">No active goals.</p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {goalsActive.map((g) => (
                <div key={g.id}>
                  <div className="mb-1.5 flex justify-between text-[13px]">
                    <span className="truncate">{g.title}</span>
                    <span className="text-muted tabular-nums">{g.progress}%</span>
                  </div>
                  <Progress value={g.progress} />
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
