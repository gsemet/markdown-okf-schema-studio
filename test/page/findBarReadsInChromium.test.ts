/**
 * Requirement tests, in Chromium on the real preview, of what the find bar reads: the page once, then
 * only the top-level blocks a change of the page touched, with the matches of the page as it is.
 * Skipped, with a message, when no Chromium can start here, unless STUDIO_REQUIRE_CHROMIUM=1 (the
 * `visual` CI job runs it with it, see `just ci-visual 1`).
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { Page } from "playwright-core";

import { buildPage, drawn, launch, openPage, TIMEOUT_MS } from "./chromiumPage";

const MARKDOWN = `# Title\n\n## Section\n\n${
  Array.from({ length: 30 }, (_, index) => `Paragraph ${index + 1} holds a needle.`).join("\n\n")}\n\n- item one\n- item **two**\n`;

/** The count, and each painted match with the text node that holds it. */
const shown = (page: Page): Promise<string[]> => page.evaluate(() => [
  document.querySelector("[data-find-count]")?.textContent ?? "",
  ...Array.from(CSS.highlights.get("studio-find") ?? []).map((painted) => {
    const range = painted as Range;
    return `${range.startOffset} ${range.startContainer.textContent}`;
  }),
]);

/** The count, the text each highlight covers, and the text and paragraph of the current one. */
const painted = (page: Page) => page.evaluate(() => {
  const of = (name: string) => Array.from(CSS.highlights.get(name) ?? []) as Range[];
  return {
    count: document.querySelector("[data-find-count]")?.textContent,
    all: of("studio-find").map(String),
    current: of("studio-find-current").map((range) => `${String(range)} | ${range.startContainer.parentElement!.textContent}`),
  };
});

async function openFind(page: Page, query: string): Promise<void> {
  await page.keyboard.press("ControlOrMeta+f");
  await page.fill("[data-find-input]", query);
}

async function closeFind(page: Page): Promise<void> {
  await page.press("[data-find-input]", "Escape");
  // The hidden field lets the focus go at the next frame: a Cmd/Ctrl+F before it would stay in the bar.
  await drawn(page);
}

/** Searches again with the same query: the case option goes on and off. */
async function searchAgain(page: Page): Promise<void> {
  await page.click("[data-find-case]");
  await page.click("[data-find-case]");
}

