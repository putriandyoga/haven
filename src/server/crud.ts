import "server-only";
import { and, count, eq, type SQL } from "drizzle-orm";
import type { AnyPgColumn, PgTable, SelectedFields } from "drizzle-orm/pg-core";
import { z } from "zod";
import { db } from "@/db";
import { ConflictError, NotFoundError, ValidationError } from "./errors";
import { isUniqueViolation } from "./db-errors";
import { created, defineRoute, noContent, paginated } from "./route";
import { forHousehold, softDeleteValues } from "./soft-delete";

export type CrudTable = PgTable & {
  id: AnyPgColumn;
  householdId: AnyPgColumn;
  deletedAt: AnyPgColumn;
  deletedBy: AnyPgColumn;
};

type Row = Record<string, unknown>;

export interface CrudConfig<
  T extends CrudTable,
  C extends z.ZodType,
  U extends z.ZodType,
  Q extends z.ZodType | undefined,
> {
  /** Stable name, e.g. "beauty.products": rate-limit bucket and log label. */
  name: string;
  /** Singular label used in error messages, e.g. "Product". */
  label: string;
  table: T;
  /** What the API returns. A function so SQL-derived columns are built lazily. Never include deletedBy. */
  columns: () => SelectedFields;
  create: C;
  update: U;
  /** List filters. With `paginate` it must also contain page and size (see pageQuery). */
  query?: Q;
  filter?: (q: NonNullable<Q> extends z.ZodType ? z.infer<NonNullable<Q>> : never) => SQL | undefined;
  orderBy: () => (SQL | AnyPgColumn)[];
  paginate?: boolean;
  /** Message for a unique-index violation (duplicate name). */
  conflictMessage?: string;
  /** Cross-row checks (references belong to this household, ...). Runs on create and update with the input. */
  check?: (ctx: { householdId: string; userId: string }, input: Row) => Promise<void>;
  /** Throw ConflictError here to refuse deleting a row that other rows still depend on. */
  canDelete?: (ctx: { householdId: string; userId: string }, id: string) => Promise<void>;
  /** Maps the validated input to table values (derived fields such as done -> completedAt). */
  toRow?: (input: Row, ctx: { userId: string }) => Row;
}

/**
 * Standard REST resource for a household-owned, soft-deletable table:
 *   collection: GET (list) + POST     item: GET + PATCH + DELETE (soft)
 * Everything goes through defineRoute (auth, CSRF, rate limit, validation, envelope) and every query is
 * scoped by forHousehold, so an id from another household is a 404. Resources with real business rules
 * beyond this (actions, multi-table writes) write their routes by hand next to it.
 */
export function defineCrud<
  T extends CrudTable,
  C extends z.ZodType,
  U extends z.ZodType,
  Q extends z.ZodType | undefined = undefined,
>(cfg: CrudConfig<T, C, U, Q>) {
  const table: CrudTable = cfg.table; // widened on purpose: Drizzle's conditional types do not resolve on a generic T
  const idParam = z.object({ id: z.uuid() });
  const sizeOf = (q: unknown) => q as { page: number; size: number };

  const one = async (householdId: string, id: string): Promise<Row> => {
    const [row] = await db
      .select(cfg.columns())
      .from(table)
      .where(and(forHousehold(table, householdId), eq(table.id, id)))
      .limit(1);
    if (!row) throw new NotFoundError(`${cfg.label} not found`);
    return row as Row;
  };

  const write = async <R,>(fn: () => Promise<R>): Promise<R> => {
    try {
      return await fn();
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictError(cfg.conflictMessage ?? `${cfg.label} already exists`);
      throw e;
    }
  };

  const collection = {
    GET: defineRoute(
      { name: `${cfg.name}.list`, auth: "household", query: cfg.query as Q },
      async ({ household, query }) => {
        const q = query as never;
        const where = and(forHousehold(table, household.householdId), cfg.filter ? cfg.filter(q) : undefined);
        const order = cfg.orderBy();
        if (cfg.paginate) {
          const { page, size } = sizeOf(query);
          const [total] = await db.select({ n: count() }).from(table).where(where);
          const items = await db
            .select(cfg.columns())
            .from(table)
            .where(where)
            .orderBy(...order)
            .limit(size)
            .offset((page - 1) * size);
          return paginated(items, total?.n ?? 0, page, size);
        }
        // Not paginated: a hard cap protects the server, lists this small are meant to be read whole.
        return db.select(cfg.columns()).from(table).where(where).orderBy(...order).limit(500);
      },
    ),

    POST: defineRoute(
      { name: `${cfg.name}.create`, auth: "household", body: cfg.create },
      async ({ household, body }) => {
        const input = body as Row;
        const ctx = { householdId: household.householdId, userId: household.userId };
        await cfg.check?.(ctx, input);
        const values = cfg.toRow ? cfg.toRow(input, ctx) : input;
        const [row] = await write(() =>
          db
            .insert(table)
            .values({ ...values, householdId: ctx.householdId, createdBy: ctx.userId } as never)
            .returning({ id: table.id }),
        );
        return created(await one(ctx.householdId, (row as { id: string }).id));
      },
    ),
  };

  const item = {
    GET: defineRoute({ name: `${cfg.name}.get`, auth: "household", params: idParam }, ({ household, params }) =>
      one(household.householdId, params.id),
    ),

    PATCH: defineRoute(
      { name: `${cfg.name}.update`, auth: "household", params: idParam, body: cfg.update },
      async ({ household, params, body }) => {
        await one(household.householdId, params.id);
        const input = body as Row;
        const ctx = { householdId: household.householdId, userId: household.userId };
        await cfg.check?.(ctx, input);
        const values = cfg.toRow ? cfg.toRow(input, ctx) : input;
        await write(() =>
          db
            .update(table)
            .set(values as never)
            .where(and(forHousehold(table, ctx.householdId), eq(table.id, params.id))),
        );
        return one(ctx.householdId, params.id);
      },
    ),

    DELETE: defineRoute({ name: `${cfg.name}.delete`, auth: "household", params: idParam }, async ({ household, params }) => {
      await one(household.householdId, params.id);
      await cfg.canDelete?.({ householdId: household.householdId, userId: household.userId }, params.id);
      await db
        .update(table)
        .set(softDeleteValues(household) as never)
        .where(and(forHousehold(table, household.householdId), eq(table.id, params.id)));
      return noContent();
    }),
  };

  return { collection, item };
}

/** A foreign key proves a row exists, not that it belongs to THIS household. Use in `check`. */
export async function assertOwnedRef(
  table: CrudTable,
  householdId: string,
  id: string | null | undefined,
  field: string,
  label: string,
): Promise<void> {
  if (!id) return;
  const [row] = await db
    .select({ id: table.id })
    .from(table)
    .where(and(forHousehold(table, householdId), eq(table.id, id)))
    .limit(1);
  if (!row) throw new ValidationError("Invalid reference", { [field]: [`${label} not found in this household`] });
}
