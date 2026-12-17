import { Award, Brain, BookOpen, Check, Flag, Flame, Footprints, Gem, List, Lock, ShieldCheck, Target, Timer, Trophy, Waves, type LucideIcon } from "lucide-react";
import { ScoreConfig } from "@/components/score-config";
import { Ring } from "@/components/charts";
import { Card, PageHeader, Progress } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { loadSnapshot } from "@/lib/data";
import { fmtDate, fmtMinutes } from "@/lib/dates";
import { badgeStats, challenges, lifetimeCounts, syncBadges, xpBreakdown } from "@/lib/gamification";
import { disciplineScore, overallStreak } from "@/lib/metrics";

export const metadata = { title: "Achievements" };

const ICONS: Record<string, LucideIcon> = { footprints: Footprints, check: Check, gem: Gem, flame: Flame, book: BookOpen, timer: Timer, brain: Brain, list: List, flag: Flag, target: Target, shield: ShieldCheck, waves: Waves, trophy: Trophy, award: Award };

export default async function AchievementsPage() {
  const user = await requireUser();
  const snap = await loadSnapshot(user);
  const life = await lifetimeCounts(user.id);
  const xp = xpBreakdown(life);
  const badges = await syncBadges(user.id, badgeStats(snap, life));
  const score = disciplineScore(snap);
  const ch = challenges(snap);
  const streak = overallStreak(snap);
  const unlocked = badges.filter((b) => b.unlockedAt).length;

  const fmt = (v: number, unit: string) => (unit === "min" ? fmtMinutes(v) : `${v}${unit}`);

  return (
    <div>
      <PageHeader title="Achievements" subtitle="Progress that's earned through consistency. Never through punishment." />

      <div className="mb-6 grid gap-6 lg:grid-cols-3">
        <Card title="Level & XP">
          <div className="flex items-center gap-4">
            <Ring value={xp.pct} size={92} label={`${xp.level}`} sub="level" />
            <div>
              <p className="text-2xl font-semibold tabular-nums">{xp.total.toLocaleString()} XP</p>
              <p className="text-[12px] text-muted">{xp.next - xp.total} XP to level {xp.level + 1}</p>
              <p className="mt-2 text-[12px] text-muted">
                Best streak {streak.best} days · {unlocked}/{badges.length} badges
              </p>
            </div>
          </div>
          <details className="mt-4 text-[12.5px]">
            <summary className="cursor-pointer text-muted hover:text-fg">How XP is earned</summary>
            <ul className="mt-2 space-y-1">
              {xp.parts.map((p) => (
                <li key={p.label} className="flex justify-between text-muted">
                  <span>
                    {p.label} <span className="text-[11px]">({p.each})</span>
                  </span>
                  <span className="tabular-nums text-fg">{p.xp}</span>
                </li>
              ))}
            </ul>
          </details>
        </Card>

        <Card title="Discipline score" className="lg:col-span-2">
          <div className="grid gap-6 md:grid-cols-[auto_1fr]">
            <div className="flex flex-col items-center gap-2">
              <Ring value={score.score} size={112} stroke={9} label={score.hasData ? String(score.score) : "N/A"} sub="/ 100" />
              <p className="text-[11.5px] text-muted">Rolling 14 days</p>
            </div>
            <ScoreConfig parts={score.parts.map((p) => ({ key: p.key, label: p.label, help: p.help, weight: p.weight, value: p.value }))} />
          </div>
        </Card>
      </div>

      <div className="mb-6 grid gap-6 md:grid-cols-2">
        {[
          { title: "Weekly challenges", sub: `Resets ${fmtDate(ch.nextWeek)}`, list: ch.weekly },
          { title: "Monthly challenges", sub: `Since ${fmtDate(ch.monthStart)}`, list: ch.monthly },
        ].map((g) => (
          <Card key={g.title} title={g.title} action={<span className="text-[11.5px] text-muted">{g.sub}</span>}>
            <ul className="space-y-4">
              {g.list.map((c) => {
                const done = c.progress >= c.target;
                return (
                  <li key={c.id}>
                    <div className="flex items-center justify-between text-[13px]">
                      <span className="flex items-center gap-2 font-medium">
                        {done && <Check size={14} className="text-accent" />}
                        {c.title}
                      </span>
                      <span className="text-[12px] tabular-nums text-muted">
                        {fmt(Math.min(c.progress, c.target), c.unit)} / {fmt(c.target, c.unit)}
                      </span>
                    </div>
                    <p className="text-[12px] text-muted">{c.description}</p>
                    <Progress value={(c.progress / c.target) * 100} className="mt-1.5" />
                  </li>
                );
              })}
            </ul>
          </Card>
        ))}
      </div>

      <Card title="Badges">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {badges.map((b) => {
            const Icon = ICONS[b.icon] ?? Award;
            const on = !!b.unlockedAt;
            return (
              <div key={b.code} className={`flex items-start gap-3 rounded-xl border p-3.5 ${on ? "border-accent/30 bg-accent-soft/40" : "border-line"}`}>
                <div className={`grid size-10 shrink-0 place-items-center rounded-xl ${on ? "bg-accent text-accent-fg" : "bg-surface2 text-muted"}`}>{on ? <Icon size={18} /> : <Lock size={16} />}</div>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium">{b.name}</p>
                  <p className="text-[12px] text-muted">{b.description}</p>
                  {on ? (
                    <p className="mt-1.5">
                      <span className="chip chip-up">Unlocked {fmtDate(b.unlockedAt!.toISOString().slice(0, 10))} · +{b.xp} XP</span>
                    </p>
                  ) : (
                    <div className="mt-2">
                      <Progress value={(b.progress / b.target) * 100} />
                      <p className="mt-1 text-[11px] text-muted">
                        {b.progress}/{b.target}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
