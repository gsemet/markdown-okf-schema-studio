/**
 * What a reader sees at the end of each path of the gfm use cases, read in the shown page: text,
 * position, size and computed style. The walk on the walk bench and the acceptance in VS Code of a
 * path open the same fixture and call the same function, so the two cannot drift apart.
 */
import * as assert from "node:assert/strict";
import type { Frame, Page } from "playwright-core";

/** The page of the walk bench, or the frame of the preview in VS Code. */
type ShownPage = Page | Frame;

const CONTENT = "#sphinx-myst-preview-content";

/** The body of the first fence of `language` in `source`, without its last line ending. */
function fenceBody(source: string, language: string): string {
  const body = new RegExp(`\`\`\`${language}\\r?\\n([\\s\\S]*?)\\r?\\n\`\`\``, "u").exec(source)?.[1];
  assert.ok(body, `the fixture holds no ${language} fence`);
  return body.replace(/\r\n/gu, "\n");
}

/** Path "read highlighted code": `read-code.md` holds a python fence of three lines. */
export async function assertReadsHighlightedCode(shown: ShownPage, source: string): Promise<void> {
  const block = shown.locator(`${CONTENT} pre > code`);
  await block.locator(".myst-code-line").first().waitFor();
  const read = await block.evaluate((code) => {
    const colourOf = (part: string): string | undefined => {
      const nodes = document.createTreeWalker(code, NodeFilter.SHOW_TEXT);
      for (let node = nodes.nextNode(); node !== null; node = nodes.nextNode()) {
        if (node.nodeValue?.includes(part) === true && node.parentElement) {
          return getComputedStyle(node.parentElement).color;
        }
      }
      return undefined;
    };
    return {
      plain: getComputedStyle(code).color,
      keyword: colourOf("def"),
      string: colourOf("hello"),
      number: colourOf("3"),
      comment: colourOf("Greet the reader"),
      text: code.textContent ?? "",
      numbers: Array.from(code.querySelectorAll(".myst-code-line"), (line) => {
        const number = getComputedStyle(line, "::before");
        return { shown: number.content, width: parseFloat(number.width), indent: parseFloat(getComputedStyle(line).paddingInlineStart) };
      }),
    };
  });

  const colours = [read.keyword, read.string, read.number, read.comment];
  assert.equal(new Set(colours).size, 4, `the keyword, string, number and comment are not four colours: ${colours.join(", ")}`);
  for (const colour of colours) {
    assert.ok(colour !== undefined && colour !== read.plain, `a token keeps the plain code colour ${read.plain}`);
  }
  assert.equal(read.text.replace(/\n$/u, ""), fenceBody(source, "python"), "the block does not read as the source, without numbers");
  assert.deepEqual(read.numbers.map((line) => line.shown), ['"1"', '"2"', '"3"'], "the lines are not numbered from 1");
  for (const line of read.numbers) {
    assert.ok(line.width > 0 && line.indent >= line.width, `a line number has no room beside its line: ${JSON.stringify(line)}`);
  }
}

/** The leading hue of a computed colour, `rgb(...)` or `color(srgb ...)`: its red, green, blue come first. */
function hue(colour: string): "red" | "green" | "other" {
  const [red = 0, green = 0, blue = 0] = (colour.match(/[\d.]+/gu) ?? []).map(Number);
  if (green > red && green > blue) return "green";
  return red > green && red > blue ? "red" : "other";
}

