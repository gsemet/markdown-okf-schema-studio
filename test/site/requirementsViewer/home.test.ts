import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";

import { MINIMUM_CONTRAST, contrastRatio, darkColorClass, lightColorClass, lightPaletteColors } from "../../../src/core/render/codeTheme";
import { EXTENSION_ROOT } from "../../reportPaths";
import { SITE_TOKENS } from "../siteTheme";
import { SCOPES } from "./scopes";
import { fixtureReport, fixtureTrace, requirement } from "./fixture";
import { EXAMPLE_CODE_CSS, homePage, extractMarkerSnippet } from "./home";
import { EXAMPLE_CODE_FILE, EXAMPLE_SWRS_ID, parseRequirementsReport, parseTraceMarkers } from "./model";
import { readExampleFiles, withExampleFiles, type ExampleFiles } from "./realExample";

function load(raw = fixtureReport()) {
  const model = parseRequirementsReport(raw, "abc123");
  assert.ok(model);
  return model;
}

test("home: layers, areas, sections and figures", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-001#S1
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-007#S1
  const { body } = homePage(load(), "/nonexistent-root");
  assert.ok(body.includes('class="layers"') && body.includes("StRS · 2") && body.includes("SwRS · 6") && body.includes("75% linked"));
  assert.equal(body.match(/<a class="arow"/gu)?.length, 2);
  assert.ok(body.includes('href="gfm/"') && body.includes("GitHub Flavored Markdown"));
  for (const heading of ["What the requirements are", "Why we keep them", "How it works", "A real example", "What keeps it in sync", "The figures", "Retired requirements"]) {
    assert.ok(body.includes(heading), heading);
  }
  assert.ok(body.includes("given, when, then, or a table"));
  assert.ok(body.includes("<svg") && body.includes("@implements_req") && body.includes("@tests_req") && body.includes("@accepts_req"));
  assert.ok(body.includes("<strong>80%</strong><span>implemented (4 of 5)"));
  assert.ok(body.includes("<strong>100%</strong><span>tested (5 of 5)"));
  assert.ok(!body.includes("stakeholder validation test"), "the validation card is gone");
  assert.ok(body.includes("okfreq validate") && body.includes("okfreq update-coverage --check"));
  assert.ok(body.includes("<td>archived</td><td>0</td><td>1</td>") && body.includes("<td>superseded</td><td>1</td><td>1</td>"));
  assert.ok(body.includes("Scenario: Toggle &lt;b&gt;") && !body.includes("Toggle <b>"), "text from the report is escaped");
  assert.ok(body.includes(`<a href="gfm/${EXAMPLE_SWRS_ID}/"><code>${EXAMPLE_SWRS_ID}</code></a>`), "the example links its behaviour page");
  assert.ok(!body.includes("Browse the requirements"));
});

test("home lists the 12 product areas and shows delivery apart", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-007#S1
  const raw = JSON.stringify({ requirements: SCOPES.map((scope, index) => requirement(`StRS-X-${100 + index}`, "StRS", scope.id)) });
  const { body } = homePage(load(raw), "/nonexistent-root");
  assert.equal(body.match(/<a class="arow"/gu)?.length, 13, "12 product areas and the delivery row");
  const [areas = "", project = ""] = body.split("<h2>The project</h2>");
  assert.equal(areas.match(/<a class="arow"/gu)?.length, 12);
  assert.equal(project.match(/<a class="arow"/gu)?.length, 1);
  assert.ok(project.includes("Delivery"), "the project section holds delivery");
});

test("home degrades without a report", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-001#S1
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-001#S3
  const { body } = homePage(undefined, "/nonexistent-root");
  assert.ok(body.includes("The requirements report was not generated"));
  assert.ok(body.includes("<svg"), "the diagram does not depend on the report");
  assert.ok(!body.includes('class="req-stats"') && !body.includes('class="arow'));
  assert.ok(!body.includes("could not be read"), "no sentence stands in for an excerpt");
});

test("an empty report shows n/a", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-001#S4
  const { body } = homePage(load(JSON.stringify({ requirements: [] })), "/nonexistent-root");
  assert.ok(body.includes("<strong>n/a</strong>") && !body.includes("NaN"));
  assert.ok(!body.includes("A real example"));
});

