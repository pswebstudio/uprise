import { Annoyed, Frown, Laugh, Meh, Smile } from "lucide-react";

export const MOODS = [
  { v: 1, label: "Rough", Icon: Frown },
  { v: 2, label: "Low", Icon: Annoyed },
  { v: 3, label: "Okay", Icon: Meh },
  { v: 4, label: "Good", Icon: Smile },
  { v: 5, label: "Great", Icon: Laugh },
];

export function MoodIcon({ value, size = 16, className = "" }: { value: number | null | undefined; size?: number; className?: string }) {
  const m = MOODS.find((x) => x.v === value);
  if (!m) return null;
  const tone = m.v >= 4 ? "text-accent" : m.v === 3 ? "text-muted" : "text-warn";
  return <m.Icon size={size} className={`${tone} ${className}`} aria-label={m.label} />;
}
