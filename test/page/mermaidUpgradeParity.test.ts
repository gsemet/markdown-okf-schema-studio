/**
 * Requirement tests of what Mermaid 13 draws differently from Mermaid 12 (CR-717): the sizes and
 * fit of the texts of a sequence diagram and of its formatted notes, the contrast of the task labels of a Gantt chart, the
 * nodes of a mindmap, and the optional circle and relationship labels of an entity diagram. Each
 * reads the drawn picture, opened as a document in headless Chromium. One preview page per theme
 * draws every diagram, once for all the tests. Skipped, with a message, when no Chromium can start
 * here.
 */
import * as assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import type { Page } from "playwright-core";

import { openPreviewPage } from "./chartPage";

interface Preview {
  readonly name: string;
  /** The theme of `THEMES` whose variables the host gives. */
  readonly themeId: "light" | "dark";
  /** The preview theme mode, when the preview does not follow the host. */
  readonly mode?: "cream";
  /** The host's variables that differ from those of `themeId`. */
  readonly variables?: Readonly<Record<string, string>>;
}

const LIGHT: Preview = { name: "light", themeId: "light" };
const DARK: Preview = { name: "dark", themeId: "dark" };
const PREVIEWS: readonly Preview[] = [
  LIGHT,
  DARK,
  // The code background of VS Code's Dark Modern, lighter than the one of the dark preview above.
  { name: "dark, lighter boxes", themeId: "dark", variables: { "--vscode-textCodeBlock-background": "#2b2b2b" } },
  { name: "cream", themeId: "light", mode: "cream" },
  { name: "high contrast", themeId: "dark", variables: { "--vscode-editor-background": "#000000", "--vscode-editor-foreground": "#ffffff" } },
];

const SEQUENCE = [
  "sequenceDiagram",
  "  title Every kind of text",
  "  box Services",
  "  participant A as The extremely long name of the authoring client application",
  "  participant B as Host",
  "  end",
  "  autonumber",
  "  A->>B: A message with a rather long label that goes well past the gap between the two actors",
  "  B->>B: validate the whole document again",
  "  Note right of B: A note to the right of the host that is long",
  "  Note left of A: A note to the left of the author",
  "  Note over B: A note over one actor only, long enough to need room",
  "  Note over A,B: A very long note over two actors that says the reading position is kept across every single update of the page",
  "  loop every time the writer saves the document by hand",
  "    A->>B: save",
  "  end",
  "  alt the workspace is trusted by the user",
  "    A->>B: trust",
  "  else it is not",
  "    B-->>A: refused",
  "  end",
].join("\n");
const SHORT_SEQUENCE = [
  "sequenceDiagram",
  "  actor Author",
  "  participant Preview",
  "  participant Host",
  "  Author->>Preview: Type a paragraph",
  "  loop every save",
  "    Host->>Host: validate",
  "  end",
  "  Note over Author,Preview: The reading position is kept",
].join("\n");
const withInit = (config: object, source: string): string => `%%{init: ${JSON.stringify(config)}}%%\n${source}`;

/** A sequence diagram of two actors with `notes`, each over both, where Mermaid gives a note a fixed width. */
const notesOverBoth = (...notes: string[]): string => [
  "sequenceDiagram",
  "  participant A",
  "  participant B",
  "  A->>B: hi",
  ...notes.map((note) => `  Note over A,B: ${note}`),
].join("\n");
const LONG_NOTE = "A very long note over two actors that says the reading position is kept across every single update of the page";
/** Notes whose lines are several runs, or are drawn in a font other than the default one. */
const FORMATTED_NOTES = [
  notesOverBoth(
    "A very <b>long note over two actors</b> that says the <i>reading position is kept</i> across every single update of the page",
    "short<br><b>A bold second line that is far longer than the room of the two actors</b><br/><i>and</i> an <b><i>end</i></b>",
    "short<br>A plain second line that is far longer than the room Mermaid gives a note over two actors",
    "a <u>underlined</u> x<sup>2</sup> <b>bold <i>both</i></b> and a formula after a text that is long $$x^2$$",
  ),
  withInit({ sequence: { noteFontWeight: "bold" } }, notesOverBoth(LONG_NOTE)),
  withInit({ sequence: { noteFontFamily: "Courier New", noteFontSize: 20 } }, notesOverBoth(LONG_NOTE)),
  withInit({ sequence: { noteAlign: "left", noteFontWeight: "bold" } }, notesOverBoth(`short<br>${LONG_NOTE}`)),
];

