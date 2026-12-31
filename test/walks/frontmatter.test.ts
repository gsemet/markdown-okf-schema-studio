/**
 * Walks of the frontmatter use cases on the walk bench (`bench.ts`): one test per use-case path, each
 * from its starting state to its final result, as the writer goes through it, then checks which are
 * not walks: the table of a workspace that is not trusted, the YAML box of a field without a schema,
 * and the link that has the keyboard. The walks with a schema read it from a folder on the disk, as VS Code does. The walks in VS
 * Code are `frontmatter-schema.acceptance.ts` and the tests of the real window that name the same use
 * cases.
 */
import * as assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import type { Locator, Page } from "playwright-core";

import {
  EDGE_DOCUMENT,
  EDGE_SCHEMA,
  EDGE_TITLE,
  IN_PLACE_DOCUMENT,
  IN_PLACE_SCHEMA,
  LINK_PROBLEM_DOCUMENT,
  LINK_PROBLEM_SCHEMA,
  POSITION_DOCUMENT,
  RELEASE_FRONTMATTER,
  RENAME_DOCUMENT,
  slowDocument,
} from "../shared/frontmatterDocuments";
import { drawn, hintOver } from "../page/chromiumPage";
import { fixtures, openWalk, TIMEOUT_MS, until, type Walk, type WalkSetup } from "./bench";

const GROUP = "frontmatter-schema";

/** The walk opened on `setup`, once the load hint of the toolbar has stopped moving the content. */
async function open(t: TestContext, setup: WalkSetup): Promise<Walk | undefined> {
  const walk = await openWalk(t, setup);
  if (!walk) return undefined;
  await drawn(walk.page);
  await hintOver(walk.page);
  return walk;
}

const row = (page: Page, name: string): Locator => page.locator(`tr[data-okf-field="${name}"]`);
const valueCell = (page: Page, name: string): Locator => row(page, name).locator('[data-okf-edit-cell="value"]');
const value = (page: Page, name: string): Locator => row(page, name).locator("[data-okf-value-display]");
const description = (page: Page, name: string): Locator => row(page, name).locator("td.okf-doc");
const badge = (page: Page): Locator => page.locator("button[data-okf-badge]");

/** The keys of the table, in the order of its rows. */
const rowNames = (page: Page): Promise<string[]> => page.locator("tr[data-okf-field]")
  .evaluateAll((rows) => rows.map((element) => element.getAttribute("data-okf-field") ?? ""));

/** The column titles of the table, without the buttons a title holds. */
const headings = (page: Page): Promise<string[]> => page.locator("table.okf-properties thead th")
  .evaluateAll((cells) => cells.map((cell) => {
    const copy = cell.cloneNode(true) as Element;
    for (const button of copy.querySelectorAll("button, .okf-description-restore")) button.remove();
    return (copy.textContent ?? "").trim();
  }));

/** The identity of the render the page shows. */
const renderIdentity = (page: Page): Promise<string | null> =>
  page.evaluate(() => document.documentElement.getAttribute("data-sphinx-preview-request-id"));

async function editMode(page: Page): Promise<void> {
  const toggle = page.locator("[data-sphinx-preview-edit-toggle]");
  await hintOver(page);
  if ((await toggle.getAttribute("data-edit-mode")) !== "on") await toggle.click();
  await page.locator('[data-sphinx-preview-edit-toggle][data-edit-mode="on"]').waitFor({ timeout: TIMEOUT_MS });
}

/** Where an element is on screen; fails for one that is not shown. */
async function boxOf(target: Locator): Promise<{ y: number; height: number }> {
  const box = await target.boundingBox();
  assert.ok(box, `not shown: ${String(target)}`);
  return box;
}

const textIs = (target: Locator, expected: string): Promise<void> => until(
  `${String(target)} to read ${JSON.stringify(expected)}`,
  async () => (await target.allTextContents()).join("\n").trim() === expected,
);

