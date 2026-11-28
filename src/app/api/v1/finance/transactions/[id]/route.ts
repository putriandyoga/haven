import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { financeAccounts as a, financeCategories as c, financePockets as p, financeTransactions as t } from "@/features/finance/schema";
import { validateTransactionRefs } from "@/features/finance/server/queries";
import { idParam, transactionUpdate } from "@/features/finance/validation";
import { NotFoundError } from "@/server/errors";
import { defineRoute, noContent } from "@/server/route";
import { forHousehold, softDeleteValues } from "@/server/soft-delete";

const cols = {
  id: t.id, type: t.type, status: t.status, amount: t.amount, description: t.description, occurredAt: t.occurredAt,
  accountId: t.accountId, accountName: a.name, categoryId: t.categoryId, categoryName: c.name,
  pocketId: t.pocketId, pocketName: p.name, createdBy: t.createdBy,
};
const one = async (householdId: string, id: string) => {
  const [row] = await db
    .select(cols)
    .from(t)
    .innerJoin(a, eq(a.id, t.accountId))
    .innerJoin(c, eq(c.id, t.categoryId))
    .leftJoin(p, eq(p.id, t.pocketId))
    .where(and(forHousehold(t, householdId), eq(t.id, id)))
    .limit(1);
  if (!row) throw new NotFoundError("Transaction not found");
  return row;
};

export const GET = defineRoute({ name: "finance.transactions.get", auth: "household", params: idParam }, ({ household, params }) =>
  one(household.householdId, params.id),
);

export const PATCH = defineRoute(
  { name: "finance.transactions.update", auth: "household", params: idParam, body: transactionUpdate },
  async ({ household, params, body }) => {
    const current = await one(household.householdId, params.id);
    // Validate the MERGED result: changing only `type` must still match the existing category, etc.
    await validateTransactionRefs(household.householdId, {
      accountId: body.accountId ?? current.accountId,
      pocketId: body.pocketId === undefined ? current.pocketId : body.pocketId,
      categoryId: body.categoryId ?? current.categoryId,
      type: body.type ?? current.type,
    });
    await db.update(t).set(body).where(and(forHousehold(t, household.householdId), eq(t.id, params.id)));
    return one(household.householdId, params.id);
  },
);

export const DELETE = defineRoute(
  { name: "finance.transactions.delete", auth: "household", params: idParam },
  async ({ household, user, params }) => {
    await one(household.householdId, params.id);
    await db.update(t).set(softDeleteValues(user)).where(and(forHousehold(t, household.householdId), eq(t.id, params.id)));
    return noContent();
  },
);
