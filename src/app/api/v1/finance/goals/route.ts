import { asc, sql } from "drizzle-orm";
import { db } from "@/db";
import { financeGoals as g } from "@/features/finance/schema";
import { goalSaved, requireAccount } from "@/features/finance/server/queries";
import { goalCreate } from "@/features/finance/validation";
import { ConflictError } from "@/server/errors";
import { isUniqueViolation } from "@/server/db-errors";
import { created, defineRoute } from "@/server/route";
import { forHousehold } from "@/server/soft-delete";

/** saved / remaining / isCompleted are derived from the contributions, so they can never disagree with them. */
const goalColumns = () => ({
  id: g.id, name: g.name, description: g.description, targetAmount: g.targetAmount, targetDate: g.targetDate,
  accountId: g.accountId, color: g.color, iconSlug: g.iconSlug,
  saved: goalSaved,
  remaining: sql<string>`greatest(${g.targetAmount} - ${goalSaved}, 0)`,
  isCompleted: sql<boolean>`${goalSaved} >= ${g.targetAmount}`,
});

export const GET = defineRoute({ name: "finance.goals.list", auth: "household" }, ({ household }) =>
  db.select(goalColumns()).from(g).where(forHousehold(g, household.householdId)).orderBy(asc(g.name)),
);

export const POST = defineRoute(
  { name: "finance.goals.create", auth: "household", body: goalCreate },
  async ({ household, user, body }) => {
    if (body.accountId) await requireAccount(household.householdId, body.accountId, "accountId");
    try {
      const [row] = await db
        .insert(g)
        .values({ ...body, householdId: household.householdId, createdBy: user.id })
        .returning({ id: g.id });
      return created({ id: row!.id });
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictError("A goal with that name already exists");
      throw e;
    }
  },
);
