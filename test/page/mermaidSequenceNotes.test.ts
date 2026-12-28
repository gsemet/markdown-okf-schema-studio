/**
 * Requirement tests of the notes of a sequence diagram (CR-717): for every alignment the author may
 * ask for, every text of a note lies inside its box and inside the picture, at the side its
 * alignment says. The matrix is every `noteAlign` by one and several lines, short and long, plain
 * and bold, over one actor, over two, left of and right of; then notes with formulas. One preview
 * page draws every diagram, and each picture is read on its own in headless Chromium. Skipped, with
 * a message, when no Chromium can start here.
 */
import * as assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import type { Page } from "playwright-core";

import { openPreviewPage } from "./chartPage";

const ALIGNS = ["left", "center", "right"] as const;
type Align = (typeof ALIGNS)[number];
const PLACES = ["over A", "over A,B", "left of A", "right of B"];
/** The text of each line of a note: one line or several, short or long. */
const TEXTS: readonly (readonly string[])[] = [
  ["ok"],
  ["A long note that says the reading position is kept across every single update"],
  ["ok", "yes"],
  ["short", "A long note that says the reading position is kept across every single update", "a middle line here"],
];
const NOTES = PLACES.flatMap((place) => TEXTS.flatMap((lines) => [
  `  Note ${place}: ${lines.join("<br>")}`,
  `  Note ${place}: ${lines.map((line) => `<b>${line}</b>`).join("<br>")}`,
]));
/** The lines of `NOTES`: each text of `TEXTS`, plain and bold, at each place. */
const LINES = PLACES.length * 2 * TEXTS.flat().length;

const FORMULA = "$$x^2 + y^2 + z^2 + a^2 + b^2 + c^2 + d^2 + e^2 + f^2 + g^2 + h^2 + i^2 + j^2 + k^2 + l^2 = 0$$";
const FORMULA_NOTES = [
  `  Note over A,B: ${FORMULA}`,
  `  Note over A: ${FORMULA}`,
  `  Note right of B: ${FORMULA}`,
  `  Note over A,B: short<br>${FORMULA}<br>and then some text`,
  `  Note over A,B: a text before the formula ${FORMULA} and a text after it`,
  "  Note over A,B: $$\\frac{a+b+c+d+e+f+g+h+i+j+k+l+m+n}{2} + \\sqrt{abcdefghijklmnopqrstuvwxyz} + \\text{some words in math}$$",
];

const diagram = (config: object, notes: readonly string[]): string => [
  `%%{init: ${JSON.stringify(config)}}%%`,
  "sequenceDiagram",
  "  participant A",
  "  participant B",
  "  A->>B: hi",
  ...notes,
].join("\n");

/** For each alignment: the matrix, then the formulas at the default size and in a large own font. */
const SOURCES = ALIGNS.flatMap((noteAlign) => [
  diagram({ sequence: { noteAlign } }, NOTES),
  diagram({ sequence: { noteAlign } }, FORMULA_NOTES),
  diagram({ sequence: { noteAlign, noteFontFamily: "Courier New", noteFontSize: 24 } }, [...FORMULA_NOTES, ...NOTES.slice(0, 8)]),
]);

interface Note {
  readonly text: string;
  /** Whether everything the note says is inside its box, and the box inside the picture. */
  readonly inside: boolean;
  /** For each line of text: its room to the left and to the right inside the box, in the picture's units. */
  readonly lines: ReadonlyArray<{ readonly text: string; readonly before: number; readonly after: number }>;
}

const readNotes = (picture: Page): Promise<Note[]> => picture.evaluate(() => {
  const whole = document.querySelector("svg")!.getBoundingClientRect();
  return [...document.querySelectorAll("rect.note")].map((rect) => {
    const group = rect.parentElement!;
    const box = rect.getBoundingClientRect();
    const x = Number(rect.getAttribute("x"));
    const width = Number(rect.getAttribute("width"));
    const held = [...group.querySelectorAll(".noteText")].map((piece) => piece.getBoundingClientRect());
    const lines = [...group.querySelectorAll<SVGTextElement>("text.noteText")].flatMap((text) => {
      const rows: SVGTextContentElement[][] = [];
      for (const run of text.querySelectorAll("tspan")) {
        if (run.hasAttribute("x") || rows.length === 0) rows.push([run]);
        else rows.at(-1)!.push(run);
      }
      return (rows.length ? rows : [[text]]).map((runs) => {
        const last = runs.at(-1)!;
        return {
          text: runs.map((run) => run.textContent).join(""),
          before: Math.round((runs[0]!.getStartPositionOfChar(0).x - x) * 10) / 10,
          after: Math.round((x + width - last.getEndPositionOfChar(last.getNumberOfChars() - 1).x) * 10) / 10,
        };
      });
    });
    return {
      text: group.textContent!.trim(),
      inside: held.length > 0 && box.left >= whole.left - 1 && box.right <= whole.right + 1
        && held.every((piece) => piece.left >= box.left - 1 && piece.right <= box.right + 1
          && piece.left >= whole.left - 1 && piece.right <= whole.right + 1),
      lines,
    };
  });
});

