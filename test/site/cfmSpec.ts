/**
 * The pages of the Collaborative Flavored Markdown (CFM) specification on the published site: for each version
 * `cfm/<version>/index.html` and its twin `cfm/<version>/index.md` (the source, byte for byte), the folders
 * `files/` and `_schema/` the examples read, and one picture of the Studio's rendering per example; the latest
 * version is also written at `cfm/` itself. The social card shows the commented Markdown of the first example
 * beside its real rendering. The build asks the caller for the Markdown renderer and the page frame, so this
 * module does not import the site build.
 * @implements_req SwRS-MDOKFSTUDIO-DELIV-039
 * @implements_req SwRS-MDOKFSTUDIO-DELIV-041
 */
import * as fs from "node:fs";
import * as path from "node:path";

import { chromium } from "playwright-core";

import { captureExamples } from "./cfmCapture";
import { CFM_ROOT, cfmVersions, latestCfmVersion, parseCfmSource, readCfmSource, type CfmExample } from "./cfmSource";
import { escapeHtml, type SocialCard } from "./socialCard";

export const CFM_TITLE = "Collaborative Flavored Markdown (CFM)";
export const CFM_DESCRIPTION = "Comment threads on text, code and images, stored in the Markdown file itself. An open specification, with examples.";
export const CFM_CARD_IMAGE = "og/cfm.png";
const CFM_LICENCE_NAME = "LICENSE";

/** What the site build gives this module: its Markdown renderer and its page frame. */
export interface CfmSiteTools {
  renderBody(source: string, relativeSource: string, relativeOutput: string): Promise<string>;
  pageDocument(title: string, currentPage: string, body: string, card: SocialCard | undefined, extras: { headTags: string[]; css: string }): string;
}

/** What the build keeps: the pages it wrote, the card pictures to draw and the card names. */
export interface CfmResult {
  pages: string[];
  card: SocialCard;
  cardHtml: (cardDocument: (body: string) => string) => string;
}

export const CFM_CSS = `
.cfm-actions { display: flex; flex-wrap: wrap; align-items: center; gap: .6rem; margin: 1rem 0 2rem; font-family: var(--sans); }
.cfm-actions button, .cfm-actions a.cfm-button { min-height: 2.25rem; padding: .35rem .8rem; border: 1px solid var(--link); border-radius: 6px; background: var(--paper); color: var(--link); font: inherit; text-decoration: none; cursor: pointer; }
.cfm-actions button:hover, .cfm-actions a.cfm-button:hover, .cfm-actions button:focus-visible, .cfm-actions a.cfm-button:focus-visible { background: var(--code-bg); }
.cfm-status { color: var(--soft); min-width: 6rem; }
.cfm-twin, .cfm-addresses { font-family: var(--sans); color: var(--soft); }
.cfm-permalink { margin-left: .4rem; font-size: .8em; font-weight: 400; text-decoration: none; }
.cfm-example { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 1rem; align-items: start; margin: 0 0 .5rem; }
.cfm-example pre { margin: 0; padding: .8rem; overflow-x: auto; border: 1px solid var(--line); border-radius: 6px; background: var(--code-bg); font-size: .85rem; line-height: 1.45; }
.cfm-example img { display: block; width: 100%; border: 1px solid var(--line); border-radius: 6px; background: var(--paper); }
.cfm-result > :first-child { margin-top: 0; }
@media (max-width: 760px) { .cfm-example { grid-template-columns: minmax(0, 1fr); } }
`;

const CFM_SCRIPT = `
(function () {
  var raw = JSON.parse(document.getElementById("cfm-raw").textContent);
  var status = document.querySelector(".cfm-status");
  var copy = document.getElementById("cfm-copy");
  copy.addEventListener("click", function () {
    var done = function (text) { status.textContent = text; };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(raw).then(function () { done("Copied"); }, function () { done("Copy failed"); });
    } else { done("Copy failed"); }
  });
})();
`;

