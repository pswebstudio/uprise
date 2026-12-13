"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Lock } from "lucide-react";
import { verifyPin } from "@/actions/security";
import { logout } from "@/actions/auth";
import { PasswordInput, Submit, formToObject, useRun } from "@/components/client-ui";

export function PinGate({ email }: { email: string }) {
  const { run, pending } = useRun();
  const router = useRouter();
  const [pin, setPin] = useState("");

  return (
    <main className="grid min-h-screen place-items-center px-4 py-10">
      <div className="w-full max-w-sm text-center">
        <div className="mb-6 flex items-center justify-center gap-2.5">
          <Image src="/icon.png" alt="" width={36} height={36} className="size-9 rounded-[10px] object-contain" />
          <span className="text-xl font-bold tracking-tight">Uprise</span>
        </div>
        <div className="card p-6 text-left shadow-xl sm:p-7">
          <div className="mb-3 grid size-11 place-items-center rounded-full bg-accent-soft text-accent">
            <Lock size={19} />
          </div>
          <h1 className="text-[22px] font-bold tracking-tight">Enter your PIN</h1>
          <p className="mb-5 mt-1 text-sm text-muted">
            Welcome back. You&apos;re signed in as <span className="font-semibold text-fg">{email}</span> — just enter your PIN to open the app. No password needed.
          </p>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              const d = formToObject(e.currentTarget);
              run(() => verifyPin(d), undefined, () => { setPin(""); router.refresh(); });
            }}
          >
            <PasswordInput
              name="pin" inputMode="numeric" autoComplete="current-password" required
              minLength={4} maxLength={6} pattern="\d{4,6}" placeholder="••••"
              value={pin} onChange={(e) => setPin(e.target.value.replace(/[^\d]/g, ""))}
              className="text-center text-2xl tracking-[0.4em]" autoFocus aria-label="PIN"
            />
            <Submit pending={pending} className="w-full">Unlock</Submit>
          </form>
          <form action={logout} className="mt-4 text-center">
            <button className="text-[13px] font-medium text-muted hover:text-fg" type="submit">Forgot PIN? Sign out and reset</button>
          </form>
        </div>
        <p className="mt-5 text-[13px] text-muted">Your PIN never leaves this device&apos;s session — it only unlocks the app.</p>
      </div>
    </main>
  );
}