// @tests_req StRS-MDOKFSTUDIO-FM-001#S1
test("FM-001 S1, the properties are read above the body and folded", async (t) => {
  const walk = await open(t, { files: fixtures(GROUP, "properties.md"), open: "properties.md" });
  if (!walk) return;
  const { page } = walk;
  const table = page.locator("table.okf-properties");
  const heading = page.locator("h1", { hasText: "Checklist" });

  const tableBox = await boxOf(table);
  // With the settings as they are delivered.
  // @tests_req SwRS-MDOKFSTUDIO-FM-002#S2
  assert.ok(tableBox.y + tableBox.height <= (await boxOf(heading)).y, "the table is above the body");
  assert.deepEqual(await rowNames(page), ["title", "owner", "priority", "tags"]);
  await textIs(value(page, "title"), "Release checklist");
  await textIs(value(page, "owner"), "platform");
  await textIs(value(page, "priority"), "2");
  assert.deepEqual(await row(page, "tags").locator("li").allTextContents(), ["release", "docs"]);

  const title = page.locator(".okf-properties-title");
  const toggle = title.locator("button[data-okf-frontmatter-toggle]");
  await toggle.click();

  await table.waitFor({ state: "hidden", timeout: TIMEOUT_MS });
  assert.ok(await title.isVisible(), "the title stays");
  assert.match(await title.textContent() ?? "", /Frontmatter properties/u);
  assert.ok(await toggle.isVisible(), "the toggle stays");
  assert.ok(await heading.isVisible(), "the body stays");
  assert.ok(await page.getByText("Text below the properties.").isVisible(), "the body stays");
});

// @tests_req StRS-MDOKFSTUDIO-FM-001#S2
test("FM-001 S2, a value changed in the text editor shows before the document is rendered again", async (t) => {
  const walk = await open(t, { files: { "release.md": slowDocument(RELEASE_FRONTMATTER) }, open: "release.md" });
  if (!walk) return;
  const { page } = walk;
  await textIs(value(page, "owner"), "platform");
  // The next render waits until the table has been read: how long a render takes decides nothing.
  const held = walk.holdRenders();
  try {
    const before = await renderIdentity(page);
    assert.ok(before, "the page shows a render");
    await page.evaluate(() => { (window as Window & { walkMark?: string }).walkMark = "set before the edit"; });
    // Read by the page in the frame where the new value appears.
    const appears = page.waitForFunction(() => {
      const shown = document.querySelector('tr[data-okf-field="owner"] [data-okf-value-display]')?.textContent;
      return shown?.trim() === "documentation" && {
        render: document.documentElement.getAttribute("data-sphinx-preview-request-id"),
        mark: (window as Window & { walkMark?: string }).walkMark,
      };
    }, undefined, { timeout: TIMEOUT_MS, polling: "raf" });

    await walk.replaceInEditor("owner: platform", "owner: documentation");

    const seen = await (await appears).jsonValue() as { render: string | null; mark: string | undefined };
    assert.equal(seen.render, before, "the table changed before the document was rendered again");
    assert.equal(seen.mark, "set before the edit", "the page was not loaded again");
    await until("the render of the edit to be held", () => held.held() === 1);
    held.release();
    await until("the render of the edit", async () => await renderIdentity(page) !== before);
    console.log(`FM-001 S2 on the bench: render ${before} before the edit and ${seen.render} when the new value `
      + `appeared, then ${await renderIdentity(page)}`);
  } finally {
    held.release();
  }
  await textIs(value(page, "owner"), "documentation");
  assert.equal(await page.evaluate(() => (window as Window & { walkMark?: string }).walkMark), "set before the edit");
});

