"use client";

import { useState } from "react";
import { KeyRound, ShieldCheck, Smartphone } from "lucide-react";
import { beginTotpSetup, confirmTotp, disableTotp, removePin, setPin } from "@/actions/security";
import { Field, Modal, Submit, formToObject, useRun, useToast } from "@/components/client-ui";
import { Card } from "@/components/ui";

export function SecurityClient({ pinEnabled, totpEnabled, authProvider }: { pinEnabled: boolean; totpEnabled: boolean; authProvider: string }) {
  const { run, pending } = useRun();
  const toast = useToast();
  const [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null);
  const [backupCodes, setBackupCodes] = useState<string[]>([]);

  return (
    <div className="space-y-6">
      {/* ── App PIN (Groww-style quick unlock) ── */}
      <Card title="App PIN — quick unlock">
        <p className="mb-4 text-sm text-muted">
          Set a 4–6 digit PIN. After that, opening UPRISE on this device asks only for your PIN — you stay signed in for 30 days, no password typing every time.
        </p>
        {pinEnabled ? (
          <div className="space-y-5">
            <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); run(() => setPin(formToObject(e.currentTarget)), "PIN changed"); }}>
              <Field label="Current PIN"><input name="currentPin" type="password" inputMode="numeric" required className="input !w-36" /></Field>
              <Field label="New PIN (4–6 digits)"><input name="pin" type="password" inputMode="numeric" required pattern="\d{4,6}" className="input !w-36" /></Field>
              <Submit pending={pending}>Change PIN</Submit>
            </form>
            <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); run(() => removePin(formToObject(e.currentTarget)), "PIN removed"); }}>
              <Field label="Remove PIN — enter current PIN"><input name="pin" type="password" inputMode="numeric" required className="input !w-36" /></Field>
              <button type="submit" disabled={pending} className="btn btn-danger">Remove PIN</button>
            </form>
          </div>
        ) : (
          <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); run(() => setPin(formToObject(e.currentTarget)), "PIN set — you'll unlock with it next time"); }}>
            <Field label="New PIN (4–6 digits)"><input name="pin" type="password" inputMode="numeric" required pattern="\d{4,6}" placeholder="e.g. 2580" className="input !w-40" /></Field>
            <Submit pending={pending}><KeyRound size={14} /> Set PIN</Submit>
          </form>
        )}
      </Card>

      {/* ── Two-factor authentication ── */}
      <Card title="Two-factor authentication (2FA)">
        <p className="mb-4 text-sm text-muted">
          Extra safety at sign-in:{authProvider === "google" ? " after Google sign-in," : " after your password,"} you&apos;ll enter a 6-digit code from an authenticator app (Google Authenticator / Authy). Recommended.
        </p>
        {totpEnabled ? (
          <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); run(() => disableTotp(formToObject(e.currentTarget)), "2FA turned off"); }}>
            <Field label="Current code or backup code"><input name="code" required autoComplete="one-time-code" className="input !w-44" placeholder="123456" /></Field>
            <button type="submit" disabled={pending} className="btn btn-danger">Turn off 2FA</button>
          </form>
        ) : setup ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-line bg-surface2/60 p-4 text-[13px]">
              <p className="font-semibold">1. Add this secret key to your authenticator app</p>
              <p className="mt-2 break-all rounded-lg bg-surface px-3 py-2 font-mono text-[12px]">{setup.secret}</p>
              <p className="mt-2 text-muted">In the app: tap +, choose “Enter a setup key”, paste the key above, account name “UPRISE”, then continue.</p>
            </div>
            <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => {
              e.preventDefault();
              const d = formToObject(e.currentTarget);
              run(() => confirmTotp(d), "2FA is on", (res) => { if (res) setBackupCodes(res.backupCodes); setSetup(null); });
            }}>
              <Field label="2. Enter the 6-digit code from the app"><input name="code" required autoComplete="one-time-code" inputMode="numeric" className="input !w-44 text-center text-lg tracking-[0.3em]" placeholder="123456" /></Field>
              <Submit pending={pending}><ShieldCheck size={14} /> Turn on 2FA</Submit>
            </form>
          </div>
        ) : (
          <button type="button" className="btn btn-primary" disabled={pending} onClick={() => run(() => beginTotpSetup(), undefined, (res) => { if (res) setSetup(res); })}>
            <Smartphone size={15} /> Set up authenticator app
          </button>
        )}
      </Card>

      <Modal open={backupCodes.length > 0} onClose={() => setBackupCodes([])} title="Save your backup codes">
        <div className="space-y-3 text-sm">
          <p className="text-muted">2FA is on. Save these 8 backup codes somewhere safe (notes app / diary). Each code works once if you lose your authenticator app. They will not be shown again.</p>
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-surface2 p-4 font-mono text-[13px]">
            {backupCodes.map((c) => <span key={c}>{c}</span>)}
          </div>
          <button type="button" className="btn btn-primary w-full" onClick={() => { navigator.clipboard?.writeText(backupCodes.join("\n")); toast("success", "Backup codes copied"); }}>
            Copy codes
          </button>
          <button type="button" className="btn btn-ghost w-full" onClick={() => setBackupCodes([])}>I&apos;ve saved them</button>
        </div>
      </Modal>
    </div>
  );
}
