/**
 * Requirement test of the layout of the published site in a real browser. The main pages are built
 * with the shipped `pageDocument` around `renderMarkdownBody` of the real Markdown files, and the
 * requirements viewer is written by `writeViewerPages` from the fixture model and its trace, then all
 * is served on 127.0.0.1: a table spans its column with left headers, short first-column labels do not
 * wrap and long ones do, a wide table scrolls in its own box, the Tested by list has the side margin of
 * the scenario columns and the ten figures of the requirements home sit in two rows of five. Requests to
 * any other origin are aborted, so the test never waits on a host outside the machine. Skipped, with a
 * message, when no Chromium can start, unless STUDIO_REQUIRE_CHROMIUM=1.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as http from "node:http";
import type { AddressInfo } from "node:net";
import * as os from "node:os";
import * as path from "node:path";
import { after, test, type TestContext } from "node:test";

import { chromium, type Browser, type Page } from "playwright-core";

import { pinSiteFonts } from "../page/pinnedFont";
import { EXTENSION_ROOT } from "../reportPaths";
import { pageDocument, renderMarkdownBody } from "./buildSite";
import { fixtureReport, fixtureTrace } from "./requirementsViewer/fixture";
import { TRACE_FILE_NAME, type ViewerModel } from "./requirementsViewer/model";
import { readExampleFiles, withExampleFiles } from "./requirementsViewer/realExample";
import { viewerPages, writeViewerPages } from "./requirementsViewer/write";

const TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".png": "image/png", ".svg": "image/svg+xml", ".webp": "image/webp", ".jpg": "image/jpeg",
};
/** The pages written from Markdown: source, then output path in the site. */
const MAIN_PAGES = [
  ["README.md", "index.html"],
  ["docs/how-we-ship.md", "docs/how-we-ship.html"],
  ["docs/how-we-test.md", "docs/how-we-test.html"],
  ["docs/user/comparison.md", "docs/user/comparison.html"],
] as const;
const BEHAVIOUR_ID = "SwRS-X-010";

interface BuiltSite {
  readonly root: string;
  readonly model: ViewerModel;
  readonly behaviourDir: string;
  readonly homeDir: string;
}

let built: Promise<BuiltSite> | undefined;
let builtRoot: string | undefined;

/** The fixture site of every test of this file, written once in a folder of the temp directory. */
function site(): Promise<BuiltSite> {
  built ??= (async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "site-layout-"));
    builtRoot = root;
    for (const [source, output] of MAIN_PAGES) {
      const body = await renderMarkdownBody(fs.readFileSync(path.join(EXTENSION_ROOT, source), "utf8"), source, output);
      const file = path.join(root, ...output.split("/"));
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, pageDocument(path.basename(output, ".html"), output, body));
    }
    const reports = path.join(root, "reports-input");
    fs.mkdirSync(reports);
    // The example requirement lists the files its real requirement file lists, so the home page shows real excerpts.
    fs.writeFileSync(path.join(reports, "requirements-report.json"), withExampleFiles(fixtureReport(), readExampleFiles(EXTENSION_ROOT)));
    fs.writeFileSync(path.join(reports, TRACE_FILE_NAME), fixtureTrace());
    const model = writeViewerPages(root, path.join(reports, "requirements-report.json"), EXTENSION_ROOT);
    assert.ok(model, "the fixture report loads");
    assert.ok(model.stats.hasTrace, "the fixture trace loads");
    const pages = viewerPages(model, EXTENSION_ROOT);
    const behaviour = pages.find((spec) => spec.level === "behaviour" && spec.dir.endsWith(BEHAVIOUR_ID));
    assert.ok(behaviour, `the page of ${BEHAVIOUR_ID} is written`);
    return { root, model, behaviourDir: behaviour.dir, homeDir: (pages[0] as { dir: string }).dir };
  })();
  return built;
}

after(() => {
  if (builtRoot) fs.rmSync(builtRoot, { recursive: true, force: true });
});

