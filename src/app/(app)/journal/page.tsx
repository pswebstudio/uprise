import Link from "next/link";
import { eq, and } from "drizzle-orm";
import { DateJump, JournalForm } from "@/components/journal-form";
import { MoodIcon } from "@/components/mood";
import { Lines } from "@/components/charts";
import { Card, PageHeader } from "@/components/ui";
import { db } from "@/db";
import { journalEntries } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { loadSnapshot } from "@/lib/data";
import { addDays, fmtDate, fmtLong } from "@/lib/dates";

export const metadata = { title: "Journal" };

export default async function JournalPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const { date: q } = await searchParams;
  const user = await requireUser();
  const snap = await loadSnapshot(user, 90);
  const { today } = snap;
  const date = q && /^\d{4}-\d{2}-\d{2}$/.test(q) && q <= today ? q : today;
  const [entry] = await db.select().from(journalEntries).where(and(eq(journalEntries.userId, user.id), eq(journalEntries.entryDate, date))).limit(1);
  const entries = [...snap.journal].reverse().slice(0, 20);

  const moodByDay = new Map<string, number[]>();
  for (const m of snap.moods) moodByDay.set(m.logDate, [...(moodByDay.get(m.logDate) ?? []), m.mood]);
  const moodSeries = Array.from({ length: 21 }, (_, i) => {
    const d = addDays(today, i - 20);
    const v = moodByDay.get(d);
    return { label: fmtDate(d), mood: v ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null };
  });

  return (
    <div>
      <PageHeader
        title="Journal"
        subtitle={fmtLong(date)}
        actions={
          <>
            <Link href={`/journal?date=${addDays(date, -1)}`} className="btn btn-sm" aria-label="Previous day">
              ←
            </Link>
            <DateJump date={date} max={today} />
            {date < today && (
              <Link href={`/journal?date=${addDays(date, 1)}`} className="btn btn-sm" aria-label="Next day">
                →
              </Link>
            )}
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
        <JournalForm key={date} date={date} entry={entry ?? null} />
        <aside className="space-y-6">
          <Card title="Mood · 3 weeks">
            <Lines data={moodSeries} series={[{ key: "mood", name: "Mood (1–5)" }]} domain={[1, 5]} height={140} />
          </Card>
          <Card title="Past entries" pad={false}>
            <ul className="max-h-[28rem] divide-y divide-line overflow-y-auto">
              {entries.length === 0 && <li className="p-5 text-[13px] text-muted">No entries yet — your first one is a click away.</li>}
              {entries.map((e) => (
                <li key={e.id}>
                  <Link href={`/journal?date=${e.entryDate}`} className={`block px-5 py-3 hover:bg-surface2 ${e.entryDate === date ? "bg-surface2" : ""}`}>
                    <div className="flex items-center justify-between text-[12px] text-muted">
                      {fmtDate(e.entryDate, { weekday: "short", month: "short", day: "numeric" })}
                      <MoodIcon value={e.mood} size={14} />
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[12.5px]">{e.accomplished || e.eveningReflection || e.wins || e.morningIntention || "Entry"}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </aside>
      </div>
    </div>
  );
}
