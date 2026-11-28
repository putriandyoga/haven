import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { financeCategories as c } from "@/features/finance/schema";
import { assertCategoryUnused, requireCategory } from "@/features/finance/server/queries";
import { categoryUpdate, idParam } from "@/features/finance/validation";
import { ConflictError, ValidationError } from "@/server/errors";
import { isUniqueViolation } from "@/server/db-errors";
import { defineRoute, noContent } from "@/server/route";
import { forHousehold, softDeleteValues } from "@/server/soft-delete";

const dto = (r: typeof c.$inferSelect) => ({ id: r.id, name: r.name, type: r.type, parentId: r.parentId, color: r.color, iconSlug: r.iconSlug });

export const GET = defineRoute({ name: "finance.categories.get", auth: "household", params: idParam }, async ({ household, params }) =>
  dto(await requireCategory(household.householdId, params.id)),
);

export const PATCH = defineRoute(
  { name: "finance.categories.update", auth: "household", params: idParam, body: categoryUpdate },
  async ({ household, params, body }) => {
    const current = await requireCategory(household.householdId, params.id);
    if (body.parentId) {
      if (body.parentId === params.id) throw new ValidationError("Invalid reference", { parentId: ["A category cannot be its own parent"] });
      const parent = await requireCategory(household.householdId, body.parentId, "parentId");
      if (parent.parentId) throw new ValidationError("Invalid reference", { parentId: ["Categories can be nested one level only"] });
      if (parent.type !== current.type) throw new ValidationError("Invalid reference", { parentId: ["Parent has a different type"] });
      const [child] = await db.select({ id: c.id }).from(c).where(and(forHousehold(c, household.householdId), eq(c.parentId, params.id))).limit(1);
      if (child) throw new ValidationError("Invalid reference", { parentId: ["This category has sub-categories, so it cannot become one"] });
    }
    try {
      const [row] = await db
        .update(c)
        .set(body)
        .where(and(forHousehold(c, household.householdId), eq(c.id, params.id)))
        .returning();
      return dto(row!);
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictError("A category with that name already exists");
      throw e;
    }
  },
);

export const DELETE = defineRoute(
  { name: "finance.categories.delete", auth: "household", params: idParam },
  async ({ household, user, params }) => {
    await requireCategory(household.householdId, params.id);
    await assertCategoryUnused(household.householdId, params.id);
    await db.update(c).set(softDeleteValues(user)).where(and(forHousehold(c, household.householdId), eq(c.id, params.id)));
    return noContent();
  },
);
