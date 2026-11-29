import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { financeAccounts as a } from "@/features/finance/schema";
import { accountBalance, assertAccountUnused, requireAccount } from "@/features/finance/server/queries";
import { accountUpdate, idParam } from "@/features/finance/validation";
import { ConflictError, NotFoundError } from "@/server/errors";
import { isUniqueViolation } from "@/server/db-errors";
import { defineRoute, noContent } from "@/server/route";
import { forHousehold, softDeleteValues } from "@/server/soft-delete";

const cols = {
  id: a.id, name: a.name, type: a.type, currency: a.currency, openingBalance: a.openingBalance,
  color: a.color, iconSlug: a.iconSlug, isArchived: a.isArchived, balance: accountBalance,
};
const one = async (householdId: string, id: string) => {
  const [row] = await db.select(cols).from(a).where(and(forHousehold(a, householdId), eq(a.id, id))).limit(1);
  if (!row) throw new NotFoundError("Account not found");
  return row;
};

export const GET = defineRoute({ name: "finance.accounts.get", auth: "household", params: idParam }, ({ household, params }) =>
  one(household.householdId, params.id),
);

export const PATCH = defineRoute(
  { name: "finance.accounts.update", auth: "household", params: idParam, body: accountUpdate },
  async ({ household, params, body }) => {
    await requireAccount(household.householdId, params.id);
    try {
      await db.update(a).set(body).where(and(forHousehold(a, household.householdId), eq(a.id, params.id)));
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictError("An account with that name already exists");
      throw e;
    }
    return one(household.householdId, params.id);
  },
);

export const DELETE = defineRoute(
  { name: "finance.accounts.delete", auth: "household", params: idParam },
  async ({ household, user, params }) => {
    await requireAccount(household.householdId, params.id);
    await assertAccountUnused(household.householdId, params.id);
    await db.update(a).set(softDeleteValues(user)).where(and(forHousehold(a, household.householdId), eq(a.id, params.id)));
    return noContent();
  },
);