async function exampleHtml(tools: CfmSiteTools, example: CfmExample, pictureBase: string, relativeSource: string, relativeOutput: string): Promise<string> {
  const alt = `Rendering of example ${example.number}: ${example.sentence}`;
  return `<h4 id="example-${example.number}">Example ${example.number} <a class="cfm-permalink" href="#example-${example.number}">#example-${example.number}</a></h4>
<div class="cfm-example">
<pre><code>${escapeHtml(example.markdown)}</code></pre>
<img src="${pictureBase}captures/example-${example.number}.png" alt="${escapeHtml(alt)}" loading="lazy">
</div>
<div class="cfm-result">${await tools.renderBody(`**Result:** ${example.sentence}`, relativeSource, relativeOutput)}</div>`;
}

/**
 * The two addresses of a version, in words, so a reader can quote the right one: the fixed address of the version,
 * which never changes its content, and the address of the latest version, which moves on to a later version.
 * The line also says that each example has its own link.
 */
export function addressesHtml(version: string, latest: boolean): string {
  const here = latest
    ? `This page is the latest version of CFM, always at <a href="./"><code>cfm/</code></a>. Version ${version} is kept for good at <a href="${version}/"><code>cfm/${version}/</code></a>: quote that address to name this version.`
    : `This page is version ${version} of CFM, kept for good at <a href="./"><code>cfm/${version}/</code></a>. The latest version is always at <a href="../"><code>cfm/</code></a>.`;
  return `<p class="cfm-addresses">${here} Each example has its own link, shown beside its number (for example <code>#example-1</code>).</p>`;
}

/** The body of the page of one version; `pictureBase` leads to its `captures/` folder from the page. */
async function versionBody(tools: CfmSiteTools, version: string, latest: boolean, source: string, pictureBase: string, relativeSource: string, relativeOutput: string): Promise<string> {
  const parsed = parseCfmSource(source);
  const parts: string[] = [];
  let intro = true;
  for (const segment of parsed.segments) {
    if (segment.kind === "example") {
      parts.push(await exampleHtml(tools, segment.example, pictureBase, relativeSource, relativeOutput));
      continue;
    }
    const html = await tools.renderBody(segment.markdown, relativeSource, relativeOutput);
    parts.push(html);
    if (intro && /<h1[\s>]/u.test(html)) {
      intro = false;
      parts.push(`<p class="cfm-twin">This page as Markdown: <a href="index.md">index.md</a></p>
${addressesHtml(version, latest)}
<div class="cfm-actions">
<button type="button" id="cfm-copy">Copy raw text</button>
<a class="cfm-button" id="cfm-download" href="index.md" download="cfm-${version}.md">Download .md</a>
<span class="cfm-status" role="status" aria-live="polite"></span>
</div>`);
    }
  }
  if (intro) throw new Error(`the specification ${version} has no first-level heading`);
  const rawJson = JSON.stringify(source).replace(/</gu, "\\u003c");
  parts.push(`<script type="application/json" id="cfm-raw">${rawJson}</script>\n<script>${CFM_SCRIPT}</script>`);
  return parts.join("\n");
}

function copyFolder(from: string, to: string): void {
  if (fs.existsSync(from)) fs.cpSync(from, to, { recursive: true });
}

/** Writes the pages of one version into `folder` (the page, its twin, `files/`, `_schema/`, the licence). */
async function writeVersion(tools: CfmSiteTools, outputRoot: string, version: string, latest: boolean, folder: string, pictureBase: string, pictures: Map<number, Buffer> | undefined): Promise<string> {
  const source = readCfmSource(version);
  const relativeSource = `docs/cfm/${version}/index.md`;
  const page = `${folder}/index.html`;
  const body = await versionBody(tools, version, latest, source, pictureBase, relativeSource, page);
  const target = path.join(outputRoot, folder);
  fs.mkdirSync(target, { recursive: true });
  fs.writeFileSync(path.join(target, "index.md"), source);
  for (const name of ["files", "_schema"]) copyFolder(path.join(CFM_ROOT, version, name), path.join(target, name));
  if (pictures) {
    fs.mkdirSync(path.join(target, "captures"), { recursive: true });
    for (const [number, picture] of pictures) fs.writeFileSync(path.join(target, "captures", `example-${number}.png`), picture);
  }
  const card: SocialCard = { title: CFM_TITLE, description: CFM_DESCRIPTION, page, image: CFM_CARD_IMAGE, imageAlt: "Commented Markdown beside its rendering in Markdown OKF-Schema Studio" };
  fs.writeFileSync(path.join(target, "index.html"), tools.pageDocument(`CFM ${version}`, page, body, card, {
    headTags: ['<link rel="alternate" type="text/markdown" href="index.md">'],
    css: CFM_CSS,
  }));
  return page;
}

