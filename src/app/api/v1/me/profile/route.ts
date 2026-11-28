import { z } from "zod";
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { ensureProfile } from "@/server/households";
import { defineRoute } from "@/server/route";
import { eq } from "drizzle-orm";

const toDto = (p: typeof profiles.$inferSelect) => ({
  id: p.id,
  displayName: p.displayName,
  avatarUrl: p.avatarUrl,
  updatedAt: p.updatedAt,
});

export const GET = defineRoute({ name: "me.profile.get" }, async ({ user }) => toDto(await ensureProfile(user)));

const patch = z
  .object({
    displayName: z.string().trim().min(1).max(120),
    // https only: the URL is rendered in <img> for other household members.
    avatarUrl: z.url({ protocol: /^https$/ }).max(2048).nullable(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Send at least one field");

export const PATCH = defineRoute({ name: "me.profile.update", body: patch }, async ({ user, body }) => {
  await ensureProfile(user);
  const [row] = await db.update(profiles).set(body).where(eq(profiles.id, user.id)).returning();
  return toDto(row!);
});
