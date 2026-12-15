"use client";

import { useMemo, useState } from "react";
import * as XLSX from "xlsx";
import {
  Activity,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  IndianRupee,
  Plus,
  RefreshCw,
  Search,
  Target,
  TrendingDown,
  TrendingUp,
  Upload,
} from "lucide-react";
import {
  addTransaction,
  confirmStatementImport,
  deleteBrokerAccount,
  deleteHolding,
  deleteInvestmentGoal,
  deleteTransaction,
  deleteWatchlistItem,
  refreshMarketPrices,
  resetAllInvestments,
  rollbackStatementImport,
  saveBrokerAccount,
  saveHolding,
  saveInvestmentGoal,
  saveWatchlistItem,
  updateCurrentPrice,
} from "@/actions/investments";
import { Bars, TrendArea } from "@/components/charts";
import { DeleteButton, Field, Modal, Submit, formToObject, useRun, useToast } from "@/components/client-ui";
import { Card, EmptyState, PnlText, Progress, Stat } from "@/components/ui";
import { addDays, fmtDate } from "@/lib/dates";
import { SUPPORTED_BROKERS, type ImportPreview } from "@/lib/investment-import";
import type { BrokerAccount, HoldingSummary, PortfolioSummary } from "@/lib/investments";
import type { MarketDataStatus } from "@/lib/market-data";

type TxRow = {
  id: string;
  holdingId: string;
  symbol: string;
  companyName: string;
  brokerName: string;
  type: string;
  quantity: number;
  price: number;
  brokerage: number;
  taxes: number;
  splitRatio: number | null;
  exDate: string | null;
  tradeDate: string;
  sourceRef: string | null;
  notes: string | null;
};

type WatchlistRow = {
  id: string;
  symbol: string;
  companyName: string;
  exchange: string;
  sector: string;
  currentPrice: number | null;
  targetPrice: number | null;
  alertPrice: number | null;
  notes: string | null;
};

type GoalRow = {
  id: string;
  title: string;
  goalType: string;
  targetAmount: number;
  monthlyContribution: number;
  targetDate: string | null;
  notes: string | null;
};

type ImportRow = {
  id: string;
  broker: string;
  fileName: string;
  fileType: string;
  statementType: string;
  totalRows: number;
  importedCount: number;
  skippedCount: number;
  failedCount: number;
  createdAt: string;
};

type SnapshotRow = {
  id: string;
  snapshotDate: string;
  investedAmount: number;
  marketValue: number;
  realizedPnl: number;
  unrealizedPnl: number;
};

type TabKey = "holdings" | "transactions" | "analytics" | "watchlist" | "goals" | "import";

const money = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signedMoney = (n: number) => `${n >= 0 ? "+" : "-"}₹${money(Math.abs(n))}`;

