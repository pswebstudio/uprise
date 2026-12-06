import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function Home() {
  try {
    const user = await getUser();
    redirect(user ? "/dashboard" : "/login");
  } catch (e) {
    // Re-throw Next.js internal redirect errors; fall back to /login only on unexpected DB/auth errors.
    if (e instanceof Error && "digest" in e && typeof (e as { digest?: string }).digest === "string" && (e as { digest: string }).digest.startsWith("NEXT_REDIRECT")) {
      throw e;
    }
    console.error("[home:getUser]", e);
    redirect("/login");
  }
}
