/**
 * Pure SIP date & unit calculation helpers.
 * Handles month-boundary and leap-day cases cleanly.
 */

export function getMonthKey(dateIso: string): string {
  return dateIso.slice(0, 7); // YYYY-MM
}

export function getSipDueDateForMonth(year: number, month1To12: number, sipDayOfMonth: number): string {
  const clampedDay = Math.max(1, Math.min(28, sipDayOfMonth));
  const lastDayOfMonth = new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
  const day = Math.min(clampedDay, lastDayOfMonth);
  return `${year}-${String(month1To12).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function computeSipUnits(sipAmount: number, nav: number): number {
  if (sipAmount <= 0 || nav <= 0) {
    throw new Error("SIP amount and NAV must be positive");
  }
  return Number((sipAmount / nav).toFixed(4));
}

export function shouldProcessSipForMonth(params: {
  startDate: string;
  sipDayOfMonth: number;
  todayIso: string;
  executedMonthKeys: Set<string>;
}): { shouldRun: boolean; monthKey: string; dueDate: string } {
  const monthKey = getMonthKey(params.todayIso);
  const [y, m] = monthKey.split("-").map(Number);
  const dueDate = getSipDueDateForMonth(y, m, params.sipDayOfMonth);

  if (params.executedMonthKeys.has(monthKey)) {
    return { shouldRun: false, monthKey, dueDate };
  }
  if (params.todayIso < params.startDate || params.todayIso < dueDate) {
    return { shouldRun: false, monthKey, dueDate };
  }
  return { shouldRun: true, monthKey, dueDate };
}