/** A temporary repository root holding `files` (path to text); removed after `check`. */
function withRoot(files: Readonly<Record<string, string>>, check: (root: string) => void): void {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "studio-requirements-"));
  try {
    for (const [file, content] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      fs.writeFileSync(path.join(root, file), content);
    }
    check(root);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

/** The home page body of the fixture report whose example requirement lists `files`, read under `root`. */
function exampleBody(root: string, files: ExampleFiles): string {
  return homePage(load(withExampleFiles(fixtureReport(), files)), root).body;
}

/** The excerpts of the example in a page body: what each caption says and the block that follows it. */
function excerptsOf(body: string): { readonly kind: string; readonly file: string; readonly line: number; readonly block: string }[] {
  return [...body.matchAll(/<p class="req-kind">(In the (?:code|test)[^<]*) <code>([^<]+):(\d+)<\/code><\/p>(<pre\b[^>]*>[\s\S]*?<\/pre>)/gu)]
    .map((match) => ({ kind: match[1] ?? "", file: match[2] ?? "", line: Number(match[3]), block: match[4] ?? "" }));
}

/** The number of a block's marker line, and what the line holds as text. */
function markerLineOf(block: string): { readonly count: number; readonly number: number; readonly text: string } {
  const lines = [...block.matchAll(/<span class="myst-code-line myst-code-line-emphasized" data-line-number="(\d+)">([\s\S]*?)<\/span>(?=<span class="myst-code-line|<\/code>)/gu)];
  return { count: lines.length, number: Number(lines[0]?.[1]), text: (lines[0]?.[2] ?? "").replace(/<[^>]*>/gu, "") };
}

test("marker snippets: an id alone or with a fragment is a marker, a longer id or a marker after code is not", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-001#S1
  const source = ["a", "// @implements_req SwRS-X-001", "export function <f>() {}", "1", "2", "3", "4", "5", "6", "7"].join("\n");
  const snippet = extractMarkerSnippet(source, "SwRS-X-001", "src/a.ts");
  assert.equal(snippet?.line, 2);
  assert.equal(snippet?.firstLine, 1, "the excerpt starts one line before the marker");
  assert.equal(snippet?.code.split("\n").length, 8, "one line before and six after the marker");
  assert.equal(extractMarkerSnippet(source, "SwRS-X-002", "src/a.ts"), undefined);
  assert.equal(extractMarkerSnippet("x // @implements_req SwRS-X-001", "SwRS-X-001", "f"), undefined, "a marker after code is not a marker");
  assert.equal(extractMarkerSnippet("const a = 1; # @tests_req SwRS-X-001#S1", "SwRS-X-001", "f"), undefined, "a marker with a fragment after code is not a marker");

  const scenario = extractMarkerSnippet("one\ntwo\n  // @tests_req SwRS-X-001#S1\ntest();\n", "SwRS-X-001", "test/a.test.ts");
  assert.equal(scenario?.line, 3, "a marker that names a scenario counts");
  assert.equal(scenario?.firstLine, 2);
  assert.equal(scenario?.code, "two\n  // @tests_req SwRS-X-001#S1\ntest();");
  assert.equal(extractMarkerSnippet("# @tests_req SwRS-X-001#S12\n", "SwRS-X-001", "t.py")?.line, 1, "a path or scenario of any number counts");

  for (const longer of ["SwRS-X-0010", "SwRS-X-001-b", "SwRS-X-0011#S1", "SwRS-X-001S1"]) {
    assert.equal(extractMarkerSnippet(`// @implements_req ${longer}\n`, "SwRS-X-001", "f"), undefined, `${longer} is another id`);
  }
});

test("home: the example shows the code from the preferred file and the test from the first listed file that holds a marker", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-001#S1
  const marker = (verb: string, id = EXAMPLE_SWRS_ID) => `// @${verb}_req ${id}\nexport const name = 1;\n`;
  withRoot({
    "src/first.ts": marker("implements"),
    [EXAMPLE_CODE_FILE]: marker("implements"),
    "test/other.test.ts": marker("tests", "SwRS-X-001"),
    "test/second.test.ts": marker("tests", `${EXAMPLE_SWRS_ID}#S1`),
    "test/third.test.ts": marker("tests", `${EXAMPLE_SWRS_ID}#S2`),
  }, (root) => {
    const files = { implementedIn: ["src/first.ts", EXAMPLE_CODE_FILE], testedIn: ["test/missing.test.ts", "test/other.test.ts", "test/second.test.ts", "test/third.test.ts"] };
    const excerpts = excerptsOf(exampleBody(root, files));
    assert.deepEqual(excerpts.map((excerpt) => `${excerpt.file}:${excerpt.line}`), [`${EXAMPLE_CODE_FILE}:1`, "test/second.test.ts:1"],
      "the preferred file wins for the code, the first listed file that holds a marker wins for the test");

    fs.writeFileSync(path.join(root, EXAMPLE_CODE_FILE), "export const name = 1;\n");
    assert.deepEqual(excerptsOf(exampleBody(root, files)).map((excerpt) => excerpt.file), ["src/first.ts", "test/second.test.ts"],
      "the preferred file without a marker leaves the first listed file that holds one");
  });
});

test("marker snippets come from the repository files and an excerpt that cannot be read is left out", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-001#S1
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-001#S3
  withRoot({ "src/a.ts": `// @implements_req ${EXAMPLE_SWRS_ID}\nexport function <f>() {}\n` }, (root) => {
    const { body } = homePage(load(), root);
    assert.ok(body.includes("<code>src/a.ts:1</code>"));
    assert.ok(body.includes("&lt;") && !body.includes("<f>"), "snippet is escaped");
    assert.ok(body.includes(`<pre tabindex="0" role="region" aria-label="Marker in src/a.ts">`), "a scrollable block is focusable and named");
    assert.ok(!body.includes("test/a.test.ts") && !body.includes("could not be read"), "the unreadable test file is left out: no caption, no block, no sentence");
    assert.equal(excerptsOf(body).length, 1);
  });
});

test("home: an excerpt that is missing, unreadable or without marker is left out and the rest of the example stays", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-001#S3
  const code = `// @implements_req ${EXAMPLE_SWRS_ID}\nexport const name = 1;\n`;
  const test = `// @tests_req ${EXAMPLE_SWRS_ID}#S1\ntest("x", () => {});\n`;
  withRoot({ "src/a.ts": code, "test/a.test.ts": test, "src/no-marker.ts": "export const other = 1;\n", "test/no-marker.test.ts": "// @tests_req SwRS-X-001#S1\n" }, (root) => {
    const statement = (body: string) => body.includes(`<h4>Title of ${EXAMPLE_SWRS_ID}</h4>`) && body.includes("Scenario: Toggle &lt;b&gt;");

    const noCode = exampleBody(root, { implementedIn: ["src/missing.ts", "src/no-marker.ts"], testedIn: ["test/a.test.ts"] });
    assert.deepEqual(excerptsOf(noCode).map((excerpt) => excerpt.file), ["test/a.test.ts"], "no caption and no block for the code");
    assert.ok(!noCode.includes("src/missing.ts") && !noCode.includes("src/no-marker.ts") && !noCode.includes("In the code"));
    assert.ok(noCode.includes("then the comment that ties it to the test."), "the lead-in names only what is shown");
    assert.ok(statement(noCode));

    const noTest = exampleBody(root, { implementedIn: ["src/a.ts"], testedIn: ["test/missing.test.ts", "test/no-marker.test.ts"] });
    assert.deepEqual(excerptsOf(noTest).map((excerpt) => excerpt.file), ["src/a.ts"], "no caption and no block for the test");
    assert.ok(!noTest.includes("test/missing.test.ts") && !noTest.includes("test/no-marker.test.ts") && !noTest.includes("In the test"));
    assert.ok(noTest.includes("then the comment that ties it to the code."));
    assert.ok(statement(noTest));

    const neither = exampleBody(root, { implementedIn: ["src/missing.ts"], testedIn: ["test/no-marker.test.ts"] });
    assert.equal(excerptsOf(neither).length, 0);
    assert.ok(!neither.includes("<pre tabindex") && !neither.includes("In the code") && !neither.includes("In the test"), "no excerpt remains");
    assert.ok(neither.includes("as they stand: its statement and a scenario.</p>"), "the lead-in names the statement and the scenario");
    assert.ok(statement(neither));

    const both = exampleBody(root, { implementedIn: ["src/a.ts"], testedIn: ["test/a.test.ts"] });
    assert.equal(excerptsOf(both).length, 2);
    assert.ok(both.includes("then the two comments that tie it to the code and to the test."));
    for (const body of [noCode, noTest, neither, both, homePage(load(), "/nonexistent-root").body, homePage(undefined, EXTENSION_ROOT).body]) {
      assert.ok(!body.includes("could not be read"), "no sentence stands in for an excerpt");
    }
  });
});

