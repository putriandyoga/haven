import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { beautyProducts as p } from "@/features/beauty/schema";
import { productColumns } from "@/features/beauty/server/resources";
import { useBody } from "@/features/beauty/validation";
import { NotFoundError } from "@/server/errors";
import { defineRoute } from "@/server/route";
import { forHousehold } from "@/server/soft-delete";
import { idParam } from "@/server/validation";

/**
 * "Use -15%": one atomic UPDATE (no read-modify-write race between the two of you tapping at once).
 * The first use also sets the opened date, which starts the PAO countdown.
 */
export const POST = defineRoute(
  { name: "beauty.products.use", auth: "household", params: idParam, body: useBody },
  async ({ household, params, body }) => {
    const opened = body.on ? sql`coalesce(${p.openedOn}, ${body.on}::date)` : sql`coalesce(${p.openedOn}, current_date)`;
    const rows = await db
      .update(p)
      .set({ remainingPercent: sql`greatest(0, ${p.remainingPercent} - ${body.percent})`, isBackup: false, openedOn: opened })
      .where(and(forHousehold(p, household.householdId), eq(p.id, params.id)))
      .returning({ id: p.id });
    if (!rows.length) throw new NotFoundError("Product not found");
    const [out] = await db.select(productColumns()).from(p).where(eq(p.id, params.id));
    return out;
  },
);
