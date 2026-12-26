/**
 * The boxes, arrows and subgraphs the Studio lists in a flowchart source are those the locked Mermaid
 * draws, under the same names (CR 696), for samples of the syntax and every flowchart of the visual
 * fixtures.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

import { readFlowchart, type FlowElement } from "../../src/core/comments/flowchartSource";
import { openPreviewPage } from "./chartPage";

const flow = (...lines: string[]): string => ["flowchart LR", ...lines.map((line) => `  ${line}`)].join("\n");

const SAMPLES: readonly string[] = [
  flow("A[Request] --> B(Review)", "B -->|yes| C{Merge?}", "B -- no --> D((Stop))", "D ==> E([Done])", "E -.-> F[[Sub]]"),
  flow("a[(data)] --- b(((twice)))", "c>flag] --x d{{hex}}", "e[/lean/] --o f[\\lean\\]", "g[/trap\\] <--> h[\\trap/]", "i o--o j"),
  flow("A == yes ==> B", "A -. maybe .-> B", "A -- \"quoted | text\" --> B", "A x--x B", "A -->|\"a|b\"| B", "A ~~~ B", "A ----> C", "A ===== C"),
  flow("A e1@--> B", "A e1@--> C", "e1@{ animate: true }", "B e2@-- named --> C"),
  // After a space, what opens a link is no link id: the `@` stands in the text of the link.
  flow("A --e@f--> B", "B ==e@f==> C", "C -.e@f.-> D", "D --e@f--- E", "E o--e@f--o F", "F e3@-- x@y --> G"),
  flow("A & B --> C & D", "E --> F --> G", "A --> C", "A --> C"),
  flow("subgraph one [Group one]", "  a1 --> a2", "end", "subgraph two", "  b1", "end", "subgraph Three words", "  subgraph Two more", "    deep", "  end", "end",
    "subgraph \"Quoted title\"", "  q", "end", "one --> two", "two --> b1"),
  flow("subgraph outer", "  direction TB", "  subgraph inner", "    y", "  end", "  subgraph More words here", "    z", "  end", "end"),
  ["---", "title: Front matter", "---", "%%{init: {'theme': 'base'}}%%", "%% a comment", "graph TD;", "  A-->B;", "  style A fill:#f9f;", "  classDef big font-size:20px;",
    "  class B big", "  linkStyle 0 stroke:red;", "  click A \"https://example.com/a;b\" \"Tip\"", "  C:::big --> A", "  accTitle: Title", "  accDescr: Words"].join("\n"),
  flow("A@{ shape: circle }", "B@{ shape: rect, label: \"Named\" } --> A", "B@{ shape: diam }", "C[Two", "  lines] --> D[\"`**bold** text`\"]", "node-1.a --> node_2"),
  "flowchart-elk\n  A[x] --> B[y]",
  "flowchart\n  é[accent] -->|🎉| ü",
];

/** Sources the lister gives no element for: not a flowchart, or not readable. */
const NONE: readonly string[] = [
  "sequenceDiagram\n  A->>B: Hello",
  "flowchart LR\n  A[never closed --> B",
  "flowchart LR\n  A --> --> B",
  "flowchart LR\n  subgraph open",
  "flowchart LR\n  subgraph\n    x\n  end",
];

/** The flowcharts of the visual fixtures, but those of the two fixtures whose diagrams are broken on purpose. */
function fixtureFlowcharts(): string[] {
  const folder = path.resolve(__dirname, "../../../test/visual/fixtures");
  const found = fs.readdirSync(folder)
    .filter((name) => name.endsWith(".md") && !/^(?:40|105)-/u.test(name))
    .flatMap((name) => [...fs.readFileSync(path.join(folder, name), "utf8").replace(/\r\n/gu, "\n")
      .matchAll(/^(`{3,})\{?mermaid\}?[^\n]*\n([\s\S]*?)\n\1/gmu)].map((match) => match[2]!.replace(/^(?::[\w-]+:.*\n)+\n?/u, "")));
  found.push(fs.readFileSync(path.join(folder, "diagram-files/flow.mmd"), "utf8").replace(/\r\n/gu, "\n"));
  return found.filter((source) => /^\s*(?:flowchart|graph)\b/mu.test(source));
}

const named = (elements: readonly FlowElement[]): string[] => elements.map(({ element, name }) => `${element} ${name}`).sort();

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S7
test("CR 696 C2: what the lister finds is what Mermaid draws, for the samples and the visual fixtures", async (t) => {
  const fixtures = fixtureFlowcharts();
  assert.ok(fixtures.length >= 8, `${fixtures.length} fixture flowcharts`);
  const samples = [...SAMPLES, ...fixtures];
  const markdown = samples.map((source) => `\`\`\`mermaid\n${source}\n\`\`\``).join("\n\n");
  const opened = await openPreviewPage(markdown, {}, "light", undefined, "mermaid");
  if (!opened) {
    assert.notEqual(process.env.STUDIO_REQUIRE_CHROMIUM, "1", "Chromium is required (STUDIO_REQUIRE_CHROMIUM=1) and cannot start");
    return t.skip("no Chromium can start here (run `just dev` to install it)");
  }
  t.after(opened.close);
  await opened.page.waitForFunction((count) => document.querySelectorAll(".myst-mermaid-diagram[data-render-state]").length === count, samples.length);
  const drawn = await opened.page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".myst-mermaid-diagram")].map((diagram) => {
    const address = diagram.querySelector("img")?.getAttribute("src");
    if (!address) return null;
    const svg = new DOMParser().parseFromString(decodeURIComponent(address.slice(address.indexOf(",") + 1)), "image/svg+xml");
    // A box is `<drawing>-flowchart-<name>-<order>`, a subgraph `<drawing>-<name>`, an arrow carries its name; `~~~` is not one.
    const drawing = svg.documentElement.id;
    const names = (selector: string, name: (element: Element) => string): string[] => [...svg.querySelectorAll(selector)].map(name);
    return [
      ...names("g.node", (node) => `box ${node.id.slice(`${drawing}-flowchart-`.length).replace(/-\d+$/u, "")}`),
      ...names("g.cluster", (cluster) => `subgraph ${cluster.id.slice(drawing.length + 1)}`),
      ...names("path[data-et='edge'][data-id]:not(.edge-thickness-invisible)", (path) => `arrow ${path.getAttribute("data-id")}`),
    ].sort();
  }));
  samples.forEach((source, index) => {
    const chart = readFlowchart(source);
    assert.ok(chart, source);
    assert.ok(drawn[index], `Mermaid draws ${source}`);
    assert.deepEqual(named(chart.elements), drawn[index], source);
  });
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S7
test("CR 696 C2: another diagram and a source that cannot be read give no element", () => {
  for (const source of NONE) assert.equal(readFlowchart(source), undefined, source);
});
