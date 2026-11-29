import { asc } from "drizzle-orm";
import { db } from "@/db";
import { foodRecipeIngredients as ing, foodRecipes as r } from "@/features/food/schema";
import { getRecipe, recipeColumns } from "@/features/food/server/recipes";
import { recipeCreate } from "@/features/food/validation";
import { created, defineRoute } from "@/server/route";
import { forHousehold } from "@/server/soft-delete";

export const GET = defineRoute({ name: "food.recipes.list", auth: "household" }, ({ household }) =>
  db.select(recipeColumns()).from(r).where(forHousehold(r, household.householdId)).orderBy(asc(r.name)).limit(500),
);

/** Creates the recipe and its ingredients in one atomic batch. */
export const POST = defineRoute(
  { name: "food.recipes.create", auth: "household", body: recipeCreate },
  async ({ household, body }) => {
    const id = crypto.randomUUID();
    const ops = [
      db.insert(r).values({
        id, householdId: household.householdId, createdBy: household.userId, name: body.name,
        prepMinutes: body.prepMinutes ?? null, difficulty: body.difficulty, instructions: body.instructions ?? null,
      }),
      ...(body.ingredients.length
        ? [db.insert(ing).values(body.ingredients.map((g, i) => ({ recipeId: id, position: i, name: g.name, quantity: g.quantity ?? null })))]
        : []),
    ];
    await db.batch(ops as never); // db.batch wants a non-empty tuple type; ops always has the recipe insert
    return created(await getRecipe(household.householdId, id));
  },
);
