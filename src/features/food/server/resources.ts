import "server-only";
import { and, asc, desc, eq, gte } from "drizzle-orm";
import { assertOwnedRef, defineCrud } from "@/server/crud";
import { foodLogs as l, foodPlaces as pl } from "../schema";
import { logCreate, logQuery, logUpdate, placeCreate, placeQuery, placeUpdate } from "../validation";

export const logColumns = () => ({
  id: l.id, dishName: l.dishName, placeName: l.placeName, placeId: l.placeId, kind: l.kind,
  eatenOn: l.eatenOn, price: l.price, rating: l.rating, note: l.note, createdAt: l.createdAt,
});

export const logs = defineCrud({
  name: "food.logs",
  label: "Food log entry",
  table: l,
  columns: logColumns,
  create: logCreate,
  update: logUpdate,
  query: logQuery,
  paginate: true,
  filter: (q) => and(q.kind ? eq(l.kind, q.kind) : undefined, q.minRating ? gte(l.rating, q.minRating) : undefined),
  orderBy: () => [desc(l.eatenOn), desc(l.createdAt)],
  check: ({ householdId }, input) => assertOwnedRef(pl, householdId, input.placeId as string | null | undefined, "placeId", "Place"),
});

export const placeColumns = () => ({
  id: pl.id, name: pl.name, cuisine: pl.cuisine, area: pl.area, mustTry: pl.mustTry,
  status: pl.status, visitedAt: pl.visitedAt, createdAt: pl.createdAt,
});

export const places = defineCrud({
  name: "food.places",
  label: "Place",
  table: pl,
  columns: placeColumns,
  create: placeCreate,
  update: placeUpdate,
  query: placeQuery,
  filter: (q) => (q.status ? eq(pl.status, q.status) : undefined),
  orderBy: () => [asc(pl.status), asc(pl.name)],
});

