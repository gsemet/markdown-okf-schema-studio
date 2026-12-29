/**
 * The complete examples of a skill folder and the small files they refer to, read by the render
 * test of the writing skill and by the two walks of the "write a document Studio renders" path.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";

import { png } from "../page/pngFixture";

/** `SKILL.md`, then the Markdown files of `references/`, in name order. */
export function skillSources(skillDirectory: string): string[] {
  const files = [path.join(skillDirectory, "SKILL.md")];
  const referencesDirectory = path.join(skillDirectory, "references");
  if (fs.existsSync(referencesDirectory)) {
    for (const name of fs.readdirSync(referencesDirectory).sort()) {
      if (name.endsWith(".md")) {
        files.push(path.join(referencesDirectory, name));
      }
    }
  }
  return files;
}

/** The `markdown` blocks fenced with four or more backticks: each one is a complete example document. */
export function examplesOf(file: string): string[] {
  const text = fs.readFileSync(file, "utf8").replace(/\r\n/gu, "\n");
  return [...text.matchAll(/^(`{4,})markdown\n([\s\S]*?)\n\1$/gmu)].map((match) => match[2]!);
}

/** Relative files an example names (figure, uml, image): created as stubs so only the syntax is judged. */
export function referencedFiles(example: string): string[] {
  const names = [
    ...[...example.matchAll(/^`{3,}\{(?:figure|uml|plantuml|image|excalidraw|drawio|mermaid|vega-lite|vega)\}\s+(\S+)/gmu)].map((match) => match[1]!),
    ...[...example.matchAll(/!\[[^\]]*\]\(([^)\s]+)\)/gu)].map((match) => match[1]!),
  ];
  return names.filter((name) => !/^[a-z][a-z0-9+.-]*:/iu.test(name) && !path.isAbsolute(name));
}

/**
 * A small file of the kind the name says. A picture is large enough for the frames the review-thread
 * example draws on it.
 */
export function stubContent(name: string): string | Buffer {
  if (name.endsWith(".png")) return png(1600, 900);
  if (name.endsWith(".svg")) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>';
  }
  if (name.endsWith(".drawio")) return '<mxfile><diagram name="Review" id="r"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/><mxCell id="box" value="Review" vertex="1" parent="1"><mxGeometry x="10" y="10" width="80" height="40" as="geometry"/></mxCell></root></mxGraphModel></diagram></mxfile>';
  if (name.endsWith(".excalidraw")) return '{"type":"excalidraw","version":2,"elements":[{"id":"box","type":"rectangle","x":0,"y":0,"width":100,"height":60}]}';
  if (name.endsWith(".mmd")) return "graph TD\n  A --> B\n";
  if (name.endsWith(".vl.json")) {
    return '{"data":{"values":[{"m":"Jan","v":3}]},"mark":"bar","encoding":{"x":{"field":"m","type":"nominal"},"y":{"field":"v","type":"quantitative"}}}';
  }
  return name.endsWith(".puml") ? "@startuml\nA -> B\n@enduml\n" : "stub";
}

const PLUGIN = "markdown-okf-schema-studio";
const WRITING_SKILL = "writing-for-markdown-okf-schema-studio";

/**
 * Installs the plugin's skills as an agent host does: reads the marketplace of the repository,
 * checks that the `source` of the plugin names this repository and copies its `skills/` below
 * `folder`. Returns the installed writing skill: a walk reads nothing else of the plugin afterwards.
 */
export function installWritingSkill(repository: string, folder: string): string {
  const marketplace = JSON.parse(
    fs.readFileSync(path.join(repository, ".claude-plugin", "marketplace.json"), "utf8"),
  ) as { plugins: Array<{ name: string; source: { repo: string } }> };
  const plugin = marketplace.plugins.find((entry) => entry.name === PLUGIN);
  assert.ok(plugin, `the marketplace lists no plugin ${PLUGIN}`);
  // A real install downloads the release tag of this repository. The skills under test are those of
  // the checkout, so they are copied from it.
  assert.equal(plugin.source.repo, "gsemet/markdown-okf-schema-studio");
  const installed = path.join(folder, "skills");
  fs.cpSync(path.join(repository, "skills"), installed, { recursive: true });
  return path.join(installed, WRITING_SKILL);
}

