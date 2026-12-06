import type {
  achievements,
  cashFlowEntries,
  goals,
  habitLogs,
  habits,
  journalEntries,
  lifeEvents,
  shareHoldings,
  shareTransactions,
  userAchievements,
} from "@/db/schema";

export type TimelineCategory = "Goal" | "Achievement" | "Habit" | "Journal" | "Financial" | "Personal";

export type TimelineEvent = {
  id: string;
  date: string; // YYYY-MM-DD
  category: TimelineCategory;
  title: string;
  details: string;
  customId?: string;
};

export function buildLifeTimeline({
  goalRows,
  achRows,
  userAchRows,
  habitRows,
  habitLogRows,
  journalRows,
  holdingRows,
  txRows,
  cashRows,
  customRows,
}: {
  goalRows: (typeof goals.$inferSelect)[];
  achRows: (typeof achievements.$inferSelect)[];
  userAchRows: (typeof userAchievements.$inferSelect)[];
  habitRows: (typeof habits.$inferSelect)[];
  habitLogRows: (typeof habitLogs.$inferSelect)[];
  journalRows: (typeof journalEntries.$inferSelect)[];
  holdingRows: (typeof shareHoldings.$inferSelect)[];
  txRows: (typeof shareTransactions.$inferSelect)[];
  cashRows: (typeof cashFlowEntries.$inferSelect)[];
  customRows: (typeof lifeEvents.$inferSelect)[];
}): TimelineEvent[] {
  const events: TimelineEvent[] = [];

  for (const g of goalRows) {
    if (g.status === "completed") {
      const date = (g.completedAt ? g.completedAt.toISOString() : g.createdAt.toISOString()).slice(0, 10);
      events.push({
        id: `goal:${g.id}`,
        date,
        category: "Goal",
        title: `Completed goal: ${g.title}`,
        details: g.description || `${g.category} (${g.horizon}-term)`,
      });
    }
  }

  const achById = new Map(achRows.map((a) => [a.id, a]));
  for (const ua of userAchRows) {
    const a = achById.get(ua.achievementId);
    if (!a) continue;
    events.push({
      id: `ach:${ua.id}`,
      date: ua.unlockedAt.toISOString().slice(0, 10),
      category: "Achievement",
      title: `Unlocked badge: ${a.name}`,
      details: `${a.description} (+${a.xpReward} XP)`,
    });
  }

  const habitById = new Map(habitRows.map((h) => [h.id, h]));
  const logsByHabit = new Map<string, (typeof habitLogs.$inferSelect)[]>();
  for (const l of habitLogRows) {
    const arr = logsByHabit.get(l.habitId) ?? [];
    arr.push(l);
    logsByHabit.set(l.habitId, arr);
  }
  const milestones = [1, 10, 25, 50, 100, 250];
  for (const [hid, logs] of logsByHabit) {
    const h = habitById.get(hid);
    if (!h) continue;
    const sorted = [...logs].sort((a, b) => a.logDate.localeCompare(b.logDate));
    for (const m of milestones) {
      if (sorted.length >= m) {
        const log = sorted[m - 1];
        events.push({
          id: `habit:${hid}:${m}`,
          date: log.logDate,
          category: "Habit",
          title: m === 1 ? `Started habit: ${h.name}` : `${m} check-ins on ${h.name}`,
          details: `${h.category} · ${h.frequency} habit`,
        });
      }
    }
  }

  for (const j of journalRows) {
    const highlight = j.wins || j.accomplished || j.eveningReflection;
    if (!highlight && (j.mood ?? 0) < 4) continue;
    events.push({
      id: `journal:${j.id}`,
      date: j.entryDate,
      category: "Journal",
      title: j.wins ? `Win: ${j.wins.slice(0, 72)}` : `Journal reflection`,
      details: (highlight || `Mood ${j.mood}/5`).slice(0, 220),
    });
  }

  const holdingById = new Map(holdingRows.map((h) => [h.id, h]));
  for (const t of txRows) {
    const h = holdingById.get(t.holdingId);
    events.push({
      id: `tx:${t.id}`,
      date: t.tradeDate,
      category: "Financial",
      title: `${t.type === "buy" ? "Bought" : "Sold"} ${t.quantity} ${h?.symbol ?? "shares"}`,
      details: `${h?.companyName ?? ""} @ ₹${t.price.toLocaleString("en-IN")}`,
    });
  }

  // Monthly positive cash-flow milestones
  const monthNet = new Map<string, { in: number; out: number }>();
  for (const c of cashRows) {
    const ym = c.entryDate.slice(0, 7);
    const cur = monthNet.get(ym) ?? { in: 0, out: 0 };
    if (c.type === "income") cur.in += c.amount;
    else cur.out += c.amount;
    monthNet.set(ym, cur);
  }
  for (const [ym, v] of monthNet) {
    if (v.in > 0 && v.in - v.out > 0) {
      events.push({
        id: `cf-month:${ym}`,
        date: `${ym}-01`,
        category: "Financial",
        title: `Positive cash flow month (${ym})`,
        details: `Net saved ₹${Math.round(v.in - v.out).toLocaleString("en-IN")} (₹${Math.round(v.in).toLocaleString("en-IN")} in vs ₹${Math.round(v.out).toLocaleString("en-IN")} out)`,
      });
    }
  }

  for (const ev of customRows) {
    const cat = (["Goal", "Achievement", "Habit", "Journal", "Financial", "Personal"].includes(ev.category)
      ? ev.category
      : "Personal") as TimelineCategory;
    events.push({
      id: `custom:${ev.id}`,
      date: ev.eventDate,
      category: cat,
      title: ev.title,
      details: ev.details ?? "",
      customId: ev.id,
    });
  }

  return events.sort((a, b) => b.date.localeCompare(a.date));
}
