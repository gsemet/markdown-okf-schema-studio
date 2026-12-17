import * as fs from "node:fs";
import * as path from "node:path";

import { codeColorRules } from "../../../src/core/render/codeTheme";
import { highlightCodeBlocks } from "../../../src/core/render/highlight";
import { escapeHtml } from "../socialCard";
import { EXAMPLE_CODE_FILE, type ExampleSwrs, type RequirementsStats, type ViewerModel } from "./model";
import type { PageSpec } from "./shell";
import { VIEWER_DIR, areaDir, dirLink, pageLink } from "./urls";

/** The home page of the viewer: the layers, the areas, then what the requirements are and the figures. */

const e = escapeHtml;

function percent(part: number, whole: number): string {
  if (whole === 0) return "n/a";
  const value = (part / whole) * 100;
  return `${Number.isInteger(value) ? value : value.toFixed(1)}%`;
}

interface DiagramBox {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly name: string;
  readonly lines: readonly string[];
  /** The marker the box is about: one `<text>` of its own. */
  readonly marker?: string;
}

const BOX_HEIGHT = 128;
/** The top of each row of the figure; the room above a row holds its label. */
const ROW_TOPS = { requirements: 34, code: 212, tests: 390 } as const;

function diagramBox(box: DiagramBox): string {
  const lines = box.lines.map((line, index) => `<text class="note" x="${box.x + 16}" y="${box.y + 68 + index * 18}">${e(line)}</text>`).join("");
  const marker = box.marker ? `<text class="mono" x="${box.x + 16}" y="${box.y + 46}">${e(box.marker)}</text>` : "";
  return `<rect class="${box.marker ? "box box-marker" : "box"}" x="${box.x}" y="${box.y}" width="${box.w}" height="${BOX_HEIGHT}" rx="10"/>`
    + `<text class="name" x="${box.x + 16}" y="${box.y + (box.marker ? 26 : 30)}">${e(box.name)}</text>${marker}${lines}`;
}

/** The name of a row, above its first box and outside every box; its own class, so the row "Code" is not the box "Code". */
function rowLabel(name: string, top: number): string {
  return `<text class="row-label" x="16" y="${top - 14}">${e(name)}</text>`;
}

/**
 * The "How it works" figure in three rows: the requirements (the use case, the behaviour derived from it and the
 * rules they cite), the code, and the tests, each marker box in the row of what carries it. Each marker box points at
 * the requirement whose identifier it carries; no arrow joins two marker boxes. Every arrow is straight and the boxes
 * sit so that it crosses no box, no row label and no other arrow; its head ends one pixel short of the edge it points at.
 */
