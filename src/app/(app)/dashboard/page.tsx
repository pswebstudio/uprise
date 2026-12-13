import Link from "next/link";
import { ArrowDownLeft, ArrowRight, ArrowUpRight, Flame, Plus, Sparkles, Sun, Target, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { desc, eq } from "drizzle-orm";
import { AccomplishedForm, RoutineCheck } from "@/components/checkins";
import { Ring } from "@/components/charts";
import { Card, EmptyState, Progress } from "@/components/ui";
import { batchQueries, db } from "@/db";
import { cashFlowEntries, shareHoldings, shareTransactions } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { loadSnapshot } from "@/lib/data";
import { fmtLong, greeting, nowHM, relativeDay, startOfMonth } from "@/lib/dates";
import { summarizePortfolio } from "@/lib/investments";
import { dayCompletion, disciplineScore, ix } from "@/lib/metrics";

export const metadata = { title: "Home" };

const money = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signed = (n: number) => `${n >= 0 ? "+" : "-"}₹${money(Math.abs(n))}`;

export default async function DashboardPage() {
  const user = await requireUser();
  const snap = await loadSnapshot(user);
  const { today } = snap;
  const day = dayCompletion(snap, today);
  const score = disciplineScore(snap);
  const index = ix(snap);
  const [holdings, transactions, cashRows] = await batchQueries([
    () => db.select().from(shareHoldings).where(eq(shareHoldings.userId, user.id)),
    () => db.select().from(shareTransactions).where(eq(shareTransactions.userId, user.id)),
    () =>
      db
        .select()
        .from(cashFlowEntries)
        .where(eq(cashFlowEntries.userId, user.id))
        .orderBy(desc(cashFlowEntries.entryDate), desc(cashFlowEntries.createdAt)),
  ] as const);

  const portfolio = summarizePortfolio(holdings, transactions);
  const active = portfolio.holdings.filter((h) => h.quantityHeld > 0.0001);
  const topHoldings = [...active].sort((a, b) => b.currentValue - a.currentValue).slice(0, 5);
  const up = portfolio.totalUnrealizedPnl >= 0;

  const monthStart = startOfMonth(today);
  let monthIn = 0, monthOut = 0, todayIn = 0, todayOut = 0;
  for (const c of cashRows) {
    if (c.entryDate === today) (c.type === "income" ? (todayIn += c.amount) : (todayOut += c.amount));
    if (c.entryDate >= monthStart && c.entryDate <= today) (c.type === "income" ? (monthIn += c.amount) : (monthOut += c.amount));
  }

  const pct = day.pct === null ? 0 : Math.round(day.pct * 100);
  const schedule = [...day.routine.items].sort((a, b) => a.startTime.localeCompare(b.startTime)).slice(0, 5);
  const goals = snap.goals.filter((g) => g.status === "active").sort((a, b) => (a.targetDate ?? "9999").localeCompare(b.targetDate ?? "9999")).slice(0, 3);
  const hour = Number(nowHM(snap.tz).slice(0, 2));
  const firstName = user.fullName.split(" ")[0];

  return (
    <div className="space-y-5 sm:space-y-6">
      <div>
        <h1 className="text-[26px] font-bold leading-tight tracking-tight sm:text-3xl">
          {greeting(hour)}, {firstName}
        </h1>
        <p className="mt-1 text-sm text-muted">{fmtLong(today)} · Here&apos;s your money first, then your day.</p>
      </div>

      {/* ── Portfolio hero (the Groww moment) ── */}
      <section className="card overflow-hidden !border-transparent bg-gradient-to-br from-accent to-[#008f6a] text-white shadow-[0_16px_36px_-16px_rgba(0,179,134,.55)]">
        <div className="p-5 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[13px] font-semibold uppercase tracking-wider text-white/75">Total portfolio value</p>
              <p className="mt-1 text-[34px] font-bold leading-none tabular-nums tracking-tight sm:text-[42px]">₹{money(portfolio.totalCurrentValue)}</p>
              <p className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-sm font-bold tabular-nums">
                {up ? <TrendingUp size={15} /> : <TrendingDown size={15} />}
                {signed(portfolio.totalUnrealizedPnl)} ({up ? "+" : ""}{portfolio.totalPnlPct.toFixed(2)}%) overall
              </p>
            </div>
            <div className="flex gap-2">
              <Link href="/investments" className="btn !border-transparent bg-white !text-[#007a5b] shadow-none hover:!bg-white/90">View portfolio</Link>
              <Link href="/investments" className="btn !border-white/40 bg-transparent !text-white shadow-none hover:!bg-white/10" aria-label="Add a share"><Plus size={16} /><span className="hidden sm:inline">Add share</span></Link>
            </div>
          </div>
          <div className="mt-6 grid grid-cols-3 gap-3 border-t border-white/25 pt-4 text-center sm:text-left">
            {[
              { label: "Invested", value: `₹${money(portfolio.totalInvested)}` },
              { label: "Today's P&L", value: signed(portfolio.todayPnl) },
              { label: "XIRR", value: portfolio.xirrPct !== null ? `${portfolio.xirrPct}%` : "—" },
            ].map((s) => (
              <div key={s.label}>
                <p className="text-[11.5px] font-semibold uppercase tracking-wider text-white/70">{s.label}</p>
                <p className="mt-0.5 truncate text-[15px] font-bold tabular-nums sm:text-lg">{s.value}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Holdings preview ── */}
      <Card
        title="Your shares"
        action={active.length > 0 ? <Link href="/investments" className="inline-flex items-center gap-1 text-sm font-semibold text-accent">See all <ArrowRight size={14} /></Link> : undefined}
      >
        {active.length === 0 ? (
          <EmptyState icon={TrendingUp} title="No shares yet" text="Add your first share or import a broker statement. It takes under a minute." action={<Link href="/investments" className="btn btn-primary"><Plus size={15} /> Add a share</Link>} />
        ) : (
          <ul className="-mx-2 divide-y divide-line">
            {topHoldings.map((h) => (
              <li key={h.id}>
                <Link href="/investments" className="flex items-center gap-3 rounded-2xl px-2 py-3 transition hover:bg-surface2">
                  <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-accent-soft text-[13px] font-bold text-accent">{h.symbol.slice(0, 2).toUpperCase()}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{h.companyName || h.symbol}</span>
                    <span className="block text-[13px] text-muted tabular-nums">{h.quantityHeld} shares · avg ₹{money(h.avgBuyPrice)}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-bold tabular-nums">₹{money(h.currentValue)}</span>
                    <span className={`block text-[13px] font-semibold tabular-nums ${h.unrealizedPnl >= 0 ? "pnl-up" : "pnl-down"}`}>
                      {signed(h.unrealizedPnl)} ({h.unrealizedPnlPct >= 0 ? "+" : ""}{h.unrealizedPnlPct.toFixed(1)}%)
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* ── Quick actions ── */}
      <div className="grid grid-cols-4 gap-2 sm:gap-3">
        {[
          { href: "/investments", label: "Portfolio", icon: TrendingUp },
          { href: "/cash-flow", label: "Cash Flow", icon: Wallet },
          { href: "/today", label: "My Day", icon: Sun },
          { href: "/coach", label: "AI Coach", icon: Sparkles },
        ].map((a) => (
          <Link key={a.href} href={a.href} className="card flex flex-col items-center gap-1.5 px-2 py-4 text-center transition hover:!border-accent/50 sm:flex-row sm:justify-center sm:gap-2.5 sm:py-3.5">
            <span className="grid size-9 place-items-center rounded-full bg-accent-soft text-accent"><a.icon size={17} /></span>
            <span className="text-[12.5px] font-bold leading-tight sm:text-sm">{a.label}</span>
          </Link>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-5 lg:gap-6">
        {/* ── Today, compact ── */}
        <div className="space-y-5 lg:col-span-3">
          <Card title="Today" action={<Link href="/today" className="inline-flex items-center gap-1 text-sm font-semibold text-accent">Open My Day <ArrowRight size={14} /></Link>}>
            <div className="mb-4 flex items-center gap-4">
              <Ring value={pct} size={76} stroke={8} label={`${pct}%`} />
              <div className="text-sm text-muted">
                <p><span className="font-bold text-fg">{day.done}/{day.due}</span> done today</p>
                {score.hasData && <p className="mt-0.5">Discipline score <span className="font-bold text-fg">{score.score}/100</span></p>}
                <p className="mt-0.5 inline-flex items-center gap-1"><Flame size={13} className="text-warn" /> Keep the streak going</p>
              </div>
            </div>
            {schedule.length === 0 ? (
              <p className="text-sm text-muted">Nothing scheduled for today. <Link href="/routine" className="font-semibold text-accent">Build your routine</Link></p>
            ) : (
              <div className="space-y-2">
                {schedule.map((i) => (
                  <RoutineCheck key={i.id} date={today} r={{ id: i.id, title: i.title, startTime: i.startTime, durationMin: i.durationMin, priority: i.priority, done: index.itemDone.has(`${i.id}|${today}`) }} />
                ))}
              </div>
            )}
          </Card>

          <Card title="What did I accomplish today?">
            <AccomplishedForm initial={index.journalByDate.get(today)?.accomplished ?? ""} />
          </Card>
        </div>

        <div className="space-y-5 lg:col-span-2">
          {/* ── Month cash ── */}
          <Card title="Money this month" action={<Link href="/cash-flow" className="text-sm font-semibold text-accent">Open</Link>}>
            <p className={`text-[26px] font-bold tabular-nums ${monthIn - monthOut >= 0 ? "pnl-up" : "pnl-down"}`}>{signed(monthIn - monthOut)}</p>
            <div className="mt-3 space-y-1.5 text-sm">
              <p className="flex items-center justify-between"><span className="inline-flex items-center gap-1.5 text-muted"><ArrowUpRight size={14} className="text-accent" />In</span><span className="font-semibold tabular-nums">+₹{money(monthIn)}</span></p>
              <p className="flex items-center justify-between"><span className="inline-flex items-center gap-1.5 text-muted"><ArrowDownLeft size={14} className="text-danger" />Out</span><span className="font-semibold tabular-nums">-₹{money(monthOut)}</span></p>
              <p className="border-t border-line pt-1.5 text-[13px] text-muted">Today: <span className="font-semibold text-fg tabular-nums">{signed(todayIn - todayOut)}</span></p>
            </div>
          </Card>

          {/* ── Goals ── */}
          <Card title="Goals" action={<Link href="/goals" className="text-sm font-semibold text-accent">All goals</Link>}>
            {goals.length === 0 ? (
              <p className="text-sm text-muted">No active goals yet. <Link href="/goals" className="font-semibold text-accent">Set one</Link> and watch it grow here.</p>
            ) : (
              <ul className="space-y-4">
                {goals.map((g) => (
                  <li key={g.id}>
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold"><Target size={14} className="shrink-0 text-accent" /><span className="truncate">{g.title}</span></span>
                      <span className="shrink-0 text-[13px] text-muted">{g.targetDate ? relativeDay(g.targetDate, today) : "No date"}</span>
                    </div>
                    <Progress value={g.progress} className="mt-2" />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
