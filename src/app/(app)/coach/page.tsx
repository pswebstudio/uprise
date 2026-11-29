import { CoachClient } from "@/components/coach-client";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { db } from "@/db";
import { badHabits, goals } from "@/db/schema";
import { and, eq } from "drizzle-orm";

export const metadata = { title: "AI Coach" };

export default async function CoachPage() {
  const user = await requireUser();
  const [g, b] = await Promise.all([
    db.select({ id: goals.id, title: goals.title }).from(goals).where(and(eq(goals.userId, user.id), eq(goals.status, "active"))),
    db.select({ id: badHabits.id, name: badHabits.name }).from(badHabits).where(and(eq(badHabits.userId, user.id), eq(badHabits.archived, false))),
  ]);
  return (
    <div>
      <PageHeader title="AI Coach" subtitle="Evidence from your own data, clearly separated from suggestions and assumptions." />
      <CoachClient goals={g} bad={b} enabled={user.settings.aiUsesData} llm={Boolean(process.env.OPENAI_API_KEY)} />
    </div>
  );
}
