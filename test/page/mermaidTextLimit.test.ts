/**
 * Requirement test of Mermaid's own text limit, in headless Chromium with the real Mermaid bundle:
 * a `.mmd` FILE of more than 50,000 characters (under the 5 MiB the host reads), read through the
 * real render pipeline, and a fence of the SAME text both draw what Mermaid draws for a text over its
 * limit, a picture whose one box says "Maximum text size in diagram exceeded" (Mermaid swaps the
 * text for that message and draws it; it does not fail). A small diagram is drawn beside them to show
 * the picture is the limit's, not any picture. Skipped, with a message, when no Chromium can start here.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { openPreviewPage } from "./chartPage";

const BIG = `graph TD\n${"  A-->B\n".repeat(8_000)}`;
const SMALL = "graph TD\n  Start --> Finish\n";
const LIMIT_MESSAGE = "Maximum text size in diagram exceeded";

// @tests_req SwRS-MDOKFSTUDIO-DIAG-136#S3
test("a .mmd file and a fence of the same text over 50,000 characters both draw Mermaid's own limit picture", async (t) => {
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
        && [...document.querySelectorAll<HTMLElement>(".myst-mermaid-diagram")].every((diagram) => diagram.dataset.renderState === "rendered"),
      undefined, { timeout: 90_000 },
    );
    const drawn = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".myst-mermaid-diagram")].map((diagram) => {
      const image = diagram.querySelector<HTMLImageElement>("img");
      return {
        state: diagram.dataset.renderState,
        inFile: diagram.closest("a.myst-diagram-file") !== null,
        errors: diagram.querySelectorAll(".myst-diagram-error").length,
        picture: image === null ? null : decodeURIComponent(image.src.slice(image.src.indexOf(",") + 1)),
      };
    }));
    assert.equal(drawn.length, 3);
    const [file, fence, small] = drawn;
    assert.equal(file!.inFile, true, "the first diagram is the file's");
    assert.equal(fence!.inFile, false, "the second is the fence's");
    for (const [name, diagram] of [["file", file!], ["fence", fence!], ["small diagram", small!]] as const) {
      assert.equal(diagram.state, "rendered", `${name}: drawn`);
      assert.equal(diagram.errors, 0, `${name}: no error box`);
      assert.ok(diagram.picture, `${name}: a picture`);
    }
    assert.ok(file!.picture!.includes(LIMIT_MESSAGE), "the file's picture says Mermaid's limit message");
    assert.ok(fence!.picture!.includes(LIMIT_MESSAGE), "the fence's picture says Mermaid's limit message");
    assert.ok(!small!.picture!.includes(LIMIT_MESSAGE), "a small diagram does not");
    assert.ok(small!.picture!.includes("Start") && small!.picture!.includes("Finish"), "a small diagram draws its own text");
  } finally {
    await opened.close();
  }
});