test("home: a file of an unknown type shows plain escaped code with the file's line numbers and the marker line highlighted", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-001#S1
  withRoot({ "src/a.xyz": `first\nsecond\n// @implements_req ${EXAMPLE_SWRS_ID}\nthird <b> & "c"\n` }, (root) => {
    const [excerpt] = excerptsOf(exampleBody(root, { implementedIn: ["src/a.xyz"], testedIn: [] }));
    assert.ok(excerpt);
    assert.equal(excerpt.line, 3);
    assert.ok(!excerpt.block.includes("shiki") && !/<span class="s[dl]-/u.test(excerpt.block), "no colour");
    assert.deepEqual([...excerpt.block.matchAll(/data-line-number="(\d+)"/gu)].map((match) => match[1]), ["2", "3", "4"], "the numbers of the file");
    assert.deepEqual(markerLineOf(excerpt.block), { count: 1, number: 3, text: `// @implements_req ${EXAMPLE_SWRS_ID}\n` });
    assert.ok(excerpt.block.includes('third &lt;b&gt; &amp; "c"') && !excerpt.block.includes("<b>"), "the code is escaped");
  });
});

/** The first line of `file` (under the repository) that is a comment marker of the example, or undefined. */
function markerLineIn(file: string, verb: "implements" | "tests"): number | undefined {
  const lines = fs.readFileSync(path.join(EXTENSION_ROOT, file), "utf8").split(/\r?\n/u);
  const marker = new RegExp(`^\\s*//\\s*@${verb}_req\\s+${EXAMPLE_SWRS_ID}(?:#S\\d+)?\\s*$`, "u");
  const index = lines.findIndex((line) => marker.test(line));
  return index < 0 ? undefined : index + 1;
}

