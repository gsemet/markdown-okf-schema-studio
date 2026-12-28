/**
 * The diagrams that only the registered layout engine and plugins of Mermaid draw as asked, and the
 * check of their drawing, for the preview page and the embeddable Studio.
 */
import * as assert from "node:assert/strict";

import type { Frame, Page } from "playwright-core";

export const fence = (source: readonly string[]): string => ["```mermaid", ...source, "```", ""].join("\n");

const LINKS = ["  A[Start] --> B{Ready?}", "  B -->|yes| C[Run]", "  B -->|no| D[Wait]", "  D --> B", "  A --> C", "  C --> E[End]", "  D --> E"];
export const layout = (name: string): string[] => ["---", "config:", `  layout: ${name}`, "---"];

const SOURCES: ReadonlyArray<readonly string[]> = [
  [...layout("dagre"), "flowchart TD", ...LINKS],
  [...layout("elk"), "flowchart TD", ...LINKS],
  ["flowchart-elk TD", ...LINKS],
  ["---", "config:", "  look: handDrawn", "---", "flowchart TD", ...LINKS],
  ["flowchart TD", ...LINKS],
  ["flowchart LR", "  M[\"$$\\frac{a}{b}$$\"] --> N[Plain]"],
];

/** A Markdown text of those diagrams. */
export const PLUGIN_DOCUMENT = SOURCES.map(fence).join("\n");

/** Waits for `count` diagrams, all drawn, and returns their SVG documents. */
export async function drawnImages(page: Page | Frame, count: number): Promise<string[]> {
  await page.waitForFunction((expected) => {
    const diagrams = [...document.querySelectorAll(".myst-mermaid-diagram")];
    return diagrams.length === expected && diagrams.every((diagram) => diagram.getAttribute("data-render-state") !== null);
  }, count, { timeout: 90_000 });
  const drawn = await page.evaluate(() => [...document.querySelectorAll(".myst-mermaid-diagram")].map((diagram) => ({
    state: diagram.getAttribute("data-render-state"),
    src: diagram.querySelector("img.myst-mermaid-image")?.getAttribute("src") ?? "",
    error: diagram.querySelector(".myst-mermaid-error")?.textContent ?? "",
  })));
  assert.deepEqual(drawn.map((diagram) => [diagram.state, diagram.error]), drawn.map(() => ["rendered", ""]));
  return drawn.map((diagram) => decodeURIComponent(diagram.src.slice(diagram.src.indexOf(",") + 1)));
}

/** The outlines of the drawing, in order: how its lines are routed and its shapes drawn. */
export const outlines = (svg: string): string[] => [...svg.matchAll(/<(path|rect|polygon|circle)\b[^>]*>/gu)]
  .map(([element, tag]) => `${tag} ${/ d="([^"]*)"| points="([^"]*)"/u.exec(element)?.slice(1).join("") ?? ""}`);

/** Checks the drawings of {@link PLUGIN_DOCUMENT} that `page` shows. */
export async function assertDrawnByPlugins(page: Page | Frame): Promise<void> {
  const [dagre, elk, keyword, handDrawn, plain, math] = await drawnImages(page, SOURCES.length);
  // Without its layout engine or plugin, Mermaid warns and draws the plain diagram instead.
  assert.notDeepEqual(outlines(elk!), outlines(dagre!), "layout: elk is routed by ELK, not by dagre");
  assert.notDeepEqual(outlines(keyword!), outlines(dagre!), "flowchart-elk is routed by ELK, not by dagre");
  assert.notDeepEqual(outlines(handDrawn!), outlines(plain!), "look: handDrawn is drawn by hand");
  assert.deepEqual(outlines(plain!), outlines(elk!), "a flowchart with no layout of its own is routed by ELK");
  assert.match(math!, /<g role="math"/u, "a $$ label is typeset by the math plugin");
  assert.doesNotMatch(math!, /\$\$/u, "and not shown as written");
  assert.match(math!, />Plain</u, "the other label of the diagram is text");
}