// @tests_req StRS-MDOKFSTUDIO-FM-002#S1
test("FM-002 S1, the nearest schema is loaded, and an edit of it shows at the next edit", async (t) => {
  const schema = "typed/work/_schema/Task.schema.yaml";
  const walk = await open(t, {
    files: fixtures(GROUP, "typed/work/task.md", schema,
      "typed/work/_schema/shared.schema.yaml", "typed/_schema/Task.schema.yaml"),
    open: "typed/work/task.md",
    onDisk: true,
    watched: true,
  });
  if (!walk) return;
  const { page } = walk;

  await textIs(description(page, "title"), "What the task delivers.");
  // Taken from another file of the schema folder by `$ref`.
  await textIs(value(page, "priority"), "high");
  await textIs(description(page, "priority"), "How soon it is needed.");
  assert.match(await row(page, "priority").getAttribute("title") ?? "", /Allowed: low, high/u);

  await walk.saveFile(schema, (await walk.textOf(schema))
    .replace("What the task delivers.", "What the task ships."));
  // Longer than the analysis (300 ms) and the link check (150 ms) together.
  await page.waitForTimeout(1_000);
  await textIs(description(page, "title"), "What the task delivers.");

  await walk.replaceInEditor("Text of the task.", "Text of the task, due today.");

  await textIs(description(page, "title"), "What the task ships.");
});

// @tests_req StRS-MDOKFSTUDIO-FM-002#S2
test("FM-002 S2, a document without a type gets two columns and no schema", async (t) => {
  const walk = await open(t, {
    files: fixtures(GROUP, "untyped/notes.md", "untyped/_schema/Task.schema.yaml"),
    open: "untyped/notes.md",
    onDisk: true,
  });
  if (!walk) return;
  const { page } = walk;

  assert.deepEqual(await headings(page), ["Names", "Values"]);
  assert.deepEqual(await rowNames(page), ["title", "owner", "attendees"], "the keys in the order of the source");
  assert.equal(await page.locator("tr.okf-info-row").count(), 0);
  assert.doesNotMatch(await page.locator("section[data-okf-properties]").innerText(), /schema/iu);
  assert.equal(await row(page, "attendees").getAttribute("title") ?? "", "");
});

const STEPS = Array.from({ length: 30 }, (_unused, index) => `step_${String(index + 1).padStart(2, "0")}`);

const PROBLEM_DOCUMENT = [
  "---",
  "extra: not declared",
  "type: Task",
  "title: Ship the release",
  ...STEPS.map((step) => `${step}: done`),
  "count: two",
  "---",
  "",
  "# Task",
  "",
].join("\n");

const PROBLEM_SCHEMA = [
  "type: object",
  "properties:",
  "  type:",
  "    type: string",
  "  title:",
  "    type: string",
  ...STEPS.flatMap((step) => [`  ${step}:`, "    type: string"]),
  "  count:",
  "    type: integer",
  "    description: How many builds ran.",
  "",
].join("\n");

// @tests_req StRS-MDOKFSTUDIO-FM-003#S1
test("FM-003 S1, the fields follow the schema and the badge leads to the first problem", async (t) => {
  const walk = await open(t, {
    files: { "task.md": PROBLEM_DOCUMENT, "_schema/Task.schema.yaml": PROBLEM_SCHEMA },
    open: "task.md",
    onDisk: true,
    settings: { "markdownOkfSchemaStudio.frontmatter.strictAdditionalProperties": true },
  });
  if (!walk) return;
  const { page } = walk;

  assert.deepEqual(await headings(page), ["Name", "Value", "Description"]);
  assert.deepEqual(await rowNames(page), ["type", "title", ...STEPS, "count", "extra"]);
  await textIs(description(page, "count"), "How many builds ran.");
  const classOf = async (name: string): Promise<string> => await row(page, name).getAttribute("class") ?? "";
  assert.match(await classOf("count"), /\bokf-error\b/u);
  assert.match(await row(page, "count").getAttribute("title") ?? "", /must be integer/u);
  assert.match(await classOf("extra"), /\bokf-warning\b/u);
  assert.doesNotMatch(await classOf("title"), /\bokf-(?:error|warning)\b/u);
  await textIs(badge(page), "✖ 1 ⚠ 1");
  assert.ok((await boxOf(row(page, "count"))).y > page.viewportSize()!.height, "the marked row starts out of view");

  await badge(page).click();

  await until("the value of the first problem row to have the focus, in view", () => page.evaluate(() => {
    const focused = document.activeElement;
    if (!focused?.matches('tr[data-okf-field="count"] [data-okf-edit-cell="value"]')) return false;
    const box = focused.getBoundingClientRect();
    return box.top >= 0 && box.bottom <= window.innerHeight;
  }));
});

