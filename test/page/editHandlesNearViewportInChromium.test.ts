/**
 * The edit handles that take no room (table handles, list handles, insert points) are built near the
 * viewport (CR 619), in Chromium on the real preview: the Tab list is the one of the page that has them
 * all, with edit mode off none of them is visible, focusable or exported, and the work of a toggle and of a
 * block open does not grow with the size of the document.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { Page } from "playwright-core";

import type { ExportSnapshot } from "../../src/core/export/exportSnapshot";
import { buildHtmlExport } from "../../src/core/export/htmlExport";
import { buildPage, drawn, hintOver, launch, openPage, TIMEOUT_MS } from "./chromiumPage";
import { editOn, groupedDocument, sweep, tabList } from "./editHandlesDocument";
import { TAB_ORDER_OF_TEN_GROUPS } from "./editHandlesTabOrder";

const SHIPPED_MARGIN = 1;

// @tests_req SwRS-MDOKFSTUDIO-EDIT-138#S2
test("the Tab list of the page in edit mode is the one of a page that built every handle at once", { timeout: TIMEOUT_MS * 4 }, async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, await buildPage(groupedDocument(10), undefined, undefined, {}, SHIPPED_MARGIN));
    await editOn(page);
    assert.deepEqual(await tabList(page), [...TAB_ORDER_OF_TEN_GROUPS]);
  } finally { await browser.close(); }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-140#S1
test("with edit mode off no handle is visible, focusable or exported", { timeout: TIMEOUT_MS * 4 }, async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, await buildPage(groupedDocument(10), undefined, undefined, {}, SHIPPED_MARGIN));
    await editOn(page);
    await sweep(page);
    // Every kind of handle was built before the mode goes off.
    for (const selector of [".sphinx-preview-insert-point", "[data-okf-row-handle]", "[data-okf-col-handle]", "[data-okf-list-item-handle]"]) {
      assert.ok(await page.evaluate((query) => document.querySelectorAll(query).length, selector) > 0, selector);
    }
    await page.click("[data-sphinx-preview-edit-toggle]");
    await drawn(page);
    const visible = await page.evaluate(() => [...document.querySelectorAll(
      ".sphinx-preview-insert-point, [data-okf-row-handle-layer] button, [data-okf-list-handle-layer] button, "
      + "[data-okf-row-handle], [data-okf-col-handle]")].filter((element) => element.checkVisibility()).length);
    assert.equal(visible, 0);
    const tabbed = await tabList(page);
    assert.deepEqual(tabbed.filter((entry) => /Insert a block|Move |Delete block|row-handle|col-handle|list-item/.test(entry)), []);
    await page.evaluate(() => (window as unknown as { __posted: unknown[] }).__posted.splice(0));
    await page.click("[aria-label=\"Export to HTML\"]");
    await page.waitForFunction(() => (window as unknown as { __posted: Array<{ type: string }> }).__posted
      .some((message) => message.type === "previewExportHtml"), undefined, { timeout: TIMEOUT_MS });
    const snapshot = await page.evaluate(() => (window as unknown as { __posted: Array<{ type: string; snapshot: unknown }> }).__posted
      .find((message) => message.type === "previewExportHtml")?.snapshot);
    const exported = buildHtmlExport(snapshot as ExportSnapshot, { stem: "page", maxContentWidth: 0, imageData: () => undefined }).html;
    const main = exported.slice(exported.indexOf("<main"), exported.lastIndexOf("</main>"));
    assert.ok(main.length > 100);
    assert.doesNotMatch(main, /sphinx-preview-insert-point|data-okf-row-handle|data-okf-col-handle|data-okf-list-(handle|item-handle|shift)|data-okf-row-shift/);
    assert.doesNotMatch(main, /sphinx-preview-insert-point|data-okf-row-handle|data-okf-col-handle|data-okf-list-handle/);
  } finally { await browser.close(); }
});

/** Installs the counters: the elements added or changed, and the reads of the mapped block attributes. */
async function install(page: Page): Promise<void> {
  await page.evaluate(() => {
    const touched = new Set<Element>();
    const mark = (node: Node): void => {
      if (node.nodeType !== 1) return;
      touched.add(node as Element);
      (node as Element).querySelectorAll("*").forEach((child) => touched.add(child));
    };
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === "childList") record.addedNodes.forEach(mark);
        else if (record.target.nodeType === 1) touched.add(record.target as Element);
        else if (record.target.parentElement) touched.add(record.target.parentElement);
      }
    });
    observer.observe(document, { subtree: true, attributes: true, childList: true, characterData: true });
    let reads = 0;
    const original = Element.prototype.getAttribute;
    // The reads that tell whether an element is a mapped block of this document: what a scan of the mapped blocks does.
    Element.prototype.getAttribute = function patched(this: Element, name: string): string | null {
      if (name === "data-sphinx-source-file" || name === "data-sphinx-preview-document") reads += 1;
      return original.call(this, name);
    };
    Object.assign(window, {
      __counters: () => { const records = observer.takeRecords(); observer.disconnect(); records.length; return { touched: touched.size, reads }; },
      __reset: () => { touched.clear(); reads = 0; observer.takeRecords(); },
      __flush: () => { const taken = observer.takeRecords(); for (const record of taken) { if (record.type === "childList") record.addedNodes.forEach(mark); else if (record.target.nodeType === 1) touched.add(record.target as Element); } },
    });
  });
}

