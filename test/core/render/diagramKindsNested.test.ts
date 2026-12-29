/**
 * The four shipped kinds (Mermaid, PlantUML, `vega-lite`, `vega`) inside a block that is not part
 * of the document's tree: `{versionadded}`, `{deprecated}` and a raw `<details>` block (one block
 * or several). Each case is compared with what the base of this change (the common renderer with
 * only Excalidraw on it, where the three other kinds had their own code in the node normalizer)
 * wrote for the same text, written below as the expected output of the base:
 *
 * - a fence and a `{mermaid}` or `{uml}` body gave the old figure, and the common markup keeps it
 *   with the classes, the kind marker and the code language the kinds share;
 * - a `{vega-lite}` or `{vega}` body, and the chart file forms, stayed an unresolved directive
 *   ("Directive {vega-lite} is not available outside a full build.");
 * - a Mermaid file directive was shown as code, an image link of a file stayed an `img` of the file
 *   (a picture the page cannot draw), and PlantUML had its own file message.
 *
 * Now every form in these blocks has the common markup, or, for a file the block does not read, the
 * one message every kind shares.
 */
import * as assert from "node:assert/strict";
import * as path from "node:path";
import { test } from "node:test";

import { createNodeFileSystem } from "../../../src/node-services/nodeFileSystem";
import { renderPreviewDocument } from "../../../src/core/render/renderPipeline";
import { workspaceWith } from "./diagramKindFakes";

interface Kind {
  readonly id: string;
  readonly css: string;
  readonly label: string;
  readonly fence: string;
  readonly directive: string;
  readonly file: string;
  readonly text: string;
  /** The figure of a fence or a body as the base wrote it (no line attribute). */
  readonly baseFigure: string;
  /** What the base wrote in a `{deprecated}` block for `{directive} file`, and for `![alt](file)`. */
  readonly baseFile: string;
  readonly baseLink: string;
  /** What the base wrote for the body form: the figure, or the unresolved directive. */
  readonly baseBody: string;
  /** The message paragraph of the text the extension shows for a file it does not read. */
  readonly message: string;
}

const CHART = '{"data":{"values":[{"a":1}]},"mark":"bar"}';
const UNRESOLVED = (name: string, argument: string): string =>
  `<div class="myst-unresolved myst-directive"><p class="myst-directive-name">{${name}}${argument}</p>`;

const MERMAID_FIGURE = '<figure class="myst-mermaid-figure"><div class="myst-mermaid-diagram" aria-label="Mermaid diagram">graph TD; A-->B</div>'
  + '<details class="myst-mermaid-source"><summary>Diagram source</summary><pre><code>graph TD; A-->B</code></pre></details></figure>';
const PLANTUML_FIGURE = '<figure class="myst-plantuml-figure"><div class="myst-plantuml-diagram" aria-label="PlantUML diagram">@startuml\nA -> B\n@enduml</div>'
  + '<details class="myst-plantuml-source"><summary>Diagram source</summary><pre><code data-myst-auto-numbers="true">'
  + '<span class="myst-code-line" data-line-number="1">@startuml\n</span><span class="myst-code-line" data-line-number="2">A -&gt; B\n</span>'
  + '<span class="myst-code-line" data-line-number="3">@enduml\n</span></code></pre></details></figure>';
const chartFigure = (id: string): string => `<figure class="myst-vega-figure"><div class="myst-vega-diagram" aria-label="Chart diagram" data-myst-chart-kind="${id}">${CHART}</div>`
  + `<details class="myst-vega-source"><summary>Chart source</summary><pre><code>${CHART}</code></pre></details></figure>`;
const UNRESOLVED_CHART = (id: string, argument = ""): string => `${UNRESOLVED(id, argument)}${argument ? "" : `<pre>${CHART}</pre>`}</div>`;

