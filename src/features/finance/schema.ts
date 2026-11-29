import { sql } from "drizzle-orm";
import {
  boolean,
  char,
  check,
  foreignKey,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
  date,
} from "drizzle-orm/pg-core";
// Relative imports on purpose: drizzle-kit loads this file itself and does not resolve the "@/" alias.
import { activeOnly, baseColumns } from "../../db/columns";
import { householdOwned } from "../../db/schema";

/**
 * Finance tables. Conventions (see docs/architecture.md):
 *  - public schema with a `finance_` prefix (drizzle-kit only migrates `public` by default, and a prefix
 *    keeps tables of future modules, such as wishlist or buy list, easy to tell apart).
 *  - every table: UUID id, timestamps, soft delete (baseColumns) and household ownership (householdOwned).
 *  - money is numeric(15,2) and travels as a STRING (never a JS float).
 *  - balances are NEVER stored: they are derived from transactions and transfers, so they cannot drift.
 *  - unique names are partial indexes (activeOnly) so a soft-deleted row never blocks re-creating one.
 */
const money = (name: string) => numeric(name, { precision: 15, scale: 2 });

export const accountType = pgEnum("finance_account_type", ["cash", "bank", "ewallet", "credit_card", "investment"]);
export const categoryType = pgEnum("finance_category_type", ["income", "expense"]);
export const transactionStatus = pgEnum("finance_transaction_status", ["pending", "completed", "cancelled"]);

/** Where money physically is: a wallet, a bank account, a card. */
export const financeAccounts = pgTable(
  "finance_accounts",
  {
    ...baseColumns(),
    ...householdOwned(),
    name: varchar("name", { length: 80 }).notNull(),
    type: accountType("type").notNull(),
    /** Balance on the day the account was added to Haven (may be negative, e.g. a credit card). */
    openingBalance: money("opening_balance").default("0").notNull(),
    currency: char("currency", { length: 3 }).default("IDR").notNull(),
    color: varchar("color", { length: 7 }),
    iconSlug: varchar("icon_slug", { length: 40 }),
    /** Hidden from pickers but history stays intact. Prefer this over deleting an account in use. */
    isArchived: boolean("is_archived").default(false).notNull(),
  },
  (t) => [
    uniqueIndex("finance_accounts_household_name_uq").on(t.householdId, t.name).where(activeOnly(t)),
    index("finance_accounts_household_idx").on(t.householdId),
  ],
);

/** A budget envelope for planned spending ("Daily Household", "Date & Dining"). Not a place money lives. */
export const financePockets = pgTable(
  "finance_pockets",
  {
    ...baseColumns(),
    ...householdOwned(),
    name: varchar("name", { length: 80 }).notNull(),
    /** Planned spend per month; null = tracked without a budget. */
    monthlyBudget: money("monthly_budget"),
    color: varchar("color", { length: 7 }),
    iconSlug: varchar("icon_slug", { length: 40 }),
    sortOrder: integer("sort_order").default(0).notNull(),
  },
  (t) => [
    uniqueIndex("finance_pockets_household_name_uq").on(t.householdId, t.name).where(activeOnly(t)),
    index("finance_pockets_household_idx").on(t.householdId),
    check("finance_pockets_budget_nonneg", sql`${t.monthlyBudget} IS NULL OR ${t.monthlyBudget} >= 0`),
  ],
);

export const financeCategories = pgTable(
  "finance_categories",
  {
    ...baseColumns(),
    ...householdOwned(),
    parentId: uuid("parent_id"),
    name: varchar("name", { length: 80 }).notNull(),
    type: categoryType("type").notNull(),
    color: varchar("color", { length: 7 }),
    iconSlug: varchar("icon_slug", { length: 40 }),
  },
  (t) => [
    foreignKey({ columns: [t.parentId], foreignColumns: [t.id], name: "finance_categories_parent_fk" }),
    uniqueIndex("finance_categories_household_type_name_uq").on(t.householdId, t.type, t.name).where(activeOnly(t)),
    index("finance_categories_household_idx").on(t.householdId),
  ],
);