/** The home page the site publishes, with the example listing the files its requirement file lists. */
function shippedExample(): { readonly body: string; readonly code: ReturnType<typeof excerptsOf>[number]; readonly test: ReturnType<typeof excerptsOf>[number] } {
  const body = exampleBody(EXTENSION_ROOT, readExampleFiles(EXTENSION_ROOT));
  const [code, test] = excerptsOf(body);
  assert.ok(code && test, "both excerpts are found");
  return { body, code, test };
}

test("home: the shipped example shows the radio list requirement with its two excerpts in coloured code", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-001#S1
  assert.equal(EXAMPLE_SWRS_ID, "SwRS-MDOKFSTUDIO-MDEXT-005", "the example is the radio choice list, a Studio addition");
  const files = readExampleFiles(EXTENSION_ROOT);
  assert.ok(files.implementedIn.includes(EXAMPLE_CODE_FILE), "the preferred code file is one the requirement lists");
  const { body, code, test: tested } = shippedExample();

  const codeLine = markerLineIn(EXAMPLE_CODE_FILE, "implements");
  assert.ok(codeLine, `${EXAMPLE_CODE_FILE} holds the marker`);
  assert.equal(code.file, EXAMPLE_CODE_FILE, "the code comes from the preferred file");
  assert.equal(code.line, codeLine);
  const testFile = files.testedIn.find((file) => markerLineIn(file, "tests") !== undefined);
  assert.ok(testFile, "a listed test file holds a marker");
  assert.equal(tested.file, testFile, "the test comes from the first listed file that holds a marker");
  assert.equal(tested.line, markerLineIn(testFile, "tests"));

  for (const [excerpt, verb] of [[code, "implements"], [tested, "tests"]] as const) {
    assert.ok(/<code class="shiki language-ts" data-myst-line-start="\d+"/u.test(excerpt.block), `${excerpt.file}: coloured as TypeScript`);
    assert.ok(/<span class="[^"]*\bs[dl]-[0-9a-f]{6}\b/u.test(excerpt.block), `${excerpt.file}: coloured tokens`);
    const marker = markerLineOf(excerpt.block);
    assert.equal(marker.count, 1, `${excerpt.file}: one highlighted line`);
    assert.equal(marker.number, excerpt.line, `${excerpt.file}: the highlighted line is the line of the caption`);
    assert.ok(marker.text.includes(`@${verb}_req ${EXAMPLE_SWRS_ID}`), `${excerpt.file}: the highlighted line is the marker line`);
    const numbers = [...excerpt.block.matchAll(/data-line-number="(\d+)"/gu)].map((match) => Number(match[1]));
    assert.equal(numbers[0], excerpt.line - 1, `${excerpt.file}: the excerpt starts one line before the marker`);
    assert.deepEqual(numbers, numbers.map((_, index) => (numbers[0] ?? 0) + index), `${excerpt.file}: the numbers of the file, in order`);
  }
  assert.ok(body.includes("then the two comments that tie it to the code and to the test."));
  assert.ok(!body.includes("could not be read"));
});

