"use client";

import { useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Download, Edit3, IndianRupee, Plus, RefreshCw, TrendingDown, TrendingUp, Upload } from "lucide-react";
import { addTransaction, deleteHolding, deleteTransaction, importHoldingsCsv, refreshMarketPrices, saveHolding, updateCurrentPrice } from "@/actions/investments";
import { DeleteButton, Field, Modal, Submit, formToObject, useRun, useToast } from "@/components/client-ui";
import { Card, EmptyState, Stat } from "@/components/ui";
import { fmtDate } from "@/lib/dates";
import type { HoldingSummary, PortfolioSummary } from "@/lib/investments";

type TxRow = {
  id: string;
  holdingId: string;
  symbol: string;
  companyName: string;
  type: string;
  quantity: number;
  price: number;
  tradeDate: string;
  notes: string | null;
};

const money = (n: number) =>
  n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const signedMoney = (n: number) => `${n >= 0 ? "+" : "-"}₹${money(Math.abs(n))}`;

function ShareLogo({ symbol, companyName }: { symbol: string; companyName: string }) {
  const [failed, setFailed] = useState(false);
  const initials = symbol.replace(/[^A-Z0-9]/gi, "").slice(0, 2).toUpperCase() || "SH";

  if (failed) {
    return (
      <div
        className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent-soft text-[11px] font-bold tracking-wide text-accent"
        aria-hidden="true"
      >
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
  today,
}: {
  portfolio: PortfolioSummary;
  transactions: TxRow[];
  today: string;
}) {
  const { run, pending } = useRun();
  const toast = useToast();
  const [holdingModal, setHoldingModal] = useState<{ open: boolean; edit?: HoldingSummary }>({ open: false });
  const [txModal, setTxModal] = useState<{ open: boolean; holdingId?: string; symbol?: string }>({ open: false });
  const [importModal, setImportModal] = useState(false);
  const [csvText, setCsvText] = useState("");
  const [priceEdit, setPriceEdit] = useState<{ id: string; value: string } | null>(null);

  const downloadTemplate = () => {
    const sample = "symbol,companyName,quantity,averageBuyPrice,tradeDate\nRELIANCE,Reliance Industries,10,2850.50," + today + "\nTCS,Tata Consultancy Services,5,3920.00," + today + "\n";
    const blob = new Blob([sample], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "uprise-holdings-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const pnlTone = portfolio.totalUnrealizedPnl >= 0 ? "accent" : "danger";
  const realizedTone = portfolio.totalRealizedPnl >= 0 ? "accent" : "danger";

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Total invested" value={`₹${money(portfolio.totalInvested)}`} sub={`${portfolio.holdings.length} holdings`} icon={IndianRupee} />
        <Stat label="Current value" value={`₹${money(portfolio.totalCurrentValue)}`} sub="Based on latest price" icon={TrendingUp} tone="accent" />
        <Stat
          label="Unrealized P&L"
          value={signedMoney(portfolio.totalUnrealizedPnl)}
          sub={`${portfolio.totalPnlPct >= 0 ? "+" : ""}${portfolio.totalPnlPct.toFixed(2)}%`}
          icon={portfolio.totalUnrealizedPnl >= 0 ? TrendingUp : TrendingDown}
          tone={pnlTone}
        />
        <Stat
          label="Realized P&L"
          value={signedMoney(portfolio.totalRealizedPnl)}
          sub={`${transactions.length} transactions`}
          icon={portfolio.totalRealizedPnl >= 0 ? ArrowUpRight : ArrowDownLeft}
          tone={realizedTone}
        />
      </div>

      <Card
        title="Holdings"
        action={
          <div className="flex flex-wrap items-center gap-2">
            {portfolio.holdings.length > 0 && (
              <>
                <button
                  type="button"
                  disabled={pending}
                  className="btn btn-ghost btn-sm"
                  onClick={() =>
                    run(
                      () => refreshMarketPrices(),
                      undefined,
                      (res) => {
                        if (!res) return;
                        toast(
                          res.failed > 0 && res.updated === 0 ? "error" : "success",
                          res.failed > 0
                            ? res.updated === 0 && res.message
                              ? res.message
                              : `Updated ${res.updated} price(s); ${res.failed} failed.`
                            : `Updated ${res.updated} market price(s).`,
                        );
                      },
                    )
                  }
                >
                  <RefreshCw size={14} className={pending ? "animate-spin" : ""} /> Refresh prices
                </button>
                <button className="btn btn-ghost btn-sm" onClick={() => setTxModal({ open: true, holdingId: portfolio.holdings[0].id, symbol: portfolio.holdings[0].symbol })}>
                  <Plus size={14} /> Log trade
                </button>
              </>
            )}
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setImportModal(true)}>
              <Upload size={14} /> Import CSV
            </button>
            <button className="btn btn-primary btn-sm" onClick={() => setHoldingModal({ open: true })}>
              <Plus size={14} /> Add share
            </button>
          </div>
        }
      >
        {portfolio.holdings.length === 0 ? (
          <EmptyState
            icon={TrendingUp}
            title="No share holdings yet"
            text="Add your first stock or ETF holding with its ticker, company name, quantity, and buy price to track P&L."
            action={
              <button className="btn btn-primary" onClick={() => setHoldingModal({ open: true })}>
                <Plus size={14} /> Add share
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-line text-[11.5px] uppercase tracking-wide text-muted">
                  <th className="pb-2.5 font-medium">Share</th>
                  <th className="pb-2.5 text-right font-medium">Qty</th>
                  <th className="pb-2.5 text-right font-medium">Avg Buy</th>
                  <th className="pb-2.5 text-right font-medium">Current Price</th>
                  <th className="pb-2.5 text-right font-medium">Invested</th>
                  <th className="pb-2.5 text-right font-medium">Value</th>
                  <th className="pb-2.5 text-right font-medium">Unrealized P&L</th>
                  <th className="pb-2.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {portfolio.holdings.map((h) => {
                  const editingPrice = priceEdit?.id === h.id;
                  const gain = h.unrealizedPnl >= 0;
                  return (
                    <tr key={h.id} className="hover:bg-surface2/40">
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-2.5">
                          <ShareLogo symbol={h.symbol} companyName={h.companyName} />
                          <div>
                            <div className="flex items-center gap-1.5">
                              <p className="font-medium">{h.companyName}</p>
                              <span className="rounded bg-surface2 px-1.5 py-0.5 text-[10.5px] font-semibold tracking-wide text-muted">{h.symbol}</span>
                            </div>
                            {h.notes && <p className="line-clamp-1 text-[11.5px] text-muted">{h.notes}</p>}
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
                          </form>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setPriceEdit({ id: h.id, value: h.hasMarketPrice ? String(h.currentPrice) : "" })}
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-surface2"
                            title="Update current price"
                          >
                            <span>₹{money(h.currentPrice)}</span>
                            {!h.hasMarketPrice && <span className="text-[10.5px] text-muted">(cost)</span>}
                          </button>
                        )}
                      </td>
                      <td className="py-3 text-right tabular-nums">₹{money(h.investedAmount)}</td>
                      <td className="py-3 text-right font-medium tabular-nums">₹{money(h.currentValue)}</td>
                      <td className={`py-3 text-right font-medium tabular-nums ${gain ? "text-accent" : "text-danger"}`}>
                        <div>{signedMoney(h.unrealizedPnl)}</div>
                        <div className="text-[11px]">
                          {h.unrealizedPnlPct >= 0 ? "+" : ""}
                          {h.unrealizedPnlPct.toFixed(2)}%
                        </div>
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => setTxModal({ open: true, holdingId: h.id, symbol: h.symbol })}
                          >
                            Buy/Sell
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-icon"
                            aria-label={`Edit ${h.symbol}`}
                            title="Edit holding"
                            onClick={() => setHoldingModal({ open: true, edit: h })}
                          >
                            <Edit3 size={13} />
                          </button>
                          <DeleteButton
                            action={() => deleteHolding(h.id)}
                            confirmText={`Delete ${h.symbol} and all its transactions?`}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="Transaction history">
        {transactions.length === 0 ? (
          <p className="text-[13px] text-muted">Buy and sell trades you record will appear here.</p>
        ) : (
          <div className="divide-y divide-line">
            {transactions.map((t) => {
              const isBuy = t.type === "buy";
              const total = t.quantity * t.price;
              return (
                <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center gap-3">
                    <ShareLogo symbol={t.symbol} companyName={t.companyName} />
                    <span className={`chip ${isBuy ? "text-accent" : "text-warn"}`}>{isBuy ? "BUY" : "SELL"}</span>
                    <div>
                      <p className="text-[13px] font-medium">
                        {t.symbol} · {t.quantity} shares @ ₹{money(t.price)}
                      </p>
                      <p className="text-[12px] text-muted">
                        {t.companyName} · {fmtDate(t.tradeDate)}
                        {t.notes ? ` · ${t.notes}` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[13px] font-medium tabular-nums">₹{money(total)}</span>
                    <DeleteButton action={() => deleteTransaction(t.id)} confirmText="Delete this transaction?" />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Modal
        open={holdingModal.open}
        onClose={() => setHoldingModal({ open: false })}
        title={holdingModal.edit ? `Edit ${holdingModal.edit.symbol}` : "Add share investment"}
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const d = formToObject(e.currentTarget);
            run(
              () => saveHolding({ ...d, id: holdingModal.edit?.id ?? "" }),
              holdingModal.edit ? "Holding updated" : "Share added",
              () => setHoldingModal({ open: false }),
            );
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Ticker / Symbol">
              <input
                name="symbol"
                required
                maxLength={20}
                defaultValue={holdingModal.edit?.symbol ?? ""}
                placeholder="AAPL"
                className="input uppercase"
              />
            </Field>
            <Field label="Current Price (₹)" hint="Optional, for P&L">
              <input
                name="currentPrice"
                type="number"
                step="0.01"
                min="0"
                defaultValue={holdingModal.edit?.hasMarketPrice ? holdingModal.edit.currentPrice : ""}
                placeholder="195.50"
                className="input"
              />
            </Field>
          </div>
          <Field label="Company Name">
            <input
              name="companyName"
              required
              maxLength={120}
              defaultValue={holdingModal.edit?.companyName ?? ""}
              placeholder="Apple Inc."
              className="input"
            />
          </Field>
          {!holdingModal.edit && (
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Quantity">
                <input name="quantity" type="number" step="any" min="0.0001" required placeholder="10" className="input" />
              </Field>
              <Field label="Buy Price (₹)">
                <input name="buyPrice" type="number" step="0.01" min="0" required placeholder="180.00" className="input" />
              </Field>
              <Field label="Trade Date">
                <input name="tradeDate" type="date" defaultValue={today} required className="input" />
              </Field>
            </div>
          )}
          <Field label="Notes">
            <input name="notes" maxLength={500} defaultValue={holdingModal.edit?.notes ?? ""} placeholder="Long-term core position" className="input" />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn btn-ghost" onClick={() => setHoldingModal({ open: false })}>
              Cancel
            </button>
            <Submit pending={pending}>{holdingModal.edit ? "Save changes" : "Add share"}</Submit>
          </div>
        </form>
      </Modal>

      <Modal
        open={txModal.open}
        onClose={() => setTxModal({ open: false })}
        title={txModal.symbol ? `Log trade · ${txModal.symbol}` : "Log buy / sell trade"}
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const d = formToObject(e.currentTarget);
            run(
              () => addTransaction(d),
              "Trade recorded",
              () => setTxModal({ open: false }),
            );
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
            <Field label="Type">
              <select name="type" defaultValue="buy" className="input">
                <option value="buy">Buy</option>
                <option value="sell">Sell</option>
              </select>
            </Field>
            <Field label="Trade Date">
              <input name="tradeDate" type="date" defaultValue={today} required className="input" />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Quantity">
              <input name="quantity" type="number" step="any" min="0.0001" required placeholder="5" className="input" />
            </Field>
            <Field label="Price per share (₹)">
              <input name="price" type="number" step="0.01" min="0" required placeholder="190.00" className="input" />
            </Field>
          </div>
          <Field label="Notes">
            <input name="notes" maxLength={500} placeholder="Optional trade note" className="input" />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn btn-ghost" onClick={() => setTxModal({ open: false })}>
              Cancel
            </button>
            <Submit pending={pending}>Record trade</Submit>
          </div>
        </form>
      </Modal>

      <Modal open={importModal} onClose={() => setImportModal(false)} title="Import holdings from CSV">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(
              () => importHoldingsCsv(csvText),
              undefined,
              (res) => {
                if (res) {
                  toast("success", `Imported ${res.imported} holding(s)${res.skipped ? `, skipped ${res.skipped} duplicate(s)` : ""}.`);
                }
                setCsvText("");
                setImportModal(false);
              },
            );
          }}
        >
          <div className="flex items-center justify-between gap-2 rounded-lg border border-line bg-bg px-3 py-2.5 text-[12px]">
            <span className="text-muted">Supports Zerodha, Groww, Angel One, Upstox, INDmoney, Dhan, or UPRISE CSV</span>
            <button type="button" className="btn btn-ghost btn-sm shrink-0" onClick={downloadTemplate}>
              <Download size={13} /> Template
            </button>
          </div>
          <Field label="CSV file">
            <input
              type="file"
              accept=".csv,text/csv"
              className="input py-1.5"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (file) setCsvText(await file.text());
              }}
            />
          </Field>
          <Field label="Or paste CSV">
            <textarea
              rows={5}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={"symbol,companyName,quantity,averageBuyPrice,tradeDate\nRELIANCE,Reliance Industries,10,2850.50," + today}
              className="input font-mono text-[12px]"
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn btn-ghost" onClick={() => setImportModal(false)}>
              Cancel
            </button>
            <Submit pending={pending}>Import holdings</Submit>
          </div>
        </form>
      </Modal>
    </div>
  );
}
