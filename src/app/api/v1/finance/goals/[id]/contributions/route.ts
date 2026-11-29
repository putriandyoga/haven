import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { financeGoalContributions as gc } from "@/features/finance/schema";
import { toCents } from "@/features/finance/money-core";
import { requireGoal, savedFor } from "@/features/finance/server/queries";
import { contributionCreate, idParam } from "@/features/finance/validation";
import { ValidationError } from "@/server/errors";
import { created, defineRoute } from "@/server/route";
import { forHousehold } from "@/server/soft-delete";

export const GET = defineRoute({ name: "finance.goals.contributions.list", auth: "household", params: idParam }, async ({ household, params }) => {
  await requireGoal(household.householdId, params.id);
  return db
    .select({ id: gc.id, amount: gc.amount, note: gc.note, contributedAt: gc.contributedAt, createdBy: gc.createdBy })
    .from(gc)
    .where(and(forHousehold(gc, household.householdId), eq(gc.goalId, params.id)))
    .orderBy(desc(gc.contributedAt), desc(gc.id))
    .limit(200);
});

/** "Top up" a goal. A negative amount is a withdrawal and may never take the saved total below zero. */
export const POST = defineRoute(
  { name: "finance.goals.contributions.create", auth: "household", params: idParam, body: contributionCreate },
  async ({ household, user, params, body }) => {
    await requireGoal(household.householdId, params.id);
    if (body.amount.startsWith("-") && toCents(await savedFor(params.id)) + toCents(body.amount) < BigInt(0)) {
      throw new ValidationError("Invalid amount", { amount: ["Withdrawal is larger than the saved amount"] });
    }
    const [row] = await db
      .insert(gc)
      .values({ ...body, goalId: params.id, householdId: household.householdId, createdBy: user.id })
      .returning({ id: gc.id });
    return created({ id: row!.id, saved: await savedFor(params.id) });
  },
);
