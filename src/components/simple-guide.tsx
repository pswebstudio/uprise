export function HowItWorks({ steps, example }: { steps: { title: string; text: string }[]; example: string }) {
  return (
    <details className="group rounded-2xl border border-line bg-surface px-4 py-3">
      <summary className="cursor-pointer list-none text-sm font-semibold text-accent marker:hidden [&::-webkit-details-marker]:hidden">
        <span className="mr-1.5 inline-block transition-transform group-open:rotate-90">▶</span>
        How this works — simple steps
      </summary>
      <ol className="mt-3 space-y-2.5">
        {steps.map((s, i) => (
          <li key={s.title} className="flex gap-3 text-sm">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-accent-soft text-[12px] font-bold text-accent">{i + 1}</span>
            <span><span className="font-semibold">{s.title}.</span> <span className="text-muted">{s.text}</span></span>
          </li>
        ))}
      </ol>
      <p className="mt-3 rounded-xl bg-surface2 px-3.5 py-2.5 text-[13px]">
        <span className="font-semibold">Example: </span><span className="text-muted">{example}</span>
      </p>
      <p className="mt-2 text-[12.5px] text-muted">We never guess a price. If you haven&apos;t entered today&apos;s price, profit/loss simply shows “—”.</p>
    </details>
  );
}