interface SequenceText {
  readonly kind: string;
  readonly text: string;
  readonly size: string;
  /** False when the text reaches out of its box, or of the picture when it has none. */
  readonly inside: boolean;
}

const readSequence = (picture: Page): Promise<SequenceText[]> => picture.evaluate(() => {
  const whole = document.querySelector("svg")!.getBoundingClientRect();
  return [...document.querySelectorAll("text")].filter((text) => text.textContent?.trim()).map((text) => {
    const kind = text.getAttribute("class")?.split(" ")[0] ?? "";
    const parent = text.parentElement!;
    // What each kind of text is drawn in. A frame's titles are held by the lines of its frame.
    const boxes: Element[] = kind === "noteText" ? [...parent.querySelectorAll(":scope > rect.note")]
      : kind === "actor" ? [...parent.querySelectorAll(":scope > rect.actor")]
        : kind === "labelText" ? [...parent.querySelectorAll(":scope > .labelBox")]
          : kind === "loopText" || kind === "sectionTitle" ? [...(text.closest("g.fragment")?.querySelectorAll("line.loopLine") ?? [])]
            : kind === "text" ? [...parent.querySelectorAll(":scope > rect")]
              : [];
    const bounds = boxes.map((box) => box.getBoundingClientRect());
    const left = bounds.length ? Math.min(...bounds.map((box) => box.left)) : whole.left;
    const right = bounds.length ? Math.max(...bounds.map((box) => box.right)) : whole.right;
    const own = text.getBoundingClientRect();
    return {
      kind,
      text: text.textContent!.trim(),
      size: getComputedStyle(text.querySelector("tspan") ?? text).fontSize,
      inside: own.left >= left - 1 && own.right <= right + 1 && own.left >= whole.left - 1 && own.right <= whole.right + 1,
    };
  });
});

/** For each note, whether all it holds is inside its box, and the box inside the picture. */
const readNotes = (picture: Page): Promise<Array<{ text: string; inside: boolean }>> => picture.evaluate(() => {
  const whole = document.querySelector("svg")!.getBoundingClientRect();
  return [...document.querySelectorAll("rect.note")].map((rect) => {
    const box = rect.getBoundingClientRect();
    const held = rect.parentElement!.getBoundingClientRect();
    return {
      text: rect.parentElement!.textContent!.trim(),
      inside: held.left >= box.left - 1 && held.right <= box.right + 1 && box.left >= whole.left - 1 && box.right <= whole.right + 1,
    };
  });
});

/** The size of every text but the title and the message numbers, and the size of the title. */
const SIZES = [
  { name: "the default size", config: undefined, size: "16px", title: "20px" },
  { name: "a theme size of 28px", config: { themeVariables: { fontSize: "28px" } }, size: "16px", title: "28px" },
  { name: "a top-level size of 28", config: { fontSize: 28 }, size: "28px", title: "20px" },
] as const;

const GANTT = [
  "gantt",
  "  title Release plan",
  "  dateFormat YYYY-MM-DD",
  "  section Build",
  "  Plain work            :p1, 2026-12-01, 6d",
  "  Done work             :done, d1, 2026-12-01, 6d",
  "  Active work           :active, a1, 2026-12-01, 6d",
  "  Critical work         :crit, c1, 2026-12-01, 6d",
  "  Done critical work    :done, crit, dc1, 2026-12-01, 6d",
  "  Active critical work  :active, crit, ac1, 2026-12-01, 6d",
  "  section Ship",
  "  Publish               :milestone, m1, 2026-12-12, 0d",
].join("\n");

