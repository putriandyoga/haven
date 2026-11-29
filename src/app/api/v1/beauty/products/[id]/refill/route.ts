import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { beautyProducts as p } from "@/features/beauty/schema";
import { productColumns } from "@/features/beauty/server/resources";
import { refillBody } from "@/features/beauty/validation";
import { NotFoundError } from "@/server/errors";
import { defineRoute } from "@/server/route";
import { forHousehold } from "@/server/soft-delete";
import { idParam } from "@/server/validation";

/** "Refill 100%": a fresh container, so the PAO countdown restarts from the opening date. */
export const POST = defineRoute(
  { name: "beauty.products.refill", auth: "household", params: idParam, body: refillBody },
  async ({ household, params, body }) => {
    const opened = body.on ? sql`${body.on}::date` : sql`current_date`;
    const rows = await db
      .update(p)
      .set({ remainingPercent: 100, isBackup: false, openedOn: opened })
      .where(and(forHousehold(p, household.householdId), eq(p.id, params.id)))
      .returning({ id: p.id });
    if (!rows.length) throw new NotFoundError("Product not found");
    const [out] = await db.select(productColumns()).from(p).where(eq(p.id, params.id));
    return out;
  },
);
