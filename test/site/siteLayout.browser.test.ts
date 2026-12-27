/**
 * Requirement test of the layout of the published site in a real browser. The main pages are built
 * with the shipped `pageDocument` around `renderMarkdownBody` of the real Markdown files, and the
 * requirements are written by `writeRequirementsPages` from the real chunks of `just requirements-chunks`
 * (the tests that need them are skipped, with a message, when the chunks are missing, unless
 * STUDIO_REQUIRE_REQUIREMENTS_REPORT=1), then all is served on 127.0.0.1: a table spans its column with
 * left headers, short first-column labels do not wrap and long ones do, a wide table scrolls in its own
 * box, the Tested by list has the side margin of the scenario columns, the ten figures of the requirements
 * home sit in two rows of five, the map of a use case is drawn and played, History shows the retired
 * requirements and the search finds a requirement by its ID. The last test is the walk of the use case
 * "a reviewer reads the published site and its requirements": after its first page it only clicks and
 * types. Requests to any other origin are aborted, so the test never waits on a host outside the
 * machine. Skipped, with a message, when no Chromium can start, unless STUDIO_REQUIRE_CHROMIUM=1.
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
import { CHUNKS_DIR, readManifestIfPresent, type Manifest } from "./requirementsSite/manifest";
import { writeRequirementsPages } from "./requirementsSite/write";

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
/** A behaviour of the requirements that has tests under its scenarios, and the use case whose map is read. */
const BEHAVIOUR_PAGE = "delivery/SwRS-MDOKFSTUDIO-DELIV-001";
const MAP_PAGE = "delivery/StRS-MDOKFSTUDIO-DELIV-003";

interface BuiltSite {
  readonly root: string;
  /** The manifest of the requirements written into the site; undefined when the chunks are missing. */
  readonly manifest: Manifest | undefined;
}

let built: Promise<BuiltSite> | undefined;
let builtRoot: string | undefined;

/** The site of every test of this file, written once in a folder of the temp directory. */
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
    const chunks = CHUNKS_DIR(EXTENSION_ROOT);
    const manifest = readManifestIfPresent(chunks) === undefined ? undefined : writeRequirementsPages(root, chunks, EXTENSION_ROOT);
    return { root, manifest };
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

/** Opens a page of the written site at a window width; `reducedMotion` is the reader's system asking for it. */
type Opener = (route: string, width: number, reducedMotion?: boolean) => Promise<Page>;

/** Runs `check` with an opener of pages of the written site in a fresh Chromium; skips the test when none can start, or when it needs the requirements and the chunks are missing. */
async function withSite(
  t: TestContext,
  check: (open: Opener, built: BuiltSite) => Promise<void>,
  needs: "main pages" | "requirements" = "main pages",
): Promise<void> {
  const written = await site();
  if (needs === "requirements" && !written.manifest) {
    if (process.env.STUDIO_REQUIRE_REQUIREMENTS_REPORT === "1") assert.fail("the requirements chunks are required (STUDIO_REQUIRE_REQUIREMENTS_REPORT=1) and out/requirements-chunks does not exist (run `just requirements-chunks`)");
    return t.skip("the requirements chunks are not written (run `just requirements-chunks`)");
  }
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
    const open: Opener = async (route, width, reducedMotion = false) => {
      const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: reducedMotion ? "reduce" : "no-preference" });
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
  await withSite(t, async (open) => {
    const page = await open("requirements/", 1128);
    const areas = await page.evaluate(tableFacts, "Area");
    assert.ok(areas.short, "the area table carries short-labels");
    near(areas.tableWidth, areas.wrapWidth, 1, "the table spans its box");
    assert.ok(areas.firstCells.length >= 2, "the table lists the areas");
    for (const area of areas.firstCells) assert.ok(area.height < 1.8 * area.fontSize, `${area.text} is one line high`);
    await page.close();
  }, "requirements");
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


const sideways = (): number => document.documentElement.scrollWidth - document.documentElement.clientWidth;

