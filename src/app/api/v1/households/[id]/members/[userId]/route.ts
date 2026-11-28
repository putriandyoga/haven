import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { householdMembers } from "@/db/schema";
import { countOwners, getMember } from "@/server/households";
import { defineRoute, noContent } from "@/server/route";
import { requireMembership } from "@/server/tenancy";
import { assertCanChangeRole, assertCanRemoveMember } from "@/server/tenancy-core";

const params = z.object({ id: z.uuid(), userId: z.string().min(1).max(200) });

/** Change a member's role. Owner only; the last owner cannot be demoted. */
export const PATCH = defineRoute(
  { name: "households.members.setRole", params, body: z.object({ role: z.enum(["owner", "admin", "member"]) }) },
  async ({ user, params, body }) => {
    const ctx = await requireMembership(user.id, params.id, "owner");
    const target = await getMember(params.id, params.userId);
    assertCanChangeRole({
      actorRole: ctx.role,
      targetRole: target.role,
      newRole: body.role,
      ownerCount: await countOwners(params.id),
    });
    await db
      .update(householdMembers)
      .set({ role: body.role })
      .where(and(eq(householdMembers.householdId, params.id), eq(householdMembers.userId, params.userId)));
    return { userId: params.userId, role: body.role };
  },
);

/** Remove a member, or leave the household when userId is yourself. */
export const DELETE = defineRoute({ name: "households.members.remove", params }, async ({ user, params }) => {
  const ctx = await requireMembership(user.id, params.id);
  const target = await getMember(params.id, params.userId);
  assertCanRemoveMember({
    actorId: user.id,
    actorRole: ctx.role,
    targetId: params.userId,
    targetRole: target.role,
    ownerCount: await countOwners(params.id),
  });
  await db
    .delete(householdMembers)
    .where(and(eq(householdMembers.householdId, params.id), eq(householdMembers.userId, params.userId)));
  return noContent();
});
