import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Bars, Heatmap } from "@/components/charts";
import { Card, PageHeader, Stat, Tabs } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { loadSnapshot } from "@/lib/data";
import { addDays, addMonths, dateRange, endOfMonth, fmtDate, startOfMonth, startOfWeek } from "@/lib/dates";
import { habitCount, habitDone, habitRate, habitStreak } from "@/lib/metrics";

const PERIODS = ["daily", "weekly", "monthly", "yearly"] as const;

export default async function HabitDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ period?: string }> }) {
  const { id } = await params;
  const { period: p } = await searchParams;
  const period = (PERIODS as readonly string[]).includes(p ?? "") ? (p as (typeof PERIODS)[number]) : "daily";
  const user = await requireUser();
  const snap = await loadSnapshot(user);
  const h = snap.habits.find((x) => x.id === id);
  if (!h) notFound();
  const { today } = snap;
  const streak = habitStreak(snap, h);
  const total = snap.habitLogs.filter((l) => l.habitId === h.id).length;
  const pct = (a: string, b: string) => {
    const r = habitRate(snap, h, a, b);
    return r.pct === null ? null : Math.round(r.pct * 100);
  };
  const r30 = pct(addDays(today, -29), today);
  const rAll = pct(h.startDate, today);

  let chart: { label: string; value: number | null }[] = [];
  let unit = "%";
  let title = "";
  if (period === "daily") {
    title = "Last 30 days";
    unit = h.frequency === "daily" && h.targetCount > 1 ? ` ${h.unit ?? ""}`.trimEnd() : "";
    chart = dateRange(addDays(today, -29), today).map((d) => ({ label: fmtDate(d), value: h.frequency === "daily" && h.targetCount > 1 ? habitCount(snap, h, d) : habitDone(snap, h, d) ? 1 : 0 }));
  } else if (period === "weekly") {
    title = "Weekly completion · last 12 weeks";
    const cur = startOfWeek(today, snap.weekStart);
    chart = Array.from({ length: 12 }, (_, i) => {
      const ws = addDays(cur, -7 * (11 - i));
      return { label: fmtDate(ws), value: pct(ws, addDays(ws, 6)) };
    });
  } else {
    title = period === "monthly" ? "Monthly completion · last 12 months" : "Year at a glance";
    chart = Array.from({ length: 12 }, (_, i) => {
      const ms = addMonths(startOfMonth(today), -(11 - i));
      return { label: fmtDate(ms, { month: "short" }), value: pct(ms, endOfMonth(ms)) };
    });
  }

  const heat = dateRange(addDays(today, -363), today).map((d) => ({ date: d, pct: d < h.startDate ? null : habitDone(snap, h, d) ? 100 : habitCount(snap, h, d) > 0 ? 40 : 0 }));

  return (
    <div>
      <Link href="/habits" className="mb-3 inline-flex items-center gap-1 text-[12px] text-muted hover:text-fg">
        <ArrowLeft size={13} /> All habits
      </Link>
      <PageHeader title={h.name} subtitle={`${h.category} · ${h.frequency === "daily" ? (h.targetCount > 1 ? `${h.targetCount} ${h.unit ?? "times"} daily` : "Daily") : `${h.targetCount} days per week`} · started ${fmtDate(h.startDate, { month: "short", day: "numeric", year: "numeric" })}`} />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Current streak" value={`${streak.current}${streak.unit === "week" ? "w" : "d"}`} sub={`Best ${streak.best}`} tone="warn" />
        <Stat label="Last 30 days" value={r30 === null ? "N/A" : `${r30}%`} sub="completion rate" tone="accent" />
        <Stat label="All time" value={rAll === null ? "N/A" : `${rAll}%`} sub="since start" />
        <Stat label="Check-ins" value={total} sub="total logged" />
      </div>
      <Tabs current={period} tabs={PERIODS.map((k) => ({ key: k, label: k[0].toUpperCase() + k.slice(1), href: `/habits/${h.id}?period=${k}` }))} />
      <div className="grid gap-6">
        <Card title={title}>
          <Bars data={chart} series={[{ key: "value", name: period === "daily" ? "Logged" : "Completion" }]} unit={period === "daily" ? unit : "%"} height={240} />
        </Card>
        {(period === "yearly" || period === "monthly") && (
          <Card title="Past 52 weeks">
            <Heatmap cells={heat} weekStart={snap.weekStart} label="done" />
          </Card>
        )}
      </div>
    </div>
  );
}
