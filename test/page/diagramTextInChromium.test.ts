/**
 * A label the preview writes on a box or an arrow (CR 753), drawn by the locked Mermaid in Chromium:
 * what was typed is what is drawn, and a participant labelled by a new line keeps its place. Skipped,
 * with a message, when no Chromium starts (`STUDIO_REQUIRE_CHROMIUM=1` makes that a failure).
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { diagramTargetOf } from "../../src/core/comments/diagramTarget";
import { planDiagramText } from "../../src/core/comments/diagramTextEdit";
import { readDiagram } from "../../src/core/comments/readDiagram";
import { applyTextEdits } from "../../src/core/edits/textEdit";
import { openPreviewPage } from "./chartPage";
import { TIMEOUT_MS } from "./chromiumPage";

const lines = (...all: string[]): string => all.join("\n");
const fenced = (source: string): string => `\`\`\`mermaid\n${source}\n\`\`\``;

/** A diagram, the element to label (its kind and `data-id`) and the text typed. */
interface Case {
  diagram: string;
  element: "box" | "arrow";
  name: string;
  text: string;
  /** What is drawn, where Mermaid adds to the text: a generic type. */
  drawn?: string;
}

/** What the grammars of Mermaid give a meaning to. */
const HARD = ["a \"b\"", "a ] b [", "a | b", "a; b", "a # b", "a #x; b", "a: b :: c:", "end", "x --> y", "<b>&amp;</b>", "a\\nb",
  "100%% {yes}", "wrap: it", "`tick`", "a~T~", "o'clock (1)", "one<br/>two", "é 🎉",
  // What reads as Markdown or as a formula.
  "**bold** x", "_it_ y", "(__u__)", "x*y*z", "snake_case", "- item", "* item<br/>- b", "a<br/>---", "- [ ] task", "[link](url)",
  "\"`md`\"", "\"`one<br/>two`\"", "\"`**md**` x\"",
  "a\\*b\\*", "$$x^2$$", "a $$ b $$", "~~~"];

const POSITIONS: ReadonlyArray<readonly [diagram: string, element: "box" | "arrow", name: string]> = [
  ["flowchart TD\n  A[Old] --> B", "box", "A"],
  ["flowchart TD\n  A --> B", "box", "A"],
  ["flowchart TD\n  A -->|go| B", "arrow", "L_A_B_0"],
  ["flowchart TD\n  A -- go --> B", "arrow", "L_A_B_0"],
  ["flowchart TD\n  A@{ label: \"Old\" }", "box", "A"],
  ["sequenceDiagram\n  participant A as Old\n  A->>A: hi", "box", "A"],
  ["sequenceDiagram\n  participant A@{ \"type\": \"database\", \"alias\": \"Old\" }\n  A->>A: hi", "box", "A"],
  ["sequenceDiagram\n  A->>B: hi", "arrow", "m:A>B"],
  ["classDiagram\n  class A[\"Old\"]", "box", "A"],
  ["classDiagram\n  A --> B : uses", "arrow", "id_A_B_1"],
  ["stateDiagram-v2\n  s : Old", "box", "s"],
  ["stateDiagram-v2\n  state \"Old\" as s", "box", "s"],
  ["stateDiagram-v2\n  s --> t : go", "arrow", "edge0"],
  ["erDiagram\n  p[\"Old\"]", "box", "p"],
  ["erDiagram\n  A ||--o{ B : has", "arrow", "id_A_B_0"],
];

/** A label written as a Markdown string stays Markdown, but for a formula. */
const MARKDOWN_STRING: Case = { diagram: "flowchart TD\n  A[\"`Old`\"] --> B", element: "box", name: "A", text: "a $$ b $$" };

/** The diagrams whose box takes its label by its id, which Mermaid must keep in the same order. */
const ADDED: readonly Case[] = [
  { diagram: lines("sequenceDiagram", "  B->>A: x", "  A->>C: y"), element: "box", name: "A", text: "Added Ann" },
  { diagram: lines("sequenceDiagram", "  A->>B: x", "  B-->>C: y", "  participant D"), element: "box", name: "B", text: "Added Bea" },
  { diagram: lines("sequenceDiagram", "  alt ok", "    A->>B: x", "  end", "  B->>A: y"), element: "box", name: "A", text: "Added Al" },
  // Mermaid creates no participant at `activate`, `deactivate` or `destroy`: it does at the others.
  { diagram: lines("sequenceDiagram", "  activate B", "  A->>B: x", "  B-->>A: y", "  deactivate B"), element: "box", name: "B", text: "Added active" },
  { diagram: lines("sequenceDiagram", "  rect rgb(200, 200, 200)", "    activate B", "  end", "  A->>B: x", "  deactivate B"),
    element: "box", name: "B", text: "Added in rect" },
  { diagram: lines("sequenceDiagram", "  A->>B: x", "  activate C", "  B->>D: y", "  D->>C: z", "  deactivate C"),
    element: "box", name: "C", text: "Added later" },
  { diagram: lines("sequenceDiagram", "  A->>B: x", "  destroy C", "  D->>C: y"), element: "box", name: "C", text: "Added destroyed" },
  { diagram: lines("sequenceDiagram", "  B->>A: x", "  activate C", "  deactivate C"), element: "box", name: "A", text: "Added beside" },
  { diagram: lines("sequenceDiagram", "  note over B: x", "  A->>B: y"), element: "box", name: "B", text: "Added in a note" },
  ...["link B: Docs @ https://a.example", "links B: {\"Docs\": \"https://a.example\"}", "properties B: {\"a\": \"b\"}", "details B: more"]
    .map((menu): Case => ({ diagram: lines("sequenceDiagram", `  ${menu}`, "  A->>B: x"), element: "box", name: "B", text: "Added menu" })),
  { diagram: lines("classDiagram", "  A --> B", "  A --> C"), element: "box", name: "B", text: "Added B" },
  { diagram: lines("classDiagram", "  A : +int x", "  class B~T~"), element: "box", name: "B", text: "Added generic", drawn: "Added generic<T>" },
  { diagram: lines("stateDiagram-v2", "  s --> t", "  t --> u"), element: "box", name: "t", text: "Added state" },
  { diagram: lines("stateDiagram-v2", "  state P {", "    s --> t", "  }"), element: "box", name: "t", text: "Added inner" },
  { diagram: lines("stateDiagram-v2", "  [*] --> s", "  note right of s", "    text", "  end note"), element: "box", name: "s", text: "Added noted" },
  { diagram: lines("erDiagram", "  A ||--o{ B : has", "  A ||--o{ C : has"), element: "box", name: "B", text: "Added entity" },
  { diagram: lines("flowchart TD", "  A@{", "    shape: rect", "  }", "  A --> B"), element: "box", name: "A", text: "Added node" },
  { diagram: lines("flowchart TD", "  A@{ shape: rect } --> B:::x", "  classDef x fill:#f00"), element: "box", name: "B", text: "Added styled" },
];

