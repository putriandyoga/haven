import { z } from "zod";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { households } from "@/db/schema";
import { NotFoundError } from "@/server/errors";
import { getActiveHousehold } from "@/server/households";
import { defineRoute, noContent } from "@/server/route";
import { requireMembership } from "@/server/tenancy";
import { softDeleteValues } from "@/server/soft-delete";

const params = z.object({ id: z.uuid() });

export const GET = defineRoute({ name: "households.get", params }, async ({ user, params }) => {
  const ctx = await requireMembership(user.id, params.id);
  const h = await getActiveHousehold(params.id);
  return { id: h.id, name: h.name, createdAt: h.createdAt, role: ctx.role };
});

export const PATCH = defineRoute(
  { name: "households.rename", params, body: z.object({ name: z.string().trim().min(1).max(80) }) },
  async ({ user, params, body }) => {
    await requireMembership(user.id, params.id, "admin");
    const [row] = await db
      .update(households)
      .set({ name: body.name })
      .where(and(eq(households.id, params.id), isNull(households.deletedAt)))
      .returning();
    if (!row) throw new NotFoundError("Household not found");
    return { id: row.id, name: row.name };
  },
);

/** Soft delete (owner only). Its data is removed for good by the owner-only purge-deleted endpoint. */
export const DELETE = defineRoute({ name: "households.delete", params }, async ({ user, params }) => {
  await requireMembership(user.id, params.id, "owner");
  const rows = await db
    .update(households)
    .set(softDeleteValues({ userId: user.id }))
    .where(and(eq(households.id, params.id), isNull(households.deletedAt)))
    .returning({ id: households.id });
  if (!rows.length) throw new NotFoundError("Household not found");
  return noContent();
});
