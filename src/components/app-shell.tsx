"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  BarChart3,
  Bell,
  BookMarked,
  BookOpen,
  Calculator,
  CalendarClock,
  CalendarDays,
  Check,
  Compass,
  GitBranch,
  LayoutDashboard,
  Lightbulb,
  LogOut,
  Menu,
  Moon,
  Repeat,
  Settings,
  ShieldBan,
  ShieldCheck,
  Sparkles,
  Sun,
  Target,
  Timer,
  TrendingUp,
  Trophy,
  Wallet,
  CalendarCheck2,
  X,
} from "lucide-react";
import { logout } from "@/actions/auth";
import { setTheme } from "@/actions/settings";

type NavItem = { href: string; label: string; icon: typeof LayoutDashboard; also?: string[] };

const NAV_GROUPS: { title?: string; items: NavItem[] }[] = [
  {
    items: [{ href: "/dashboard", label: "Overview", icon: LayoutDashboard }],
  },
  {
    title: "My Life",
    items: [
      { href: "/today", label: "My Day", icon: Sun },
      { href: "/routine", label: "Daily Routine", icon: CalendarClock },
      { href: "/habits", label: "Habits", icon: Repeat },
      { href: "/bad-habits", label: "Break Bad Habits", icon: ShieldBan },
      { href: "/goals", label: "Goals & Future Vision", icon: Target, also: ["/vision"] },
      { href: "/focus", label: "Tasks & Focus", icon: Timer },
      { href: "/journal", label: "Journal", icon: BookOpen },
      { href: "/decisions", label: "Decision Journal", icon: BookMarked },
      { href: "/calendar", label: "Calendar", icon: CalendarDays },
    ],
  },
  {
    title: "My Money",
    items: [
      { href: "/cash-flow", label: "Daily Cash Flow", icon: Wallet },
      { href: "/investments", label: "Share Investments", icon: TrendingUp },
      { href: "/financial-health", label: "Financial Health", icon: ShieldCheck },
      { href: "/what-if", label: "What-If Simulator", icon: Calculator },
    ],
  },
  {
    title: "My Progress",
    items: [
      { href: "/analytics", label: "Analytics", icon: BarChart3 },
      { href: "/timeline", label: "Life Progress Timeline", icon: GitBranch },
      { href: "/patterns", label: "Personal Pattern Detector", icon: Lightbulb },
      { href: "/future-self", label: "Future Self Simulator", icon: Compass },
      { href: "/weekly-review", label: "Weekly Life Review", icon: CalendarCheck2 },
      { href: "/achievements", label: "Achievements", icon: Trophy },
    ],
  },
  {
    items: [
      { href: "/coach", label: "AI Coach", icon: Sparkles },
      { href: "/settings", label: "Settings", icon: Settings },
    ],
  },
];

type Notif = { id: string; title: string; body: string | null; link: string | null; readAt: string | null; createdAt: string };

