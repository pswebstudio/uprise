import { eq } from "drizzle-orm";
import { VisionForm } from "@/components/vision-form";
import { PageHeader, Tabs } from "@/components/ui";
import { db } from "@/db";
import { futureVision } from "@/db/schema";
import { requireUser } from "@/lib/auth";

export const metadata = { title: "Future Vision" };

export default async function VisionPage() {
  const user = await requireUser();
  const [v] = await db.select().from(futureVision).where(eq(futureVision.userId, user.id)).limit(1);
  const initial = { oneYear: v?.oneYear ?? "", threeYears: v?.threeYears ?? "", fiveYears: v?.fiveYears ?? "", person: v?.person ?? "", habitsDevelop: v?.habitsDevelop ?? "", habitsEliminate: v?.habitsEliminate ?? "" };
  const updated = v ? v.updatedAt.toLocaleDateString("en-US", { timeZone: user.timezone, month: "long", day: "numeric", year: "numeric" }) : null;
  return (
    <div>
      <PageHeader title="Goals & Future Vision" subtitle="Write the story of who you are becoming. Revisit it often." />
      <Tabs current="vision" tabs={[{ key: "goals", label: "Goals", href: "/goals" }, { key: "vision", label: "Future Vision", href: "/vision" }]} />
      <div className="max-w-3xl">
        <VisionForm initial={initial} updatedAt={updated} />
      </div>
    </div>
  );
}
