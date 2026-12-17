"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  BarChart3, Bell, BookMarked, BookOpen, Calculator, CalendarCheck2, CalendarClock, CalendarDays,
  Check, ChevronDown, Compass, Crown, GitBranch, Home, Lightbulb, LogOut, Menu, Moon, PieChart, Repeat, Search, Settings,
  ShieldBan, ShieldCheck, Sparkles, Sun, Target, Timer, TrendingUp, Trophy, Wallet, X,
  type LucideIcon,
} from "lucide-react";
import { logout } from "@/actions/auth";
import { setTheme } from "@/actions/settings";

type NavItem = { href: string; label: string; icon: LucideIcon; also?: string[] };

/** Only these four matter day-to-day. Everything else lives under "More". */
const PRIMARY: NavItem[] = [
  { href: "/dashboard", label: "Home", icon: Home },
  { href: "/investments", label: "Portfolio", icon: TrendingUp },
  { href: "/cash-flow", label: "Cash Flow", icon: Wallet },
  { href: "/today", label: "My Day", icon: Sun },
];

const MORE_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: "My Day & Life",
    items: [
      { href: "/routine", label: "Routine", icon: CalendarClock },
      { href: "/habits", label: "Habits", icon: Repeat },
      { href: "/bad-habits", label: "Bad Habits", icon: ShieldBan },
      { href: "/focus", label: "Focus & Tasks", icon: Timer },
      { href: "/goals", label: "Goals", icon: Target, also: ["/vision"] },
      { href: "/calendar", label: "Calendar", icon: CalendarDays },
      { href: "/journal", label: "Journal", icon: BookOpen },
      { href: "/decisions", label: "Decisions", icon: BookMarked },
    ],
  },
  {
    title: "Money",
    items: [
      { href: "/mutual-funds", label: "Mutual Funds", icon: PieChart },
      { href: "/financial-health", label: "Financial Health", icon: ShieldCheck },
      { href: "/what-if", label: "What-If", icon: Calculator },
    ],
  },
  {
    title: "Progress",
    items: [
      { href: "/analytics", label: "Analytics", icon: BarChart3 },
      { href: "/timeline", label: "Timeline", icon: GitBranch },
      { href: "/patterns", label: "Patterns", icon: Lightbulb },
      { href: "/future-self", label: "Future Self", icon: Compass },
      { href: "/weekly-review", label: "Weekly Review", icon: CalendarCheck2 },
      { href: "/achievements", label: "Achievements", icon: Trophy },
      { href: "/coach", label: "AI Coach", icon: Sparkles },
    ],
  },
];

const ALL_ITEMS = [...PRIMARY, ...MORE_GROUPS.flatMap((g) => g.items), { href: "/settings", label: "Settings", icon: Settings }];

function isActive(path: string, n: NavItem) {
  return path === n.href || path.startsWith(n.href + "/") || n.also?.some((a) => path.startsWith(a));
}

type Notif = { id: string; title: string; body: string | null; link: string | null; readAt: string | null; createdAt: string };