export const financeTransactions = pgTable(
  "finance_transactions",
  {
    ...baseColumns(),
    ...householdOwned(), // createdBy = who recorded it
    accountId: uuid("account_id")
      .notNull()
      .references(() => financeAccounts.id),
    pocketId: uuid("pocket_id").references(() => financePockets.id),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => financeCategories.id),
    type: categoryType("type").notNull(),
    status: transactionStatus("status").default("completed").notNull(),
    /** Always positive; `type` gives the direction. */
    amount: money("amount").notNull(),
    description: text("description"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("finance_tx_household_date_idx").on(t.householdId, t.occurredAt),
    index("finance_tx_account_idx").on(t.accountId),
    index("finance_tx_pocket_idx").on(t.pocketId),
    index("finance_tx_category_idx").on(t.categoryId),
    check("finance_tx_amount_positive", sql`${t.amount} > 0`),
  ],
);

/** Money moved between two of the household's own accounts. Not income or expense. */
export const financeTransfers = pgTable(
  "finance_transfers",
  {
    ...baseColumns(),
    ...householdOwned(),
    fromAccountId: uuid("from_account_id")
      .notNull()
      .references(() => financeAccounts.id),
    toAccountId: uuid("to_account_id")
      .notNull()
      .references(() => financeAccounts.id),
    amount: money("amount").notNull(),
    description: text("description"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("finance_transfers_household_date_idx").on(t.householdId, t.occurredAt),
    check("finance_transfers_amount_positive", sql`${t.amount} > 0`),
    check("finance_transfers_distinct_accounts", sql`${t.fromAccountId} <> ${t.toAccountId}`),
  ],
);

export const financeTags = pgTable(
  "finance_tags",
  {
    ...baseColumns(),
    ...householdOwned(),
    name: varchar("name", { length: 40 }).notNull(),
    color: varchar("color", { length: 7 }),
  },
  (t) => [uniqueIndex("finance_tags_household_name_uq").on(t.householdId, t.name).where(activeOnly(t))],
);

/** Pure link table: no soft delete of its own, it disappears with its transaction or tag. */
export const financeTransactionTags = pgTable(
  "finance_transaction_tags",
  {
    transactionId: uuid("transaction_id")
      .notNull()
      .references(() => financeTransactions.id, { onDelete: "cascade" }),
    tagId: uuid("tag_id")
      .notNull()
      .references(() => financeTags.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.transactionId, t.tagId] }), index("finance_tx_tags_tag_idx").on(t.tagId)],
);

/**
 * A shared savings target. Tracking only: contributions do not move money between accounts
 * (the real transfer is recorded separately), so a goal can never unbalance an account.
 */
export const financeGoals = pgTable(
  "finance_goals",
  {
    ...baseColumns(),
    ...householdOwned(),
    name: varchar("name", { length: 80 }).notNull(),
    description: text("description"),
    targetAmount: money("target_amount").notNull(),
    targetDate: date("target_date"),
    color: varchar("color", { length: 7 }),
    iconSlug: varchar("icon_slug", { length: 40 }),
    /** Where the saved money physically lives (informational; contributions never move money). */
    accountId: uuid("account_id").references(() => financeAccounts.id),
  },
  (t) => [
    uniqueIndex("finance_goals_household_name_uq").on(t.householdId, t.name).where(activeOnly(t)),
    check("finance_goals_target_positive", sql`${t.targetAmount} > 0`),
  ],
);

/** Saved so far = sum of contributions. Negative amounts are withdrawals. */
export const financeGoalContributions = pgTable(
  "finance_goal_contributions",
  {
    ...baseColumns(),
    ...householdOwned(),
    goalId: uuid("goal_id")
      .notNull()
      .references(() => financeGoals.id),
    amount: money("amount").notNull(),
    note: text("note"),
    contributedAt: timestamp("contributed_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("finance_goal_contrib_goal_idx").on(t.goalId), check("finance_goal_contrib_nonzero", sql`${t.amount} <> 0`)],
);