const FINDING_DOCUMENT = [
  "---",
  "type: Finding",
  "id: finding-7",
  "related: notes.md",
  "implemented_in_files:",
  "  - evidence/implementation.py",
  "---",
  "",
  "# Finding",
  "",
].join("\n");

const FINDING_SCHEMA = [
  "type: object",
  "properties:",
  "  type:",
  "    type: string",
  "  id:",
  "    type: string",
  "  related:",
  "    type: string",
  "    x-okf-link: { resolution: document-relative, syntax: plain }",
  "  implemented_in_files:",
  "    type: array",
  "    items:",
  "      type: string",
  "      x-okf-link:",
  "        resolution: document-relative",
  "        syntax: plain",
  "        basename_marker: '@implements_req'",
  "        id_marker: id",
  "        show_line_number: true",
  "",
].join("\n");

// @tests_req StRS-MDOKFSTUDIO-FM-004#S1
test("FM-004 S1, a link field is resolved, reached with the keyboard and followed", async (t) => {
  const walk = await open(t, {
    files: {
      "finding.md": FINDING_DOCUMENT,
      "_schema/Finding.schema.yaml": FINDING_SCHEMA,
      "evidence/implementation.py": "# setup\n# @implements_req finding-7\n",
      "notes.md": "# Notes\n",
      "other.md": "# Other\n",
    },
    open: "finding.md",
    onDisk: true,
  });
  if (!walk) return;
  const { page } = walk;
  const link = row(page, "implemented_in_files").locator("a.okf-frontmatter-link");
  const resolved = row(page, "implemented_in_files").locator('a[data-okf-link-status="valid"]');
  await resolved.waitFor({ timeout: TIMEOUT_MS });

  // Links that did not change keep their result: another link is changed, so all are checked again.
  await page.evaluate(() => {
    const states: string[] = [];
    const read = (): void => {
      const state = document.querySelector('tr[data-okf-field="implemented_in_files"] [data-okf-link-status]')
        ?.getAttribute("data-okf-link-status");
      if (state && states.at(-1) !== state) states.push(state);
    };
    read();
    new MutationObserver(read).observe(document.body, { subtree: true, childList: true, attributes: true });
    (window as Window & { walkStates?: string[] }).walkStates = states;
  });
  const states = (): Promise<string[]> =>
    page.evaluate(() => [...(window as Window & { walkStates?: string[] }).walkStates ?? []]);
  await walk.replaceInEditor("related: notes.md", "related: other.md");
  await until("the links to be pending, then resolved", async () => (await states()).length === 3);
  assert.deepEqual(await states(), ["valid", "pending", "valid"]);
  await textIs(row(page, "implemented_in_files").locator(".okf-link-line"), "line 2");

  const focused = (): Promise<boolean> => link.evaluate((element) => element === document.activeElement);
  for (let presses = 0; presses < 80 && !await focused(); presses += 1) await page.keyboard.press("Tab");
  assert.ok(await focused(), "the link is reached with Tab");
  const tooltip = page.locator('[role="tooltip"].sphinx-preview-link-tooltip');
  await tooltip.waitFor({ timeout: TIMEOUT_MS });
  assert.match(await tooltip.textContent() ?? "", /evidence\/implementation\.py/u);

  await link.click();

  await until("the file to open at the marker line", () => walk.host.shown.length > 0);
  assert.deepEqual(walk.host.shown, [{ file: "evidence/implementation.py", line: 1 }]);
});

