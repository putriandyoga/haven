import { z } from "zod";
import { asc } from "drizzle-orm";
import { db } from "@/db";
import { financeCategories as c } from "@/features/finance/schema";
import { requireCategory } from "@/features/finance/server/queries";
import { categoryCreate } from "@/features/finance/validation";
import { ConflictError, ValidationError } from "@/server/errors";
import { isUniqueViolation } from "@/server/db-errors";
import { created, defineRoute } from "@/server/route";
import { forHousehold } from "@/server/soft-delete";
import { and, eq } from "drizzle-orm";

const cols = { id: c.id, name: c.name, type: c.type, parentId: c.parentId, color: c.color, iconSlug: c.iconSlug };

export const GET = defineRoute(
  { name: "finance.categories.list", auth: "household", query: z.object({ type: z.enum(["income", "expense"]).optional() }) },
  ({ household, query }) =>
    db
      .select(cols)
      .from(c)
      .where(and(forHousehold(c, household.householdId), query.type ? eq(c.type, query.type) : undefined))
      .orderBy(asc(c.type), asc(c.name)),
);

export const POST = defineRoute(
  { name: "finance.categories.create", auth: "household", body: categoryCreate },
  async ({ household, user, body }) => {
    if (body.parentId) {
      const parent = await requireCategory(household.householdId, body.parentId, "parentId");
      if (parent.parentId) throw new ValidationError("Invalid reference", { parentId: ["Categories can be nested one level only"] });
      if (parent.type !== body.type) throw new ValidationError("Invalid reference", { parentId: ["Parent has a different type"] });
    }
    try {
      const [row] = await db
        .insert(c)
        .values({ ...body, householdId: household.householdId, createdBy: user.id })
        .returning(cols);
      return created(row);
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictError("A category with that name already exists");
      throw e;
    }
  },
);
