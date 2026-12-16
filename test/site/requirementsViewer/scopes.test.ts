import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { SCOPES } from "./scopes";

const ROOT = process.cwd();

function configScopes(): string[] {
  const text = fs.readFileSync(path.join(ROOT, "requirements/config.yml"), "utf8");
  const block = /^scopes:\r?\n([\s\S]*)$/mu.exec(text)?.[1] ?? "";
  return [...block.matchAll(/^ {2}([a-z-]+):\s*$/gmu)].map((match) => match[1] ?? "");
}

function guidelineScopes(): string[] {
  const text = fs.readFileSync(path.join(ROOT, "requirements/guidelines/project.guidelines.md"), "utf8");
  const table = /^## Scopes\r?\n([\s\S]*?)^## /mu.exec(text)?.[1] ?? "";
  return [...table.matchAll(/^\| `([a-z-]+)` \|/gmu)].map((match) => match[1] ?? "");
}

test("the site scope map, config.yml and the guideline table name the same 13 scopes", () => {
  const ids = SCOPES.map((scope) => scope.id);
  assert.equal(ids.length, 13);
  assert.deepEqual([...configScopes()].sort(), [...ids].sort());
  assert.deepEqual([...guidelineScopes()].sort(), [...ids].sort());
});

test("only delivery is shown apart from the product areas", () => {
  assert.deepEqual(SCOPES.filter((scope) => scope.apart).map((scope) => scope.id), ["delivery"]);
});

test("every scope has a title and a holds sentence", () => {
  for (const scope of SCOPES) assert.ok(scope.title.length > 0 && scope.holds.endsWith("."), scope.id);
});
