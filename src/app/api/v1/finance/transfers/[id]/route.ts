import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { financeTransfers as tr } from "@/features/finance/schema";
import { idParam } from "@/features/finance/validation";
import { NotFoundError } from "@/server/errors";
import { defineRoute, noContent } from "@/server/route";
import { forHousehold, softDeleteValues } from "@/server/soft-delete";

/** A transfer is immutable once recorded (delete and re-create to correct it), which keeps history trustworthy. */
export const DELETE = defineRoute(
  { name: "finance.transfers.delete", auth: "household", params: idParam },
  async ({ household, user, params }) => {
    const rows = await db
      .update(tr)
      .set(softDeleteValues(user))
      .where(and(forHousehold(tr, household.householdId), eq(tr.id, params.id)))
      .returning({ id: tr.id });
    if (!rows.length) throw new NotFoundError("Transfer not found");
    return noContent();
  },
);
