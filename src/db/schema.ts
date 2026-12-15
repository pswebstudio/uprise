import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

const pk = () => uuid("id").primaryKey().defaultRandom();
const ts = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => ts("created_at").notNull().defaultNow();
const userRef = () =>
  uuid("user_id")
    .notNull()
    .references(() => profiles.id, { onDelete: "cascade" });

/* ───────── Identity ───────── */

export const profiles = pgTable("profiles", {
  id: pk(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  fullName: text("full_name").notNull(),
  avatarUrl: text("avatar_url"),
  timezone: text("timezone").notNull().default("UTC"),
  authProvider: text("auth_provider").notNull().default("password"), // password | google
  googleSub: text("google_sub").unique(),
  pinHash: text("pin_hash"),
  pinEnabled: boolean("pin_enabled").notNull().default(false),
  totpSecretEnc: text("totp_secret_enc"),
  totpEnabled: boolean("totp_enabled").notNull().default(false),
  totpBackupHashes: text("totp_backup_hashes").array().notNull().default([]),
  onboardingCompletedAt: ts("onboarding_completed_at"),
  planTier: text("plan_tier").notNull().default("free"), // free | pro
  proExpiresAt: ts("pro_expires_at"),
  createdAt: createdAt(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: pk(),
    userId: userRef(),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: ts("expires_at").notNull(),
    authLevel: text("auth_level").notNull().default("full"), // full | preauth (awaiting 2FA)
    pinVerified: boolean("pin_verified").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const passwordResetTokens = pgTable(
  "password_reset_tokens",
  {
    id: pk(),
    userId: userRef(),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: ts("expires_at").notNull(),
    usedAt: ts("used_at"),
    createdAt: createdAt(),
  },
  (t) => [index("prt_user_idx").on(t.userId)],
);

export const userSettings = pgTable("user_settings", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => profiles.id, { onDelete: "cascade" }),
  weekStart: integer("week_start").notNull().default(1),
  theme: text("theme").notNull().default("dark"),
  notifyDaily: boolean("notify_daily").notNull().default(true),
  notifyHabits: boolean("notify_habits").notNull().default(true),
  notifyGoals: boolean("notify_goals").notNull().default(true),
  notifyRoutine: boolean("notify_routine").notNull().default(true),
  notifyWeekly: boolean("notify_weekly").notNull().default(true),
  notifyMissed: boolean("notify_missed").notNull().default(true),
  browserNotifications: boolean("browser_notifications").notNull().default(false),
  dailyReminderTime: text("daily_reminder_time").notNull().default("20:00"),
  aiUsesData: boolean("ai_uses_data").notNull().default(true),
  aiIncludesJournal: boolean("ai_includes_journal").notNull().default(false),
  scoreWeights: jsonb("score_weights")
    .$type<Record<string, number>>()
    .notNull()
    .default({ habits: 35, routine: 20, focus: 15, reflection: 15, badHabits: 15 }),
  focusTargetMinutes: integer("focus_target_minutes").notNull().default(60),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

/* ───────── Routines ───────── */

export const routines = pgTable(
  "routines",
  {
    id: pk(),
    userId: userRef(),
    name: text("name").notNull(),
    period: text("period").notNull().default("custom"), // morning | afternoon | evening | night | custom
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    index("routines_user_idx").on(t.userId),
    check("routines_period_chk", sql`${t.period} in ('morning','afternoon','evening','night','custom')`),
  ],
);

export const routineItems = pgTable(
  "routine_items",
  {
    id: pk(),
    routineId: uuid("routine_id")
      .notNull()
      .references(() => routines.id, { onDelete: "cascade" }),
    userId: userRef(),
    title: text("title").notNull(),
    startTime: text("start_time").notNull().default("08:00"),
    durationMin: integer("duration_min").notNull().default(15),
    priority: text("priority").notNull().default("medium"),
    reminder: boolean("reminder").notNull().default(false),
    recurrence: text("recurrence").notNull().default("daily"),
    recurDays: integer("recur_days").array().notNull().default(sql`'{0,1,2,3,4,5,6}'::int[]`),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    index("routine_items_user_idx").on(t.userId),
    index("routine_items_routine_idx").on(t.routineId),
    check("routine_items_priority_chk", sql`${t.priority} in ('low','medium','high')`),
    check("routine_items_duration_chk", sql`${t.durationMin} between 1 and 1440`),
  ],
);

export const routineLogs = pgTable(
  "routine_logs",
  {
    id: pk(),
    userId: userRef(),
    itemId: uuid("item_id")
      .notNull()
      .references(() => routineItems.id, { onDelete: "cascade" }),
    logDate: date("log_date", { mode: "string" }).notNull(),
    completedAt: ts("completed_at").notNull().defaultNow(),
  },
  (t) => [
    unique("routine_logs_item_date_uq").on(t.itemId, t.logDate),
    index("routine_logs_user_date_idx").on(t.userId, t.logDate),
  ],
);

/* ───────── Habits ───────── */

export const habits = pgTable(
  "habits",
  {
    id: pk(),
    userId: userRef(),
    name: text("name").notNull(),
    description: text("description"),
    category: text("category").notNull().default("General"),
    frequency: text("frequency").notNull().default("daily"), // daily | weekly
    targetCount: integer("target_count").notNull().default(1),
    unit: text("unit"),
    reminderTime: text("reminder_time"),
    startDate: date("start_date", { mode: "string" }).notNull(),
    archived: boolean("archived").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    index("habits_user_idx").on(t.userId),
    check("habits_frequency_chk", sql`${t.frequency} in ('daily','weekly')`),
    check("habits_target_chk", sql`${t.targetCount} between 1 and 1000`),
  ],
);

export const habitLogs = pgTable(
  "habit_logs",
  {
    id: pk(),
    userId: userRef(),
    habitId: uuid("habit_id")
      .notNull()
      .references(() => habits.id, { onDelete: "cascade" }),
    logDate: date("log_date", { mode: "string" }).notNull(),
    count: integer("count").notNull().default(1),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [
    unique("habit_logs_habit_date_uq").on(t.habitId, t.logDate),
    index("habit_logs_user_date_idx").on(t.userId, t.logDate),
  ],
);

/* ───────── Bad habits ───────── */

export const badHabits = pgTable(
  "bad_habits",
  {
    id: pk(),
    userId: userRef(),
    name: text("name").notNull(),
    description: text("description"),
    triggers: jsonb("triggers").$type<string[]>().notNull().default([]),
    replacement: text("replacement"),
    why: text("why"),
    trackingSince: date("tracking_since", { mode: "string" }).notNull(),
    archived: boolean("archived").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("bad_habits_user_idx").on(t.userId)],
);

export const badHabitIncidents = pgTable(
  "bad_habit_incidents",
  {
    id: pk(),
    userId: userRef(),
    badHabitId: uuid("bad_habit_id")
      .notNull()
      .references(() => badHabits.id, { onDelete: "cascade" }),
    kind: text("kind").notNull().default("incident"), // incident | resisted
    occurredAt: ts("occurred_at").notNull().defaultNow(),
    trigger: text("trigger"),
    emotion: text("emotion"),
    intensity: integer("intensity"),
    durationMin: integer("duration_min"),
    notes: text("notes"),
    recoveryNote: text("recovery_note"),
    createdAt: createdAt(),
  },
  (t) => [
    index("bhi_user_time_idx").on(t.userId, t.occurredAt),
    index("bhi_habit_idx").on(t.badHabitId),
    check("bhi_kind_chk", sql`${t.kind} in ('incident','resisted')`),
  ],
);

/* ───────── Goals ───────── */

export const goals = pgTable(
  "goals",
  {
    id: pk(),
    userId: userRef(),
    title: text("title").notNull(),
    description: text("description"),
    category: text("category").notNull().default("Personal development"),
    horizon: text("horizon").notNull().default("medium"), // short | medium | long
    targetDate: date("target_date", { mode: "string" }),
    priority: text("priority").notNull().default("medium"),
    status: text("status").notNull().default("active"), // active | paused | completed | abandoned
    progress: integer("progress").notNull().default(0),
    actionPlan: text("action_plan"),
    completedAt: ts("completed_at"),
    createdAt: createdAt(),
  },
  (t) => [
    index("goals_user_idx").on(t.userId),
    check("goals_progress_chk", sql`${t.progress} between 0 and 100`),
    check("goals_horizon_chk", sql`${t.horizon} in ('short','medium','long')`),
    check("goals_status_chk", sql`${t.status} in ('active','paused','completed','abandoned')`),
  ],
);

export const goalMilestones = pgTable(
  "goal_milestones",
  {
    id: pk(),
    goalId: uuid("goal_id")
      .notNull()
      .references(() => goals.id, { onDelete: "cascade" }),
    userId: userRef(),
    title: text("title").notNull(),
    dueDate: date("due_date", { mode: "string" }),
    completed: boolean("completed").notNull().default(false),
    completedAt: ts("completed_at"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index("milestones_goal_idx").on(t.goalId), index("milestones_user_idx").on(t.userId)],
);

export const futureVision = pgTable("future_vision", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => profiles.id, { onDelete: "cascade" }),
  oneYear: text("one_year").notNull().default(""),
  threeYears: text("three_years").notNull().default(""),
  fiveYears: text("five_years").notNull().default(""),
  person: text("person").notNull().default(""),
  habitsDevelop: text("habits_develop").notNull().default(""),
  habitsEliminate: text("habits_eliminate").notNull().default(""),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

/* ───────── Tasks & focus ───────── */

export const tasks = pgTable(
  "tasks",
  {
    id: pk(),
    userId: userRef(),
    title: text("title").notNull(),
    notes: text("notes"),
    listName: text("list_name").notNull().default("Inbox"),
    priority: text("priority").notNull().default("medium"),
    status: text("status").notNull().default("todo"), // todo | done
    dueDate: date("due_date", { mode: "string" }),
    goalId: uuid("goal_id").references(() => goals.id, { onDelete: "set null" }),
    completedAt: ts("completed_at"),
    createdAt: createdAt(),
  },
  (t) => [
    index("tasks_user_status_idx").on(t.userId, t.status),
    check("tasks_priority_chk", sql`${t.priority} in ('low','medium','high')`),
    check("tasks_status_chk", sql`${t.status} in ('todo','done')`),
  ],
);

export const focusSessions = pgTable(
  "focus_sessions",
  {
    id: pk(),
    userId: userRef(),
    taskId: uuid("task_id").references(() => tasks.id, { onDelete: "set null" }),
    mode: text("mode").notNull().default("pomodoro"), // pomodoro | deep_work | custom
    label: text("label"),
    plannedMinutes: integer("planned_minutes").notNull(),
    actualMinutes: integer("actual_minutes").notNull(),
    distractions: integer("distractions").notNull().default(0),
    completed: boolean("completed").notNull().default(true),
    notes: text("notes"),
    startedAt: ts("started_at").notNull().defaultNow(),
    endedAt: ts("ended_at").notNull().defaultNow(),
  },
  (t) => [index("focus_user_started_idx").on(t.userId, t.startedAt)],
);

/* ───────── Journal & mood ───────── */

export const journalEntries = pgTable(
  "journal_entries",
  {
    id: pk(),
    userId: userRef(),
    entryDate: date("entry_date", { mode: "string" }).notNull(),
    mood: integer("mood"),
    morningIntention: text("morning_intention"),
    eveningReflection: text("evening_reflection"),
    accomplished: text("accomplished"),
    gratitude: text("gratitude"),
    wins: text("wins"),
    lessons: text("lessons"),
    challenges: text("challenges"),
    tomorrowPriorities: text("tomorrow_priorities"),
    didWell: text("did_well"),
    improve: text("improve"),
    wastedTime: text("wasted_time"),
    followedRoutine: text("followed_routine"), // yes | partly | no
    doDifferently: text("do_differently"),
    createdAt: createdAt(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    unique("journal_user_date_uq").on(t.userId, t.entryDate),
    check("journal_mood_chk", sql`${t.mood} is null or ${t.mood} between 1 and 5`),
  ],
);

export const moodLogs = pgTable(
  "mood_logs",
  {
    id: pk(),
    userId: userRef(),
    logDate: date("log_date", { mode: "string" }).notNull(),
    mood: integer("mood").notNull(),
    energy: integer("energy"),
    note: text("note"),
    loggedAt: ts("logged_at").notNull().defaultNow(),
  },
  (t) => [
    index("mood_user_date_idx").on(t.userId, t.logDate),
    check("mood_value_chk", sql`${t.mood} between 1 and 5`),
  ],
);

/* ───────── Gamification & notifications ───────── */

export const achievements = pgTable("achievements", {
  id: pk(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  icon: text("icon").notNull().default("award"),
  xpReward: integer("xp_reward").notNull().default(50),
  createdAt: createdAt(),
});

export const userAchievements = pgTable(
  "user_achievements",
  {
    id: pk(),
    userId: userRef(),
    achievementId: uuid("achievement_id")
      .notNull()
      .references(() => achievements.id, { onDelete: "cascade" }),
    unlockedAt: ts("unlocked_at").notNull().defaultNow(),
  },
  (t) => [unique("user_achievements_uq").on(t.userId, t.achievementId)],
);

export const notifications = pgTable(
  "notifications",
  {
    id: pk(),
    userId: userRef(),
    type: text("type").notNull(),
    title: text("title").notNull(),
    body: text("body"),
    link: text("link"),
    dedupeKey: text("dedupe_key").notNull(),
    readAt: ts("read_at"),
    createdAt: createdAt(),
  },
  (t) => [
    unique("notifications_dedupe_uq").on(t.userId, t.dedupeKey),
    index("notifications_user_idx").on(t.userId, t.createdAt),
  ],
);

/* ───────── Share investments ───────── */

export const brokerAccounts = pgTable(
  "broker_accounts",
  {
    id: pk(),
    userId: userRef(),
    broker: text("broker").notNull(),
    accountLabel: text("account_label").notNull(),
    clientId: text("client_id"),
    createdAt: createdAt(),
  },
  (t) => [
    unique("broker_accounts_user_label_uq").on(t.userId, t.broker, t.accountLabel),
    index("broker_accounts_user_idx").on(t.userId),
  ],
);

export const shareHoldings = pgTable(
  "share_holdings",
  {
    id: pk(),
    userId: userRef(),
    brokerAccountId: uuid("broker_account_id").references(() => brokerAccounts.id, { onDelete: "set null" }),
    symbol: text("symbol").notNull(),
    companyName: text("company_name").notNull(),
    exchange: text("exchange").notNull().default("NSE"),
    isin: text("isin"),
    sector: text("sector").notNull().default("Equity"),
    currentPrice: doublePrecision("current_price"),
    previousClose: doublePrecision("previous_close"),
    dayChange: doublePrecision("day_change"),
    dayChangePct: doublePrecision("day_change_pct"),
    brokerReportedPnl: doublePrecision("broker_reported_pnl"),
    marketPriceUpdatedAt: ts("market_price_updated_at"),
    marketPriceSource: text("market_price_source"),
    notes: text("notes"),
    createdAt: createdAt(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    unique("share_holdings_user_symbol_uq").on(t.userId, t.symbol),
    index("share_holdings_user_idx").on(t.userId),
  ],
);

export const shareTransactions = pgTable(
  "share_transactions",
  {
    id: pk(),
    userId: userRef(),
    holdingId: uuid("holding_id")
      .notNull()
      .references(() => shareHoldings.id, { onDelete: "cascade" }),
    brokerAccountId: uuid("broker_account_id").references(() => brokerAccounts.id, { onDelete: "set null" }),
    type: text("type").notNull(), // buy | sell | dividend | bonus | split | rights | merger | demerger | other
    quantity: doublePrecision("quantity").notNull(),
    price: doublePrecision("price").notNull(),
    brokerage: doublePrecision("brokerage").notNull().default(0),
    taxes: doublePrecision("taxes").notNull().default(0),
    splitRatio: doublePrecision("split_ratio"),
    exDate: date("ex_date", { mode: "string" }),
    tradeDate: date("trade_date", { mode: "string" }).notNull(),
    sourceRef: text("source_ref"),
    dedupeHash: text("dedupe_hash"),
    notes: text("notes"),
    createdAt: createdAt(),
  },
  (t) => [
    index("share_tx_user_idx").on(t.userId),
    index("share_tx_holding_idx").on(t.holdingId),
    index("share_tx_dedupe_idx").on(t.userId, t.dedupeHash),
    check("share_tx_type_chk", sql`${t.type} in ('buy','sell','dividend','bonus','split','rights','merger','demerger','other')`),
    check("share_tx_qty_chk", sql`${t.quantity} > 0`),
    check("share_tx_price_chk", sql`${t.price} >= 0`),
  ],
);

/* ───────── Cached market quotes ───────── */

export const marketQuotes = pgTable(
  "market_quotes",
  {
    symbol: text("symbol").primaryKey(),
    currentPrice: doublePrecision("current_price").notNull(),
    previousClose: doublePrecision("previous_close"),
    dayChange: doublePrecision("day_change"),
    dayChangePct: doublePrecision("day_change_pct"),
    sector: text("sector"),
    isin: text("isin"),
    exchange: text("exchange"),
    provider: text("provider").notNull(),
    fetchedAt: ts("fetched_at").notNull().defaultNow(),
  },
  (t) => [check("market_quotes_price_chk", sql`${t.currentPrice} > 0`)],
);

/* ───────── Investment imports, watchlist, goals ───────── */

export const investmentImports = pgTable(
  "investment_imports",
  {
    id: pk(),
    userId: userRef(),
    brokerAccountId: uuid("broker_account_id").references(() => brokerAccounts.id, { onDelete: "set null" }),
    broker: text("broker").notNull(),
    fileName: text("file_name").notNull(),
    fileType: text("file_type").notNull(),
    statementType: text("statement_type").notNull(), // holdings | tradebook
    totalRows: integer("total_rows").notNull().default(0),
    importedCount: integer("imported_count").notNull().default(0),
    skippedCount: integer("skipped_count").notNull().default(0),
    failedCount: integer("failed_count").notNull().default(0),
    errors: jsonb("errors").$type<{ row: number; message: string }[]>().notNull().default([]),
    createdAt: createdAt(),
  },
  (t) => [index("inv_imports_user_idx").on(t.userId, t.createdAt)],
);

export const investmentWatchlist = pgTable(
  "investment_watchlist",
  {
    id: pk(),
    userId: userRef(),
    symbol: text("symbol").notNull(),
    companyName: text("company_name").notNull(),
    exchange: text("exchange").notNull().default("NSE"),
    sector: text("sector").notNull().default("Equity"),
    currentPrice: doublePrecision("current_price"),
    previousClose: doublePrecision("previous_close"),
    targetPrice: doublePrecision("target_price"),
    alertPrice: doublePrecision("alert_price"),
    notes: text("notes"),
    lastUpdatedAt: ts("last_updated_at"),
    createdAt: createdAt(),
  },
  (t) => [
    unique("inv_watchlist_user_symbol_uq").on(t.userId, t.symbol),
    index("inv_watchlist_user_idx").on(t.userId),
  ],
);

export const investmentGoals = pgTable(
  "investment_goals",
  {
    id: pk(),
    userId: userRef(),
    title: text("title").notNull(),
    goalType: text("goal_type").notNull().default("portfolio_value"), // portfolio_value | profit_target | invested_amount | monthly_sip
    targetAmount: doublePrecision("target_amount").notNull(),
    monthlyContribution: doublePrecision("monthly_contribution").notNull().default(0),
    targetDate: date("target_date", { mode: "string" }),
    notes: text("notes"),
    createdAt: createdAt(),
  },
  (t) => [
    index("inv_goals_user_idx").on(t.userId),
    check("inv_goals_target_chk", sql`${t.targetAmount} > 0`),
  ],
);

export const portfolioSnapshots = pgTable(
  "portfolio_snapshots",
  {
    id: pk(),
    userId: userRef(),
    snapshotDate: date("snapshot_date", { mode: "string" }).notNull(),
    investedAmount: doublePrecision("invested_amount").notNull(),
    marketValue: doublePrecision("market_value").notNull(),
    realizedPnl: doublePrecision("realized_pnl").notNull().default(0),
    unrealizedPnl: doublePrecision("unrealized_pnl").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    unique("portfolio_snapshots_user_date_uq").on(t.userId, t.snapshotDate),
    index("portfolio_snapshots_user_date_idx").on(t.userId, t.snapshotDate),
  ],
);

/* ───────── Mutual funds ───────── */

export const mutualFundHoldings = pgTable(
  "mutual_fund_holdings",
  {
    id: pk(),
    userId: userRef(),
    schemeName: text("scheme_name").notNull(),
    fundHouse: text("fund_house"),
    category: text("category").notNull().default("Equity"), // Equity | Debt | Hybrid | Index | ELSS | Other
    currentNav: doublePrecision("current_nav"),
    navUpdatedAt: ts("nav_updated_at"),
    navSource: text("nav_source"), // Manual | Broker statement
    notes: text("notes"),
    createdAt: createdAt(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    unique("mf_holdings_user_scheme_uq").on(t.userId, t.schemeName),
    index("mf_holdings_user_idx").on(t.userId),
  ],
);

export const mutualFundTransactions = pgTable(
  "mutual_fund_transactions",
  {
    id: pk(),
    userId: userRef(),
    holdingId: uuid("holding_id")
      .notNull()
      .references(() => mutualFundHoldings.id, { onDelete: "cascade" }),
    type: text("type").notNull(), // buy | sell | dividend
    units: doublePrecision("units").notNull(),
    nav: doublePrecision("nav").notNull(),
    tradeDate: date("trade_date", { mode: "string" }).notNull(),
    dedupeHash: text("dedupe_hash"),
    notes: text("notes"),
    createdAt: createdAt(),
  },
  (t) => [
    index("mf_tx_user_idx").on(t.userId),
    index("mf_tx_holding_idx").on(t.holdingId),
    index("mf_tx_dedupe_idx").on(t.userId, t.dedupeHash),
    check("mf_tx_type_chk", sql`${t.type} in ('buy','sell','dividend')`),
    check("mf_tx_units_chk", sql`${t.units} > 0`),
    check("mf_tx_nav_chk", sql`${t.nav} >= 0`),
  ],
);

/* ───────── Net-worth snapshots (one row per user per day) ───────── */

export const netWorthSnapshots = pgTable(
  "net_worth_snapshots",
  {
    id: pk(),
    userId: userRef(),
    snapshotDate: date("snapshot_date", { mode: "string" }).notNull(),
    sharesValue: doublePrecision("shares_value"),
    mfValue: doublePrecision("mf_value"),
    cashSaved: doublePrecision("cash_saved").notNull().default(0),
    total: doublePrecision("total").notNull(),
    complete: boolean("complete").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    unique("net_worth_user_date_uq").on(t.userId, t.snapshotDate),
    index("net_worth_user_date_idx").on(t.userId, t.snapshotDate),
  ],
);

/* ───────── Daily cash flow ───────── */

export const cashFlowEntries = pgTable(
  "cash_flow_entries",
  {
    id: pk(),
    userId: userRef(),
    entryDate: date("entry_date", { mode: "string" }).notNull(),
    type: text("type").notNull(), // income | expense
    category: text("category").notNull().default("General"),
    amount: doublePrecision("amount").notNull(),
    description: text("description").notNull(),
    paymentMethod: text("payment_method"),
    createdAt: createdAt(),
  },
  (t) => [
    index("cash_flow_user_date_idx").on(t.userId, t.entryDate),
    check("cash_flow_type_chk", sql`${t.type} in ('income','expense')`),
    check("cash_flow_amount_chk", sql`${t.amount} > 0`),
  ],
);

export const cashFlowBudgets = pgTable(
  "cash_flow_budgets",
  {
    id: pk(),
    userId: userRef(),
    category: text("category").notNull(),
    monthlyLimit: doublePrecision("monthly_limit").notNull(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    unique("cash_flow_budgets_user_cat_uq").on(t.userId, t.category),
    index("cash_flow_budgets_user_idx").on(t.userId),
    check("cash_flow_budget_limit_chk", sql`${t.monthlyLimit} > 0`),
  ],
);

/* ───────── Financial health profile ───────── */

export const financialProfiles = pgTable("financial_profiles", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => profiles.id, { onDelete: "cascade" }),
  emergencyFund: doublePrecision("emergency_fund").notNull().default(0),
  monthlyDebtPayment: doublePrecision("monthly_debt_payment").notNull().default(0),
  totalDebt: doublePrecision("total_debt").notNull().default(0),
  targetSavingsRate: integer("target_savings_rate").notNull().default(20),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

/* ───────── Decision journal ───────── */

export const decisionJournal = pgTable(
  "decision_journal",
  {
    id: pk(),
    userId: userRef(),
    title: text("title").notNull(),
    category: text("category").notNull().default("Personal"), // Personal | Financial | Career | Business | Health and lifestyle | Other
    description: text("description").notNull(),
    reasoning: text("reasoning").notNull(),
    expectedOutcome: text("expected_outcome").notNull(),
    possibleRisks: text("possible_risks"),
    confidence: integer("confidence").notNull().default(70), // 0..100
    decisionDate: date("decision_date", { mode: "string" }).notNull(),
    reviewDate: date("review_date", { mode: "string" }),
    actualOutcome: text("actual_outcome"),
    lessonsLearned: text("lessons_learned"),
    status: text("status").notNull().default("open"), // open | reviewed
    createdAt: createdAt(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("decision_journal_user_date_idx").on(t.userId, t.decisionDate),
    check("decision_confidence_chk", sql`${t.confidence} between 0 and 100`),
    check("decision_status_chk", sql`${t.status} in ('open','reviewed')`),
  ],
);

/* ───────── Personal pattern detector dismissals ───────── */

export const dismissedInsights = pgTable(
  "dismissed_insights",
  {
    id: pk(),
    userId: userRef(),
    insightKey: text("insight_key").notNull(),
    dismissedAt: ts("dismissed_at").notNull().defaultNow(),
  },
  (t) => [
    unique("dismissed_insights_user_key_uq").on(t.userId, t.insightKey),
    index("dismissed_insights_user_idx").on(t.userId),
  ],
);

/* ───────── Custom life progress events ───────── */

export const lifeEvents = pgTable(
  "life_events",
  {
    id: pk(),
    userId: userRef(),
    title: text("title").notNull(),
    category: text("category").notNull().default("Personal"), // Goal | Habit | Financial | Journal | Achievement | Personal
    eventDate: date("event_date", { mode: "string" }).notNull(),
    details: text("details"),
    createdAt: createdAt(),
  },
  (t) => [index("life_events_user_date_idx").on(t.userId, t.eventDate)],
);

/* ───────── Weekly life reviews ───────── */

export const weeklyReviews = pgTable(
  "weekly_reviews",
  {
    id: pk(),
    userId: userRef(),
    weekStart: date("week_start", { mode: "string" }).notNull(),
    weekEnd: date("week_end", { mode: "string" }).notNull(),
    summary: jsonb("summary").$type<Record<string, unknown>>().notNull(),
    savedInsights: text("saved_insights"),
    priorities: jsonb("priorities")
      .$type<{ id: string; title: string; source: string; completed: boolean }[]>()
      .notNull()
      .default([]),
    createdAt: createdAt(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    unique("weekly_reviews_user_week_uq").on(t.userId, t.weekStart),
    index("weekly_reviews_user_idx").on(t.userId, t.weekStart),
  ],
);
