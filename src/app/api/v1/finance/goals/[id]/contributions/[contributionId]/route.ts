import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { financeGoalContributions as gc } from "@/features/finance/schema";
import { contributionParams } from "@/features/finance/validation";
import { NotFoundError } from "@/server/errors";
import { defineRoute, noContent } from "@/server/route";
import { forHousehold, softDeleteValues } from "@/server/soft-delete";

export const DELETE = defineRoute(
  { name: "finance.goals.contributions.delete", auth: "household", params: contributionParams },
  async ({ household, user, params }) => {
    const rows = await db
      .update(gc)
      .set(softDeleteValues(user))
      .where(and(forHousehold(gc, household.householdId), eq(gc.goalId, params.id), eq(gc.id, params.contributionId)))
      .returning({ id: gc.id });
    if (!rows.length) throw new NotFoundError("Contribution not found");
    return noContent();
  },
);
