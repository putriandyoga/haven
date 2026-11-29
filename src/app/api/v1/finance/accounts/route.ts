import { asc, eq, and } from "drizzle-orm";
import { db } from "@/db";
import { financeAccounts as a } from "@/features/finance/schema";
import { accountBalance } from "@/features/finance/server/queries";
import { accountCreate } from "@/features/finance/validation";
import { ConflictError } from "@/server/errors";
import { isUniqueViolation } from "@/server/db-errors";
import { created, defineRoute } from "@/server/route";
import { forHousehold } from "@/server/soft-delete";

const cols = {
  id: a.id, name: a.name, type: a.type, currency: a.currency, openingBalance: a.openingBalance,
  color: a.color, iconSlug: a.iconSlug, isArchived: a.isArchived, balance: accountBalance,
};

export const GET = defineRoute({ name: "finance.accounts.list", auth: "household" }, ({ household }) =>
  db.select(cols).from(a).where(forHousehold(a, household.householdId)).orderBy(asc(a.name)),
);

export const POST = defineRoute(
  { name: "finance.accounts.create", auth: "household", body: accountCreate },
  async ({ household, user, body }) => {
    try {
      const [row] = await db
        .insert(a)
        .values({ ...body, householdId: household.householdId, createdBy: user.id })
        .returning({ id: a.id });
      const [out] = await db.select(cols).from(a).where(and(forHousehold(a, household.householdId), eq(a.id, row!.id)));
      return created(out);
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictError("An account with that name already exists");
      throw e;
    }
  },
);
