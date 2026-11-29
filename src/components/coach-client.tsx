"use client";

import { useState } from "react";
import { CalendarCheck, Eye, HelpCircle, Lightbulb, Loader2, Search, ShieldAlert, Sparkles, Target } from "lucide-react";
import { Card } from "@/components/ui";
import { useToast } from "@/components/client-ui";
import type { CoachResult } from "@/lib/coach";

type Mode = "patterns" | "plan" | "weekly" | "goal" | "triggers";

const ACTIONS: { mode: Mode; title: string; text: string; icon: typeof Search }[] = [
  { mode: "patterns", title: "Analyze my patterns", text: "Find recurring problems in habits, routine and triggers.", icon: Search },
  { mode: "plan", title: "Plan my day", text: "Build today's plan from your routine, habits and tasks.", icon: CalendarCheck },
  { mode: "weekly", title: "Summarize my week", text: "A factual recap compared with last week.", icon: Sparkles },
  { mode: "goal", title: "Break down a goal", text: "Turn a big goal into smaller actions.", icon: Target },
  { mode: "triggers", title: "Handle my triggers", text: "Strategies for avoiding a bad habit's triggers.", icon: ShieldAlert },
];

export function CoachClient({ goals, bad, enabled, llm }: { goals: { id: string; title: string }[]; bad: { id: string; name: string }[]; enabled: boolean; llm: boolean }) {
  const toast = useToast();
  const [loading, setLoading] = useState<Mode | null>(null);
  const [result, setResult] = useState<CoachResult | null>(null);
  const [goalId, setGoalId] = useState(goals[0]?.id ?? "");
  const [badId, setBadId] = useState(bad[0]?.id ?? "");

  const ask = async (mode: Mode) => {
    if (mode === "goal" && !goalId) return toast("error", "Create a goal first.");
    if (mode === "triggers" && !badId) return toast("error", "Track a bad habit first.");
    setLoading(mode);
    try {
      const res = await fetch("/api/coach", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mode, goalId: mode === "goal" ? goalId : undefined, badHabitId: mode === "triggers" ? badId : undefined }) });
      if (!res.ok) throw new Error();
      setResult(await res.json());
    } catch {
      toast("error", "The coach couldn't respond. Please try again.");
    } finally {
      setLoading(null);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
      <div className="space-y-3">
        {!enabled && <div className="card border-warn/40 p-3.5 text-[12.5px] text-warn">AI data use is off in Settings → Privacy. The coach will only give general guidance.</div>}
        {ACTIONS.map((a) => (
          <div key={a.mode} className="card p-4">
            <div className="flex items-start gap-3">
              <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent">
                <a.icon size={16} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] font-medium">{a.title}</p>
                <p className="text-[12px] text-muted">{a.text}</p>
                {a.mode === "goal" && goals.length > 0 && (
                  <select className="input mt-2" value={goalId} onChange={(e) => setGoalId(e.target.value)} aria-label="Goal">
                    {goals.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.title}
                      </option>
                    ))}
                  </select>
                )}
                {a.mode === "triggers" && bad.length > 0 && (
                  <select className="input mt-2" value={badId} onChange={(e) => setBadId(e.target.value)} aria-label="Bad habit">
                    {bad.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                )}
                <button className="btn btn-sm mt-3" disabled={!!loading} onClick={() => ask(a.mode)}>
                  {loading === a.mode ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />} Ask coach
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div>
        {!result ? (
          <div className="card grid min-h-80 place-items-center p-8 text-center">
            <div>
              <Sparkles className="mx-auto mb-3 text-accent" />
              <p className="font-medium">Your coach reads only your own data</p>
              <p className="mx-auto mt-1 max-w-sm text-[13px] text-muted">Every answer separates what the data shows, what is a suggestion and what is an assumption. Pick an action to begin.</p>
            </div>
          </div>
        ) : (
          <div className="space-y-4 fade-in">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold">{result.title}</h2>
              <span className="chip">{result.narrative ? "AI-written summary" : result.source === "data" ? "Rule-based · your data" : "General guidance"}</span>
            </div>
            {result.narrative && <div className="card border-accent/30 bg-accent-soft/40 p-4 text-[13.5px] leading-relaxed">{result.narrative}</div>}
            <Card title="Observed in your data" action={<Eye size={14} className="text-info" />}>
              <ul className="list-disc space-y-1.5 pl-4 text-[13px]">
                {result.observations.map((o, i) => (
                  <li key={i}>{o}</li>
                ))}
              </ul>
            </Card>
            {result.plan && result.plan.length > 0 && (
              <Card title="Plan">
                <ul className="space-y-2 text-[13px]">
                  {result.plan.map((p, i) => (
                    <li key={i} className="flex gap-3">
                      <span className="w-14 shrink-0 text-[12px] tabular-nums text-muted">{p.when}</span>
                      <span>{p.text}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
            {result.suggestions.length > 0 && (
              <Card title="Suggestions to try" action={<Lightbulb size={14} className="text-accent" />}>
                <ul className="list-disc space-y-1.5 pl-4 text-[13px]">
                  {result.suggestions.map((o, i) => (
                    <li key={i}>{o}</li>
                  ))}
                </ul>
              </Card>
            )}
            <Card title="Assumptions & limits" action={<HelpCircle size={14} className="text-warn" />}>
              <ul className="list-disc space-y-1.5 pl-4 text-[13px] text-muted">
                {result.assumptions.map((o, i) => (
                  <li key={i}>{o}</li>
                ))}
              </ul>
            </Card>
          </div>
        )}
        <p className="mt-4 text-[11.5px] text-muted">{llm ? "Optional AI narration is enabled on this server. Only the computed summary above is sent — never raw journal text." : "Analysis runs on the server using rules over your own data. Set OPENAI_API_KEY to add an optional AI-written summary."} The coach does not provide medical or psychological advice.</p>
      </div>
    </div>
  );
}

