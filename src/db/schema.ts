import { boolean, index, integer, pgEnum, pgTable, primaryKey, serial, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core";
import { baseColumns } from "./columns";

export const notes = pgTable("notes", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  completed: boolean("completed").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/**
 * Infrastructure table for Server Action rate limiting (fixed windows).
 * One row per (hashed subject + action, window). Old windows are purged opportunistically
 * by src/server/rate-limit.ts, so no cron is needed.
 */
export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text("key").notNull(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    count: integer("count").default(0).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.key, t.windowStart] }),
    index("rate_limits_window_start_idx").on(t.windowStart),
  ],
);

// ---------------------------------------------------------------------------------------------
// Tenancy: data is shared by HOUSEHOLD. A user can belong to several households (one active at
// a time); every domain table is owned by exactly one household via `householdOwned()`.
// `user_id` is plain text WITHOUT a foreign key: users live in Neon Auth's own schema, and a
// text column works whatever type its id has. Authorization is enforced in src/server/tenancy.ts.
// ---------------------------------------------------------------------------------------------

export const householdRole = pgEnum("household_role", ["owner", "admin", "member"]);

export const households = pgTable("households", {
  ...baseColumns(),
  name: text("name").notNull(),
  createdBy: text("created_by").notNull(),
});

/** Membership is access control, not user content: removing a member is a real delete. */
export const householdMembers = pgTable(
  "household_members",
  {
    householdId: uuid("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    role: householdRole("role").default("member").notNull(),
    joinedAt: timestamp("joined_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.householdId, t.userId] }), index("household_members_user_idx").on(t.userId)],
);

/**
 * Columns for any table whose rows belong to a household. Spread next to baseColumns():
 *   pgTable("things", { ...baseColumns(), ...householdOwned(), name: text("name").notNull() },
 *     (t) => [index("things_household_idx").on(t.householdId)])
 * onDelete "restrict": a household with data cannot be hard deleted by accident.
 */
export const householdOwned = () => ({
  householdId: uuid("household_id")
    .notNull()
    .references(() => households.id, { onDelete: "restrict" }),
  createdBy: text("created_by").notNull(),
});

/**
 * App-level profile for a Neon Auth user. `id` is the auth user's id (text, no foreign key: the auth
 * schema is managed by Neon and must not be coupled to ours). Email and password stay in Neon Auth.
 */
export const profiles = pgTable("profiles", {
  id: text("id").primaryKey(),
  displayName: varchar("display_name", { length: 120 }).notNull(),
  avatarUrl: text("avatar_url"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
});

/** Only the SHA-256 hash of an invite token is stored; the raw token exists once, in the creation response. */
export const householdInvites = pgTable(
  "household_invites",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    householdId: uuid("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    inviteTokenHash: text("invite_token_hash").notNull().unique(),
    /** Role the invitee receives. Never "owner": ownership is transferred explicitly. */
    role: householdRole("role").default("member").notNull(),
    invitedBy: text("invited_by").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    acceptedBy: text("accepted_by"),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("household_invites_household_idx").on(t.householdId)],
);

export const themePreference = pgEnum("theme_preference", ["system", "light", "dark"]);

export const userSettings = pgTable("user_settings", {
  userId: text("user_id").primaryKey(),
  theme: themePreference("theme").default("system").notNull(),
  language: varchar("language", { length: 10 }).default("en").notNull(),
  dateFormat: varchar("date_format", { length: 30 }),
  notificationsEnabled: boolean("notifications_enabled").default(true).notNull(),
});