/** Serves the written site, then the files of the repository (the pictures the pages name), nothing else. */
function serve(...roots: string[]): http.Server {
  return http.createServer((request, response) => {
    const pathname = decodeURIComponent(new URL(request.url ?? "/", "http://127.0.0.1").pathname);
    for (const root of roots) {
      const asked = path.join(root, path.normalize(pathname));
      const file = pathname.endsWith("/") ? path.join(asked, "index.html") : asked;
      if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) continue;
      response.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" });
      response.end(fs.readFileSync(file));
      return;
    }
    response.writeHead(404).end();
  });
}

/** Runs `check` with an opener of pages of the written site in a fresh Chromium; skips the test when none can start. */
async function withSite(t: TestContext, check: (open: (route: string, width: number) => Promise<Page>, built: BuiltSite) => Promise<void>): Promise<void> {
  const written = await site();
  let browser: Browser;
  try {
    browser = await chromium.launch();
  } catch (error) {
    if (process.env.STUDIO_REQUIRE_CHROMIUM === "1") throw new Error(`Chromium is required (STUDIO_REQUIRE_CHROMIUM=1) and cannot start: ${error instanceof Error ? error.message : String(error)}`);
    return t.skip("no Chromium can start here (run `just dev` to install it)");
  }
  const server = serve(written.root, EXTENSION_ROOT);
  try {
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const errors: string[] = [];
    const open = async (route: string, width: number): Promise<Page> => {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      page.on("pageerror", (error) => errors.push(error.message));
      await page.route("**/*", (intercepted) => (new URL(intercepted.request().url()).origin === origin ? intercepted.continue() : intercepted.abort()));
      await page.goto(`${origin}/${route}`, { waitUntil: "networkidle" });
      await pinSiteFonts(page);
      return page;
    };
    await check(open, written);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.closeAllConnections();
    server.close();
  }
}

/** What a test reads of a table, run in the page: the box it spans, how it aligns and how high its cells are. */
interface TableFacts {
  readonly short: boolean;
  readonly tableWidth: number;
  readonly mainContentWidth: number;
  readonly wrapWidth: number;
  readonly headerAlignments: readonly string[];
  readonly firstCells: readonly { readonly text: string; readonly height: number; readonly fontSize: number }[];
  readonly pageScrollsSideways: boolean;
}

/** The table whose first header cell reads `header`, in the page. */
function tableFacts(header: string): TableFacts {
  const table = [...document.querySelectorAll("table")].find((candidate) => candidate.querySelector("th")?.textContent?.trim() === header);
  if (!table) throw new Error(`no table starts with the header ${header}`);
  const main = document.querySelector("main") as HTMLElement;
  const style = getComputedStyle(main);
  const textHeight = (cell: Element): number => {
    const range = document.createRange();
    range.selectNodeContents(cell);
    return range.getBoundingClientRect().height;
  };
  const wrap = table.parentElement as HTMLElement;
  return {
    short: table.classList.contains("short-labels"),
    tableWidth: table.getBoundingClientRect().width,
    mainContentWidth: main.getBoundingClientRect().width - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight),
    wrapWidth: wrap.getBoundingClientRect().width,
    headerAlignments: [...table.querySelectorAll("th")].map((cell) => getComputedStyle(cell).textAlign),
    firstCells: [...table.querySelectorAll("tbody tr")].map((row) => row.firstElementChild as Element).map((cell) => ({
      text: (cell.textContent ?? "").trim(), height: textHeight(cell), fontSize: Number.parseFloat(getComputedStyle(cell).fontSize),
    })),
    pageScrollsSideways: document.documentElement.scrollWidth > document.documentElement.clientWidth + 0.5,
  };
}

const near = (actual: number, expected: number, within: number, message: string): void => {
  assert.ok(Math.abs(actual - expected) <= within, `${message}: ${actual} against ${expected}`);
};

