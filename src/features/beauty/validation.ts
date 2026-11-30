import { z } from "zod";
import { dateOnly, id, nonEmpty, nonNegativeMoney } from "@/server/validation";

export const category = z.enum(["cleanser", "toner", "serum", "moisturizer", "sunscreen", "makeup", "haircare", "bodycare", "fragrance", "tools", "other"]);
const brand = z.string().trim().min(1).max(80);
const name = z.string().trim().min(1).max(120);
const note = z.string().trim().max(1000);
const percent = z.number().int().min(0).max(100);
const pao = z.number().int().min(1).max(60);

export const storeCreate = z.object({
  name: z.string().trim().min(1).max(80),
  kind: z.enum(["official_online", "beauty_retailer", "local_drugstore", "marketplace", "other"]).default("other"),
  platform: z.string().trim().max(120).nullable().optional(),
  note: note.nullable().optional(),
});
export const storeUpdate = nonEmpty({
  name: z.string().trim().min(1).max(80),
  kind: z.enum(["official_online", "beauty_retailer", "local_drugstore", "marketplace", "other"]),
  platform: z.string().trim().max(120).nullable(),
  note: note.nullable(),
});

export const productCreate = z.object({
  brand, name, category,
  remainingPercent: percent.default(100),
  isBackup: z.boolean().default(false),
  openedOn: dateOnly.nullable().optional(),
  paoMonths: pao.nullable().optional(),
  price: nonNegativeMoney.nullable().optional(),
  storeId: id.nullable().optional(),
  note: note.nullable().optional(),
});
export const productUpdate = nonEmpty({
  brand, name, category, remainingPercent: percent, isBackup: z.boolean(),
  openedOn: dateOnly.nullable(), paoMonths: pao.nullable(), price: nonNegativeMoney.nullable(),
  storeId: id.nullable(), note: note.nullable(),
});
export const productQuery = z.object({
  category: category.optional(),
  status: z.enum(["in_use", "low_stock", "backup_ready"]).optional(),
});

export const wishlistCreate = z.object({
  brand, name, category,
  priority: z.enum(["restock_soon", "high", "want"]).default("want"),
  estimatedPrice: nonNegativeMoney.nullable().optional(),
  storeId: id.nullable().optional(),
  note: note.nullable().optional(),
});
export const wishlistUpdate = nonEmpty({
  brand, name, category,
  priority: z.enum(["restock_soon", "high", "want"]),
  estimatedPrice: nonNegativeMoney.nullable(), storeId: id.nullable(), note: note.nullable(),
});

/** `on` is the client's local calendar date; without it the database's (UTC) date is used. */
export const useBody = z.object({ percent: z.number().int().min(1).max(100).default(15), on: dateOnly.optional() });
export const refillBody = z.object({ on: dateOnly.optional() });
export const moveToShelfBody = z.object({ isBackup: z.boolean().default(true), paoMonths: pao.nullable().optional() });