// @tests_req StRS-MDOKFSTUDIO-FM-004#S2
test("FM-004 S2, a link to a missing file is said in its row and counted by the badge", async (t) => {
  const walk = await open(t, {
    files: { "broken.md": LINK_PROBLEM_DOCUMENT, "_schema/req.schema.yaml": LINK_PROBLEM_SCHEMA },
    open: "broken.md",
    onDisk: true,
  });
  if (!walk) return;
  const { page } = walk;

  await until("the row to say the file is missing", async () =>
    (await row(page, "implemented_in_files").innerText()).includes("File not found"));
  assert.equal(await badge(page).getAttribute("data-okf-errors"), "1");
  assert.equal(await badge(page).getAttribute("data-okf-warnings"), "0");
  await textIs(badge(page), "✖ 1");
});

// @tests_req StRS-MDOKFSTUDIO-FM-005#S1
test("FM-005 S1, a text field is edited in its cell and the table stays where it was", async (t) => {
  const walk = await open(t, {
    files: { "requirement.md": IN_PLACE_DOCUMENT, "_schema/req.schema.yaml": IN_PLACE_SCHEMA },
    open: "requirement.md",
    onDisk: true,
  });
  if (!walk) return;
  const { page } = walk;
  await editMode(page);
  await page.mouse.move(500, 500);
  await page.mouse.wheel(0, 60);
  await until("the page to be scrolled", async () => await page.evaluate(() => window.scrollY) >= 60);

  await valueCell(page, "title").click();
  const editor = valueCell(page, "title").locator("[data-okf-frontmatter-editor] textarea");
  await editor.waitFor({ timeout: TIMEOUT_MS });
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("Ship the next release");
  const table = page.locator("table.okf-properties");
  const before = await renderIdentity(page);
  const top = (await boxOf(table)).y;
  await page.keyboard.press("Enter");

  await until("the render of the save", async () => await renderIdentity(page) !== before);
  await textIs(value(page, "title"), "Ship the next release");
  await until("the editor to close", async () => await page.locator("[data-okf-frontmatter-editor]").count() === 0);
  assert.equal(walk.documentText(),
    IN_PLACE_DOCUMENT.replace("title: Write CSV output", "title: Ship the next release"));
  await drawn(page);
  const after = (await boxOf(table)).y;
  assert.ok(Math.abs(after - top) <= 3, `the table moved from ${top} to ${after}`);
});

// @tests_req StRS-MDOKFSTUDIO-FM-006#S1
test("FM-006 S1, a key is renamed and its comments are kept", async (t) => {
  const walk = await open(t, {
    files: { "requirement.md": RENAME_DOCUMENT, "_schema/req.schema.yaml": IN_PLACE_SCHEMA },
    open: "requirement.md",
    onDisk: true,
  });
  if (!walk) return;
  const { page } = walk;
  await editMode(page);

  await row(page, "summary").locator('[data-okf-edit-cell="name"]').click();
  const key = page.locator('input[aria-label="Frontmatter key summary"]');
  await key.fill("abstract");
  await key.press("Enter");

  await until("the table to show the new name", async () => (await rowNames(page)).includes("abstract"));
  assert.ok(!(await rowNames(page)).includes("summary"));
  assert.equal(walk.documentText(), RENAME_DOCUMENT.replace("summary:", "abstract:"));
});

const POSITION_SCHEMA = [
  "type: object",
  "properties:",
  "  type:",
  "    type: string",
  "  title:",
  "    type: string",
  "  status:",
  "    type: string",
  "  owner:",
  "    type: string",
  "  depends_on:",
  "    type: array",
  "    items:",
  "      type: string",
  "",
].join("\n");

// @tests_req StRS-MDOKFSTUDIO-FM-006#S2
test("FM-006 S2, a field added from an open editor is inserted where its row shows", async (t) => {
  const walk = await open(t, {
    files: { "position.md": POSITION_DOCUMENT, "_schema/req.schema.yaml": POSITION_SCHEMA },
    open: "position.md",
    onDisk: true,
  });
  if (!walk) return;
  const { page } = walk;
  await editMode(page);
  await valueCell(page, "title").click();
  await valueCell(page, "title").locator("[data-okf-frontmatter-editor]").waitFor({ timeout: TIMEOUT_MS });

  await page.locator("button[data-okf-frontmatter-operation='add']").click();
  // The list of a select opens natively and cannot be driven.
  await page.locator("select[aria-label='Frontmatter field to add']").selectOption("depends_on");

  // The editor of the new field opens by itself.
  await row(page, "depends_on").locator("[data-okf-frontmatter-editor]").waitFor({ timeout: TIMEOUT_MS });
  const names = await rowNames(page);
  assert.equal(names[names.indexOf("owner") + 1], "depends_on", names.join());
  assert.equal(walk.documentText(),
    POSITION_DOCUMENT.replace("owner: platform\n", "owner: platform\ndepends_on: []\n"));
});