interface Counts { readonly touched: number; readonly reads: number }

async function counts(page: Page): Promise<Counts> {
  await drawn(page);
  return page.evaluate(() => {
    const w = window as unknown as { __flush(): void; __counters(): { touched: number; reads: number } };
    w.__flush();
    return w.__counters();
  });
}

/** The work of a toggle and of a block open on a document of `groups` groups. */
async function workOf(t: Parameters<typeof launch>[0], groups: number): Promise<{ toggle: Counts; open: Counts } | undefined> {
  const browser = await launch(t);
  if (!browser) return undefined;
  try {
    const page = await openPage(browser, await buildPage(groupedDocument(groups), undefined, undefined, {}, SHIPPED_MARGIN));
    await install(page);
    await page.click("[data-sphinx-preview-edit-toggle]");
    const toggle = await counts(page);
    await install(page);
    // The page settles (the measures a toggle schedules) before the open is counted.
    await page.waitForTimeout(600);
    await drawn(page);
    await page.evaluate(() => (window as unknown as { __reset(): void }).__reset());
    await page.click("p:has-text(\"Paragraph 1 of\")");
    const open = await counts(page);
    return { toggle, open };
  } finally { await browser.close(); }
}

const within = (a: number, b: number): boolean => Math.abs(a - b) <= 0.1 * Math.max(a, b);

