import { z } from "zod";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/db";
import { householdInvites, householdMembers } from "@/db/schema";
import { NotFoundError } from "@/server/errors";
import { getActiveHousehold } from "@/server/households";
import { hashInviteToken } from "@/server/invite-core";
import { defineRoute } from "@/server/route";

/**
 * Joins the household the token belongs to. The claim is one atomic UPDATE (single use, even under
 * a race), then the membership insert. One uniform 404 for unknown / expired / revoked / used tokens
 * so the endpoint cannot be used to probe which tokens exist.
 * Known limit: the neon-http driver has no interactive transactions, so if the insert fails after the
 * claim the invite is spent; the inviter simply creates a new one.
 */
export const POST = defineRoute(
  {
    name: "invitations.accept",
    body: z.object({ token: z.string().min(20).max(200) }),
    rateLimit: { limit: 10, windowSeconds: 3600 }, // brute-forcing 256-bit tokens is hopeless; this limits noise
  },
  async ({ user, body }) => {
    const claimed = await db
      .update(householdInvites)
      .set({ acceptedAt: new Date(), acceptedBy: user.id })
      .where(
        and(
          eq(householdInvites.inviteTokenHash, hashInviteToken(body.token)),
          isNull(householdInvites.acceptedAt),
          isNull(householdInvites.revokedAt),
          gt(householdInvites.expiresAt, new Date()),
        ),
      )
      .returning({ householdId: householdInvites.householdId, role: householdInvites.role });
    const invite = claimed[0];
    if (!invite) throw new NotFoundError("This invitation is invalid or has expired");

    const household = await getActiveHousehold(invite.householdId); // 404 if the household was deleted meanwhile
    // Already a member (e.g. owner opened their own link): keep the existing, possibly higher, role.
    await db
      .insert(householdMembers)
      .values({ householdId: invite.householdId, userId: user.id, role: invite.role })
      .onConflictDoNothing();
    return { householdId: household.id, name: household.name };
  },
);
