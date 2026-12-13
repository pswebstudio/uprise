import Link from "next/link";
import { GoogleButton, SignupForm } from "@/components/auth-forms";

export const metadata = { title: "Create account" };

export default function SignupPage() {
  return (
    <>
      <h1 className="text-[22px] font-bold tracking-tight">Create your account</h1>
      <p className="mb-5 mt-1 text-sm text-muted">One minute. Track shares, funds, cash and habits in one place.</p>
      <GoogleButton label="Sign up with Google" />
      <SignupForm />
      <p className="mt-5 text-center text-[13px] text-muted">
        Already have an account?{" "}
        <Link href="/login" className="text-accent hover:underline">
          Sign in
        </Link>
      </p>
    </>
  );
}