/** Path "review a diff":`review-diff.md` holds an added line, a deleted line and a context line. */
export async function assertReadsDiff(shown: ShownPage, source: string): Promise<void> {
  const block = shown.locator(`${CONTENT} pre`);
  await block.locator(".myst-code-line").first().waitFor();
  const read = await block.evaluate((pre) => {
    const content = pre.closest("#sphinx-myst-preview-content") as HTMLElement;
    const room = getComputedStyle(content);
    const panel = getComputedStyle(pre);
    return {
      column: content.clientWidth - parseFloat(room.paddingLeft) - parseFloat(room.paddingRight),
      width: pre.getBoundingClientRect().width,
      radius: panel.borderTopLeftRadius,
      border: panel.borderTopWidth,
      lines: Array.from(pre.querySelectorAll(".myst-code-line"), (line) => {
        const style = getComputedStyle(line);
        return {
          text: (line.textContent ?? "").replace(/\n$/u, ""),
          tint: style.backgroundColor,
          edge: parseFloat(style.borderInlineStartWidth),
          edgeColour: style.borderInlineStartColor,
          width: line.getBoundingClientRect().width,
        };
      }),
    };
  });

  assert.deepEqual(read.lines.map((line) => line.text), fenceBody(source, "diff").split("\n"),
    "a line lost its text or its marker");
  const [added, deleted, context] = read.lines;
  const untinted = "rgba(0, 0, 0, 0)";
  for (const line of [added, deleted]) {
    assert.notEqual(line.tint, untinted, `the line "${line.text}" has no tint`);
    assert.ok(line.edge > 0, `the line "${line.text}" has no edge`);
  }
  assert.deepEqual({ tint: hue(added.tint), edge: hue(added.edgeColour) }, { tint: "green", edge: "green" },
    `the addition "${added.text}" is not green`);
  assert.deepEqual({ tint: hue(deleted.tint), edge: hue(deleted.edgeColour) }, { tint: "red", edge: "red" },
    `the deletion "${deleted.text}" is not red`);
  assert.deepEqual({ tint: context.tint, edge: context.edge }, { tint: untinted, edge: 0 }, "the context line is marked");
  assert.ok(Math.abs(read.width - read.column) <= 1, `the panel is ${read.width}px wide in a column of ${read.column}px`);
  for (const line of read.lines) {
    assert.ok(line.width >= read.width - 3, `the line "${line.text}" does not span the panel: ${line.width}px of ${read.width}px`);
  }
  // The default: the panel sits on the dark code background, as every code block does.
  assert.deepEqual({ radius: read.radius, border: read.border }, { radius: "4px", border: "1px" });
}

/** The attributes of the two links of the first paragraph of `paste-link-table.md`, and their texts. */
async function readPastedLinks(shown: ShownPage): Promise<Array<{ text: string; attributes: Record<string, string> }>> {
  return shown.locator(`${CONTENT} p`, { hasText: "The plan is at" }).locator("a").evaluateAll((links) =>
    links.map((link) => ({
      text: link.textContent ?? "",
      attributes: Object.fromEntries(Array.from(link.attributes, (attribute) => [attribute.name, attribute.value])),
    })));
}

/** Path "paste a link and a table": `paste-link-table.md`. */
export async function assertReadsPastedProse(shown: ShownPage): Promise<void> {
  await shown.locator(`${CONTENT} table`).waitFor();
  const [bare, written, ...others] = await readPastedLinks(shown);
  assert.deepEqual(others, [], "the paragraph holds more than the two links");
  assert.equal(bare.text, "https://example.com/plan", "the bare address is not a link");
  assert.equal(written.text, "behind this link");
  assert.equal(bare.attributes.href, "https://example.com/plan");
  assert.deepEqual(bare.attributes, written.attributes, "the bare address and the written link differ");

  const read = await shown.locator(CONTENT).evaluate((content) => {
    const struck = Array.from(content.querySelectorAll("p *"))
      .filter((element) => getComputedStyle(element).textDecorationLine.includes("line-through"))
      .map((element) => element.textContent);
    const reference = content.querySelector<HTMLAnchorElement>("p sup a");
    const target = reference === null ? null : document.getElementById((reference.getAttribute("href") ?? "").slice(1));
    return {
      struck,
      reference: reference?.textContent?.trim(),
      footnote: target?.textContent?.replace(/\s+/gu, " ").trim(),
      tildes: (content.textContent ?? "").includes("~~"),
      columns: Array.from(content.querySelectorAll("table tr"), (row) =>
        Array.from(row.children, (cell) => getComputedStyle(cell).textAlign)),
    };
  });
  assert.deepEqual(read.struck, ["old date"], "the old date is not the struck text");
  assert.equal(read.tildes, false, "tildes are left in the text");
  assert.ok(read.reference, "the paragraph has no footnote reference");
  assert.match(read.footnote ?? "", /The new date is Friday\./u, "the reference does not lead to the footnote text");
  assert.equal(read.columns.length, 3, "the table has not its three rows");
  for (const row of read.columns) {
    assert.deepEqual(row, ["left", "center", "right"], "a column is not aligned as its delimiter says");
  }
}