test("a behaviour page: the Tested by list has the side margin of the scenario columns", async (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-009#S5
  await withSite(t, async (open) => {
    const page = await open(`requirements/${BEHAVIOUR_PAGE}/`, 1128);
    const edges = await page.evaluate(() => {
      const card = [...document.querySelectorAll<HTMLDetailsElement>("details.scn")].find((candidate) => candidate.querySelector(".scn-tests .files a")) as HTMLDetailsElement;
      card.open = true;
      const textLeft = (node: Element): number => {
        const range = document.createRange();
        range.selectNodeContents(node);
        return range.getBoundingClientRect().left;
      };
      const links = [...card.querySelectorAll(".scn-tests .files a")];
      return {
        given: textLeft(card.querySelector(".gwt div") as Element),
        testedBy: textLeft(card.querySelector(".scn-tests b") as Element),
        firstFile: textLeft(links[0] as Element),
        gap: card.getBoundingClientRect().right - Math.max(...links.map((link) => link.getBoundingClientRect().right)),
      };
    });
    near(edges.testedBy, edges.given, 1, "the Tested by text starts where the Given text does");
    near(edges.firstFile, edges.given, 1, "the first file path starts where the Given text does");
    assert.ok(edges.gap >= 13, `the last file ends ${edges.gap} px from the card's border`);
    await page.close();
  }, "requirements");
});

test("the requirements home shows ten cards in two rows of five", async (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-001#S5
  await withSite(t, async (open) => {
    const page = await open("requirements/", 1128);
    const tops = await page.evaluate(() => [...document.querySelectorAll(".req-stats .req-stat")].map((card) => Math.round(card.getBoundingClientRect().top)));
    assert.equal(tops.length, 10, "ten cards");
    const rows = [...new Set(tops)];
    assert.equal(rows.length, 2, `two rows: ${tops.join(", ")}`);
    for (const top of rows) assert.equal(tops.filter((candidate) => candidate === top).length, 5, `five cards at ${top}`);
    await page.close();
  }, "requirements");
});

test("the requirements home carries the title of the project, not the folder the chunks were generated in", async (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-001#S1
  await withSite(t, async (open) => {
    const page = await open("requirements/", 1128);
    assert.equal(await page.locator("main h1").innerText(), "Requirements of Markdown OKF-Schema Studio");
    assert.equal(await page.title(), "Requirements of Markdown OKF-Schema Studio | Studio requirements");
    await page.close();
  }, "requirements");
});

test("the excerpts of the real example on the requirements home: the marker line stands out, the code is coloured and every colour is readable", async (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-001#S1
  await withSite(t, async (open) => {
    for (const width of [1128, 390]) {
      const page = await open("requirements/", width);
      assert.ok((await page.evaluate(sideways)) <= 0, `the home does not scroll the page sideways at ${width} px`);
      await page.close();
    }
    const page = await open("requirements/", 1128);
    const excerpts = await page.evaluate(() => {
      const channels = (colour: string): number[] => (colour.match(/[\d.]+/gu) ?? []).map(Number);
      const background = (element: Element): string => {
        const own = getComputedStyle(element).backgroundColor;
        if (channels(own)[3] !== 0 || !element.parentElement) return own;
        return background(element.parentElement);
      };
      const luminance = (colour: string): number => {
        const [red = 0, green = 0, blue = 0] = channels(colour).slice(0, 3).map((value) => value / 255).map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
        return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
      };
      const ratio = (a: string, b: string): number => {
        const [light = 0, dark = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x);
        return (light + 0.05) / (dark + 0.05);
      };
      return [...document.querySelectorAll(".req-example pre.req-code")].map((block) => {
        const lines = [...block.querySelectorAll(".req-line")];
        const marked = block.querySelector(".req-mark") as Element;
        const at = lines.indexOf(marked);
        const numbers = lines.map((line) => {
          const number = getComputedStyle(line, "::before");
          return { expected: `"${line.getAttribute("data-line")}"`, content: number.content, width: Number.parseFloat(number.width), room: Number.parseFloat(getComputedStyle(line).paddingLeft), colour: number.color, background: background(line) };
        });
        const texts: { colour: string; background: string; text: string }[] = numbers.map((number) => ({ colour: number.colour, background: number.background, text: `line number ${number.expected}` }));
        const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const parent = node.parentElement as Element;
          if (node.textContent?.trim()) texts.push({ colour: getComputedStyle(parent).color, background: background(parent), text: node.textContent.trim() });
        }
        const colourOf = (selector: string): string | undefined => {
          const found = block.querySelector(selector);
          return found ? getComputedStyle(found).color : undefined;
        };
        return {
          marker: background(marked), neighbours: [lines[at - 1], lines[at + 1]].filter((line) => line !== undefined).map(background),
          numbers, texts: texts.map((one) => ({ ...one, ratio: ratio(one.colour, one.background) })),
          plain: getComputedStyle(block.querySelector("code") as Element).color,
          comment: colourOf(".req-comment"), keyword: colourOf(".req-keyword"), string: colourOf(".req-string"),
        };
      });
    });

    assert.equal(excerpts.length, 2, "the code excerpt and the test excerpt");
    for (const excerpt of excerpts) {
      assert.equal(excerpt.neighbours.length, 2, "the marker line has a line above and one below");
      for (const neighbour of excerpt.neighbours) assert.notEqual(excerpt.marker, neighbour, "the marker line has another background than its neighbours");
      for (const number of excerpt.numbers) {
        assert.equal(number.content, number.expected, "the line number is drawn");
        assert.ok(number.width > 0 && number.width <= number.room, `the line number ${number.expected} is ${number.width} px wide in ${number.room} px of margin`);
      }
      for (const text of excerpt.texts) assert.ok(text.ratio >= 4.5, `${text.text}: ${text.colour} on ${text.background} is ${text.ratio.toFixed(2)}:1`);
    }
    const test = excerpts[1];
    const colours = [test?.plain, test?.comment, test?.keyword, test?.string];
    assert.ok(colours.every((colour) => colour !== undefined), `the test excerpt has a comment, a keyword and a string: ${colours.join(", ")}`);
    assert.equal(new Set(colours).size, 4, `plain code, comment, keyword and string have four colours: ${colours.join(", ")}`);
    await page.close();
  }, "requirements");
});