const KINDS: readonly Kind[] = [
  {
    id: "mermaid", css: "mermaid", label: "Mermaid", fence: "mermaid", directive: "mermaid", file: "a.mmd", text: "graph TD; A-->B",
    baseFigure: MERMAID_FIGURE,
    baseBody: MERMAID_FIGURE,
    baseFile: '<pre><code data-myst-auto-numbers="true"><span class="myst-code-line" data-line-number="1">```{mermaid} a.mmd\n</span>'
      + '<span class="myst-code-line" data-line-number="2">```\n</span></code></pre>',
    baseLink: '<img src="a.mmd" alt="alt">',
    message: '<p class="myst-diagram-file-message">Mermaid file a.mmd could not be read.</p>',
  },
  {
    id: "plantuml", css: "plantuml", label: "PlantUML", fence: "plantuml", directive: "uml", file: "a.puml", text: "@startuml\nA -> B\n@enduml",
    baseFigure: PLANTUML_FIGURE,
    baseBody: PLANTUML_FIGURE,
    baseFile: '<div class="myst-plantuml-file-error"><p class="myst-plantuml-error">PlantUML file a.puml could not be read.</p></div>',
    baseLink: '<img src="a.puml" alt="alt">',
    message: '<p class="myst-diagram-file-message myst-plantuml-error">PlantUML file a.puml could not be read.</p>',
  },
  {
    id: "vega-lite", css: "vega", label: "Chart", fence: "vega-lite", directive: "vega-lite", file: "c.vl.json", text: CHART,
    baseFigure: chartFigure("vega-lite"),
    baseBody: UNRESOLVED_CHART("vega-lite"),
    baseFile: `${UNRESOLVED("vega-lite", " c.vl.json")}</div>`,
    baseLink: '<img src="c.vl.json" alt="alt">',
    message: '<p class="myst-diagram-file-message">Chart file c.vl.json could not be read.</p>',
  },
  {
    id: "vega", css: "vega", label: "Chart", fence: "vega", directive: "vega", file: "c.vg.json", text: CHART,
    baseFigure: chartFigure("vega"),
    baseBody: UNRESOLVED_CHART("vega"),
    baseFile: `${UNRESOLVED("vega", " c.vg.json")}</div>`,
    baseLink: '<img src="c.vg.json" alt="alt">',
    message: '<p class="myst-diagram-file-message">Chart file c.vg.json could not be read.</p>',
  },
];

interface Container {
  readonly name: string;
  readonly wrap: (inner: string) => string;
  /** The markup the block holds, without the block's own tags. */
  readonly inner: (html: string) => string;
}

const stripLines = (html: string): string => html.replace(/ data-(?:end-)?line="\d+"/gu, "");
const aside = (name: string) => (html: string): string => {
  const match = /<aside class="admonition [a-z]+"><p class="admonition-title">[^<]*<\/p>([\s\S]*)<\/aside>/u.exec(stripLines(html));
  assert.ok(match, `a ${name} admonition in ${html}`);
  return match[1]!;
};
const details = (html: string): string => {
  const match = /<details><summary>More<\/summary>([\s\S]*)<\/details><div hidden data-okf-blank-runs=""><\/div>/u.exec(stripLines(html));
  assert.ok(match, `a raw details block in ${html}`);
  return match[1]!;
};

const CONTAINERS: readonly Container[] = [
  { name: "{versionadded}", wrap: (inner) => `\`\`\`\`{versionadded} 1.0\n${inner}\n\`\`\`\`\n`, inner: aside("versionadded") },
  { name: "{deprecated}", wrap: (inner) => `\`\`\`\`{deprecated} 2.0\n${inner}\n\`\`\`\`\n`, inner: aside("deprecated") },
  // One HTML block: the text between the tags is parsed on its own, and a file is not read there.
  { name: "a one-block raw details", wrap: (inner) => `<details>\n<summary>More</summary>\n${inner}\n</details>\n`, inner: details },
];

const fence = (kind: Kind): string => `\`\`\`${kind.fence}\n${kind.text}\n\`\`\``;
const body = (kind: Kind): string => `\`\`\`{${kind.directive}}\n${kind.text}\n\`\`\``;
const file = (kind: Kind): string => `\`\`\`{${kind.directive}} ${kind.file}\n\`\`\``;
const link = (kind: Kind): string => `![alt](${kind.file})`;

async function render(text: string) {
  const workspace = workspaceWith(Object.fromEntries(KINDS.map((kind) => [kind.file, kind.text])));
  const result = await renderPreviewDocument({
    files: createNodeFileSystem(),
    document: { uri: { scheme: "file", fsPath: path.join(workspace.docs, "page.md") }, languageId: "markdown", version: 1, getText: () => text },
    workspaceRoot: workspace.workspaceRoot,
    requestId: 1,
    isWorkspaceTrusted: () => true,
    allowUntrusted: true,
    plantUmlEngine: "builtin",
  });
  return { html: result.html, diagnostics: result.diagnostics.map((diagnostic) => diagnostic.message) };
}