function ShareLogo({ symbol, companyName }: { symbol: string; companyName: string }) {
  const [failed, setFailed] = useState(false);
  const initials = symbol.replace(/[^A-Z0-9]/gi, "").slice(0, 2).toUpperCase() || "SH";
  if (failed) {
    return (
      <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent-soft text-[11px] font-bold tracking-wide text-accent">
        {initials}
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/api/stock-logo?symbol=${encodeURIComponent(symbol)}`}
      alt={`${companyName || symbol} logo`}
      width={32}
      height={32}
      loading="lazy"
      onError={() => setFailed(true)}
      className="size-8 shrink-0 rounded-lg border border-line bg-white object-contain p-0.5"
    />
  );
}

export function InvestmentsManager({
  portfolio,
  transactions,
  brokers,
  watchlist,
  goals,
  imports,
  snapshots,
  today,
  xirrLocked = false,
  marketStatus = { connected: false, providerName: "None configured", message: "Market API: Not Connected" },
}: {
  portfolio: PortfolioSummary;
  transactions: TxRow[];
  brokers: BrokerAccount[];
  watchlist: WatchlistRow[];
  goals: GoalRow[];
  imports: ImportRow[];
  snapshots: SnapshotRow[];
  today: string;
  xirrLocked?: boolean;
  marketStatus?: MarketDataStatus;
}) {
  const { run, pending } = useRun();
  const toast = useToast();

  const [tab, setTab] = useState<TabKey>("holdings");
  const [search, setSearch] = useState("");
  const [brokerFilter, setBrokerFilter] = useState("all");
  const [pnlFilter, setPnlFilter] = useState<"all" | "profit" | "loss">("all");
  const [showClosed, setShowClosed] = useState(false);
  const [sortBy, setSortBy] = useState<"value" | "pnl" | "return" | "invested" | "name">("value");
  const [groupBy, setGroupBy] = useState<"none" | "broker" | "sector">("none");

  const [perfRange, setPerfRange] = useState<"today" | "7d" | "30d" | "90d" | "custom">("today");
  const [perfFrom, setPerfFrom] = useState<string>(addDays(today, -30));
  const [perfTo, setPerfTo] = useState<string>(today);
  const [txFrom, setTxFrom] = useState<string>("");
  const [txTo, setTxTo] = useState<string>("");

  const [holdingModal, setHoldingModal] = useState<{ open: boolean; edit?: HoldingSummary }>({ open: false });
  const [txModal, setTxModal] = useState<{ open: boolean; holdingId?: string; symbol?: string }>({ open: false });
  const [txType, setTxType] = useState<string>("buy");
  const [detailHolding, setDetailHolding] = useState<HoldingSummary | null>(null);
  const [priceEdit, setPriceEdit] = useState<{ id: string; value: string } | null>(null);

  const [brokerModal, setBrokerModal] = useState(false);
  const [watchModal, setWatchModal] = useState(false);
  const [goalModal, setGoalModal] = useState(false);

  const [importBroker, setImportBroker] = useState<string>("Manual / Other");
  const [importAccountId, setImportAccountId] = useState<string>("");
  const [preview, setPreview] = useState<(ImportPreview & { duplicateCount: number; fileName: string }) | null>(null);
  const [uploadingFileName, setUploadingFileName] = useState<string | null>(null);

  const activeHoldingsCount = useMemo(
    () => portfolio.holdings.filter((h) => h.quantityHeld > 0.0001).length,
    [portfolio.holdings],
  );

  const filteredHoldings = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = portfolio.holdings.filter((h) => {
      if (!showClosed && h.quantityHeld <= 0.0001) return false;
      if (pnlFilter === "profit" && (h.unrealizedPnl === null || h.unrealizedPnl <= 0)) return false;
      if (pnlFilter === "loss" && (h.unrealizedPnl === null || h.unrealizedPnl >= 0)) return false;
      if (brokerFilter !== "all" && (h.brokerAccountId ?? "manual") !== brokerFilter) return false;
      if (q && !`${h.symbol} ${h.companyName} ${h.sector} ${h.isin ?? ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === "pnl") return (b.unrealizedPnl ?? -Infinity) - (a.unrealizedPnl ?? -Infinity);
      if (sortBy === "return") return (b.unrealizedPnlPct ?? -Infinity) - (a.unrealizedPnlPct ?? -Infinity);
      if (sortBy === "invested") return b.investedAmount - a.investedAmount;
      if (sortBy === "name") return a.companyName.localeCompare(b.companyName);
      return (b.currentValue ?? -1) - (a.currentValue ?? -1);
    });
  }, [portfolio.holdings, showClosed, pnlFilter, search, brokerFilter, sortBy]);

  const filteredTransactions = useMemo(
    () =>
      transactions.filter((t) => {
        if (txFrom && t.tradeDate < txFrom) return false;
        if (txTo && t.tradeDate > txTo) return false;
        return true;
      }),
    [transactions, txFrom, txTo],
  );

  const recentPerf = useMemo(() => {
    if (perfRange === "today") {
      const hasAnyDayChange = portfolio.holdings.some((h) => h.quantityHeld > 0.0001 && h.previousClose !== null);
      if (!hasAnyDayChange) return { available: false as const, reason: "Previous close market data is unavailable for today's change." };
      const pct = portfolio.totalCurrentValue > 0 ? Math.round((portfolio.todayPnl / portfolio.totalCurrentValue) * 10000) / 100 : 0;
      return {
        available: true as const,
        amount: portfolio.todayPnl,
        pct,
        fromDate: today,
        toDate: today,
        chart: snapshots.slice(-30).map((s) => ({ label: fmtDate(s.snapshotDate), value: Math.round(s.marketValue) })),
      };
    }

    const from =
      perfRange === "7d"
        ? addDays(today, -7)
        : perfRange === "30d"
          ? addDays(today, -30)
          : perfRange === "90d"
            ? addDays(today, -90)
            : perfFrom;
    const to = perfRange === "custom" ? perfTo : today;

    const inRange = snapshots.filter((s) => s.snapshotDate >= from && s.snapshotDate <= to);
    if (inRange.length < 2) {
      return {
        available: false as const,
        reason: `Historical valuation snapshots are unavailable for ${from} to ${to}. Snapshots are recorded daily as you use UPRISE.`,
      };
    }

    const first = inRange[0];
    const last = inRange[inRange.length - 1];
    const startPnl = first.realizedPnl + first.unrealizedPnl;
    const endPnl = last.realizedPnl + last.unrealizedPnl;
    const amount = Math.round((endPnl - startPnl) * 100) / 100;
    const pct = first.marketValue > 0 ? Math.round((amount / first.marketValue) * 10000) / 100 : 0;

    return {
      available: true as const,
      amount,
      pct,
      fromDate: first.snapshotDate,
      toDate: last.snapshotDate,
      chart: inRange.map((s) => ({ label: fmtDate(s.snapshotDate), value: Math.round(s.marketValue) })),
    };
  }, [perfRange, perfFrom, perfTo, today, snapshots, portfolio.holdings, portfolio.todayPnl, portfolio.totalCurrentValue]);

  const groupedHoldings = useMemo(() => {
    if (groupBy === "none") return [{ label: "", items: filteredHoldings }];
    const map = new Map<string, HoldingSummary[]>();
    for (const h of filteredHoldings) {
      const k = groupBy === "broker" ? h.brokerName : h.sector;
      const arr = map.get(k) ?? [];
      arr.push(h);
      map.set(k, arr);
    }
    return Array.from(map.entries()).map(([label, items]) => ({ label, items }));
  }, [filteredHoldings, groupBy]);

  const pricedHoldings = useMemo(
    () => portfolio.holdings.filter((h) => h.quantityHeld > 0.0001 && h.unrealizedPnlPct !== null),
    [portfolio.holdings],
  );
  const bestPerformers = useMemo(
    () => [...pricedHoldings].sort((a, b) => (b.unrealizedPnlPct ?? 0) - (a.unrealizedPnlPct ?? 0)).slice(0, 5),
    [pricedHoldings],
  );
  const worstPerformers = useMemo(
    () => [...pricedHoldings].sort((a, b) => (a.unrealizedPnlPct ?? 0) - (b.unrealizedPnlPct ?? 0)).slice(0, 5),
    [pricedHoldings],
  );

  const handleFilePreview = async (file: File) => {
    setPreview(null);
    setUploadingFileName(file.name);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("broker", importBroker);
      const response = await fetch("/api/share-import/preview", {
        method: "POST",
        body: fd,
      });
      const result = (await response.json().catch(() => null)) as {
        data?: ImportPreview & { duplicateCount: number };
        error?: string;
      } | null;
      if (!response.ok || !result) {
        toast("error", result?.error ?? (response.status === 401 ? "Your session has expired. Please sign in again." : `Upload failed (${response.status}). Please try a smaller CSV/XLSX file.`));
        return;
      }
      if (result.data) {
        setPreview({ ...result.data, fileName: file.name });
      }
    } catch (err) {
      toast("error", err instanceof Error ? err.message : "Failed to upload statement file.");
    } finally {
      setUploadingFileName(null);
    }
  };

  const exportExcelWorkbook = () => {
    const wb = XLSX.utils.book_new();
    const summarySheet = XLSX.utils.json_to_sheet([
      {
        TotalInvested: portfolio.totalInvested,
        CurrentValue: portfolio.totalCurrentValue,
        UnrealizedPnL: portfolio.totalUnrealizedPnl,
        RealizedPnL: portfolio.totalRealizedPnl,
        Dividends: portfolio.totalDividends,
        TotalPnL: portfolio.totalPnl,
        XIRR_Pct: portfolio.xirrPct ?? "N/A",
        CAGR_Pct: portfolio.cagrPct ?? "N/A",
        TodayPnL: portfolio.todayPnl,
      },
    ]);
    XLSX.utils.book_append_sheet(wb, summarySheet, "Summary");
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        portfolio.holdings.map((h) => ({
          Symbol: h.symbol,
          Company: h.companyName,
          Exchange: h.exchange,
          ISIN: h.isin ?? "",
          Sector: h.sector,
          Broker: h.brokerName,
          Quantity: h.quantityHeld,
          AvgBuyPrice: h.avgBuyPrice,
          CurrentPrice: h.currentPrice ?? "",
          Invested: h.investedAmount,
          CurrentValue: h.currentValue ?? "",
          UnrealizedPnL: h.unrealizedPnl ?? "",
          ReturnPct: h.unrealizedPnlPct ?? "",
          RealizedPnL: h.realizedPnl,
          Dividends: h.dividendsReceived,
          AllocationPct: h.allocationPct,
        })),
      ),
      "Holdings",
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        transactions.map((t) => ({
          Date: t.tradeDate,
          Symbol: t.symbol,
          Type: t.type,
          Quantity: t.quantity,
          Price: t.price,
          Brokerage: t.brokerage,
          Taxes: t.taxes,
          Broker: t.brokerName,
          Source: t.sourceRef ?? "",
          Notes: t.notes ?? "",
        })),
      ),
      "Transactions",
    );
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(portfolio.brokers), "Brokers");
    XLSX.writeFile(wb, `uprise-portfolio-${today}.xlsx`);
  };

  const exportCsv = (name: string, rows: Record<string, unknown>[]) => {
    if (rows.length === 0) return;
    const ws = XLSX.utils.json_to_sheet(rows);
    const csv = XLSX.utils.sheet_to_csv(ws);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${name}-${today}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const TABS: { key: TabKey; label: string }[] = [
    { key: "holdings", label: `Shares${activeHoldingsCount ? ` (${activeHoldingsCount})` : ""}` },
    { key: "transactions", label: "Activity" },
    { key: "analytics", label: "Insights" },
    { key: "watchlist", label: `Watchlist${watchlist.length ? ` (${watchlist.length})` : ""}` },
    { key: "goals", label: `Goals${goals.length ? ` (${goals.length})` : ""}` },
    { key: "import", label: "Import" },
  ];

  return (
    <div className="space-y-6">
      {/* Market-data status — never imply a live feed that isn't connected. */}
      <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-muted" role="status">
        <span className={`size-1.5 rounded-full ${marketStatus.connected ? "bg-accent" : "bg-warn"}`} aria-hidden />
        <span>{marketStatus.message}</span>
        {!marketStatus.connected && <span>· Tap a share&rsquo;s price below to enter it manually.</span>}
      </div>

      {/* Portfolio hero — clean white card: one big number, P&L inline, sparkline, key facts. */}
      <section className="card overflow-hidden">
        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[13px] font-medium text-muted">
                Current value{portfolio.pricedCount > 0 && portfolio.unpricedCount > 0 ? ` · ${portfolio.pricedCount} of ${activeHoldingsCount} priced` : ` · ${activeHoldingsCount} share${activeHoldingsCount === 1 ? "" : "s"}`}
              </p>
              <p className="mt-1 text-[34px] font-bold leading-none tabular-nums tracking-tight sm:text-[40px]">
                {portfolio.pricedCount > 0 ? `₹${money(portfolio.totalCurrentValue)}` : "—"}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                {portfolio.pricedCount > 0 ? (
                  <PnlText amount={portfolio.totalUnrealizedPnl} pct={portfolio.totalPnlPct} />
                ) : (
                  <span className="font-medium text-muted">Add prices to see profit/loss</span>
                )}
                {portfolio.holdings.some((h) => h.todayPnl !== null) && (
                  <span className="inline-flex items-center gap-1 text-muted">
                    Today <PnlText amount={portfolio.todayPnl} />
                  </span>
                )}
                {portfolio.xirrPct !== null && <span className="text-muted tabular-nums">{portfolio.xirrPct}%/yr</span>}
                {xirrLocked && (
                  <a href="/pricing" className="tabular-nums font-medium text-accent hover:underline" title="XIRR analytics is a Pro feature">XIRR · Pro</a>
                )}
              </div>
              {portfolio.unpricedCount > 0 && (
                <p className="mt-1.5 text-[12.5px] text-warn">{portfolio.unpricedCount} share{portfolio.unpricedCount === 1 ? "" : "s"} without a price — excluded, never estimated.</p>
              )}
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              {portfolio.holdings.length > 0 && marketStatus.connected && (
                <button
                  type="button" disabled={pending}
                  className="btn btn-sm"
                  onClick={() => run(() => refreshMarketPrices(), undefined, (res) => {
                    if (!res) return;
                    toast(res.failed > 0 && res.updated === 0 ? "error" : "success",
                      res.failed > 0 ? (res.updated === 0 && res.message ? res.message : `Updated ${res.updated} price(s); ${res.failed} failed.`) : `Updated ${res.updated} market price(s).`);
                  })}
                >
                  <RefreshCw size={14} className={pending ? "animate-spin" : ""} /> Refresh
                </button>
              )}
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setHoldingModal({ open: true })}>
                <Plus size={15} /> Add share
              </button>
            </div>
          </div>

          {portfolio.pricedCount > 0 && snapshots.length >= 2 && (
            <div className="mt-4 -mb-1">
              <TrendArea data={snapshots.slice(-90).map((s) => ({ label: fmtDate(s.snapshotDate), value: Math.round(s.marketValue) }))} series={[{ key: "value", name: "Portfolio value" }]} height={110} />
            </div>
          )}

          <div className="mt-5 grid grid-cols-2 border-t border-line pt-4 sm:grid-cols-4">
            {[
              { label: "Invested", value: `₹${money(portfolio.totalInvested)}`, tone: "" },
              { label: "Total P&L", value: portfolio.pricedCount > 0 ? signedMoney(portfolio.totalPnl) : "—", tone: portfolio.pricedCount > 0 ? (portfolio.totalPnl >= 0 ? "pnl-up" : "pnl-down") : "" },
              { label: "Realised P&L", value: signedMoney(portfolio.totalRealizedPnl), tone: portfolio.totalRealizedPnl >= 0 ? "pnl-up" : "pnl-down" },
              { label: "Shares held", value: String(activeHoldingsCount), tone: "" },
            ].map((s, i) => (
              <div key={s.label} className={`px-3 py-1 ${i > 0 ? "border-l border-line/70" : ""} ${i === 2 ? "border-l-0 sm:border-l" : ""}`}>
                <p className="text-[11.5px] font-medium uppercase tracking-wider text-muted">{s.label}</p>
                <p className={`mt-0.5 truncate text-[15px] font-bold tabular-nums sm:text-base ${s.tone}`}>{s.value}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Tabs — pill rail, scrolls sideways on mobile */}
      <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 py-0.5 sm:mx-0 sm:px-0">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            aria-pressed={tab === t.key}
            className={`whitespace-nowrap rounded-full px-4 py-2.5 text-sm font-semibold transition ${
              tab === t.key ? "bg-accent text-accent-fg shadow-sm" : "bg-surface text-muted ring-1 ring-line hover:text-fg"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: HOLDINGS */}
      {tab === "holdings" && (
        <Card title="Your shares">
          <div className="mb-4 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative min-w-[180px] flex-1">
                <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search shares…"
                  className="input !rounded-full pl-10"
                  aria-label="Search shares"
                />
              </div>
              <select value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)} className="input !rounded-full w-40" aria-label="Sort holdings">
                <option value="value">Sort: Value</option>
                <option value="pnl">Sort: P&amp;L</option>
                <option value="return">Sort: Return %</option>
                <option value="invested">Sort: Invested</option>
                <option value="name">Sort: Company</option>
              </select>
            </div>
            <details>
              <summary className="cursor-pointer text-[13px] font-semibold text-muted hover:text-fg">More filters</summary>
              <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
                <select value={brokerFilter} onChange={(e) => setBrokerFilter(e.target.value)} className="input !rounded-full w-44" aria-label="Filter by broker">
                  <option value="all">All brokers</option>
                  <option value="manual">Manual</option>
                  {brokers.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.broker} ({b.accountLabel})
                    </option>
                  ))}
                </select>
                <select value={pnlFilter} onChange={(e) => setPnlFilter(e.target.value as typeof pnlFilter)} className="input !rounded-full w-44" aria-label="Filter by profit or loss">
                  <option value="all">P&amp;L: All</option>
                  <option value="profit">Profitable only</option>
                  <option value="loss">Loss-making only</option>
                </select>
                <select value={groupBy} onChange={(e) => setGroupBy(e.target.value as typeof groupBy)} className="input !rounded-full w-40" aria-label="Group holdings">
                  <option value="none">Group: None</option>
                  <option value="broker">Group: Broker</option>
                  <option value="sector">Group: Sector</option>
                </select>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[13px] text-muted">
                  <input type="checkbox" checked={showClosed} onChange={(e) => setShowClosed(e.target.checked)} className="size-4 accent-[var(--accent)]" />
                  Show closed (0 qty)
                </label>
              </div>
            </details>
          </div>

          {filteredHoldings.length === 0 ? (
            <EmptyState
              icon={TrendingUp}
              title="No holdings yet"
              text="Add a stock manually or import a broker statement in Import & Reports."
              action={
                <div className="flex gap-2">
                  <button type="button" className="btn btn-ghost" onClick={() => setTab("import")}>
                    <Upload size={14} /> Import statement
                  </button>
                  <button type="button" className="btn btn-primary" onClick={() => setHoldingModal({ open: true })}>
                    <Plus size={14} /> Add share
                  </button>
                </div>
              }
            />
          ) : (
            <div className="space-y-6">
              {groupedHoldings.map((grp) => (
                <div key={grp.label || "all"}>
                  {grp.label && <p className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-muted">{grp.label}</p>}
                  {/* Mobile: tappable cards instead of a squeezed table */}
                  <ul className="divide-y divide-line lg:hidden">
                    {grp.items.map((h) => (
                      <li key={h.id}>
                        <button type="button" onClick={() => setDetailHolding(h)} className="flex w-full items-center gap-3 py-3.5 text-left">
                          <ShareLogo symbol={h.symbol} companyName={h.companyName} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-semibold">{h.companyName || h.symbol}</span>
                            <span className="block text-[12.5px] text-muted tabular-nums">{h.quantityHeld} sh · avg ₹{money(h.avgBuyPrice)}</span>
                          </span>
                          <span className="shrink-0 text-right">
                            {h.currentValue !== null && h.unrealizedPnl !== null && h.unrealizedPnlPct !== null ? (
                              <>
                                <span className="block font-bold tabular-nums">₹{money(h.currentValue)}</span>
                                <span className={`block text-[12.5px] font-semibold tabular-nums ${h.unrealizedPnl >= 0 ? "pnl-up" : "pnl-down"}`}>
                                  {signedMoney(h.unrealizedPnl)} ({h.unrealizedPnlPct >= 0 ? "+" : ""}{h.unrealizedPnlPct.toFixed(1)}%)
                                </span>
                              </>
                            ) : (
                              <span className="block text-[12.5px] font-semibold text-warn">No price — tap to add</span>
                            )}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  <div className="hidden overflow-x-auto lg:block">
                    <table className="w-full min-w-[880px] text-left text-[13px]">
                      <thead>
                        <tr className="border-b border-line text-[11px] uppercase tracking-wide text-muted">
                          <th className="pb-2.5 font-medium">Share</th>
                          <th className="pb-2.5 text-right font-medium" title="How many shares you own">Qty</th>
                          <th className="pb-2.5 text-right font-medium" title="Average price you paid per share">Avg. buy</th>
                          <th className="pb-2.5 text-right font-medium" title="Latest price — tap to enter it">LTP</th>
                          <th className="pb-2.5 text-right font-medium" title="Total money you paid">Invested</th>
                          <th className="pb-2.5 text-right font-medium" title="Shares × price today">Returns value</th>
                          <th className="pb-2.5 text-right font-medium" title="Worth today minus what you paid">P&amp;L</th>
                          <th className="pb-2.5 text-right font-medium" title="Share of your total portfolio value">% of total</th>
                          <th className="pb-2.5 text-right font-medium">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {grp.items.map((h) => {
                          const editingPrice = priceEdit?.id === h.id;
                          const gain = (h.unrealizedPnl ?? 0) >= 0;
                          return (
                            <tr key={h.id} className="hover:bg-surface2/40">
                              <td className="py-3 pr-3">
                                <div className="flex items-center gap-2.5">
                                  <ShareLogo symbol={h.symbol} companyName={h.companyName} />
                                  <div>
                                    <button
                                      type="button"
                                      onClick={() => setDetailHolding(h)}
                                      className="flex items-center gap-1.5 text-left font-medium hover:text-accent"
                                    >
                                      <span>{h.companyName}</span>
                                      <span className="rounded bg-surface2 px-1.5 py-0.5 text-[10.5px] font-semibold text-muted">{h.symbol}</span>
                                    </button>
                                    <p className="text-[11px] text-muted">
                                      {h.exchange} · {h.sector} · {h.brokerName}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 text-right tabular-nums">{h.quantityHeld}</td>
                              <td className="py-3 text-right tabular-nums text-muted">₹{money(h.avgBuyPrice)}</td>
                              <td className="py-3 text-right tabular-nums">
                                {editingPrice ? (
                                  <form
                                    className="inline-flex items-center justify-end gap-1"
                                    onSubmit={(e) => {
                                      e.preventDefault();
                                      run(
                                        () => updateCurrentPrice({ holdingId: h.id, currentPrice: priceEdit.value }),
                                        "Price updated",
                                        () => setPriceEdit(null),
                                      );
                                    }}
                                  >
                                    <input
                                      type="number"
                                      step="0.01"
                                      min="0"
                                      autoFocus
                                      value={priceEdit.value}
                                      onChange={(e) => setPriceEdit({ id: h.id, value: e.target.value })}
                                      className="input h-7 w-24 px-2 text-right text-[12px]"
                                    />
                                    <button type="submit" disabled={pending} className="btn btn-primary btn-sm h-7 px-2 text-[11px]">
                                      Save
                                    </button>
                                    <button type="button" className="btn btn-ghost btn-sm h-7 px-2 text-[11px]" onClick={() => setPriceEdit(null)}>
                                      Cancel
                                    </button>
                                  </form>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setPriceEdit({ id: h.id, value: h.currentPrice !== null ? String(h.currentPrice) : "" })}
                                    className="inline-flex flex-col items-end rounded px-1.5 py-0.5 hover:bg-surface2"
                                    title={h.marketPriceUpdatedAt ? `Updated ${new Date(h.marketPriceUpdatedAt).toLocaleString("en-IN")}${h.marketPriceSource ? ` · ${h.marketPriceSource}` : ""}` : "Click to set price"}
                                  >
                                    {h.currentPrice !== null ? (
                                      <>
                                        <span>₹{money(h.currentPrice)}</span>
                                        <span className="text-[10px] text-muted">
                                          {h.marketPriceUpdatedAt
                                            ? `${new Date(h.marketPriceUpdatedAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}${h.marketPriceSource ? ` · ${h.marketPriceSource}` : ""}`
                                            : "manual"}
                                        </span>
                                      </>
                                    ) : (
                                      <span className="font-semibold text-warn">Add price</span>
                                    )}
                                  </button>
                                )}
                              </td>
                              <td className="py-3 text-right tabular-nums">₹{money(h.investedAmount)}</td>
                              <td className="py-3 text-right font-medium tabular-nums">{h.currentValue !== null ? `₹${money(h.currentValue)}` : "—"}</td>
                              <td className={`py-3 text-right font-medium tabular-nums ${gain ? "text-accent" : "text-danger"}`}>
                                {h.unrealizedPnl !== null && h.unrealizedPnlPct !== null ? (
                                  <>
                                    <div>{signedMoney(h.unrealizedPnl)}</div>
                                    <div className="text-[11px]">
                                      {h.unrealizedPnlPct >= 0 ? "+" : ""}
                                      {h.unrealizedPnlPct.toFixed(2)}%
                                    </div>
                                  </>
                                ) : (
                                  <span className="text-muted">—</span>
                                )}
                              </td>
                              <td className="py-3 text-right tabular-nums text-muted">{h.allocationPct}%</td>
                              <td className="py-3 pl-3 text-right">
                                <div className="inline-flex items-center justify-end gap-1">
                                  <button
                                    type="button"
                                    className="btn btn-ghost btn-sm"
                                    onClick={() => {
                                      setTxType("buy");
                                      setTxModal({ open: true, holdingId: h.id, symbol: h.symbol });
                                    }}
                                  >
                                    Trade
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-ghost btn-icon"
                                    title="Edit holding"
                                    onClick={() => setHoldingModal({ open: true, edit: h })}
                                  >
                                    <Edit3 size={13} />
                                  </button>
                                  <DeleteButton action={() => deleteHolding(h.id)} confirmText={`Delete ${h.symbol} and all its transactions?`} />
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* TAB 2: TRANSACTIONS & CORPORATE ACTIONS */}
      {tab === "transactions" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat label="BUY / SELL trades" value={`${portfolio.txIntel.buyCount} / ${portfolio.txIntel.sellCount}`} sub={`${portfolio.txIntel.totalSharesBought} bought · ${portfolio.txIntel.totalSharesSold} sold`} icon={Activity} />
            <Stat label="Realized profits" value={`+₹${money(portfolio.txIntel.realizedProfits)}`} sub="Winning completed trades" icon={TrendingUp} tone="accent" />
            <Stat label="Realized losses" value={`-₹${money(Math.abs(portfolio.txIntel.realizedLosses))}`} sub={`Charges ₹${money(portfolio.txIntel.totalCharges)}`} icon={TrendingDown} tone="danger" />
            <Stat
              label="Best / Worst trade"
              value={portfolio.txIntel.bestTrade ? `${portfolio.txIntel.bestTrade.symbol} (${signedMoney(portfolio.txIntel.bestTrade.pnl)})` : "—"}
              sub={portfolio.txIntel.worstTrade ? `Worst: ${portfolio.txIntel.worstTrade.symbol} (${signedMoney(portfolio.txIntel.worstTrade.pnl)})` : "No completed sells yet"}
              icon={IndianRupee}
            />
          </div>

          <Card
            title="Transaction & corporate action ledger"
            action={
              <div className="flex flex-wrap items-center gap-2">
                <input type="date" value={txFrom} onChange={(e) => setTxFrom(e.target.value)} aria-label="From date" className="input h-8 w-36 py-1 text-[12px]" />
                <input type="date" value={txTo} onChange={(e) => setTxTo(e.target.value)} aria-label="To date" className="input h-8 w-36 py-1 text-[12px]" />
                {portfolio.holdings.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      setTxType("buy");
                      setTxModal({ open: true, holdingId: portfolio.holdings[0].id, symbol: portfolio.holdings[0].symbol });
                    }}
                  >
                    <Plus size={14} /> Log transaction
                  </button>
                )}
              </div>
            }
          >
            {filteredTransactions.length === 0 ? (
              <p className="text-[13px] text-muted">Buy, sell, dividend, bonus, split, and corporate action records appear here.</p>
            ) : (
              <div className="divide-y divide-line">
                {filteredTransactions.map((t) => {
                const net = t.quantity * t.price + (t.type === "buy" ? t.brokerage + t.taxes : -(t.brokerage + t.taxes));
                return (
                  <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="flex items-center gap-3">
                      <ShareLogo symbol={t.symbol} companyName={t.companyName} />
                      <span className={`chip uppercase ${t.type === "buy" || t.type === "dividend" ? "text-accent" : t.type === "sell" ? "text-warn" : "text-info"}`}>
                        {t.type}
                      </span>
                      <div>
                        <p className="text-[13px] font-medium">
                          {t.symbol} · {t.quantity} {t.type === "split" ? `(${t.splitRatio ?? 1}x split)` : `units @ ₹${money(t.price)}`}
                        </p>
                        <p className="text-[12px] text-muted">
                          {fmtDate(t.tradeDate)} · {t.brokerName}
                          {t.brokerage + t.taxes > 0 ? ` · Charges ₹${money(t.brokerage + t.taxes)}` : ""}
                          {t.notes ? ` · ${t.notes}` : ""}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-[13px] font-medium tabular-nums">₹{money(net)}</span>
                      <DeleteButton action={() => deleteTransaction(t.id)} confirmText="Delete this transaction and recalculate FIFO?" />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          </Card>
        </div>
      )}

      {/* TAB 3: ANALYTICS & BROKERS */}
      {tab === "analytics" && (
        <div className="space-y-6">
      {/* Recent Performance */}
      <Card
        title="Recent performance"
        action={
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { k: "today", l: "Today" },
                { k: "7d", l: "7D" },
                { k: "30d", l: "30D" },
                { k: "90d", l: "90D" },
                { k: "custom", l: "Custom" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.k}
                type="button"
                onClick={() => setPerfRange(opt.k)}
                className={`rounded-[7px] px-2.5 py-1 text-[12px] font-medium transition ${
                  perfRange === opt.k ? "bg-accent-soft text-accent" : "bg-surface2 text-muted hover:text-fg"
                }`}
              >
                {opt.l}
              </button>
            ))}
          </div>
        }
      >
        {perfRange === "custom" && (
          <div className="mb-4 flex flex-wrap items-center gap-2 text-[12px]">
            <input type="date" value={perfFrom} onChange={(e) => setPerfFrom(e.target.value)} className="input h-8 w-36 py-1" />
            <span className="text-muted">to</span>
            <input type="date" value={perfTo} onChange={(e) => setPerfTo(e.target.value)} className="input h-8 w-36 py-1" />
          </div>
        )}
        {!recentPerf.available ? (
          <p className="text-[13px] text-muted">{recentPerf.reason}</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-[240px_1fr]">
            <div className="flex flex-col justify-center">
              <p className="text-[11.5px] text-muted">
                {recentPerf.fromDate === recentPerf.toDate ? "Today's change" : `${fmtDate(recentPerf.fromDate)} – ${fmtDate(recentPerf.toDate)}`}
              </p>
              <p className={`mt-1 text-2xl font-semibold tabular-nums ${recentPerf.amount >= 0 ? "text-accent" : "text-danger"}`}>
                {signedMoney(recentPerf.amount)}
              </p>
              <p className={`text-[12.5px] font-medium tabular-nums ${recentPerf.pct >= 0 ? "text-accent" : "text-danger"}`}>
                {recentPerf.pct >= 0 ? "+" : ""}
                {recentPerf.pct.toFixed(2)}%
              </p>
            </div>
            {recentPerf.chart.length >= 2 && (
              <TrendArea data={recentPerf.chart} series={[{ key: "value", name: "Portfolio value" }]} height={150} />
            )}
          </div>
        )}
      </Card>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Bought (lifetime)" value={`₹${money(portfolio.lifetimeBuyAmount)}`} sub="All BUY trades, incl. sold" icon={ArrowUpRight} />
            <Stat label="Sold (lifetime)" value={`₹${money(portfolio.lifetimeSellAmount)}`} sub="Proceeds from SELL trades" icon={ArrowDownLeft} />
            <Stat label="Realised P&L" value={signedMoney(portfolio.totalRealizedPnl)} sub="From completed sells" icon={Activity} tone={portfolio.totalRealizedPnl >= 0 ? "accent" : "danger"} />
            <Stat label="Net cash in shares" value={`₹${money(portfolio.netCashInvested)}`} sub="Buys − sells (cash basis)" icon={IndianRupee} />
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card
              title="Broker accounts"
              action={
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setBrokerModal(true)}>
                  <Plus size={13} /> Add broker
                </button>
              }
            >
              {brokers.length === 0 ? (
                <p className="text-[13px] text-muted">Add broker accounts (Zerodha, Groww, Upstox, Angel One, etc.) to track broker-wise portfolios.</p>
              ) : (
                <div className="space-y-2">
                  {brokers.map((b) => (
                    <div key={b.id} className="flex items-center justify-between rounded-lg border border-line/70 px-3 py-2 text-[13px]">
                      <div className="flex items-center gap-2">
                        <Building2 size={14} className="text-accent" />
                        <span className="font-medium">{b.broker}</span>
                        <span className="text-muted">({b.accountLabel})</span>
                        {b.clientId && <span className="text-[11.5px] text-muted">· {b.clientId}</span>}
                      </div>
                      <DeleteButton action={() => deleteBrokerAccount(b.id)} confirmText={`Remove ${b.broker} (${b.accountLabel})?`} />
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card title="Risk & concentration">
              <div className="space-y-3 text-[13px]">
                <div className="flex justify-between">
                  <span className="text-muted">Concentration risk</span>
                  <span className={`font-semibold ${portfolio.concentrationRisk === "High" ? "text-danger" : portfolio.concentrationRisk === "Moderate" ? "text-warn" : "text-accent"}`}>
                    {portfolio.concentrationRisk} (Top holding {portfolio.topHoldingPct}%)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">Profitable vs loss-making</span>
                  <span className="font-medium tabular-nums">
                    {portfolio.profitableCount} profitable · {portfolio.lossMakingCount} loss-making
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">Realised vs unrealised</span>
                  <span className="font-medium tabular-nums">
                    {signedMoney(portfolio.totalRealizedPnl)} / {signedMoney(portfolio.totalUnrealizedPnl)}
                  </span>
                </div>
              </div>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="Sector allocation">
              {portfolio.sectorAllocation.length === 0 ? (
                <p className="text-[13px] text-muted">No holdings to analyze.</p>
              ) : (
                <div className="space-y-3">
                  {portfolio.sectorAllocation.map((s) => (
                    <div key={s.name}>
                      <div className="flex justify-between text-[12.5px]">
                        <span className="font-medium">{s.name}</span>
                        <span className="tabular-nums text-muted">
                          ₹{money(s.value)} ({s.pct}%)
                        </span>
                      </div>
                      <Progress value={s.pct} className="mt-1.5" />
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card title="Broker-wise allocation">
              {portfolio.brokers.length === 0 ? (
                <p className="text-[13px] text-muted">No broker data yet.</p>
              ) : (
                <Bars
                  data={portfolio.brokers.map((b) => ({
                    label: b.brokerName,
                    invested: Math.round(b.investedAmount),
                    value: Math.round(b.currentValue),
                  }))}
                  series={[
                    { key: "invested", name: "Invested", color: "var(--info)" },
                    { key: "value", name: "Current Value" },
                  ]}
                  height={200}
                />
              )}
            </Card>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <Card title="Best performing stocks">
              {bestPerformers.length === 0 ? (
                <p className="text-[13px] text-muted">No priced holdings yet — add a price to any share to rank performance.</p>
              ) : (
                <ul className="space-y-2 text-[13px]">
                  {bestPerformers.map((h) => (
                    <li key={h.id} className="flex justify-between">
                      <span className="font-medium">{h.symbol}</span>
                      <span className="tabular-nums text-accent">
                        {signedMoney(h.unrealizedPnl ?? 0)} ({(h.unrealizedPnlPct ?? 0) >= 0 ? "+" : ""}
                        {(h.unrealizedPnlPct ?? 0).toFixed(2)}%)
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card title="Worst performing stocks">
              {worstPerformers.length === 0 ? (
                <p className="text-[13px] text-muted">No priced holdings yet — add a price to any share to rank performance.</p>
              ) : (
                <ul className="space-y-2 text-[13px]">
                  {worstPerformers.map((h) => (
                    <li key={h.id} className="flex justify-between">
                      <span className="font-medium">{h.symbol}</span>
                      <span className={`tabular-nums ${(h.unrealizedPnl ?? 0) >= 0 ? "text-accent" : "text-danger"}`}>
                        {signedMoney(h.unrealizedPnl ?? 0)} ({(h.unrealizedPnlPct ?? 0) >= 0 ? "+" : ""}
                        {(h.unrealizedPnlPct ?? 0).toFixed(2)}%)
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* TAB 4: WATCHLIST */}
      {tab === "watchlist" && (
        <Card
          title="Stock watchlist"
          action={
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setWatchModal(true)}>
              <Plus size={14} /> Add to watchlist
            </button>
          }
        >
          {watchlist.length === 0 ? (
            <EmptyState
              icon={Eye}
              title="Watchlist is empty"
              text="Track NSE/BSE stocks with target and alert prices before buying."
              action={
                <button type="button" className="btn btn-primary" onClick={() => setWatchModal(true)}>
                  <Plus size={14} /> Add stock
                </button>
              }
            />
          ) : (
            <div className="divide-y divide-line">
              {watchlist.map((w) => (
                <div key={w.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center gap-3">
                    <ShareLogo symbol={w.symbol} companyName={w.companyName} />
                    <div>
                      <p className="text-[13.5px] font-medium">
                        {w.symbol} · {w.companyName}
                      </p>
                      <p className="text-[12px] text-muted">
                        {w.exchange} · {w.sector}
                        {w.targetPrice ? ` · Target ₹${money(w.targetPrice)}` : ""}
                        {w.alertPrice ? ` · Alert ₹${money(w.alertPrice)}` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {w.currentPrice !== null && <span className="text-[13px] font-semibold tabular-nums">₹{money(w.currentPrice)}</span>}
                    <DeleteButton action={() => deleteWatchlistItem(w.id)} confirmText={`Remove ${w.symbol} from watchlist?`} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* TAB 5: GOALS */}
      {tab === "goals" && (
        <Card
          title="Investment goals"
          action={
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setGoalModal(true)}>
              <Plus size={14} /> Add goal
            </button>
          }
        >
          {goals.length === 0 ? (
            <EmptyState
              icon={Target}
              title="No investment goals yet"
              text="Set targets like building a ₹10L portfolio or achieving ₹1L investment profit."
              action={
                <button type="button" className="btn btn-primary" onClick={() => setGoalModal(true)}>
                  <Plus size={14} /> Create goal
                </button>
              }
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {goals.map((g) => {
                const current =
                  g.goalType === "profit_target"
                    ? Math.max(0, portfolio.totalPnl)
                    : g.goalType === "invested_amount"
                      ? portfolio.totalInvested
                      : portfolio.totalCurrentValue;
                const pct = Math.min(100, Math.round((current / g.targetAmount) * 100));
                const remaining = Math.max(0, g.targetAmount - current);
                let reqMonthly: number | null = null;
                if (g.targetDate && remaining > 0) {
                  const months = Math.max(
                    1,
                    Math.round((Date.parse(`${g.targetDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / (30.4 * 86400000)),
                  );
                  reqMonthly = Math.round(remaining / months);
                }
                return (
                  <div key={g.id} className="rounded-xl border border-line p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold">{g.title}</p>
                        <p className="text-[12px] text-muted">
                          ₹{money(current)} / ₹{money(g.targetAmount)} ({pct}%)
                        </p>
                      </div>
                      <DeleteButton action={() => deleteInvestmentGoal(g.id)} confirmText="Delete this investment goal?" />
                    </div>
                    <Progress value={pct} className="mt-3" />
                    <p className="mt-2 text-[12px] text-muted">
                      Remaining: ₹{money(remaining)}
                      {reqMonthly !== null ? ` · Est. ₹${money(reqMonthly)}/mo needed (projected)` : ""}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {/* TAB 6: IMPORT & REPORTS */}
      {tab === "import" && (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="Multi-broker statement import (XLSX, XLS, XLSM, CSV, TXT, JSON)">
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Broker (auto-detected if Other)">
                    <select value={importBroker} onChange={(e) => setImportBroker(e.target.value)} className="input" disabled={uploadingFileName !== null}>
                      {SUPPORTED_BROKERS.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Target Broker Account">
                    <select value={importAccountId} onChange={(e) => setImportAccountId(e.target.value)} className="input">
                      <option value="">Manual / Default</option>
                      {brokers.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.broker} ({b.accountLabel})
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>

                <Field label="Upload statement file" hint="CSV or Excel (.xlsx) from Zerodha, Groww, Upstox, Angel One, Dhan, etc. Needs columns like Symbol/Company, Quantity and Avg Buy Price. Max 5 MB.">
                  <input
                    type="file"
                    accept=".csv,.xlsx,.xls,.xlsm,.txt,.json"
                    className="input py-1.5"
                    disabled={uploadingFileName !== null}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleFilePreview(f);
                      e.target.value = "";
                    }}
                  />
                </Field>

                {uploadingFileName && (
                  <p className="text-[12.5px] text-muted" role="status">
                    Uploading and processing statement: {uploadingFileName}…
                  </p>
                )}

                {preview && (
                  <div className="space-y-3 rounded-xl border border-line bg-bg/50 p-3.5 text-[12.5px]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">
                        Preview: {preview.detectedBroker} · {preview.statementType.toUpperCase()} ({preview.fileType})
                      </span>
                      <span className="text-muted">
                        {preview.rows.length} valid · {preview.duplicateCount} duplicate(s) · {preview.errors.length} error(s)
                      </span>
                    </div>
                    {preview.errors.length > 0 && (
                      <div className="rounded-lg border border-warn/40 bg-warn/5 p-2 text-[11.5px] text-warn">
                        <AlertTriangle size={12} className="mr-1 inline" />
                        {preview.errors.slice(0, 3).map((e) => `Row ${e.row}: ${e.message}`).join(" | ")}
                      </div>
                    )}
                    <div className="flex justify-end gap-2">
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPreview(null)}>
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={pending || preview.rows.length === 0}
                        className="btn btn-primary btn-sm"
                        onClick={() =>
                          run(
                            () =>
                              confirmStatementImport({
                                fileName: preview.fileName,
                                fileType: preview.fileType,
                                detectedBroker: preview.detectedBroker,
                                statementType: preview.statementType,
                                brokerAccountId: importAccountId || null,
                                rows: preview.rows,
                                errors: preview.errors,
                              }),
                            undefined,
                            (res) => {
                              if (res) {
                                toast("success", `Imported ${res.importedCount} row(s), skipped ${res.skippedCount} duplicate(s).`);
                              }
                              setPreview(null);
                            },
                          )
                        }
                      >
                        Confirm atomic import
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </Card>

            <Card title="Reports & exports">
              <div className="grid gap-2.5 sm:grid-cols-2">
                <button type="button" className="btn btn-ghost justify-start" onClick={exportExcelWorkbook}>
                  <FileSpreadsheet size={15} className="text-accent" /> Full Portfolio (.xlsx)
                </button>
                <button
                  type="button"
                  className="btn btn-ghost justify-start"
                  onClick={() =>
                    exportCsv(
                      "uprise-holdings",
                      portfolio.holdings.map((h) => ({
                        Symbol: h.symbol,
                        Company: h.companyName,
                        Qty: h.quantityHeld,
                        AvgCost: h.avgBuyPrice,
                        CMP: h.currentPrice ?? "",
                        Invested: h.investedAmount,
                        Value: h.currentValue ?? "",
                        UnrealizedPnL: h.unrealizedPnl ?? "",
                        RealizedPnL: h.realizedPnl,
                      })),
                    )
                  }
                >
                  <Download size={15} /> Holdings Report (.csv)
                </button>
                <button
                  type="button"
                  className="btn btn-ghost justify-start"
                  onClick={() =>
                    exportCsv(
                      "uprise-transactions",
                      transactions.map((t) => ({
                        Date: t.tradeDate,
                        Symbol: t.symbol,
                        Type: t.type,
                        Qty: t.quantity,
                        Price: t.price,
                        Charges: t.brokerage + t.taxes,
                        Broker: t.brokerName,
                      })),
                    )
                  }
                >
                  <Download size={15} /> Transactions (.csv)
                </button>
                <button
                  type="button"
                  className="btn btn-ghost justify-start"
                  onClick={() => exportCsv("uprise-brokers", portfolio.brokers)}
                >
                  <Download size={15} /> Broker-wise Report (.csv)
                </button>
              </div>
            </Card>
          </div>

          <Card
            title="Import history"
            action={
              (portfolio.holdings.length > 0 || imports.length > 0) && (
                <DeleteButton
                  action={() => resetAllInvestments()}
                  label="Reset all"
                  confirmText="Reset all share holdings, transactions, and import history? This cannot be undone."
                />
              )
            }
          >
            {imports.length === 0 ? (
              <p className="text-[13px] text-muted">No statement imports recorded yet.</p>
            ) : (
              <div className="divide-y divide-line text-[12.5px]">
                {imports.map((imp) => (
                  <div key={imp.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div>
                      <span className="font-medium">{imp.fileName}</span>{" "}
                      <span className="text-muted">
                        · {imp.broker} ({imp.statementType})
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-muted tabular-nums">
                      <span>
                        {imp.importedCount} imported · {imp.skippedCount} skipped · {imp.failedCount} failed ·{" "}
                        {fmtDate(imp.createdAt.slice(0, 10))}
                      </span>
                      <DeleteButton
                        action={() => rollbackStatementImport(imp.id)}
                        label="Undo"
                        confirmText={`Undo import "${imp.fileName}" and remove its transactions?`}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* MODALS */}
      <Modal open={holdingModal.open} onClose={() => setHoldingModal({ open: false })} title={holdingModal.edit ? `Edit ${holdingModal.edit.symbol}` : "Add share holding"}>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const d = formToObject(e.currentTarget);
            run(() => saveHolding({ ...d, id: holdingModal.edit?.id ?? "" }), holdingModal.edit ? "Holding updated" : "Share added", () => setHoldingModal({ open: false }));
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Ticker / Symbol">
              <input name="symbol" required maxLength={30} defaultValue={holdingModal.edit?.symbol ?? ""} placeholder="RELIANCE" className="input uppercase" />
            </Field>
            <Field label="Exchange">
              <select name="exchange" defaultValue={holdingModal.edit?.exchange ?? "NSE"} className="input">
                <option value="NSE">NSE</option>
                <option value="BSE">BSE</option>
              </select>
            </Field>
          </div>
          <Field label="Company Name">
            <input name="companyName" required maxLength={120} defaultValue={holdingModal.edit?.companyName ?? ""} placeholder="Reliance Industries Ltd." className="input" />
          </Field>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Sector">
              <input name="sector" defaultValue={holdingModal.edit?.sector ?? "Equity"} className="input" />
            </Field>
            <Field label="ISIN">
              <input name="isin" defaultValue={holdingModal.edit?.isin ?? ""} placeholder="INE002A01018" className="input uppercase" />
            </Field>
            <Field label="Broker Account">
              <select name="brokerAccountId" defaultValue={holdingModal.edit?.brokerAccountId ?? ""} className="input">
                <option value="">Manual</option>
                {brokers.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.broker} ({b.accountLabel})
                  </option>
                ))}
              </select>
            </Field>
          </div>
          {!holdingModal.edit && (
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Quantity">
                <input name="quantity" type="number" step="any" min="0.0001" required placeholder="10" className="input" />
              </Field>
              <Field label="Buy Price (₹)">
                <input name="buyPrice" type="number" step="0.01" min="0" required placeholder="2850.00" className="input" />
              </Field>
              <Field label="Trade Date">
                <input name="tradeDate" type="date" defaultValue={today} required className="input" />
              </Field>
            </div>
          )}
          <Field
            label="Current Price (₹) — manual"
            hint={
              holdingModal.edit?.marketPriceUpdatedAt
                ? `Last updated ${new Date(holdingModal.edit.marketPriceUpdatedAt).toLocaleString("en-IN")}${holdingModal.edit.marketPriceSource ? ` · ${holdingModal.edit.marketPriceSource}` : ""}. Leave empty to clear the price (P&L will show as unavailable).`
                : "No live feed is connected — enter the latest price you know. Leave empty if unknown."
            }
          >
            <input name="currentPrice" type="number" step="0.01" min="0" defaultValue={holdingModal.edit?.currentPrice ?? ""} className="input" />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn btn-ghost" onClick={() => setHoldingModal({ open: false })}>
              Cancel
            </button>
            <Submit pending={pending}>{holdingModal.edit ? "Save changes" : "Add share"}</Submit>
          </div>
        </form>
      </Modal>

      <Modal open={txModal.open} onClose={() => setTxModal({ open: false })} title={txModal.symbol ? `Log transaction · ${txModal.symbol}` : "Log transaction"}>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const d = formToObject(e.currentTarget);
            run(() => addTransaction(d), "Transaction recorded", () => setTxModal({ open: false }));
          }}
        >
          <Field label="Holding">
            <select name="holdingId" defaultValue={txModal.holdingId ?? portfolio.holdings[0]?.id} className="input" required>
              {portfolio.holdings.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.symbol} — {h.companyName} ({h.quantityHeld} held)
                </option>
              ))}
            </select>
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Transaction Type">
              <select name="type" value={txType} onChange={(e) => setTxType(e.target.value)} className="input">
                <option value="buy">Buy</option>
                <option value="sell">Sell</option>
                <option value="dividend">Dividend</option>
                <option value="bonus">Bonus</option>
                <option value="split">Stock Split</option>
                <option value="rights">Rights Issue</option>
                <option value="merger">Merger</option>
                <option value="demerger">Demerger</option>
                <option value="other">Other</option>
              </select>
            </Field>
            <Field label="Trade / Ex Date">
              <input name="tradeDate" type="date" defaultValue={today} required className="input" />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={txType === "dividend" ? "Eligible Qty" : "Quantity"}>
              <input name="quantity" type="number" step="any" min="0.0001" required placeholder="10" className="input" />
            </Field>
            <Field label={txType === "dividend" ? "Dividend / share (₹)" : "Price (₹)"}>
              <input name="price" type="number" step="0.01" min="0" required defaultValue={txType === "bonus" || txType === "split" ? "0" : ""} className="input" />
            </Field>
          </div>
          {txType === "split" && (
            <Field label="Split Ratio (e.g. 2 for 2:1)">
              <input name="splitRatio" type="number" step="any" min="0.01" required placeholder="2" className="input" />
            </Field>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Brokerage (₹)">
              <input name="brokerage" type="number" step="0.01" min="0" defaultValue="0" className="input" />
            </Field>
            <Field label="Taxes & Charges (₹)">
              <input name="taxes" type="number" step="0.01" min="0" defaultValue="0" className="input" />
            </Field>
          </div>
          <Field label="Notes">
            <input name="notes" maxLength={500} className="input" />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn btn-ghost" onClick={() => setTxModal({ open: false })}>
              Cancel
            </button>
            <Submit pending={pending}>Record</Submit>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(detailHolding)} onClose={() => setDetailHolding(null)} title={detailHolding ? `${detailHolding.symbol} · ${detailHolding.companyName}` : ""} wide>
        {detailHolding && (
          <div className="space-y-4 text-[13px]">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <p className="text-[11px] text-muted">Quantity</p>
                <p className="font-semibold tabular-nums">{detailHolding.quantityHeld}</p>
              </div>
              <div>
                <p className="text-[11px] text-muted">Avg Cost (FIFO)</p>
                <p className="font-semibold tabular-nums">₹{money(detailHolding.avgBuyPrice)}</p>
              </div>
              <div>
                <p className="text-[11px] text-muted">Unrealised P&amp;L</p>
                {detailHolding.unrealizedPnl !== null ? (
                  <p className={`font-semibold tabular-nums ${detailHolding.unrealizedPnl >= 0 ? "text-accent" : "text-danger"}`}>
                    {signedMoney(detailHolding.unrealizedPnl)}
                  </p>
                ) : (
                  <p className="font-semibold text-warn">No price entered</p>
                )}
              </div>
              <div>
                <p className="text-[11px] text-muted">Realised + Div</p>
                <p className="font-semibold tabular-nums">{signedMoney(detailHolding.realizedPnl + detailHolding.dividendsReceived)}</p>
              </div>
            </div>
            {detailHolding.brokerReportedPnl !== null && (
              <p className="rounded-lg bg-surface2/60 px-3 py-2 text-[12px] text-muted">
                Broker-reported P&amp;L: <span className="font-medium text-fg">{signedMoney(detailHolding.brokerReportedPnl)}</span> (kept separate from FIFO calculated P&amp;L).
              </p>
            )}
            <div className="border-t border-line pt-3">
              <p className="mb-2 text-[11.5px] font-semibold uppercase tracking-wide text-muted">Transaction history</p>
              <div className="max-h-60 space-y-2 overflow-y-auto">
                {transactions
                  .filter((t) => t.holdingId === detailHolding.id)
                  .map((t) => (
                    <div key={t.id} className="flex justify-between border-b border-line/60 pb-1.5 text-[12px]">
                      <span>
                        <strong className="uppercase">{t.type}</strong> {t.quantity} @ ₹{money(t.price)} ({fmtDate(t.tradeDate)})
                      </span>
                      <span className="text-muted">{t.brokerName}</span>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={brokerModal} onClose={() => setBrokerModal(false)} title="Add broker account">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const d = formToObject(e.currentTarget);
            run(() => saveBrokerAccount(d), "Broker account added", () => setBrokerModal(false));
          }}
        >
          <Field label="Broker">
            <select name="broker" className="input">
              {SUPPORTED_BROKERS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Account Label">
            <input name="accountLabel" required maxLength={80} placeholder="Primary, Family, Long-term..." className="input" />
          </Field>
          <Field label="Client ID (optional)">
            <input name="clientId" maxLength={60} className="input" />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn btn-ghost" onClick={() => setBrokerModal(false)}>
              Cancel
            </button>
            <Submit pending={pending}>Save account</Submit>
          </div>
        </form>
      </Modal>

      <Modal open={watchModal} onClose={() => setWatchModal(false)} title="Add to watchlist">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const d = formToObject(e.currentTarget);
            run(() => saveWatchlistItem(d), "Added to watchlist", () => setWatchModal(false));
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Symbol">
              <input name="symbol" required maxLength={30} placeholder="TCS" className="input uppercase" />
            </Field>
            <Field label="Exchange">
              <select name="exchange" className="input">
                <option value="NSE">NSE</option>
                <option value="BSE">BSE</option>
              </select>
            </Field>
          </div>
          <Field label="Company Name">
            <input name="companyName" required maxLength={120} placeholder="Tata Consultancy Services" className="input" />
          </Field>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Current Price (₹)">
              <input name="currentPrice" type="number" step="0.01" min="0" className="input" />
            </Field>
            <Field label="Target Price (₹)">
              <input name="targetPrice" type="number" step="0.01" min="0" className="input" />
            </Field>
            <Field label="Alert Price (₹)">
              <input name="alertPrice" type="number" step="0.01" min="0" className="input" />
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn btn-ghost" onClick={() => setWatchModal(false)}>
              Cancel
            </button>
            <Submit pending={pending}>Save</Submit>
          </div>
        </form>
      </Modal>

      <Modal open={goalModal} onClose={() => setGoalModal(false)} title="Create investment goal">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const d = formToObject(e.currentTarget);
            run(() => saveInvestmentGoal(d), "Investment goal created", () => setGoalModal(false));
          }}
        >
          <Field label="Goal Title">
            <input name="title" required maxLength={120} placeholder="Build ₹10 Lakh Portfolio" className="input" />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Goal Type">
              <select name="goalType" className="input">
                <option value="portfolio_value">Portfolio Value</option>
                <option value="profit_target">Profit Target</option>
                <option value="invested_amount">Invested Amount</option>
                <option value="monthly_sip">Monthly SIP</option>
              </select>
            </Field>
            <Field label="Target Amount (₹)">
              <input name="targetAmount" type="number" step="100" min="1" required placeholder="1000000" className="input" />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Monthly Contribution (₹)">
              <input name="monthlyContribution" type="number" step="100" min="0" defaultValue="0" className="input" />
            </Field>
            <Field label="Target Date">
              <input name="targetDate" type="date" className="input" />
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn btn-ghost" onClick={() => setGoalModal(false)}>
              Cancel
            </button>
            <Submit pending={pending}>Create goal</Submit>
          </div>
        </form>
      </Modal>
    </div>
  );
}
