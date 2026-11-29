import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { getUser, type SessionUser } from "@/lib/auth";

export type Res<T = unknown> = { ok: true; data?: T } | { ok: false; error: string };

/** Wraps a server action: authenticates, validates errors into messages, revalidates pages. */
export async function guard<T = void>(fn: (user: SessionUser) => Promise<T>): Promise<Res<T>> {
  try {
    const user = await getUser();
    if (!user) return { ok: false, error: "Your session has expired. Please sign in again." };
    const data = await fn(user);
    revalidatePath("/", "layout");
    return { ok: true, data };
  } catch (e) {
    if (e instanceof ZodError) return { ok: false, error: e.issues[0]?.message ?? "Invalid input" };
    console.error("[action]", e);
    return { ok: false, error: e instanceof Error && e.message.length < 160 ? e.message : "Something went wrong. Please try again." };
  }
}

export function fail(message: string): never {
  throw new Error(message);
}