/**
 * Takes the pictures of every example with Chromium, writes the pages of every version and of the latest one
 * at `cfm/`, and the licence. A capture that fails (a diagram that cannot be drawn) stops the build.
 */
export async function writeCfmPages(tools: CfmSiteTools, outputRoot: string): Promise<CfmResult> {
  const latest = latestCfmVersion();
  let browser;
  try {
    browser = await chromium.launch();
  } catch {
    throw new Error("Cannot draw the CFM examples: Chromium does not start (run `just dev` to install it)");
  }
  const pages: string[] = [];
  let firstPicture: Buffer | undefined;
  let firstExample: CfmExample | undefined;
  try {
    for (const version of cfmVersions()) {
      const examples = parseCfmSource(readCfmSource(version)).examples;
      const pictures = await captureExamples(browser, version, examples);
      pages.push(await writeVersion(tools, outputRoot, version, false, `cfm/${version}`, "", pictures));
      if (version === latest) {
        firstExample = examples[0];
        firstPicture = firstExample ? pictures.get(firstExample.number) : undefined;
        pages.push(await writeVersion(tools, outputRoot, version, true, "cfm", `${version}/`, undefined));
      }
    }
  } finally {
    await browser.close();
  }
  if (!firstExample || !firstPicture) throw new Error("the specification has no example for its social card");
  const licence = path.join(CFM_ROOT, CFM_LICENCE_NAME);
  if (fs.existsSync(licence)) fs.copyFileSync(licence, path.join(outputRoot, "cfm", CFM_LICENCE_NAME));
  const markdown = firstExample.markdown;
  const picture = `data:image/png;base64,${firstPicture.toString("base64")}`;
  const card: SocialCard = { title: CFM_TITLE, description: CFM_DESCRIPTION, page: "cfm/index.html", image: CFM_CARD_IMAGE, imageAlt: "Commented Markdown beside its rendering in Markdown OKF-Schema Studio" };
  return { pages, card, cardHtml: (frame) => frame(cfmCardBody(markdown, picture)) };
}

/** The body of the social card: the title, then the commented Markdown of the first example on the left and its rendering on the right, in large type. */
function cfmCardBody(markdown: string, pictureUri: string): string {
  const firstMessage = markdown.indexOf("</comment>");
  const shown = firstMessage < 0 ? markdown : `${markdown.slice(0, firstMessage + "</comment>".length)}\n...`;
  return `<style>
.cfm-card { width: 100%; }
.cfm-card h1 { margin: 0 0 22px; font: 400 52px/1.1 var(--serif); letter-spacing: -.02em; }
.cfm-card .row { display: flex; align-items: flex-start; gap: 32px; }
.cfm-card pre { flex: 0 0 470px; margin: 0; padding: 18px; border: 1px solid var(--line); border-radius: 10px; background: var(--code-bg); font-size: 20px; line-height: 1.35; white-space: pre-wrap; overflow-wrap: anywhere; }
.cfm-card img { flex: 1; min-width: 0; width: 100%; border: 1px solid var(--line); border-radius: 10px; background: var(--paper); }
</style>
<div class="cfm-card"><h1>${escapeHtml(CFM_TITLE)}</h1><div class="row"><pre>${escapeHtml(shown)}</pre><img src="${pictureUri}" alt=""></div></div>`;
}