async function written({ diagram, element, name, text }: Case): Promise<string> {
  const source = fenced(diagram);
  const found = readDiagram(diagram)!.elements.find((one) => one.element === element && one.name === name);
  assert.ok(found, `${diagram}: ${name}`);
  const plan = await planDiagramText(source, { line: 1, endLine: source.split("\n").length, target: diagramTargetOf(found, 1), text });
  assert.ok("edits" in plan, `${diagram}: ${text}: ${"refused" in plan ? plan.refused : ""}`);
  return applyTextEdits(source, plan.edits).slice("```mermaid\n".length, -"\n```".length);
}

const squeezed = (text: string): string => text.replace(/\s/gu, "");

// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S5
// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S6
test("CR 753 C2 C13: Mermaid draws the typed text, and keeps the order of the boxes", { timeout: 16 * TIMEOUT_MS }, async (t) => {
  const cases: Case[] = [...POSITIONS.flatMap(([diagram, element, name]) => HARD.map((text) => ({ diagram, element, name, text }))), ...ADDED, MARKDOWN_STRING];
  const sources = await Promise.all(cases.map(written));
  const opened = await openPreviewPage(sources.map(fenced).join("\n\n"), {}, "light", undefined, "mermaid");
  if (!opened) {
    assert.notEqual(process.env.STUDIO_REQUIRE_CHROMIUM, "1", "Chromium is required (STUDIO_REQUIRE_CHROMIUM=1) and cannot start");
    return t.skip("no Chromium can start here (run `just dev` to install it)");
  }
  t.after(opened.close);
  await opened.page.waitForFunction((count) => document.querySelectorAll(".myst-mermaid-diagram[data-render-state]").length === count,
    sources.length, { timeout: 12 * TIMEOUT_MS });
  const drawn = await opened.page.evaluate((wanted) => [...document.querySelectorAll<HTMLElement>(".myst-mermaid-diagram")].map((diagram, index) => {
    const address = diagram.querySelector("img")?.getAttribute("src");
    if (!address) return null;
    const svg = new DOMParser().parseFromString(decodeURIComponent(address.slice(address.indexOf(",") + 1)), "image/svg+xml");
    const { element, name } = wanted[index]!;
    const id = `[data-id="${name}"]`;
    const selector = element === "box" ? `g.node${id}, g.participant > g.actor-top${id}` : `g.edgeLabel${id}, g.message${id} > text`;
    const read = (node: Element): string => {
      const copy = node.cloneNode(true) as Element;
      for (const other of Array.from(copy.querySelectorAll("style, title"))) other.remove();
      return copy.textContent ?? "";
    };
    const boxes = [...svg.querySelectorAll("g.participant > g.actor-top[data-id]")]
      .map((actor) => ({ id: actor.getAttribute("data-id")!, x: Number(actor.querySelector("rect, text")?.getAttribute("x")) }))
      .sort((left, right) => left.x - right.x).map((actor) => actor.id);
    return { text: [...svg.querySelectorAll(selector)].map(read).join(""), order: boxes };
  }), cases.map(({ element, name }) => ({ element, name })));
  // A `<br/>` is a line break: the drawing holds its two lines, and not the tag. White space between
  // the pieces of a drawn text is not in its `textContent`.
  const wrong = cases.flatMap(({ text, drawn: shown = text }, index) => drawn[index] && squeezed(drawn[index]!.text) === squeezed(shown.replace(/<br\/>/gu, ""))
    ? []
    : [`${sources[index]!.replace(/\n/gu, " / ")} => ${JSON.stringify(drawn[index]?.text ?? null)} for ${text}`]);
  assert.deepEqual(wrong, []);
  cases.forEach(({ diagram }, index) => {
    if (!diagram.startsWith("sequenceDiagram")) return;
    // The order Mermaid draws once the label is written is the one listed before.
    const listed = readDiagram(diagram)!.drawn.filter(({ element }) => element === "box").map(({ name }) => name);
    assert.deepEqual(drawn[index]!.order, listed, sources[index]);
  });
});
