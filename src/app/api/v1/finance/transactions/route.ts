import { and, desc, eq, gte, lt, count } from "drizzle-orm";
import { db } from "@/db";
import { financeAccounts as a, financeCategories as c, financePockets as p, financeTransactions as t } from "@/features/finance/schema";
import { validateTransactionRefs } from "@/features/finance/server/queries";
import { transactionCreate, transactionQuery } from "@/features/finance/validation";
import { created, defineRoute, paginated } from "@/server/route";
import { forHousehold } from "@/server/soft-delete";

export const txColumns = {
  id: t.id, type: t.type, status: t.status, amount: t.amount, description: t.description, occurredAt: t.occurredAt,
  accountId: t.accountId, accountName: a.name, categoryId: t.categoryId, categoryName: c.name,
  pocketId: t.pocketId, pocketName: p.name, createdBy: t.createdBy,
};

export const GET = defineRoute(
  { name: "finance.transactions.list", auth: "household", query: transactionQuery },
  async ({ household, query }) => {
    const where = and(
      forHousehold(t, household.householdId),
      query.accountId ? eq(t.accountId, query.accountId) : undefined,
      query.pocketId ? eq(t.pocketId, query.pocketId) : undefined,
      query.categoryId ? eq(t.categoryId, query.categoryId) : undefined,
      query.type ? eq(t.type, query.type) : undefined,
      query.from ? gte(t.occurredAt, query.from) : undefined,
      query.to ? lt(t.occurredAt, query.to) : undefined,
    );
    const [totalRow] = await db.select({ n: count() }).from(t).where(where);
    const items = await db
      .select(txColumns)
      .from(t)
      .innerJoin(a, eq(a.id, t.accountId))
      .innerJoin(c, eq(c.id, t.categoryId))
      .leftJoin(p, eq(p.id, t.pocketId))
      .where(where)
      .orderBy(desc(t.occurredAt), desc(t.id)) // id tie-break keeps pages stable
      .limit(query.size)
      .offset((query.page - 1) * query.size);
    return paginated(items, totalRow?.n ?? 0, query.page, query.size);
  },
);

export const POST = defineRoute(
  { name: "finance.transactions.create", auth: "household", body: transactionCreate },
  async ({ household, user, body }) => {
    await validateTransactionRefs(household.householdId, body);
    const [row] = await db
      .insert(t)
      .values({ ...body, householdId: household.householdId, createdBy: user.id })
      .returning({ id: t.id });
    return created({ id: row!.id });
  },
);
