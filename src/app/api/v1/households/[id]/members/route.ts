import { z } from "zod";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { householdMembers, profiles } from "@/db/schema";
import { defineRoute } from "@/server/route";
import { requireMembership } from "@/server/tenancy";

export const GET = defineRoute(
  { name: "households.members.list", params: z.object({ id: z.uuid() }) },
  async ({ user, params }) => {
    await requireMembership(user.id, params.id);
    const rows = await db
      .select({
        userId: householdMembers.userId,
        role: householdMembers.role,
        joinedAt: householdMembers.joinedAt,
        displayName: profiles.displayName,
        avatarUrl: profiles.avatarUrl,
      })
      .from(householdMembers)
      .leftJoin(profiles, eq(profiles.id, householdMembers.userId))
      .where(eq(householdMembers.householdId, params.id))
      .orderBy(asc(householdMembers.joinedAt));
    return rows;
  },
);
