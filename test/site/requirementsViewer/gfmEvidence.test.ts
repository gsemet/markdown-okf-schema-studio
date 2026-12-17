/**
 * The requirements site says what the GFM spec examples established: the `gfm` area is "checked against
 * representative examples of the GFM spec, known deviations listed", never "presumed conformant", and
 * its page links to the list. The list is `test/core/render/gfm-spec-examples/deviations.json`, run by
 * `test/core/render/gfmSpecExamples.test.ts`.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import { fixtureReport } from "./fixture";
import { homePage } from "./home";
import { parseRequirementsReport } from "./model";
import { GFM_DEVIATIONS_FILE, areaPage } from "./pages";
import { SCOPES } from "./scopes";
import { blobUrl } from "./urls";

const ROOT = process.cwd();
const SENTENCE = "checked against representative examples of the GFM spec, known deviations listed.";

function load() {
  const model = parseRequirementsReport(fixtureReport(), "abc123");
  assert.ok(model);
  return model;
}

test("the gfm scope sentence says checked against the spec examples, not presumed conformant", () => {
  const gfm = SCOPES.find((scope) => scope.id === "gfm");
  assert.ok(gfm);
  assert.ok(gfm.holds.endsWith(SENTENCE), gfm.holds);
  for (const scope of SCOPES) assert.ok(!/presumed conformant/u.test(scope.holds), scope.id);
  const guidelines = fs.readFileSync(path.join(ROOT, "requirements/guidelines/project.guidelines.md"), "utf8");
  assert.ok(!/presumed conformant/u.test(guidelines));
  assert.ok(guidelines.includes("checked against representative examples of the GFM spec 0.29-gfm, known deviations listed"));
  assert.ok(guidelines.includes("test/core/render/gfm-spec-examples/deviations.json"));
});

test("the gfm area page links to the deviation list at the commit of the model, and no other page does", () => {
  const model = load();
  const gfm = model.areas.find((area) => area.id === "gfm");
  const myst = model.areas.find((area) => area.id === "myst");
  assert.ok(gfm && myst);
  const link = `href="${blobUrl(model, GFM_DEVIATIONS_FILE)}"`;
  assert.ok(link.includes("/blob/abc123/test/core/render/gfm-spec-examples/deviations.json"), link);
  assert.ok(areaPage(model, gfm).body.includes(link));
  assert.ok(!areaPage(model, myst).body.includes("deviations.json"));
});

test("the home page shows the gfm sentence as plain text, without the link", () => {
  const body = homePage(load(), "/nonexistent-root").body;
  assert.ok(!body.includes("deviations.json"));
  assert.ok(!/presumed conformant/u.test(body));
});

test("the linked deviation list exists, next to the examples it lists", () => {
  assert.ok(fs.existsSync(path.join(ROOT, GFM_DEVIATIONS_FILE)));
  assert.ok(fs.existsSync(path.join(ROOT, path.dirname(GFM_DEVIATIONS_FILE), "examples.json")));
});
