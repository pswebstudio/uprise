"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Download, Trash2, Upload } from "lucide-react";
import { changePassword, clearData, deleteAccount, loadSampleData, saveNotificationSettings, savePreferences, savePrivacy, updateProfile } from "@/actions/settings";
import { Field, Submit, formToObject, useRun, useToast } from "@/components/client-ui";
import { Card } from "@/components/ui";

type Props = {
  profile: { name: string; email: string; avatar: string | null; timezone: string };
  s: {
    weekStart: number;
    theme: string;
    focusTargetMinutes: number;
    notifyDaily: boolean;
    notifyHabits: boolean;
    notifyGoals: boolean;
    notifyRoutine: boolean;
    notifyWeekly: boolean;
    notifyMissed: boolean;
    browserNotifications: boolean;
    dailyReminderTime: string;
    aiUsesData: boolean;
    aiIncludesJournal: boolean;
  };
};

function Toggle({ name, label, help, checked, onChange }: { name: string; label: string; help?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-2">
      <span>
        <span className="block text-[13.5px]">{label}</span>
        {help && <span className="block text-[12px] text-muted">{help}</span>}
      </span>
      <input type="checkbox" role="switch" name={name} checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span className="relative mt-0.5 h-5 w-9 shrink-0 rounded-full bg-surface2 ring-1 ring-line transition peer-checked:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent after:absolute after:left-0.5 after:top-0.5 after:size-4 after:rounded-full after:bg-fg after:transition peer-checked:after:translate-x-4 peer-checked:after:bg-accent-fg" />
    </label>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <Card title={title}><div className="mt-3">{children}</div></Card>;
}

async function resizeImage(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  const img = await new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = url;
  });
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const side = Math.min(img.width, img.height);
  canvas.getContext("2d")!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
  URL.revokeObjectURL(url);
  return canvas.toDataURL("image/jpeg", 0.85);
}

