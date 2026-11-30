import { and, count, isNull, sql, sum } from "drizzle-orm";
import { db } from "@/db";
import { lifeBuyItems as b } from "@/features/life/schema";
import { defineRoute } from "@/server/route";
import { forHousehold } from "@/server/soft-delete";

/** Estimated total of what is still to buy (unchecked items), overall and per category. Summed in SQL (exact). */
export const GET = defineRoute({ name: "life.buyItems.summary", auth: "household" }, async ({ household }) => {
  const rows = await db
    .select({ category: b.category, items: count(), estimatedTotal: sum(b.estimatedPrice), unpriced: sql<number>`count(*) filter (where ${b.estimatedPrice} is null)::int` })
    .from(b)
    .where(and(forHousehold(b, household.householdId), isNull(b.checkedAt)))
    .groupBy(b.category);
  const [all] = await db
    .select({ items: count(), estimatedTotal: sum(b.estimatedPrice) })
    .from(b)
    .where(and(forHousehold(b, household.householdId), isNull(b.checkedAt)));
  return {
    items: all?.items ?? 0,
    estimatedTotal: all?.estimatedTotal ?? "0",
    byCategory: rows.map((r) => ({ category: r.category, items: r.items, estimatedTotal: r.estimatedTotal ?? "0", unpriced: r.unpriced })),
  };
});
