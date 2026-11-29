import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { financePockets as p } from "@/features/finance/schema";
import { assertPocketUnused, requirePocket } from "@/features/finance/server/queries";
import { idParam, pocketUpdate } from "@/features/finance/validation";
import { ConflictError } from "@/server/errors";
import { isUniqueViolation } from "@/server/db-errors";
import { defineRoute, noContent } from "@/server/route";
import { forHousehold, softDeleteValues } from "@/server/soft-delete";

const dto = (r: typeof p.$inferSelect) => ({
  id: r.id, name: r.name, monthlyBudget: r.monthlyBudget, color: r.color, iconSlug: r.iconSlug, sortOrder: r.sortOrder,
});

export const GET = defineRoute({ name: "finance.pockets.get", auth: "household", params: idParam }, async ({ household, params }) =>
  dto(await requirePocket(household.householdId, params.id)),
);

export const PATCH = defineRoute(
  { name: "finance.pockets.update", auth: "household", params: idParam, body: pocketUpdate },
  async ({ household, params, body }) => {
    await requirePocket(household.householdId, params.id);
    try {
      const [row] = await db
        .update(p)
        .set(body)
        .where(and(forHousehold(p, household.householdId), eq(p.id, params.id)))
        .returning();
      return dto(row!);
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictError("A pocket with that name already exists");
      throw e;
    }
  },
);

export const DELETE = defineRoute(
  { name: "finance.pockets.delete", auth: "household", params: idParam },
  async ({ household, user, params }) => {
    await requirePocket(household.householdId, params.id);
    await assertPocketUnused(household.householdId, params.id);
    await db.update(p).set(softDeleteValues(user)).where(and(forHousehold(p, household.householdId), eq(p.id, params.id)));
    return noContent();
  },
);
