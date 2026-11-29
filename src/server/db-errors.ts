// Postgres error classification. Drivers/ORMs wrap errors, so walk the cause chain.
function hasCode(error: unknown, code: string): boolean {
  let e: unknown = error;
  for (let depth = 0; e && typeof e === "object" && depth < 5; depth++) {
    if ((e as { code?: unknown }).code === code) return true;
    e = (e as { cause?: unknown }).cause;
  }
  return false;
}
/** unique_violation: e.g. a duplicate name caught by a partial unique index (race-proof, unlike a pre-check). */
export const isUniqueViolation = (e: unknown) => hasCode(e, "23505");
export const isCheckViolation = (e: unknown) => hasCode(e, "23514");
