/**
 * Walks of the myst use cases on the walk bench (`bench.ts`): one test per use-case path, each from
 * its starting state to its final result, as the user goes through it. The fixtures are those of the
 * walks in VS Code (`test/integration/acceptance/myst.acceptance.ts`).
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as http from "node:http";
import type { AddressInfo } from "node:net";
import * as path from "node:path";
import { test, type TestContext } from "node:test";
import { pathToFileURL } from "node:url";

import type { Locator } from "playwright-core";

import { drawn, hintOver } from "../page/chromiumPage";
import { fixtures, openWalk, TIMEOUT_MS, until, type Walk } from "./bench";

const GROUP = "myst";
const CONTENT = "#sphinx-myst-preview-content";
const repository = path.resolve(__dirname, "../../..");

/**
 * Waits for the page to stand still: the load hint of the toolbar moves the content while it plays,
 * so two places read one after the other would not compare.
 */
async function still(walk: Walk | undefined): Promise<Walk | undefined> {
  if (!walk) return undefined;
  await drawn(walk.page);
  await hintOver(walk.page);
  return walk;
}

/** Opens a walk on the fixture `name`, with `beside` in the workspace too. */
const openFixture = async (t: TestContext, name: string, ...beside: string[]): Promise<Walk | undefined> =>
  still(await openWalk(t, { files: fixtures(GROUP, name, ...beside), open: name }));

/** The lines of the status region's list of warnings. */
const statusLines = (walk: Walk): Promise<string[]> =>
  walk.page.locator("[data-sphinx-preview-diagnostics] li").allTextContents();

const renderStatus = (walk: Walk): Promise<string | null> =>
  walk.page.locator("[data-sphinx-preview-status]").getAttribute("data-sphinx-preview-status");

/** Where an element is on screen; fails for one that is not shown. */
async function boxOf(target: Locator): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await target.boundingBox();
  assert.ok(box, `not shown: ${String(target)}`);
  return box;
}

/** The computed values of `properties` on an element, or on its pseudo element. */
const styleOf = (target: Locator, properties: readonly string[], pseudo?: string): Promise<string[]> =>
  target.evaluate((element, asked) => {
    const style = getComputedStyle(element, asked.pseudo);
    return asked.properties.map((property) => style.getPropertyValue(property));
  }, { properties, pseudo });

/** The left edge and the box of the last own text of an element: what the reader reads of it. */
const textRect = (target: Locator): Promise<{ left: number; top: number; bottom: number }> =>
  target.evaluate((element) => {
    const text = [...element.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim()).at(-1);
    if (!text) throw new Error(`no text in ${element.outerHTML.slice(0, 100)}`);
    const range = document.createRange();
    range.selectNodeContents(text);
    const { left, top, bottom } = range.getBoundingClientRect();
    return { left, top, bottom };
  });

