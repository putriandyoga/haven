import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { foodRecipeIngredients as ing, foodRecipes as r } from "@/features/food/schema";
import { getRecipe } from "@/features/food/server/recipes";
import { recipeUpdate } from "@/features/food/validation";
import { defineRoute, noContent } from "@/server/route";
import { forHousehold, softDeleteValues } from "@/server/soft-delete";
import { idParam } from "@/server/validation";

export const GET = defineRoute({ name: "food.recipes.get", auth: "household", params: idParam }, ({ household, params }) =>
  getRecipe(household.householdId, params.id),
);

/** If `ingredients` is sent it REPLACES the list (delete + insert in one atomic batch). */
export const PATCH = defineRoute(
  { name: "food.recipes.update", auth: "household", params: idParam, body: recipeUpdate },
  async ({ household, params, body }) => {
    await getRecipe(household.householdId, params.id); // 404 for foreign or deleted ids before any write
    const { ingredients, ...fields } = body;
    const ops = [
      db.update(r).set({ ...fields, updatedAt: new Date() }).where(and(forHousehold(r, household.householdId), eq(r.id, params.id))),
      ...(ingredients
        ? [
            db.delete(ing).where(eq(ing.recipeId, params.id)),
            ...(ingredients.length
              ? [db.insert(ing).values(ingredients.map((g, i) => ({ recipeId: params.id, position: i, name: g.name, quantity: g.quantity ?? null })))]
              : []),
          ]
        : []),
    ];
    await db.batch(ops as never);
    return getRecipe(household.householdId, params.id);
  },
);

export const DELETE = defineRoute({ name: "food.recipes.delete", auth: "household", params: idParam }, async ({ household, params }) => {
  await getRecipe(household.householdId, params.id);
  await db.update(r).set(softDeleteValues(household)).where(and(forHousehold(r, household.householdId), eq(r.id, params.id)));
  return noContent();
});
