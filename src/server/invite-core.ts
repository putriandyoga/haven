// Pure invite-token helpers (Node built-ins only): unit-testable without a database.
import { createHash, randomBytes } from "node:crypto";

export const INVITE_TTL_DAYS = 7;

/** 256 bits of randomness, URL safe. Shown to the inviter exactly once; only its hash is stored. */
export const generateInviteToken = (): string => randomBytes(32).toString("base64url");

export const hashInviteToken = (token: string): string => createHash("sha256").update(token).digest("hex");

export const inviteExpiry = (now: Date, days = INVITE_TTL_DAYS): Date => new Date(now.getTime() + days * 86_400_000);

export type InviteState = "pending" | "accepted" | "revoked" | "expired";

export function inviteState(
  i: { acceptedAt: Date | null; revokedAt: Date | null; expiresAt: Date },
  now: Date,
): InviteState {
  if (i.acceptedAt) return "accepted";
  if (i.revokedAt) return "revoked";
  if (i.expiresAt.getTime() <= now.getTime()) return "expired";
  return "pending";
}