function Bell_({ browser }: { browser: boolean }) {
  const [items, setItems] = useState<Notif[]>([]);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const unread = items.filter((i) => !i.readAt).length;

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { items: Notif[] };
      setItems(data.items);
      if (browser && typeof Notification !== "undefined" && Notification.permission === "granted") {
        const seen: string[] = JSON.parse(localStorage.getItem("hp_notified") ?? "[]");
        const fresh = data.items.filter((n) => !n.readAt && !seen.includes(n.id)).slice(0, 3);
        fresh.forEach((n) => new Notification(n.title, { body: n.body ?? undefined, tag: n.id }));
        if (fresh.length) localStorage.setItem("hp_notified", JSON.stringify([...seen, ...fresh.map((n) => n.id)].slice(-200)));
      }
    } catch {}
  }, [browser]);

  useEffect(() => {
    const initial = setTimeout(load, 800);
    const t = setInterval(load, 60000);
    return () => {
      clearTimeout(initial);
      clearInterval(t);
    };
  }, [load]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const markRead = async (id?: string) => {
    await fetch("/api/notifications", { method: "POST", body: JSON.stringify({ id }) });
    setItems((l) => l.map((n) => (!id || n.id === id ? { ...n, readAt: n.readAt ?? new Date().toISOString() } : n)));
  };

  return (
    <div className="relative" ref={ref}>
      <button className="btn btn-ghost btn-icon relative" onClick={() => setOpen((o) => !o)} aria-label="Notifications">
        <Bell size={17} />
        {unread > 0 && <span className="absolute right-1 top-1 grid min-w-4 place-items-center rounded-full bg-accent px-1 text-[9px] font-bold leading-4 text-accent-fg">{unread}</span>}
      </button>
      {open && (
        <div className="card fade-in absolute right-0 top-10 z-50 w-[min(22rem,calc(100vw-2rem))] shadow-2xl">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <span className="section-title">Notifications</span>
            {unread > 0 && (
              <button className="flex items-center gap-1 text-[12px] text-muted hover:text-fg" onClick={() => markRead()}>
                <Check size={12} /> Mark all read
              </button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {items.length === 0 && <p className="px-4 py-8 text-center text-[13px] text-muted">You&apos;re all caught up.</p>}
            {items.map((n) => (
              <Link key={n.id} href={n.link ?? "#"} onClick={() => { markRead(n.id); setOpen(false); }} className="flex gap-3 border-b border-line px-4 py-3 last:border-0 hover:bg-surface2">
                <span className={`mt-1.5 size-1.5 shrink-0 rounded-full ${n.readAt ? "bg-transparent" : "bg-accent"}`} />
                <span className="min-w-0">
                  <span className="block text-[13px] font-medium">{n.title}</span>
                  {n.body && <span className="block text-[12px] text-muted">{n.body}</span>}
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function AppShell({ user, theme, children }: { user: { name: string; email: string; avatar: string | null; browser: boolean }; theme: "dark" | "light"; children: ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState(theme);
  useEffect(() => setOpen(false), [path]);

  const toggle = () => {
    const next = mode === "dark" ? "light" : "dark";
    setMode(next);
    document.documentElement.dataset.theme = next;
    document.cookie = `hp_theme=${next}; path=/; max-age=31536000; samesite=lax`;
    setTheme(next);
  };

  const initials = user.name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();

  const sidebar = (
    <div className="flex h-full flex-col">
      <Link href="/dashboard" className="flex items-center gap-2.5 px-5 py-5">
        <Image src="/icon.png" alt="" width={32} height={32} priority className="size-8 rounded-[9px] object-contain" />
        <span className="text-[15px] font-semibold tracking-tight">Uprise</span>
      </Link>
      <nav className="flex-1 space-y-4 overflow-y-auto px-3 pb-4">
        {NAV_GROUPS.map((group, idx) => (
          <div key={group.title ?? idx} className="space-y-0.5">
            {group.title && (
              <p className="px-3 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-muted/80">
                {group.title}
              </p>
            )}
            {group.items.map((n) => {
              const active = path === n.href || path.startsWith(n.href + "/") || n.also?.some((a) => path.startsWith(a));
              return (
                <Link key={n.href} href={n.href} className={`flex items-center gap-3 rounded-[9px] px-3 py-2 text-[13px] font-medium transition ${active ? "bg-accent-soft text-accent" : "text-muted hover:bg-surface2 hover:text-fg"}`}>
                  <n.icon size={16} />
                  {n.label}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="border-t border-line p-3">
        <div className="flex items-center gap-2.5 rounded-[9px] px-2 py-1.5">
          {user.avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={user.avatar} alt="" className="size-8 rounded-full object-cover" />
          ) : (
            <div className="grid size-8 place-items-center rounded-full bg-surface2 text-[11px] font-semibold">{initials}</div>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium">{user.name}</p>
            <p className="truncate text-[11px] text-muted">{user.email}</p>
          </div>
          <form action={logout}>
            <button className="btn btn-ghost btn-icon" aria-label="Sign out" title="Sign out">
              <LogOut size={15} />
            </button>
          </form>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-line bg-surface lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
          <aside className="fade-in absolute inset-y-0 left-0 w-64 border-r border-line bg-surface">
            <button className="btn btn-ghost btn-icon absolute right-2 top-3" onClick={() => setOpen(false)} aria-label="Close menu">
              <X size={16} />
            </button>
            {sidebar}
          </aside>
        </div>
      )}
      <div className="min-w-0 lg:pl-60">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line bg-bg/85 px-4 backdrop-blur sm:px-6">
          <button className="btn btn-ghost btn-icon lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu size={18} />
          </button>
          <div className="hidden lg:block" />
          <div className="flex items-center gap-1">
            <button className="btn btn-ghost btn-icon" onClick={toggle} aria-label="Toggle theme" title={mode === "dark" ? "Switch to light" : "Switch to dark"}>
              {mode === "dark" ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <Bell_ browser={user.browser} />
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl min-w-0 px-4 py-6 sm:px-6 sm:py-8">{children}</main>
      </div>
    </div>
  );
}