test("a use case page draws its map and its diagram, the map is never wider than its natural width above a phone, and no page of the requirements scrolls sideways at 1280, 800 or 390 px", async (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-008#S1
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-014#S1
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-018#S3
  await withSite(t, async (open) => {
    for (const width of [1280, 800, 390]) {
      for (const route of [MAP_PAGE, BEHAVIOUR_PAGE, "delivery"]) {
        const page = await open(`requirements/${route}/`, width);
        assert.ok((await page.evaluate(sideways)) <= 0, `${route} at ${width} px does not scroll the page sideways`);
        if (route === MAP_PAGE) {
          const map = await page.evaluate(() => {
            const svg = document.querySelector<SVGSVGElement>(".map svg.metro") as SVGSVGElement;
            const box = document.querySelector<HTMLElement>(".map") as HTMLElement;
            const diagram = document.querySelector<SVGSVGElement>("figure.ucd svg") as SVGSVGElement;
            const list = document.querySelector<HTMLElement>(".metro-list") as HTMLElement;
            return {
              mapWidth: svg.getBoundingClientRect().width, natural: Number.parseFloat(svg.getAttribute("width") ?? "0"), boxScrolls: box.scrollWidth > box.clientWidth,
              diagramWidth: diagram.getBoundingClientRect().width, listShown: getComputedStyle(list).display !== "none" && list.getBoundingClientRect().height > 0,
            };
          });
          assert.ok(map.diagramWidth > 0, "the diagram is drawn");
          if (width > 760) {
            assert.ok(map.mapWidth > 0 && map.mapWidth <= map.natural + 0.5, `the map is ${map.mapWidth} px wide (natural ${map.natural}) at ${width} px`);
            if (width === 800) assert.ok(map.boxScrolls, "the box of the map scrolls sideways at 800 px");
          } else {
            assert.equal(map.mapWidth, 0, "the map is replaced by the list of its states on a phone");
            assert.ok(map.listShown, "the list of the states is shown on a phone");
          }
        }
        await page.close();
      }
    }
  }, "requirements");
});

/** The width of the map of one use case page at the width of its window, measured in the page. */
function measure(minRatio: number): { problems: string[]; natural: number } {
  const svg = document.querySelector("svg.metro");
  if (!svg) return { problems: ["no map on the page"], natural: 0 };
  const frame = svg.getBoundingClientRect();
  const natural = Number(svg.getAttribute("width"));
  const problems: string[] = [];
  if (frame.width > natural + 0.5) problems.push(`the map is ${frame.width.toFixed(1)} px wide, over its natural ${natural} px`);
  if (frame.width < natural * minRatio - 0.5) problems.push(`the map is ${frame.width.toFixed(1)} px wide, under ${minRatio * 100} % of its natural ${natural} px`);
  return { problems, natural };
}

/** The share of its natural width a map keeps above a phone, and the use case pages that have a map. */
const MAP_KEEPS = 0.85;

function mapPages(built: BuiltSite): string[] {
  const pages = (built.manifest?.pages ?? []).filter((page) => page.level === "use-case").map((page) => page.path);
  return pages.filter((route) => fs.readFileSync(path.join(built.root, "requirements", ...route.split("/"), "index.html"), "utf8").includes('<svg class="metro"'));
}

