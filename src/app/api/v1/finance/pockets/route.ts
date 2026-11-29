import { z } from "zod";
import { asc, sql } from "drizzle-orm";
import { db } from "@/db";
import { financePockets as p } from "@/features/finance/schema";
import { pocketSpent } from "@/features/finance/server/queries";
import { isoDate, pocketCreate } from "@/features/finance/validation";
import { ConflictError } from "@/server/errors";
import { isUniqueViolation } from "@/server/db-errors";
import { created, defineRoute } from "@/server/route";
import { forHousehold } from "@/server/soft-delete";

const base = { id: p.id, name: p.name, monthlyBudget: p.monthlyBudget, color: p.color, iconSlug: p.iconSlug, sortOrder: p.sortOrder };

/**
 * Without a range: just the pockets. With ?from&to (ISO datetimes, the client decides what "this month"
 * means in its own time zone): each pocket also carries spent and remaining for that range.
 */
export const GET = defineRoute(
  { name: "finance.pockets.list", auth: "household", query: z.object({ from: isoDate.optional(), to: isoDate.optional() }) },
  async ({ household, query }) => {
    const where = forHousehold(p, household.householdId);
    if (!query.from || !query.to) return db.select(base).from(p).where(where).orderBy(asc(p.sortOrder), asc(p.name));
    const spent = pocketSpent(query.from, query.to);
    return db
      .select({ ...base, spent, remaining: sql<string | null>`${p.monthlyBudget} - ${spent}` })
      .from(p)
      .where(where)
      .orderBy(asc(p.sortOrder), asc(p.name));
  },
);

export const POST = defineRoute(
  { name: "finance.pockets.create", auth: "household", body: pocketCreate },
  async ({ household, user, body }) => {
    try {
      const [row] = await db
        .insert(p)
        .values({ ...body, householdId: household.householdId, createdBy: user.id })
        .returning(base);
      return created(row);
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictError("A pocket with that name already exists");
      throw e;
    }
  },
);