function diagram(): string {
  const { requirements: top, code: codeTop, tests: testsTop } = ROW_TOPS;
  const strs: DiagramBox = { x: 16, y: top, w: 336, name: "StRS", lines: ["A use case a person can", "observe in VS Code", "(user need)"] };
  const swrs: DiagramBox = { x: 392, y: top, w: 316, name: "SwRS", lines: ["One behaviour with its scenarios", "(nominal, refusal, boundary),", "derived from the StRS"] };
  const code: DiagramBox = { x: 380, y: codeTop, w: 200, name: "Code", marker: "@implements_req", lines: ["The source that produces", "the behaviour carries the", "marker, next to it"] };
  const testStrs: DiagramBox = { x: 16, y: testsTop, w: 262, name: "Test", marker: "@tests_req", lines: ["A test walks a path of the use case", "on the simulated VS Code host", "(faster, on every pull request)"] };
  const acceptStrs: DiagramBox = { x: 298, y: testsTop, w: 262, name: "Acceptance test", marker: "@accepts_req", lines: ["A test walks a path of the use case", "end to end in real VS Code", "(on every push to main)"] };
  const testSwrs: DiagramBox = { x: 580, y: testsTop, w: 290, name: "Test", marker: "@tests_req", lines: ["A test of any level (unit, contract,", "simulated VS Code host or integration)", "checks one scenario of the behaviour"] };
  const shapes = [strs, swrs, code, testStrs, acceptStrs, testSwrs].map(diagramBox).join("");
  const labels = rowLabel("Requirements", top) + rowLabel("Code", codeTop) + rowLabel("Tests", testsTop);
  const edge = top + BOX_HEIGHT;
  /** An arrow that leaves the top of a box 4 px above `from` and points at the bottom edge of a box of the first row. */
  const up = (x: number, from: number) => `<path class="arrow" d="M${x} ${from - 4} V${edge + 13}"/><path class="arrow-head" d="M${x} ${edge + 1} l-5 10 h10 z"/>`;
  const arrows = `<path class="arrow" d="M356 ${top + 64} H384"/><path class="arrow-head" d="M391 ${top + 64} l-10 -5 v10 z"/>`
    + up(480, codeTop) + up(150, testsTop) + up(322, testsTop) + up(640, testsTop);
  const cross = `<rect class="box-cross" x="748" y="${top}" width="200" height="84" rx="10"/>`
    + `<text class="note" x="764" y="${top + 28}">Cross-cutting rules,</text>`
    + `<text class="note" x="764" y="${top + 46}">written once, cited with</text>`
    + `<text class="note" x="764" y="${top + 64}">depends_on</text>`
    + `<path class="arrow-cross" d="M744 ${top + 42} H717"/><path class="arrow-head cross" d="M709 ${top + 42} l10 -5 v10 z"/>`;
  return `<svg viewBox="0 0 964 534" role="img" aria-labelledby="req-diagram-title req-diagram-desc">`
    + `<title id="req-diagram-title">How a requirement is anchored to the code and to its tests</title>`
    + `<desc id="req-diagram-desc">Three rows. Requirements: a use case (StRS) is refined into SwRS behaviours, and cross-cutting rules are cited by the SwRS that rely on them. Code: the source that produces the behaviour carries @implements_req and points at the SwRS. Tests: a test of any level (unit, contract, simulated VS Code host or integration) carries @tests_req and checks one scenario of a SwRS; a second box carries @tests_req and points at the StRS, a test walks a path of the use case on the simulated VS Code host, faster, on every pull request; a last box carries @accepts_req and points at the StRS, a test walks the path end to end in real VS Code, on every push to main.</desc>`
    + `${labels}${shapes}${arrows}${cross}</svg>`;
}

/**
 * A marker line: a comment that holds nothing but `@implements_req` or `@tests_req` and its token. The token is the
 * requirement id, alone or followed by `#` and a scenario or path fragment (`<id>#S1`).
 */
