import { and, isNull } from "drizzle-orm";
import { db } from "@/db";
import { getRecipe } from "@/features/food/server/recipes";
import { lifeBuyItems as b } from "@/features/life/schema";
import { defineRoute } from "@/server/route";
import { forHousehold } from "@/server/soft-delete";
import { idParam } from "@/server/validation";

/**
 * "Send to Buy List": adds the recipe's ingredients to the household buy list as groceries. Ingredients
 * already on the list and not yet checked off (same name, any case) are skipped, so sending twice is safe.
 */
export const POST = defineRoute(
  { name: "food.recipes.sendToBuyList", auth: "household", params: idParam },
  async ({ household, params }) => {
    const recipe = await getRecipe(household.householdId, params.id);
    const open = await db
      .select({ name: b.name })
      .from(b)
      .where(and(forHousehold(b, household.householdId), isNull(b.checkedAt)));
    const have = new Set(open.map((x) => x.name.toLowerCase()));

    const fresh = recipe.ingredients.filter((g) => !have.has(g.name.toLowerCase()));
    if (fresh.length) {
      await db.insert(b).values(
        fresh.map((g) => ({
          householdId: household.householdId, createdBy: household.userId,
          name: g.name, quantity: g.quantity, category: "groceries" as const,
        })),
      );
    }
    return { added: fresh.length, skipped: recipe.ingredients.length - fresh.length };
  },
);
