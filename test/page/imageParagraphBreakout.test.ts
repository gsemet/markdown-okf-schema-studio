/**
 * Requirement test of the Auto width rule for image paragraphs in a real browser: a top-level
 * paragraph holding no text and only images, each one bare or alone in a link, widens to its widest
 * image up to the available area, and each image keeps its aspect ratio and is no wider than the
 * paragraph; in Margin nothing is marked. The page is the real preview (render pipeline, shipped
 * stylesheet, page runtime built from `src/`) with images of known sizes written beside the
 * page (PNG files: the renderer keeps no data URI), loaded as `chromiumPage.ts` loads the page.
 * Every assertion is a relation between the widths the page itself reports and the sizes of the
 * images, so it holds on every platform. Skipped, with a
 * message, when no Chromium can start here, unless STUDIO_REQUIRE_CHROMIUM=1.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

import type { Page } from "playwright-core";

import { buildPage, drawn, launch, openPage } from "./chromiumPage";
import { png } from "./pngFixture";

const PANE = 1200;
/** The 16 px gutter on each side of the available area. */
const AREA_GUTTERS = 32;

const NARROW = { width: 300, height: 200 };
const WIDE = { width: 1000, height: 250 };
const HUGE = { width: 4000, height: 400 };
/** The pictures of the page, written beside it: the name of a picture is its alt text and its file name. */
const PICTURES: Record<string, { width: number; height: number }> = {
  linked: WIDE, "pair-narrow": NARROW, "pair-wide": WIDE, "links-narrow": NARROW, "links-wide": WIDE,
  "huge-narrow": NARROW, "huge-wide": HUGE,
};
const image = (name: string): string => `![${name}](${name}.png)`;
const linked = (name: string, target: string): string => `[${image(name)}](https://example.org/${target})`;

const MARKDOWN = [
  "# Image paragraphs", "Some text before the images.",
  linked("linked", "one"),
  `${image("pair-narrow")} ${image("pair-wide")}`,
  `${linked("links-narrow", "a")} ${linked("links-wide", "b")}`,
  `${image("huge-narrow")} ${image("huge-wide")}`,
  "Some text after the images.",
].join("\n\n") + "\n";

/** Each paragraph, by the alt text of its first image, with the widest natural width of its images. */
const PARAGRAPHS: ReadonlyArray<readonly [string, number]> = [
  ["linked", WIDE.width], ["pair-narrow", WIDE.width], ["links-narrow", WIDE.width], ["huge-narrow", HUGE.width],
];

interface ImageBox { name: string; width: number; height: number; naturalWidth: number; naturalHeight: number }
interface ParagraphBox {
  name: string;
  wide: boolean;
  breakout: string;
  width: number;
  images: ImageBox[];
}
interface Layout {
  column: number;
  available: number;
  marked: number;
  paragraphs: ParagraphBox[];
}

/** Settles the layout passes once the images are loaded, then reads the geometry of the page. */
async function measure(page: Page): Promise<Layout> {
  await page.waitForFunction(() => [...document.querySelectorAll("#sphinx-myst-preview-content img")]
    .every((element) => (element as HTMLImageElement).complete && (element as HTMLImageElement).naturalWidth > 0));
  for (let turn = 0; turn < 5; turn += 1) await drawn(page);
  return page.evaluate((gutters) => {
    const content = document.getElementById("sphinx-myst-preview-content")!;
    const style = getComputedStyle(content);
    const root = document.documentElement;
    const reserve = parseFloat(getComputedStyle(root).getPropertyValue("--sphinx-preview-toc-reserve")) || 0;
    const paragraphs = [...content.querySelectorAll(":scope > p")].filter((paragraph) => paragraph.querySelector("img")).map((paragraph) => {
      const images = [...paragraph.querySelectorAll("img")].map((element) => {
        const box = element.getBoundingClientRect();
        return {
          name: element.getAttribute("alt")!, width: box.width, height: box.height,
          naturalWidth: element.naturalWidth, naturalHeight: element.naturalHeight,
        };
      });
      return {
        name: images[0]!.name,
        wide: paragraph.hasAttribute("data-sphinx-preview-wide"),
        breakout: (paragraph as HTMLElement).style.getPropertyValue("--sphinx-preview-breakout"),
        width: paragraph.getBoundingClientRect().width,
        images,
      };
    });
    return {
      column: content.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
      available: root.clientWidth - reserve - gutters,
      marked: content.querySelectorAll("[data-sphinx-preview-wide]").length,
      paragraphs,
    };
  }, AREA_GUTTERS);
}

