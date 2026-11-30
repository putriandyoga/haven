import "server-only";
import { and, asc, desc, eq, gte, isNotNull, isNull, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { householdMembers } from "@/db/schema";
import { defineCrud } from "@/server/crud";
import { ValidationError } from "@/server/errors";
import { lifeBuyItems as b, lifeEvents as e, lifeMemories as m, lifeNotes as n, lifeTasks as t } from "../schema";
import {
  buyCreate, buyQuery, buyUpdate, eventCreate, eventQuery, eventUpdate, memoryCreate, memoryQuery, memoryUpdate,
  noteCreate, noteUpdate, taskCreate, taskQuery, taskUpdate,
} from "../validation";

/** done/checked is a request-side boolean that becomes a timestamp + actor, so the history is kept. */
const stamp = (flag: unknown, userId: string, at: string, by: string) =>
  flag === undefined ? {} : flag ? { [at]: new Date(), [by]: userId } : { [at]: null, [by]: null };

export const tasks = defineCrud({
  name: "life.tasks",
  label: "Task",
  table: t,
  columns: () => ({
    id: t.id, title: t.title, note: t.note, assignedTo: t.assignedTo, dueOn: t.dueOn,
    done: sql<boolean>`${t.completedAt} is not null`, completedAt: t.completedAt, createdAt: t.createdAt,
  }),
  create: taskCreate,
  update: taskUpdate,
  query: taskQuery,
  filter: (q) =>
    and(
      q.done === undefined ? undefined : q.done === "true" ? isNotNull(t.completedAt) : isNull(t.completedAt),
      q.assignedTo ? eq(t.assignedTo, q.assignedTo) : undefined,
    ),
  orderBy: () => [sql`${t.completedAt} is not null`, sql`${t.dueOn} asc nulls last`, desc(t.createdAt)],
  check: async ({ householdId }, input) => {
    const who = input.assignedTo as string | null | undefined;
    if (!who) return;
    const [member] = await db
      .select({ u: householdMembers.userId })
      .from(householdMembers)
      .where(and(eq(householdMembers.householdId, householdId), eq(householdMembers.userId, who)))
      .limit(1);
    if (!member) throw new ValidationError("Invalid reference", { assignedTo: ["Not a member of this household"] });
  },
  toRow: ({ done, ...rest }, { userId }) => ({ ...rest, ...stamp(done, userId, "completedAt", "completedBy") }),
});

export const buyItems = defineCrud({
  name: "life.buyItems",
  label: "Buy list item",
  table: b,
  columns: () => ({
    id: b.id, name: b.name, category: b.category, quantity: b.quantity, estimatedPrice: b.estimatedPrice,
    checked: sql<boolean>`${b.checkedAt} is not null`, checkedAt: b.checkedAt, createdAt: b.createdAt,
  }),
  create: buyCreate,
  update: buyUpdate,
  query: buyQuery,
  filter: (q) =>
    and(
      q.category ? eq(b.category, q.category) : undefined,
      q.checked === undefined ? undefined : q.checked === "true" ? isNotNull(b.checkedAt) : isNull(b.checkedAt),
    ),
  orderBy: () => [asc(b.category), sql`${b.checkedAt} is not null`, asc(b.name)],
  toRow: ({ checked, ...rest }, { userId }) => ({ ...rest, ...stamp(checked, userId, "checkedAt", "checkedBy") }),
});

export const events = defineCrud({
  name: "life.events",
  label: "Event",
  table: e,
  columns: () => ({
    id: e.id, title: e.title, startsAt: e.startsAt, endsAt: e.endsAt, isAllDay: e.isAllDay,
    category: e.category, location: e.location, note: e.note,
  }),
  create: eventCreate,
  update: eventUpdate,
  query: eventQuery,
  filter: (q) => and(q.from ? gte(e.startsAt, q.from) : undefined, q.to ? lt(e.startsAt, q.to) : undefined, q.category ? eq(e.category, q.category) : undefined),
  orderBy: () => [asc(e.startsAt)],
});

export const notes = defineCrud({
  name: "life.notes",
  label: "Note",
  table: n,
  columns: () => ({ id: n.id, title: n.title, body: n.body, tone: n.tone, iconSlug: n.iconSlug, isPinned: n.isPinned, updatedAt: n.updatedAt }),
  create: noteCreate,
  update: noteUpdate,
  orderBy: () => [desc(n.isPinned), desc(n.updatedAt)],
});

export const memories = defineCrud({
  name: "life.memories",
  label: "Memory",
  table: m,
  columns: () => ({
    id: m.id, title: m.title, caption: m.caption, occurredOn: m.occurredOn, locationName: m.locationName, coverUrl: m.coverUrl,
  }),
  create: memoryCreate,
  update: memoryUpdate,
  query: memoryQuery,
  paginate: true,
  orderBy: () => [desc(m.occurredOn), desc(m.createdAt)],
});