// @tests_req SwRS-MDOKFSTUDIO-EDIT-139#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-139#S2
test("the elements a toggle and a block open touch do not grow with the size of the document", { timeout: TIMEOUT_MS * 6 }, async (t) => {
  const small = await workOf(t, 63);
  const large = await workOf(t, 250);
  if (!small || !large) return;
  const failures = [
    within(small.toggle.touched, large.toggle.touched) ? "" : `toggle: ${small.toggle.touched} against ${large.toggle.touched} elements`,
    within(small.open.touched, large.open.touched) ? "" : `open: ${small.open.touched} against ${large.open.touched} elements`,
    within(small.open.reads, large.open.reads) ? "" : `open: ${small.open.reads} against ${large.open.reads} mapped block reads`,
  ].filter((line) => line !== "");
  assert.deepEqual(failures, []);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-020#S6
test("a block before a footnote definition in the middle of the source moves with its neighbour by line", { timeout: TIMEOUT_MS * 4 }, async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const source = "First paragraph.[^a]\n\nSecond paragraph.\n\n[^a]: The note.\n\nThird paragraph.\n\nFourth paragraph.\n";
    const page = await openPage(browser, await buildPage(source, undefined, undefined, {}, SHIPPED_MARGIN));
    await editOn(page);
    // Each bar's move buttons, clicked one at a time: the neighbour the page sends against the one by line.
    const found: string[] = [];
    const bars = await page.evaluate(() => document.querySelectorAll(".sphinx-preview-insert-point").length);
    for (let bar = 0; bar < bars; bar += 1) {
      for (const label of ["Move the block above up", "Move the block above down"]) {
        const outcome = await page.evaluate(({ bar: index, label: name }) => {
          const w = window as unknown as { __posted: Array<{ type: string; line: number; neighbourLine: number }> };
          const button = document.querySelectorAll(".sphinx-preview-insert-point")[index]?.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`);
          if (!button || button.disabled) return undefined;
          // The blocks by source line, as a page-wide read gives them (a block inside another is not one of them).
          const mapped = [...document.querySelectorAll<HTMLElement>("[data-sphinx-source-line]")]
            .filter((element) => !element.parentElement?.closest("[data-sphinx-source-line]") && element.getAttribute("data-okf-properties") === null)
            .map((element) => Number(element.getAttribute("data-sphinx-source-line"))).sort((a, b) => a - b);
          w.__posted.splice(0);
          button.click();
          const sent = w.__posted.find((message) => message.type === "previewBlockMove");
          if (!sent) return undefined;
          const at = mapped.indexOf(sent.line);
          const expected = name.endsWith("up") ? mapped[at - 1] : mapped[at + 1];
          return { line: sent.line, sent: sent.neighbourLine, expected };
        }, { bar, label });
        if (outcome && outcome.sent !== outcome.expected) found.push(`${label} of line ${outcome.line}: ${outcome.sent} instead of ${outcome.expected}`);
        await page.evaluate(() => document.querySelectorAll("[data-sphinx-move-pending]").forEach((element) => element.removeAttribute("data-sphinx-move-pending")));
      }
    }
    assert.deepEqual(found, []);
  } finally { await browser.close(); }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-138#S1
test("edit mode builds the handles of the blocks near the view, those of a block farther away when it comes near", { timeout: TIMEOUT_MS * 4 }, async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, await buildPage(groupedDocument(63), undefined, undefined, {}, SHIPPED_MARGIN));
    await hintOver(page);
    await editOn(page);
    // Of the blocks whose top is from `from` to `to` viewports below the top of the view: how many there are
    // of each kind, and how many have their bar and, a table or a list, their handles.
    const handled = (from: number, to: number) => page.evaluate(([low, high]) => {
      const bars = new Set([...document.querySelectorAll(".sphinx-preview-insert-point")]
        .map((bar) => bar.getAttribute("data-sphinx-insert-after-line")));
      const items = new Set([...document.querySelectorAll("[data-okf-list-item-handle]")]
        .map((handle) => handle.getAttribute("data-okf-list-item-line")));
      const counts = { blocks: 0, bars: 0, tables: 0, tableHandles: 0, items: 0, itemHandles: 0 };
      for (const block of document.querySelectorAll<HTMLElement>("#sphinx-myst-preview-content > *[data-sphinx-source-line]")) {
        const top = block.getBoundingClientRect().top;
        if (top < low! * window.innerHeight || top > high! * window.innerHeight) continue;
        counts.blocks += 1;
        if (bars.has(block.getAttribute("data-sphinx-source-end-line"))) counts.bars += 1;
        const table = block.matches("table") ? block : block.querySelector("table");
        if (table) {
          counts.tables += 1;
          if (table.getAttribute("data-okf-row-handles") === "true") counts.tableHandles += 1;
        }
        for (const item of block.matches("ul") ? block.querySelectorAll(":scope > li") : []) {
          counts.items += 1;
          if (items.has(item.getAttribute("data-sphinx-source-line"))) counts.itemHandles += 1;
        }
      }
      return counts;
    }, [from, to]);
    const all = (counts: Awaited<ReturnType<typeof handled>>) => ({
      ...counts, bars: counts.blocks, tableHandles: counts.tables, itemHandles: counts.items,
    });
    const near = await handled(-1, 2);
    assert.ok(near.blocks > 0 && near.tables > 0 && near.items > 0, JSON.stringify(near));
    assert.deepEqual(near, all(near), "the zone at the top");
    const far = await handled(4, 1000);
    assert.ok(far.tables > 0 && far.items > 0, JSON.stringify(far));
    assert.deepEqual([far.bars, far.tableHandles, far.itemHandles], [0, 0, 0], "none farther away");
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await drawn(page);
    await page.waitForFunction(() => {
      const tables = [...document.querySelectorAll("#sphinx-myst-preview-content table")];
      return tables.at(-1)!.getAttribute("data-okf-row-handles") === "true";
    }, undefined, { timeout: TIMEOUT_MS });
    const came = await handled(-0.9, 1);
    assert.ok(came.blocks > 0 && came.tables > 0 && came.items > 0, JSON.stringify(came));
    assert.deepEqual(came, all(came), "once they come near");
  } finally { await browser.close(); }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-138#S1
test("edit mode turned on after a scroll builds the bars of the blocks near the view as it is now", { timeout: TIMEOUT_MS * 4 }, async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, await buildPage(groupedDocument(20), undefined, undefined, {}, SHIPPED_MARGIN));
    // The load hint of the toolbar rolls up first: it changes the height, which would measure the zone again.
    await hintOver(page);
    await drawn(page);
    // Less than one viewport: the zone measured at the load still holds the view, so no scroll measures it again.
    await page.evaluate(() => window.scrollTo(0, 450));
    await drawn(page);
    const toggled = await page.evaluate(() => {
      // One build of the handles reads the tables with row handles twice, before and after (handleZone.ts).
      let reads = 0;
      const original = document.querySelectorAll.bind(document);
      document.querySelectorAll = ((selector: string) => {
        if (selector === "[data-okf-row-handles=\"true\"]") reads += 1;
        return original(selector);
      }) as typeof document.querySelectorAll;
      const before = window.scrollY;
      document.querySelector<HTMLElement>("[data-sphinx-preview-edit-toggle]")!.click();
      document.querySelectorAll = original as typeof document.querySelectorAll;
      return { before, reads };
    });
    await drawn(page);
    const shown = await page.evaluate(() => {
      const bars = new Set([...document.querySelectorAll(".sphinx-preview-insert-point")]
        .map((bar) => bar.getAttribute("data-sphinx-insert-after-line")));
      const near = [...document.querySelectorAll<HTMLElement>("[data-sphinx-source-line]")]
        .filter((block) => !block.parentElement?.closest("[data-sphinx-source-line]"))
        .filter((block) => {
          const top = block.getBoundingClientRect().top;
          return top >= -window.innerHeight && top <= 2 * window.innerHeight;
        });
      return {
        after: window.scrollY,
        // Those past one viewport below the view of the load: the zone of the load does not hold them.
        beyondLoad: near.filter((block) => block.getBoundingClientRect().top + window.scrollY > 2 * window.innerHeight).length,
        missing: near
          .map((block) => block.getAttribute("data-sphinx-source-end-line") ?? block.getAttribute("data-sphinx-source-line"))
          .filter((line) => !bars.has(line)),
      };
    });
    assert.deepEqual([toggled.before, shown.after], [450, 450], "turning edit mode on does not move the page");
    assert.ok(shown.beyondLoad > 1);
    assert.deepEqual(shown.missing, [], "the blocks near the view with no bar, by their last source line");
    assert.equal(toggled.reads, 2, "one toggle builds the handles once");
  } finally { await browser.close(); }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-138#S2
test("a Tab inside an open block editor builds no handle, a Tab on the page builds the rest", { timeout: TIMEOUT_MS * 4 }, async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, await buildPage(groupedDocument(250), undefined, undefined, {}, SHIPPED_MARGIN));
    await editOn(page);
    const bars = (): Promise<number> => page.evaluate(() => document.querySelectorAll(".sphinx-preview-insert-point").length);
    const near = await bars();
    await page.click("p:has-text(\"Paragraph 1 of\")");
    // The editor is open (its source is not loaded here, as no host answers): the focus is put in it with a control of its own.
    await page.waitForSelector("[data-sphinx-preview-block-editor]", { timeout: TIMEOUT_MS });
    await page.evaluate(() => {
      const control = document.createElement("button");
      document.querySelector("[data-sphinx-preview-block-editor]")!.appendChild(control);
      control.focus();
    });
    assert.ok(await page.evaluate(() => document.activeElement?.closest("[data-sphinx-preview-block-editor]") != null));
    const opened = await bars();
    await page.keyboard.press("Tab");
    assert.equal(await bars(), opened);
    await page.keyboard.press("Escape");
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur?.());
    await page.keyboard.press("Tab");
    assert.ok(await bars() > near);
  } finally { await browser.close(); }
});
