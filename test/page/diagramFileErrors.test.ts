/**
 * Requirement test of a diagram read from a FILE that cannot be drawn, with the shipped runtime of
 * each kind in headless Chromium: a broken `.mmd`, `.puml` and `.vl.json` file, in the file shape
 * `figure > a.myst-diagram-file > div.myst-diagram`, ends in the error state with the error markup
 * of its kind, the reason closed, and its source panel (`details`, a sibling of the link) shown,
 * closed. Skipped, with a message, when no Chromium can start here.
 */
import * as assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import type { Page } from "playwright-core";

import { openPreviewPage } from "./chartPage";

interface FileFigure {
  readonly state: string | null;
  /** `figure.myst-diagram-figure > a.myst-diagram-file > .myst-diagram`, the source panel a child of the figure. */
  readonly shape: boolean;
  readonly sourcePanel: { readonly present: boolean; readonly open: boolean | null; readonly display: string | null };
  readonly errorBoxes: Array<{ readonly classes: string; readonly reasonOpen: boolean | null; readonly reason: string | null }>;
  readonly messages: string[];
  readonly pictures: number;
}

const figureOf = (page: Page, diagram: string): Promise<FileFigure> => page.evaluate((selector) => {
  const element = document.querySelector<HTMLElement>(selector)!;
  const link = element.parentElement;
  const figure = link?.parentElement ?? null;
  const panel = figure?.querySelector<HTMLDetailsElement>(":scope > details.myst-diagram-source") ?? null;
  return {
    state: element.getAttribute("data-render-state"),
    shape: link?.matches("a.myst-diagram-file") === true && figure?.matches("figure.myst-diagram-figure") === true && element.matches(".myst-diagram"),
    sourcePanel: { present: panel !== null, open: panel?.open ?? null, display: panel ? getComputedStyle(panel).display : null },
    errorBoxes: [...element.querySelectorAll<HTMLElement>(".myst-diagram-error")].map((box) => ({
      classes: box.getAttribute("class") ?? "",
      reasonOpen: box.querySelector("details")?.open ?? null,
      reason: box.querySelector("details pre")?.textContent ?? null,
    })),
    messages: [...element.querySelectorAll("p.myst-plantuml-error")].map((message) => message.textContent ?? ""),
    pictures: element.querySelectorAll("img").length,
  };
}, diagram);

const SKIP = "no Chromium can start here (run `just dev` to install it)";

async function open(t: TestContext, markdown: string, files: Record<string, string>, runtime: "mermaid" | "plantuml" | "vega") {
  const opened = await openPreviewPage(markdown, files, "light", "cream", runtime);
  if (!opened) t.skip(SKIP);
  return opened;
}

// @tests_req SwRS-MDOKFSTUDIO-DIAG-004#S1
// @tests_req SwRS-MDOKFSTUDIO-DIAG-033#S1
test("a broken .mmd file is an error figure with the shared error box, its reason closed and its source panel shown, closed", async (t) => {
  const opened = await open(t, "# Broken\n\n```{mermaid} bad.mmd\n```\n", { "bad.mmd": "graph TD; A-->" }, "mermaid");
  if (!opened) return;
  try {
    const { page } = opened;
    await page.waitForFunction(() => document.querySelector<HTMLElement>(".myst-mermaid-diagram")?.dataset.renderState === "error", undefined, { timeout: 60_000 });
    const figure = await figureOf(page, ".myst-mermaid-diagram");
    assert.equal(figure.state, "error");
    assert.equal(figure.shape, true, "the figure keeps the file shape");
    assert.equal(figure.errorBoxes.length, 1);
    assert.match(figure.errorBoxes[0]!.classes, /\bmyst-mermaid-error\b.*\bmyst-diagram-error\b|\bmyst-diagram-error\b.*\bmyst-mermaid-error\b/u);
    assert.equal(figure.errorBoxes[0]!.reasonOpen, false, "the reason starts closed");
    assert.match(figure.errorBoxes[0]!.reason ?? "", /^Error at line 1, column 15: Expected a node id/u, "Mermaid's message is there");
    assert.equal(await page.locator(".myst-mermaid-error summary").textContent(), "Show the parser error");
    assert.equal(figure.pictures, 0);
    assert.deepEqual(figure.sourcePanel, { present: true, open: false, display: figure.sourcePanel.display });
    assert.notEqual(figure.sourcePanel.display, "none", "the source panel is shown beside the error");
  } finally {
    await opened.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-008#S8
// @tests_req SwRS-MDOKFSTUDIO-DIAG-033#S1
test("a broken .puml file shows the engine's error picture as its image, with no error box, and its source panel shown, closed", async (t) => {
  const source = "@startuml\nAlice -> Bob: hello\nthis is not plantuml ((( ###\n@enduml\n";
  const opened = await open(t, "# Broken\n\n```{uml} bad.puml\n```\n", { "bad.puml": source }, "plantuml");
  if (!opened) return;
  try {
    const { page } = opened;
    await page.waitForFunction(() => document.querySelector<HTMLElement>(".myst-plantuml-diagram")?.dataset.renderState === "error", undefined, { timeout: 60_000 });
    const figure = await figureOf(page, ".myst-plantuml-diagram");
    assert.equal(figure.state, "error");
    assert.equal(figure.shape, true, "the figure keeps the file shape");
    assert.equal(figure.pictures, 1, "the engine's own error picture is the drawn image");
    assert.deepEqual(figure.errorBoxes, [], "no myst-diagram-error element for an error picture");
    assert.deepEqual(figure.messages, []);
    assert.deepEqual(figure.sourcePanel, { present: true, open: false, display: figure.sourcePanel.display });
    assert.notEqual(figure.sourcePanel.display, "none", "the source panel is shown beside the error picture");
  } finally {
    await opened.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-022#S3
// @tests_req SwRS-MDOKFSTUDIO-DIAG-033#S1
test("a broken .vl.json file is an error figure with the shared error box, its reason closed and its source panel shown, closed", async (t) => {
  const opened = await open(t, "# Broken\n\n```{vega-lite} bad.vl.json\n```\n", { "bad.vl.json": '{ "mark": "bar", "data": { "values": [ }' }, "vega");
  if (!opened) return;
  try {
    const { page, problems } = opened;
    await page.waitForFunction(() => document.querySelector<HTMLElement>(".myst-vega-diagram")?.dataset.renderState === "error", undefined, { timeout: 30_000 });
    const figure = await figureOf(page, ".myst-vega-diagram");
    assert.equal(figure.state, "error");
    assert.equal(figure.shape, true, "the figure keeps the file shape");
    assert.equal(figure.errorBoxes.length, 1);
    assert.match(figure.errorBoxes[0]!.classes, /\bmyst-vega-error\b.*\bmyst-diagram-error\b|\bmyst-diagram-error\b.*\bmyst-vega-error\b/u);
    assert.equal(figure.errorBoxes[0]!.reasonOpen, false, "the reason starts closed");
    assert.match(figure.errorBoxes[0]!.reason ?? "", /neither valid JSON nor valid YAML/u);
    assert.deepEqual(figure.sourcePanel, { present: true, open: false, display: figure.sourcePanel.display });
    assert.notEqual(figure.sourcePanel.display, "none", "the source panel is shown beside the error");
    assert.deepEqual(problems, []);
  } finally {
    await opened.close();
  }
});