/** A complete example of a skill, as the document an agent writes and the small files it refers to. */
export interface SkillExample {
  readonly name: string;
  readonly text: string;
  readonly files: Readonly<Record<string, string | Buffer>>;
  /** How many diagrams, charts and SVG drawings the text asks for. */
  readonly drawings: number;
}

const DRAWING_FENCE = /^[ \t]*(?:`{3,}|~{3,}|:{3,})(?:\{(?:mermaid|plantuml|uml|excalidraw|drawio|vega-lite|vega|svg)\}|(?:mermaid|plantuml|excalidraw|drawio|vega-lite|vega|svg)\b)/gmu;
const DRAWING_IMAGE = /^!\[[^\]]*\]\([^)\s]+\.(?:mmd|puml|excalidraw|drawio|vl\.json|vg\.json)\)[ \t]*$/gmu;
const DRAWING_BLOCK = /^<svg[\s>]/gmu;
/** A backtick or tilde fence with its body: an `<svg` line inside one is not a block of its own. */
const FENCED = /^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1[ \t]*$/gmu;

/** How many diagrams, charts and SVG drawings a document asks for. */
const drawingsOf = (document: string): number =>
  [...document.matchAll(DRAWING_FENCE)].length + [...document.matchAll(DRAWING_IMAGE)].length
  + [...document.replace(FENCED, "").matchAll(DRAWING_BLOCK)].length;

/**
 * Reads the `SKILL.md` and `references/` of an installed skill and returns every complete example.
 * A reference page that `SKILL.md` sends its reader to has to be there.
 */
export function completeExamples(skillDirectory: string): SkillExample[] {
  const sources = skillSources(skillDirectory);
  for (const link of fs.readFileSync(sources[0]!, "utf8").matchAll(/\]\((references\/[^)#]+\.md)/gu)) {
    assert.ok(sources.includes(path.join(skillDirectory, link[1]!)), `the installed skill lacks ${link[1]}`);
  }
  return sources.flatMap((file) => examplesOf(file).map((example, index) => ({
    name: `${path.basename(file)} example ${index + 1}`,
    text: `${example}\n`,
    files: Object.fromEntries(referencedFiles(example).map((name) => [name, stubContent(name)])),
    drawings: drawingsOf(example),
  })));
}

/** What a shown page holds of a document: its failures, and what it has drawn or still has to draw. */
export interface PageState {
  readonly text: number;
  readonly errors: string[];
  readonly drawn: number;
  readonly pending: string[];
}

/**
 * Reads {@link PageState} and scrolls the first drawing still to make into view (the page draws what
 * is near the window first). Both walks evaluate it inside the page: it uses nothing of this file.
 */
export function readPageState(): PageState {
  const content = document.getElementById("sphinx-myst-preview-content");
  if (content === null) return { text: 0, errors: [], drawn: 0, pending: ["the page content"] };
  const failures = [
    ".myst-unresolved", ".myst-directive-error", ".myst-directive-name", ".myst-diagram-error",
    ".myst-diagram-file-error", ".myst-toctree-missing", ".okf-frontmatter-missing", ".okf-error",
    "[data-studio-math-error]", '[data-okf-errors]:not([data-okf-errors="0"])', "[data-okf-missing-required]",
    "[data-code-block-error]", "[data-figure-error]", "[data-myst-chart-errors]",
    '[data-render-state="error"]', '[data-render-state="unavailable"]',
  ].join(", ");
  const describe = (element: Element): string =>
    `${element.tagName.toLowerCase()}.${element.getAttribute("class") ?? ""}: ${(element.textContent ?? "").trim().slice(0, 160)}`;
  const diagrams = Array.from(content.querySelectorAll(".myst-diagram"));
  const images = Array.from(content.querySelectorAll("img"));
  const unfinished = [
    ...diagrams.filter((diagram) => diagram.getAttribute("data-render-state") !== "rendered"
      || diagram.querySelector("svg, img, canvas") === null),
    ...images.filter((image) => !image.complete || image.naturalWidth === 0),
  ];
  unfinished[0]?.scrollIntoView({ block: "center" });
  return {
    text: (content.textContent ?? "").trim().length,
    errors: Array.from(content.querySelectorAll(failures)).map(describe),
    drawn: diagrams.length - unfinished.filter((element) => element.tagName !== "IMG").length
      + content.querySelectorAll("figure.myst-svg-figure > svg").length,
    pending: unfinished.map((element) => `${describe(element)} [${element.getAttribute("data-render-state") ?? element.getAttribute("src") ?? ""}]`),
  };
}
