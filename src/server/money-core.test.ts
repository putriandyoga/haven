import test from "node:test";
import assert from "node:assert/strict";
import { isHexColor, isIconSlug, isMoney, isNonZeroMoney, isPositiveMoney, toCents } from "./money-core.ts";

test("money strings: exact decimals only, no floats, no exponent, bounded size", () => {
  for (const ok of ["0", "12", "125000.5", "125000.50", "-40.00", "9999999999999.99"]) assert.ok(isMoney(ok), ok);
  for (const bad of ["", "1e3", "1.234", "1,000", " 5", "abc", ".5", "5.", "10000000000000.00", 5, null]) assert.ok(!isMoney(bad), String(bad));
});

test("positive money rejects zero and negatives", () => {
  assert.ok(isPositiveMoney("0.01") && isPositiveMoney("250000"));
  for (const bad of ["0", "0.00", "-1", "-0.50"]) assert.ok(!isPositiveMoney(bad), bad);
});

test("color and icon slug formats", () => {
  assert.ok(isHexColor("#4A6B53") && !isHexColor("4A6B53") && !isHexColor("#fff"));
  assert.ok(isIconSlug("fork-knife") && !isIconSlug("Fork Knife") && !isIconSlug(""));
});

test("non-zero money allows withdrawals but not zero", () => {
  assert.ok(isNonZeroMoney("50000") && isNonZeroMoney("-25000.50"));
  assert.ok(!isNonZeroMoney("0") && !isNonZeroMoney("-0.00") && !isNonZeroMoney("1e3"));
});

test("toCents is exact (no float drift)", () => {
  assert.equal(toCents("0.10") + toCents("0.20"), toCents("0.30"));
  assert.equal(toCents("12.5"), BigInt(1250));
  assert.equal(toCents("-25000.50"), BigInt(-2500050));
  assert.equal(toCents("9999999999999.99"), BigInt("999999999999999"));
});
