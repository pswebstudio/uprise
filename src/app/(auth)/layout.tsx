import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getUser } from "@/lib/auth";

export default async function AuthLayout({ children }: { children: ReactNode }) {
  if (await getUser()) redirect("/dashboard");
  return (
    <main className="grid min-h-screen place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center justify-center gap-2.5">
          <img src="/icon.png" alt="" className="size-9 rounded-[10px] object-contain" />
          <span className="text-lg font-semibold tracking-tight">Uprise</span>
        </div>
        <div className="card p-6 shadow-xl">{children}</div>
        <p className="mt-6 text-center text-[12px] text-muted">Your personal operating system for building discipline.</p>
      </div>
    </main>
  );
}
