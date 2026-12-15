"use client";

import Link from "next/link";
import { Sparkles } from "lucide-react";

export function DemoBanner() {
  return (
    <div className="w-full border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-200 sm:text-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 shrink-0 text-amber-400" />
          <span>
            You are exploring <strong>Demo Mode</strong>. Create a free account to save your progress.
          </span>
        </div>
        <Link
          href="/signup?from=demo"
          className="shrink-0 rounded-md bg-amber-500 px-3 py-1 text-xs font-semibold text-slate-950 transition hover:bg-amber-400"
        >
          Create Free Account
        </Link>
      </div>
    </div>
  );
}
