import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import { requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const theme = (await cookies()).get("hp_theme")?.value === "light" ? "light" : "dark";
  return (
    <AppShell theme={theme} user={{ name: user.fullName, email: user.email, avatar: user.avatarUrl, browser: user.settings.browserNotifications }}>
      {children}
    </AppShell>
  );
}
