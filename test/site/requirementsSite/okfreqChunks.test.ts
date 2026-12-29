import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { after, before, type TestContext } from "node:test";

import { pageDocument } from "./frame";
import { readBody, readManifest } from "./manifest";
import {
  acceptsMarker,
  chunkBody,
  implementsMarker,
  recipeArguments,
  runOkfreq,
  testsMarker,
  writeScratchBundle,
  type OkfreqRun,
  type ScratchBundle,
  type ScratchPath,
} from "./scratchBundle";

/**
 * The okfreq step of the requirements site: okfreq runs on scratch requirements bundles written in the temp folder, with the arguments of the
 * `requirements-chunks` recipe of the justfile, and the tests read the chunks it writes (the home, the pages of a use case and of a behaviour)
 * or its refusal. okfreq draws the use case diagrams in the Chromium of Python Playwright (`just dev` installs it; it is not the Chromium of the
 * browser tests of the site). Every case is skipped, with a message naming what is missing, when okfreq cannot draw a diagram on a first scratch
 * bundle, unless STUDIO_REQUIRE_CHROMIUM=1, where they fail.
 */

const FLOW = "```mermaid\nflowchart LR\n    R[Reader] --> P[Page]\n```";
const BROKEN_FLOW = "```mermaid\nflowchart LR\n    H --> A[[[Area page\n```";

const reading = (title: string, steps: ScratchPath["steps"], states: ScratchPath["states"]): ScratchPath => ({ title, states, steps });

/** One use case with a diagram and two paths that share their last two states and a step, one use case with a single path, one without paths but with a behaviour; every behaviour exempt. */
const BARE: ScratchBundle = {
  mode: "linked-swrs-and-validation-test",
  useCases: [
    {
      n: "001",
      diagramSection: FLOW,
      paths: [
        reading("Open and read", [["001", "opens"], ["002", "reads"]], ["The reader opens a page", "The reader reads", "The reader leaves"]),
        reading("Search and read", [["003", "searches"], ["002", "reads"]], ["The reader searches", "The reader reads", "The reader leaves"]),
      ],
    },
    { n: "002", paths: [reading("Alone", [["004", "goes"]], ["The reader starts", "The reader ends"])] },
    { n: "003" },
  ],
  behaviours: [
    { n: "001", parent: "001", exempt: true, scenarios: [{ id: "S1" }, { id: "S2", kind: "table" }, { id: "S3", kind: "mixed" }] },
    { n: "002", parent: "001", exempt: true, scenarios: [{ id: "S1" }] },
    { n: "003", parent: "001", exempt: true, scenarios: [{ id: "S1" }] },
    { n: "004", parent: "002", exempt: true, scenarios: [{ id: "S1" }] },
    { n: "005", parent: "003", exempt: true, scenarios: [{ id: "S1" }] },
  ],
};

/** Two use cases (3 paths) and three behaviours (5 scenarios) that need markers. */
const REQUIRING: Pick<ScratchBundle, "useCases" | "behaviours"> = {
  useCases: [
    {
      n: "001",
      paths: [
        reading("Open and read", [["001", "opens"], ["002", "reads"]], ["The reader opens a page", "The reader reads", "The reader leaves"]),
        reading("Search and read", [["001", "searches"]], ["The reader searches", "The reader leaves"]),
      ],
    },
    { n: "002", paths: [reading("Alone", [["003", "goes"]], ["The reader starts", "The reader ends"])] },
  ],
  behaviours: [
    { n: "001", parent: "001", exempt: false, scenarios: [{ id: "S1" }, { id: "S2" }] },
    { n: "002", parent: "001", exempt: false, scenarios: [{ id: "S1" }, { id: "S2" }] },
    { n: "003", parent: "002", exempt: false, scenarios: [{ id: "S1" }] },
  ],
};

const IMPLEMENTED = [implementsMarker("001"), implementsMarker("002"), implementsMarker("003")];
const SCENARIO_MARKERS = [testsMarker("SwRS-X-X-001#S1"), testsMarker("SwRS-X-X-001#S2"), testsMarker("SwRS-X-X-002#S1"), testsMarker("SwRS-X-X-003#S1")];

/** The same requirements, no marker at all. */
const UNMARKED: ScratchBundle = { mode: "linked-swrs-and-validation-test", ...REQUIRING };

/** The scenario markers of 4 of the 5 scenarios, two paths tested, one accepted. */
const MARKED: ScratchBundle = {
  mode: "linked-swrs-and-validation-test",
  ...REQUIRING,
  source: IMPLEMENTED,
  tests: [...SCENARIO_MARKERS, testsMarker("StRS-X-X-001#S1"), testsMarker("StRS-X-X-001#S2"), acceptsMarker("StRS-X-X-001#S1")],
};

