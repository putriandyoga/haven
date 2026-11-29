import { and, asc, eq, gte, isNull, lt, sum } from "drizzle-orm";
import { db } from "@/db";
import { financeAccounts as a, financeTransactions as t } from "@/features/finance/schema";
import { accountBalance } from "@/features/finance/server/queries";
import { rangeQuery } from "@/features/finance/validation";
import { defineRoute } from "@/server/route";
import { forHousehold } from "@/server/soft-delete";

/**
 * Totals per currency (amounts in different currencies are never added together).
 *  - balance: all non-archived accounts, right now
 *  - income / expense: completed transactions in [from, to)
 * Pocket budgets for the same range: GET /finance/pockets?from&to
 */
export const GET = defineRoute(
  { name: "finance.summary", auth: "household", query: rangeQuery },
  async ({ household, query }) => {
    const hid = household.householdId;

    const perAccount = db
      .select({ currency: a.currency, balance: accountBalance.as("balance") })
      .from(a)
      .where(and(forHousehold(a, hid), eq(a.isArchived, false)))
      .as("per_account");
    const balances = await db
      .select({ currency: perAccount.currency, total: sum(perAccount.balance) })
      .from(perAccount)
      .groupBy(perAccount.currency)
      .orderBy(asc(perAccount.currency));

    const flows = await db
      .select({ currency: a.currency, type: t.type, total: sum(t.amount) })
      .from(t)
      .innerJoin(a, eq(a.id, t.accountId))
      .where(
        and(
          eq(t.householdId, hid),
          isNull(t.deletedAt),
          eq(t.status, "completed"),
          gte(t.occurredAt, query.from),
          lt(t.occurredAt, query.to),
        ),
      )
      .groupBy(a.currency, t.type);

    const byCurrency = new Map<string, { currency: string; balance: string; income: string; expense: string }>();
    const row = (currency: string) => {
      let r = byCurrency.get(currency);
      if (!r) byCurrency.set(currency, (r = { currency, balance: "0", income: "0", expense: "0" }));
      return r;
    };
    for (const b of balances) row(b.currency).balance = b.total ?? "0";
    for (const f of flows) {
      const key: "income" | "expense" = f.type;
      row(f.currency)[key] = f.total ?? "0";
    }
    return { from: query.from, to: query.to, currencies: [...byCurrency.values()] };
  },
);
