/**
 * Requirement tests of what Mermaid draws with the layout engine and the plugins Studio registers,
 * and of the diagram types under the page's policy, in headless Chromium with the real page bundle.
 * Skipped, with a message, when no Chromium can start here.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { ELK_SOURCES, MERMAID_12_LAYOUTS, SWIMLANE_SOURCE } from "../shared/mermaid12Layouts";
import { assertDrawnByPlugins, drawnImages, fence, layout, outlines, PLUGIN_DOCUMENT } from "../shared/mermaidPluginDrawings";
import { openPreviewPage } from "./chartPage";

// @tests_req SwRS-MDOKFSTUDIO-DIAG-001#S7
test("layout: elk, flowchart-elk, look: handDrawn and a $$ label are drawn by the ELK layouts and the two plugins", async (t) => {
  const opened = await openPreviewPage(PLUGIN_DOCUMENT, {}, "light", "cream", "mermaid");
  if (!opened) {
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return;
  }
  try {
    await assertDrawnByPlugins(opened.page);
  } finally {
    await opened.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-001#S7
test("a diagram Mermaid 12 laid out by ELK is still laid out by ELK, and a swimlane keeps its lanes", async (t) => {
  const types = Object.keys(MERMAID_12_LAYOUTS).filter((type) => MERMAID_12_LAYOUTS[type] === "elk");
  assert.deepEqual(Object.keys(ELK_SOURCES).sort(), types.sort(), "each of those types has its diagram");
  // Each type three times: with no layout of its own, with the one it should have, and with another.
  const cases = [
    ...types.map((type) => ({ type, source: ELK_SOURCES[type]!, wanted: "elk", other: "layered" })),
    { type: "swimlane", source: SWIMLANE_SOURCE, wanted: "swimlane", other: "elk" },
  ];
  const document = cases.flatMap(({ source, wanted, other }) => [source, [...layout(wanted), ...source], [...layout(other), ...source]])
    .map(fence).join("\n");
  const opened = await openPreviewPage(document, {}, "light", "cream", "mermaid");
  if (!opened) {
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return;
  }
  try {
    const drawings = (await drawnImages(opened.page, cases.length * 3)).map(outlines);
    cases.forEach(({ type, wanted, other }, index) => {
      const [plain, asked, contrary] = drawings.slice(index * 3, index * 3 + 3);
      assert.notDeepEqual(asked, contrary, `${type}: the diagram tells ${wanted} from ${other}`);
      assert.deepEqual(plain, asked, `${type}: with no layout of its own it is laid out by ${wanted}`);
    });
  } finally {
    await opened.close();
  }
});

/** One small diagram of each type the visual fixtures use, and of the other types laid out by ELK. */
const TYPES: ReadonlyArray<readonly [role: string, source: readonly string[]]> = [
  ["flowchart", ["flowchart TD", "  A --> B"]],
  ["flowchart", ["graph LR", "  A --> B"]],
  ["sequence", ["sequenceDiagram", "  Alice->>Bob: Hello"]],
  ["stateDiagram", ["stateDiagram-v2", "  [*] --> Ready"]],
  ["class", ["classDiagram", "  Animal <|-- Duck"]],
  ["er", ["erDiagram", "  CUSTOMER ||--o{ ORDER : places"]],
  ["requirement", ["requirementDiagram", "  requirement first {", "    id: 1", "    text: it runs", "  }"]],
  ["sankey", ["sankey-beta", "", "Solar,Grid,40", "Grid,Homes,50"]],
  ["treemap", ["treemap-beta", "\"Fruit\"", "    \"Apple\": 30"]],
];

// @tests_req SwRS-MDOKFSTUDIO-DIAG-001#S3
// @tests_req SwRS-MDOKFSTUDIO-TRUST-006#S2
test("a diagram of each type draws with no violation of the page's policy and no network request", async (t) => {
  const requests: string[] = [];
  const opened = await openPreviewPage(TYPES.map(([, source]) => fence(source)).join("\n"), {}, "light", "cream", "mermaid", {
    beforeLoad: async (page) => {
      page.on("request", (request) => {
        if (!/^(?:file|data|blob):/u.test(request.url())) requests.push(request.url());
      });
    },
  });
  if (!opened) {
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return;
  }
  try {
    const { page, problems } = opened;
    const images = await drawnImages(page, TYPES.length);
    images.forEach((svg, index) => {
      const role = TYPES[index]![0];
      assert.match(svg, new RegExp(`aria-roledescription="${role}`, "u"), `diagram ${index} is a ${role}`);
      // The picture is shown as an image: it carries no script, no HTML and no address of its own.
      assert.doesNotMatch(svg, /<script|<foreignObject|(?:href|src)="(?!#)|url\((?!["']?#)|@import/iu, `${role}: nothing but its own drawing`);
    });
    assert.deepEqual(await page.evaluate(() => (window as unknown as { __violations: string[] }).__violations), [], "no Content Security Policy violation");
    assert.deepEqual(problems, [], "no console error and no exception");
    assert.deepEqual(requests, [], "no network request");
  } finally {
    await opened.close();
  }
});
