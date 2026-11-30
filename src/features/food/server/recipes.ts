import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { NotFoundError } from "@/server/errors";
import { forHousehold } from "@/server/soft-delete";
import { foodRecipeIngredients as ing, foodRecipes as r } from "../schema";

export const recipeColumns = () => ({
  id: r.id, name: r.name, prepMinutes: r.prepMinutes, difficulty: r.difficulty, instructions: r.instructions,
  ingredientCount: sql<number>`(select count(*)::int from ${ing} where ${ing.recipeId} = ${r.id})`,
  createdAt: r.createdAt,
});

/** A recipe with its ordered ingredients. The recipe lookup is household scoped, so foreign ids are a 404. */
export async function getRecipe(householdId: string, id: string) {
  const [recipe] = await db.select(recipeColumns()).from(r).where(and(forHousehold(r, householdId), eq(r.id, id))).limit(1);
  if (!recipe) throw new NotFoundError("Recipe not found");
  const ingredients = await db
    .select({ id: ing.id, name: ing.name, quantity: ing.quantity })
    .from(ing)
    .where(eq(ing.recipeId, id))
    .orderBy(asc(ing.position));
  return { ...recipe, ingredients };
}
