
import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { ToastProvider } from "@/components/client-ui";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
  title: {
    default: "UPRISE",
    template: "%s · UPRISE",
  },
  description:
    "UPRISE helps you manage daily routines, habits, goals, investments and cash flow in one place.",
  applicationName: "UPRISE",
  openGraph: {
    title: "UPRISE",
    description:
      "UPRISE helps you manage daily routines, habits, goals, investments and cash flow in one place.",
    images: [{ url: "/icon.png", width: 512, height: 512, alt: "UPRISE" }],
  },
  twitter: {
    card: "summary",
    title: "UPRISE",
    description:
      "UPRISE helps you manage daily routines, habits, goals, investments and cash flow in one place.",
    images: ["/icon.png"],
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon.png", type: "image/png" },
    ],
    apple: "/icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#00b386",
};

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const theme =
    (await cookies()).get("hp_theme")?.value === "dark" ? "dark" : "light";

  return (
    <html lang="en" data-theme={theme} suppressHydrationWarning>
      <body className="min-h-screen antialiased">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
