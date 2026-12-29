/**
 * Auto width after a content update, in Chromium on the real preview (CR 543): a wide element that
 * nothing changed is not measured again, every other one is, and the widths are those of a full load.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

import type { Page } from "playwright-core";

import { planContentPatch } from "../../src/core/preview/contentPatch";
import { buildPage, drawn, hintOver, launch, openPage, TIMEOUT_MS } from "./chromiumPage";
import { png } from "./pngFixture";

const row = (cell: (column: number) => string): string => `| ${Array.from({ length: 9 }, (_, i) => cell(i)).join(" | ")} |`;
const table = (name: string): string => [
  row((i) => `${name} column ${i}`), row(() => "---"), row((i) => `\`${name}_long_identifier_${i}\``),
].join("\n");
const CODE = `\`\`\`text\n${"a_line_of_code_much_wider_than_the_column ".repeat(3)}\n\`\`\``;
// Long enough to scroll from the start: a scroll bar that appears narrows the pane, and all is measured.
const TAIL = Array.from({ length: 30 }, (_, i) => `Closing paragraph ${i}.`).join("\n\n");
const body = (second: string): string =>
  ["# Title", "Intro.", table("first"), "Between.", table(second), "More.", CODE, TAIL].join("\n\n") + "\n";

/** The wide marks of the page's candidates, with the widths they were given. */
const widths = (page: Page): Promise<string[]> => page.evaluate(() =>
  [...document.querySelectorAll<HTMLElement>("#sphinx-myst-preview-content > :is(table, pre)")].map((element) => [
    element.tagName, element.hasAttribute("data-sphinx-preview-wide"),
    element.style.getPropertyValue("--sphinx-preview-breakout"),
    element.style.getPropertyValue("--sphinx-preview-breakout-shift"), element.offsetWidth,
  ].join(" ")));

/** Which candidates (by their place among them) were measured since the last call. */
const measured = (page: Page): Promise<number[]> => page.evaluate(() => {
  const seen = (window as unknown as { __measured: Set<Element> }).__measured;
  const candidates = [...document.querySelectorAll("#sphinx-myst-preview-content > :is(table, pre)")];
  const places = candidates.flatMap((element, place) => (seen.has(element) ? [place] : []));
  seen.clear();
  return places;
});

/** Lets the layout passes that a change of height starts run to their end. */
const rest = async (page: Page): Promise<void> => {
  for (let turn = 0; turn < 5; turn += 1) await drawn(page);
};