/** The class names of the tokens inside the excerpts of `body`, one set per token. */
function tokenClasses(body: string): string[][] {
  return excerptsOf(body).flatMap((excerpt) => [...excerpt.block.matchAll(/<span class="([^"]*)">/gu)]
    .map((match) => (match[1] ?? "").split(" "))
    .filter((names) => names.some((name) => /^s[dl]-[0-9a-f]{6}$/u.test(name))));
}

test("home: every colour of the excerpts reads on the code block and on the band", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-001#S1
  const surfaces = { "the block": SITE_TOKENS["--paper"] as string, "the band": SITE_TOKENS["--code-bg"] as string };
  const tokens = tokenClasses(shippedExample().body);
  assert.ok(tokens.length > 20, "the excerpts hold coloured tokens");

  const colours = new Set<string>([SITE_TOKENS["--ink"] as string, SITE_TOKENS["--soft"] as string]);
  for (const names of tokens) {
    const light = names.find((name) => name.startsWith("sl-"));
    const dark = names.find((name) => name.startsWith("sd-"));
    // The light colour wins; a token with only a dark class is drawn in it (the two are the same colour then).
    colours.add(`#${(light ?? dark)?.slice(3)}`);
    for (const name of [light, dark]) {
      if (name === undefined) continue;
      const rule = `${name.startsWith("sl-") ? ".req-example pre " : ".req-example "}.${name} { color: #${name.slice(3)}; }`;
      assert.ok(EXAMPLE_CODE_CSS.includes(rule), `the stylesheet colours .${name}`);
    }
  }
  for (const colour of lightPaletteColors()) colours.add(colour);
  for (const [name, surface] of Object.entries(surfaces)) {
    for (const colour of colours) {
      assert.ok(contrastRatio(colour, surface) >= MINIMUM_CONTRAST, `${colour} on ${name} (${surface}): ${contrastRatio(colour, surface).toFixed(2)}`);
    }
  }
  const lightRule = EXAMPLE_CODE_CSS.split("\n").find((rule) => rule.includes(`.${lightColorClass(lightPaletteColors()[0] as string)}`));
  const darkRule = EXAMPLE_CODE_CSS.split("\n").find((rule) => rule.startsWith(".req-example .sd-"));
  assert.ok(lightRule?.startsWith(".req-example pre .sl-") && darkRule && !EXAMPLE_CODE_CSS.includes("shiki"), "the light rules are more specific than the dark ones, and none hangs on the class shiki");
  assert.ok(darkColorClass("#aabbcc") === "sd-aabbcc");
});

test("home: the cards of paths, StRS covered and scenarios, and the area columns", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-001#S5
  const model = parseRequirementsReport(fixtureReport(), "abc123", parseTraceMarkers(fixtureTrace()));
  assert.ok(model);
  const { body } = homePage(model, "/nonexistent-root");
  assert.ok(body.includes("<strong>2/3</strong><span>StRS paths tested</span>"));
  assert.ok(body.includes("<strong>1/3</strong><span>StRS paths accepted</span>"));
  assert.ok(body.includes("<strong>1/2</strong><span>StRS covered</span>"));
  assert.ok(body.includes("<strong>4/5</strong><span>SwRS scenarios tested</span>"));
  assert.ok(body.includes("counts as tested only where a simulated walk of it exists"), "the Paths tested card carries the D9 note");
  assert.ok(body.includes("Follows okfreq&#39;s current coverage mode."));
  assert.ok(body.includes("<th>Tested</th><th>Paths tested</th><th>Paths accepted</th>"));
  assert.ok(body.includes("<td>2 / 3</td><td>1 / 3</td>"), "the gfm row and the total carry the path counts");
  assert.ok(body.includes("<td>0 / 0</td><td>0 / 0</td>"), "an area with no path shows 0 / 0");
  assert.equal(body.match(/class="req-stat"/gu)?.length, 10, "the figures hold ten cards");
  assert.ok(!body.includes("known issues in"), "no card counts the known issues");
});

