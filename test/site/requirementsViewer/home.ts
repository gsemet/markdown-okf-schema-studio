import * as fs from "node:fs";
import * as path from "node:path";

import { escapeHtml } from "../socialCard";
import type { ExampleSwrs, RequirementsStats, ViewerModel } from "./model";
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

function diagramBox(box: DiagramBox): string {
  const lines = box.lines.map((line, index) => `<text class="note" x="${box.x + 16}" y="${box.y + 68 + index * 18}">${e(line)}</text>`).join("");
  const marker = box.marker ? `<text class="mono" x="${box.x + 16}" y="${box.y + 46}">${e(box.marker)}</text>` : "";
  return `<rect class="${box.marker ? "box box-marker" : "box"}" x="${box.x}" y="${box.y}" width="${box.w}" height="${BOX_HEIGHT}" rx="10"/>`
    + `<text class="name" x="${box.x + 16}" y="${box.y + (box.marker ? 26 : 30)}">${e(box.name)}</text>${marker}${lines}`;
}

/**
 * The "How it works" figure: the use case (StRS), the behaviour (SwRS) derived from it, and where each marker
 * sits. Each marker box points at the requirement whose identifier it carries; no arrow joins two marker boxes.
 */
function diagram(): string {
  const strs: DiagramBox = { x: 50, y: 20, w: 290, name: "StRS", lines: ["A use case a person can", "observe in VS Code", "(user need)"] };
  const swrs: DiagramBox = { x: 400, y: 20, w: 290, name: "SwRS", lines: ["One behaviour with its scenarios", "(nominal, refusal, boundary),", "derived from the StRS"] };
  const code: DiagramBox = { x: 740, y: 20, w: 200, name: "Code", marker: "@implements_req", lines: ["The source that produces", "the behaviour carries the", "marker, next to it"] };
  const testSwrs: DiagramBox = { x: 400, y: 204, w: 290, name: "Test", marker: "@tests_req", lines: ["A test of any level (unit, contract,", "simulated VS Code host or integration)", "checks one scenario of the behaviour"] };
  const testStrs: DiagramBox = { x: 50, y: 204, w: 290, name: "Test", marker: "@tests_req", lines: ["A test walks a path of the use case", "on the simulated VS Code host", "(faster, on every pull request)"] };
  const acceptStrs: DiagramBox = { x: 50, y: 388, w: 290, name: "Acceptance test", marker: "@accepts_req", lines: ["A test walks a path of the use case", "end to end in real VS Code", "(on every push to main)"] };
  const shapes = [strs, swrs, code, testSwrs, testStrs, acceptStrs].map(diagramBox).join("");
  const up = (x: number, from: number, to: number) => `<path class="arrow" d="M${x} ${from} V${to + 12}"/><path class="arrow-head" d="M${x} ${to} l-5 10 h10 z"/>`;
  const arrows = `<path class="arrow" d="M344 84 H390"/><path class="arrow-head" d="M398 84 l-10 -5 v10 z"/>`
    + `<path class="arrow" d="M736 84 H702"/><path class="arrow-head" d="M692 84 l10 -5 v10 z"/>`
    + up(545, 200, 148) + up(195, 200, 148)
    + `<path class="arrow" d="M46 452 H26 V84 H38"/><path class="arrow-head" d="M48 84 l-10 -5 v10 z"/>`;
  const cross = `<rect class="box-cross" x="740" y="204" width="200" height="84" rx="10"/>`
    + `<text class="note" x="756" y="232">Cross-cutting rules,</text>`
    + `<text class="note" x="756" y="250">written once, cited with</text>`
    + `<text class="note" x="756" y="268">depends_on</text>`
    + `<path class="arrow-cross" d="M736 246 H716 V124 H700"/><path class="arrow-head cross" d="M692 124 l10 -5 v10 z"/>`;
  return `<svg viewBox="0 0 960 536" role="img" aria-labelledby="req-diagram-title req-diagram-desc">`
    + `<title id="req-diagram-title">How a requirement is anchored to the code and to its tests</title>`
    + `<desc id="req-diagram-desc">A use case (StRS) is refined into SwRS behaviours. Cross-cutting rules are cited by the SwRS that rely on them. Three markers say where a requirement is anchored. In the code, a box points at the SwRS: the source that produces the behaviour carries @implements_req. Two boxes carry @tests_req: a test of any level (unit, contract, simulated VS Code host or integration) checks one scenario of a SwRS, and, pointing at the StRS, a test walks a path of the use case on the simulated VS Code host, faster, on every pull request. A last box carries @accepts_req and points at the StRS: a test walks the path end to end in real VS Code, on every push to main.</desc>`
    + `${shapes}${arrows}${cross}</svg>`;
}

