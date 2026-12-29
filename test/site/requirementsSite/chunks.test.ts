import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { after, type TestContext } from "node:test";

import { parse } from "yaml";

import { EXTENSION_ROOT } from "../../reportPaths";
import { pageDir } from "./frame";
import { CHUNKS_DIR, readManifestIfPresent, type Manifest } from "./manifest";
import { writeRequirementsPages } from "./write";

/**
 * The real requirements of the project, in the chunks of `just requirements-chunks` and written into a temporary site. Skipped, with a message,
 * when the chunks are not written, unless STUDIO_REQUIRE_REQUIREMENTS_REPORT=1.
 */

interface Written {
  readonly site: string;
  readonly manifest: Manifest;
}

let written: Written | undefined;
let root: string | undefined;

function site(t: TestContext): Written | undefined {
  if (written) return written;
  const chunks = CHUNKS_DIR(EXTENSION_ROOT);
  if (!readManifestIfPresent(chunks)) {
    if (process.env.STUDIO_REQUIRE_REQUIREMENTS_REPORT === "1") assert.fail("the requirements chunks are required (STUDIO_REQUIRE_REQUIREMENTS_REPORT=1) and out/requirements-chunks does not exist (run `just requirements-chunks`)");
    t.skip("the requirements chunks are not written (run `just requirements-chunks`)");
    return undefined;
  }
  root = fs.mkdtempSync(path.join(os.tmpdir(), "requirements-chunks-"));
  written = { site: root, manifest: writeRequirementsPages(root, chunks, EXTENSION_ROOT) };
  return written;
}

after(() => {
  if (root) fs.rmSync(root, { recursive: true, force: true });
});

const pageFile = (held: Written, page: Manifest["pages"][number]): string => path.join(held.site, ...pageDir(page).split("/"), "index.html");

