import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { defineCrud, assertOwnedRef } from "@/server/crud";
import { ConflictError } from "@/server/errors";
import { forHousehold } from "@/server/soft-delete";
import { beautyProducts as p, beautyStores as s, beautyWishlist as w } from "../schema";
import { productCreate, productQuery, productUpdate, storeCreate, storeUpdate, wishlistCreate, wishlistUpdate } from "../validation";

/** in_use / low_stock (25% or less) / backup_ready (unopened spare): derived, so it can never go stale. */
export const productStatus = sql<"in_use" | "low_stock" | "backup_ready">`case
  when ${p.isBackup} then 'backup_ready' when ${p.remainingPercent} <= 25 then 'low_stock' else 'in_use' end`;

export const productColumns = () => ({
  id: p.id, brand: p.brand, name: p.name, category: p.category, remainingPercent: p.remainingPercent,
  isBackup: p.isBackup, status: productStatus, openedOn: p.openedOn, paoMonths: p.paoMonths,
  /** Expiry date from opened date + PAO; null until the product is opened. */
  paoExpiresOn: sql<string | null>`(${p.openedOn} + make_interval(months => ${p.paoMonths}))::date`,
  price: p.price, storeId: p.storeId, note: p.note, createdAt: p.createdAt,
});

const storeRef = (householdId: string, v: unknown) =>
  assertOwnedRef(s, householdId, v as string | null | undefined, "storeId", "Store");

export const products = defineCrud({
  name: "beauty.products",
  label: "Product",
  table: p,
  columns: productColumns,
  create: productCreate,
  update: productUpdate,
  query: productQuery,
  filter: (q) => and(q.category ? eq(p.category, q.category) : undefined, q.status ? sql`${productStatus} = ${q.status}` : undefined),
  orderBy: () => [asc(p.category), asc(p.brand), asc(p.name)],
  check: ({ householdId }, input) => storeRef(householdId, input.storeId),
});

export const wishlist = defineCrud({
  name: "beauty.wishlist",
  label: "Wishlist item",
  table: w,
  columns: () => ({
    id: w.id, brand: w.brand, name: w.name, category: w.category, priority: w.priority,
    estimatedPrice: w.estimatedPrice, storeId: w.storeId, note: w.note, createdAt: w.createdAt,
  }),
  create: wishlistCreate,
  update: wishlistUpdate,
  // restock_soon first, then high, then want
  orderBy: () => [sql`array_position(array['restock_soon','high','want'], ${w.priority}::text)`, asc(w.brand), asc(w.name)],
  check: ({ householdId }, input) => storeRef(householdId, input.storeId),
});

export const stores = defineCrud({
  name: "beauty.stores",
  label: "Store",
  table: s,
  columns: () => ({
    id: s.id, name: s.name, kind: s.kind, platform: s.platform, note: s.note,
    productCount: sql<number>`(select count(*)::int from ${p} where ${p.storeId} = ${s.id} and ${p.deletedAt} is null)`,
    wishlistCount: sql<number>`(select count(*)::int from ${w} where ${w.storeId} = ${s.id} and ${w.deletedAt} is null)`,
  }),
  create: storeCreate,
  update: storeUpdate,
  orderBy: () => [asc(s.name)],
  conflictMessage: "A store with that name already exists",
  canDelete: async ({ householdId }, id) => {
    const [prod] = await db.select({ x: p.id }).from(p).where(and(forHousehold(p, householdId), eq(p.storeId, id))).limit(1);
    const [wish] = await db.select({ x: w.id }).from(w).where(and(forHousehold(w, householdId), eq(w.storeId, id))).limit(1);
    if (prod || wish) throw new ConflictError("This store is linked to products or wishlist items. Unlink them first.");
  },
});

