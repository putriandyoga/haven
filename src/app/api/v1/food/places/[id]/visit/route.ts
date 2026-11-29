import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { foodLogs as l, foodPlaces as pl } from "@/features/food/schema";
import { logColumns } from "@/features/food/server/resources";
import { visitBody } from "@/features/food/validation";
import { ConflictError, NotFoundError } from "@/server/errors";
import { created, defineRoute } from "@/server/route";
import { forHousehold } from "@/server/soft-delete";
import { idParam } from "@/server/validation";

/**
 * "Mark Visited": flips the place to visited and writes the food-log entry. The flip is one guarded atomic
 * UPDATE (only from want_to_visit), so tapping twice cannot log the visit twice; if the log insert fails the
 * place is put back.
 */
export const POST = defineRoute(
  { name: "food.places.visit", auth: "household", params: idParam, body: visitBody },
  async ({ household, params, body }) => {
    const [place] = await db
      .update(pl)
      .set({ status: "visited", visitedAt: new Date() })
      .where(and(forHousehold(pl, household.householdId), eq(pl.id, params.id), eq(pl.status, "want_to_visit")))
      .returning();
    if (!place) {
      const [exists] = await db.select({ s: pl.status }).from(pl).where(and(forHousehold(pl, household.householdId), eq(pl.id, params.id))).limit(1);
      if (!exists) throw new NotFoundError("Place not found");
      throw new ConflictError("This place is already marked as visited");
    }
    const logId = crypto.randomUUID();
    try {
      await db.insert(l).values({
        id: logId, householdId: household.householdId, createdBy: household.userId,
        dishName: body.dishName ?? place.mustTry?.split(/,| and /)[0]?.trim().slice(0, 160) ?? place.name,
        placeName: place.name, placeId: place.id, eatenOn: body.eatenOn,
        price: body.price ?? null, rating: body.rating ?? null, note: body.note ?? null,
      });
    } catch (e) {
      await db.update(pl).set({ status: "want_to_visit", visitedAt: null }).where(eq(pl.id, place.id));
      throw e;
    }
    const [out] = await db.select(logColumns()).from(l).where(eq(l.id, logId));
    return created(out);
  },
);
