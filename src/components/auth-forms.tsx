"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Copy } from "lucide-react";
import { forgotPassword, login, resetPassword, signup, verifyLoginTotp } from "@/actions/auth";

export function GoogleButton({ label = "Continue with Google" }: { label?: string }) {
  return (
    <div>
      <div className="my-4 flex items-center gap-3 text-[12px] font-medium text-muted" aria-hidden>
        <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
      </div>
      <a href="/api/auth/google" className="btn w-full bg-surface mb-5">
        <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden><path fill="#4285F4" d="M23.5 12.3c0-.9-.1-1.5-.3-2.2H12v4.3h6.5a5.6 5.6 0 0 1-2.4 3.7v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z"/><path fill="#34A853" d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.9-3c-1 .7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9H1.3v3.1A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.4 14.4A7.2 7.2 0 0 1 5 12c0-.8.1-1.6.4-2.4V6.5H1.3a12 12 0 0 0 0 11l4.1-3.1z"/><path fill="#EA4335" d="M12 4.7c1.8 0 3 .8 3.7 1.4l2.7-2.6A11.9 11.9 0 0 0 12 0 12 12 0 0 0 1.3 6.5l4.1 3.1c.9-2.8 3.5-4.9 6.6-4.9z"/></svg>
        {label}
      </a>
    </div>
  );
}

export function VerifyTotpForm() {
  const { run, pending } = useRun();
  const router = useRouter();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const d = formToObject(e.currentTarget);
        run(() => verifyLoginTotp(d), undefined, () => router.push("/dashboard"));
      }}
    >
      <Field label="6-digit code (or a backup code)">
        <input name="code" required autoComplete="one-time-code" inputMode="numeric" placeholder="123456" className="input text-center text-xl tracking-[0.3em]" />
      </Field>
      <Submit pending={pending} className="w-full">Verify and sign in</Submit>
      <p className="text-center text-[13px] text-muted">Code not working? Wait for a fresh code, or use a backup code.</p>
    </form>
  );
}
import { Field, PasswordInput, Submit, formToObject, useRun, useToast } from "@/components/client-ui";

export function DemoAuthCta() {
  return (
    <div className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3.5 text-center">
      <p className="text-xs font-medium text-emerald-300">
        Your Money. Your Progress. Your Uprise.
      </p>
      <Link
        href="/demo"
        className="mt-2 inline-flex w-full items-center justify-center rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
      >
        Try Live Demo (No Sign-Up)
      </Link>
    </div>
  );
}

export function LoginForm() {
  const { run, pending } = useRun();
  const router = useRouter();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const d = formToObject(e.currentTarget);
        run(() => login(d), undefined, (data) => {
          router.push(data?.totpRequired ? "/verify-2fa" : "/dashboard");
        });
      }}
    >
      <DemoAuthCta />
      <Field label="Email">
        <input name="email" type="email" required autoComplete="email" className="input" placeholder="you@example.com" />
      </Field>
      <Field label="Password">
        <PasswordInput name="password" required autoComplete="current-password" />
      </Field>
      <div className="flex justify-end">
        <Link href="/forgot-password" className="text-[12px] text-muted hover:text-fg">
          Forgot password?
        </Link>
      </div>
      <Submit pending={pending} className="w-full">
        Sign in
      </Submit>
    </form>
  );
}

export function SignupForm() {
  const { run, pending } = useRun();
  const router = useRouter();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const d = formToObject(e.currentTarget);
        const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        run(() => signup({ ...d, timezone }), "Welcome to Uprise", () => {
          router.push("/dashboard");
        });
      }}
    >
      <Field label="Full name">
        <input name="name" required maxLength={80} autoComplete="name" className="input" placeholder="Alex Morgan" />
      </Field>
      <Field label="Email">
        <input name="email" type="email" required autoComplete="email" className="input" placeholder="you@example.com" />
      </Field>
      <Field label="Password" hint="At least 8 characters.">
        <PasswordInput name="password" required minLength={8} autoComplete="new-password" />
      </Field>
      <label className="flex items-start gap-2.5 text-[13px]">
        <input type="checkbox" name="sample" defaultChecked className="mt-0.5 accent-[var(--accent)]" />
        <span>
          Start with sample data
          <span className="block text-[12px] text-muted">Four weeks of example habits, goals and journal entries so you can explore. Remove anytime in Settings.</span>
        </span>
      </label>
      <Submit pending={pending} className="w-full">
        Create account
      </Submit>
    </form>
  );
}

export function ForgotForm() {
  const { run, pending } = useRun();
  const [done, setDone] = useState<{ link: string | null } | null>(null);
  const toast = useToast();
  if (done)
    return (
      <div className="space-y-4 text-[13px]">
        <p>If an account exists for that email, a reset link has been generated.</p>
        {done.link ? (
          <div className="rounded-lg border border-line bg-bg p-3">
            <p className="mb-2 text-[12px] text-muted">Email delivery isn&apos;t configured in this environment, so your one-time link (valid for 1 hour) is shown here:</p>
            <Link href={done.link} className="break-all text-accent underline-offset-2 hover:underline">
              Open reset link
            </Link>
            <button
              className="btn btn-ghost btn-sm ml-2"
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(location.origin + done.link);
                toast("success", "Link copied");
              }}
            >
              <Copy size={12} /> Copy
            </button>
          </div>
        ) : (
          <p className="text-muted">Check your inbox for the reset link (it expires in 1 hour).</p>
        )}
      </div>
    );
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const d = formToObject(e.currentTarget);
        run(() => forgotPassword(d), undefined, (data) => setDone(data ?? { link: null }));
      }}
    >
      <Field label="Email">
        <input name="email" type="email" required className="input" placeholder="you@example.com" />
      </Field>
      <Submit pending={pending} className="w-full">
        Send reset link
      </Submit>
    </form>
  );
}

export function ResetForm({ token }: { token: string }) {
  const { run, pending } = useRun();
  const router = useRouter();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const d = formToObject(e.currentTarget);
        if (d.password !== d.confirm) return run(async () => ({ ok: false as const, error: "Passwords don't match" }));
        run(() => resetPassword({ token, password: d.password }), "Password updated. Please sign in.", () => router.push("/login"));
      }}
    >
      <Field label="New password" hint="At least 8 characters.">
        <PasswordInput name="password" required minLength={8} autoComplete="new-password" />
      </Field>
      <Field label="Confirm password">
        <PasswordInput name="confirm" required minLength={8} autoComplete="new-password" />
      </Field>
      <Submit pending={pending} className="w-full">
        Update password
      </Submit>
    </form>
  );
}
