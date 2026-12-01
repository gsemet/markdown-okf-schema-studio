/**
 * Drift test of `docs/how-we-ship.md`: its links and images resolve, the figure of the release steps
 * names its two steps, and the page shows the steps of a release, no timeline of one release. No SwRS
 * covers the text of this page, so no requirement marker.
 */
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import test from "node:test";

import { EXTENSION_ROOT } from "../reportPaths";
import { brokenLinks } from "./pageLinks";

const PAGE_FOLDER = path.join(EXTENSION_ROOT, "docs");
const FIGURE = "../images/how-we-ship/release-steps.svg";

function read(...file: string[]): string {
  return fs.readFileSync(path.join(EXTENSION_ROOT, ...file), "utf8").replace(/\r\n?/gu, "\n");
}

function shippedPage(): string {
  return read("docs", "how-we-ship.md");
}

test("every relative link and image of How we ship resolves from docs/", () => {
  assert.deepEqual(brokenLinks(shippedPage(), PAGE_FOLDER), []);
});

test("the figure of the release steps has a title and a description of its two steps", () => {
  const svg = read("images", "how-we-ship", "release-steps.svg");
  assert.match(svg, /<title\b[^>]*>[^<]*\S[^<]*<\/title>/u);
  const description = /<desc\b[^>]*>([^<]*)<\/desc>/u.exec(svg)?.[1] ?? "";
  assert.ok(description.includes("Step 1") && description.includes("Step 2"), "the description names both steps");
  assert.match(svg, /role="img"/u);
  assert.match(svg, /aria-labelledby=/u);
});

test("How we ship shows the figure of the release steps once, with an alternative text", () => {
  const alts = [...shippedPage().matchAll(/!\[([^\]]*)\]\(([^)\s]+)\)/gu)].filter((match) => match[2] === FIGURE).map((match) => match[1].trim());
  assert.equal(alts.length, 1, `the page shows ${FIGURE} once`);
  assert.notEqual(alts[0], "");
});

test("How we ship tells the steps of a release, not the hours of one", () => {
  const page = shippedPage();
  assert.ok(page.split("\n").includes("## How a release ships"), "the release section has its heading");
  assert.ok(!/hour by hour/iu.test(page), "no hour by hour");
  assert.ok(!page.includes("release-1-6-1.svg"), "the timeline of 1.6.1 is gone");
  assert.ok(!page.split("\n").some((line) => line.startsWith("| Time")), "no table of times");
  assert.ok(!fs.existsSync(path.join(EXTENSION_ROOT, "images", "how-we-ship", "release-1-6-1.svg")), "the timeline picture is deleted");
  const introduction = page.split("\n\n")[1] ?? "";
  assert.ok(introduction.includes("the steps of a release") && !introduction.includes("1.6.1"), "the introduction names the steps of a release, not 1.6.1");
});

test("What the release taught us opens with the release it follows", () => {
  const taught = shippedPage().split("## What the release taught us\n\n")[1] ?? "";
  assert.ok(taught.startsWith("After release 1.6.1, two remarks of the owner"), taught.slice(0, 60));
});