/** The notes of each drawing of `SOURCES`; undefined when no Chromium can start here. */
async function draw(): Promise<Note[][] | undefined> {
  const markdown = ["# T", "", ...SOURCES.flatMap((source) => ["```mermaid", source, "```", ""])].join("\n");
  const opened = await openPreviewPage(markdown, {}, "light", undefined, "mermaid", {});
  if (!opened) return undefined;
  try {
    const { page } = opened;
    await page.waitForFunction((count) => {
      const diagrams = [...document.querySelectorAll<HTMLElement>(".myst-mermaid-diagram")];
      return diagrams.length === count && diagrams.every((one) => one.dataset.renderState !== undefined);
    }, SOURCES.length, { timeout: 60_000 });
    const drawn = await page.$$eval("img.myst-mermaid-image", (images) => images.map((image) => image.getAttribute("src") ?? ""));
    assert.equal(drawn.length, SOURCES.length, "every diagram is shown as a picture");
    const own = await opened.browser.newPage({ viewport: { width: 1800, height: 1400 } });
    const notes: Note[][] = [];
    for (const src of drawn) {
      await own.setContent(`<body style="margin:0">${decodeURIComponent(src.slice(src.indexOf(",") + 1))}`);
      notes.push(await readNotes(own));
    }
    return notes;
  } finally {
    await opened.close();
  }
}

let drawings: Promise<Note[][] | undefined> | undefined;

/** The notes drawn for `align`: the matrix, the formulas, the formulas and notes in a large own font. */
async function notesOf(t: TestContext, align: Align): Promise<Note[][] | undefined> {
  drawings ??= draw();
  const drawn = await drawings;
  if (!drawn) t.skip("no Chromium can start here (run `just dev` to install it)");
  return drawn?.slice(ALIGNS.indexOf(align) * 3, ALIGNS.indexOf(align) * 3 + 3);
}

/** Whether a line lies where its alignment puts it: at the margin of its side, or in the middle. */
function aligned(align: Align, { before, after }: Note["lines"][number]): boolean {
  if (align === "center") return Math.abs(before - after) <= 3;
  return Math.abs((align === "left" ? before : after) - 10) <= 1.5;
}

for (const align of ALIGNS) {
  // @tests_req SwRS-MDOKFSTUDIO-DIAG-045#S3
  test(`every note aligned ${align} holds its lines, at the side of its alignment`, async (t) => {
    const drawn = await notesOf(t, align);
    if (!drawn) return;
    const notes = drawn[0]!;
    assert.equal(notes.length, NOTES.length, "every note was found");
    assert.equal(notes.flatMap((note) => note.lines).length, LINES, "every line was found");
    assert.deepEqual(notes.filter((note) => !note.inside).map((note) => note.text), [], "every note holds its text");
    assert.deepEqual(notes.flatMap((note) => note.lines).filter((line) => !aligned(align, line)), [], "every line is at its side");
  });

  // @tests_req SwRS-MDOKFSTUDIO-DIAG-045#S3
  test(`every note with a formula aligned ${align} holds it, in the default and in a large own font`, async (t) => {
    const drawn = await notesOf(t, align);
    if (!drawn) return;
    const [, formulas, large] = drawn;
    assert.equal(formulas!.length, FORMULA_NOTES.length, "every note was found");
    assert.equal(large!.length, FORMULA_NOTES.length + 8, "every note in the large font was found");
    assert.deepEqual([...formulas!, ...large!].filter((note) => !note.inside).map((note) => note.text), []);
  });
}