/** The number of top-level blocks of the content whose child nodes `act` reads. */
async function blocksRead(page: Page, act: () => Promise<void>): Promise<number> {
  await page.evaluate(() => {
    const read = new Set<Node>();
    const native = Object.getOwnPropertyDescriptor(Node.prototype, "childNodes")!;
    Object.defineProperty(Node.prototype, "childNodes", {
      configurable: true,
      get(this: Node) {
        if ((this.parentNode as Element | null)?.id === "sphinx-myst-preview-content") read.add(this);
        return native.get!.call(this) as NodeListOf<ChildNode>;
      },
    });
    Object.assign(window, {
      __read: () => {
        Object.defineProperty(Node.prototype, "childNodes", native);
        return read.size;
      },
    });
  });
  await act();
  return page.evaluate(() => (window as unknown as { __read(): number }).__read());
}

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S10
test("the find bar reads the page once, then only the block a change touched", { timeout: 6 * TIMEOUT_MS }, async (t) => {
  const pagePath = await buildPage(MARKDOWN);
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, pagePath);
    await page.keyboard.press("ControlOrMeta+f");
    const first = await blocksRead(page, () => page.keyboard.type("n"));
    assert.ok(first > 30, `the first search reads the page (${first} blocks)`);
    assert.equal(await blocksRead(page, () => page.keyboard.type("eedle")), 0, "the next characters read nothing");
    assert.equal(await blocksRead(page, () => searchAgain(page)), 0, "an option reads nothing");
    assert.equal(await blocksRead(page, async () => {
      await page.press("[data-find-input]", "Enter");
      await page.press("[data-find-input]", "Shift+Enter");
      await page.click("[data-find-next]");
    }), 0, "Next and Previous read nothing");
    await page.evaluate(() => {
      const paragraph = Array.from(document.querySelectorAll("#sphinx-myst-preview-content > p"))[10]!;
      paragraph.textContent = "Paragraph 11 holds a nail.";
    });
    assert.equal(await blocksRead(page, () => searchAgain(page)), 1, "the changed paragraph alone");
    assert.equal((await shown(page))[0], "1 of 29");
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S10
test("the matches are those of the page as it is after each change", { timeout: 6 * TIMEOUT_MS }, async (t) => {
  const pagePath = await buildPage(MARKDOWN);
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, pagePath);
    await openFind(page, "needle");
    /** Changes the page, searches, and compares with a bar that reads the whole page. */
    const after = async (what: string, count: number, change: () => void): Promise<void> => {
      await page.evaluate(change);
      await drawn(page);
      await searchAgain(page);
      const kept = await shown(page);
      assert.equal(kept[0], count === 0 ? "No results" : `1 of ${count}`, what);
      await closeFind(page);
      await page.keyboard.press("ControlOrMeta+f");
      assert.deepEqual(await shown(page), kept, `${what}: as a full read`);
    };
    await after("nothing changed", 30, () => undefined);
    await after("a paragraph edited", 31, () => {
      (document.querySelector("#sphinx-myst-preview-content > p")!.firstChild as Text).data = "A needle and a needle.";
    });
    await after("a paragraph added", 32, () => {
      const added = document.createElement("p");
      added.id = "added";
      added.textContent = "An added needle.";
      const content = document.getElementById("sphinx-myst-preview-content")!;
      content.insertBefore(added, content.querySelector(":scope > p"));
    });
    await after("a paragraph moved", 32, () => {
      document.getElementById("sphinx-myst-preview-content")!.appendChild(document.getElementById("added")!);
    });
    await after("a paragraph removed", 31, () => document.getElementById("added")!.remove());
    await after("text nested in a list item", 32, () => {
      (document.querySelector("#sphinx-myst-preview-content li strong")!.firstChild as Text).data = "needle";
    });
    // A diagram that fails shows its source: the panel is read for what the block before it says.
    await after("a diagram still drawing hides its source", 32, () => {
      const content = document.getElementById("sphinx-myst-preview-content")!;
      content.insertAdjacentHTML("beforeend", "<div id=\"diagram\" data-render-state=\"rendering\">Diagram</div>"
        + "<pre class=\"myst-mermaid-source\">needle source</pre>");
    });
    await after("a failed diagram shows its source", 33, () => {
      document.getElementById("diagram")!.setAttribute("data-render-state", "error");
    });
    await after("a diagram that draws again hides it", 32, () => {
      document.getElementById("diagram")!.setAttribute("data-render-state", "rendered");
    });
    await after("tabs", 33, () => {
      document.getElementById("sphinx-myst-preview-content")!.insertAdjacentHTML("beforeend",
        "<div id=\"tabs\"><div>First needle tab</div><div hidden>Second needle tab</div></div>");
    });
    await after("the other tab chosen", 33, () => {
      const [first, second] = Array.from(document.getElementById("tabs")!.children) as HTMLElement[];
      first!.hidden = true;
      second!.hidden = false;
    });
    await after("a block that becomes a comment chip", 32, () => {
      document.querySelector("#sphinx-myst-preview-content > p:last-of-type")!.classList.add("okf-comment");
    });
    await after("a folded section", 32, () => {
      document.querySelector<HTMLElement>("#sphinx-myst-preview-content h2 [data-okf-fold-toggle]")!.click();
    });
    await after("text placed directly in the content", 33, () => {
      const inline = document.createElement("em");
      inline.id = "tail";
      inline.textContent = "dle";
      document.getElementById("sphinx-myst-preview-content")!.append(document.createTextNode("nee"), inline);
    });
    await after("and changed", 32, () => {
      (document.getElementById("tail")!.firstChild as Text).data = "d";
    });
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S10
test("a closed bar watches nothing, and opening it again finds the new text", { timeout: 6 * TIMEOUT_MS }, async (t) => {
  const pagePath = await buildPage(MARKDOWN);
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, pagePath, async (tab) => {
      await tab.addInitScript(() => {
        // The observers of the page that watch what the reader sees of its text.
        const live = new Set<MutationObserver>();
        const { observe, disconnect } = MutationObserver.prototype;
        MutationObserver.prototype.observe = function (target, options) {
          if (options?.attributeFilter?.includes("data-find-ignore")) live.add(this);
          observe.call(this, target, options);
        };
        MutationObserver.prototype.disconnect = function () {
          live.delete(this);
          disconnect.call(this);
        };
        Object.assign(window, { __watching: () => live.size });
      });
    });
    const watching = () => page.evaluate(() => (window as unknown as { __watching(): number }).__watching());
    assert.equal(await watching(), 0);
    await openFind(page, "needle");
    assert.equal(await watching(), 1);
    await closeFind(page);
    assert.equal(await watching(), 0);
    await page.evaluate(() => {
      document.querySelector("#sphinx-myst-preview-content > p")!.textContent = "A haystack.";
    });
    await openFind(page, "haystack");
    assert.equal((await shown(page))[0], "1 of 1");
    assert.equal(await watching(), 1);
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S10
test("Next and Previous show the matches around a comment highlight drawn with the bar open", { timeout: 6 * TIMEOUT_MS }, async (t) => {
  const pagePath = await buildPage("A needle, then commented words, then a needle.\n\nA last needle.\n");
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, pagePath);
    await openFind(page, "needle");
    const thread = {
      id: "t_1", resolved: false, createdAt: "2026-12-04T00:00:00.000Z",
      anchor: { line: 1, endLine: 1, quote: "commented words", prefix: "", suffix: "" },
      comments: [{ id: "c_1", author: "Ada", createdAt: "2026-12-04T00:00:00.000Z", body: "About this." }],
    };
    await page.evaluate((thread) => {
      const ready = (window as unknown as { __posted: Array<Record<string, unknown>> }).__posted
        .find((message) => message.type === "previewReady")!;
      window.dispatchEvent(new MessageEvent("message", { data: {
        type: "previewComments", documentId: ready.documentId, revision: ready.revision, requestId: ready.requestId,
        threads: [thread],
      } }));
    }, thread);
    await page.waitForSelector("mark[data-okf-comment-thread]", { timeout: TIMEOUT_MS });
    const first = "needle | A needle, then commented words, then a needle.";
    for (const [key, count, current] of [
      ["Enter", "2 of 3", first], ["Enter", "3 of 3", "needle | A last needle."], ["Shift+Enter", "2 of 3", first],
    ] as const) {
      await page.press("[data-find-input]", key);
      assert.deepEqual(await painted(page), { count, all: ["needle", "needle", "needle"], current: [current] }, `${key} to ${count}`);
    }
  } finally {
    await browser.close();
  }
});

/** A page of three matches: A, B and C. */
const THREE = "A needle.\n\nB needle.\n\nC needle.\n";

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S10
test("Next and Previous step from the current match after the page changed around it", { timeout: 6 * TIMEOUT_MS }, async (t) => {
  const pagePath = await buildPage(THREE);
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, pagePath);
    const [toA, toB, toC] = [
      { count: "1 of 3", current: ["needle | A needle."] },
      { count: "2 of 3", current: ["needle | B needle."] },
      { count: "3 of 3", current: ["needle | C needle."] },
    ];
    const original = await page.evaluate(() => document.getElementById("sphinx-myst-preview-content")!.innerHTML);
    /** From B, changes the page, then presses each key; the list of the search stays as it was. */
    const from = async (what: string, change: string | (() => void), ...steps: Array<[key: string, shown: { count: string; current: string[] }]>) => {
      await page.evaluate((html) => { document.getElementById("sphinx-myst-preview-content")!.innerHTML = html; }, original);
      await openFind(page, "needle");
      await page.press("[data-find-input]", "Enter");
      assert.deepEqual(await painted(page), { ...toB, all: ["needle", "needle", "needle"] }, what);
      await page.evaluate(change);
      for (const [index, [key, expected]] of steps.entries()) {
        await page.press("[data-find-input]", key);
        const { count, current } = await painted(page);
        assert.deepEqual({ count, current }, expected, `${what}: step ${index + 1}, ${key}`);
      }
      await closeFind(page);
    };
    const add = (at: number) => `(() => {
      const added = document.createElement("p");
      added.textContent = "New needle.";
      const content = document.getElementById("sphinx-myst-preview-content");
      content.insertBefore(added, content.querySelectorAll(":scope > p")[${at}] ?? null);
    })()`;
    await from("a match added before the first", add(0), ["Enter", toC], ["Enter", toA], ["Shift+Enter", toC]);
    await from("a match added before the first", add(0), ["Shift+Enter", toA], ["Shift+Enter", toC]);
    await from("a match added just before", add(1), ["Shift+Enter", toA], ["Enter", toB]);
    await from("a match added just after", add(2), ["Enter", toC], ["Shift+Enter", toB]);
    await from("a match added after the last", add(3), ["Enter", toC], ["Enter", toA], ["Shift+Enter", toC]);
    const removeB = (): void => document.querySelectorAll("#sphinx-myst-preview-content > p")[1]!.remove();
    await from("the current match removed", removeB, ["Enter", toC], ["Enter", toA]);
    await from("the current match removed", removeB, ["Shift+Enter", toA], ["Shift+Enter", toC]);
    await from("the match before removed", () => document.querySelector("#sphinx-myst-preview-content > p")!.remove(),
      ["Enter", toC], ["Shift+Enter", toB]);
    await from("the current text replaced", () => {
      document.querySelectorAll("#sphinx-myst-preview-content > p")[1]!.textContent = "B haystack.";
    }, ["Enter", toC], ["Enter", toA]);
    await from("text added in front of the current match", () => {
      document.querySelectorAll("#sphinx-myst-preview-content > p")[1]!.prepend("New needle. ");
    }, ["Enter", toC], ["Shift+Enter", { count: "2 of 3", current: ["needle | New needle. B needle."] }]);
    // The text node stays, and ends before the match: no range can start where the match was.
    await from("the current text cut", () => {
      (document.querySelectorAll("#sphinx-myst-preview-content > p")[1]!.firstChild as Text).data = "B";
    }, ["Enter", toC], ["Enter", toA]);
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S10
test("after Next, the count, the note and the Replace all check are about the same matches", { timeout: 6 * TIMEOUT_MS }, async (t) => {
  const pagePath = await buildPage(THREE);
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, pagePath);
    /** The size of each dry run of Replace all asked so far. */
    const dryRuns = () => page.evaluate(() => (window as unknown as { __posted: Array<Record<string, unknown>> }).__posted
      .filter((message) => message.type === "previewFindReplace").map((message) => (message.items as unknown[]).length));
    const state = async () => ({
      count: await page.textContent("[data-find-count]"), note: await page.textContent("[data-find-note]"), dryRuns: await dryRuns(),
    });
    await openFind(page, "needle");
    await page.click("[data-find-toggle-replace]");
    await page.waitForTimeout(400);
    assert.deepEqual(await state(), { count: "1 of 3", note: "", dryRuns: [3] });
    // Text the preview cannot replace: it has no source line.
    await page.evaluate(() => {
      const added = document.createElement("p");
      added.textContent = "New needle.";
      document.getElementById("sphinx-myst-preview-content")!.prepend(added);
    });
    await page.press("[data-find-input]", "Enter");
    await page.waitForTimeout(400);
    assert.deepEqual(await state(), { count: "2 of 3", note: "", dryRuns: [3] }, "Next searches nothing");
    await searchAgain(page);
    await page.waitForTimeout(400);
    assert.deepEqual(await state(), {
      count: "1 of 4", note: "1 match cannot be replaced from the preview", dryRuns: [3, 3],
    }, "the next search counts the new text everywhere");
  } finally {
    await browser.close();
  }
});