function cell(facts: TableFacts, text: string): TableFacts["firstCells"][number] {
  const found = facts.firstCells.find((candidate) => candidate.text === text);
  assert.ok(found, `the table has the cell ${text}: ${facts.firstCells.map((candidate) => candidate.text).join(" | ")}`);
  return found;
}

test("How we ship: its tables span the column, headers sit left and short labels stay on one line", async (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-013#S5
  await withSite(t, async (open) => {
    const page = await open("docs/how-we-ship.html", 1128);
    const roles = await page.evaluate(tableFacts, "Role");
    assert.ok(roles.short, "the Who does what table carries short-labels");
    near(roles.tableWidth, roles.mainContentWidth, 1, "the table is as wide as the content box of main");
    assert.deepEqual([...new Set(roles.headerAlignments)], ["left"]);
    const owner = cell(roles, "Owner");
    assert.ok(owner.height < 1.8 * owner.fontSize, "the Owner cell is one line");
    for (const label of ["Chief of Staff", "Release driver"]) near(cell(roles, label).height, owner.height, 1, `${label} is one line high`);

    const steps = await page.evaluate(tableFacts, "Step");
    assert.ok(steps.short);
    near(steps.tableWidth, steps.mainContentWidth, 1, "the steps table is as wide as the content box of main");
    near(cell(steps, "1. Pick and grill").height, owner.height, 1, "1. Pick and grill is one line high");
    await page.close();
  });
});

test("the comparison page: its feature table spans main and a long first cell wraps", async (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-013#S5
  await withSite(t, async (open) => {
    const page = await open("docs/user/comparison.html", 1128);
    const features = await page.evaluate(tableFacts, "Studio feature");
    assert.ok(!features.short, "a table with long first-column cells is not short-labels");
    near(features.tableWidth, features.mainContentWidth, 1, "the table is as wide as the content box of main");
    assert.deepEqual([...new Set(features.headerAlignments)], ["left"]);
    const longest = features.firstCells.reduce((best, candidate) => (candidate.text.length > best.text.length ? candidate : best));
    assert.ok(longest.text.length >= 100, `the longest first cell has ${longest.text.length} characters`);
    assert.ok(longest.height > 1.8 * longest.fontSize, `the longest first cell wraps (${longest.height} px high)`);
    assert.ok(!features.pageScrollsSideways, "the page does not scroll sideways");
    await page.close();
  });
});

test("guard: the README's Cream and Dark picture table wraps and its pictures stay in their column", async (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-013#S5
  await withSite(t, async (open) => {
    const page = await open("index.html", 1128);
    const facts = await page.evaluate(tableFacts, "Cream");
    assert.ok(!facts.short, "a first-column cell holding a picture leaves the table wrapping");
    const pictures = await page.evaluate(() => {
      const table = [...document.querySelectorAll("table")].find((candidate) => candidate.querySelector("th")?.textContent?.trim() === "Cream") as HTMLTableElement;
      return [...table.querySelectorAll("img")].map((image) => {
        const cellBox = (image.closest("td") as HTMLElement).getBoundingClientRect();
        const box = image.getBoundingClientRect();
        return { loaded: image.naturalWidth > 0, left: box.left - cellBox.left, right: cellBox.right - box.right };
      });
    });
    assert.ok(pictures.length >= 2, "the table has its pictures");
    for (const picture of pictures) assert.ok(picture.loaded && picture.left >= -0.5 && picture.right >= -0.5, JSON.stringify(picture));
    assert.ok(!facts.pageScrollsSideways, "the page does not scroll sideways");
    await page.close();
  });
});

test("guard: the requirements home's area table spans its box and its area titles stay on one line", async (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-013#S5
  await withSite(t, async (open, { homeDir }) => {
    const page = await open(`${homeDir}/`, 1128);
    const areas = await page.evaluate(tableFacts, "Area");
    near(areas.tableWidth, areas.wrapWidth, 1, "the table spans .req-table-wrap");
    assert.ok(areas.firstCells.length >= 2, "the table lists the areas");
    for (const area of areas.firstCells) assert.ok(area.height < 1.8 * area.fontSize, `${area.text} is one line high`);
    await page.close();
  });
});

