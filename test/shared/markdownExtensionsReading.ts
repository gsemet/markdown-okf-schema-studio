/**
 * What a reader sees at the end of the first markdown-extensions path, read in the shown page: text
 * and computed style. The walk on the walk bench and the acceptance in VS Code open the same
 * fixture and call the same function, so the two cannot drift apart.
 */
import * as assert from "node:assert/strict";
import type { Frame, Page } from "playwright-core";

/** The page of the walk bench, or the frame of the preview in VS Code. */
type ShownPage = Page | Frame;

const CONTENT = "#sphinx-myst-preview-content";

/** Path "legacy bold alert markers and coloured spans": `bold-alerts-and-colours.md`. */
export async function assertReadsBoldAlertsAndColours(shown: ShownPage): Promise<void> {
  await shown.locator(`${CONTENT} .admonition`).nth(2).waitFor();
  const read = await shown.locator(CONTENT).evaluate((content) => {
    const panels = Array.from(content.querySelectorAll<HTMLElement>(".admonition"), (panel) => {
      const title = panel.querySelector<HTMLElement>(".admonition-title");
      const look = getComputedStyle(panel);
      return {
        title: title?.innerText.trim(),
        body: panel.innerText.replace(title?.innerText ?? "", "").trim(),
        edge: parseFloat(look.borderInlineStartWidth),
        accent: look.borderInlineStartColor,
      };
    });
    const span = (words: string) => {
      // The innermost element that holds exactly these words is the one whose colours they are read in.
      const element = Array.from(content.querySelectorAll<HTMLElement>("span"))
        .filter((candidate) => candidate.textContent === words).at(-1);
      if (!element) return undefined;
      const look = getComputedStyle(element);
      return {
        colour: look.color,
        background: look.backgroundColor,
        image: look.backgroundImage,
        position: look.position,
        declared: Array.from(element.style),
        givenBackground: element.getAttribute("data-okf-background"),
      };
    };
    return {
      panels,
      quotes: content.querySelectorAll("blockquote").length,
      coloured: span("coloured words"),
      guarded: span("guarded words"),
    };
  });
  console.log(`MDEXT-001 S1 spans: ${JSON.stringify({ coloured: read.coloured, guarded: read.guarded })}`);

  assert.deepEqual(read.panels.map(({ title, body }) => ({ title, body })), [
    { title: "Note", body: "The build writes into the output folder." },
    { title: "Important", body: "Sign the package before you publish it." },
    { title: "Warning", body: "A forced push drops the commits of others." },
  ], "the three quotes are not panels with their title and their line, without the marker");
  assert.equal(read.quotes, 0, "a plain block quote is left");
  assert.ok(read.panels.every((panel) => panel.edge > 0), `a panel has no accent edge: ${JSON.stringify(read.panels)}`);
  assert.equal(new Set(read.panels.map((panel) => panel.accent)).size, 3,
    `the three panels have not three accent colours: ${read.panels.map((panel) => panel.accent).join(", ")}`);

  assert.deepEqual(read.coloured, {
    colour: "rgb(176, 0, 32)",
    background: "rgb(255, 243, 205)",
    image: "none",
    position: "static",
    declared: ["color", "background-color"],
    givenBackground: "#fff3cd",
  }, "the first span has not exactly the colour and background written");
  assert.deepEqual(read.guarded, {
    colour: "rgb(26, 127, 55)",
    background: "rgba(0, 0, 0, 0)",
    image: "none",
    position: "static",
    declared: ["color"],
    givenBackground: null,
  }, "the second span keeps more than its safe colour");
}
