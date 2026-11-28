import test from "node:test";
import assert from "node:assert/strict";
import { generateInviteToken, hashInviteToken, inviteExpiry, inviteState } from "./invite-core.ts";

test("tokens are unique, url safe, and hashed deterministically without being recoverable", () => {
  const a = generateInviteToken();
  const b = generateInviteToken();
  assert.notEqual(a, b);
  assert.match(a, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(hashInviteToken(a), hashInviteToken(a));
  assert.notEqual(hashInviteToken(a), a);
  assert.match(hashInviteToken(a), /^[0-9a-f]{64}$/);
});

test("invite state precedence: accepted > revoked > expired > pending", () => {
  const now = new Date("2026-11-28T00:00:00Z");
  const future = inviteExpiry(now);
  const past = new Date(now.getTime() - 1000);
  assert.equal(inviteState({ acceptedAt: null, revokedAt: null, expiresAt: future }, now), "pending");
  assert.equal(inviteState({ acceptedAt: null, revokedAt: null, expiresAt: now }, now), "expired");
  assert.equal(inviteState({ acceptedAt: null, revokedAt: past, expiresAt: future }, now), "revoked");
  assert.equal(inviteState({ acceptedAt: past, revokedAt: past, expiresAt: past }, now), "accepted");
  assert.equal(future.getTime() - now.getTime(), 7 * 86_400_000);
});