for (const width of [1280, 800]) {
  test(`every use case map is at most its natural width and at least 85 % of it, rounded to the pixel, at ${width} px`, async (t) => {
    // @tests_req SwRS-MDOKFSTUDIO-DELIV-008#S4
    await withSite(t, async (open, built) => {
      const routes = mapPages(built);
      assert.ok(routes.length > 50, `${routes.length} use cases have a map`);
      const problems: string[] = [];
      for (const route of routes) {
        const page = await open(`requirements/${route}/`, width);
        const { problems: found, natural } = await page.evaluate(measure, MAP_KEEPS);
        for (const problem of found) problems.push(`${route}: ${problem}`);
        const box = await page.evaluate(() => {
          const frame = document.querySelector(".map") as HTMLElement | null;
          return frame ? { client: frame.clientWidth, scroll: frame.scrollWidth, overflow: getComputedStyle(frame).overflowX } : undefined;
        });
        if (box && natural * MAP_KEEPS > box.client + 1 && !(box.scroll > box.client && (box.overflow === "auto" || box.overflow === "scroll"))) {
          problems.push(`${route}: the map keeps 85 % of its width over its box and the box does not scroll`);
        }
        await page.close();
      }
      assert.deepEqual(problems, []);
    }, "requirements");
  });
}

