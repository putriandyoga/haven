import { z } from "zod";
import { isHexColor, isIconSlug, isMoney, isNonZeroMoney, isPositiveMoney } from "./money-core";

export const money = z.string().refine(isMoney, 'Use a decimal string such as "125000.50" (max 2 decimals)');
export const positiveMoney = z.string().refine(isPositiveMoney, "Must be a decimal string greater than zero");
export const color = z.string().refine(isHexColor, "Use a hex color such as #4A6B53");
export const iconSlug = z.string().refine(isIconSlug, "Use lowercase letters, digits and dashes");
export const isoDate = z.iso.datetime({ offset: true }).transform((s) => new Date(s));
export const id = z.uuid();
export const idParam = z.object({ id });
export const nonEmpty = <T extends z.ZodRawShape>(shape: T) =>
  z.object(shape).partial().refine((v) => Object.keys(v).length > 0, "Send at least one field");

export const pageQuery = {
  page: z.coerce.number().int().min(1).default(1),
  size: z.coerce.number().int().min(1).max(100).default(20),
};

export const accountCreate = z.object({
  name: z.string().trim().min(1).max(80),
  type: z.enum(["cash", "bank", "ewallet", "credit_card", "investment"]),
  openingBalance: money.default("0"),
  currency: z.string().regex(/^[A-Z]{3}$/).default("IDR"),
  color: color.nullable().optional(),
  iconSlug: iconSlug.nullable().optional(),
});
export const accountUpdate = nonEmpty({
  name: z.string().trim().min(1).max(80),
  type: z.enum(["cash", "bank", "ewallet", "credit_card", "investment"]),
  openingBalance: money,
  color: color.nullable(),
  iconSlug: iconSlug.nullable(),
  isArchived: z.boolean(),
}); // currency is fixed once created: changing it would silently reinterpret every amount

export const pocketCreate = z.object({
  name: z.string().trim().min(1).max(80),
  monthlyBudget: money.refine((v) => !v.startsWith("-"), "Budget cannot be negative").nullable().optional(),
  color: color.nullable().optional(),
  iconSlug: iconSlug.nullable().optional(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
});
export const pocketUpdate = nonEmpty({
  name: z.string().trim().min(1).max(80),
  monthlyBudget: money.refine((v) => !v.startsWith("-"), "Budget cannot be negative").nullable(),
  color: color.nullable(),
  iconSlug: iconSlug.nullable(),
  sortOrder: z.number().int().min(0).max(10_000),
});

export const categoryCreate = z.object({
  name: z.string().trim().min(1).max(80),
  type: z.enum(["income", "expense"]),
  parentId: id.nullable().optional(),
  color: color.nullable().optional(),
  iconSlug: iconSlug.nullable().optional(),
});
export const categoryUpdate = nonEmpty({
  name: z.string().trim().min(1).max(80),
  parentId: id.nullable(),
  color: color.nullable(),
  iconSlug: iconSlug.nullable(),
}); // type is fixed once created: existing transactions were validated against it

export const transactionCreate = z.object({
  accountId: id,
  pocketId: id.nullable().optional(),
  categoryId: id,
  type: z.enum(["income", "expense"]),
  amount: positiveMoney,
  status: z.enum(["pending", "completed", "cancelled"]).default("completed"),
  description: z.string().trim().max(500).nullable().optional(),
  occurredAt: isoDate.optional(),
});
export const transactionUpdate = nonEmpty({
  accountId: id,
  pocketId: id.nullable(),
  categoryId: id,
  type: z.enum(["income", "expense"]),
  amount: positiveMoney,
  status: z.enum(["pending", "completed", "cancelled"]),
  description: z.string().trim().max(500).nullable(),
  occurredAt: isoDate,
});
export const transactionQuery = z.object({
  ...pageQuery,
  accountId: id.optional(),
  pocketId: id.optional(),
  categoryId: id.optional(),
  type: z.enum(["income", "expense"]).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
});

export const transferCreate = z.object({
  fromAccountId: id,
  toAccountId: id,
  amount: positiveMoney,
  description: z.string().trim().max(500).nullable().optional(),
  occurredAt: isoDate.optional(),
});
export const transferQuery = z.object({ ...pageQuery });

export const rangeQuery = z
  .object({ from: isoDate, to: isoDate })
  .refine((v) => v.from < v.to, { message: "`from` must be before `to`", path: ["from"] });

export const goalCreate = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500).nullable().optional(),
  targetAmount: positiveMoney,
  targetDate: z.iso.date().nullable().optional(),
  accountId: id.nullable().optional(),
  color: color.nullable().optional(),
  iconSlug: iconSlug.nullable().optional(),
});
export const goalUpdate = nonEmpty({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500).nullable(),
  targetAmount: positiveMoney,
  targetDate: z.iso.date().nullable(),
  accountId: id.nullable(),
  color: color.nullable(),
  iconSlug: iconSlug.nullable(),
});
export const contributionCreate = z.object({
  amount: z.string().refine(isNonZeroMoney, "Non-zero decimal string; negative means a withdrawal"),
  note: z.string().trim().max(300).nullable().optional(),
  contributedAt: isoDate.optional(),
});
export const contributionParams = z.object({ id, contributionId: id });