test("a wide table scrolls in its own box at 420 px, not the page", async (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-013#S5
  await withSite(t, async (open) => {
    const page = await open("docs/how-we-test.html", 420);
    const facts = await page.evaluate(() => {
      const table = [...document.querySelectorAll("table")].find((candidate) => candidate.querySelector("th")?.textContent?.trim() === "Test level") as HTMLTableElement;
      const box = table.closest(".table-scroll") as HTMLElement;
      const overflow = getComputedStyle(box).overflowX;
      const before = box.scrollLeft;
      box.scrollLeft = 40;
      const scrolled = box.scrollLeft;
      box.scrollLeft = before;
      return {
        tableWidth: table.getBoundingClientRect().width, boxWidth: box.getBoundingClientRect().width, boxScrollWidth: box.scrollWidth, overflow, scrolled,
        pageScrollWidth: document.documentElement.scrollWidth, windowWidth: window.innerWidth,
      };
    });
    assert.ok(facts.tableWidth > facts.boxWidth, `the table (${facts.tableWidth} px) is wider than its box (${facts.boxWidth} px)`);
    assert.ok(facts.boxScrollWidth > facts.boxWidth && facts.overflow === "auto" && facts.scrolled > 0, "the box scrolls");
    assert.equal(facts.pageScrollWidth, facts.windowWidth, "the page does not scroll sideways");
    await page.close();
  });
});

test("a behaviour page: the Tested by list has the side margin of the scenario columns", async (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-009#S5
  await withSite(t, async (open, { behaviourDir }) => {
    const page = await open(`${behaviourDir}/`, 1128);
    const edges = await page.evaluate(() => {
      const card = document.querySelector("details.scn") as HTMLDetailsElement;
      card.open = true;
      const textLeft = (node: Element): number => {
        const range = document.createRange();
        range.selectNodeContents(node);
        return range.getBoundingClientRect().left;
      };
      const tags = card.querySelectorAll(".scn-tests .tag");
      return {
        given: textLeft(card.querySelector(".gwt div") as Element),
        testedBy: textLeft(card.querySelector(".scn-tests b") as Element),
        firstFile: textLeft(card.querySelector(".scn-tests .files a") as Element),
        tags: tags.length,
        gap: card.getBoundingClientRect().right - (tags[tags.length - 1] as Element).getBoundingClientRect().right,
      };
    });
    near(edges.testedBy, edges.given, 1, "the Tested by text starts where the Given text does");
    near(edges.firstFile, edges.given, 1, "the first file path starts where the Given text does");
    assert.ok(edges.tags >= 1);
    assert.ok(edges.gap >= 13, `the last tag ends ${edges.gap} px from the card's border`);
    await page.close();
  });
});

test("the requirements home shows ten cards in two rows of five", async (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-001#S5
  await withSite(t, async (open, { homeDir }) => {
    const page = await open(`${homeDir}/`, 1128);
    const tops = await page.evaluate(() => [...document.querySelectorAll(".req-stats .req-stat")].map((card) => Math.round(card.getBoundingClientRect().top)));
    assert.equal(tops.length, 10, "ten cards");
    const rows = [...new Set(tops)];
    assert.equal(rows.length, 2, `two rows: ${tops.join(", ")}`);
    for (const top of rows) assert.equal(tops.filter((candidate) => candidate === top).length, 5, `five cards at ${top}`);
    await page.close();
  });
});

/** What a test reads of the example excerpts of the requirements home, run in the page. */
interface ExcerptFacts {
  readonly lines: number;
  readonly emphasised: number;
  readonly emphasisedBackground: string;
  readonly otherBackground: string;
  readonly bandReachesEnd: boolean;
  readonly scrolls: boolean;
  readonly gutter: readonly { readonly content: string; readonly number: string; readonly width: number; readonly select: string; readonly copied: boolean }[];
  readonly colour: { readonly named: string; readonly drawn: string } | undefined;
}