const near = (actual: number, expected: number, what: string, tolerance = 1): void =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${what}: ${actual}, expected ${expected}`);

// @tests_req StRS-MDOKFSTUDIO-MYST-001#S1
test("a code directive with a file name, a caption, a start line and an emphasized line reads as written", async (t) => {
  const walk = await openFixture(t, "code-listing.md");
  if (!walk) return;
  const content = walk.page.locator(CONTENT);
  const name = content.locator(".myst-code-filename");
  const caption = content.locator("figcaption");
  const block = content.locator("figure > pre");
  assert.equal(await name.innerText(), "greet.py");
  assert.equal((await caption.innerText()).trim(), "A greeting function");

  const [captionBox, blockBox, nameBox] = [await boxOf(caption), await boxOf(block), await boxOf(name)];
  near(captionBox.y + captionBox.height, blockBox.y, "the caption bar ends where the block starts");
  near(captionBox.x, blockBox.x, "the bar starts with the block");
  near(captionBox.width, blockBox.width, "the bar is as wide as the block");

  const lines = await content.locator(".myst-code-line").evaluateAll((elements) => elements.map((element) => ({
    number: getComputedStyle(element, "::before").content,
    numberShown: getComputedStyle(element, "::before").display !== "none",
    text: (element.textContent ?? "").replace(/\n$/u, ""),
    background: getComputedStyle(element).backgroundColor,
    top: element.getBoundingClientRect().top,
  })));
  assert.deepEqual(lines.map((line) => line.text),
    ["def greet(name):", "    message = f\"Hello, {name}\"", "    return message"], "the code reads as written");
  assert.ok(nameBox.y + nameBox.height <= lines[0].top, "the file name is above the code");
  // The numbers are generated content that reads the line's number.
  assert.deepEqual(await content.locator(".myst-code-line").evaluateAll((elements) =>
    elements.map((element) => element.getAttribute("data-line-number"))), ["10", "11", "12"]);
  assert.ok(lines.every((line) => line.numberShown && /data-line-number|1[012]/u.test(line.number)),
    `the lines are not numbered: ${lines.map((line) => line.number).join(", ")}`);
  // `:emphasize-lines:` of the fixture names the second line.
  assert.equal(lines[0].background, lines[2].background);
  assert.notEqual(lines[1].background, lines[0].background, "the second line is not emphasized");
});

// @tests_req StRS-MDOKFSTUDIO-MYST-002#S1
test("a directive only a full build resolves shows as a muted placeholder with a warning", async (t) => {
  const walk = await openFixture(t, "unknown-directive.md");
  if (!walk) return;
  const placeholder = walk.page.locator(`${CONTENT} .myst-unresolved`);
  assert.deepEqual((await placeholder.innerText()).split("\n").map((line) => line.trim()).filter(Boolean),
    ["{autoclass} studio.Greeter", "The body of the directive."]);
  const after = walk.page.locator(`${CONTENT} > p`, { hasText: "The text after the directive." });
  await after.waitFor({ state: "visible" });
  assert.notDeepEqual(await styleOf(placeholder, ["color"]), await styleOf(after, ["color"]), "the placeholder is not muted");
  const warnings = await statusLines(walk);
  assert.equal(warnings.length, 1, warnings.join(" | "));
  assert.match(warnings[0], /unknown-directive\.md:3: Directive \{autoclass\} /u);
  assert.equal(await renderStatus(walk), "success");
});

// @tests_req StRS-MDOKFSTUDIO-MYST-002#S2
test("a fence the parser cannot build shows its source, and the rest of the document is drawn", async (t) => {
  const walk = await openFixture(t, "unfinished-tables.md");
  if (!walk) return;
  const blocks = walk.page.locator(`${CONTENT} > pre`);
  assert.equal(await blocks.count(), 2);
  assert.deepEqual((await blocks.nth(0).textContent())?.trimEnd().split("\n"),
    [":::{table} A caption with no table", "", ":::"], "the directive without a body shows its own lines");
  assert.equal((await blocks.nth(1).textContent())?.trimEnd(), "```{list-table} A list left open",
    "the fence left open shows only its opening line");
  const warnings = await statusLines(walk);
  assert.equal(warnings.length, 1, warnings.join(" | "));
  assert.match(warnings[0], /unfinished-tables\.md:7: Unclosed fence/u);
  await walk.page.locator(`${CONTENT} > h2`, { hasText: "Next section" }).waitFor({ state: "visible" });
  await walk.page.locator(`${CONTENT} > p`, { hasText: "The text after the heading." }).waitFor({ state: "visible" });
  assert.equal(await renderStatus(walk), "success");
});

