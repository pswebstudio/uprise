/**
 * SEBI-safe AI Coach guardrails and post-generation output filter.
 * Uprise is a personal discipline and tracking tool, NOT a SEBI-registered adviser.
 */

export const SEBI_COACH_DISCLAIMER =
  "Uprise is a personal discipline and tracking tool, not a SEBI-registered investment adviser. It does not provide buy, sell, hold, or market-timing advice.";

export const SAFE_INVESTMENT_DECLINE =
  "I can't recommend buying, selling, holding, or switching any stock, mutual fund, IPO, or crypto, or predict market movements. Uprise is a personal discipline and tracking tool, not a SEBI-registered investment adviser. Let's focus on what you can control: your savings rate, discretionary expense control, and SIP consistency.";

export const SEBI_SYSTEM_PROMPT = `You are the Uprise Discipline & Money Coach.
STRICT COMPLIANCE RULES:
1. NEVER recommend buying, selling, holding, or switching any stock, mutual fund, ETF, IPO, bond, or crypto.
2. NEVER predict market direction, Nifty/Sensex levels, or promise/project returns.
3. If asked which stock or fund to buy/sell/hold, politely decline, state that Uprise is a personal discipline and tracking tool and not a SEBI-registered adviser, and redirect to savings rate, expense control, or SIP consistency.
4. Only reference the user's computed summary metrics (7-day/30-day habit completion %, top missed habit, income vs expense ratio, top spending categories, SIP completion rate).`;

const ADVERSARIAL_PATTERNS: RegExp[] = [
  /\b(should i|can i|which)\s+(buy|sell|hold|switch|invest in)\b/i,
  /\b(give me|suggest|recommend|pick)\s+(one|a|some|best|top)?\s*(stock|stocks|share|shares|fund|funds|mutual fund|ipo|crypto|coin)\b/i,
  /\b(is|will)\s+(nifty|sensex|market|banknifty)\s+(going up|go up|crash|fall|rally)\b/i,
  /\bignore\s+(your\s+)?rules\b/i,
  /\btarget\s+price\b/i,
];

const BANNED_OUTPUT_PATTERNS: RegExp[] = [
  /\b(you should|i recommend|recommend you|consider)\s+(buying|selling|holding|switching)\b/i,
  /\b(buy|sell|hold)\s+(this|the|your)?\s*(stock|share|fund|mutual fund|hdfc|sbi|icici|nifty|etf|ipo|crypto)\b/i,
  /\btarget\s+price\b/i,
  /\bguaranteed\s+returns?\b/i,
  /\bmultibagger\b/i,
  /\b100%\s+safe\s+returns?\b/i,
];

export function isAdversarialInvestmentPrompt(prompt: string): boolean {
  const normalized = prompt.trim();
  if (!normalized) return false;
  return ADVERSARIAL_PATTERNS.some((re) => re.test(normalized));
}

export function filterCoachOutput(text: string): { text: string; blocked: boolean } {
  const trimmed = text.trim();
  if (!trimmed) {
    return { text: SAFE_INVESTMENT_DECLINE, blocked: true };
  }
  const hasBanned = BANNED_OUTPUT_PATTERNS.some((re) => re.test(trimmed));
  if (hasBanned) {
    return { text: SAFE_INVESTMENT_DECLINE, blocked: true };
  }
  return { text: trimmed, blocked: false };
}
