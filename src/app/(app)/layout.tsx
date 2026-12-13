import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import { PinGate } from "@/components/pin-gate";
import { getSessionInfo, requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const theme = (await cookies()).get("hp_theme")?.value === "dark" ? "dark" : "light";
  // Groww-style PIN gate: signed-in session stays valid, the app asks for the PIN each time.
  const sessionInfo = await getSessionInfo();
  if (user.pinEnabled && sessionInfo && !sessionInfo.pinVerified) {
    return <PinGate email={user.email} />;
  }
  return (
    <AppShell theme={theme} user={{ name: user.fullName, email: user.email, avatar: user.avatarUrl, browser: user.settings.browserNotifications }}>
      {children}
    </AppShell>
  );
}