test("the requirements home shows the radio example in coloured code with a numbered gutter and a full-width band", async (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-001#S1
  await withSite(t, async (open, { homeDir }) => {
    for (const width of [1128, 600]) {
      const page = await open(`${homeDir}/`, width);
      const blocks = await page.evaluate((): ExcerptFacts[] => [...document.querySelectorAll(".req-example pre")].map((pre) => {
        const lines = [...pre.querySelectorAll<HTMLElement>(".myst-code-line")];
        const emphasised = lines.filter((line) => line.classList.contains("myst-code-line-emphasized"));
        const other = lines.find((line) => !line.classList.contains("myst-code-line-emphasized"));
        const backgroundOf = (line: HTMLElement | undefined) => (line ? getComputedStyle(line).backgroundColor : "");
        const code = pre.querySelector("code") as HTMLElement;
        const scrolled = pre.scrollLeft;
        pre.scrollLeft = pre.scrollWidth;
        const widest = Math.max(...lines.map((line) => line.getBoundingClientRect().width));
        const bandReachesEnd = emphasised.every((line) => line.getBoundingClientRect().width >= pre.scrollWidth - 1 && line.getBoundingClientRect().right >= code.getBoundingClientRect().right - 1) && widest >= pre.scrollWidth - 1;
        pre.scrollLeft = scrolled;
        const token = pre.querySelector<HTMLElement>('span[class*="sl-"]');
        const named = token ? /\bsl-([0-9a-f]{6})\b/u.exec(token.className)?.[1] : undefined;
        return {
          lines: lines.length,
          emphasised: emphasised.length,
          emphasisedBackground: backgroundOf(emphasised[0]),
          otherBackground: backgroundOf(other),
          bandReachesEnd,
          scrolls: pre.scrollWidth > pre.clientWidth,
          gutter: lines.map((line) => {
            const before = getComputedStyle(line, "::before");
            return {
              content: before.content.replace(/^"|"$/gu, ""), number: line.dataset.lineNumber ?? "", width: Number.parseFloat(before.width),
              select: before.userSelect, copied: (line.textContent ?? "").startsWith(line.dataset.lineNumber ?? "\u0000"),
            };
          }),
          colour: token && named ? { named, drawn: getComputedStyle(token).color } : undefined,
        };
      }));
      assert.equal(blocks.length, 2, `${width} px: the code excerpt and the test excerpt`);
      for (const block of blocks) {
        assert.ok(block.lines >= 3, `${width} px: lines`);
        assert.equal(block.emphasised, 1, `${width} px: one highlighted line`);
        assert.notEqual(block.emphasisedBackground, block.otherBackground, `${width} px: the band has its own background`);
        assert.ok(block.bandReachesEnd, `${width} px: the band spans the longest line, also scrolled to the end`);
        for (const entry of block.gutter) {
          assert.equal(entry.content, entry.number, `${width} px: the gutter shows the line number`);
          assert.ok(entry.width > 0 && entry.select === "none", `${width} px: the gutter is a column the reader cannot select`);
          assert.ok(!entry.copied, `${width} px: the number is not in the text`);
        }
        assert.ok(block.colour, `${width} px: a coloured token`);
        const [red, green, blue] = [0, 2, 4].map((offset) => Number.parseInt((block.colour?.named ?? "").slice(offset, offset + 2), 16));
        assert.equal(block.colour?.drawn, `rgb(${red}, ${green}, ${blue})`, `${width} px: the light colour of the class wins over the dark one`);
      }
      if (width === 600) assert.ok(blocks.some((block) => block.scrolls), "at 600 px a block scrolls in its own box");
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(overflow <= 0, `${width} px: the page does not scroll sideways (${overflow} px)`);
      await page.close();
    }
  });
});