const readGantt = (picture: Page): Promise<Array<{ text: string; ratio: number; paint: string }>> => picture.evaluate(() => {
  // A computed colour, painted on a pixel: any syntax the browser computes, as red, green, blue, alpha.
  const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  const channels = (colour: string): number[] => {
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = colour;
    context.fillRect(0, 0, 1, 1);
    return [...context.getImageData(0, 0, 1, 1).data];
  };
  const luminance = (colour: number[]): number => {
    const [red, green, blue] = colour.slice(0, 3).map((channel) => {
      const unit = channel / 255;
      return unit <= 0.03928 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const bars = [...document.querySelectorAll("rect.task")].map((bar) => ({ box: bar.getBoundingClientRect(), fill: getComputedStyle(bar).fill }));
  return [...document.querySelectorAll("text")].filter((text) => /taskText/u.test(text.getAttribute("class") ?? "")).map((text) => {
    const own = text.getBoundingClientRect();
    const middle = { x: own.left + own.width / 2, y: own.top + own.height / 2 };
    const bar = bars.find(({ box }) => middle.x > box.left && middle.x < box.right && middle.y > box.top && middle.y < box.bottom);
    const fill = getComputedStyle(text).fill;
    // A label beside its bar is on the page's background, which the picture leaves transparent.
    const behind = bar?.fill ?? getComputedStyle(document.body).backgroundColor;
    const [light, dark] = [luminance(channels(fill)), luminance(channels(behind))].sort((a, b) => b - a) as [number, number];
    return { text: text.textContent!.trim(), ratio: (light + 0.05) / (dark + 0.05), paint: bar ? `${fill} on ${behind}` : "beside its bar" };
  });
});

const MINDMAP = ["mindmap", "  root((Studio))", "    Preview", "      Diagrams", "      Math", "    Editing", "      Tables", "    Comments"].join("\n");

const ENTITIES = [
  "erDiagram",
  "  AUTHOR |o--o{ DOCUMENT : writes",
  "  DOCUMENT ||--o{ THREAD : holds",
].join("\n");
const LARGE = { themeVariables: { fontSize: "28px" } };
const HAND_DRAWN = { look: "handDrawn" };
/** The entity diagram as drawn: plain and hand-drawn, each at the default and at a theme size of 28px. */
const ENTITY_SOURCES = [
  ENTITIES,
  withInit(LARGE, ENTITIES),
  withInit(HAND_DRAWN, ENTITIES),
  withInit({ ...HAND_DRAWN, ...LARGE }, ENTITIES),
];

const readMindmap = (picture: Page): Promise<{ nodes: number; rules: Array<string | null> }> => picture.evaluate(() => ({
  nodes: document.querySelectorAll(".node-bkg").length,
  rules: [...document.querySelectorAll("line")].filter((line) => {
    const style = getComputedStyle(line);
    return style.stroke !== "none" && Number.parseFloat(style.strokeWidth) > 0;
  }).map((line) => line.getAttribute("class")),
}));

interface Entities {
  readonly circles: readonly string[];
  readonly boxes: readonly string[];
  readonly labels: ReadonlyArray<{ text: string; size: number; inside: boolean }>;
}

const readEntities = (picture: Page): Promise<Entities> => picture.evaluate(() => ({
  circles: [...document.querySelectorAll("circle")].map((circle) => getComputedStyle(circle).fill),
  boxes: [...document.querySelectorAll("g.node")].map((node) => getComputedStyle(node.querySelector("rect, path")!).fill),
  labels: [...document.querySelectorAll<SVGTextElement>("g.edgeLabel text")].map((text) => {
    const own = text.getBoundingClientRect();
    // A hand-drawn box is a group of paths.
    const box = text.parentElement!.querySelector("rect, g")!.getBoundingClientRect();
    return {
      text: text.textContent!.trim(),
      // The size the text is seen at: its own, times what the transforms around it scale it by.
      size: Math.round(Number.parseFloat(getComputedStyle(text).fontSize) * text.getScreenCTM()!.a * 10) / 10,
      inside: own.left >= box.left && own.right <= box.right,
    };
  }),
}));

interface Drawn {
  /** The texts of the long and of the short sequence diagram, for each variant of `SIZES` drawn. */
  readonly sequences: ReadonlyArray<{ readonly long: SequenceText[]; readonly short: SequenceText[] }>;
  readonly gantt: Awaited<ReturnType<typeof readGantt>>;
  readonly mindmap: Awaited<ReturnType<typeof readMindmap>>;
  /** The drawings of `ENTITY_SOURCES`. */
  readonly entities: readonly Entities[];
  /** The notes of `FORMATTED_NOTES`, drawn by the light preview only. */
  readonly notes: Awaited<ReturnType<typeof readNotes>>;
}

/** The variants of `SIZES` a preview draws: the sizes do not depend on the theme, so one draws all. */
const variantsOf = (preview: Preview): ReadonlyArray<(typeof SIZES)[number]> => preview === LIGHT ? SIZES : SIZES.slice(0, 1);

/** Draws every diagram in one preview page, then reads each picture, opened on its own. */
async function draw(preview: Preview): Promise<Drawn | undefined> {
  const sequences = variantsOf(preview).flatMap(({ config }) => [SEQUENCE, SHORT_SEQUENCE].map((source) => config ? withInit(config, source) : source));
  const formatted = preview === LIGHT ? FORMATTED_NOTES : [];
  const sources = [...sequences, GANTT, MINDMAP, ...ENTITY_SOURCES, ...formatted];
  const markdown = ["# T", "", ...sources.flatMap((source) => ["```mermaid", source, "```", ""])].join("\n");
  const opened = await openPreviewPage(markdown, {}, preview.themeId, preview.mode, "mermaid", {
    ...(preview.variables ? { variables: preview.variables } : {}),
  });
  if (!opened) return undefined;
  try {
    const { page } = opened;
    await page.waitForFunction((count) => {
      const diagrams = [...document.querySelectorAll<HTMLElement>(".myst-mermaid-diagram")];
      return diagrams.length === count && diagrams.every((diagram) => diagram.dataset.renderState !== undefined);
    }, sources.length, { timeout: 60_000 });
    const drawn = await page.$$eval("img.myst-mermaid-image", (images) => images.map((image) => image.getAttribute("src") ?? ""));
    assert.equal(drawn.length, sources.length, `${preview.name}: every diagram is shown as a picture`);
    const own = await opened.browser.newPage({ viewport: { width: 1800, height: 1400 } });
    const read = async <T>(at: number, reader: (picture: Page) => Promise<T>): Promise<T> => {
      await own.setContent(`<body style="margin:0">${decodeURIComponent(drawn[at]!.slice(drawn[at]!.indexOf(",") + 1))}`);
      return reader(own);
    };
    const texts: Array<{ long: SequenceText[]; short: SequenceText[] }> = [];
    for (let at = 0; at < sequences.length; at += 2) texts.push({ long: await read(at, readSequence), short: await read(at + 1, readSequence) });
    const after = sequences.length;
    const gantt = await read(after, readGantt);
    const mindmap = await read(after + 1, readMindmap);
    const entities: Entities[] = [];
    for (let at = 0; at < ENTITY_SOURCES.length; at += 1) entities.push(await read(after + 2 + at, readEntities));
    const notes: Drawn["notes"] = [];
    for (let at = sources.length - formatted.length; at < sources.length; at += 1) notes.push(...await read(at, readNotes));
    return { sequences: texts, gantt, mindmap, entities, notes };
  } finally {
    await opened.close();
  }
}

const drawings = new Map<string, Promise<Drawn | undefined>>();

/** The drawings of `preview`, drawn at the first call; undefined, the test skipped, with no Chromium. */
async function drawingsOf(t: TestContext, preview: Preview): Promise<Drawn | undefined> {
  const drawn = drawings.get(preview.name) ?? draw(preview);
  drawings.set(preview.name, drawn);
  const result = await drawn;
  if (!result) t.skip("no Chromium can start here (run `just dev` to install it)");
  return result;
}

// @tests_req SwRS-MDOKFSTUDIO-DIAG-045#S3
test("every text of a sequence diagram has its former size and fits its box", async (t) => {
  for (const preview of PREVIEWS) {
    const drawn = await drawingsOf(t, preview);
    if (!drawn) return;
    for (const [index, variant] of variantsOf(preview).entries()) {
      const { long, short }: Drawn["sequences"][number] = drawn.sequences[index]!;
      const where = `${preview.name}, ${variant.name}`;
      const kinds: string[] = [...new Set(long.map((text) => text.kind))].sort();
      assert.deepEqual(kinds, ["actor", "labelText", "loopText", "messageText", "noteText", "sectionTitle", "sequenceNumber", "sequenceTitle", "text"], `${where}: every kind of text was found`);
      assert.equal(long.filter((text) => text.kind === "noteText").length, 4, `${where}: the four notes were found`);
      assert.equal(short.filter((text) => text.kind === "noteText").length, 1, `${where}: the note of the short diagram was found`);
      const all: SequenceText[] = [...long, ...short];
      assert.deepEqual(all.filter((text) => !text.inside), [], `${where}: every text fits`);
      const sized = all.filter((text) => text.kind !== "sequenceTitle" && text.kind !== "sequenceNumber");
      assert.deepEqual(sized.filter((text) => text.size !== variant.size), [], `${where}: texts at ${variant.size}`);
      assert.deepEqual(long.filter((text) => text.kind === "sequenceTitle").map((text) => text.size), [variant.title], `${where}: the title`);
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-045#S3
test("a note with formatting, several lines or a font of its own holds its text", async (t) => {
  const drawn = await drawingsOf(t, LIGHT);
  if (!drawn) return;
  assert.equal(drawn.notes.length, 7, "every note was found");
  assert.deepEqual(drawn.notes.filter((note) => !note.inside), []);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S9
test("every task label on a bar of a Gantt chart reads on it, in every state and theme", async (t) => {
  for (const preview of PREVIEWS) {
    const drawn = await drawingsOf(t, preview);
    if (!drawn) return;
    const onBars = drawn.gantt.filter((label) => label.paint !== "beside its bar");
    assert.deepEqual(onBars.map((label) => label.text).sort(),
      ["Active critical work", "Active work", "Critical work", "Done critical work", "Done work", "Plain work"],
      `${preview.name}: the label of every state is on its bar`);
    assert.deepEqual(onBars.filter((label) => label.ratio < 4.5), [], `${preview.name}: every label is readable`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S10
test("no rule is drawn under the nodes of a mindmap", async (t) => {
  const drawn = await drawingsOf(t, LIGHT);
  if (!drawn) return;
  assert.equal(drawn.mindmap.nodes, 7, "every node was drawn");
  assert.deepEqual(drawn.mindmap.rules, []);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S11
test("the circle of an optional relationship is filled as the entities are", async (t) => {
  for (const preview of PREVIEWS) {
    const drawn = await drawingsOf(t, preview);
    if (!drawn) return;
    const { circles, boxes } = drawn.entities[0]!;
    assert.ok(circles.length >= 3, `${preview.name}: the optional circles were found`);
    assert.equal(new Set(boxes).size, 1, `${preview.name}: the entities have one fill`);
    assert.deepEqual([...new Set(circles)], [boxes[0]], `${preview.name}: the circles take it`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-045#S4
test("the label of a relationship is seen at 14px, inside its box, whatever size and look the diagram sets", async (t) => {
  const drawn = await drawingsOf(t, LIGHT);
  if (!drawn) return;
  assert.equal(drawn.entities.length, ENTITY_SOURCES.length);
  for (const [index, { labels }] of drawn.entities.entries()) {
    assert.deepEqual(labels, [{ text: "writes", size: 14, inside: true }, { text: "holds", size: 14, inside: true }], ENTITY_SOURCES[index]);
  }
});
