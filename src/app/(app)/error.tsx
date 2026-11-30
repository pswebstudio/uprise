"use client";

import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[app:error]", error);
  }, [error]);

  return (
    <div className="card mx-auto mt-16 max-w-md p-8 text-center">
      <AlertTriangle className="mx-auto mb-3 text-warn" />
      <h2 className="font-semibold">Something went wrong</h2>
      <p className="mt-1 text-[13px] text-muted">We couldn&apos;t load this page. Your data is safe — try again.</p>
      <button className="btn btn-primary mt-4" onClick={reset}>
        Try again
      </button>
    </div>
  );
}
