import test from "node:test";
import assert from "node:assert/strict";
import { isHexColor, isIconSlug, isMoney, isPositiveMoney } from "./money-core.ts";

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