function BellButton({ browser }: { browser: boolean }) {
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
    const t0 = setTimeout(load, 800);
    const t = setInterval(load, 60000);
    return () => { clearTimeout(t0); clearInterval(t); };
  }, [load]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const markRead = async (id?: string) => {
    try {
      const res = await fetch("/api/notifications", { method: "POST", body: JSON.stringify({ id }) });
      if (!res.ok) return;
    } catch {
      return; // Keep local state untouched; the next poll will reconcile.
    }
    setItems((l) => l.map((n) => (!id || n.id === id ? { ...n, readAt: n.readAt ?? new Date().toISOString() } : n)));
  };

  return (
    <div className="relative" ref={ref}>
      <button className="btn btn-ghost btn-icon relative" onClick={() => setOpen((o) => !o)} aria-label="Notifications">
        <Bell size={19} />
        {unread > 0 && <span className="absolute right-0.5 top-0.5 grid min-w-4 place-items-center rounded-full bg-accent px-1 text-[9px] font-bold leading-4 text-accent-fg">{unread}</span>}
      </button>
      {open && (
        <div className="card fade-in absolute right-0 top-11 z-50 w-[min(22rem,calc(100vw-2rem))] shadow-2xl">
          <div className="flex items-center justify-between px-4 py-3">
            <span className="font-semibold">Notifications</span>
            {unread > 0 && (
              <button className="flex items-center gap-1 text-[13px] text-muted hover:text-fg" onClick={() => markRead()}>
                <Check size={13} /> Mark all read
              </button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto border-t border-line">
            {items.length === 0 && <p className="px-4 py-8 text-center text-sm text-muted">You&apos;re all caught up.</p>}
            {items.map((n) => (
              <Link key={n.id} href={n.link ?? "#"} onClick={() => { markRead(n.id); setOpen(false); }} className="flex gap-3 border-b border-line px-4 py-3 last:border-0 hover:bg-surface2">
                <span className={`mt-1.5 size-1.5 shrink-0 rounded-full ${n.readAt ? "bg-transparent" : "bg-accent"}`} />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{n.title}</span>
                  {n.body && <span className="block text-[13px] text-muted">{n.body}</span>}
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

const SEARCHABLE: NavItem[] = [...ALL_ITEMS, { href: "/pricing", label: "Plans & Pricing", icon: Crown }];

function SearchBar() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [idx, setIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  const results = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return PRIMARY;
    return SEARCHABLE.filter((n) => n.label.toLowerCase().includes(term)).slice(0, 8);
  }, [q]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); inputRef.current?.focus(); inputRef.current?.select(); }
    };
    const onDoc = (e: MouseEvent) => { if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDoc);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", onDoc); };
  }, []);

  const go = (href: string) => { setOpen(false); setQ(""); setIdx(0); router.push(href); };

  return (
    <div ref={wrapRef} className="relative hidden min-w-0 flex-1 max-w-xl md:block">
      <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
      <input
        ref={inputRef}
        value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); setIdx(0); }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setIdx((i) => Math.min(i + 1, results.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setIdx((i) => Math.max(i - 1, 0)); }
          else if (e.key === "Enter" && results[idx]) go(results[idx].href);
          else if (e.key === "Escape") { setOpen(false); inputRef.current?.blur(); }
        }}
        placeholder="Search Uprise — try ‘Portfolio’ or ‘Habits’"
        className="input !min-h-11 !rounded-full !bg-surface2/70 !pl-10 !pr-16 text-sm"
        aria-label="Search Uprise"
        role="combobox" aria-expanded={open} aria-controls="uprise-search-results"
      />
      {q ? (
        <button type="button" onClick={() => { setQ(""); inputRef.current?.focus(); }} className="absolute right-3 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full text-muted hover:bg-surface hover:text-fg" aria-label="Clear search"><X size={13} /></button>
      ) : (
        <kbd className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 rounded-md border border-line bg-surface px-1.5 py-0.5 text-[10px] font-semibold text-muted">Ctrl+K</kbd>
      )}
      {open && (
        <div id="uprise-search-results" className="card fade-in absolute inset-x-0 top-12 z-50 overflow-hidden shadow-2xl">
          <p className="px-4 pb-1 pt-3 text-[11px] font-bold uppercase tracking-wider text-muted">{q.trim() ? "Pages" : "Popular"}</p>
          <div className="max-h-80 overflow-y-auto pb-2" role="listbox">
            {results.length === 0 && <p className="px-4 py-4 text-sm text-muted">No page matches “{q}”.</p>}
            {results.map((n, i) => (
              <button key={n.href} type="button" role="option" aria-selected={i === idx}
                onMouseEnter={() => setIdx(i)} onClick={() => go(n.href)}
                className={`flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm font-medium ${i === idx ? "bg-accent-soft text-accent" : "text-fg/85 hover:bg-surface2"}`}>
                <n.icon size={17} />{n.label}
                {i === idx && <span className="ml-auto text-[11px] text-muted">↵</span>}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

type ShellUser = { name: string; email: string; avatar: string | null };

function AvatarMenu({ user, initials, mode, onToggleTheme }: { user: ShellUser; initials: string; mode: "dark" | "light"; onToggleTheme: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const path = usePathname();
  const [prevPath, setPrevPath] = useState(path);
  if (prevPath !== path) { setPrevPath(path); setOpen(false); }
  useEffect(() => {
    const onDoc = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDoc); document.removeEventListener("keydown", onKey); };
  }, []);

  const item = "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-fg/85 transition hover:bg-surface2";

  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-label={`Account menu for ${user.name}`}
        className="flex items-center gap-2 rounded-full py-1 pl-1 pr-1.5 transition hover:bg-surface2 lg:pr-2.5">
        {user.avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={user.avatar} alt="" className="size-8 rounded-full object-cover" />
        ) : (
          <span className="grid size-8 place-items-center rounded-full bg-accent-soft text-[11px] font-bold text-accent">{initials}</span>
        )}
        <span className="hidden max-w-32 truncate text-left text-sm font-semibold leading-tight xl:block">{user.name}</span>
        <ChevronDown size={15} className={`hidden text-muted transition-transform lg:block ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="card fade-in absolute right-0 top-12 z-50 w-72 shadow-2xl" role="menu">
          <div className="flex items-center gap-3 border-b border-line px-4 py-3.5">
            {user.avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={user.avatar} alt="" className="size-10 rounded-full object-cover" />
            ) : (
              <span className="grid size-10 place-items-center rounded-full bg-accent-soft text-[13px] font-bold text-accent">{initials}</span>
            )}
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">{user.name}</span>
              <span className="block truncate text-xs text-muted">{user.email}</span>
            </span>
          </div>
          <div className="p-2">
            <Link href="/settings" className={item} role="menuitem"><Settings size={16} />Settings</Link>
            <Link href="/pricing" className={item} role="menuitem"><Crown size={16} />Plans &amp; Pricing<span className="chip chip-accent ml-auto">Pro</span></Link>
            <button type="button" onClick={onToggleTheme} className={`${item} w-full text-left`} role="menuitem">
              {mode === "dark" ? <Sun size={16} /> : <Moon size={16} />}
              {mode === "dark" ? "Light mode" : "Dark mode"}
            </button>
          </div>
          <div className="border-t border-line p-2">
            <form action={logout}>
              <button type="submit" className="btn btn-ghost w-full !justify-start text-danger" role="menuitem"><LogOut size={16} />Sign out</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function AppShell({ user, theme, children }: { user: { name: string; email: string; avatar: string | null; browser: boolean }; theme: "dark" | "light"; children: ReactNode }) {
  const path = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [mode, setMode] = useState(theme);
  const [prevPath, setPrevPath] = useState(path);
  if (prevPath !== path) { setPrevPath(path); setMoreOpen(false); setQuery(""); }

  const toggle = () => {
    const next = mode === "dark" ? "light" : "dark";
    setMode(next);
    document.documentElement.dataset.theme = next;
    document.cookie = `hp_theme=${next}; path=/; max-age=31536000; samesite=lax`;
    void setTheme(next).catch(() => {});
  };

  const initials = user.name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  const q = query.trim().toLowerCase();
  const filteredMore = ALL_ITEMS.filter((n) => !PRIMARY.some((p) => p.href === n.href)).filter((n) => !q || n.label.toLowerCase().includes(q));
  const inMore = MORE_GROUPS.some((g) => g.items.some((n) => isActive(path, n))) || path.startsWith("/settings");
  const current = ALL_ITEMS.find((n) => isActive(path, n));

  const userBox = (
    <div className="flex items-center gap-2.5 px-1 py-1">
      {user.avatar ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={user.avatar} alt="" className="size-9 rounded-full object-cover" />
      ) : (
        <div className="grid size-9 place-items-center rounded-full bg-accent-soft text-[12px] font-bold text-accent">{initials}</div>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{user.name}</p>
        <p className="truncate text-xs text-muted">{user.email}</p>
      </div>
      <form action={logout}>
        <button className="btn btn-ghost btn-icon" aria-label="Sign out" title="Sign out"><LogOut size={16} /></button>
      </form>
    </div>
  );

  const sidebar = (
    <div className="flex h-full flex-col">
      <Link href="/dashboard" className="flex items-center gap-2.5 px-5 pb-4 pt-6">
        <Image src="/icon.png" alt="" width={34} height={34} priority className="size-9 rounded-[10px] object-contain" />
        <span className="text-[17px] font-bold tracking-tight">Uprise</span>
      </Link>

      <nav className="space-y-1 px-3" aria-label="Main">
        {PRIMARY.map((n) => {
          const active = isActive(path, n);
          return (
            <Link key={n.href} href={n.href} className={`flex items-center gap-3 rounded-2xl px-3.5 py-3 text-[15px] font-semibold transition ${active ? "bg-accent-soft text-accent" : "text-fg/80 hover:bg-surface2"}`}>
              <n.icon size={19} />{n.label}
            </Link>
          );
        })}
      </nav>

      <div className="mx-5 my-4 border-t border-line" />

      <div className="px-4 pb-2">
        <div className="relative">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search a page…" className="input !min-h-10 !rounded-full !py-2 pl-9 text-sm" aria-label="Search pages" />
        </div>
      </div>
      <Link href="/pricing" className={`mx-3 flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${path.startsWith("/pricing") ? "bg-accent-soft text-accent" : "text-muted hover:bg-surface2 hover:text-fg"}`}>
        <Crown size={16} />Plans &amp; Pricing
      </Link>
      <Link href="/settings" className={`mx-3 flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${path.startsWith("/settings") ? "bg-accent-soft text-accent" : "text-muted hover:bg-surface2 hover:text-fg"}`}>
        <Settings size={16} />Settings
      </Link>
      <button type="button" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll || Boolean(q)} className="mx-3 mb-1 flex items-center justify-between rounded-xl px-3 py-2 text-left text-[13px] font-semibold text-muted transition hover:bg-surface2 hover:text-fg">
        <span>All other pages</span><span aria-hidden>{showAll || q ? "▴" : "▾"}</span>
      </button>
      {(showAll || q) && (
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 pb-4" aria-label="All other pages">
        {(q ? [{ title: "", items: filteredMore }] : MORE_GROUPS.map((g) => ({ ...g, items: g.items.filter((n) => filteredMore.some((f) => f.href === n.href)) }))).filter((g) => g.items.length).map((group) => (
          <div key={group.title} className="pt-2">
            {group.title && <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted/70">{group.title}</p>}
            {group.items.map((n) => {
              const active = isActive(path, n);
              return (
                <Link key={n.href} href={n.href} className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${active ? "bg-accent-soft text-accent" : "text-muted hover:bg-surface2 hover:text-fg"}`}>
                  <n.icon size={16} />{n.label}
                </Link>
              );
            })}
          </div>
        ))}
        <Link href="/settings" className={`mt-2 flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium ${path.startsWith("/settings") ? "bg-accent-soft text-accent" : "text-muted hover:bg-surface2 hover:text-fg"}`}>
          <Settings size={16} />Settings
        </Link>
        {q && filteredMore.length === 0 && <p className="px-3 py-3 text-sm text-muted">No page matches “{query}”.</p>}
      </nav>
      )}
      <div className="border-t border-line p-3">{userBox}</div>
    </div>
  );

  return (
    <div className="min-h-screen">
      <div className="min-w-0">
        <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur">
          <div className="flex h-16 w-full items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-6">
              <Link href="/dashboard" className="flex shrink-0 items-center gap-2.5">
                <Image src="/icon.png" alt="" width={30} height={30} priority className="size-8 rounded-lg object-contain" />
                <span className="text-[17px] font-bold tracking-tight">Uprise</span>
              </Link>
              <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
                {PRIMARY.map((n) => {
                  const active = isActive(path, n);
                  return (
                    <Link
                      key={n.href}
                      href={n.href}
                      className={`flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-semibold transition ${
                        active ? "bg-accent-soft text-accent" : "text-fg/75 hover:bg-surface2 hover:text-fg"
                      }`}
                    >
                      <n.icon size={16} />
                      {n.label}
                    </Link>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setMoreOpen(true)}
                  className={`flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-semibold transition ${
                    inMore ? "bg-accent-soft text-accent" : "text-fg/75 hover:bg-surface2 hover:text-fg"
                  }`}
                >
                  <Menu size={16} />
                  More
                </button>
              </nav>
            </div>
            {/* Right side (Groww-desktop style): search, Pro, theme, notifications, account */}
            <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5 sm:gap-2">
              <SearchBar />
              <button type="button" onClick={() => setMoreOpen(true)} className="btn btn-ghost btn-icon md:hidden" aria-label="Search Uprise"><Search size={19} /></button>
              <Link href="/pricing" className="hidden items-center gap-1.5 rounded-full bg-accent-soft px-3.5 py-2 text-[13px] font-bold text-accent transition hover:brightness-95 lg:inline-flex">
                <Crown size={15} />Go Pro
              </Link>
              <button className="btn btn-ghost btn-icon hidden sm:inline-flex" onClick={toggle} aria-label="Toggle theme" title={mode === "dark" ? "Switch to light" : "Switch to dark"}>
                {mode === "dark" ? <Sun size={18} /> : <Moon size={18} />}
              </button>
              <BellButton browser={user.browser} />
              <AvatarMenu user={user} initials={initials} mode={mode} onToggleTheme={toggle} />
            </div>
          </div>
        </header>

        <main className="w-full min-w-0 px-4 pb-28 pt-5 sm:px-6 sm:pt-7 lg:px-8 lg:pb-12">{children}</main>
      </div>

      {/* Mobile bottom tab bar — Groww style */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" aria-label="Main">
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {PRIMARY.map((n) => {
            const active = isActive(path, n);
            return (
              <Link key={n.href} href={n.href} className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold ${active ? "text-accent" : "text-muted"}`}>
                <n.icon size={21} />{n.label === "Cash Flow" ? "Cash" : n.label}
                {active && <span className="size-1 rounded-full bg-accent" />}
              </Link>
            );
          })}
          <button type="button" onClick={() => setMoreOpen(true)} className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold ${inMore ? "text-accent" : "text-muted"}`} aria-haspopup="dialog">
            <Menu size={21} />More{inMore && <span className="size-1 rounded-full bg-accent" />}
          </button>
        </div>
      </nav>

      {moreOpen && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="All sections">
          <div className="absolute inset-0 bg-black/55" onClick={() => setMoreOpen(false)} />
          <div className="sheet-up absolute inset-x-0 bottom-0 max-h-[86vh] overflow-y-auto rounded-t-3xl bg-surface px-5 pb-8 pt-4 shadow-2xl lg:drawer-in lg:inset-x-auto lg:bottom-0 lg:right-0 lg:top-0 lg:h-full lg:max-h-none lg:w-[26rem] lg:rounded-none lg:rounded-l-3xl lg:px-6 lg:pt-6">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line lg:hidden" />
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold">All sections</h2>
              <button className="btn btn-ghost btn-icon" onClick={() => setMoreOpen(false)} aria-label="Close menu"><X size={18} /></button>
            </div>
            {[...MORE_GROUPS, { title: "More", items: [{ href: "/pricing", label: "Plans", icon: Crown }, { href: "/settings", label: "Settings", icon: Settings }] }].map((group) => (
              <div key={group.title} className="mb-4">
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted">{group.title}</p>
                <div className="grid grid-cols-4 gap-2 lg:grid-cols-3">
                  {group.items.map((n) => {
                    const active = isActive(path, n);
                    return (
                      <Link key={n.href} href={n.href} className={`flex flex-col items-center gap-1.5 rounded-2xl px-1 py-3 text-center text-[11px] font-semibold leading-tight ${active ? "bg-accent-soft text-accent" : "bg-surface2 text-fg/85"}`}>
                        <n.icon size={20} />{n.label}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
            <div className="mt-2 border-t border-line pt-4">{userBox}</div>
          </div>
        </div>
      )}
    </div>
  );
}
