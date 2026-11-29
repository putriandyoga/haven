import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { financeGoalContributions as gc, financeGoals as g } from "@/features/finance/schema";
import { goalSaved, requireAccount, requireGoal } from "@/features/finance/server/queries";
import { goalUpdate, idParam } from "@/features/finance/validation";
import { ConflictError, NotFoundError } from "@/server/errors";
import { isUniqueViolation } from "@/server/db-errors";
import { defineRoute, noContent } from "@/server/route";
import { forHousehold, softDeleteValues } from "@/server/soft-delete";

const cols = () => ({
  id: g.id, name: g.name, description: g.description, targetAmount: g.targetAmount, targetDate: g.targetDate,
  accountId: g.accountId, color: g.color, iconSlug: g.iconSlug,
  saved: goalSaved,
  remaining: sql<string>`greatest(${g.targetAmount} - ${goalSaved}, 0)`,
  isCompleted: sql<boolean>`${goalSaved} >= ${g.targetAmount}`,
});
const one = async (householdId: string, id: string) => {
  const [row] = await db.select(cols()).from(g).where(and(forHousehold(g, householdId), eq(g.id, id))).limit(1);
  if (!row) throw new NotFoundError("Goal not found");
  return row;
};

export const GET = defineRoute({ name: "finance.goals.get", auth: "household", params: idParam }, ({ household, params }) =>
  one(household.householdId, params.id),
);

export const PATCH = defineRoute(
  { name: "finance.goals.update", auth: "household", params: idParam, body: goalUpdate },
  async ({ household, params, body }) => {
    await requireGoal(household.householdId, params.id);
    if (body.accountId) await requireAccount(household.householdId, body.accountId, "accountId");
    try {
      await db.update(g).set(body).where(and(forHousehold(g, household.householdId), eq(g.id, params.id)));
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictError("A goal with that name already exists");
      throw e;
    }
    return one(household.householdId, params.id);
  },
);

/** Soft deletes the goal and its contributions together (one atomic batch). */
export const DELETE = defineRoute(
  { name: "finance.goals.delete", auth: "household", params: idParam },
  async ({ household, params }) => {
    await requireGoal(household.householdId, params.id);
    await db.batch([
      db.update(gc).set(softDeleteValues(household)).where(and(forHousehold(gc, household.householdId), eq(gc.goalId, params.id))),
      db.update(g).set(softDeleteValues(household)).where(and(forHousehold(g, household.householdId), eq(g.id, params.id))),
    ]);
    return noContent();
  },
);