test("the diagram of How it works draws the StRS, the SwRS, the cross-cutting rules, the code and the three test and acceptance markers, in rows of boxes with the same top and arrows that cross nothing", async (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-001#S7
  await withSite(t, async (open) => {
    const page = await open("requirements/", 1128);
    assert.equal(await page.locator("#req-diagram-title").textContent(), "How a requirement is anchored to the code and to its tests");
    assert.match((await page.locator("#req-diagram-desc").textContent()) ?? "", /Three markers say where a requirement is anchored/u);
    const hint = (await page.locator("h2", { hasText: "How it works" }).locator("xpath=following-sibling::p[1]").textContent()) ?? "";
    for (const marker of ["@implements_req", "@tests_req", "@accepts_req"]) assert.ok(hint.includes(marker), `the hint names ${marker}`);

    const facts = await page.evaluate(() => {
      const svg = document.querySelector(".req-diagram svg") as SVGSVGElement;
      type Box = { left: number; top: number; right: number; bottom: number };
      const box = (rect: SVGGraphicsElement): Box => {
        const at = (name: string): number => Number(rect.getAttribute(name));
        return { left: at("x"), top: at("y"), right: at("x") + at("width"), bottom: at("y") + at("height") };
      };
      const boxes = [...svg.querySelectorAll<SVGRectElement>("rect.box, rect.box-marker, rect.box-cross")].map((rect) => {
        const frame = box(rect);
        const words = [...svg.querySelectorAll<SVGTextElement>("text")].filter((text) => {
          const at = text.getBBox();
          return at.x >= frame.left && at.x <= frame.right && at.y >= frame.top && at.y + at.height <= frame.bottom;
        });
        return { frame, text: words.map((text) => text.textContent ?? "").join(" ") };
      });
      const texts = [...svg.querySelectorAll<SVGTextElement>("text")].map((text) => {
        const at = text.getBBox();
        return { left: at.x, top: at.y, right: at.x + at.width, bottom: at.y + at.height };
      });
      // Every arrow is made of horizontal and vertical segments: M x y, H x, V y.
      const arrows = [...svg.querySelectorAll<SVGPathElement>("path.arrow, path.arrow-cross")].map((arrow) => {
        const tokens = (arrow.getAttribute("d") ?? "").match(/[MHV]|-?\d+(?:\.\d+)?/gu) ?? [];
        const points: Array<[number, number]> = [];
        let x = 0;
        let y = 0;
        for (let at = 0; at < tokens.length; ) {
          const command = tokens[at++];
          if (command === "M") { x = Number(tokens[at++]); y = Number(tokens[at++]); } else if (command === "H") x = Number(tokens[at++]); else y = Number(tokens[at++]);
          points.push([x, y]);
        }
        const head = arrow.nextElementSibling?.getAttribute("d")?.match(/-?\d+(?:\.\d+)?/gu) ?? [];
        return { points, tip: [Number(head[0]), Number(head[1])] as [number, number], cross: arrow.classList.contains("arrow-cross") };
      });
      return { boxes, texts, arrows };
    });

    const rowsOf = [...new Set(facts.boxes.map((one) => one.frame.top))].sort((a, b) => a - b);
    assert.equal(rowsOf.length, 3, `the boxes sit in three rows, tops ${rowsOf.join(", ")}`);
    assert.equal(facts.boxes.length, 7, "seven boxes");
    const find = (needle: string): (typeof facts.boxes)[number] => facts.boxes.find((one) => one.text.includes(needle)) ?? assert.fail(`no box says ${needle}`);
    const strs = find("A use case a person can");
    const swrs = find("One behaviour with its scenarios");
    const code = find("@implements_req");
    const rules = find("Cross-cutting rules");
    const anyTest = find("A test of any level checks one scenario");
    const pathTest = find("A test walks a path of the use case through its behaviours");
    const acceptance = find("@accepts_req");
    assert.ok(anyTest.text.includes("@tests_req") && pathTest.text.includes("@tests_req"), "both test boxes carry @tests_req");
    assert.ok(acceptance.text.includes("A test walks a path of the use case end to end in the real product"), "the acceptance box says end to end in the real product");
    assert.equal(strs.frame.top, swrs.frame.top, "StRS and SwRS share their top");
    assert.equal(swrs.frame.top, code.frame.top, "the code shares it");

    type Point = [number, number];
    type Frame = { left: number; top: number; right: number; bottom: number };
    const segments = (points: Point[]): Array<[Point, Point]> => points.slice(1).map((point, at) => [points[at] as Point, point]);
    /** A segment, shortened by 6 px at both ends so that it can touch the box it leaves and the one it reaches. */
    const shorten = ([from, to]: [Point, Point]): [Point, Point] => {
      const step = (a: number, b: number): number => Math.sign(b - a) * Math.min(6, Math.abs(b - a) / 2);
      return [[from[0] + step(from[0], to[0]), from[1] + step(from[1], to[1])], [to[0] - step(from[0], to[0]), to[1] - step(from[1], to[1])]];
    };
    /** Does the horizontal or vertical segment pass through the inside of the frame? */
    const through = ([from, to]: [Point, Point], frame: Frame): boolean => {
      const between = (lo: number, hi: number, low: number, high: number): boolean => (lo === hi ? lo > low && lo < high : Math.min(hi, high) - Math.max(lo, low) > 0);
      return between(Math.min(from[0], to[0]), Math.max(from[0], to[0]), frame.left, frame.right) && between(Math.min(from[1], to[1]), Math.max(from[1], to[1]), frame.top, frame.bottom);
    };
    const meet = (a: [Point, Point], b: [Point, Point]): boolean => {
      const [aVertical, bVertical] = [a[0][0] === a[1][0], b[0][0] === b[1][0]];
      if (aVertical === bVertical) {
        const axis = aVertical ? 0 : 1;
        const other = aVertical ? 1 : 0;
        return a[0][axis] === b[0][axis] && Math.min(Math.max(a[0][other], a[1][other]), Math.max(b[0][other], b[1][other])) - Math.max(Math.min(a[0][other], a[1][other]), Math.min(b[0][other], b[1][other])) > 0;
      }
      const [vertical, horizontal] = aVertical ? [a, b] : [b, a];
      const x = vertical[0][0];
      const y = horizontal[0][1];
      return x > Math.min(horizontal[0][0], horizontal[1][0]) && x < Math.max(horizontal[0][0], horizontal[1][0]) && y > Math.min(vertical[0][1], vertical[1][1]) && y < Math.max(vertical[0][1], vertical[1][1]);
    };
    const distance = (point: Point, one: Frame): number => Math.hypot(Math.max(one.left - point[0], 0, point[0] - one.right), Math.max(one.top - point[1], 0, point[1] - one.bottom));
    const boxAt = (point: Point): (typeof facts.boxes)[number] | undefined => facts.boxes.find((one) => distance(point, one.frame) <= 8);
    const ends: Array<{ from: unknown; to: unknown }> = [];
    facts.arrows.forEach((arrow, index) => {
      ends.push({ from: boxAt(arrow.points[0] as Point), to: boxAt(arrow.tip) });
      for (const segment of segments(arrow.points).map(shorten)) {
        for (const one of facts.boxes) assert.ok(!through(segment, one.frame), `arrow ${index} crosses the box "${one.text.slice(0, 30)}"`);
        for (const text of facts.texts) assert.ok(!through(segment, text), `arrow ${index} crosses a text`);
        facts.arrows.slice(index + 1).forEach((other, offset) => {
          for (const otherSegment of segments(other.points).map(shorten)) assert.ok(!meet(segment, otherSegment), `arrow ${index} crosses arrow ${index + 1 + offset}`);
        });
      }
    });
    const connected = (arrow: { from: unknown; to: unknown }, from: unknown, to: unknown): boolean => arrow.from === from && arrow.to === to;
    assert.ok(ends.some((arrow) => connected(arrow, code, swrs)), "the code points at the SwRS");
    assert.ok(ends.some((arrow) => connected(arrow, anyTest, swrs)), "the test of a scenario points at the SwRS");
    assert.ok(ends.some((arrow) => connected(arrow, pathTest, strs)), "the test of a path points at the StRS");
    assert.ok(ends.some((arrow) => connected(arrow, acceptance, strs)), "the acceptance test points at the StRS");
    assert.ok(ends.some((arrow) => connected(arrow, rules, swrs)), "the cross-cutting rules point at the SwRS");
    assert.ok(!ends.some((arrow) => arrow.from === code && (arrow.to === anyTest || arrow.to === pathTest || arrow.to === acceptance)), "no arrow leads from the code to a test");
    await page.close();
  }, "requirements");
});