/**
 * What the common markup makes of the figure the base wrote: the figure, the diagram and the
 * source panel take the classes every kind shares, the diagram its kind marker, and the source
 * its code language.
 */
function commonFigure(kind: Kind, base: string): string {
  return base
    .replace(`<figure class="myst-${kind.css}-figure">`, `<figure class="myst-diagram-figure myst-${kind.css}-figure">`)
    .replace(`<div class="myst-${kind.css}-diagram" aria-label=`, `<div class="myst-diagram myst-${kind.css}-diagram" data-diagram-kind="${kind.id}" aria-label=`)
    .replace(`<details class="myst-${kind.css}-source">`, `<details class="myst-diagram-source myst-${kind.css}-source">`)
    .replace("<code>", '<code class="language-text">')
    .replace("<code data-", '<code class="language-text" data-');
}

const FILE_ERROR = (kind: Kind): string =>
  `<div class="myst-diagram-file-error myst-${kind.css}-file-error" data-diagram-refused="true">${kind.message}</div>`;

for (const container of CONTAINERS) {
  // @tests_req SwRS-MDOKFSTUDIO-DIAG-042#S2
  test(`a fence of each kind in ${container.name} is the base's figure with the common markup`, async () => {
    for (const kind of KINDS) {
      const { html, diagnostics } = await render(container.wrap(fence(kind)));
      assert.equal(container.inner(html), commonFigure(kind, kind.baseFigure), `${kind.id} fence`);
      assert.deepEqual(diagnostics, [], `${kind.id} fence: no diagnostic`);
    }
  });

  // @tests_req SwRS-MDOKFSTUDIO-DIAG-042#S2
  test(`a directive body of each kind in ${container.name} has the common markup; the chart kinds are no longer unresolved`, async () => {
    for (const kind of KINDS) {
      const { html, diagnostics } = await render(container.wrap(body(kind)));
      const inner = container.inner(html);
      assert.equal(inner, commonFigure(kind, kind.baseFigure), `${kind.id} body`);
      assert.deepEqual(diagnostics, [], `${kind.id} body: no diagnostic`);
      assert.doesNotMatch(inner, /myst-unresolved/u);
      // The base wrote an unresolved directive for the charts: the real output is no longer that.
      if (kind.css === "vega") assert.notEqual(inner, kind.baseBody, `${kind.id} body: no longer the unresolved directive`);
    }
  });

  // @tests_req SwRS-MDOKFSTUDIO-DIAG-035#S1
  test(`a file directive and an image link of each kind in ${container.name} say the file could not be read, as one box for every kind`, async () => {
    for (const kind of KINDS) {
      const read = `${kind.label} file ${kind.file} could not be read.`;
      for (const [form, make, base] of [["directive", file, kind.baseFile], ["image link", link, kind.baseLink]] as const) {
        const { html, diagnostics } = await render(container.wrap(make(kind)));
        const inner = container.inner(html);
        assert.equal(inner, FILE_ERROR(kind), `${kind.id} ${form}`);
        assert.deepEqual(diagnostics, [read], `${kind.id} ${form}: one diagnostic`);
        assert.notEqual(inner, base, `${kind.id} ${form}: no longer what the base wrote`);
        assert.doesNotMatch(inner, /<img|<figure|myst-unresolved|<pre/u);
      }
    }
  });
}

// A raw `<details>` of several blocks is part of the tree: its file is read, and drawn as everywhere else.
// @tests_req SwRS-MDOKFSTUDIO-DIAG-033#S1
test("a file directive and an image link of each kind in a raw details of several blocks are read and drawn", async () => {
  for (const kind of KINDS) {
    for (const make of [file, link]) {
      const { html, diagnostics } = await render(`<details>
<summary>More</summary>

${make(kind)}

</details>
`);
      assert.deepEqual(diagnostics, [], `${kind.id}: the file is read`);
      assert.match(html, new RegExp(`<figure class="myst-diagram-figure myst-${kind.css}-figure"[^>]*><a class="myst-diagram-file"[^>]*><div class="myst-diagram myst-${kind.css}-diagram" data-diagram-kind="${kind.id}"`, "u"), `${kind.id} figure in ${html}`);
      assert.doesNotMatch(html, /could not be read|<img src=|myst-unresolved/u);
    }
  }
});
