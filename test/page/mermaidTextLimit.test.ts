/**
 * Requirement test of Mermaid's own text limit, in headless Chromium with the real Mermaid bundle:
 * a `.mmd` FILE of more than 50,000 characters (under the 5 MiB the host reads), read through the
 * real render pipeline, and a fence of the SAME text both show Studio's error box with the message of
 * Mermaid's limit (Mermaid refuses to draw a text over it). A small diagram is drawn beside them.
 * Skipped, with a message, when no Chromium can start here.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { openPreviewPage } from "./chartPage";

const BIG = `graph TD\n${"  A-->B\n".repeat(8_000)}`;
const SMALL = "graph TD\n  Start --> Finish\n";
const LIMIT_MESSAGE = /^The diagram text is \d+ characters long, over the limit of 50000\./u;

// @tests_req SwRS-MDOKFSTUDIO-DIAG-035#S3
test("a .mmd file and a fence of the same text over 50,000 characters both show the error box with Mermaid's limit", async (t) => {
  assert.ok(BIG.length > 50_000 && BIG.length < 5 * 1024 * 1024);
  const markdown = `# Mermaid limit\n\n\`\`\`{mermaid} big.mmd\n\`\`\`\n\n\`\`\`mermaid\n${BIG}\`\`\`\n\n\`\`\`mermaid\n${SMALL}\`\`\`\n`;
  const opened = await openPreviewPage(markdown, { "big.mmd": BIG }, "light", "cream", "mermaid");
  if (!opened) {
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return;
  }
  try {
    const { page } = opened;
    await page.waitForFunction(
      () => document.querySelectorAll(".myst-mermaid-diagram").length === 3
        && [...document.querySelectorAll<HTMLElement>(".myst-mermaid-diagram")].every((diagram) => diagram.dataset.renderState !== undefined),
      undefined, { timeout: 90_000 },
    );
    const drawn = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".myst-mermaid-diagram")].map((diagram) => {
      const image = diagram.querySelector<HTMLImageElement>("img");
      return {
        state: diagram.dataset.renderState,
        inFile: diagram.closest("a.myst-diagram-file") !== null,
        errors: [...diagram.querySelectorAll(".myst-diagram-error pre")].map((reason) => reason.textContent ?? ""),
        picture: image === null ? null : decodeURIComponent(image.src.slice(image.src.indexOf(",") + 1)),
      };
    }));
    assert.equal(drawn.length, 3);
    const [file, fence, small] = drawn;
    assert.equal(file!.inFile, true, "the first diagram is the file's");
    assert.equal(fence!.inFile, false, "the second is the fence's");
    for (const [name, diagram] of [["file", file!], ["fence", fence!]] as const) {
      assert.equal(diagram.state, "error", `${name}: not drawn`);
      assert.equal(diagram.errors.length, 1, `${name}: one error box`);
      assert.match(diagram.errors[0]!, LIMIT_MESSAGE, `${name}: the box gives Mermaid's limit`);
      assert.equal(diagram.picture, null, `${name}: no picture`);
    }
    assert.equal(small!.state, "rendered", "small diagram: drawn");
    assert.deepEqual(small!.errors, [], "small diagram: no error box");
    assert.ok(small!.picture!.includes("Start") && small!.picture!.includes("Finish"), "a small diagram draws its own text");
  } finally {
    await opened.close();
  }
});