test("Play path 1 lights the steps of the path and walks a token; reduced motion lights nothing", async (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-016#S1
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-016#S2
  await withSite(t, async (open) => {
    const lit = (): number => document.querySelectorAll("svg.metro .tr.on, svg.metro .st.on").length;
    const moving = await open(`requirements/${MAP_PAGE}/`, 1280);
    const play = moving.getByRole("button", { name: "Play path 1" });
    await play.waitFor({ state: "visible" });
    await play.click();
    await moving.waitForFunction(() => document.querySelector("svg.metro .tok.show") !== null);
    await moving.waitForFunction(() => document.querySelectorAll('svg.metro .tr[data-paths~="0"].on').length === document.querySelectorAll('svg.metro .tr[data-paths~="0"]').length, undefined, { timeout: 15_000 });
    assert.ok(await moving.evaluate(lit) > 0, "the steps and states of the path are lit");
    assert.ok(await moving.evaluate(() => document.querySelector("svg.metro .tok")?.classList.contains("path-1")), "the token has the colour of path 1");
    await moving.close();

    const still = await open(`requirements/${MAP_PAGE}/`, 1280, true);
    await still.getByRole("button", { name: "Play path 1" }).click();
    await still.waitForTimeout(500);
    assert.equal(await still.evaluate(lit), 0, "no step and no state is lit");
    assert.equal(await still.evaluate(() => document.querySelector("svg.metro .tok.show")), null, "no token moves");
    await still.close();
  }, "requirements");
});

test("History shows the retired requirements and the search lists a retired ID only then", async (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-010#S2
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-007#S2
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-017#S5
  await withSite(t, async (open, { manifest }) => {
    assert.equal(manifest?.requirements["SwRS-MDOKFSTUDIO-GFM-012"]?.path, null, "a retired requirement has no page");
    const page = await open(["requirements", "gfm", "StRS-MDOKFSTUDIO-GFM-001", ""].join("/"), 1280);
    const row = page.locator(".brow.retired", { hasText: "SwRS-MDOKFSTUDIO-GFM-012" });
    assert.equal(await row.count(), 1, "the row of the retired behaviour is in the page");
    assert.ok(!(await row.isVisible()), "History off hides it");
    assert.equal(await row.locator("a").first().getAttribute("href"), "../../preview/SwRS-MDOKFSTUDIO-PREVIEW-077/", "the row links to its replacement");

    const search = async (text: string): Promise<string[]> => {
      await page.locator("#search-open").click();
      await page.locator("#q").fill(text);
      return page.locator("#results a").allInnerTexts();
    };
    assert.deepEqual((await search("SwRS-MDOKFSTUDIO-GFM-012")).filter((hit) => hit.includes("SwRS-MDOKFSTUDIO-GFM-012")), [], "a retired ID is not listed with History off");
    await page.keyboard.press("Escape");

    await page.locator("label.hist-label").click();
    assert.ok(await row.isVisible(), "History on shows it");
    assert.ok((await search("SwRS-MDOKFSTUDIO-GFM-012")).some((hit) => hit.includes("retired")), "a retired ID is listed with History on");
    await page.close();
  }, "requirements");
});