/** Two use cases with an acceptance exemption: the paths of the first are tested by markers, no marker names a path of the second. */
const waived = (mode: ScratchBundle["mode"]): ScratchBundle => ({
  mode,
  useCases: [
    { n: "001", waived: true, paths: REQUIRING.useCases[0]?.paths ?? [] },
    { n: "002", waived: true, paths: REQUIRING.useCases[1]?.paths ?? [] },
  ],
  behaviours: REQUIRING.behaviours.map((behaviour) => ({ ...behaviour, scenarios: behaviour.scenarios.slice(0, 1) })),
  source: IMPLEMENTED,
  tests: [testsMarker("SwRS-X-X-001#S1"), testsMarker("SwRS-X-X-002#S1"), testsMarker("SwRS-X-X-003#S1"), testsMarker("StRS-X-X-001#S1"), testsMarker("StRS-X-X-001#S2")],
});

/** A use case without a diagram section, and the same use case with a section that holds no fence. */
const justOneUseCase = (diagramSection?: string): ScratchBundle => ({
  mode: "linked-swrs-and-validation-test",
  useCases: [{ n: "001", ...(diagramSection === undefined ? {} : { diagramSection }) }],
  behaviours: [{ n: "001", parent: "001", exempt: true, scenarios: [{ id: "S1" }] }],
});

const BUNDLES = {
  bare: BARE,
  unmarked: UNMARKED,
  marked: MARKED,
  waivedAcceptancePaths: waived("linked-swrs-and-acceptance-paths"),
  waivedValidationTest: waived("linked-swrs-and-validation-test"),
  noSection: justOneUseCase(),
  sectionWithoutFence: justOneUseCase("This use case has no diagram yet."),
  brokenFence: { ...justOneUseCase(BROKEN_FLOW) },
} satisfies Record<string, ScratchBundle>;
type BundleName = keyof typeof BUNDLES;

const roots: string[] = [];
const runs = new Map<BundleName, OkfreqRun>();
let unavailable: string | undefined;

async function build(name: BundleName): Promise<OkfreqRun> {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), `okfreq-${name}-`));
  roots.push(root);
  writeScratchBundle(root, BUNDLES[name]);
  const run = await runOkfreq(root);
  runs.set(name, run);
  return run;
}

/** What is missing when okfreq cannot draw a diagram, from the output of the first run. */
function missing(run: OkfreqRun): string {
  const first = run.spawnError ?? run.output.split(/\r?\n/u).find((line) => line.trim() !== "") ?? "no output";
  return `okfreq cannot draw a diagram on a scratch bundle (uv, the requirements group or the Chromium of Python Playwright is missing; run \`just dev\`): ${first}`;
}

before(async () => {
  const probe = await build("bare");
  if (probe.status !== 0) {
    unavailable = missing(probe);
    return;
  }
  await Promise.all((Object.keys(BUNDLES) as BundleName[]).filter((name) => name !== "bare").map((name) => build(name)));
});

after(() => {
  for (const root of roots) fs.rmSync(root, { recursive: true, force: true });
});

/** The run of a bundle, or undefined (the test is then skipped, or failed under STUDIO_REQUIRE_CHROMIUM=1). */
function run(t: TestContext, name: BundleName): OkfreqRun | undefined {
  if (unavailable !== undefined) {
    if (process.env.STUDIO_REQUIRE_CHROMIUM === "1") assert.fail(`${unavailable} (STUDIO_REQUIRE_CHROMIUM=1 requires it)`);
    t.skip(unavailable);
    return undefined;
  }
  const held = runs.get(name);
  assert.ok(held, `${name} was run`);
  return held;
}

/** The value of each card of the figures of the home, by its label. */
function figures(home: string): Map<string, string> {
  return new Map([...home.matchAll(/<div class="req-stat"><strong>([^<]*)<\/strong><span>([^<]*)<\/span>/gu)].map((match) => [match[2] ?? "", match[1] ?? ""]));
}

const figure = (home: string, label: string): string | undefined => [...figures(home)].find(([name]) => name.startsWith(label))?.[1];

/** The rows of the paths of a use case page. */
const pathRows = (html: string): string[] => html.split('<div class="path-row">').slice(1);

/** The cards of the scenarios of a behaviour page. */
const scenarioCards = (html: string): string[] => html.split('<details class="scn">').slice(1).map((card) => card.split("</details>")[0] ?? "");

const card = (html: string, scenario: string): string => scenarioCards(html).find((candidate) => candidate.includes(`<span class="sid">${scenario}</span>`)) ?? assert.fail(`no card of ${scenario}`);