// @tests_req StRS-MDOKFSTUDIO-MYST-003#S1
test("formulas are typeset with the fonts of the extension, and the page asks for nothing outside it", async (t) => {
  const walk = await openFixture(t, "math.md");
  if (!walk) return;
  const content = walk.page.locator(CONTENT);
  const inline = content.locator("> p", { hasText: "Euler wrote" });
  const role = content.locator("> p", { hasText: "The roots are" });
  const display = content.locator(".katex-display");
  assert.equal(await inline.locator(".katex").count(), 1, "the $...$ formula is not typeset");
  assert.equal(await role.locator(".katex").count(), 1, "the {math} role is not typeset");
  assert.equal(await display.count(), 2, "the $$ block and the {math} directive are not both typeset");
  for (const formula of [inline.locator(".katex-html"), role.locator(".katex-html"), display.nth(0), display.nth(1)]) {
    const box = await boxOf(formula);
    assert.ok(box.width > 0 && box.height > 0, "a formula takes no room");
  }
  const shown = await content.innerText();
  assert.doesNotMatch(shown, /\$|\{math\}|\\(?:sum|int|frac|sqrt|pm)/u, "the source of a formula shows");

  const fonts = await walk.page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].filter((font) => font.status === "loaded" && font.family.includes("KaTeX"))
      .map((font) => font.family.replace(/"/gu, ""));
  });
  for (const family of ["KaTeX_Main", "KaTeX_Math", "KaTeX_Size2"]) {
    assert.ok(fonts.includes(family), `the font ${family} is not loaded: ${fonts.join(", ")}`);
  }
  const outside = (): string[] =>
    walk.requests.filter((address) => !address.startsWith(`${walk.origin}/`) && !/^(?:data|blob):/u.test(address));
  assert.ok(walk.requests.some((address) => /\/out\/bundle\/.*KaTeX_Main.*\.woff2/u.test(address)),
    "no font came from the bundle");
  assert.deepEqual(outside(), [], "the page asked for something outside its own files");

  // The recorder of the page is proved by a deliberate request.
  const foreign = http.createServer((_request, response) => { response.end("foreign"); });
  await new Promise<void>((resolve) => foreign.listen(0, "127.0.0.1", resolve));
  t.after(() => { foreign.closeAllConnections(); foreign.close(); });
  const address = `http://127.0.0.1:${(foreign.address() as AddressInfo).port}/page`;
  await walk.page.goto(address);
  assert.deepEqual(outside(), [address]);
});

// @tests_req StRS-MDOKFSTUDIO-MYST-004#S1
test("syntax of an extension the conf.py does not enable is listed, and follows the conf.py", async (t) => {
  const read = (name: string): string =>
    fs.readFileSync(path.join(repository, "test", "integration", "fixtures", "mystconf", name), "utf8");
  const conf = read("conf.py");
  const walk = await openWalk(t, { files: { "doc.md": read("doc.md"), "conf.py": conf }, open: "doc.md" });
  if (!walk) return;
  const lines = walk.documentText().split(/\r?\n/u);
  const first = lines.indexOf(":::{note}");
  assert.ok(first >= 0 && lines.lastIndexOf(":::{note}") > first, "the fixture uses the colon fence twice");
  const problems = () => [...walk.host.problems.values()].flat();
  const expectReported = async (): Promise<void> => {
    await until("the warning to be listed", async () => (await statusLines(walk)).length === 1 && problems().length === 1);
    const [warning] = await statusLines(walk);
    assert.ok(warning.includes(`doc.md:${first + 1}: `) && warning.includes("colon_fence"), warning);
    const [entry] = problems();
    assert.deepEqual(entry.range,
      { start: { line: first, character: 0 }, end: { line: first, character: lines[first].length } });
    assert.equal(entry.severity, "warning");
    assert.match(entry.message, /colon_fence/u);
  };
  await expectReported();

  await walk.saveFile("conf.py", `${conf}\nmyst_enable_extensions = ["dollarmath", "colon_fence"]\n`);
  await until("the warning to go from the preview and the problems",
    async () => (await statusLines(walk)).length === 0 && problems().length === 0);

  await walk.saveFile("conf.py", conf);
  await expectReported();
});

