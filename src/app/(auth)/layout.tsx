import { Activity } from "lucide-react";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getUser } from "@/lib/auth";

export default async function AuthLayout({ children }: { children: ReactNode }) {
  if (await getUser()) redirect("/dashboard");
  return (
    <main className="grid min-h-screen place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center justify-center gap-2.5">
          <div className="grid size-9 place-items-center rounded-[10px] bg-accent text-accent-fg">
            <Activity size={18} strokeWidth={2.5} />
          </div>
          <span className="text-lg font-semibold tracking-tight">Habit Pulse</span>
        </div>
        <div className="card p-6 shadow-xl">{children}</div>
        <p className="mt-6 text-center text-[12px] text-muted">Your personal operating system for building discipline.</p>
      </div>
    </main>
  );
}
