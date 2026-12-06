"use client";

import { useMemo, useState } from "react";
import { BookMarked, CheckCircle2, Clock, Edit3, Plus, Search } from "lucide-react";
import { deleteDecision, saveDecision } from "@/actions/decisions";
import { DeleteButton, Field, Modal, SegmentedLinks, Submit, formToObject, useRun } from "@/components/client-ui";
import { Card, EmptyState, Stat } from "@/components/ui";
import { fmtDate } from "@/lib/dates";
import type { decisionJournal } from "@/db/schema";

type DecisionRow = typeof decisionJournal.$inferSelect;

const CATEGORIES = ["Personal", "Financial", "Career", "Business", "Health and lifestyle", "Other"] as const;

export function DecisionsClient({ decisions, today }: { decisions: DecisionRow[]; today: string }) {
  const { run, pending } = useRun();
  const [query, setQuery] = useState("");
  const [catFilter, setCatFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "reviewed">("all");
  const [modal, setModal] = useState<{ open: boolean; edit?: DecisionRow }>({ open: false });
  const [confidence, setConfidence] = useState<number>(70);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return decisions.filter((d) => {
      if (catFilter !== "all" && d.category !== catFilter) return false;
      if (statusFilter !== "all" && d.status !== statusFilter) return false;
      if (q) {
        const hay = `${d.title} ${d.description} ${d.reasoning} ${d.expectedOutcome} ${d.actualOutcome ?? ""} ${d.lessonsLearned ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [decisions, query, catFilter, statusFilter]);

  const reviewedCount = decisions.filter((d) => d.status === "reviewed").length;
  const dueForReview = decisions.filter((d) => d.status === "open" && d.reviewDate && d.reviewDate <= today).length;
  const avgConfidence = decisions.length
    ? Math.round(decisions.reduce((a, d) => a + d.confidence, 0) / decisions.length)
    : 0;

  const openModal = (edit?: DecisionRow) => {
    setConfidence(edit?.confidence ?? 70);
    setModal({ open: true, edit });
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Decisions logged" value={decisions.length} sub="Total entries" icon={BookMarked} tone="accent" />
        <Stat label="Reviewed" value={reviewedCount} sub={`${decisions.length - reviewedCount} awaiting outcome`} icon={CheckCircle2} />
        <Stat label="Due for review" value={dueForReview} sub="Review date reached" icon={Clock} tone={dueForReview > 0 ? "warn" : undefined} />
        <Stat label="Avg confidence" value={decisions.length ? `${avgConfidence}%` : "—"} sub="At decision time" icon={BookMarked} />
      </div>

      <Card
        title="Decision log"
        action={
          <button type="button" className="btn btn-primary btn-sm" onClick={() => openModal()}>
            <Plus size={14} /> Log decision
          </button>
        }
      >
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <div className="relative min-w-[200px] flex-1">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search decisions, reasoning, outcomes..."
              className="input h-9 pl-8 text-[12.5px]"
            />
          </div>
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            aria-label="Filter by category"
            className="input h-9 w-44 py-1 text-[12.5px]"
          >
            <option value="all">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <SegmentedLinks
            value={statusFilter}
            onChange={(v) => setStatusFilter(v as "all" | "open" | "reviewed")}
            options={[
              { value: "all", label: "All" },
              { value: "open", label: "Open" },
              { value: "reviewed", label: "Reviewed" },
            ]}
          />
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={BookMarked}
            title={decisions.length === 0 ? "No decisions recorded yet" : "No matching decisions"}
            text="Record key financial, career, and personal decisions with your reasoning and review them later to sharpen judgment."
            action={
              <button type="button" className="btn btn-primary" onClick={() => openModal()}>
                <Plus size={14} /> Log first decision
              </button>
            }
          />
        ) : (
          <div className="space-y-4">
            {filtered.map((d) => {
              const isReviewed = d.status === "reviewed";
              const isDue = !isReviewed && d.reviewDate && d.reviewDate <= today;
              return (
                <div key={d.id} className="rounded-xl border border-line bg-bg/40 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="chip text-accent">{d.category}</span>
                        <span className={`chip ${isReviewed ? "text-accent" : isDue ? "text-warn" : "text-muted"}`}>
                          {isReviewed ? "Reviewed" : isDue ? "Review due" : "Open"}
                        </span>
                        <span className="text-[12px] text-muted">
                          {fmtDate(d.decisionDate, { month: "short", day: "numeric", year: "numeric" })} · {d.confidence}% confidence
                        </span>
                        {d.reviewDate && (
                          <span className="text-[12px] text-muted">
                            · Review {fmtDate(d.reviewDate, { month: "short", day: "numeric", year: "numeric" })}
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1.5 text-[15px] font-semibold">{d.title}</h3>
                    </div>
                    <div className="flex items-center gap-1">
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => openModal(d)}>
                        <Edit3 size={13} /> {isReviewed ? "Edit" : "Review / Edit"}
                      </button>
                      <DeleteButton action={() => deleteDecision(d.id)} confirmText="Delete this decision entry?" />
                    </div>
                  </div>

                  <p className="mt-2 text-[13px] text-muted">{d.description}</p>

                  <div className="mt-3 grid gap-3 border-t border-line/70 pt-3 text-[12.5px] md:grid-cols-2">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Why / Reasoning</p>
                      <p className="mt-0.5">{d.reasoning}</p>
                      {d.possibleRisks && (
                        <>
                          <p className="mt-2 text-[11px] font-semibold uppercase tracking-wide text-muted">Possible Risks</p>
                          <p className="mt-0.5 text-muted">{d.possibleRisks}</p>
                        </>
                      )}
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Expected Outcome</p>
                      <p className="mt-0.5">{d.expectedOutcome}</p>
                      {d.actualOutcome && (
                        <>
                          <p className="mt-2 text-[11px] font-semibold uppercase tracking-wide text-accent">Actual Outcome</p>
                          <p className="mt-0.5">{d.actualOutcome}</p>
                        </>
                      )}
                      {d.lessonsLearned && (
                        <>
                          <p className="mt-2 text-[11px] font-semibold uppercase tracking-wide text-accent">Lessons Learned</p>
                          <p className="mt-0.5">{d.lessonsLearned}</p>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Modal
        open={modal.open}
        onClose={() => setModal({ open: false })}
        title={modal.edit ? "Edit / Review decision" : "Log a decision"}
        wide
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const d = formToObject(e.currentTarget);
            run(
              () => saveDecision({ ...d, id: modal.edit?.id ?? "", confidence }),
              modal.edit ? "Decision updated" : "Decision logged",
              () => setModal({ open: false }),
            );
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Decision title">
              <input name="title" required maxLength={160} defaultValue={modal.edit?.title ?? ""} placeholder="Switch to index fund SIP" className="input" />
            </Field>
            <Field label="Category">
              <select name="category" defaultValue={modal.edit?.category ?? "Personal"} className="input">
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <Field label="Description">
            <textarea name="description" required rows={2} maxLength={2000} defaultValue={modal.edit?.description ?? ""} placeholder="What are you deciding?" className="input" />
          </Field>

          <Field label="Why are you making this decision?">
            <textarea name="reasoning" required rows={2} maxLength={2000} defaultValue={modal.edit?.reasoning ?? ""} placeholder="Key assumptions, context, and alternatives considered..." className="input" />
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Expected outcome">
              <textarea name="expectedOutcome" required rows={2} maxLength={1500} defaultValue={modal.edit?.expectedOutcome ?? ""} placeholder="What do you expect to happen?" className="input" />
            </Field>
            <Field label="Possible risks">
              <textarea name="possibleRisks" rows={2} maxLength={1500} defaultValue={modal.edit?.possibleRisks ?? ""} placeholder="What could go wrong?" className="input" />
            </Field>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={`Confidence (${confidence}%)`}>
              <input
                type="range"
                min="0"
                max="100"
                step="5"
                value={confidence}
                onChange={(e) => setConfidence(Number(e.target.value))}
                className="mt-2 w-full accent-[var(--accent)]"
              />
            </Field>
            <Field label="Decision date">
              <input name="decisionDate" type="date" required defaultValue={modal.edit?.decisionDate ?? today} className="input" />
            </Field>
            <Field label="Review date" hint="Optional">
              <input name="reviewDate" type="date" defaultValue={modal.edit?.reviewDate ?? ""} className="input" />
            </Field>
          </div>

          <div className="grid gap-3 border-t border-line pt-3 sm:grid-cols-2">
            <Field label="Actual outcome (for review)">
              <textarea name="actualOutcome" rows={2} maxLength={2000} defaultValue={modal.edit?.actualOutcome ?? ""} placeholder="Fill in when reviewing..." className="input" />
            </Field>
            <Field label="Lessons learned (for review)">
              <textarea name="lessonsLearned" rows={2} maxLength={2000} defaultValue={modal.edit?.lessonsLearned ?? ""} placeholder="What would you repeat or change?" className="input" />
            </Field>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn btn-ghost" onClick={() => setModal({ open: false })}>
              Cancel
            </button>
            <Submit pending={pending}>{modal.edit ? "Save decision" : "Log decision"}</Submit>
          </div>
        </form>
      </Modal>
    </div>
  );
}
