import Link from "next/link";
import { ArrowDownLeft, ArrowRight, ArrowUpRight, Flame, PieChart, Plus, Target, TrendingDown, TrendingUp } from "lucide-react";
import { asc, desc, eq } from "drizzle-orm";
import { RoutineCheck } from "@/components/checkins";
import { Ring, TrendArea } from "@/components/charts";
import { Card, EmptyState } from "@/components/ui";
import { batchQueries, db } from "@/db";
import { cashFlowEntries, investmentGoals, mutualFundHoldings, mutualFundTransactions, netWorthSnapshots, shareHoldings, shareTransactions } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { loadSnapshot } from "@/lib/data";
import { fmtDate, fmtLong, greeting, nowHM, startOfMonth } from "@/lib/dates";
import { summarizePortfolio } from "@/lib/investments";
import { summarizeMutualFunds } from "@/lib/mutual-funds";
import { Progress } from "@/components/ui";
import { dayCompletion, ix, overallStreak } from "@/lib/metrics";

export const metadata = { title: "Home" };

const money = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signed = (n: number) => `${n >= 0 ? "+" : "-"}₹${money(Math.abs(n))}`;

export default async function DashboardPage() {
  const user = await requireUser();
  const snap = await loadSnapshot(user);
  const { today } = snap;
  const day = dayCompletion(snap, today);
  const index = ix(snap);
  const [holdings, transactions, cashRows, mfHoldings, mfTransactions, invGoals, nwSnapshots] = await batchQueries([
    () => db.select().from(shareHoldings).where(eq(shareHoldings.userId, user.id)),
    () => db.select().from(shareTransactions).where(eq(shareTransactions.userId, user.id)),
    () =>
      db
        .select()
        .from(cashFlowEntries)
        .where(eq(cashFlowEntries.userId, user.id))
        .orderBy(desc(cashFlowEntries.entryDate), desc(cashFlowEntries.createdAt)),
    () => db.select().from(mutualFundHoldings).where(eq(mutualFundHoldings.userId, user.id)),
    () => db.select().from(mutualFundTransactions).where(eq(mutualFundTransactions.userId, user.id)),
    () => db.select().from(investmentGoals).where(eq(investmentGoals.userId, user.id)).orderBy(desc(investmentGoals.createdAt)).limit(1),
    () => db.select().from(netWorthSnapshots).where(eq(netWorthSnapshots.userId, user.id)).orderBy(asc(netWorthSnapshots.snapshotDate)),
  ] as const);

  const portfolio = summarizePortfolio(holdings, transactions);
  const mf = summarizeMutualFunds(mfHoldings, mfTransactions);
  const mfActive = mf.holdings.filter((h) => h.unitsHeld > 0.0001);
  const active = portfolio.holdings.filter((h) => h.quantityHeld > 0.0001);
  const topHoldings = [...active].sort((a, b) => (b.currentValue ?? -1) - (a.currentValue ?? -1)).slice(0, 5);
  const up = portfolio.totalUnrealizedPnl >= 0;

  const monthStart = startOfMonth(today);
  let monthIn = 0, monthOut = 0, todayIn = 0, todayOut = 0;
  for (const c of cashRows) {
    if (c.entryDate === today) (c.type === "income" ? (todayIn += c.amount) : (todayOut += c.amount));
    if (c.entryDate >= monthStart && c.entryDate <= today) (c.type === "income" ? (monthIn += c.amount) : (monthOut += c.amount));
  }

  // ── Net worth (priced shares + priced funds + cash tracked in Cash Flow) ──
  const cashSaved = cashRows.reduce((a, c) => a + (c.type === "income" ? c.amount : -c.amount), 0);
  const sharesValue = portfolio.pricedCount > 0 ? portfolio.totalCurrentValue : 0;
  const mfValue = mf.pricedCount > 0 ? mf.totalCurrentValue : 0;
  const netWorth = sharesValue + mfValue + cashSaved;
  const hasMoney = portfolio.pricedCount > 0 || mf.pricedCount > 0 || cashRows.length > 0;
  const streak = overallStreak(snap);
  const unpricedTotal = portfolio.unpricedCount + mf.unpricedCount;

  // ── Goal bar: investment goal first, else first life goal ──
  const lifeGoal = snap.goals.filter((g) => g.status === "active").sort((a, b) => (a.targetDate ?? "9999").localeCompare(b.targetDate ?? "9999"))[0];
  const invGoal = invGoals[0];
  const goalBar = invGoal
    ? { label: invGoal.title, current: sharesValue + mfValue, target: invGoal.targetAmount, pct: Math.min(100, Math.round(((sharesValue + mfValue) / invGoal.targetAmount) * 100)), href: "/investments" }
    : lifeGoal
      ? { label: lifeGoal.title, current: null as number | null, target: null as number | null, pct: Math.round(lifeGoal.progress), href: "/goals" }
      : null;

  // ── Stale / missing prices reminder ──
  const staleCutoff = new Date(`${today}T00:00:00Z`).getTime() - 7 * 86400000;
  const isStale = (iso: string | null) => !iso || new Date(iso).getTime() < staleCutoff;
  const staleShares = portfolio.holdings.filter((h) => h.quantityHeld > 0.0001 && isStale(h.marketPriceUpdatedAt)).length;
  const staleFunds = mf.holdings.filter((h) => h.unitsHeld > 0.0001 && isStale(h.navUpdatedAt)).length;
  const staleTotal = staleShares + staleFunds;

  // ── Record today's net-worth snapshot, then build the growth series ──
  const sharesSnapValue = active.length === 0 ? 0 : portfolio.unpricedCount === 0 ? portfolio.totalCurrentValue : null;
  const mfSnapValue = mfActive.length === 0 ? 0 : mf.unpricedCount === 0 ? mf.totalCurrentValue : null;
  const snapTotal = (sharesSnapValue ?? 0) + (mfSnapValue ?? 0) + cashSaved;
  const snapComplete = sharesSnapValue !== null && mfSnapValue !== null;
  if (hasMoney) {
    await db
      .insert(netWorthSnapshots)
      .values({ userId: user.id, snapshotDate: today, sharesValue: sharesSnapValue, mfValue: mfSnapValue, cashSaved, total: snapTotal, complete: snapComplete })
      .onConflictDoUpdate({
        target: [netWorthSnapshots.userId, netWorthSnapshots.snapshotDate],
        set: { sharesValue: sharesSnapValue, mfValue: mfSnapValue, cashSaved, total: snapTotal, complete: snapComplete },
      });
  }
  const seriesByDate = new Map<string, number>();
  for (const s of nwSnapshots) seriesByDate.set(s.snapshotDate, s.total);
  // Historical points from cash history (cash is known for every past date).
  const cashAsc = [...cashRows].sort((a, b) => a.entryDate.localeCompare(b.entryDate));
  let cumCash = 0;
  const cumByDate = new Map<string, number>();
  for (const c of cashAsc) { cumCash += c.type === "income" ? c.amount : -c.amount; cumByDate.set(c.entryDate, cumCash); }
  const snapDates = nwSnapshots.map((s) => s.snapshotDate);
  for (const [date, cum] of cumByDate) {
    if (seriesByDate.has(date)) continue;
    const prior = [...nwSnapshots].reverse().find((s) => s.snapshotDate <= date);
    const priorInvest = prior ? (prior.sharesValue ?? 0) + (prior.mfValue ?? 0) : 0;
    if (prior || snapDates.length === 0) seriesByDate.set(date, Math.round((cum + priorInvest) * 100) / 100);
  }
  if (hasMoney) seriesByDate.set(today, snapTotal);
  const nwSeries = [...seriesByDate.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-90)
    .map(([date, total]) => ({ label: fmtDate(date), total }));

  const pct = day.pct === null ? 0 : Math.round(day.pct * 100);
  const schedule = [...day.routine.items].sort((a, b) => a.startTime.localeCompare(b.startTime)).slice(0, 5);
  const hour = Number(nowHM(snap.tz).slice(0, 2));
  const firstName = user.fullName.split(" ")[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-[26px]">
            {greeting(hour)}, {firstName}
          </h1>
          <p className="mt-0.5 text-sm text-muted">{fmtLong(today)}</p>
        </div>
        <div className="flex items-center gap-2 text-xs font-semibold">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 tabular-nums">
            <Flame size={14} className="text-accent" /> {streak.current} day streak
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 tabular-nums">
            Today {pct}%
          </span>
        </div>
      </div>

      {/* ── Groww-style 2-column layout: main left + investments/tools right ── */}
      <div className="grid gap-6 lg:grid-cols-[1fr_340px] lg:items-start">
        <div className="min-w-0 space-y-6">
          {/* ── Goal progress ── */}
          {goalBar ? (
            <Link href={goalBar.href} className="card card-interactive block p-5">
              <div className="flex items-center justify-between gap-3">
                <p className="inline-flex min-w-0 items-center gap-2 text-sm font-bold"><Target size={16} className="shrink-0 text-accent" /><span className="truncate">{goalBar.label}</span></p>
                <span className="shrink-0 text-xs font-bold tabular-nums text-accent">{goalBar.pct}% done</span>
              </div>
              <Progress value={goalBar.pct} className="mt-3" />
              <p className="mt-2 text-xs text-muted tabular-nums">
                {goalBar.current !== null && goalBar.target !== null
                  ? `₹${money(goalBar.current)} of ₹${money(goalBar.target)}${goalBar.current < goalBar.target ? ` · ₹${money(goalBar.target - goalBar.current)} to go` : " · goal reached!"}`
                  : "Tap to see your goal and next steps."}
              </p>
            </Link>
          ) : (
        <Link href="/goals" className="card flex items-center gap-4 p-5 transition hover:!border-accent/50 sm:px-6">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-accent-soft text-accent"><Target size={20} /></span>
          <span className="min-w-0 flex-1">
            <span className="block font-bold">Set a money goal</span>
            <span className="block text-sm text-muted">e.g. “Grow my investments to ₹5 lakh”, then watch this bar move every day.</span>
          </span>
          <ArrowRight size={18} className="shrink-0 text-accent" />
        </Link>
      )}

      {/* ── Price reminder ── */}
      {staleTotal > 0 && (
        <div className="card flex flex-wrap items-center gap-3 !border-warn/40 bg-warn/10 p-4 sm:px-5" role="status">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-warn/20 text-warn font-bold">{staleTotal}</span>
          <div className="min-w-0 flex-1">
            <p className="font-bold">Add today&apos;s price</p>
            <p className="text-sm text-muted">
              {staleTotal} holding{staleTotal === 1 ? "" : "s"} need{staleTotal === 1 ? "s" : ""} a fresh price{staleShares > 0 && staleFunds > 0 ? " (shares + funds)" : staleShares > 0 ? " (shares)" : " (funds)"} so your total stays correct.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {staleShares > 0 && <Link href="/investments" className="btn btn-primary btn-sm">Update share prices</Link>}
            {staleFunds > 0 && <Link href="/mutual-funds" className="btn btn-ghost btn-sm">Update fund NAVs</Link>}
          </div>
        </div>
      )}

      {/* Mutual funds */}
      <Link href="/mutual-funds" className="card flex items-center gap-4 p-5 transition hover:!border-accent/50 sm:p-6">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-accent-soft text-accent"><PieChart size={22} /></span>
        <span className="min-w-0 flex-1">
          <span className="block font-bold">Mutual Funds</span>
          <span className="block text-sm text-muted">
            {mfActive.length === 0
              ? "No funds yet, tap to add your first fund."
              : mf.pricedCount > 0
                ? `Worth ₹${money(mf.totalCurrentValue)} · paid ₹${money(mf.totalInvested)} · ${signed(mf.totalUnrealizedPnl)}`
                : `Paid ₹${money(mf.totalInvested)} · add NAVs to see profit/loss`}
          </span>
        </span>
        <ArrowRight size={18} className="shrink-0 text-accent" />
      </Link>

      {/* ── Growth chart ── */}
      <Card title="Your total money over time">
        {nwSeries.length >= 2 ? (
          <TrendArea data={nwSeries} series={[{ key: "total", name: "Total money (₹)" }]} height={190} unit="" />
        ) : (
          <p className="text-sm text-muted">
            Your growth line will appear here after a few days. Add prices regularly and check back, from tomorrow, each day adds a point.
            {cashRows.length > 0 ? " Tip: add a cash entry today to start the line." : " Tip: add a share, fund, or cash entry to start the line."}
          </p>
        )}
      </Card>

      {/* Your shares */}
      <Card
        title="Your shares"
        action={active.length > 0 ? <Link href="/investments" className="inline-flex items-center gap-1 text-sm font-semibold text-accent">See all <ArrowRight size={14} /></Link> : undefined}
      >
        {active.length === 0 ? (
          <EmptyState icon={TrendingUp} title="No shares yet" text="Tap below and add the share name, how many you bought, and the price you paid." action={<Link href="/investments" className="btn btn-primary"><Plus size={15} /> Add a share</Link>} />
        ) : (
          <ul className="-mx-2 divide-y divide-line">
            {topHoldings.map((h) => (
              <li key={h.id}>
                <Link href="/investments" className="flex items-center gap-3 rounded-2xl px-2 py-3 transition hover:bg-surface2">
                  <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-accent-soft text-[13px] font-bold text-accent">{h.symbol.slice(0, 2).toUpperCase()}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{h.companyName || h.symbol}</span>
                    <span className="block text-[13px] text-muted tabular-nums">{h.quantityHeld} shares · you paid ₹{money(h.avgBuyPrice)} each</span>
                  </span>
                  <span className="shrink-0 text-right">
                    {h.currentValue !== null && h.unrealizedPnl !== null ? (
                      <>
                        <span className="block font-bold tabular-nums">₹{money(h.currentValue)}</span>
                        <span className={`block text-[13px] font-semibold tabular-nums ${h.unrealizedPnl >= 0 ? "pnl-up" : "pnl-down"}`}>{signed(h.unrealizedPnl)}</span>
                      </>
                    ) : (
                      <span className="block text-[13px] font-semibold text-warn">Add price</span>
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="grid gap-5 lg:grid-cols-2 lg:gap-6">
        <Card title="Today" action={<Link href="/today" className="inline-flex items-center gap-1 text-sm font-semibold text-accent">My Day <ArrowRight size={14} /></Link>}>
          <div className="mb-4 flex items-center gap-4">
            <Ring value={pct} size={72} stroke={8} label={`${pct}%`} />
            <p className="text-sm text-muted"><span className="font-bold text-fg">{day.done}/{day.due}</span> done today</p>
          </div>
          {schedule.length === 0 ? (
            <p className="text-sm text-muted">Nothing scheduled today. <Link href="/today" className="font-semibold text-accent">Open My Day</Link></p>
          ) : (
            <div className="space-y-2">
              {schedule.map((i) => (
                <RoutineCheck key={i.id} date={today} r={{ id: i.id, title: i.title, startTime: i.startTime, durationMin: i.durationMin, priority: i.priority, done: index.itemDone.has(`${i.id}|${today}`) }} />
              ))}
            </div>
          )}
        </Card>

        <Card title="Money this month" action={<Link href="/cash-flow" className="text-sm font-semibold text-accent">Open Cash Flow</Link>}>
          <p className={`text-[26px] font-bold tabular-nums ${monthIn - monthOut >= 0 ? "pnl-up" : "pnl-down"}`}>{signed(monthIn - monthOut)}</p>
          <div className="mt-3 space-y-1.5 text-sm">
            <p className="flex items-center justify-between"><span className="inline-flex items-center gap-1.5 text-muted"><ArrowUpRight size={14} className="text-accent" />Came in</span><span className="font-semibold tabular-nums">+₹{money(monthIn)}</span></p>
            <p className="flex items-center justify-between"><span className="inline-flex items-center gap-1.5 text-muted"><ArrowDownLeft size={14} className="text-danger" />Went out</span><span className="font-semibold tabular-nums">-₹{money(monthOut)}</span></p>
            <p className="border-t border-line pt-1.5 text-[13px] text-muted">Today: <span className="font-semibold text-fg tabular-nums">{signed(todayIn - todayOut)}</span></p>
          </div>
        </Card>
      </div>
        </div>

        {/* ── Right column: Your investments + Products & Tools (Groww style) ── */}
        <aside className="space-y-6 lg:sticky lg:top-20">
          <div>
            <h2 className="mb-3 text-base font-bold tracking-tight">Your investments</h2>
            <div className="card p-5">
              <p className="text-xs font-medium text-muted">Current</p>
              <p className="mt-1 text-2xl font-bold tabular-nums tracking-tight">
                {hasMoney ? `₹${money(netWorth)}` : "N/A"}
              </p>
              <div className="mt-4 space-y-2.5 border-t border-line pt-4 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-muted">Shares</span>
                  <span className="font-semibold tabular-nums">{portfolio.pricedCount > 0 ? `₹${money(sharesValue)}` : "N/A"}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted">Mutual Funds</span>
                  <span className="font-semibold tabular-nums">{mf.pricedCount > 0 ? `₹${money(mfValue)}` : "N/A"}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted">Cash saved</span>
                  <span className="font-semibold tabular-nums">{cashRows.length > 0 ? `₹${money(cashSaved)}` : "N/A"}</span>
                </div>
                {portfolio.pricedCount > 0 && (
                  <div className="flex items-center justify-between border-t border-line pt-2.5">
                    <span className="text-muted">Total returns</span>
                    <span className={`font-semibold tabular-nums ${up ? "pnl-up" : "pnl-down"}`}>
                      {signed(portfolio.totalUnrealizedPnl)}
                    </span>
                  </div>
                )}
              </div>
              {unpricedTotal > 0 && (
                <p className="mt-3 text-xs text-muted">
                  {unpricedTotal} holding{unpricedTotal === 1 ? "" : "s"} without a price.
                </p>
              )}
              <Link href="/investments" className="btn btn-primary mt-4 w-full">
                Open Portfolio
              </Link>
            </div>
          </div>

          <div>
            <h2 className="mb-3 text-base font-bold tracking-tight">Products &amp; Tools</h2>
            <div className="card divide-y divide-line overflow-hidden">
              <Link href="/investments" className="flex items-center justify-between px-4 py-3.5 text-sm font-semibold transition hover:bg-surface2">
                <span className="inline-flex items-center gap-3"><TrendingUp size={17} className="text-accent" />Stocks &amp; ETFs</span>
                <span className="rounded-md bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent">{active.length}</span>
              </Link>
              <Link href="/mutual-funds" className="flex items-center justify-between px-4 py-3.5 text-sm font-semibold transition hover:bg-surface2">
                <span className="inline-flex items-center gap-3"><PieChart size={17} className="text-accent" />Mutual Funds</span>
                <span className="rounded-md bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent">{mfActive.length}</span>
              </Link>
              <Link href="/cash-flow" className="flex items-center justify-between px-4 py-3.5 text-sm font-semibold transition hover:bg-surface2">
                <span className="inline-flex items-center gap-3"><Plus size={17} className="text-accent" />Cash Flow</span>
                <ArrowRight size={15} className="text-muted" />
              </Link>
              <Link href="/habits" className="flex items-center justify-between px-4 py-3.5 text-sm font-semibold transition hover:bg-surface2">
                <span className="inline-flex items-center gap-3"><Flame size={17} className="text-accent" />Daily Habits</span>
                <ArrowRight size={15} className="text-muted" />
              </Link>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