// @tests_req StRS-MDOKFSTUDIO-MYST-004#S2
test("a banner counts the MyST syntax warnings of the conf.py on one line", async (t) => {
  const walk = await openFixture(t, "banner/banner.md", "banner/conf.py");
  if (!walk) return;
  const banner = walk.page.locator("[data-sphinx-preview-warning-banner]");
  await banner.waitFor({ state: "visible", timeout: TIMEOUT_MS });
  assert.equal(await renderStatus(walk), "success");
  assert.equal(await banner.count(), 1);
  const text = banner.locator("[data-sphinx-preview-warning-text]");
  assert.equal(await text.innerText(), "2 MyST syntax warnings from conf.py");
  const [textBox, problemsBox, closeBox] = [
    await boxOf(text),
    await boxOf(banner.getByRole("button", { name: "Open the Problems view to see the warnings" })),
    await boxOf(banner.getByRole("button", { name: "Close the warning" })),
  ];
  const lineHeight = await text.evaluate((element) => Number.parseFloat(getComputedStyle(element).lineHeight) || 24);
  assert.ok(textBox.height < 2 * lineHeight, "the count wraps");
  const middle = textBox.y + textBox.height / 2;
  for (const button of [problemsBox, closeBox]) {
    assert.ok(middle > button.y && middle < button.y + button.height, "the banner takes more than one line");
  }
});

// @tests_req StRS-MDOKFSTUDIO-MYST-005#S1
test("a labelled paragraph shows an anchor icon, and a reference to it leads there", async (t) => {
  const walk = await openFixture(t, "labels.md");
  if (!walk) return;
  const content = walk.page.locator(CONTENT);
  const labelled = content.locator("> p", { hasText: "This labelled paragraph" });
  const plain = content.locator("> p", { hasText: "This paragraph has no label." });
  const icon = labelled.locator(".okf-anchor");
  await icon.waitFor({ state: "visible" });
  assert.ok(Number((await styleOf(icon, ["opacity"]))[0]) < 1, "the icon is not faint");
  const text = await textRect(labelled);
  near(text.left, (await textRect(plain)).left, "the labelled paragraph starts where an unlabelled one does");
  const iconBox = await boxOf(icon);
  assert.ok(iconBox.x + iconBox.width <= text.left + 0.5, "the icon is not in the left margin");

  const link = content.getByRole("link", { name: "the install steps" });
  await link.scrollIntoViewIfNeeded();
  const inView = (): Promise<boolean> => labelled.evaluate((element) => {
    const { top, bottom } = element.getBoundingClientRect();
    return top >= 0 && bottom <= window.innerHeight;
  });
  assert.equal(await inView(), false, "the labelled paragraph is already in view at the reference");
  await link.click();
  await until("the labelled paragraph to come into view", inView);
});

// @tests_req StRS-MDOKFSTUDIO-MYST-005#S2
test("in edit mode the anchor icon renames its label in the source", async (t) => {
  const walk = await openFixture(t, "rename.md");
  if (!walk) return;
  const original = walk.documentText();
  const toggle = walk.page.locator("[data-sphinx-preview-edit-toggle]");
  if ((await toggle.getAttribute("data-edit-mode")) !== "on") await toggle.click();
  await walk.page.locator(`${CONTENT} .okf-anchor`).click();
  const popover = walk.page.getByRole("dialog", { name: "Rename label" });
  const field = popover.locator("input");
  await field.waitFor({ state: "visible", timeout: TIMEOUT_MS });
  assert.deepEqual(await field.evaluate((input: HTMLInputElement) =>
    [document.activeElement === input, input.value, input.selectionStart, input.selectionEnd]),
  [true, "old-name", 0, "old-name".length], "the field does not open with the name selected");
  await walk.page.keyboard.type("new-name");
  await walk.page.keyboard.press("Enter");
  const answer = popover.locator("[data-okf-label-rename-status]");
  await until("the field to say the label is renamed", async () => (await answer.innerText()).startsWith("Renamed."));
  assert.equal(await answer.innerText(), "Renamed. 1 use of \"old-name\" remain in this document.");
  assert.equal(walk.documentText(), original.replace("(old-name)=", "(new-name)="), "more than the label line changed");
  assert.equal(walk.documentChanges(), 1, "the rename is not one change of the document");
});

