"use client";

import { useMemo, useState } from "react";
import { IndianRupee, PieChart, Plus, Search, TrendingDown, TrendingUp } from "lucide-react";
import { addMutualFundTransaction, deleteMutualFund, deleteMutualFundTransaction, importMutualFundsCsv, saveMutualFund, updateNav } from "@/actions/mutual-funds";
import { DeleteButton, Field, Modal, Submit, formToObject, useRun, useToast } from "@/components/client-ui";
import { Card, EmptyState } from "@/components/ui";
import { fmtDate } from "@/lib/dates";
import type { MfHoldingSummary, MfPortfolioSummary } from "@/lib/mutual-funds";

type TxRow = { id: string; holdingId: string; schemeName: string; type: string; units: number; nav: number; tradeDate: string; notes: string | null };

const money = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signed = (n: number) => `${n >= 0 ? "+" : "-"}₹${money(Math.abs(n))}`;
const fmtNavDate = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : null);

const CATEGORIES = ["Equity", "Debt", "Hybrid", "Index", "ELSS", "Other"];

export function MutualFundsManager({ portfolio, transactions, today }: { portfolio: MfPortfolioSummary; transactions: TxRow[]; today: string }) {
  const { run, pending } = useRun();
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [fundModal, setFundModal] = useState<{ open: boolean; edit?: MfHoldingSummary }>({ open: false });
  const [txModal, setTxModal] = useState<{ open: boolean; holdingId?: string; schemeName?: string }>({ open: false });
  const [txType, setTxType] = useState("buy");
  const [detail, setDetail] = useState<MfHoldingSummary | null>(null);
  const [navEdit, setNavEdit] = useState<{ id: string; value: string } | null>(null);
  const [importing, setImporting] = useState(false);

  const active = useMemo(() => portfolio.holdings.filter((h) => h.unitsHeld > 0.0001), [portfolio.holdings]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = active.filter((h) => !q || `${h.schemeName} ${h.fundHouse ?? ""} ${h.category}`.toLowerCase().includes(q));
    return [...list].sort((a, b) => (b.currentValue ?? b.investedAmount) - (a.currentValue ?? a.investedAmount));
  }, [active, search]);

  const up = portfolio.totalUnrealizedPnl >= 0;

  const handleImport = async (file: File) => {
    setImporting(true);
    try {
      const text = await file.text();
      run(() => importMutualFundsCsv(text), undefined, (res) => {
        if (res) toast("success", `Imported ${res.imported} fund row(s), skipped ${res.skipped} duplicate(s)${res.failed ? `, ${res.failed} row(s) had errors` : ""}.`);
      });
    } catch {
      toast("error", "Could not read that file. Please choose a CSV export.");
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* NAV status — honest about there being no live AMFI feed */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-warn/40 bg-warn/10 px-4 py-3 text-[13px] font-medium text-warn" role="status">
        <span className="size-2 rounded-full bg-warn" aria-hidden />
        <span>NAV: Manual — no live mutual-fund feed is connected. Enter the latest NAV from your app/statement for each scheme.</span>
      </div>

      {/* Hero */}
      <section className="card overflow-hidden !border-transparent bg-gradient-to-br from-accent to-[#008f6a] text-white shadow-[0_16px_36px_-16px_rgba(0,179,134,.55)]">
        <div className="p-5 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[13px] font-semibold uppercase tracking-wider text-white/75">
                Mutual funds value{portfolio.pricedCount > 0 && portfolio.unpricedCount > 0 ? ` · ${portfolio.pricedCount} of ${active.length} priced` : ` · ${active.length} scheme${active.length === 1 ? "" : "s"}`}
              </p>
              <p className="mt-1 text-[34px] font-bold leading-none tabular-nums tracking-tight sm:text-[42px]">
                {portfolio.pricedCount > 0 ? `₹${money(portfolio.totalCurrentValue)}` : "—"}
              </p>
              {portfolio.pricedCount > 0 ? (
                <p className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-sm font-bold tabular-nums">
                  {up ? <TrendingUp size={15} /> : <TrendingDown size={15} />}
                  {signed(portfolio.totalUnrealizedPnl)} ({up ? "+" : ""}{portfolio.totalPnlPct.toFixed(2)}%) notional
                </p>
              ) : (
                <p className="mt-2.5 inline-flex rounded-full bg-white/20 px-3 py-1 text-sm font-bold">Add NAVs to see profit/loss</p>
              )}
              {portfolio.unpricedCount > 0 && (
                <p className="mt-2 text-[13px] text-white/85">{portfolio.unpricedCount} scheme{portfolio.unpricedCount === 1 ? "" : "s"} without a NAV — excluded from value &amp; P&amp;L, never estimated.</p>
              )}
            </div>
            <button type="button" className="btn !border-transparent bg-white !text-[#007a5b] shadow-none hover:!bg-white/90" onClick={() => setFundModal({ open: true })}>
              <Plus size={15} /> Add fund
            </button>
          </div>
          <div className="mt-6 grid grid-cols-2 gap-3 border-t border-white/25 pt-4 sm:grid-cols-4">
            {[
              { label: "You paid", value: `₹${money(portfolio.totalInvested)}` },
              { label: "Profit/Loss total", value: portfolio.pricedCount > 0 ? signed(portfolio.totalPnl) : "—" },
              { label: "Profit from sold + dividends", value: signed(portfolio.totalRealizedPnl + portfolio.totalDividends) },
              { label: "Schemes", value: String(active.length) },
            ].map((s) => (
              <div key={s.label}>
                <p className="text-[11.5px] font-semibold uppercase tracking-wider text-white/70">{s.label}</p>
                <p className="mt-0.5 truncate text-[15px] font-bold tabular-nums sm:text-base">{s.value}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Holdings */}
      <Card title="Your mutual funds">
        <div className="relative mb-4 max-w-sm">
          <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search schemes…" className="input !rounded-full pl-10" aria-label="Search mutual funds" />
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={PieChart}
            title="No mutual funds yet"
            text="Takes 1 minute: tap Add fund, type the fund name, how many units you bought, and the NAV you paid. Or import a CSV below."
            action={<button type="button" className="btn btn-primary" onClick={() => setFundModal({ open: true })}><Plus size={15} /> Add a fund</button>}
          />
        ) : (
          <>
            {/* Mobile cards */}
            <ul className="divide-y divide-line lg:hidden">
              {filtered.map((h) => (
                <li key={h.id} className="flex items-center gap-3 py-3.5">
                  <button type="button" onClick={() => setDetail(h)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                    <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-accent-soft text-[12px] font-bold text-accent">{h.schemeName.slice(0, 2).toUpperCase()}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{h.schemeName}</span>
                      <span className="block text-[12.5px] text-muted tabular-nums">{h.unitsHeld} units · avg NAV ₹{money(h.avgNav)}</span>
                    </span>
                  </button>
                  <span className="shrink-0 text-right">
                    {h.currentValue !== null && h.unrealizedPnl !== null ? (
                      <>
                        <span className="block font-bold tabular-nums">₹{money(h.currentValue)}</span>
                        <span className={`block text-[12.5px] font-semibold tabular-nums ${h.unrealizedPnl >= 0 ? "pnl-up" : "pnl-down"}`}>{signed(h.unrealizedPnl)}</span>
                      </>
                    ) : (
                      <span className="block text-[12.5px] font-semibold text-warn">No NAV</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>

            {/* Desktop table */}
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[840px] text-left text-[13px]">
                <thead>
                  <tr className="border-b border-line text-[11px] uppercase tracking-wide text-muted">
                    <th className="pb-2.5 font-medium">Scheme (fund name)</th>
                    <th className="pb-2.5 text-right font-medium" title="How many units you own">Units</th>
                    <th className="pb-2.5 text-right font-medium" title="Average NAV you paid per unit">Buy NAV (avg)</th>
                    <th className="pb-2.5 text-right font-medium" title="Total money you have put in">You paid</th>
                    <th className="pb-2.5 text-right font-medium" title="Latest NAV — tap to enter it">NAV today</th>
                    <th className="pb-2.5 text-right font-medium" title="Units × NAV today">Worth today</th>
                    <th className="pb-2.5 text-right font-medium" title="Worth today minus what you paid">Profit/Loss</th>
                    <th className="pb-2.5 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filtered.map((h) => {
                    const editing = navEdit?.id === h.id;
                    return (
                      <tr key={h.id} className="hover:bg-surface2/40">
                        <td className="py-3 pr-3">
                          <button type="button" onClick={() => setDetail(h)} className="text-left font-medium hover:text-accent">{h.schemeName}</button>
                          <p className="text-[11px] text-muted">{h.category}{h.fundHouse ? ` · ${h.fundHouse}` : ""}</p>
                        </td>
                        <td className="py-3 text-right tabular-nums">{h.unitsHeld}</td>
                        <td className="py-3 text-right tabular-nums text-muted">₹{money(h.avgNav)}</td>
                        <td className="py-3 text-right tabular-nums">₹{money(h.investedAmount)}</td>
                        <td className="py-3 text-right tabular-nums">
                          {editing ? (
                            <form className="inline-flex items-center justify-end gap-1" onSubmit={(e) => { e.preventDefault(); run(() => updateNav({ holdingId: h.id, currentNav: navEdit.value }), "NAV updated", () => setNavEdit(null)); }}>
                              <input type="number" step="0.0001" min="0" autoFocus value={navEdit.value} onChange={(e) => setNavEdit({ id: h.id, value: e.target.value })} className="input h-7 w-24 px-2 text-right text-[12px]" aria-label="Current NAV" />
                              <button type="submit" disabled={pending} className="btn btn-primary btn-sm h-7 px-2 text-[11px]">Save</button>
                              <button type="button" className="btn btn-ghost btn-sm h-7 px-2 text-[11px]" onClick={() => setNavEdit(null)}>Cancel</button>
                            </form>
                          ) : (
                            <button type="button" onClick={() => setNavEdit({ id: h.id, value: h.currentNav !== null ? String(h.currentNav) : "" })}
                              className="inline-flex flex-col items-end rounded px-1.5 py-0.5 hover:bg-surface2"
                              title={h.navUpdatedAt ? `Updated ${new Date(h.navUpdatedAt).toLocaleString("en-IN")}${h.navSource ? ` · ${h.navSource}` : ""}` : "Click to enter NAV"}>
                              {h.currentNav !== null ? (
                                <>
                                  <span>₹{money(h.currentNav)}</span>
                                  <span className="text-[10px] text-muted">{fmtNavDate(h.navUpdatedAt) ?? "manual"}{h.navSource ? ` · ${h.navSource}` : ""}</span>
                                </>
                              ) : (<span className="font-semibold text-warn">Add NAV</span>)}
                            </button>
                          )}
                        </td>
                        <td className="py-3 text-right font-medium tabular-nums">{h.currentValue !== null ? `₹${money(h.currentValue)}` : "—"}</td>
                        <td className={`py-3 text-right font-medium tabular-nums ${h.unrealizedPnl === null ? "text-muted" : h.unrealizedPnl >= 0 ? "text-accent" : "text-danger"}`}>
                          {h.unrealizedPnl !== null && h.unrealizedPnlPct !== null ? (
                            <>{signed(h.unrealizedPnl)}<div className="text-[11px]">{h.unrealizedPnlPct >= 0 ? "+" : ""}{h.unrealizedPnlPct.toFixed(2)}%</div></>
                          ) : "—"}
                        </td>
                        <td className="py-3 pl-3 text-right">
                          <span className="inline-flex items-center justify-end gap-1">
                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setTxType("buy"); setTxModal({ open: true, holdingId: h.id, schemeName: h.schemeName }); }}>Trade</button>
                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setFundModal({ open: true, edit: h })}>Edit</button>
                            <DeleteButton action={() => deleteMutualFund(h.id)} confirmText={`Delete ${h.schemeName} and all its transactions?`} />
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>

      {/* CSV import */}
      <Card title="Import from CSV">
        <p className="mb-3 text-sm text-muted">
          Upload a mutual-fund holdings CSV (Groww / Zerodha / CAMS-style) with columns like{" "}
          <span className="font-semibold text-fg">Scheme Name, Units, Avg NAV</span> (Current NAV and Fund House are optional).
          Duplicate rows already imported are skipped automatically.
        </p>
        <Field label="Mutual-fund CSV file">
          <input type="file" accept=".csv,text/csv" className="input py-1.5" disabled={importing}
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleImport(f); e.target.value = ""; }} />
        </Field>
        {importing && <p className="mt-2 text-[13px] text-muted" role="status">Importing…</p>}
      </Card>

      {/* Add / Edit fund */}
      <Modal open={fundModal.open} onClose={() => setFundModal({ open: false })} title={fundModal.edit ? "Edit mutual fund" : "Add mutual fund"}>
        <form className="space-y-4" onSubmit={(e) => {
          e.preventDefault();
          const d = formToObject(e.currentTarget);
          run(() => saveMutualFund({ ...d, id: fundModal.edit?.id ?? "" }), fundModal.edit ? "Fund updated" : "Fund added", () => setFundModal({ open: false }));
        }}>
          <Field label="Scheme name"><input name="schemeName" required maxLength={160} defaultValue={fundModal.edit?.schemeName ?? ""} placeholder="e.g. Parag Parikh Flexi Cap Fund Direct Growth" className="input" /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Fund house (AMC)"><input name="fundHouse" maxLength={120} defaultValue={fundModal.edit?.fundHouse ?? ""} placeholder="e.g. Parag Parikh" className="input" /></Field>
            <Field label="Category">
              <select name="category" defaultValue={fundModal.edit?.category ?? "Equity"} className="input">
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
          </div>
          {!fundModal.edit && (
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Units — how many you bought"><input name="units" type="number" step="any" min="0.0001" placeholder="100" className="input" /></Field>
              <Field label="Buy NAV (₹) — price per unit you paid"><input name="nav" type="number" step="0.0001" min="0" placeholder="45.1234" className="input" /></Field>
              <Field label="Date"><input name="tradeDate" type="date" defaultValue={today} className="input" /></Field>
            </div>
          )}
          <Field label="Current NAV (₹) — manual" hint={fundModal.edit?.navUpdatedAt ? `Last updated ${fmtNavDate(fundModal.edit.navUpdatedAt)}${fundModal.edit.navSource ? ` · ${fundModal.edit.navSource}` : ""}. Leave empty if unknown — P&L stays unavailable rather than guessed.` : "Leave empty if you don't know today's NAV. It can be added later by tapping the NAV."}>
            <input name="currentNav" type="number" step="0.0001" min="0" defaultValue={fundModal.edit?.currentNav ?? ""} className="input" />
          </Field>
          <Field label="Notes"><input name="notes" maxLength={500} defaultValue={fundModal.edit?.notes ?? ""} className="input" /></Field>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn btn-ghost" onClick={() => setFundModal({ open: false })}>Cancel</button>
            <Submit pending={pending}>{fundModal.edit ? "Save changes" : "Add fund"}</Submit>
          </div>
        </form>
      </Modal>

      {/* Add transaction */}
      <Modal open={txModal.open} onClose={() => setTxModal({ open: false })} title={txModal.schemeName ? `Transaction · ${txModal.schemeName}` : "Transaction"}>
        <form className="space-y-4" onSubmit={(e) => {
          e.preventDefault();
          const d = formToObject(e.currentTarget);
          run(() => addMutualFundTransaction({ ...d, holdingId: txModal.holdingId, type: txType }), "Transaction recorded", () => setTxModal({ open: false }));
        }}>
          <input type="hidden" name="holdingId" value={txModal.holdingId ?? ""} />
          <Field label="Type">
            <select value={txType} onChange={(e) => setTxType(e.target.value)} className="input">
              <option value="buy">Buy / Purchase / SIP</option>
              <option value="sell">Sell / Redemption</option>
              <option value="dividend">Dividend received</option>
            </select>
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            {txType === "dividend" ? (
              <Field label="Dividend amount (₹)"><input name="nav" type="number" step="0.01" min="0" required placeholder="1250" className="input" /></Field>
            ) : (
              <>
                <Field label="Units"><input name="units" type="number" step="any" min="0.0001" required placeholder="50.5" className="input" /></Field>
                <Field label="NAV at transaction (₹)"><input name="nav" type="number" step="0.0001" min="0" required placeholder="45.1234" className="input" /></Field>
              </>
            )}
          </div>
          {txType === "dividend" && <input type="hidden" name="units" value="1" />}
          <Field label="Date"><input name="tradeDate" type="date" defaultValue={today} required className="input" /></Field>
          <Field label="Notes"><input name="notes" maxLength={500} className="input" placeholder="Optional — e.g. Monthly SIP" /></Field>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn btn-ghost" onClick={() => setTxModal({ open: false })}>Cancel</button>
            <Submit pending={pending}>Record</Submit>
          </div>
        </form>
      </Modal>

      {/* Detail */}
      <Modal open={Boolean(detail)} onClose={() => setDetail(null)} title={detail ? detail.schemeName : ""} wide>
        {detail && (
          <div className="space-y-4 text-[13px]">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div><p className="text-[11px] text-muted">Units</p><p className="font-semibold tabular-nums">{detail.unitsHeld}</p></div>
              <div><p className="text-[11px] text-muted">Avg NAV</p><p className="font-semibold tabular-nums">₹{money(detail.avgNav)}</p></div>
              <div><p className="text-[11px] text-muted">Current NAV</p><p className="font-semibold tabular-nums">{detail.currentNav !== null ? `₹${money(detail.currentNav)}` : "—"}</p>{detail.navUpdatedAt && <p className="text-[11px] text-muted">{fmtNavDate(detail.navUpdatedAt)}{detail.navSource ? ` · ${detail.navSource}` : ""}</p>}</div>
              <div>
                <p className="text-[11px] text-muted">Unrealised P&amp;L</p>
                {detail.unrealizedPnl !== null ? <p className={`font-semibold tabular-nums ${detail.unrealizedPnl >= 0 ? "text-accent" : "text-danger"}`}>{signed(detail.unrealizedPnl)}</p> : <p className="font-semibold text-warn">No NAV entered</p>}
              </div>
            </div>
            <p className="text-[12.5px] text-muted">Invested <span className="font-semibold text-fg tabular-nums">₹{money(detail.investedAmount)}</span> · Realised + dividends <span className="font-semibold text-fg tabular-nums">{signed(detail.realizedPnl + detail.dividendsReceived)}</span> · {detail.category}{detail.fundHouse ? ` · ${detail.fundHouse}` : ""}</p>
            <div className="border-t border-line pt-3">
              <p className="mb-2 text-[11.5px] font-semibold uppercase tracking-wide text-muted">Transactions</p>
              <div className="max-h-64 space-y-2 overflow-y-auto">
                {transactions.filter((t) => t.holdingId === detail.id).map((t) => (
                  <div key={t.id} className="flex items-center justify-between border-b border-line/60 pb-1.5 text-[12px]">
                    <span><strong className="uppercase">{t.type}</strong> {t.type === "dividend" ? `₹${money(t.nav)}` : `${t.units} units @ ₹${money(t.nav)}`} ({fmtDate(t.tradeDate)})</span>
                    <DeleteButton action={() => deleteMutualFundTransaction(t.id)} confirmText="Delete this transaction?" />
                  </div>
                ))}
                {transactions.filter((t) => t.holdingId === detail.id).length === 0 && <p className="text-muted">No transactions yet.</p>}
              </div>
            </div>
            <div className="flex gap-2">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => { setDetail(null); setTxType("buy"); setTxModal({ open: true, holdingId: detail.id, schemeName: detail.schemeName }); }}><IndianRupee size={13} /> Add transaction</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setDetail(null); setFundModal({ open: true, edit: detail }); }}>Edit fund / NAV</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