test("the recipe that writes the chunks has the flags this file runs okfreq with", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-014#S3
  const recipe = recipeArguments();
  assert.equal(recipe.command, "{{ okfreq }}", "okfreq is the project's okfreq of the justfile, never a global install");
  assert.deepEqual(recipe.args, ["requirements", "--html-chunks", "out/requirements-chunks", "--folder-links", "--require-diagrams"]);
});

test("a use case diagram that Mermaid cannot draw stops okfreq, naming the use case, its file and Mermaid's message, and nothing is written", (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-014#S3
  const broken = run(t, "brokenFence");
  if (!broken) return;
  assert.equal(broken.status, 1, broken.output);
  assert.match(broken.output, /StRS-X-X-001/u, "the use case id");
  assert.ok(broken.output.includes("requirements/tiers/strs/x/StRS-X-X-001.md"), "its file");
  assert.match(broken.output, /Parse error/u, "Mermaid's message");
  assert.ok(!fs.existsSync(path.join(broken.out, "manifest.json")), "no manifest");
  assert.ok(!fs.existsSync(path.join(broken.out, "x")), "no page, so no diagram of the use case");
});

test("a use case with no diagram section, or a section with no fence, has the page it has without this behaviour", (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-014#S2
  const plain = run(t, "noSection");
  const empty = run(t, "sectionWithoutFence");
  if (!plain || !empty) return;
  assert.equal(plain.status, 0, plain.output);
  assert.equal(empty.status, 0, empty.output);
  const page = chunkBody(plain, "StRS-X-X-001");
  assert.ok(!page.includes("ucd"), "no diagram figure");
  assert.equal(chunkBody(empty, "StRS-X-X-001"), page, "a section without a fence changes nothing");
});

test("with no SwRS that needs markers, the coverage figures of the home read n/a instead of a percentage", (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-001#S4
  const bare = run(t, "bare");
  if (!bare) return;
  const home = chunkBody(bare);
  for (const label of ["implemented", "tested", "fully traceable"]) {
    const value = figure(home, label);
    assert.equal(value, "n/a", `${label}: ${JSON.stringify([...figures(home)])}`);
  }
});

test("markers that name 2 of 3 paths, 1 accepted, 1 of 2 covered and 4 of 5 scenarios give the cards 2/3, 1/3, 1/2 and 4/5, ten of them, and two area columns", (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-001#S5
  const marked = run(t, "marked");
  if (!marked) return;
  assert.equal(marked.status, 0, marked.output);
  const home = chunkBody(marked);
  assert.equal(figures(home).size, 10, "ten cards");
  assert.equal(figure(home, "StRS paths tested"), "2/3");
  assert.equal(figure(home, "StRS paths accepted"), "1/3");
  assert.equal(figure(home, "StRS covered"), "1/2");
  assert.equal(figure(home, "SwRS scenarios tested"), "4/5");
  assert.match(home, /<small>Follows the coverage mode; retired behaviours do not count\.<\/small>/u, "the StRS covered card says it follows the coverage mode");
  assert.ok(!home.includes("stakeholder validation test"), "no card of StRS with a stakeholder validation test");
  assert.match(home, /<th>Tested<\/th><th>Paths tested<\/th><th>Paths accepted<\/th>/u, "the area columns");
});