test("home: without the trace file the path and scenario counts read n/a", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-001#S6
  const { body } = homePage(load(), "/nonexistent-root");
  assert.ok(body.includes("<strong>n/a/3</strong><span>StRS paths tested</span>"));
  assert.ok(body.includes("<strong>n/a/3</strong><span>StRS paths accepted</span>"));
  assert.ok(body.includes("<strong>n/a/5</strong><span>SwRS scenarios tested</span>"));
  assert.ok(body.includes("<strong>1/2</strong><span>StRS covered</span>"), "the covered status comes from the report");
  assert.ok(body.includes("<td>n/a / 3</td><td>n/a / 3</td>") && body.includes("The trace file was not generated"));
});

interface Box { readonly role: string; readonly cls: string; readonly x: number; readonly y: number; readonly w: number; readonly h: number }
interface Point { readonly x: number; readonly y: number }
interface Segment { readonly from: Point; readonly to: Point }

/** The numbers of an attribute of a tag. */
function attribute(tag: string, name: string): string {
  return new RegExp(`\\s${name}="([^"]*)"`, "u").exec(tag)?.[1] ?? "";
}

/** The points of a path of the figure (`M`, `H`, `V` absolute; `l`, `h`, `v` relative; `z`), in order. */
function pathPoints(d: string): Point[] {
  const points: Point[] = [];
  let current: Point = { x: 0, y: 0 };
  for (const command of d.match(/[MHVlhvz][^MHVlhvz]*/gu) ?? []) {
    const numbers = (command.slice(1).match(/-?\d+(?:\.\d+)?/gu) ?? []).map(Number);
    const [first = 0, second = 0] = numbers;
    const letter = command[0];
    if (letter === "M") current = { x: first, y: second };
    else if (letter === "H") current = { x: first, y: current.y };
    else if (letter === "V") current = { x: current.x, y: first };
    else if (letter === "l") current = { x: current.x + first, y: current.y + second };
    else if (letter === "h") current = { x: current.x + first, y: current.y };
    else if (letter === "v") current = { x: current.x, y: current.y + first };
    else continue;
    points.push(current);
  }
  return points;
}

/** Distance from `point` to the outline of `box` (0 on it, however far in or out). */
function distanceToOutline(point: Point, box: Box): number {
  const outsideX = Math.max(box.x - point.x, 0, point.x - (box.x + box.w));
  const outsideY = Math.max(box.y - point.y, 0, point.y - (box.y + box.h));
  if (outsideX > 0 || outsideY > 0) return Math.hypot(outsideX, outsideY);
  return Math.min(point.x - box.x, box.x + box.w - point.x, point.y - box.y, box.y + box.h - point.y);
}

/** Whether an axis-aligned segment touches the rectangle, borders included. */
function touches(segment: Segment, rect: { x: number; y: number; w: number; h: number }): boolean {
  const [x1, x2] = [segment.from.x, segment.to.x].sort((a, b) => a - b) as [number, number];
  const [y1, y2] = [segment.from.y, segment.to.y].sort((a, b) => a - b) as [number, number];
  return x2 >= rect.x && x1 <= rect.x + rect.w && y2 >= rect.y && y1 <= rect.y + rect.h;
}

/** Whether two axis-aligned segments touch or overlap. */
function segmentsMeet(first: Segment, second: Segment): boolean {
  const box = (segment: Segment) => {
    const x = Math.min(segment.from.x, segment.to.x), y = Math.min(segment.from.y, segment.to.y);
    return { x, y, w: Math.abs(segment.from.x - segment.to.x), h: Math.abs(segment.from.y - segment.to.y) };
  };
  return touches(first, box(second));
}

