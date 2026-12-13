import Image from "next/image";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getUser } from "@/lib/auth";

export default async function AuthLayout({ children }: { children: ReactNode }) {
  if (await getUser()) redirect("/dashboard");
  return (
    <main className="grid min-h-screen place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center justify-center gap-2.5">
          <Image
            src="/icon.png"
            alt="UPRISE logo"
            width={36}
            height={36}
            priority
            className="size-9 rounded-[10px] object-contain"
          />
          <span className="text-xl font-bold tracking-tight">Uprise</span>
        </div>
        <div className="card p-6 shadow-xl sm:p-7">{children}</div>
        <p className="mt-6 text-center text-[13px] text-muted">Track shares, cash flow and your habits — in one simple place.</p>
      </div>
    </main>
  );
}
