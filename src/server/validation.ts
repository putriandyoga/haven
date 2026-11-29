// Shared zod building blocks for request bodies and queries (money, ids, dates, paging).
import { z } from "zod";
import { isHexColor, isIconSlug, isMoney, isNonZeroMoney, isPositiveMoney } from "./money-core";

export const money = z.string().refine(isMoney, 'Use a decimal string such as "125000.50" (max 2 decimals)');
export const positiveMoney = z.string().refine(isPositiveMoney, "Must be a decimal string greater than zero");
export const nonNegativeMoney = money.refine((v) => !v.startsWith("-"), "Cannot be negative");
export const nonZeroMoney = z.string().refine(isNonZeroMoney, "Non-zero decimal string; negative means a withdrawal");
export const color = z.string().refine(isHexColor, "Use a hex color such as #4A6B53");
export const iconSlug = z.string().refine(isIconSlug, "Use lowercase letters, digits and dashes");
export const isoDate = z.iso.datetime({ offset: true }).transform((s) => new Date(s));
/** Calendar date, "2026-11-29". Sent by the client so "today" is decided in the user's time zone. */
export const dateOnly = z.iso.date();
export const id = z.uuid();
export const idParam = z.object({ id });
/** An https URL (rendered in <img> / <a> for other household members). */
export const httpsUrl = z.url({ protocol: /^https$/ }).max(2048);

/** Partial object that must contain at least one field (PATCH bodies). */
export const nonEmpty = <T extends z.ZodRawShape>(shape: T) =>
  z.object(shape).partial().refine((v) => Object.keys(v).length > 0, "Send at least one field");

export const pageQuery = {
  page: z.coerce.number().int().min(1).default(1),
  size: z.coerce.number().int().min(1).max(100).default(20),
};
