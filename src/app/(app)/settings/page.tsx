import { PageHeader } from "@/components/ui";
import { SettingsClient } from "@/components/settings-client";
import { SecurityClient } from "@/components/security-client";
import { requireUser } from "@/lib/auth";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser();
  const s = user.settings;
  return (
    <div className="space-y-6">
      <PageHeader title="Settings" subtitle="Profile, preferences, notifications, privacy and your data." />
      <SettingsClient
        profile={{ name: user.fullName, email: user.email, avatar: user.avatarUrl, timezone: user.timezone }}
        s={{
          weekStart: s.weekStart,
          theme: s.theme,
          focusTargetMinutes: s.focusTargetMinutes,
          notifyDaily: s.notifyDaily,
          notifyHabits: s.notifyHabits,
          notifyGoals: s.notifyGoals,
          notifyRoutine: s.notifyRoutine,
          notifyWeekly: s.notifyWeekly,
          notifyMissed: s.notifyMissed,
          browserNotifications: s.browserNotifications,
          dailyReminderTime: s.dailyReminderTime,
          aiUsesData: s.aiUsesData,
          aiIncludesJournal: s.aiIncludesJournal,
        }}
      />
      <SecurityClient pinEnabled={user.pinEnabled} totpEnabled={user.totpEnabled} authProvider={user.authProvider} />
    </div>
  );
}
