import { z } from "zod";
import { dateOnly, httpsUrl, iconSlug, isoDate, nonEmpty, nonNegativeMoney, pageQuery } from "@/server/validation";

const text = (n: number) => z.string().trim().max(n);
const buyCategory = z.enum(["groceries", "household", "restock", "other"]);
const eventCategory = z.enum(["money", "bills", "date", "health", "home", "family", "other"]);
const tone = z.enum(["sage", "gold", "rain", "clay"]);

/** assignedTo: a household member's user id, or null for "both of us". */
export const taskCreate = z.object({
  title: z.string().trim().min(1).max(200),
  note: text(2000).nullable().optional(),
  assignedTo: z.string().min(1).max(200).nullable().optional(),
  dueOn: dateOnly.nullable().optional(),
  done: z.boolean().optional(),
});
export const taskUpdate = nonEmpty({
  title: z.string().trim().min(1).max(200), note: text(2000).nullable(),
  assignedTo: z.string().min(1).max(200).nullable(), dueOn: dateOnly.nullable(), done: z.boolean(),
});
export const taskQuery = z.object({
  done: z.enum(["true", "false"]).optional(),
  assignedTo: z.string().min(1).max(200).optional(),
});

export const buyCreate = z.object({
  name: z.string().trim().min(1).max(120),
  category: buyCategory.default("groceries"),
  quantity: text(40).nullable().optional(),
  estimatedPrice: nonNegativeMoney.nullable().optional(),
  checked: z.boolean().optional(),
});
export const buyUpdate = nonEmpty({
  name: z.string().trim().min(1).max(120), category: buyCategory, quantity: text(40).nullable(),
  estimatedPrice: nonNegativeMoney.nullable(), checked: z.boolean(),
});
export const buyQuery = z.object({ category: buyCategory.optional(), checked: z.enum(["true", "false"]).optional() });

const endAfterStart = (v: { startsAt?: Date; endsAt?: Date | null }) => !v.startsAt || !v.endsAt || v.endsAt >= v.startsAt;
export const eventCreate = z
  .object({
    title: z.string().trim().min(1).max(200),
    startsAt: isoDate,
    endsAt: isoDate.nullable().optional(),
    isAllDay: z.boolean().default(false),
    category: eventCategory.default("other"),
    location: text(160).nullable().optional(),
    note: text(2000).nullable().optional(),
  })
  .refine(endAfterStart, { message: "endsAt must not be before startsAt", path: ["endsAt"] });
export const eventUpdate = nonEmpty({
  title: z.string().trim().min(1).max(200), startsAt: isoDate, endsAt: isoDate.nullable(), isAllDay: z.boolean(),
  category: eventCategory, location: text(160).nullable(), note: text(2000).nullable(),
}); // the database CHECK also guards endsAt >= startsAt when only one of them is changed
export const eventQuery = z.object({ from: isoDate.optional(), to: isoDate.optional(), category: eventCategory.optional() });

export const noteCreate = z.object({
  title: z.string().trim().min(1).max(160),
  body: z.string().trim().min(1).max(20_000),
  tone: tone.default("sage"),
  iconSlug: iconSlug.nullable().optional(),
  isPinned: z.boolean().default(false),
});
export const noteUpdate = nonEmpty({
  title: z.string().trim().min(1).max(160), body: z.string().trim().min(1).max(20_000), tone,
  iconSlug: iconSlug.nullable(), isPinned: z.boolean(),
});

export const memoryCreate = z.object({
  title: z.string().trim().min(1).max(160),
  caption: text(5000).nullable().optional(),
  occurredOn: dateOnly,
  locationName: text(160).nullable().optional(),
  coverUrl: httpsUrl.nullable().optional(),
});
export const memoryUpdate = nonEmpty({
  title: z.string().trim().min(1).max(160), caption: text(5000).nullable(), occurredOn: dateOnly,
  locationName: text(160).nullable(), coverUrl: httpsUrl.nullable(),
});
export const memoryQuery = z.object({ ...pageQuery });
