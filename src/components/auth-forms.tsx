"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Copy } from "lucide-react";
import { forgotPassword, login, resetPassword, signup } from "@/actions/auth";
import { Field, Submit, formToObject, useRun, useToast } from "@/components/client-ui";

export function LoginForm() {
  const { run, pending } = useRun();
  const router = useRouter();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const d = formToObject(e.currentTarget);
        run(() => login(d), undefined, () => {
          router.push("/dashboard");
          router.refresh();
        });
      }}
    >
      <Field label="Email">
        <input name="email" type="email" required autoComplete="email" className="input" placeholder="you@example.com" />
      </Field>
      <Field label="Password">
        <input name="password" type="password" required autoComplete="current-password" className="input" />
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
        run(() => signup({ ...d, timezone }), "Welcome to Habit Pulse", () => {
          router.push("/dashboard");
          router.refresh();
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
        <input name="password" type="password" required minLength={8} autoComplete="new-password" className="input" />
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
        ) : null}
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
        <input name="password" type="password" required minLength={8} autoComplete="new-password" className="input" />
      </Field>
      <Field label="Confirm password">
        <input name="confirm" type="password" required minLength={8} autoComplete="new-password" className="input" />
      </Field>
      <Submit pending={pending} className="w-full">
        Update password
      </Submit>
    </form>
  );
}