test("home: the diagram shows where each marker sits", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-001#S7
  for (const model of [load(), undefined]) {
    const { body } = homePage(model, "/nonexistent-root");
    const svg = /<svg\b.*<\/svg>/su.exec(body)?.[0] ?? "";
    assert.ok(svg, "the page holds the diagram");
    const texts = [...svg.matchAll(/<(?:text|tspan)\b[^>]*>([^<]*)<\/(?:text|tspan)>/gu)].map((match) => match[1]);
    const readers = (marker: string) => texts.filter((text) => text.includes(marker)).length;
    assert.equal(readers("@implements_req"), 1, "one text for the code marker");
    assert.equal(readers("@tests_req"), 2, "one text for each @tests_req box");
    assert.equal(readers("@accepts_req"), 1, "one text for the acceptance box");
    const boxes = texts.join(" ");
    for (const phrase of ["any level", "simulated VS Code host", "end to end in real VS Code"]) assert.ok(boxes.includes(phrase), phrase);
    assert.equal(svg.match(/class="arrow"/gu)?.length, 5, "StRS to SwRS, the code, the three marker boxes' targets: five solid arrows");
    assert.equal(svg.match(/class="arrow-cross"/gu)?.length, 1, "the cross-cutting rules cite the SwRS");
    const description = /<desc\b[^>]*>([^<]*)<\/desc>/u.exec(svg)?.[1] ?? "";
    for (const marker of ["@implements_req", "@tests_req", "@accepts_req"]) assert.ok(description.includes(marker), `the description names ${marker}`);
    for (const row of ["Requirements", "Code", "Tests"]) assert.ok(description.includes(`${row}:`), `the description names the row ${row}`);
    assert.ok(/<title\b[^>]*>How a requirement is anchored/u.test(svg), "the title stays");
    const hint = body.slice(0, body.indexOf('<div class="req-diagram">')).split('<p class="hint">').at(-1) ?? "";
    assert.equal(hint.match(/<code>@tests_req<\/code>/gu)?.length, 2, "the hint names @tests_req twice, with a SwRS scenario and with a StRS path");
    for (const marker of ["@implements_req", "@accepts_req", "simulated VS Code host", "real VS Code"]) assert.ok(hint.includes(marker), `the hint names ${marker}`);
  }
});

