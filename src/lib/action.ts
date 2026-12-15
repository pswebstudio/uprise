import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { getUser, isPinBlocked, type SessionUser } from "@/lib/auth";

export type Res<T = unknown> = { ok: true; data?: T } | { ok: false; error: string };

/** Wraps a server action: authenticates, validates errors into messages, revalidates pages. */
export async function guard<T = void>(
  fn: (user: SessionUser) => Promise<T>,
  opts: { allowPinUnverified?: boolean } = {},
): Promise<Res<T>> {
  try {
    const user = await getUser();
    if (!user) return { ok: false, error: "Your session has expired. Please sign in again." };
    // The PIN gate must be enforced server-side too — otherwise anyone holding
    // the session cookie can call actions directly and skip the unlock screen.
    // verifyPin itself opts out via allowPinUnverified.
    if (!opts.allowPinUnverified && isPinBlocked(user)) {
      return { ok: false, error: "Unlock the app with your PIN to continue." };
    }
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