const MARKER_LINE = /^\s*(?:\/\/|#|\/\*|\*|<!--)\s*@(?:implements|tests)_req\s+(\S+)/u;

function isMarkerOf(line: string, id: string): boolean {
  const token = MARKER_LINE.exec(line)?.[1];
  return token === id || (token !== undefined && token.startsWith(`${id}#`));
}

export interface MarkerSnippet {
  readonly file: string;
  /** The line of the marker in the file, from 1. */
  readonly line: number;
  /** The line of the file where the excerpt starts, from 1. */
  readonly firstLine: number;
  readonly code: string;
}

/** The first marker line of `id` in `source`, with a line before and a few lines after it. */
export function extractMarkerSnippet(source: string, id: string, file: string, after = 6): MarkerSnippet | undefined {
  const lines = source.replace(/\r?\n$/u, "").split(/\r?\n/u);
  const index = lines.findIndex((line) => isMarkerOf(line, id));
  if (index < 0) return undefined;
  const first = Math.max(0, index - 1);
  return { file, line: index + 1, firstLine: first + 1, code: lines.slice(first, index + 1 + after).join("\n") };
}

/**
 * The excerpt of the first of `files` (under `root`) that holds a marker of `id`, `preferred` coming first when it
 * holds one; a missing or unreadable file is skipped.
 */
function findSnippet(root: string, files: readonly string[], id: string, preferred?: string): MarkerSnippet | undefined {
  for (const file of preferred === undefined ? files : [preferred, ...files.filter((candidate) => candidate !== preferred)]) {
    try {
      const snippet = extractMarkerSnippet(fs.readFileSync(path.join(root, file), "utf8"), id, file);
      if (snippet) return snippet;
    } catch {
      continue;
    }
  }
  return undefined;
}

/** The language of a file from its extension, for the class `language-<name>` the highlighter reads; none for an odd one. */
function languageClass(file: string): string {
  const extension = path.extname(file).slice(1).toLowerCase();
  return /^[a-z0-9]+$/u.test(extension) ? ` class="language-${extension}"` : "";
}

/**
 * The caption and the excerpt in coloured code, its marker line emphasised, the line numbers those of the file.
 * Nothing when the excerpt was not found: no caption and no replacement text.
 */
function renderSnippet(kind: string, snippet: MarkerSnippet | undefined): string {
  if (!snippet) return "";
  const block = `<pre tabindex="0" role="region" aria-label="Marker in ${e(snippet.file)}"><code${languageClass(snippet.file)} data-myst-line-start="${snippet.firstLine}" data-myst-emphasize-lines="${snippet.line}">${e(snippet.code)}</code></pre>`;
  return `<p class="req-kind">${kind} <code>${e(snippet.file)}:${snippet.line}</code></p>${highlightCodeBlocks(block)}`;
}

/** The colours of the tokens of the excerpts: the light variant, the one drawn on the site's cream, wins over the dark one. */
export const EXAMPLE_CODE_CSS = codeColorRules(".req-example", [".req-example pre"]);

/** What the lead-in sentence says the example holds: only what is shown. */
function exampleLead(hasScenario: boolean, implemented: boolean, tested: boolean): string {
  const parts = ["its statement", ...(hasScenario ? ["a scenario"] : [])];
  const comments = implemented && tested ? "the two comments that tie it to the code and to the test"
    : implemented ? "the comment that ties it to the code" : tested ? "the comment that ties it to the test" : "";
  return comments === "" ? parts.join(" and ") : `${parts.join(", ")}, then ${comments}`;
}

function renderExample(model: ViewerModel, example: ExampleSwrs, root: string): string {
  const scenario = example.scenario.length === 0 ? "" : `<p class="req-kind">Scenario: ${e(example.scenarioName)}</p><ul>${
    example.scenario.map((line) => `<li>${e(line)}</li>`).join("")}</ul>`;
  const implemented = findSnippet(root, example.implementedIn, example.id, EXAMPLE_CODE_FILE);
  const tested = findSnippet(root, example.testedIn, example.id);
  const href = pageLink(model, VIEWER_DIR, example.id);
  const id = href ? `<a href="${href}"><code>${e(example.id)}</code></a>` : `<code>${e(example.id)}</code>`;
  return `<h3>A real example</h3>
<p>This requirement is read from the report and the repository as they stand: ${exampleLead(scenario !== "", implemented !== undefined, tested !== undefined)}.</p>
<article class="req-example">
<p class="req-kind">${id}${example.derivesFrom.length > 0 ? ` &middot; derives from <code>${e(example.derivesFrom.join(", "))}</code>` : ""}${example.dependsOn.length > 0 ? ` &middot; cites ${example.dependsOn.length} cross-cutting rule${example.dependsOn.length === 1 ? "" : "s"}` : ""}</p>
<h4>${e(example.title)}</h4>
<p>${e(example.statement)}</p>
${scenario}
${renderSnippet("In the code, the marker next to the implementation:", implemented)}
${renderSnippet("In the test, the marker above the test that checks it:", tested)}
</article>`;
}

function renderStats(model: ViewerModel): string {
  const stats: RequirementsStats = model.stats;
  const titles = new Map(model.areas.map((area) => [area.id, area]));
  const card = (value: string | number, label: string, note = "") =>
    `<div class="req-stat"><strong>${e(String(value))}</strong><span>${e(label)}</span>${note ? `<small>${e(note)}</small>` : ""}</div>`;
  /** `part / whole`, or `n/a / whole` when the trace file is missing (the markers cannot be counted without it). */
  const ratio = (part: number, whole: number) => `${stats.hasTrace ? part : "n/a"}/${whole}`;
  const cell = (part: number, whole: number) => (stats.hasTrace ? `${part} / ${whole}` : `n/a / ${whole}`);
  const lifecycles = [...stats.activeLifecycles.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([name, count]) => `${count} ${e(name)}`).join(", ");
  const rows = stats.scopes.map((scope) => {
    const area = titles.get(scope.scope);
    const name = area ? `<a href="${dirLink(VIEWER_DIR, areaDir(scope.scope))}">${e(area.title)}</a>` : e(scope.scope);
    return `<tr><td>${name}</td><td>${scope.strs}</td><td>${scope.swrs}</td><td>${scope.implemented} / ${scope.targets}</td><td>${scope.tested} / ${scope.targets}</td><td>${cell(scope.pathsTested, scope.pathsTotal)}</td><td>${cell(scope.pathsAccepted, scope.pathsTotal)}</td></tr>`;
  }).join("");
  const retiredRows = stats.retired.map((row) => `<tr><td>${e(row.lifecycle)}</td><td>${row.strs}</td><td>${row.swrs}</td></tr>`).join("");
  const generated = stats.generatedAt ? ` Report generated ${e(stats.generatedAt)}.` : "";
  return `<h2>The figures</h2>
<p class="hint">Counts come from the <code>okfreq generate-report</code> JSON and cover active requirements only (${lifecycles || "none"}); retired ones are counted below.${generated}${stats.hasTrace ? "" : " The trace file was not generated, so the paths and scenarios have no tested or accepted count."}</p>
<div class="req-stats">
${card(stats.activeStrs, "StRS use cases")}
${card(stats.activeSwrs, "SwRS behaviours")}
${card(percent(stats.implemented, stats.targets), `implemented (${stats.implemented} of ${stats.targets})`)}
${card(percent(stats.tested, stats.targets), `tested (${stats.tested} of ${stats.targets})`)}
${card(percent(stats.fullyTraceable, stats.targets), `fully traceable (${stats.fullyTraceable})`)}
${card(stats.exemptions, "SwRS with a marker exemption")}
${card(`${ratio(stats.pathsTested, stats.pathsTotal)}`, "StRS paths tested",
  "A path counts as tested only where a simulated walk of it exists; no simulated walk is written for every path.")}
${card(`${ratio(stats.pathsAccepted, stats.pathsTotal)}`, "StRS paths accepted", "Walked end to end in real VS Code (or on the bench of its product).")}
${card(`${stats.strsCovered}/${stats.activeStrs}`, "StRS covered", "Follows okfreq's current coverage mode.")}
${card(`${ratio(stats.scenariosTested, stats.scenariosTotal)}`, "SwRS scenarios tested")}
</div>
<h3>Per area</h3>
<div class="req-table-wrap"><table class="req-table short-labels"><thead><tr><th>Area</th><th>StRS</th><th>SwRS</th><th>Implemented</th><th>Tested</th><th>Paths tested</th><th>Paths accepted</th></tr></thead><tbody>${rows}</tbody>
<tfoot><tr><td>Total</td><td>${stats.activeStrs}</td><td>${stats.activeSwrs}</td><td>${stats.implemented} / ${stats.targets}</td><td>${stats.tested} / ${stats.targets}</td><td>${cell(stats.pathsTested, stats.pathsTotal)}</td><td>${cell(stats.pathsAccepted, stats.pathsTotal)}</td></tr></tfoot></table></div>
<h3>Retired requirements</h3>
<p class="hint">Kept for their identifiers, never counted above and exempt from markers; the History button shows them.</p>
<div class="req-table-wrap"><table class="req-table short-labels"><thead><tr><th>Lifecycle</th><th>StRS</th><th>SwRS</th></tr></thead><tbody>${retiredRows || '<tr><td colspan="3">None</td></tr>'}</tbody></table></div>`;
}

function layersAndAreas(model: ViewerModel): string {
  const linked = model.linkedPercent === undefined ? "n/a" : `${model.linkedPercent}%`;
  const row = (area: ViewerModel["areas"][number]) => `<a class="arow" href="${dirLink(VIEWER_DIR, areaDir(area.id))}"><span class="sw" style="background:${e(area.colour)}"></span><span class="name">${e(area.title)}</span><span class="desc">${e(area.description)}</span><span class="num">${area.useCases}</span><span class="num">${area.behaviours}</span></a>`;
  const rows = model.areas.filter((area) => area.apart !== true).map(row);
  const apart = model.areas.filter((area) => area.apart === true).map(row);
  const project = apart.length === 0 ? "" : `
<h2>The project</h2>
<p class="hint">The project itself (release, site, CI) is written as requirements too, apart from the product areas.</p>
<div class="areas"><div class="arow head"><span></span><span class="name">Scope</span><span class="desc">Covers</span><span class="num">Use cases</span><span class="num">Behaviours</span></div>${apart.join("")}</div>`;
  return `<ol class="layers">
  <li><b>Use case</b><span>What a user does and gets, from start to end. Written for a person.</span><code>StRS · ${model.stats.activeStrs}</code></li>
  <li><b>Behaviour</b><span>One rule the software follows, small enough to test on its own.</span><code>SwRS · ${model.stats.activeSwrs}</code></li>
  <li><b>Code and tests</b><span>The files that implement each behaviour and the tests that check it.</span><code>${e(linked)} linked</code></li>
</ol>
<h2>Areas</h2>
<p class="hint">Requirements are grouped by product area; open one to read its use cases.</p>
<div class="areas"><div class="arow head"><span></span><span class="name">Area</span><span class="desc">Covers</span><span class="num">Use cases</span><span class="num">Behaviours</span></div>${rows.join("")}</div>${project}`;
}

export const HOME_DESCRIPTION = "Every feature of Studio written down as use cases, behaviours, code and tests, each linked to the next.";

/** The home page. Without a model (no report) it says so and shows no figure and no area. */
// @implements_req SwRS-MDOKFSTUDIO-DELIV-001
export function homePage(model: ViewerModel | undefined, root: string): PageSpec {
  const missing = `<h2>The figures</h2><p class="req-missing">The requirements report was not generated, so there are no figures or areas to show. Run <code>just requirements-report</code> and rebuild the site.</p>`;
  const body = `
<h1>Requirements of Markdown OKF-Schema Studio</h1>
<p class="lead">Every feature of Studio is written down at three levels, each one linked to the next.</p>
${model ? layersAndAreas(model) : ""}
<h2>What the requirements are</h2>
<p class="hint">A <strong>StRS</strong> is a use case: something a writer, reviewer or maintainer can do and see in VS Code. A <strong>SwRS</strong> is one observable behaviour of the extension, written with its scenarios (given, when, then, or a table); a rule many behaviours share is written once and cited by the others. They say what Studio does today, never what we would like it to do.</p>
<h2>Why we keep them</h2>
<p class="hint">The documented behaviour stays equal to the code, a behaviour that looks wrong is written down as a known issue, we know which test checks which behaviour, and a change is reviewed against the requirement, the code and the test together.</p>
<h2>How it works</h2>
<p class="hint">A use case is refined into behaviours, and each is anchored by one-line comments holding its identifier: <code>@implements_req</code> where the code produces a behaviour; <code>@tests_req</code> with a SwRS scenario, in a test of any level; <code>@tests_req</code> with a StRS path, in a test that walks it on the simulated VS Code host; <code>@accepts_req</code> with a StRS path, in a test that walks it end to end in real VS Code.</p>
<div class="req-diagram">${diagram()}</div>
${model?.example ? renderExample(model, model.example, root) : ""}
<h3>What keeps it in sync</h3>
<p class="hint">CI runs <code>okfreq validate</code> on the files and links, <code>okfreq lint --check</code> on the navigation and <code>okfreq update-coverage --check</code> on the markers, so a change that moves marked code or tests moves the markers in the same commit.</p>
${model ? renderStats(model) : missing}
`;
  return {
    dir: VIEWER_DIR, level: "areas", body,
    title: "Requirements of Markdown OKF-Schema Studio",
    shareTitle: "Requirements of Markdown OKF-Schema Studio",
    description: HOME_DESCRIPTION,
    crumbs: [{ text: "Areas" }],
  };
}
