import Link from "next/link";
import { LoginForm } from "@/components/auth-forms";

export const metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <>
      <h1 className="text-[22px] font-bold tracking-tight">Welcome back</h1>
      <p className="mb-5 mt-1 text-sm text-muted">Sign in to see your portfolio and today.</p>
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
