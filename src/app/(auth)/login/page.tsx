import Link from "next/link";
import { GoogleButton, LoginForm } from "@/components/auth-forms";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <>
      <h1 className="text-[22px] font-bold tracking-tight">Welcome back</h1>
      <p className="mb-5 mt-1 text-sm text-muted">Sign in to see your portfolio and today.</p>
      {error === "google_not_configured" && (
        <p className="mb-4 rounded-xl border border-warn/40 bg-warn/10 px-3.5 py-2.5 text-[13px] text-warn" role="alert">
          Google sign-in isn&apos;t set up on this server yet (add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET). Email sign-in works below.
        </p>
      )}
      {error === "google_failed" && (
        <p className="mb-4 rounded-xl border border-danger/40 bg-danger-soft px-3.5 py-2.5 text-[13px] text-danger" role="alert">
          Google sign-in failed. Please try again or use email below.
        </p>
      )}
      <GoogleButton />
      <LoginForm />
      <p className="mt-5 text-center text-[13px] text-muted">
        New here?{" "}
        <Link href="/signup" className="text-accent hover:underline">
          Create an account
        </Link>
      </p>
    </>
  );
}
