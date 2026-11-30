// Guards for conventions that, if forgotten, only fail at build time or silently in production.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

test("API route files export only HTTP handlers (Next rejects anything else at build time)", () => {
  const bad: string[] = [];
  for (const f of walk("src/app/api").filter((p) => p.endsWith("route.ts"))) {
    for (const line of readFileSync(f, "utf8").split("\n").filter((l) => l.startsWith("export "))) {
      if (!/^export const (?:\{[^}]*\}|(?:GET|POST|PUT|PATCH|DELETE)\b)/.test(line)) bad.push(`${f}: ${line}`);
    }
  }
  assert.deepEqual(bad, []);
});

test("every soft-deletable feature table is registered for purge", () => {
  const purge = readFileSync("src/server/purge.ts", "utf8");
  const missing: string[] = [];
  for (const dir of readdirSync("src/features")) {
    let src = "";
    try {
      src = readFileSync(join("src/features", dir, "schema.ts"), "utf8");
    } catch {
      continue;
    }
    for (const m of src.matchAll(/export const (\w+) = pgTable\(\s*"[^"]+",\s*\{\s*\.\.\.baseColumns\(\)/g)) {
      if (!new RegExp(`table: ${m[1]}\\b`).test(purge)) missing.push(`${dir}/${m[1]}`);
    }
  }
  assert.deepEqual(missing, []);
});

test("schema files imported by drizzle-kit do not use the @/ alias", () => {
  const offenders = ["src/db/schema.ts", "src/db/columns.ts", ...readdirSync("src/features").map((d) => join("src/features", d, "schema.ts"))].filter((f) => {
    try {
      return /from "@\//.test(readFileSync(f, "utf8"));
    } catch {
      return false;
    }
  });
  assert.deepEqual(offenders, []);
});