// @tests_req StRS-MDOKFSTUDIO-FM-007#S1
test("FM-007 S1, a saved value changes nothing else in a CRLF document", async (t) => {
  const crlf = EDGE_DOCUMENT.replaceAll("\n", "\r\n");
  const walk = await open(t, {
    files: { "edge.md": crlf, "_schema/req.schema.yaml": EDGE_SCHEMA },
    open: "edge.md",
    onDisk: true,
  });
  if (!walk) return;
  const { page } = walk;
  assert.equal(walk.documentText(), crlf, "the document is open with its CRLF line endings");
  await editMode(page);

  await valueCell(page, "title").click();
  await valueCell(page, "title").locator("[data-okf-frontmatter-editor] textarea").waitFor({ timeout: TIMEOUT_MS });
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("Brake release X");
  await page.keyboard.press("Enter");

  await textIs(value(page, "title"), "Brake release X");
  await until("the editor to close", async () => await page.locator("[data-okf-frontmatter-editor]").count() === 0);
  assert.equal(walk.documentText(), crlf.replace(EDGE_TITLE, "title: Brake release X # trailing comment"));
});

// @tests_req SwRS-MDOKFSTUDIO-FM-003#S2
// @tests_req SwRS-MDOKFSTUDIO-FM-006#S6
// @tests_req SwRS-MDOKFSTUDIO-TRUST-001#S2
test("an untrusted workspace looks up no schema and keeps the fields editable", async (t) => {
  const walk = await open(t, {
    files: { "requirement.md": IN_PLACE_DOCUMENT, "_schema/req.schema.yaml": IN_PLACE_SCHEMA },
    open: "requirement.md",
    onDisk: true,
    trusted: false,
  });
  if (!walk) return;
  const { page } = walk;

  assert.deepEqual(await headings(page), ["Names", "Values"]);
  assert.equal(await page.locator("tr.okf-info-row").innerText(),
    "ℹ Schema validation requires a trusted workspace; showing generic frontmatter.");
  assert.equal(await badge(page).getAttribute("data-okf-infos"), "1");

  await editMode(page);
  await valueCell(page, "title").click();
  await valueCell(page, "title").locator("[data-okf-frontmatter-editor] textarea").waitFor({ timeout: TIMEOUT_MS });
});

const YAML_BOX_DOCUMENT = [
  "---",
  "tags:",
  "  area: brakes",
  "  level: high",
  "limits:",
  ...Array.from({ length: 25 }, (_unused, index) => `  limit_${index + 1}: ${index + 1}`),
  "---",
  "",
  "# Requirement",
  "",
].join("\n");