test("with no marker that names a path or a scenario, the declared counts stay, the tested and accepted counts read 0, and no page says that a report was not generated", (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-001#S6
  const unmarked = run(t, "unmarked");
  if (!unmarked) return;
  assert.equal(unmarked.status, 0, unmarked.output);
  const home = chunkBody(unmarked);
  assert.equal(figure(home, "StRS paths tested"), "0/3");
  assert.equal(figure(home, "StRS paths accepted"), "0/3");
  assert.equal(figure(home, "StRS covered"), "0/2");
  assert.equal(figure(home, "SwRS scenarios tested"), "0/5");
  const pages = fs.readdirSync(path.join(unmarked.out, "x"), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  assert.ok(pages.length >= 5, "the pages of the use cases and the behaviours");
  for (const page of pages) assert.ok(!/trace file|not generated/iu.test(chunkBody(unmarked, page)), page);
  assert.ok(!/trace file|not generated/iu.test(home), "the home");
});

test("the paths of a use case that no marker names are listed with no tested and no accepted file", (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-036#S1
  const unmarked = run(t, "unmarked");
  if (!unmarked) return;
  const rows = pathRows(chunkBody(unmarked, "StRS-X-X-001"));
  assert.equal(rows.length, 2);
  for (const row of rows) {
    assert.match(row, /<span class="sid">S\d<\/span>/u);
    assert.ok(row.includes("<h3>Tested by <small>0</small></h3>") && row.includes("<h3>Accepted by <small>0</small></h3>"), row);
    assert.ok(!row.includes("<li>"), "no file is listed");
  }
});

test("each path of a use case lists the files of the markers that name it, and a path no acceptance marker names shows no accepted file", (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-036#S1
  const marked = run(t, "marked");
  if (!marked) return;
  const [first, second] = pathRows(chunkBody(marked, "StRS-X-X-001"));
  const file = '<li>(?:<a href="[^"]*">)?<span class="dir">tests/</span>code.test.ts(?:</a>)?</li>';
  assert.match(first ?? "", new RegExp(`<h3>Tested by <small>1</small></h3><ul class="files">${file}</ul>.*<h3>Accepted by <small>1</small></h3><ul class="files">${file}</ul>`, "u"));
  assert.match(second ?? "", new RegExp(`<h3>Tested by <small>1</small></h3><ul class="files">${file}</ul>.*<h3>Accepted by <small>0</small></h3><p class="hint">None\\.</p>`, "u"));
});

test("in the acceptance-paths coverage mode, each path of a waived use case carries the waiver and its reason in place of the accepted files, whether or not a marker names its paths", (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-036#S2
  const held = run(t, "waivedAcceptancePaths");
  if (!held) return;
  assert.equal(held.status, 0, held.output);
  const reason = '<h3>Accepted by <small>waived</small></h3><p><span class="tag waived">waived</span> Cannot be accepted automatically.</p>';
  for (const [useCase, tested] of [["StRS-X-X-001", "1"], ["StRS-X-X-002", "0"]] as const) {
    const rows = pathRows(chunkBody(held, useCase));
    assert.ok(rows.length >= 1, useCase);
    for (const row of rows) {
      assert.ok(row.includes('<span class="tag waived">waived</span></p>'), `${useCase}: the badge on the path`);
      assert.ok(row.includes(reason), `${useCase}: the waiver and its reason under Accepted by`);
      assert.ok(!/Accepted by[\s\S]*<li>/u.test(row), `${useCase}: no accepted file`);
      assert.ok(row.includes(`<h3>Tested by <small>${tested}</small></h3>`), `${useCase}: ${tested} test file`);
    }
  }
});

test("on the site, both columns of each path of a waived use case show the waiver and its reason, whether or not a marker names its paths", (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-036#S2
  const held = run(t, "waivedAcceptancePaths");
  if (!held) return;
  assert.equal(held.status, 0, held.output);
  const manifest = readManifest(held.out);
  const waiver = '<small>waived</small></h3><p><span class="tag waived">waived</span> Cannot be accepted automatically.</p>';
  for (const [useCase, paths] of [["StRS-X-X-001", 2], ["StRS-X-X-002", 1]] as const) {
    const page = manifest.pages.find((candidate) => candidate.id === useCase) ?? assert.fail(useCase);
    const rows: string[] = pathRows(pageDocument(manifest, page, readBody(held.out, page), { sha: "main", generatedAt: "" })).map((row) => row.split("</section></div></div>")[0] ?? "");
    assert.equal(rows.length, paths, useCase);
    for (const row of rows) {
      assert.ok(row.includes(`<h3>Tested by ${waiver}</section><section><h3>Accepted by ${waiver}`), `${useCase}: the waiver under both columns: ${row}`);
      assert.ok(!row.includes("<li>"), `${useCase}: no file is listed`);
    }
  }
});

test("in the validation-test coverage mode okfreq ignores the exemption: no waiver, no reason, Accepted by 0 on each path", (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-036#S2
  const held = run(t, "waivedValidationTest");
  if (!held) return;
  assert.equal(held.status, 0, held.output);
  for (const useCase of ["StRS-X-X-001", "StRS-X-X-002"]) {
    const page = chunkBody(held, useCase);
    assert.ok(!page.includes("waived") && !page.includes("Cannot be accepted automatically"), `${useCase}: no waiver and no reason`);
    for (const row of pathRows(page)) assert.ok(row.includes('<h3>Accepted by <small>0</small></h3><p class="hint">None.</p>'), `${useCase}: ${row}`);
  }
});

test("the page of an exempt behaviour says it is exempt, with the reason, and lists no file", (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-009#S2
  const bare = run(t, "bare");
  if (!bare) return;
  const page = chunkBody(bare, "SwRS-X-X-001");
  assert.ok(page.includes('<p class="exempt">Exempt from code and test markers: Nothing to mark.</p>'), page);
  const files = page.slice(page.indexOf('<div class="cols">'));
  for (const list of ["Implemented in", "Tested by"]) assert.ok(files.includes(`<h2>${list} <small>0</small></h2>`), `${list}: no file`);
  assert.ok(!files.slice(0, files.indexOf("</div>")).includes("<li>"), "no file is listed");
});

test("a behaviour lists the test files under the scenario a marker names, marks the other scenario missing, and marks every scenario missing when no marker names one", (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-009#S5
  const marked = run(t, "marked");
  const unmarked = run(t, "unmarked");
  if (!marked || !unmarked) return;
  const page = chunkBody(marked, "SwRS-X-X-002");
  assert.match(card(page, "S1"), /<div class="scn-tests"><b>Tested by<\/b><ul class="files"><li>(?:<a href="[^"]*">)?<span class="dir">tests\/<\/span>code\.test\.ts/u);
  assert.ok(!card(page, "S1").includes("missing"), "S1 is not missing");
  assert.ok(card(page, "S2").includes('<span class="tag missing">missing</span>') && card(page, "S2").includes('<p class="hint">None.</p>'), "S2 is missing and lists no test");
  for (const scenario of scenarioCards(chunkBody(unmarked, "SwRS-X-X-001"))) {
    assert.ok(scenario.includes('<span class="tag missing">missing</span>') && scenario.includes('<p class="hint">None.</p>'), scenario);
  }
});

test("a scenario written as a table shows its table with its own headers and no Given, When, Then columns; steps, a note and a table keep their source order", (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-009#S3
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-009#S4
  const bare = run(t, "bare");
  if (!bare) return;
  const page = chunkBody(bare, "SwRS-X-X-001");
  const table = card(page, "S2");
  assert.ok(table.includes("<thead><tr><th>Input</th><th>Output</th></tr></thead>"), "the headers of the table");
  assert.equal((table.match(/<tr><td>/gu) ?? []).length, 2, "one row per source row");
  assert.ok(!table.includes('class="gwt"') && !table.includes("<b>Given</b>"), "no Given, When, Then columns");
  const mixed = card(page, "S3");
  const at = (needle: string): number => mixed.indexOf(needle);
  assert.ok(at('class="gwt"') > 0 && at('class="gwt"') < at('<p class="scn-note">') && at('<p class="scn-note">') < at('class="scn-table"'), "steps, then the note, then the table");
  for (const word of ["Given", "When", "Then"]) assert.ok(mixed.includes(`<b>${word}</b>`), word);
});

test("two paths that share states draw each shared state once and the shared step as one group with one stroke per path, with the line above the map and the legend", (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-008#S2
  const bare = run(t, "bare");
  if (!bare) return;
  const page = chunkBody(bare, "StRS-X-X-001");
  assert.equal((page.match(/<g class="st join"/gu) ?? []).length + (page.match(/<g class="st goal join"/gu) ?? []).length, 2, "the shared state and the shared goal, one circle group each");
  const states = [...page.matchAll(/<g class="st[^"]*" data-state="([^"]*)"/gu)].map((match) => match[1]);
  assert.equal(new Set(states).size, states.length, `each state is drawn once: ${states.join(", ")}`);
  const shared = /<a class="tr" href="\.\.\/SwRS-X-X-002\/" data-paths="0 1" data-step-0="1" data-step-1="1">([\s\S]*?)<\/a>/u.exec(page)?.[1] ?? "";
  assert.equal((shared.match(/<path class="ln path-\d"/gu) ?? []).length, 2, "one stroke per path");
  assert.ok(shared.includes('class="ln path-1"') && shared.includes('class="ln path-2"'), "each in its path's colour");
  assert.ok(shared.includes("<tspan") && /<tspan[^>]*>SwRS-X-X-002<\/tspan><tspan[^>]*>\d+ tests?<\/tspan>/u.test(shared), "the pill shows the full ID, then the test count");
  assert.ok(page.includes("<b>2 paths</b>") && page.includes("Where paths meet, they share the circle or the step"), "the line above the map");
  assert.ok(page.includes("path S2: Search and read"), "the legend names path S2 with its title");
});

test("a use case with no Main paths says the paths are not written yet and lists its behaviours, without a map", (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-008#S3
  const bare = run(t, "bare");
  if (!bare) return;
  const page = chunkBody(bare, "StRS-X-X-003");
  assert.ok(page.includes("The paths of this use case are not written yet, so there is no map: its behaviours are listed below."));
  assert.ok(!page.includes('<svg class="metro"'), "no map");
  assert.match(page, /<div class="blist">[\s\S]*SwRS-X-X-005/u, "its behaviour is listed");
});
