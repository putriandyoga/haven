import { aliasedTable, count, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { financeAccounts as a, financeTransfers as tr } from "@/features/finance/schema";
import { requireAccount } from "@/features/finance/server/queries";
import { transferCreate, transferQuery } from "@/features/finance/validation";
import { ValidationError } from "@/server/errors";
import { created, defineRoute, paginated } from "@/server/route";
import { forHousehold } from "@/server/soft-delete";

const to = aliasedTable(a, "to_account");

export const GET = defineRoute(
  { name: "finance.transfers.list", auth: "household", query: transferQuery },
  async ({ household, query }) => {
    const where = forHousehold(tr, household.householdId);
    const [totalRow] = await db.select({ n: count() }).from(tr).where(where);
    const items = await db
      .select({
        id: tr.id, amount: tr.amount, description: tr.description, occurredAt: tr.occurredAt,
        fromAccountId: tr.fromAccountId, fromAccountName: a.name, toAccountId: tr.toAccountId, toAccountName: to.name,
      })
      .from(tr)
      .innerJoin(a, eq(a.id, tr.fromAccountId))
      .innerJoin(to, eq(to.id, tr.toAccountId))
      .where(where)
      .orderBy(desc(tr.occurredAt), desc(tr.id))
      .limit(query.size)
      .offset((query.page - 1) * query.size);
    return paginated(items, totalRow?.n ?? 0, query.page, query.size);
  },
);

export const POST = defineRoute(
  { name: "finance.transfers.create", auth: "household", body: transferCreate },
  async ({ household, user, body }) => {
    if (body.fromAccountId === body.toAccountId) {
      throw new ValidationError("Invalid transfer", { toAccountId: ["Choose two different accounts"] });
    }
    const from = await requireAccount(household.householdId, body.fromAccountId, "fromAccountId");
    const dest = await requireAccount(household.householdId, body.toAccountId, "toAccountId");
    if (from.isArchived || dest.isArchived) throw new ValidationError("Invalid transfer", { fromAccountId: ["An account is archived"] });
    if (from.currency !== dest.currency) {
      throw new ValidationError("Invalid transfer", { toAccountId: [`Accounts use different currencies (${from.currency} and ${dest.currency})`] });
    }
    const [row] = await db
      .insert(tr)
      .values({ ...body, householdId: household.householdId, createdBy: user.id })
      .returning({ id: tr.id });
    return created({ id: row!.id });
  },
);
