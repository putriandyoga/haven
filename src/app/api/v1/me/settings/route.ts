import { z } from "zod";
import { db } from "@/db";
import { userSettings } from "@/db/schema";
import { ensureSettings } from "@/server/households";
import { defineRoute } from "@/server/route";
import { eq } from "drizzle-orm";

const toDto = (s: typeof userSettings.$inferSelect) => ({
  theme: s.theme,
  language: s.language,
  dateFormat: s.dateFormat,
  notificationsEnabled: s.notificationsEnabled,
});

export const GET = defineRoute({ name: "me.settings.get" }, async ({ user }) => toDto(await ensureSettings(user.id)));

const patch = z
  .object({
    theme: z.enum(["system", "light", "dark"]),
    language: z.enum(["en", "id"]),
    dateFormat: z.string().regex(/^[dMyY\/\-. ]{1,30}$/).nullable(),
    notificationsEnabled: z.boolean(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Send at least one field");

export const PATCH = defineRoute({ name: "me.settings.update", body: patch }, async ({ user, body }) => {
  await ensureSettings(user.id);
  const [row] = await db.update(userSettings).set(body).where(eq(userSettings.userId, user.id)).returning();
  return toDto(row!);
});