async function nextWidthMode(page: Page, mode: "margin" | "auto" | "full"): Promise<void> {
  await page.evaluate(() => document.querySelector<HTMLElement>("[data-sphinx-preview-width-toggle]")!.click());
  await page.waitForFunction((expected) => document.documentElement.getAttribute("data-sphinx-preview-width") === expected, mode);
}

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-022#S10
test("Auto widens a linked image and a paragraph of several images to its widest image, in a real browser",
  { timeout: 120_000 }, async (t) => {
    // The renderer keeps an image only when its file exists: the folder is made first, then the page.
    const folder = await buildPage("A page whose folder takes the pictures.\n");
    for (const [name, size] of Object.entries(PICTURES)) {
      fs.writeFileSync(path.join(path.dirname(folder), `${name}.png`), png(size.width, size.height));
    }
    const pagePath = await buildPage(MARKDOWN, undefined, folder);
    const browser = await launch(t);
    if (!browser) return;
    try {
      const page = await openPage(browser, pagePath);
      await page.setViewportSize({ width: PANE, height: 900 });

      // Margin: the column, nothing marked.
      const margin = await measure(page);
      assert.equal(margin.paragraphs.length, PARAGRAPHS.length, "the four image paragraphs");
      assert.equal(margin.marked, 0, "Margin marks nothing");
      assert.ok(margin.column > 300 && margin.column < WIDE.width - 100, `a column narrower than the wide image (${margin.column})`);

      // Auto: each paragraph widens to its widest image, capped at the available area.
      await nextWidthMode(page, "auto");
      const auto = await measure(page);
      t.diagnostic(`column ${auto.column}, available ${auto.available}, paragraphs ${auto.paragraphs.map((p) => `${p.name} ${p.width}`).join(", ")}`);
      for (const [name, widest] of PARAGRAPHS) {
        const paragraph = auto.paragraphs.find((candidate) => candidate.name === name)!;
        const breakout = Math.min(Math.ceil(widest - auto.column), Math.floor(auto.available - auto.column));
        assert.ok(paragraph.wide, `${name} is marked wide`);
        assert.equal(paragraph.breakout, `${breakout}px`, `${name}: the breakout of its widest image, capped at the available area`);
        assert.ok(Math.abs(paragraph.width - (auto.column + breakout)) <= 1, `${name}: ${paragraph.width} is the column plus its breakout`);
        for (const picture of paragraph.images) {
          assert.ok(picture.width <= paragraph.width + 1, `${picture.name} is no wider than its paragraph`);
          const expected = picture.width * picture.naturalHeight / picture.naturalWidth;
          assert.ok(Math.abs(picture.height - expected) <= 1, `${picture.name} keeps its aspect ratio (${picture.width} x ${picture.height})`);
        }
      }
      const huge = auto.paragraphs.find((candidate) => candidate.name === "huge-narrow")!;
      assert.ok(huge.width < HUGE.width, "a 4000 px image is capped at the available area");

      // Margin again (after Full width): the column, nothing marked.
      await nextWidthMode(page, "full");
      await nextWidthMode(page, "margin");
      const back = await measure(page);
      assert.equal(back.marked, 0, "Margin marks nothing");
    } finally {
      await browser.close();
    }
  });