const MARKER_LINE = /^\s*(?:\/\/|#|\/\*|\*|<!--)\s*@(?:implements|tests)_req\s+(\S+)/u;

export interface MarkerSnippet {
  readonly file: string;
  readonly line: number;
  readonly code: string;
}

/** The first marker line of `id` in `source`, with a line before and a few lines after it. */
export function extractMarkerSnippet(source: string, id: string, file: string, after = 6): MarkerSnippet | undefined {
  const lines = source.split(/\r?\n/u);
  const index = lines.findIndex((line) => MARKER_LINE.exec(line)?.[1] === id);
  if (index < 0) return undefined;
  const first = Math.max(0, index - 1);
  return { file, line: index + 1, code: lines.slice(first, index + 1 + after).join("\n") };
}

/** The first of `files` (under `root`) that holds a marker of `id`; unreadable files are skipped. */
function findSnippet(root: string, files: readonly string[], id: string): MarkerSnippet | undefined {
  for (const file of files) {
    try {
      const snippet = extractMarkerSnippet(fs.readFileSync(path.join(root, file), "utf8"), id, file);
      if (snippet) return snippet;
    } catch {
      continue;
    }
  }
  return undefined;
}

function renderSnippet(kind: string, snippet: MarkerSnippet | undefined, files: readonly string[]): string {
  const caption = (file: string, line?: number) => `<p class="req-kind">${kind} <code>${e(file)}${line ? `:${line}` : ""}</code></p>`;
  if (snippet) return `${caption(snippet.file, snippet.line)}<pre tabindex="0" role="region" aria-label="Marker in ${e(snippet.file)}"><code>${e(snippet.code)}</code></pre>`;
  const file = files[0];
  return file ? `${caption(file)}<p class="req-missing">The marker could not be read from this file when the site was built.</p>` : "";
}

function renderExample(model: ViewerModel, example: ExampleSwrs, root: string): string {
  const scenario = example.scenario.length === 0 ? "" : `<p class="req-kind">Scenario: ${e(example.scenarioName)}</p><ul>${
    example.scenario.map((line) => `<li>${e(line)}</li>`).join("")}</ul>`;
  const implemented = findSnippet(root, example.implementedIn, example.id);
  const tested = findSnippet(root, example.testedIn, example.id);
  const href = pageLink(model, VIEWER_DIR, example.id);
  const id = href ? `<a href="${href}"><code>${e(example.id)}</code></a>` : `<code>${e(example.id)}</code>`;
  return `<h3>A real example</h3>
<p>This requirement is read from the report and the repository as they stand: its statement, a scenario, then the two comments that tie it to the code and to the test.</p>
<article class="req-example">
<p class="req-kind">${id}${example.derivesFrom.length > 0 ? ` &middot; derives from <code>${e(example.derivesFrom.join(", "))}</code>` : ""}${example.dependsOn.length > 0 ? ` &middot; cites ${example.dependsOn.length} cross-cutting rule${example.dependsOn.length === 1 ? "" : "s"}` : ""}</p>
<h4>${e(example.title)}</h4>
<p>${e(example.statement)}</p>
${scenario}
${renderSnippet("In the code, the marker next to the implementation:", implemented, example.implementedIn)}
${renderSnippet("In the test, the marker above the test that checks it:", tested, example.testedIn)}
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
