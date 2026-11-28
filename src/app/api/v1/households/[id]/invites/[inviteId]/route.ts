import { z } from "zod";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { householdInvites } from "@/db/schema";
import { NotFoundError } from "@/server/errors";
import { defineRoute, noContent } from "@/server/route";
import { requireMembership } from "@/server/tenancy";

/** Revokes a pending invite (admin+). Already accepted invites cannot be revoked. */
export const DELETE = defineRoute(
  { name: "households.invites.revoke", params: z.object({ id: z.uuid(), inviteId: z.uuid() }) },
  async ({ user, params }) => {
    await requireMembership(user.id, params.id, "admin");
    const rows = await db
      .update(householdInvites)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(householdInvites.id, params.inviteId),
          eq(householdInvites.householdId, params.id), // scoped: an invite id from another household is a 404
          isNull(householdInvites.acceptedAt),
          isNull(householdInvites.revokedAt),
        ),
      )
      .returning({ id: householdInvites.id });
    if (!rows.length) throw new NotFoundError("Invite not found or no longer pending");
    return noContent();
  },
);