// @tests_req SwRS-MDOKFSTUDIO-FM-025#S6
test("without a schema, an object is edited as YAML in a box of at most 20 rows", async (t) => {
  const walk = await open(t, { files: { "tags.md": YAML_BOX_DOCUMENT }, open: "tags.md" });
  if (!walk) return;
  const { page } = walk;
  await editMode(page);

  await valueCell(page, "limits").click();
  const limits = page.getByRole("textbox", { name: "Frontmatter limits", exact: true });
  await limits.waitFor({ timeout: TIMEOUT_MS });
  assert.equal(await limits.getAttribute("rows"), "20", "25 lines of YAML");
  await page.keyboard.press("Escape");
  await limits.waitFor({ state: "detached", timeout: TIMEOUT_MS });

  await valueCell(page, "tags").click();
  const tags = page.getByRole("textbox", { name: "Frontmatter tags", exact: true });
  await tags.waitFor({ timeout: TIMEOUT_MS });
  assert.equal(await tags.inputValue(), "area: brakes\nlevel: high\n");
  const rows = Number(await tags.getAttribute("rows"));
  assert.ok(rows >= 2 && rows <= 20, `rows: ${rows}`);

  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.type("owner: platform");
  await page.keyboard.press("Enter");
  assert.equal(await tags.inputValue(), "area: brakes\nlevel: high\nowner: platform\n", "Enter adds a line");
  assert.equal(walk.documentText(), YAML_BOX_DOCUMENT, "Enter saves nothing");

  await page.keyboard.press("ControlOrMeta+Enter");
  await tags.waitFor({ state: "detached", timeout: TIMEOUT_MS });
  await until("the document to hold the new key", () => walk.documentText()
    === YAML_BOX_DOCUMENT.replace("  level: high\n", "  level: high\n  owner: platform\n"));
});

/**
 * A document of three link fields, `implemented` first. The table lists the schema's fields in its
 * order: `above` plain fields declared first push the links down.
 */
function linksSetup(above = 0): WalkSetup {
  const plain = Array.from({ length: above }, (_unused, index) => `plain_${index}`);
  const schema = [
    "type: object",
    "properties:",
    ...plain.flatMap((name) => [`  ${name}:`, "    type: string"]),
    ...["implemented", "related", "other"].flatMap((name) => [
      `  ${name}:`,
      "    type: string",
      "    x-okf-link: { resolution: document-relative, syntax: plain }",
    ]),
    "",
  ].join("\n");
  return {
    files: {
      "links.md": ["---", "type: note", ...plain.map((name) => `${name}: x`), "implemented: b.md",
        "related: a.md", "other: c.md", "---", "", "# Links", "", "First line", ""].join("\n"),
      "_schema/note.schema.yaml": schema,
      "a.md": "# A\n",
      "b.md": "# B\n",
      "c.md": "# C\n",
      "d.md": "# D\n",
    },
    open: "links.md",
    onDisk: true,
  };
}

const resolvedTo = (page: Page, name: string, file: string): Promise<void> => row(page, name)
  .locator('a[data-okf-link-status="valid"]', { hasText: file }).waitFor({ timeout: TIMEOUT_MS });

/** The body line `from` becomes `to` in the text editor, and the page shows the new render. */
async function editBody(walk: Walk, from: string, to: string): Promise<void> {
  const before = await renderIdentity(walk.page);
  await walk.replaceInEditor(from, to);
  await walk.page.getByText(to).waitFor({ timeout: TIMEOUT_MS });
  await until("a new render", async () => await renderIdentity(walk.page) !== before);
}

const linkTooltip = (page: Page): Locator => page.locator('[role="tooltip"].sphinx-preview-link-tooltip');

const hasFocus = (target: Locator): Promise<boolean> =>
  target.evaluate((element) => element === element.ownerDocument.activeElement);

async function tabTo(page: Page, target: Locator): Promise<void> {
  for (let presses = 0; presses < 80 && !await hasFocus(target); presses += 1) await page.keyboard.press("Tab");
  assert.ok(await hasFocus(target), "the link is reached with Tab");
}

// @tests_req SwRS-MDOKFSTUDIO-FM-016#S7
test("the link that has the keyboard keeps it, with its tooltip, when the page updates the table", async (t) => {
  const walk = await open(t, linksSetup());
  if (!walk) return;
  const { page } = walk;
  const link = row(page, "implemented").locator("a.okf-frontmatter-link");
  await resolvedTo(page, "implemented", "b.md");
  await tabTo(page, link);
  await linkTooltip(page).waitFor({ timeout: TIMEOUT_MS });
  const kept = async (when: string): Promise<void> => {
    await resolvedTo(page, "implemented", "b.md");
    await drawn(page);
    assert.ok(await hasFocus(link), `${when}, the link has the focus`);
    assert.equal(await linkTooltip(page).count(), 1, `${when}, one tooltip`);
    assert.match(await linkTooltip(page).textContent() ?? "", /b\.md/u);
  };

  // Another link's value changes in the text editor: the table is sent again.
  const first = await link.elementHandle();
  await walk.replaceInEditor("other: c.md", "other: d.md");
  await resolvedTo(page, "other", "d.md");
  assert.equal(await first?.evaluate((element) => element.isConnected), false, "the link was replaced");
  await kept("after a frontmatter edit");

  // The body changes: the content is patched, with a new table after the frontmatter edit, then
  // around the table left in place.
  await editBody(walk, "First line", "Changed line");
  await kept("after a body edit");
  const second = await link.elementHandle();
  await editBody(walk, "Changed line", "Last line");
  assert.equal(await second?.evaluate((element) => element.isConnected), true, "the link was left in place");
  await kept("after a second body edit");
});

