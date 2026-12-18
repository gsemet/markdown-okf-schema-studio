/**
 * Requirement test of the layout of the published site in a real browser. The main pages are built
 * with the shipped `pageDocument` around `renderMarkdownBody` of the real Markdown files, and the
 * requirements are written by `writeRequirementsPages` from the real chunks of `just requirements-chunks`
 * (the tests that need them are skipped, with a message, when the chunks are missing, unless
 * STUDIO_REQUIRE_REQUIREMENTS_REPORT=1), then all is served on 127.0.0.1: a table spans its column with
 * left headers, short first-column labels do not wrap and long ones do, a wide table scrolls in its own
 * box, the Tested by list has the side margin of the scenario columns, the ten figures of the requirements
 * home sit in two rows of five, the map of a use case is drawn and played, History shows the retired
 * requirements and the search finds a requirement by its ID. Requests to any other origin are aborted,
 * so the test never waits on a host outside the machine. Skipped, with a message, when no Chromium can
 * start, unless STUDIO_REQUIRE_CHROMIUM=1.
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

test("a use case page draws its map and its diagram, the map is at least 80 % of its natural width above a phone, and no page of the requirements scrolls sideways at 1280, 800 or 390 px", async (t) => {
  // DELIV-008 S4 is not tagged: it asks for at least 85 % of the natural width and no text box overlapping another;
  // okfreq's map keeps a min-width that gives 84.97 % at 800 px, and the overlap is okfreq's own to prove.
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
            assert.ok(map.mapWidth <= map.natural + 1 && map.mapWidth >= 0.8 * map.natural, `the map is ${map.mapWidth} px wide (natural ${map.natural}) at ${width} px`);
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
