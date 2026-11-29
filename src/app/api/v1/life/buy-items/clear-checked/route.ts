import { and, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { lifeBuyItems as b } from "@/features/life/schema";
import { defineRoute } from "@/server/route";
import { forHousehold, softDeleteValues } from "@/server/soft-delete";

/** Removes everything already ticked off (soft delete, so the owner's trash/purge rules still apply). */
export const POST = defineRoute({ name: "life.buyItems.clearChecked", auth: "household" }, async ({ household }) => {
  const rows = await db
    .update(b)
    .set(softDeleteValues(household))
    .where(and(forHousehold(b, household.householdId), isNotNull(b.checkedAt)))
    .returning({ id: b.id });
  return { cleared: rows.length };
});
