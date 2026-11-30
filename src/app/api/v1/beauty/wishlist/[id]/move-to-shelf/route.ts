import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { beautyProducts as p, beautyWishlist as w } from "@/features/beauty/schema";
import { productColumns } from "@/features/beauty/server/resources";
import { moveToShelfBody } from "@/features/beauty/validation";
import { NotFoundError } from "@/server/errors";
import { created, defineRoute } from "@/server/route";
import { forHousehold, restoreValues, softDeleteValues } from "@/server/soft-delete";
import { idParam } from "@/server/validation";

/**
 * Bought it: moves a wish onto the shelf (default: an unopened backup). The wish is CLAIMED first with one
 * atomic UPDATE ... RETURNING, so a double tap cannot create two products. If creating the product then
 * fails, the wish is restored.
 */
export const POST = defineRoute(
  { name: "beauty.wishlist.moveToShelf", auth: "household", params: idParam, body: moveToShelfBody },
  async ({ household, params, body }) => {
    const [wish] = await db
      .update(w)
      .set(softDeleteValues(household))
      .where(and(forHousehold(w, household.householdId), eq(w.id, params.id)))
      .returning();
    if (!wish) throw new NotFoundError("Wishlist item not found");

    const productId = crypto.randomUUID();
    try {
      await db.insert(p).values({
        id: productId, householdId: household.householdId, createdBy: household.userId,
        brand: wish.brand, name: wish.name, category: wish.category, price: wish.estimatedPrice,
        storeId: wish.storeId, note: wish.note, isBackup: body.isBackup, paoMonths: body.paoMonths ?? null,
      });
    } catch (e) {
      await db.update(w).set(restoreValues()).where(eq(w.id, wish.id));
      throw e;
    }
    const [out] = await db.select(productColumns()).from(p).where(eq(p.id, productId));
    return created(out);
  },
);