/** Path "alerts and raw HTML tables": `alerts-raw-table.md`. */
export async function assertReadsAlertAndRawTable(shown: ShownPage): Promise<void> {
  await shown.locator(`${CONTENT} table`).waitFor();
  const read = await shown.locator(CONTENT).evaluate((content) => {
    const panel = content.querySelector<HTMLElement>(".admonition");
    const title = panel?.querySelector<HTMLElement>(".admonition-title");
    const look = panel ? getComputedStyle(panel) : undefined;
    const cells = Array.from(content.querySelectorAll<HTMLTableCellElement>("table th, table td"), (cell) => {
      const box = cell.getBoundingClientRect();
      const style = getComputedStyle(cell);
      return {
        text: (cell.textContent ?? "").trim(), left: box.left, right: box.right, top: box.top, bottom: box.bottom,
        colour: style.color, background: style.backgroundColor,
      };
    });
    return {
      title: title?.innerText.trim(),
      body: panel?.innerText.replace(title?.innerText ?? "", "").trim(),
      edge: look ? parseFloat(look.borderInlineStartWidth) : 0,
      marker: (content.textContent ?? "").includes("[!NOTE]"),
      quotes: content.querySelectorAll("blockquote").length,
      cells: Object.fromEntries(cells.map((cell) => [cell.text, cell])),
    };
  });

  assert.equal(read.title, "Note", "the panel is not titled Note");
  assert.equal(read.body, "Keep the ledger closed while it syncs.");
  assert.ok(read.edge > 0, "the alert is not drawn as a panel");
  assert.equal(read.marker, false, "the alert marker is left in the text");
  assert.equal(read.quotes, 0, "a plain block quote is left");

  const cell = (text: string) => {
    assert.ok(read.cells[text], `the table has no cell "${text}"`);
    return read.cells[text];
  };
  const near = (actual: number, expected: number): boolean => Math.abs(actual - expected) <= 1.5;
  const [wide, tall, night, day] = ["Depot and shift", "North", "Night", "Day"].map(cell);
  assert.ok(near(wide.left, tall.left) && near(wide.right, night.right), "the header cell does not span its two columns");
  assert.ok(near(tall.top, night.top) && near(tall.bottom, day.bottom), "the first cell does not span its two rows");
  assert.deepEqual({ colour: cell("Late").colour, background: cell("Late").background },
    { colour: "rgb(176, 0, 32)", background: "rgb(255, 242, 204)" }, "the cell has not the colours of the source");
}

const COPY_BUTTON = "[data-sphinx-preview-code-copy]";

/**
 * Path "copy a code sample", before the click: the button of the pointed block sits in the block's
 * top-right corner and reads "Copy code".
 */
export async function assertCopyButtonInCorner(shown: ShownPage): Promise<void> {
  const button = shown.locator(COPY_BUTTON);
  await button.waitFor({ state: "visible" });
  assert.equal(await button.getAttribute("aria-label"), "Copy code");
  const block = await shown.locator(`${CONTENT} pre`).first().boundingBox();
  const box = await button.boundingBox();
  assert.ok(block && box, "the block or its button is not drawn");
  const right = block.x + block.width - (box.x + box.width);
  const top = box.y - block.y;
  assert.ok(right >= 0 && right <= 10 && top >= 0 && top <= 10,
    `the button is not in the top-right corner of the block: ${right}px from its right, ${top}px from its top`);
}

/**
 * Path "copy a code sample" by the keyboard: the pointer leaves the block and its button goes; Tab
 * reaches the block, which shows the button again, and one more Tab and Enter copy the code.
 */
export async function assertCopiesByKeyboard(
  shown: ShownPage,
  keyboard: Page["keyboard"],
  clipboard: { empty(): Promise<void>; read(): Promise<string> },
  code: string,
): Promise<void> {
  const button = shown.locator(COPY_BUTTON);
  const block = shown.locator(`${CONTENT} pre`).first();
  const heading = shown.locator(`${CONTENT} h1`);
  await heading.hover();
  await button.waitFor({ state: "hidden" });
  // The reader's place in the document: the title above the block, whose fold button comes first.
  await heading.click();
  const focused = (): Promise<boolean> => block.evaluate((pre) => pre === document.activeElement);
  for (let press = 0; press < 3 && !await focused(); press++) await keyboard.press("Tab");
  assert.equal(await focused(), true, "Tab does not reach the block");
  await button.waitFor({ state: "visible" });
  await clipboard.empty();
  await keyboard.press("Tab");
  assert.equal(await button.evaluate((control) => control === document.activeElement), true, "Tab does not reach the button");
  await keyboard.press("Enter");
  const end = Date.now() + 20_000;
  while (await clipboard.read() !== code || await button.getAttribute("aria-label") !== "Copied") {
    assert.ok(Date.now() < end, `Enter does not copy: the clipboard holds ${JSON.stringify(await clipboard.read())}`);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}
