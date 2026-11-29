import { sql } from "drizzle-orm";
import { boolean, check, date, index, pgEnum, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";
import { baseColumns, money } from "../../db/columns";
import { householdOwned } from "../../db/schema";

export const buyCategory = pgEnum("life_buy_category", ["groceries", "household", "restock", "other"]);
export const eventCategory = pgEnum("life_event_category", ["money", "bills", "date", "health", "home", "family", "other"]);
export const noteTone = pgEnum("life_note_tone", ["sage", "gold", "rain", "clay"]);

export const lifeTasks = pgTable(
  "life_tasks",
  {
    ...baseColumns(),
    ...householdOwned(),
    title: varchar("title", { length: 200 }).notNull(),
    note: text("note"),
    /** Auth user id of the household member responsible; null means "both of us". */
    assignedTo: text("assigned_to"),
    dueOn: date("due_on"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    completedBy: text("completed_by"),
  },
  (t) => [index("life_tasks_household_idx").on(t.householdId, t.completedAt)],
);

export const lifeBuyItems = pgTable(
  "life_buy_items",
  {
    ...baseColumns(),
    ...householdOwned(),
    name: varchar("name", { length: 120 }).notNull(),
    category: buyCategory("category").default("groceries").notNull(),
    quantity: varchar("quantity", { length: 40 }),
    estimatedPrice: money("estimated_price"),
    checkedAt: timestamp("checked_at", { withTimezone: true }),
    checkedBy: text("checked_by"),
  },
  (t) => [index("life_buy_items_household_idx").on(t.householdId, t.checkedAt), check("life_buy_price_nonneg", sql`${t.estimatedPrice} IS NULL OR ${t.estimatedPrice} >= 0`)],
);

export const lifeEvents = pgTable(
  "life_events",
  {
    ...baseColumns(),
    ...householdOwned(),
    title: varchar("title", { length: 200 }).notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    isAllDay: boolean("is_all_day").default(false).notNull(),
    category: eventCategory("category").default("other").notNull(),
    location: varchar("location", { length: 160 }),
    note: text("note"),
  },
  (t) => [
    index("life_events_household_start_idx").on(t.householdId, t.startsAt),
    check("life_events_end_after_start", sql`${t.endsAt} IS NULL OR ${t.endsAt} >= ${t.startsAt}`),
  ],
);

export const lifeNotes = pgTable(
  "life_notes",
  {
    ...baseColumns(),
    ...householdOwned(),
    title: varchar("title", { length: 160 }).notNull(),
    body: text("body").notNull(),
    tone: noteTone("tone").default("sage").notNull(),
    iconSlug: varchar("icon_slug", { length: 40 }),
    isPinned: boolean("is_pinned").default(false).notNull(),
  },
  (t) => [index("life_notes_household_idx").on(t.householdId)],
);

export const lifeMemories = pgTable(
  "life_memories",
  {
    ...baseColumns(),
    ...householdOwned(),
    title: varchar("title", { length: 160 }).notNull(),
    caption: text("caption"),
    occurredOn: date("occurred_on").notNull(),
    locationName: varchar("location_name", { length: 160 }),
    /** https URL only. Photo upload needs object storage (not set up yet); this stores a link. */
    coverUrl: text("cover_url"),
  },
  (t) => [index("life_memories_household_date_idx").on(t.householdId, t.occurredOn)],
);