test("home: the diagram has three labelled rows, straight arrows that cross nothing and heads on their targets", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-001#S7
  const svg = /<svg\b.*<\/svg>/su.exec(homePage(undefined, "/nonexistent-root").body)?.[0] ?? "";
  const textAt = [...svg.matchAll(/<text\b([^>]*)>([^<]*)<\/text>/gu)].map((match) => ({ cls: attribute(match[1] ?? "", "class"), x: Number(attribute(match[1] ?? "", "x")), y: Number(attribute(match[1] ?? "", "y")), text: match[2] ?? "" }));

  const rects = [...svg.matchAll(/<rect\b([^>]*)\/>/gu)].map((match) => {
    const tag = match[1] ?? "";
    return { cls: attribute(tag, "class"), x: Number(attribute(tag, "x")), y: Number(attribute(tag, "y")), w: Number(attribute(tag, "width")), h: Number(attribute(tag, "height")) };
  });
  const boxes: Box[] = rects.map((rect) => {
    const inside = textAt.filter((text) => text.x > rect.x && text.x < rect.x + rect.w && text.y > rect.y && text.y < rect.y + rect.h);
    const name = inside.find((text) => text.cls === "name")?.text ?? "";
    const all = inside.map((text) => text.text).join(" ");
    const role = rect.cls === "box-cross" ? "cross-cutting rules" : name === "Test" ? (all.includes("any level") ? "scenario test" : "path test")
      : name === "Acceptance test" ? "acceptance test" : name.toLowerCase() === "code" ? "code" : name;
    return { role, ...rect };
  });
  assert.deepEqual(boxes.map((box) => box.role).sort(), ["StRS", "SwRS", "acceptance test", "code", "cross-cutting rules", "path test", "scenario test"].sort());
  const box = (role: string) => boxes.find((candidate) => candidate.role === role) as Box;

  // Three rows: the boxes of a row share their top, the rows follow one another, each level sits in its row.
  const rows = [["StRS", "SwRS", "cross-cutting rules"], ["code"], ["path test", "acceptance test", "scenario test"]];
  const tops = rows.map((roles) => {
    const rowTops = new Set(roles.map((role) => box(role).y));
    assert.equal(rowTops.size, 1, `${roles.join(", ")} share one top`);
    return [...rowTops][0] as number;
  });
  assert.ok(tops[0] as number < (tops[1] as number) && (tops[1] as number) < (tops[2] as number), "requirements, then code, then tests, from top to bottom");
  assert.equal(new Set(boxes.filter((candidate) => candidate.role !== "cross-cutting rules").map((candidate) => candidate.h)).size, 1, "one box height");
  assert.equal(new Set(rects.map((rect) => attribute(svg.slice(svg.indexOf(`x="${rect.x}" y="${rect.y}"`)), "rx"))).size, 1, "one corner radius");

  const labels = textAt.filter((text) => text.cls === "row-label");
  assert.deepEqual(labels.map((label) => label.text), ["Requirements", "Code", "Tests"], "three row labels, in the order of their rows");
  const labelBoxes = labels.map((label) => ({ x: label.x, y: label.y - 14, w: label.text.length * 14 * 0.7, h: 18 }));
  labelBoxes.forEach((label, index) => {
    const top = tops[index] as number;
    assert.ok(label.y + label.h <= top + 4 && label.y >= top - 40, `the label ${labels[index]?.text} sits just above its row`);
    for (const candidate of boxes) assert.ok(!touches({ from: { x: label.x, y: label.y }, to: { x: label.x + label.w, y: label.y + label.h } }, candidate), `the label ${labels[index]?.text} is outside the box ${candidate.role}`);
  });
  for (const candidate of textAt.filter((text) => text.cls === "name")) assert.ok(!["Requirements", "Tests"].includes(candidate.text), "no box takes a row label's name");

  // Six links: five solid, one dashed, each from its source to the box it points at, in a straight line.
  const arrows = [...svg.matchAll(/<path class="(arrow|arrow-cross)" d="([^"]*)"\/><path class="arrow-head[^"]*" d="([^"]*)"\/>/gu)].map((match) => {
    const line = pathPoints(match[2] ?? "");
    const head = pathPoints(match[3] ?? "");
    const segments = line.slice(1).map((to, index) => ({ from: line[index] as Point, to }));
    return { dashed: match[1] === "arrow-cross", start: line[0] as Point, segments, tip: head[0] as Point, head };
  });
  assert.equal(arrows.length, 6);
  const nearest = (point: Point) => [...boxes].sort((a, b) => distanceToOutline(point, a) - distanceToOutline(point, b))[0] as Box;
  const links = arrows.map((arrow) => {
    const target = nearest(arrow.tip);
    assert.ok(distanceToOutline(arrow.tip, target) <= 2, `the head of the arrow to ${target.role} is ${distanceToOutline(arrow.tip, target)} px from its edge`);
    assert.ok(distanceToOutline(arrow.start, nearest(arrow.start)) <= 6, "an arrow starts at its source box");
    assert.equal(arrow.segments.length, 1, "an arrow is one straight line");
    return `${arrow.dashed ? "dashed " : ""}${nearest(arrow.start).role} -> ${target.role}`;
  }).sort();
  assert.deepEqual(links, [
    "StRS -> SwRS", "acceptance test -> StRS", "code -> SwRS", "dashed cross-cutting rules -> SwRS", "path test -> StRS", "scenario test -> SwRS",
  ].sort());

  // Nothing crosses: an arrow touches no box, no label and no other arrow; a head touches no box but its target.
  arrows.forEach((arrow, index) => {
    const name = links[index];
    for (const segment of arrow.segments) {
      for (const candidate of boxes) assert.ok(!touches(segment, candidate), `an arrow crosses the box ${candidate.role} (${name})`);
      for (const label of labelBoxes) assert.ok(!touches(segment, label), `an arrow crosses a label (${name})`);
      arrows.slice(index + 1).forEach((other) => other.segments.forEach((otherSegment) => assert.ok(!segmentsMeet(segment, otherSegment), "two arrows cross")));
    }
    for (const point of arrow.head) {
      for (const candidate of boxes.filter((one) => one !== nearest(arrow.tip))) {
        assert.ok(!touches({ from: point, to: point }, candidate), `a head lands in the box ${candidate.role}`);
      }
    }
  });
  assert.ok(Number(/viewBox="0 0 (\d+) (\d+)"/u.exec(svg)?.[1]) >= Math.max(...boxes.map((candidate) => candidate.x + candidate.w)), "the figure holds every box");
});