// @tests_req StRS-MDOKFSTUDIO-MYST-006#S1
test("a toctree lists its documents by title, heading or file name, and a click opens one", async (t) => {
  const walk = await openFixture(t, "toctree/index.md", "toctree/given.md", "toctree/headed.md", "toctree/plain.md");
  if (!walk) return;
  const links = walk.page.locator(`${CONTENT} .myst-toctree a`);
  assert.deepEqual(await links.allInnerTexts(), ["The given title", "The heading of the second document", "plain"]);
  assert.deepEqual(walk.host.openedLinks, []);
  await links.nth(1).click();
  await until("the host to be asked to open the document", () => walk.host.openedLinks.length > 0);
  assert.deepEqual(walk.host.openedLinks, [pathToFileURL(walk.pathOf("toctree/headed.md")).href]);
});

/** What an admonition panel shows of its kind. */
async function panelOf(panel: Locator): Promise<{ title: string; accent: string; titleColour: string; badge: number }> {
  const title = panel.locator("> .admonition-title");
  const [accent, barWidth] = await styleOf(panel, ["border-inline-start-color", "border-inline-start-width"]);
  assert.equal(barWidth, "4px", "the panel has no accent bar");
  const [badge] = await styleOf(title, ["width"], "::before");
  return { title: await title.innerText(), accent, titleColour: (await styleOf(title, ["color"]))[0], badge: Number.parseFloat(badge) };
}

// @tests_req StRS-MDOKFSTUDIO-MYST-007#S1
test("an admonition and the one nested in it are each drawn as a panel of their kind", async (t) => {
  const walk = await openFixture(t, "admonitions.md");
  if (!walk) return;
  const note = walk.page.locator(`${CONTENT} > aside`);
  const tip = note.locator("> aside");
  const [outer, inner] = [await panelOf(note), await panelOf(tip)];
  assert.equal(outer.title, "Note");
  assert.equal(inner.title, "Tip");
  for (const panel of [outer, inner]) {
    assert.equal(panel.titleColour, panel.accent, "the title is not in the colour of its panel");
    assert.ok(panel.badge > 0, "the title has no badge");
  }
  assert.notEqual(inner.accent, outer.accent, "the tip has the colour of the note");
  const bold = note.locator("> p strong");
  assert.equal(await bold.innerText(), "bold");
  assert.ok(Number((await styleOf(bold, ["font-weight"]))[0]) >= 600, "bold is not bold");
  assert.match(await tip.innerText(), /The tip is nested in the note\./u);
  const [noteBox, tipBox] = [await boxOf(note), await boxOf(tip)];
  assert.ok(tipBox.x > noteBox.x && tipBox.y > noteBox.y
    && tipBox.x + tipBox.width <= noteBox.x + noteBox.width && tipBox.y + tipBox.height <= noteBox.y + noteBox.height,
  "the tip is not inside the note");
});

// @tests_req StRS-MDOKFSTUDIO-MYST-007#S2
test("a pasted context tag is drawn as a panel titled with the tag", async (t) => {
  const walk = await openFixture(t, "context-tags.md");
  if (!walk) return;
  const panel = walk.page.locator(`${CONTENT} > aside`);
  assert.equal(await panel.count(), 1);
  assert.equal(await panel.locator("> .admonition-title").innerText(), "<context>");
  assert.equal(await panel.locator("> p strong").innerText(), "bold");
  assert.deepEqual(await panel.locator("> ul > li").allInnerTexts().then((texts) => texts.map((text) => text.trim())),
    ["one item", "another item"]);
  assert.match(await panel.innerText(), /The context holds bold words\./u);
  assert.equal((await styleOf(panel, ["border-inline-start-width"]))[0], "4px", "the panel is not drawn");
  await walk.page.locator(`${CONTENT} > p`, { hasText: "The paragraph after the tag." }).waitFor({ state: "visible" });
  assert.doesNotMatch(await walk.page.locator(CONTENT).innerText(), /<\/context>/u, "the closing tag shows");
});

