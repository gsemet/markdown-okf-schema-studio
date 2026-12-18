import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { parse } from "yaml";

const ROOT = process.cwd();

interface ConfigScope {
  readonly title?: string;
  readonly description?: string;
  readonly apart?: boolean;
}

/** The scopes of `requirements/config.yml`, in file order: the one place the site reads their title, description and "apart" from. */
function configScopes(): Array<[string, ConfigScope]> {
  const config = parse(fs.readFileSync(path.join(ROOT, "requirements/config.yml"), "utf8")) as { scopes: Record<string, ConfigScope> };
  return Object.entries(config.scopes);
}

function guidelineScopes(): string[] {
  const text = fs.readFileSync(path.join(ROOT, "requirements/guidelines/project.guidelines.md"), "utf8");
  const table = /^## Scopes\r?\n([\s\S]*?)^## /mu.exec(text)?.[1] ?? "";
  return [...table.matchAll(/^\| `([a-z-]+)` \|/gmu)].map((match) => match[1] ?? "");
}

test("config.yml and the guideline table name the same 13 scopes", () => {
  const ids = configScopes().map(([id]) => id);
  assert.equal(ids.length, 13);
  assert.deepEqual([...guidelineScopes()].sort(), [...ids].sort());
});

test("only delivery is shown apart from the product areas", () => {
  assert.deepEqual(configScopes().filter(([, scope]) => scope.apart === true).map(([id]) => id), ["delivery"]);
});

test("every scope has a title and a description sentence", () => {
  for (const [id, scope] of configScopes()) {
    assert.ok((scope.title ?? "").length > 0, `${id} title`);
    assert.ok((scope.description ?? "").endsWith("."), `${id} description`);
  }
});