/** The relative links of the body of a page, the breadcrumb and the report, not the links of the site header. */
function localLinks(html: string): string[] {
  const body = /<nav class="crumbs"[\s\S]*?<\/nav>|<main>[\s\S]*<\/main>/gu;
  return [...html.matchAll(body)].flatMap((part) => [...part[0].matchAll(/ href="([^"]*)"/gu)].map((match) => match[1] ?? ""))
    .filter((href) => href !== "" && !/^(?:[a-z][a-z0-9+.-]*:|#|\/)/iu.test(href));
}

test("every active requirement has its page, a retired one has none, and the home, the areas and the pages are all written", (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-007#S1
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-009#S1
  const held = site(t);
  if (!held) return;
  const levels = new Set(held.manifest.pages.map((page) => page.level));
  for (const level of ["home", "scope", "use-case", "behaviour"]) assert.ok(levels.has(level as Manifest["pages"][number]["level"]), level);
  for (const page of held.manifest.pages) assert.ok(fs.existsSync(pageFile(held, page)), page.path);
  let active = 0;
  let retired = 0;
  for (const [id, requirement] of Object.entries(held.manifest.requirements)) {
    if (requirement.path === null) {
      retired += 1;
      assert.ok(!held.manifest.pages.some((page) => page.id === id), `${id} has no page`);
    } else {
      active += 1;
      assert.ok(fs.existsSync(path.join(held.site, "requirements", ...requirement.path.split("/"), "index.html")), id);
    }
  }
  assert.ok(active > 100 && retired >= 2, `${active} active and ${retired} retired requirements`);
});

test("every relative link of a page resolves to a page of the site, from every depth", (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-007#S1
  const held = site(t);
  if (!held) return;
  let checked = 0;
  for (const page of held.manifest.pages) {
    const from = path.dirname(pageFile(held, page));
    for (const href of localLinks(fs.readFileSync(pageFile(held, page), "utf8"))) {
      const target = path.resolve(from, decodeURIComponent(href.split(/[?#]/u)[0] ?? ""));
      assert.ok(target.startsWith(held.site + path.sep), `${page.path}: ${href} stays in the site`);
      const file = fs.existsSync(target) && fs.statSync(target).isDirectory() ? path.join(target, "index.html") : target;
      assert.ok(fs.existsSync(file), `${page.path}: ${href} resolves`);
      checked += 1;
    }
  }
  assert.ok(checked > 1000, `${checked} links checked`);
});

test("every page has its own share title, one picture of its category and its full ID as eyebrow and last crumb", (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-012#S1
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-018#S1
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-018#S2
  const held = site(t);
  if (!held) return;
  const titles = new Set<string>();
  for (const page of held.manifest.pages) {
    const html: string = fs.readFileSync(pageFile(held, page), "utf8");
    const ogTitles: (string | undefined)[] = [...html.matchAll(/<meta property="og:title" content="([^"]*)">/gu)].map((match) => match[1]);
    assert.equal(ogTitles.length, 1, page.path);
    titles.add(ogTitles[0] ?? "");
    const image: string | undefined = /<meta property="og:image" content="[^"]*requirements\/og\/([^"]*)">/u.exec(html)?.[1];
    assert.equal(image, page.scope ? `area-${page.scope}.png` : "areas-card.png", page.path);
    if (page.level === "use-case" || page.level === "behaviour") {
      const label = page.level === "use-case" ? "Use case" : "Behaviour";
      assert.ok(new RegExp(`<p class="eyebrow">(?:<span[^>]*></span>)?${label} ${page.id}</p>`, "u").test(html), `${page.path} eyebrow`);
      assert.ok(html.includes(`<span aria-current="page">${page.id}</span>`), `${page.path} last crumb`);
      assert.ok(html.includes(`<title>${label} ${page.id}: `), `${page.path} tab title`);
    }
  }
  assert.equal(titles.size, held.manifest.pages.length, "every share title is distinct");
});

test("the search index holds an entry for each area, use case and behaviour with its full ID, and flags the retired ones", (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-011#S1
  const held = site(t);
  if (!held) return;
  const index = JSON.parse(fs.readFileSync(path.join(held.site, "requirements", "search-index.js"), "utf8").replace(/^window\.SEARCH=/u, "").replace(/;\s*$/u, "")) as { k: string; i?: string; r?: number; h: string }[];
  for (const kind of ["Area", "Use case", "Behaviour", "File"]) assert.ok(index.some((entry) => entry.k === kind), kind);
  for (const [id, requirement] of Object.entries(held.manifest.requirements)) {
    const entry = index.find((candidate) => candidate.i === id);
    assert.ok(entry, `${id} is indexed`);
    assert.equal(entry.r === 1, !requirement.active, `${id} retired flag`);
  }
});

test("the stylesheet of the chunks has no dark mode and no theme switch", (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-013#S2
  const held = site(t);
  if (!held) return;
  for (const file of ["viewer.css", "site.css", "viewer.js"]) {
    const text = fs.readFileSync(path.join(held.site, "requirements", file), "utf8");
    for (const forbidden of ["prefers-color-scheme: dark", "prefers-color-scheme:dark", "data-theme"]) assert.ok(!text.includes(forbidden), `${file}: ${forbidden}`);
  }
});

test("the stylesheet the pages load has the cream tokens of the site and each settings rule of the chunks is overridden by the site's", (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-013#S2
  const held = site(t);
  if (!held) return;
  const css = fs.readFileSync(path.join(held.site, "requirements", "site.css"), "utf8");
  assert.ok(css.startsWith(":root{color-scheme:light;--bg:#f5f1e8;"));
  assert.ok(css.includes(".okfreq-report{--okfreq-bg:#f5f1e8;"));
});

test("each path of a use case page has its tested and its accepted files, and the real use cases list files with a link to the repository", (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-036#S1
  const held = site(t);
  if (!held) return;
  let rows = 0;
  let listed = 0;
  for (const page of held.manifest.pages.filter((candidate) => candidate.level === "use-case")) {
    const html = fs.readFileSync(pageFile(held, page), "utf8");
    for (const row of html.split('<div class="path-row">').slice(1)) {
      rows += 1;
      assert.match(row, /<span class="sid">S\d+<\/span>/u, `${page.id}: a path has its id and its title`);
      const columns = /<h3>Tested by ([\s\S]*?)<\/section><section><h3>Accepted by ([\s\S]*?)<\/section>/u.exec(row) ?? assert.fail(`${page.id}: both lists`);
      for (const [name, column] of [["Tested by", columns[1]], ["Accepted by", columns[2]]]) {
        assert.match(column ?? "", /<li>|<span class="tag waived">waived<\/span>/u, `${page.id}: ${name} lists a file or shows the waiver`);
      }
      listed += [...row.matchAll(/<li><a href="https:\/\/github\.com\/gsemet\/markdown-okf-schema-studio\/blob\/[0-9a-f]{40}\/[^"]+">/gu)].length;
    }
  }
  assert.ok(rows > 100, `${rows} paths`);
  assert.ok(listed > 0, "at least one path lists a file");
});

/** The text of an excerpt line: its colour spans taken off and the characters HTML escapes written back. */
function excerptText(html: string): string {
  const escaped: Readonly<Record<string, string>> = { lt: "<", gt: ">", quot: '"', amp: "&", "#x27": "'" };
  return html.replace(/<[^>]*>/gu, "").replace(/&(lt|gt|quot|amp|#x27);/gu, (_, name: string) => escaped[name] ?? "").replace(/\n$/u, "");
}

test("the home shows the requirement report_example names, with its code and test excerpts in coloured code, numbered as in their files and with the marker line highlighted", (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-001#S1
  const held = site(t);
  if (!held) return;
  const config = parse(fs.readFileSync(path.join(EXTENSION_ROOT, "requirements", "config.yml"), "utf8")) as { report_example?: string };
  const id = config.report_example ?? "";
  assert.equal(id, "SwRS-MDOKFSTUDIO-MDEXT-005", "report_example names the radio choice list");
  const home = fs.readFileSync(path.join(held.site, "requirements", "index.html"), "utf8");
  const example = /<article class="req-example">([\s\S]*?)<\/article>/u.exec(home)?.[1] ?? assert.fail("the home has no real example");
  // okfreq shows another requirement, without failing, when it cannot show the one named.
  const card = /^\s*<p class="req-kind"><a href="([^"]*)"><code>([^<]*)<\/code><\/a>/u.exec(example);
  assert.deepEqual([card?.[1], card?.[2]], [`${held.manifest.requirements[id]?.path}/`, id], "the example card links to that requirement");

  const excerpts = [...example.matchAll(/<p class="req-kind">([^<]*)<code>([^<]+):(\d+)<\/code><\/p><pre class="req-code" tabindex="0" role="region" aria-label="Marker in ([^"]+)"><code>([\s\S]*?)<\/code><\/pre>/gu)];
  assert.equal(excerpts.length, 2, "two captioned code excerpts");
  const kinds = [["In the code", "@implements_req"], ["In the test", "@tests_req"]] as const;
  for (const [index, [kind, verb]] of kinds.entries()) {
    const [, caption = "", file = "", line = "", labelled = "", body = ""] = excerpts[index] ?? [];
    assert.ok(caption.startsWith(kind), `excerpt ${index + 1} is captioned "${kind}"`);
    assert.equal(labelled, file, "the block is labelled with the file of its caption");
    const rows = [...body.matchAll(/<span class="req-line( req-mark)?" data-line="(\d+)">((?:<span class="req-(?:comment|keyword|string|number|name)">[^<]*<\/span>|[^<])*)<\/span>/gu)];
    assert.equal(rows.map((row) => row[0]).join(""), body, `${file}: the block holds numbered lines only`);
    assert.ok(rows.length > 1, `${file}: the block holds the excerpt`);
    const source = fs.readFileSync(path.join(EXTENSION_ROOT, ...file.split("/")), "utf8").split(/\r?\n/u);
    const first = Number(rows[0]?.[2]);
    for (const [offset, row] of rows.entries()) {
      assert.equal(Number(row[2]), first + offset, `${file}: the line numbers follow each other`);
      assert.equal(excerptText(row[3] ?? ""), source[Number(row[2]) - 1], `${file}:${row[2]} is that line of the file`);
    }
    const marked = rows.filter((row) => row[1]);
    assert.deepEqual(marked.map((row) => row[2]), [line], `${file}: one line is highlighted, the one of the caption`);
    assert.ok(excerptText(marked[0]?.[3] ?? "").includes(`${verb} ${id}`), `${file}:${line} holds ${verb} of the example`);
    assert.match(body, /<span class="req-(?:comment|keyword|string|number|name)">/u, `${file}: the code is coloured`);
  }
});

test("on every use case page, each state shared by two paths is drawn once and each shared step is one group with one stroke and one step index per path", (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-008#S2
  const held = site(t);
  if (!held) return;
  let joins = 0;
  for (const page of held.manifest.pages.filter((candidate) => candidate.level === "use-case")) {
    const html: string = fs.readFileSync(pageFile(held, page), "utf8");
    const states: (string | undefined)[] = [...html.matchAll(/<g class="st[^"]*" data-state="([^"]*)"/gu)].map((match) => match[1]);
    assert.equal(new Set(states).size, states.length, `${page.id}: each state is drawn once`);
    const shared = [...html.matchAll(/<g class="st[^"]*\bjoin\b[^"]*"/gu)].length;
    joins += shared;
    if (shared > 0) assert.ok(html.includes("Where paths meet, they share the circle or the step"), `${page.id}: the line above the map`);
    for (const step of html.matchAll(/<a class="tr"[^>]* data-paths="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gu)) {
      const paths = (step[1] ?? "").split(" ");
      assert.equal((step[2]?.match(/<path class="ln path-\d+"/gu) ?? []).length, paths.length, `${page.id}: one stroke per path of a step`);
      for (const index of paths) assert.ok(new RegExp(`<a class="tr"[^>]* data-paths="${step[1]}"[^>]* data-step-${index}="\\d+"`, "u").test(html), `${page.id}: the step index of path ${index}`);
    }
  }
  assert.ok(joins >= 10, `${joins} shared states drawn`);
});

test("no scenario card of the requirements is empty and a table card holds its table with its headers", (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-009#S3
  const held = site(t);
  if (!held) return;
  let cards = 0;
  let tables = 0;
  for (const page of held.manifest.pages.filter((candidate) => candidate.level === "behaviour")) {
    const html: string = fs.readFileSync(pageFile(held, page), "utf8");
    for (const body of html.split('<details class="scn">').slice(1).map((part) => part.split("</details>")[0] ?? "")) {
      cards += 1;
      assert.ok(/class="gwt"|class="scn-table"|class="scn-note"/u.test(body), `${page.id}: a scenario card holds steps, a note or a table`);
      if (body.includes('class="scn-table"')) {
        tables += 1;
        assert.match(body, /<div class="scn-table"><table><thead><tr><th>/u, `${page.id}: a table with its headers`);
      }
    }
  }
  assert.ok(cards > 1000 && tables > 0, `${cards} cards, ${tables} with a table`);
});

test("a retired behaviour is a row of its use case that says superseded by, links the full ID of its replacement and has no page of its own", (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-010#S1
  const held = site(t);
  if (!held) return;
  let superseded = 0;
  for (const page of held.manifest.pages.filter((candidate) => candidate.level === "use-case")) {
    const html: string = fs.readFileSync(pageFile(held, page), "utf8");
    for (const row of html.split('<div class="brow retired">').slice(1)) {
      const id: string = /<span class="id">([^<]+)<\/span>/u.exec(row)?.[1] ?? "";
      assert.equal(held.manifest.requirements[id]?.path, null, `${id} has no page`);
      const by = /<span class="by">superseded by <a href="([^"]*)">([^<]+)<\/a><\/span>/u.exec(row);
      if (!by) continue;
      superseded += 1;
      assert.match(by[2] ?? "", /^SwRS-[A-Z]+-[A-Z]+-\d+$/u, `${id}: the link shows the full ID of its replacement`);
      assert.ok((by[1] ?? "").endsWith(`/${by[2] ?? ""}/`), `${id}: the link leads to the replacement`);
    }
  }
  assert.ok(superseded >= 1, "a use case lists a superseded behaviour");
  const row = /<div class="brow retired"><span class="id">SwRS-MDOKFSTUDIO-GFM-012<\/span>[\s\S]*?<span class="by">superseded by <a href="\.\.\/\.\.\/preview\/SwRS-MDOKFSTUDIO-PREVIEW-077\/">SwRS-MDOKFSTUDIO-PREVIEW-077<\/a>/u;
  const use = held.manifest.pages.find((candidate) => candidate.id === "StRS-MDOKFSTUDIO-GFM-001");
  assert.ok(use && row.test(fs.readFileSync(pageFile(held, use), "utf8")), "GFM-012 is superseded by PREVIEW-077");
});