// @tests_req StRS-MDOKFSTUDIO-MYST-008#S1
test("a grid lays its cards out in the columns the pane has room for", async (t) => {
  const walk = await openFixture(t, "grid.md");
  if (!walk) return;
  const cards = walk.page.locator(`${CONTENT} .myst-grid-card`);
  assert.equal(await cards.count(), 2);
  const grid = walk.page.locator(`${CONTENT} .myst-grid`);
  const expectColumns = async (columns: 1 | 2): Promise<void> => {
    const [first, second] = [await boxOf(cards.nth(0)), await boxOf(cards.nth(1))];
    if (columns === 2) {
      near(second.y, first.y, "the second card is on the row of the first");
      assert.ok(second.x >= first.x + first.width, "the cards are not side by side");
    } else {
      near(second.x, first.x, "the second card starts under the first");
      assert.ok(second.y >= first.y + first.height, "the cards are not one above the other");
    }
    assert.equal(await walk.page.evaluate(() =>
      document.documentElement.scrollWidth <= document.documentElement.clientWidth), true, "the page scrolls sideways");
  };
  // A wide pane: the breakpoint of two columns is a width of 640 px of the grid.
  await walk.page.setViewportSize({ width: 1000, height: 700 });
  assert.ok((await boxOf(grid)).width >= 640, "the wide pane is not wide");
  await expectColumns(2);
  for (const [index, word] of ["First", "Second"].entries()) {
    const parts = cards.nth(index).locator("> div");
    assert.deepEqual((await parts.allInnerTexts()).map((text) => text.trim()),
      [`${word} header`, `${word} card`, `${word} body`, `${word} footer`]);
    const tops = [];
    for (let part = 0; part < 4; part += 1) tops.push((await boxOf(parts.nth(part))).y);
    assert.deepEqual(tops, [...tops].sort((a, b) => a - b), "the parts are not one under the other");
  }
  await walk.page.setViewportSize({ width: 480, height: 700 });
  assert.ok((await boxOf(grid)).width < 640, "the narrow pane is not narrow");
  await expectColumns(1);
});

// @tests_req StRS-MDOKFSTUDIO-MYST-008#S2
test("a tab set shows the selected panel, and a click on a tab shows its panel", async (t) => {
  const walk = await openFixture(t, "tabs.md");
  if (!walk) return;
  const tabs = walk.page.locator(`${CONTENT} .myst-tab-list > [role="tab"]`);
  assert.deepEqual(await tabs.allInnerTexts(), ["Python", "Node", "Shell"]);
  const expectSelected = async (title: string): Promise<void> => {
    assert.deepEqual(await tabs.evaluateAll((elements) =>
      elements.filter((element) => element.getAttribute("aria-selected") === "true").map((element) => element.textContent)),
    [title]);
    const panels = walk.page.locator(`${CONTENT} [role="tabpanel"]:visible`);
    assert.deepEqual((await panels.allInnerTexts()).map((text) => text.trim()), [`The ${title} panel.`]);
  };
  await expectSelected("Node");
  await tabs.filter({ hasText: "Shell" }).click();
  await expectSelected("Shell");
});

// @tests_req StRS-MDOKFSTUDIO-MYST-009#S1
test("a figure shows its image at its width and alignment, with its caption", async (t) => {
  const walk = await openFixture(t, "figure.md", "figure.svg");
  if (!walk) return;
  const figure = walk.page.locator(`${CONTENT} figure`);
  const image = figure.getByRole("img", { name: "A yellow disc on a blue panel" });
  await until("the image to be decoded", () => image.evaluate((element: HTMLImageElement) =>
    element.complete && element.naturalWidth > 0));
  assert.equal(await figure.getAttribute("id"), "fig-disc");
  assert.match(await figure.locator("figcaption").innerText(), /A disc on a panel\./u);
  const column = await boxOf(walk.page.locator(`${CONTENT} > p`, { hasText: "The text after the figure." }));
  const shown = await boxOf(image);
  near(shown.width, column.width / 2, "the image is half as wide as the column", 2);
  near(shown.x + shown.width / 2, column.x + column.width / 2, "the image is centred", 2);
});

