import { sql } from "drizzle-orm";
import { check, date, index, integer, pgEnum, pgTable, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core";
import { baseColumns, money } from "../../db/columns";
import { householdOwned } from "../../db/schema";

export const foodPlaceStatus = pgEnum("food_place_status", ["want_to_visit", "visited"]);
export const foodLogKind = pgEnum("food_log_kind", ["meal", "drink", "dessert", "snack", "home_cooked"]);
export const foodDifficulty = pgEnum("food_difficulty", ["easy", "medium", "hard"]);

/** Restaurants and cafes: the "want to visit" bucket list, and the ones already visited. */
export const foodPlaces = pgTable(
  "food_places",
  {
    ...baseColumns(),
    ...householdOwned(),
    name: varchar("name", { length: 120 }).notNull(),
    cuisine: varchar("cuisine", { length: 60 }),
    area: varchar("area", { length: 80 }),
    mustTry: text("must_try"),
    status: foodPlaceStatus("status").default("want_to_visit").notNull(),
    visitedAt: timestamp("visited_at", { withTimezone: true }),
  },
  (t) => [index("food_places_household_status_idx").on(t.householdId, t.status)],
);

/** The culinary journal. */
export const foodLogs = pgTable(
  "food_logs",
  {
    ...baseColumns(),
    ...householdOwned(),
    dishName: varchar("dish_name", { length: 160 }).notNull(),
    placeName: varchar("place_name", { length: 120 }),
    placeId: uuid("place_id").references(() => foodPlaces.id),
    kind: foodLogKind("kind").default("meal").notNull(),
    eatenOn: date("eaten_on").notNull(),
    price: money("price"),
    rating: integer("rating"),
    note: text("note"),
  },
  (t) => [
    index("food_logs_household_date_idx").on(t.householdId, t.eatenOn),
    check("food_logs_rating_range", sql`${t.rating} IS NULL OR ${t.rating} BETWEEN 1 AND 5`),
    check("food_logs_price_nonneg", sql`${t.price} IS NULL OR ${t.price} >= 0`),
  ],
);

export const foodRecipes = pgTable(
  "food_recipes",
  {
    ...baseColumns(),
    ...householdOwned(),
    name: varchar("name", { length: 120 }).notNull(),
    prepMinutes: integer("prep_minutes"),
    difficulty: foodDifficulty("difficulty").default("easy").notNull(),
    instructions: text("instructions"),
  },
  (t) => [index("food_recipes_household_idx").on(t.householdId)],
);

/** Child rows of a recipe: no soft delete of their own, they follow the recipe (cascade on purge). */
export const foodRecipeIngredients = pgTable(
  "food_recipe_ingredients",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    recipeId: uuid("recipe_id")
      .notNull()
      .references(() => foodRecipes.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    quantity: varchar("quantity", { length: 60 }),
  },
  (t) => [index("food_recipe_ingredients_recipe_idx").on(t.recipeId)],
);
