import Link from "next/link";
import { ForgotForm } from "@/components/auth-forms";

export const metadata = { title: "Forgot password" };

export default function ForgotPage() {
  return (
    <>
      <h1 className="text-lg font-semibold">Reset your password</h1>
      <p className="mb-5 mt-1 text-[13px] text-muted">Enter your email and we&apos;ll generate a secure reset link.</p>
      <ForgotForm />
      <p className="mt-5 text-center text-[13px] text-muted">
        <Link href="/login" className="text-accent hover:underline">
          Back to sign in
        </Link>
      </p>
    </>
  );
}
