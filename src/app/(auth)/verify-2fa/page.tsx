import { VerifyTotpForm } from "@/components/auth-forms";

export const metadata = { title: "Verification code" };

export default function Verify2faPage() {
  return (
    <>
      <h1 className="text-[22px] font-bold tracking-tight">Enter verification code</h1>
      <p className="mb-5 mt-1 text-sm text-muted">
        Open your authenticator app (Google Authenticator, Authy, etc.) and type the 6-digit code for UPRISE. You can also use one of your backup codes.
      </p>
      <VerifyTotpForm />
    </>
  );
}