export function SettingsClient({ profile, s }: Props) {
  const { run, pending } = useRun();
  const toast = useToast();
  const router = useRouter();
  const [avatar, setAvatar] = useState(profile.avatar);
  const [zones, setZones] = useState<string[]>([profile.timezone]);
  const [n, setN] = useState({ notifyDaily: s.notifyDaily, notifyHabits: s.notifyHabits, notifyGoals: s.notifyGoals, notifyRoutine: s.notifyRoutine, notifyWeekly: s.notifyWeekly, notifyMissed: s.notifyMissed, browserNotifications: s.browserNotifications });
  const [ai, setAi] = useState({ aiUsesData: s.aiUsesData, aiIncludesJournal: s.aiIncludesJournal });

  useEffect(() => {
    try {
      const all = (Intl as unknown as { supportedValuesOf: (k: string) => string[] }).supportedValuesOf("timeZone");
      setZones(all.includes(profile.timezone) ? all : [profile.timezone, ...all]);
    } catch {}
  }, [profile.timezone]);

  const initials = profile.name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="grid max-w-3xl gap-6">
      <Section title="Profile">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const d = formToObject(e.currentTarget);
            run(() => updateProfile({ ...d, avatarUrl: avatar ?? "" }), "Profile updated");
          }}
        >
          <div className="flex items-center gap-4">
            {avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatar} alt="Profile" className="size-16 rounded-full object-cover" />
            ) : (
              <div className="grid size-16 place-items-center rounded-full bg-surface2 text-lg font-semibold">{initials}</div>
            )}
            <div className="flex flex-wrap gap-2">
              <label className="btn cursor-pointer">
                <Upload size={14} /> Upload image
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    if (f.size > 8_000_000) return toast("error", "Image is too large (max 8 MB).");
                    try {
                      setAvatar(await resizeImage(f));
                    } catch {
                      toast("error", "Couldn't read that image.");
                    }
                  }}
                />
              </label>
              {avatar && (
                <button type="button" className="btn btn-ghost" onClick={() => setAvatar(null)}>
                  Remove
                </button>
              )}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name">
              <input name="fullName" required maxLength={80} className="input" defaultValue={profile.name} />
            </Field>
            <Field label="Email">
              <input className="input opacity-60" value={profile.email} disabled readOnly />
            </Field>
            <Field label="Timezone" hint="Used for what counts as 'today' and for reminders.">
              <select name="timezone" className="input" defaultValue={profile.timezone}>
                {zones.map((z) => (
                  <option key={z}>{z}</option>
                ))}
              </select>
            </Field>
          </div>
          <div className="flex justify-end">
            <Submit pending={pending}>Save profile</Submit>
          </div>
        </form>
      </Section>

      <Section title="Preferences">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => savePreferences(formToObject(e.currentTarget)), "Preferences saved", () => router.refresh());
          }}
        >
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Week starts on">
              <select name="weekStart" className="input" defaultValue={s.weekStart}>
                <option value={1}>Monday</option>
                <option value={0}>Sunday</option>
                <option value={6}>Saturday</option>
              </select>
            </Field>
            <Field label="Theme">
              <select name="theme" className="input" defaultValue={s.theme}>
                <option value="dark">Dark</option>
                <option value="light">Light</option>
              </select>
            </Field>
            <Field label="Daily focus target (min)">
              <input name="focusTargetMinutes" type="number" min={10} max={480} className="input" defaultValue={s.focusTargetMinutes} />
            </Field>
          </div>
          <div className="flex justify-end">
            <Submit pending={pending}>Save preferences</Submit>
          </div>
        </form>
      </Section>

      <Section title="Notifications">
        <form
          className="space-y-1"
          onSubmit={(e) => {
            e.preventDefault();
            const d = formToObject(e.currentTarget);
            run(() => saveNotificationSettings({ ...n, dailyReminderTime: d.dailyReminderTime }), "Notification settings saved");
          }}
        >
          <Toggle name="notifyDaily" label="Daily reflection reminder" help="A nudge to journal if you haven't yet." checked={n.notifyDaily} onChange={(v) => setN({ ...n, notifyDaily: v })} />
          <Toggle name="notifyHabits" label="Habit reminders" help="At each habit's reminder time, if it isn't done." checked={n.notifyHabits} onChange={(v) => setN({ ...n, notifyHabits: v })} />
          <Toggle name="notifyRoutine" label="Routine notifications" help="For routine steps with reminders enabled." checked={n.notifyRoutine} onChange={(v) => setN({ ...n, notifyRoutine: v })} />
          <Toggle name="notifyGoals" label="Goal deadline reminders" help="7, 3 and 1 days before, and on the day." checked={n.notifyGoals} onChange={(v) => setN({ ...n, notifyGoals: v })} />
          <Toggle name="notifyWeekly" label="Weekly report" checked={n.notifyWeekly} onChange={(v) => setN({ ...n, notifyWeekly: v })} />
          <Toggle name="notifyMissed" label="Missed activity check-in" help="A gentle note the day after missed habits." checked={n.notifyMissed} onChange={(v) => setN({ ...n, notifyMissed: v })} />
          <Toggle
            name="browserNotifications"
            label="Browser notifications"
            help="Show reminders as system notifications while Uprise is open."
            checked={n.browserNotifications}
            onChange={async (v) => {
              if (v) {
                if (typeof Notification === "undefined") return toast("error", "This browser doesn't support notifications.");
                const p = await Notification.requestPermission();
                if (p !== "granted") return toast("error", "Permission was not granted. Enable notifications in your browser settings.");
              }
              setN({ ...n, browserNotifications: v });
            }}
          />
          <div className="max-w-[10rem] pt-2">
            <Field label="Daily reminder time">
              <input name="dailyReminderTime" type="time" required className="input" defaultValue={s.dailyReminderTime} />
            </Field>
          </div>
          <div className="flex justify-end pt-2">
            <Submit pending={pending}>Save notifications</Submit>
          </div>
        </form>
      </Section>

      <Section title="Privacy">
        <form
          className="space-y-1"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => savePrivacy(ai), "Privacy settings saved");
          }}
        >
          <p className="pb-2 text-[12.5px] text-muted">Your data is private to your account. These switches control whether the AI Coach may read it.</p>
          <Toggle name="aiUsesData" label="Let the AI Coach analyze my habit & goal data" checked={ai.aiUsesData} onChange={(v) => setAi({ aiUsesData: v, aiIncludesJournal: v && ai.aiIncludesJournal })} />
          <Toggle name="aiIncludesJournal" label="Include journal entries in analysis" help="Off by default. Journal text is never sent to external services." checked={ai.aiIncludesJournal && ai.aiUsesData} onChange={(v) => setAi({ ...ai, aiIncludesJournal: v })} />
          <div className="flex justify-end pt-2">
            <Submit pending={pending}>Save privacy</Submit>
          </div>
        </form>
      </Section>

      <Section title="Security">
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            run(() => changePassword(formToObject(form)), "Password changed", () => form.reset());
          }}
        >
          <Field label="Current password">
            <input name="current" type="password" required autoComplete="current-password" className="input" />
          </Field>
          <Field label="New password" hint="At least 8 characters.">
            <input name="next" type="password" required minLength={8} autoComplete="new-password" className="input" />
          </Field>
          <div className="flex justify-end sm:col-span-2">
            <Submit pending={pending}>Change password</Submit>
          </div>
        </form>
      </Section>

      <Section title="Your data">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[13.5px]">Export everything</p>
              <p className="text-[12px] text-muted">Download all your records as a JSON file.</p>
            </div>
            <a href="/api/export" className="btn">
              <Download size={14} /> Export data
            </a>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <div>
              <p className="text-[13.5px]">Reload sample data</p>
              <p className="text-[12px] text-muted">Replaces your tracked data with four weeks of example activity.</p>
            </div>
            <button className="btn" disabled={pending} onClick={() => confirm("This replaces all your current tracked data with sample data. Continue?") && run(() => loadSampleData(), "Sample data loaded")}>
              Load sample data
            </button>
          </div>
          <form
            className="flex flex-wrap items-end justify-between gap-3 border-t border-line pt-4"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              run(() => clearData(formToObject(form)), "All tracked data cleared", () => form.reset());
            }}
          >
            <div>
              <p className="text-[13.5px]">Clear all tracked data</p>
              <p className="text-[12px] text-muted">Removes habits, routines, goals, journal and more. Your account stays.</p>
            </div>
            <div className="flex gap-2">
              <input name="confirm" className="input !w-28" placeholder='Type "CLEAR"' aria-label="Type CLEAR to confirm" />
              <button className="btn btn-danger" disabled={pending}>
                Clear
              </button>
            </div>
          </form>
          <form
            className="rounded-xl border border-danger/30 p-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!confirm("Permanently delete your account and all data? This cannot be undone.")) return;
              const d = formToObject(e.currentTarget);
              run(() => deleteAccount(d), "Account deleted", () => {
                router.push("/signup");
                router.refresh();
              });
            }}
          >
            <p className="text-[13.5px] font-medium text-danger">Delete account</p>
            <p className="mb-3 text-[12px] text-muted">Permanently removes your account and every record. Enter your password (Google accounts: type DELETE).</p>
            <div className="flex flex-wrap gap-2">
              <input name="password" type="password" className="input !w-44" placeholder="Password (if any)" autoComplete="current-password" />
              <input name="confirm" className="input !w-36" placeholder='Type "DELETE"' aria-label="Type DELETE to confirm" />
              <button className="btn btn-danger" disabled={pending}>
                <Trash2 size={14} /> Delete account
              </button>
            </div>
          </form>
        </div>
      </Section>
    </div>
  );
}