// @tests_req SwRS-MDOKFSTUDIO-FM-016#S7
// @tests_req SwRS-MDOKFSTUDIO-FM-016#S8
test("a tooltip closed with Escape stays closed when the page updates the table", async (t) => {
  const walk = await open(t, linksSetup());
  if (!walk) return;
  const { page } = walk;
  const link = row(page, "implemented").locator("a.okf-frontmatter-link");
  await resolvedTo(page, "implemented", "b.md");
  await tabTo(page, link);
  await linkTooltip(page).waitFor({ timeout: TIMEOUT_MS });
  await drawn(page);
  await page.keyboard.press("Escape");
  await linkTooltip(page).waitFor({ state: "detached", timeout: TIMEOUT_MS });
  const closed = async (when: string): Promise<void> => {
    await resolvedTo(page, "implemented", "b.md");
    await drawn(page);
    assert.ok(await hasFocus(link), `${when}, the link has the focus`);
    assert.equal(await linkTooltip(page).count(), 0, `${when}, no tooltip`);
  };

  // Every link is resolving for a moment after this edit, the focused one included.
  await walk.replaceInEditor("other: c.md", "other: d.md");
  await resolvedTo(page, "other", "d.md");
  await closed("after a frontmatter edit");
  await editBody(walk, "First line", "Changed line");
  await closed("after a body edit");
  await editBody(walk, "Changed line", "Last line");
  await closed("after a second body edit");
});

// @tests_req SwRS-MDOKFSTUDIO-FM-016#S7
// @tests_req SwRS-MDOKFSTUDIO-FM-016#S8
test("a link out of view keeps its tooltip when its focus scrolls the page to it", async (t) => {
  const walk = await open(t, linksSetup(30));
  if (!walk) return;
  const { page } = walk;
  await page.setViewportSize({ width: 1000, height: 500 });
  const link = row(page, "implemented").locator("a.okf-frontmatter-link");
  await resolvedTo(page, "implemented", "b.md");
  await drawn(page);
  assert.ok((await boxOf(link)).y > 500, "the link starts out of view");

  await tabTo(page, link);
  await until("the page to have scrolled to the link", () => page.evaluate(() => window.scrollY > 0));
  await drawn(page);
  assert.equal(await linkTooltip(page).count(), 1, "the tooltip is still there");
  const at = await boxOf(link);
  const tip = await boxOf(linkTooltip(page));
  const gap = Math.min(Math.abs(tip.y - (at.y + at.height)), Math.abs(at.y - (tip.y + tip.height)));
  assert.ok(gap <= 9, `the tooltip is next to the link, ${gap} px away`);

  // A scroll of the reader still closes it, and an update of the table does not bring it back.
  await page.mouse.wheel(0, -2000);
  await linkTooltip(page).waitFor({ state: "detached", timeout: TIMEOUT_MS });
  await drawn(page);
  await walk.replaceInEditor("other: c.md", "other: d.md");
  await resolvedTo(page, "other", "d.md");
  await resolvedTo(page, "implemented", "b.md");
  await drawn(page);
  assert.ok(await hasFocus(link), "after the update, the link has the focus");
  assert.equal(await linkTooltip(page).count(), 0, "after the update, no tooltip");
});