test("the search finds a requirement by its full ID, its short ID and its number, the use case first, and Enter opens the first", async (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-017#S1
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-017#S3
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-011#S1
  await withSite(t, async (open) => {
    const page = await open(["requirements", "delivery", "SwRS-MDOKFSTUDIO-DELIV-001", ""].join("/"), 1280);
    const hits = async (text: string): Promise<string[]> => {
      await page.keyboard.press("/");
      await page.locator("#q").fill(text);
      return page.locator("#results a").evaluateAll((links) => links.map((link) => link.getAttribute("href") ?? ""));
    };
    const full = await hits("swrs-mdokfstudio-gfm-001");
    assert.match(full[0] ?? "", /\/gfm\/SwRS-MDOKFSTUDIO-GFM-001\/$/u, "a full ID in other letters lists its requirement first");
    const short = await hits("gfm-1");
    assert.match(short[0] ?? "", /\/gfm\/StRS-MDOKFSTUDIO-GFM-001\/$/u, "the use case comes first for a short ID");
    assert.match(short[1] ?? "", /\/gfm\/SwRS-MDOKFSTUDIO-GFM-001\/$/u, "the behaviour comes right under it");
    await page.keyboard.press("Enter");
    await page.waitForURL(/\/requirements\/gfm\/StRS-MDOKFSTUDIO-GFM-001\/$/u);
    assert.equal(await page.locator("main .eyebrow").innerText(), "Use case StRS-MDOKFSTUDIO-GFM-001", "Enter opens the first hit, a use case page");
    await page.close();
  }, "requirements");
});

test("the search lists the requirements numbered like the typed short ID or bare number before any text hit, and never a longer number", async (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-017#S2
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-017#S4
  await withSite(t, async (open) => {
    const page = await open(["requirements", "delivery", "SwRS-MDOKFSTUDIO-DELIV-001", ""].join("/"), 1280);
    const hits = async (text: string): Promise<string[]> => {
      await page.keyboard.press("/");
      await page.locator("#q").fill(text);
      return page.locator("#results a").evaluateAll((links) => links.map((link) => link.getAttribute("href") ?? ""));
    };
    const idOf = (href: string): { readonly area: string; readonly number: number } | undefined => {
      const match = /\/([a-z-]+)\/[A-Za-z]+-MDOKFSTUDIO-[A-Z]+-(\d+)\/$/u.exec(href);
      return match ? { area: match[1] ?? "", number: Number(match[2]) } : undefined;
    };

    const shortId = (await hits("deliv-1")).map(idOf);
    assert.ok(shortId.length >= 2, "the short ID lists requirements");
    assert.equal(shortId[0]?.number, 1, "the requirement numbered 1 comes first");
    const firstOther = shortId.findIndex((id) => id?.number !== 1);
    assert.ok(shortId.slice(0, firstOther < 0 ? shortId.length : firstOther).every((id) => id?.area === "delivery"), "the first hits are the requirements of that area numbered 1");
    assert.ok(shortId.slice(0, 2).every((id) => id?.number === 1), "the use case and the behaviour numbered 1 come first; 10 to 19 only after as text hits");

    for (const typed of ["14", "014"]) {
      const bare = (await hits(typed)).map(idOf);
      const exact = bare.findIndex((id) => id?.number !== 14);
      assert.ok((exact < 0 ? bare.length : exact) >= 2, `${typed}: requirements numbered 14 come first`);
      const prefix = bare.slice(0, exact < 0 ? bare.length : exact);
      assert.ok(new Set(prefix.map((id) => id?.area)).size >= 2, `${typed}: requirements numbered 14 of several areas come first`);
      assert.ok(bare.slice(prefix.length).every((id) => id?.number !== 14), `${typed}: a requirement numbered 14 is never listed after a text hit`);
      assert.ok(bare.length <= 30, `${typed}: the list stops at 30 entries`);
    }
    await page.close();
  }, "requirements");
});

/** The text of one requirement file of the delivery area. */
function requirementText(tier: "strs" | "swrs", id: string): string {
  return fs.readFileSync(path.join(EXTENSION_ROOT, "requirements", "tiers", tier, "delivery", `${id}.md`), "utf8");
}

