import Link from "next/link";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-6">
      <div className="min-w-0">
        <h1 className="text-[26px] font-bold leading-tight tracking-tight sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex min-w-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ title, action, children, className = "", pad = true }: { title?: string; action?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={`card ${className}`}>
      {(title || action) && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-5 sm:px-6">
          {title && <h2 className="section-title min-w-0">{title}</h2>}
          {action}
        </div>
      )}
      <div className={pad ? "p-5 sm:p-6" : ""}>{children}</div>
    </section>
  );
}

export function Stat({ label, value, sub, icon: Icon, tone }: { label: string; value: ReactNode; sub?: ReactNode; icon?: LucideIcon; tone?: "accent" | "warn" | "danger" }) {
  const color = tone === "accent" ? "text-accent" : tone === "warn" ? "text-warn" : tone === "danger" ? "text-danger" : "text-muted";
  return (
    <div className="card min-w-0 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2 text-[13px] font-medium text-muted">
        <span className="truncate">{label}</span>
        {Icon && <Icon size={16} className={`${color} shrink-0`} />}
      </div>
      <div className="mt-1.5 break-words text-[22px] font-bold tabular-nums tracking-tight sm:text-2xl">{value}</div>
      {sub && <div className="mt-0.5 text-[12.5px] text-muted">{sub}</div>}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line px-6 py-10 text-center">
      <div className="mb-3 grid size-12 place-items-center rounded-full bg-accent-soft text-accent">
        <Icon size={20} />
      </div>
      <p className="font-semibold">{title}</p>
      <p className="mt-1 max-w-sm text-sm text-muted">{text}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Progress({ value, className = "", tone }: { value: number; className?: string; tone?: "warn" | "danger" }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className={`h-2 w-full overflow-hidden rounded-full bg-surface2 ${className}`} role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}>
      <div className={`h-full rounded-full transition-all duration-500 ${tone === "warn" ? "bg-warn" : tone === "danger" ? "bg-danger" : "bg-accent"}`} style={{ width: `${v}%` }} />
    </div>
  );
}

export function Priority({ value }: { value: string }) {
  const c = value === "high" ? "text-danger" : value === "medium" ? "text-warn" : "text-muted";
  return <span className={`chip ${c}`}>{value}</span>;
}

export function Tabs({ tabs, current }: { tabs: { href: string; label: string; key: string }[]; current: string }) {
  return (
    <div className="no-scrollbar mb-5 flex gap-1 overflow-x-auto">
      {tabs.map((t) => (
        <Link key={t.key} href={t.href} className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${current === t.key ? "bg-fg text-bg" : "bg-surface text-muted ring-1 ring-line hover:text-fg"}`}>
          {t.label}
        </Link>
      ))}
    </div>
  );
}

export function Delta({ current, previous, suffix = "", invert }: { current: number; previous: number; suffix?: string; invert?: boolean }) {
  const diff = Math.round((current - previous) * 10) / 10;
  if (diff === 0) return <span className="text-[13px] text-muted">no change</span>;
  const good = invert ? diff < 0 : diff > 0;
  return (
    <span className={`text-[13px] font-semibold ${good ? "text-accent" : "text-warn"}`}>
      {diff > 0 ? "▲" : "▼"} {Math.abs(diff)}
      {suffix}
    </span>
  );
}