const auto = async (page: Page): Promise<void> => {
  await page.evaluate(() => document.querySelector<HTMLElement>("[data-sphinx-preview-width-toggle]")!.click());
  await rest(page);
};

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-022#S6
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-043#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-047#S7
test("Auto measures again only what a content update changed, and everything when its surroundings change",
  { timeout: 120_000 }, async (t) => {
    const oldPath = await buildPage(body("second"));
    const oldHtml = fs.readFileSync(oldPath, "utf8");
    const newText = body("changed_and_much_longer_second").replace("Intro.", "Intro.\n\nAn added paragraph.");
    const newPath = await buildPage(newText, undefined, oldPath);
    const patch = planContentPatch(oldHtml, fs.readFileSync(newPath, "utf8"))!;
    const browser = await launch(t);
    if (!browser) return;
    try {
      const page = await openPage(browser, oldPath);
      await auto(page);
      assert.deepEqual((await widths(page)).map((line) => line.split(" ")[1]), ["true", "true", "true"]);
      await page.evaluate(() => {
        const seen = new Set<Element>();
        Object.assign(window, { __measured: seen });
        new MutationObserver((records) => records.forEach((record) => seen.add(record.target as Element))).observe(
          document.getElementById("sphinx-myst-preview-content")!,
          { subtree: true, attributes: true, attributeFilter: ["data-sphinx-preview-measuring"] });
      });
      await page.evaluate((contentHtml) => {
        const ready = (window as unknown as { __posted: Array<Record<string, unknown>> }).__posted
          .find((message) => message.type === "previewReady")!;
        window.dispatchEvent(new MessageEvent("message", { data: {
          type: "previewContentPatch", documentId: ready.documentId, revision: ready.revision, requestId: ready.requestId,
          next: { revision: 2, requestId: 2 }, contentHtml, status: "success", label: "ok", diagnostics: [],
        } }));
      }, patch.contentHtml);
      await page.waitForFunction(() => document.getElementById("sphinx-myst-preview-content")!
        .textContent!.includes("An added paragraph."), undefined, { timeout: TIMEOUT_MS });
      await rest(page);
      assert.deepEqual(await measured(page), [1], "only the table that changed");
      const full = await openPage(browser, newPath);
      await auto(full);
      assert.deepEqual(await widths(page), await widths(full), "as a full load of the new text");

      // A change inside one table, seen at the next layout pass (here: a change of height).
      const grow = () => page.evaluate(() => {
        const spacer = document.createElement("div");
        spacer.style.height = "50px";
        document.getElementById("sphinx-myst-preview-content")!.append(spacer);
      });
      // A comment highlight around words of a cell is the same content.
      await page.evaluate(() => {
        const cell = document.querySelector("#sphinx-myst-preview-content td code")!.firstChild as Text;
        const mark = document.createElement("mark");
        mark.setAttribute("data-okf-comment-thread", "t_00000001");
        const range = document.createRange();
        range.setStart(cell, 1);
        range.setEnd(cell, 5);
        range.surroundContents(mark);
      });
      await grow();
      await rest(page);
      assert.deepEqual(await measured(page), [], "no candidate");

      await page.evaluate(() => { document.querySelector("#sphinx-myst-preview-content td")!.append(" more"); });
      await grow();
      await rest(page);
      assert.deepEqual(await measured(page), [0], "only the table whose text changed");

      // An image takes its comment highlight as attributes on itself: still the same content.
      await page.evaluate(() => { document.querySelector("#sphinx-myst-preview-content td")!.append(document.createElement("img")); });
      await grow();
      await rest(page);
      assert.deepEqual(await measured(page), [0], "an added image");
      await page.evaluate(() => {
        const image = document.querySelector("#sphinx-myst-preview-content td img")!;
        for (const [name, value] of [["data-okf-comment-thread", "t_00000001"], ["data-okf-comment-resolved", "true"],
          ["tabindex", "0"], ["role", "button"], ["aria-haspopup", "dialog"]]) image.setAttribute(name!, value!);
      });
      await grow();
      await rest(page);
      assert.deepEqual(await measured(page), [], "a highlighted image");

      // A code block takes it the same way, and keeps its own tab stop: still the same content.
      await page.evaluate(() => {
        const block = document.createElement("pre");
        block.setAttribute("tabindex", "0");
        document.querySelector("#sphinx-myst-preview-content td")!.append(block);
      });
      await grow();
      await rest(page);
      assert.deepEqual(await measured(page), [0], "an added code block");
      await page.evaluate(() => {
        const block = document.querySelector("#sphinx-myst-preview-content td pre")!;
        for (const [name, value] of [["data-okf-comment-thread", "t_00000001"], ["data-okf-comment-resolved", "true"],
          ["role", "button"], ["aria-haspopup", "dialog"]]) block.setAttribute(name!, value!);
      });
      await grow();
      await rest(page);
      assert.deepEqual(await measured(page), [], "a highlighted code block");

      // A style sheet added to the head, as a theme does: nothing is kept.
      await page.evaluate(() => {
        const style = document.createElement("style");
        style.textContent = "#sphinx-myst-preview-content td { padding-inline: 20px; }";
        document.head.append(style);
      });
      await grow();
      await rest(page);
      assert.deepEqual(await measured(page), [0, 1, 2], "every candidate");

      // An attribute of the root, as a theme or a mode of the page: nothing is kept.
      await page.evaluate(() => document.documentElement.setAttribute("data-a-mode", "on"));
      await grow();
      await rest(page);
      assert.deepEqual(await measured(page), [0, 1, 2], "every candidate");

      // A narrower pane: nothing is kept.
      await page.setViewportSize({ width: 700, height: 600 });
      await rest(page);
      assert.deepEqual(await measured(page), [0, 1, 2], "every candidate");
    } finally {
      await browser.close();
    }
  });

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-022#S6
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-022#S10
test("Auto measures an image paragraph again when its second image changes to a wider one",
  { timeout: 120_000 }, async (t) => {
    // The renderer keeps an image only when its file exists: the folder is made first, then the page.
    const folder = await buildPage("A page whose folder takes the pictures.\n");
    const files: Record<string, number> = { "first.png": 300, "second.png": 300, "second-wide.png": 1500 };
    for (const [name, width] of Object.entries(files)) fs.writeFileSync(path.join(path.dirname(folder), name), png(width, 100));
    const pagePath = await buildPage(["# Title", "![first](first.png) ![second](second.png)", TAIL].join("\n\n") + "\n", undefined, folder);
    const browser = await launch(t);
    if (!browser) return;
    try {
      const page = await openPage(browser, pagePath);
      await auto(page);
      const read = (): Promise<{ wide: boolean; breakout: string; width: number; column: number }> => page.evaluate(() => {
        const content = document.getElementById("sphinx-myst-preview-content")!;
        const paragraph = [...content.querySelectorAll<HTMLElement>(":scope > p")].find((candidate) => candidate.querySelector("img"))!;
        const style = getComputedStyle(content);
        return {
          wide: paragraph.hasAttribute("data-sphinx-preview-wide"),
          breakout: paragraph.style.getPropertyValue("--sphinx-preview-breakout"),
          width: paragraph.getBoundingClientRect().width,
          column: content.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
        };
      });
      assert.equal((await read()).wide, false, "two narrow images fit the column");
      await page.evaluate(() => {
        const second = document.querySelector<HTMLImageElement>('#sphinx-myst-preview-content img[alt="second"]')!;
        second.src = second.src.replace("second.png", "second-wide.png");
      });
      await page.waitForFunction(() => document.querySelector<HTMLImageElement>('#sphinx-myst-preview-content img[alt="second"]')!
        .naturalWidth === 1500, undefined, { timeout: TIMEOUT_MS });
      await rest(page);
      const after = await read();
      assert.equal(after.wide, true, "the paragraph is measured again and widens to its second image");
      assert.ok(Math.abs(after.width - (after.column + Number.parseInt(after.breakout, 10))) <= 1, `${after.width} is the column plus its breakout`);
    } finally {
      await browser.close();
    }
  });

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-022#S11
test("Auto adds the probes of all tables before it reads one, and serialises once an element that did not change",
  { timeout: 120_000 }, async (t) => {
    const pagePath = await buildPage(body("second"));
    const browser = await launch(t);
    if (!browser) return;
    try {
      const page = await openPage(browser, pagePath);
      // The load hint of the toolbar runs layout passes while it opens and closes: counted from a page at rest.
      await hintOver(page);
      await rest(page);
      await page.evaluate(() => {
        const probes: string[] = [];
        // A serialisation reads the attributes of the element once. A layout pass runs in one go, so the
        // readings made before the next microtask are those of one pass.
        const passes: string[][] = [];
        let pass: string[] | undefined;
        Object.assign(window, { __probes: probes, __passes: passes });
        const isProbe = (node: Node): boolean => node.nodeName === "SPAN" && /^0+$/u.test(node.textContent ?? "");
        const append = Node.prototype.appendChild;
        Node.prototype.appendChild = function <T extends Node>(this: Node, child: T): T {
          if (isProbe(child)) probes.push("added");
          return append.call(this, child) as T;
        };
        const rect = Element.prototype.getBoundingClientRect;
        Element.prototype.getBoundingClientRect = function (this: Element): DOMRect {
          if (isProbe(this)) probes.push("read");
          return rect.call(this);
        };
        const attributes = Object.getOwnPropertyDescriptor(Element.prototype, "attributes")!.get!;
        Object.defineProperty(Element.prototype, "attributes", {
          configurable: true,
          get(this: Element) {
            if (this.parentElement?.id === "sphinx-myst-preview-content") {
              if (!pass) {
                passes.push(pass = []);
                queueMicrotask(() => { pass = undefined; });
              }
              pass.push(this.tagName);
            }
            return attributes.call(this) as NamedNodeMap;
          },
        });
      });
      const taken = <T = string>(name: "__probes" | "__passes"): Promise<T[]> => page.evaluate(
        (key) => (window as unknown as Record<string, unknown[]>)[key]!.splice(0), name) as Promise<T[]>;

      await auto(page);
      assert.deepEqual(await taken("__probes"), ["added", "added", "read", "read"]);
      await taken("__passes");

      // A change of height and nothing else: a layout pass, which measures no candidate. More than one
      // pass may follow; none reads an element twice.
      await page.evaluate(() => {
        const spacer = document.createElement("div");
        spacer.style.height = "50px";
        document.getElementById("sphinx-myst-preview-content")!.append(spacer);
      });
      await rest(page);
      const passes = await taken<string[]>("__passes");
      assert.ok(passes.length > 0, "a layout pass follows the change of height");
      for (const pass of passes) assert.deepEqual(pass.sort(), ["PRE", "TABLE", "TABLE"], "each element once in a pass");
      assert.deepEqual(await taken("__probes"), [], "no table is measured");
    } finally {
      await browser.close();
    }
  });
