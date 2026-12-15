import { z } from "zod";
import { getUser, isPinBlocked } from "@/lib/auth";
import { buildCoach, narrate } from "@/lib/coach";
import { loadSnapshot } from "@/lib/data";

export const dynamic = "force-dynamic";

const body = z.object({
  mode: z.enum(["patterns", "plan", "weekly", "goal", "triggers"]),
  goalId: z.string().uuid().optional(),
  badHabitId: z.string().uuid().optional(),
});

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (isPinBlocked(user)) return Response.json({ error: "Unlock the app with your PIN to continue." }, { status: 403 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 });
  const snap = await loadSnapshot(user, 120);
  const result = buildCoach(snap, parsed.data.mode, parsed.data);
  if (result.source === "data" && user.settings.aiUsesData) result.narrative = await narrate(result);
  return Response.json(result);
}
