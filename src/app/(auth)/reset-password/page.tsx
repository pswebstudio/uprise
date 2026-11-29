import Link from "next/link";
import { ResetForm } from "@/components/auth-forms";

export const metadata = { title: "Choose a new password" };

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <>
      <h1 className="text-lg font-semibold">Choose a new password</h1>
      {token ? (
        <>
          <p className="mb-5 mt-1 text-[13px] text-muted">Pick something at least 8 characters long.</p>
          <ResetForm token={token} />
        </>
      ) : (
        <p className="mt-3 text-[13px] text-muted">
          This reset link is missing or invalid.{" "}
          <Link href="/forgot-password" className="text-accent hover:underline">
            Request a new one
          </Link>
          .
        </p>
      )}
    </>
  );
}
