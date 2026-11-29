"use client";

import { saveVision } from "@/actions/goals";
import { Submit, formToObject, useRun } from "@/components/client-ui";

const QUESTIONS = [
  { name: "oneYear", label: "Where do I want to be in one year?", placeholder: "Describe your life, work, health and relationships a year from now…" },
  { name: "threeYears", label: "Where do I want to be in three years?", placeholder: "What has changed? What have you built?" },
  { name: "fiveYears", label: "Where do I want to be in five years?", placeholder: "Dream bigger here. What does an ideal day look like?" },
  { name: "person", label: "What kind of person do I want to become?", placeholder: "Character, values, how you show up for others…" },
  { name: "habitsDevelop", label: "What habits must I develop?", placeholder: "The routines that will make that person inevitable…" },
  { name: "habitsEliminate", label: "What habits must I eliminate?", placeholder: "What is holding you back?" },
] as const;

export function VisionForm({ initial, updatedAt }: { initial: Record<string, string>; updatedAt: string | null }) {
  const { run, pending } = useRun();
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveVision(formToObject(e.currentTarget)), "Vision saved");
      }}
    >
      {QUESTIONS.map((q) => (
        <div key={q.name} className="card p-5">
          <label htmlFor={q.name} className="mb-2 block text-[14px] font-semibold">
            {q.label}
          </label>
          <textarea id={q.name} name={q.name} defaultValue={initial[q.name]} className="input min-h-28" maxLength={5000} placeholder={q.placeholder} />
        </div>
      ))}
      <div className="flex items-center justify-between">
        <span className="text-[12px] text-muted">{updatedAt ? `Last updated ${updatedAt}` : "Not saved yet"}</span>
        <Submit pending={pending}>Save vision</Submit>
      </div>
    </form>
  );
}
