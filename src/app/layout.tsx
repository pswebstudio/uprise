import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { ToastProvider } from "@/components/client-ui";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Habit Pulse", template: "%s · Habit Pulse" },
  description: "A personal operating system for habits, goals, focus and reflection.",
};

export const viewport: Viewport = { themeColor: "#0b0c0d" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const theme = (await cookies()).get("hp_theme")?.value === "light" ? "light" : "dark";
  return (
    <html lang="en" data-theme={theme} suppressHydrationWarning>
      <body className="min-h-screen antialiased">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