// @tests_req StRS-MDOKFSTUDIO-MYST-009#S2
test("table directives and a raw HTML table are all drawn as tables of one style", async (t) => {
  const walk = await openFixture(t, "tables.md");
  if (!walk) return;
  const tables = walk.page.locator(`${CONTENT} table`);
  assert.equal(await tables.count(), 4);
  const cells = await tables.evaluateAll((elements) => elements.map((element) =>
    [...(element as HTMLTableElement).rows].map((row) => [...row.cells].map((cell) => (cell.textContent ?? "").trim()))));
  assert.deepEqual(cells, [
    [["Name", "Count"], ["apple", "3"]],
    [["Name", "Count"], ["pear", "4"]],
    [["Name", "Count"], ["plum", "5"]],
    [["Name", "Count"], ["fig", "6"], ["7"]],
  ]);
  const BORDERS = ["border-top-width", "border-top-style", "border-top-color", "border-left-width", "border-left-style", "padding-top", "padding-left"];
  const HEADER = [...BORDERS, "background-color", "font-weight", "color"];
  const looks = [];
  for (let index = 0; index < 4; index += 1) {
    const table = tables.nth(index);
    looks.push({
      header: await styleOf(table.locator("th").first(), HEADER),
      cell: await styleOf(table.locator("tbody td").first(), BORDERS),
    });
  }
  assert.equal(looks[0].cell[1], "solid", "the cells have no border");
  for (const look of looks.slice(1)) assert.deepEqual(look, looks[0]);
  const merged = tables.nth(3).locator("td[rowspan=\"2\"]");
  const rows = tables.nth(3).locator("tbody tr");
  const [mergedBox, upper, lower] = [await boxOf(merged), await boxOf(rows.nth(0)), await boxOf(rows.nth(1))];
  near(mergedBox.height, upper.height + lower.height, "the merged cell covers two rows", 2);
});

// @tests_req StRS-MDOKFSTUDIO-MYST-010#S1
test("a definition list and the text roles are typeset", async (t) => {
  const walk = await openFixture(t, "roles.md");
  if (!walk) return;
  const content = walk.page.locator(CONTENT);
  const [term, definition] = [content.locator("dt"), content.locator("dd")];
  assert.equal(await term.innerText(), "Term");
  assert.equal(await definition.innerText(), "The definition of the term.");
  const [termBox, definitionBox] = [await boxOf(term), await boxOf(definition)];
  assert.ok(definitionBox.y >= termBox.y + termBox.height - 1, "the definition is not under its term");
  assert.ok((await textRect(definition)).left > (await textRect(term)).left, "the definition is not indented");

  const line = content.locator("> p", { hasText: "Water is" });
  const text = await textRect(line);
  const [low, high] = [await boxOf(line.locator("sub")), await boxOf(line.locator("sup"))];
  assert.equal(await line.locator("sub").innerText(), "2");
  assert.equal(await line.locator("sup").innerText(), "th");
  assert.ok(low.y + low.height > text.bottom, "the subscript is not below the line");
  assert.ok(high.y < text.top, "the superscript is not above the line");

  const abbreviation = content.locator("abbr");
  assert.equal(await abbreviation.innerText(), "HR");
  assert.equal(await abbreviation.getAttribute("title"), "Heart Rate");

  const key = content.locator("kbd");
  assert.equal(await key.innerText(), "Ctrl+S");
  const [style, top, bottom] = await styleOf(key, ["border-top-style", "border-top-width", "border-bottom-width"]);
  assert.equal(style, "solid", "the key has no border");
  assert.ok(Number.parseFloat(bottom) > Number.parseFloat(top), "the key has no key cap edge");
});
