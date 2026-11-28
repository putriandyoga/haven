import { z } from "zod";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { householdInvites } from "@/db/schema";
import { generateInviteToken, hashInviteToken, inviteExpiry, inviteState } from "@/server/invite-core";
import { created, defineRoute } from "@/server/route";
import { requireMembership } from "@/server/tenancy";

const params = z.object({ id: z.uuid() });

/** Invites for this household (admin+). Token hashes are never returned. */
export const GET = defineRoute({ name: "households.invites.list", params }, async ({ user, params }) => {
  await requireMembership(user.id, params.id, "admin");
  const rows = await db
    .select()
    .from(householdInvites)
    .where(eq(householdInvites.householdId, params.id))
    .orderBy(desc(householdInvites.createdAt))
    .limit(100);
  const now = new Date();
  return rows.map((i) => ({
    id: i.id,
    role: i.role,
    state: inviteState(i, now),
    expiresAt: i.expiresAt,
    createdAt: i.createdAt,
    invitedBy: i.invitedBy,
  }));
});

/**
 * Creates a single-use invite (admin+). The raw token is in this response ONLY; share it as
 * <app-url>/invite/<token>. Only its SHA-256 hash is stored, so it cannot be shown again.
 */
export const POST = defineRoute(
  {
    name: "households.invites.create",
    params,
    body: z.object({ role: z.enum(["admin", "member"]).default("member") }),
    rateLimit: { limit: 20, windowSeconds: 3600 },
  },
  async ({ user, params, body }) => {
    await requireMembership(user.id, params.id, "admin");
    const token = generateInviteToken();
    const expiresAt = inviteExpiry(new Date());
    const [row] = await db
      .insert(householdInvites)
      .values({
        householdId: params.id,
        inviteTokenHash: hashInviteToken(token),
        role: body.role,
        invitedBy: user.id,
        expiresAt,
      })
      .returning({ id: householdInvites.id });
    return created({ id: row!.id, token, role: body.role, expiresAt });
  },
);
