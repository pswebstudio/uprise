import { generateDemoDataset, type DemoDataset } from "@/lib/demo-data";

export const DEMO_STORAGE_KEY = "uprise_demo_v1";

export function loadDemoState(): DemoDataset {
  if (typeof window === "undefined") {
    return generateDemoDataset();
  }
  try {
    const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoDataset;
      if (parsed && parsed.version === 1 && Array.isArray(parsed.habits)) {
        return parsed;
      }
    }
  } catch {
    // Fallback to fresh deterministic dataset
  }
  const fresh = generateDemoDataset();
  saveDemoState(fresh);
  return fresh;
}

export function saveDemoState(data: DemoDataset): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearDemoState(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(DEMO_STORAGE_KEY);
  } catch {
    // Ignore
  }
}