test("a reviewer opens the site, finds a use case of the delivery area and reads it down to the tests of one behaviour", async (t) => {
  // @tests_req StRS-MDOKFSTUDIO-DELIV-003#S1
  // @accepts_req StRS-MDOKFSTUDIO-DELIV-003#S1
  const useCase = "StRS-MDOKFSTUDIO-DELIV-003";
  const behaviour = "SwRS-MDOKFSTUDIO-DELIV-009";
  const delivery = fs.readdirSync(path.join(EXTENSION_ROOT, "requirements", "tiers", "strs", "delivery")).filter((name) => /^StRS-.*\.md$/u.test(name)).map((name) => name.slice(0, -3)).sort();
  const written = requirementText("strs", useCase);
  const steps = [...written.slice(written.indexOf("### Main paths")).matchAll(/^\d+\. (.+)$/gmu)].map((step) => (step[1] as string).trim());
  const scenarios = requirementText("swrs", behaviour).match(/^### Scenario /gmu)?.length ?? 0;

  await withSite(t, async (open) => {
    // After this first page, the reviewer only clicks and types.
    const page = await open("index.html", 1280);

    // Step 1, the reviewer opens the site: the requirements home draws the chain and shows the report figures.
    await page.locator("header nav").getByRole("link", { name: "Requirements" }).click();
    await page.waitForURL(/\/requirements\/$/u);
    assert.ok(await page.locator(".req-diagram svg").isVisible(), "the chain from use case to test is drawn");
    const figures = await page.locator(".req-stats .req-stat").evaluateAll((cards) => cards.map((card) => ({ value: card.querySelector("strong")?.textContent ?? "", label: card.querySelector("span")?.textContent ?? "" })));
    for (const label of ["StRS use cases", "SwRS behaviours", "StRS paths tested", "StRS paths accepted"]) {
      assert.match(figures.find((figure) => figure.label === label)?.value ?? "", /^\d+(\/\d+)?$/u, `the figure "${label}" is shown: ${JSON.stringify(figures)}`);
    }

    // Step 2, the reviewer picks an area: its use cases are listed, and the search finds one of them.
    await page.locator(".areas").getByRole("link", { name: "Delivery" }).click();
    await page.waitForURL(/\/requirements\/delivery\/$/u);
    const listed = await page.locator("main a.stop").evaluateAll((links) => links.map((link) => (link.getAttribute("href") ?? "").replace(/\/$/u, "")));
    assert.deepEqual([...listed].sort(), delivery, "the area page lists the use cases of the area");
    await page.locator("#search-open").click();
    await page.locator("#q").fill(useCase);
    const hit = page.locator("#results a").first();
    assert.match((await hit.getAttribute("href")) ?? "", new RegExp(`/delivery/${useCase}/$`, "u"), "the search finds the use case");

    // Step 3, the reviewer reads a use case: its map is drawn with the states of its path.
    await hit.click();
    await page.waitForURL(new RegExp(`/requirements/delivery/${useCase}/$`, "u"));
    assert.ok(await page.locator(".map svg.metro").isVisible(), "the map of the use case is drawn");
    assert.ok(steps.length > 0, "the use case declares the steps of its path");
    assert.deepEqual(await page.locator("svg.metro g.st").evaluateAll((states) => states.map((state) => state.getAttribute("data-state"))), steps);

    // Step 4, the reviewer reads a behaviour: its rule, its scenarios and their tests.
    await page.locator("a.brow", { hasText: behaviour }).click();
    await page.waitForURL(new RegExp(`/requirements/delivery/${behaviour}/$`, "u"));
    assert.equal(await page.locator("main .eyebrow").innerText(), `Behaviour ${behaviour}`);
    assert.match(await page.locator("main p.rule").innerText(), /\bSHALL\b/u, "the page shows the rule");
    assert.equal(await page.locator("details.scn").count(), scenarios, "the page shows every scenario of the behaviour");
    const scenario = page.locator("details.scn").first();
    await scenario.locator("summary").click();
    assert.ok(await scenario.locator(".gwt").isVisible(), "the scenario opens");
    assert.ok(await scenario.locator(".scn-tests .files a").first().isVisible(), "the scenario names a test");

    // Retired requirements stay behind History: the delivery area has none, so the reviewer goes to one that does.
    await page.keyboard.press("/");
    await page.locator("#q").fill("StRS-MDOKFSTUDIO-GFM-001");
    await page.keyboard.press("Enter");
    await page.waitForURL(/\/requirements\/gfm\/StRS-MDOKFSTUDIO-GFM-001\/$/u);
    const retired = page.locator(".brow.retired", { hasText: "SwRS-MDOKFSTUDIO-GFM-012" });
    assert.equal(await retired.count(), 1, "the page holds a retired behaviour");
    assert.ok(!(await retired.isVisible()), "History off hides it");
    await page.locator("label.hist-label").click();
    assert.ok(await retired.isVisible(), "History on shows it");
    await page.close();
  }, "requirements");
});
