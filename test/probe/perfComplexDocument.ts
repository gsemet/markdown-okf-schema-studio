/**
 * Seeded generator of very complex review documents, for the performance campaign
 * (`just perf-campaign`). Lorem ipsum words from a mulberry32 generator: the same bytes on every
 * call, no real text. `perfComplexDocument` is pure (no vscode, no file system) and returns the
 * files by relative path: the document, its comments sidecar, the included files and the images.
 *
 * Shape of each document. The size is the characters of the main file plus its included files; each
 * of Mermaid, PlantUML, Vega-Lite and draw.io has the count of "each diagram"; admonitions nest 3
 * deep (note, warning, tip), a grid holds 4 cards, a tab-set holds 3 tab items with a table each.
 *
 * | document    |      size |  lines | each diagram | admonitions | grids | tab-sets | tables | includes | images | threads (in cells) | messages |
 * |-------------|-----------|--------|--------------|-------------|-------|----------|--------|----------|--------|--------------------|----------|
 * | 500k mix    |   507 387 |  3 869 |            6 |          36 |     6 |        6 |     50 |        8 |      4 |           100 (50) |      199 |
 * | 2m mix      | 2 026 526 | 15 415 |           24 |         144 |    24 |       24 |    200 |       32 |     16 |          400 (200) |      799 |
 * | 2m diagrams | 1 992 470 | 15 985 |           24 |           0 |     0 |        0 |      0 |        0 |      0 |                  0 |        0 |
 * | 2m nesting  | 1 992 658 | 14 427 |            0 |         144 |    24 |       24 |    200 |       32 |      0 |                  0 |        0 |
 * | 2m comments | 1 992 900 | 15 227 |            0 |           0 |     0 |        0 |      0 |        0 |      0 |            400 (0) |      799 |
 * | 500k refs   |   507 402 |  3 919 |            6 |          36 |     6 |        6 |     50 |        8 |      4 |           100 (50) |      199 |
 * | 2m chunks   | 1 968 876 | 32 083 |            0 |           0 |     0 |        0 |      0 |        0 |      0 |              0 (0) |        0 |
 *
 * The `mix` variant has every factor; each one-factor variant keeps the count of its own factor at
 * the same size, the rest being prose. `references` is the 500k mix plus, in each tenth section (4), a
 * labelled section, a `{ref}` to it, a footnote, a link definition and a numbered figure: the constructs
 * that send a whole document to the full render. `chunks` is prose only, in 400 short sections of wrapped
 * lines, one render chunk each: more chunks than the render cache keeps besides the document rendered
 * last (the other documents have 160 at most). It holds nothing that sends a whole document to the full
 * render. A `size` of "500k" is 1 unit, "2m" 4 units. Run as a script to write the seven documents and
 * print their counts and SHA-256:
 *
 *   node out/test/probe/perfComplexDocument.js <output folder>
 */
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

export const PERF_COMPLEX_FILE = "report.md";
export type PerfComplexSize = "500k" | "2m";
export type PerfComplexVariant = "mix" | "diagrams" | "nesting" | "comments" | "references" | "chunks";

export const PERF_COMPLEX_SIZES: Record<PerfComplexSize, { units: number; bytes: number }> = {
  "500k": { units: 1, bytes: 500_000 },
  "2m": { units: 4, bytes: 2_000_000 },
};

/** The documents of the campaign, by the name `just perf-campaign --document` takes. */
export const PERF_COMPLEX_DOCUMENTS = {
  "500k": { size: "500k", variant: "mix" },
  "2m": { size: "2m", variant: "mix" },
  diagrams: { size: "2m", variant: "diagrams" },
  nesting: { size: "2m", variant: "nesting" },
  comments: { size: "2m", variant: "comments" },
  references: { size: "500k", variant: "references" },
  chunks: { size: "2m", variant: "chunks" },
} as const satisfies Record<string, { size: PerfComplexSize; variant: PerfComplexVariant }>;

/** Counts of one unit (about 500 kB). */
const PER_UNIT = {
  sections: 40,
  /** Per diagram kind: Mermaid, PlantUML, Vega-Lite and draw.io. */
  diagramsPerKind: 6,
  admonitionStacks: 12,
  grids: 6,
  tabSets: 6,
  tables: 24,
  includes: 8,
  images: 4,
  threads: 100,
};
/** Sections of one unit of the `chunks` variant: the renderer cuts the document before each. */
const CHUNK_SECTIONS_PER_UNIT = 100;
/** The `references` variant adds its cross-reference constructs to every tenth section. */
const REFERENCES_EVERY = 10;
const TABLE_ROWS = 8;
const DEFAULT_SEED = 592;

export interface PerfComplexCounts {
  bytes: number;
  mainBytes: number;
  lines: number;
  mermaid: number;
  plantuml: number;
  vegaLite: number;
  drawio: number;
  admonitions: number;
  grids: number;
  tabSets: number;
  tables: number;
  includes: number;
  images: number;
  threads: number;
  threadsInCells: number;
  messages: number;
  /** Sections of the `references` variant that hold the cross-reference constructs. */
  references: number;
}

export interface PerfComplexResult {
  files: Record<string, string>;
  counts: PerfComplexCounts;
}

const WORDS = ("lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore "
  + "magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis "
  + "aute irure in reprehenderit voluptate velit esse cillum eu fugiat nulla pariatur excepteur sint occaecat cupidatat non "
  + "proident sunt culpa qui officia deserunt mollit anim id est laborum").split(" ");

function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

interface Text {
  word(): string;
  words(count: number): string;
  sentence(count: number): string;
  paragraph(): string;
  int(max: number): number;
}

function textOf(random: () => number): Text {
  const int = (max: number): number => Math.floor(random() * max);
  const word = (): string => WORDS[int(WORDS.length)]!;
  const words = (count: number): string => Array.from({ length: count }, word).join(" ");
  const sentence = (count: number): string => {
    const text = words(count);
    return `${text[0]!.toUpperCase()}${text.slice(1)}.`;
  };
  const paragraph = (): string =>
    `${sentence(20 + int(14))} Then **${words(2)}** and \`${word()}\` follow. ${sentence(18 + int(14))} ${sentence(12)}`;
  return { word, words, sentence, paragraph, int };
}

/** A block of lines and the places in it a comment thread can point at. */
interface Block {
  readonly lines: string[];
  readonly marks: { offset: number; quote: string; cell: boolean }[];
}

const plain = (...lines: string[]): Block => ({ lines: [...lines, ""], marks: [] });

/**
 * A paragraph over four short source lines: a section of the `chunks` variant then holds the 60 lines
 * that a cut at the next heading needs. No list, which a chunk cannot end with.
 */
const wrapped = (text: Text): Block => plain(text.sentence(9), text.sentence(10), text.sentence(8), text.sentence(9));

function table(text: Text, id: string): Block {
  const lines = ["| Item | Owner | Status | Notes | Value |", "|------|-------|--------|-------|-------|"];
  const marks: Block["marks"] = [];
  for (let row = 1; row <= TABLE_ROWS; row += 1) {
    const quote = `cell${id}r${row} ${text.word()} ${text.word()}`;
    marks.push({ offset: lines.length, quote, cell: true });
    lines.push(`| ${text.words(2)} ${id}.${row} \`${text.word()}\` | **${text.word()}** | ${text.word()} `
      + `| ${quote} ${text.words(8)} \`${text.word()}\` ${text.words(5)} | ${text.int(100000)} |`);
  }
  lines.push("");
  return { lines, marks };
}

function mermaid(text: Text, number: number): Block {
  const body: string[] = [];
  if (number % 2 === 0) {
    body.push("flowchart LR");
    for (let node = 0; node < 14; node += 1) {
      body.push(`  n${node}["${text.words(2)} ${number}.${node}"] -->|${text.word()}| n${node + 1}["${text.words(2)}"]`);
      if (node % 4 === 3) body.push(`  n${node} --> n${Math.max(0, node - 3)}`);
    }
  } else {
    body.push("sequenceDiagram");
    const actors = ["Ada", "Grace", "Alan", "Edsger", "Barbara"];
    for (let step = 0; step < 18; step += 1) {
      body.push(`  ${actors[step % 5]}->>${actors[(step + 1 + text.int(3)) % 5]}: ${text.words(3)} ${number}.${step}`);
    }
  }
  return plain("```mermaid", ...body, "```");
}

function plantuml(text: Text, number: number): Block {
  const body: string[] = ["@startuml"];
  if (number % 2 === 0) {
    for (let step = 0; step < 18; step += 1) {
      body.push(`${["Ada", "Grace", "Alan", "Edsger"][step % 4]} -> ${["Grace", "Alan", "Edsger", "Ada"][step % 4]}: `
        + `${text.words(3)} ${number}.${step}`);
    }
  } else {
    for (let index = 0; index < 8; index += 1) {
      body.push(`class C${number}_${index} {`, `  +${text.word()}: String`, `  +${text.word()}()`, "}");
      if (index > 0) body.push(`C${number}_${Math.floor((index - 1) / 2)} <|-- C${number}_${index}`);
    }
  }
  body.push("@enduml");
  return plain("```plantuml", ...body, "```");
}

function vegaLite(text: Text, number: number): Block {
  const values = Array.from({ length: 60 }, (_, index) =>
    ({ x: `${index}`, y: text.int(1000), s: ["a", "b", "c"][index % 3] }));
  const spec = {
    $schema: "https://vega.github.io/schema/vega-lite/v5.json",
    title: `Chart ${number} ${text.words(2)}`,
    width: 500,
    height: 220,
    data: { values },
    mark: number % 2 === 0 ? "bar" : "line",
    encoding: {
      x: { field: "x", type: "ordinal" },
      y: { field: "y", type: "quantitative" },
      color: { field: "s", type: "nominal" },
    },
  };
  return plain("```vega-lite", JSON.stringify(spec), "```");
}

function drawio(text: Text, number: number): Block {
  const cells: string[] = ['<mxCell id="0"/>', '<mxCell id="1" parent="0"/>'];
  for (let index = 0; index < 16; index += 1) {
    const x = (index % 4) * 180;
    const y = Math.floor(index / 4) * 100;
    cells.push(`<mxCell id="v${index}" value="${text.words(2)} ${number}.${index}" style="rounded=1;whiteSpace=wrap;html=1;" `
      + `vertex="1" parent="1"><mxGeometry x="${x}" y="${y}" width="140" height="50" as="geometry"/></mxCell>`);
    if (index > 0) {
      cells.push(`<mxCell id="e${index}" style="edgeStyle=orthogonalEdgeStyle;html=1;" edge="1" parent="1" `
        + `source="v${index - 1}" target="v${index}"><mxGeometry relative="1" as="geometry"/></mxCell>`);
    }
  }
  return plain("```drawio", `<mxGraphModel><root>`, ...cells, "</root></mxGraphModel>", "```");
}

function admonitions(text: Text, number: number): Block {
  const first = `nest${number}a ${text.word()} ${text.word()}`;
  return {
    lines: [
      `::::::{note} ${text.words(3)} ${number}`, `${first} ${text.sentence(20)}`, "",
      ":::::{warning}", text.paragraph(), "",
      "::::{tip}", text.paragraph(), "", `- ${text.sentence(8)}`, `- ${text.sentence(9)}`, "::::", ":::::", "::::::", "",
    ],
    marks: [{ offset: 1, quote: first, cell: false }],
  };
}

function grid(text: Text, number: number): Block {
  const lines = ["::::{grid} 2"];
  for (let card = 1; card <= 4; card += 1) {
    lines.push(`:::{grid-item-card} ${text.words(2)} ${number}.${card}`, text.paragraph(), "",
      `- ${text.sentence(6)}`, `- ${text.sentence(7)}`, ":::");
  }
  lines.push("::::", "");
  return { lines, marks: [] };
}

function tabSet(text: Text, number: number): Block {
  const lines = ["::::{tab-set}"];
  const marks: Block["marks"] = [];
  for (let tab = 1; tab <= 3; tab += 1) {
    lines.push(`:::{tab-item} ${text.word()} ${number}.${tab}`, text.paragraph(), "");
    const inner = table(text, `t${number}x${tab}`);
    for (const mark of inner.marks) marks.push({ ...mark, offset: lines.length + mark.offset });
    lines.push(...inner.lines, ":::");
  }
  lines.push("::::", "");
  return { lines, marks };
}

function svg(text: Text, number: number): string {
  const bars = Array.from({ length: 160 }, (_, index) => {
    const height = text.int(400);
    return `<rect x="${60 + index * 6.2}" y="${510 - height}" width="5" height="${height}" fill="#4477aa"/>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="560" viewBox="0 0 1100 560">`
    + `<rect width="1100" height="560" fill="#ffffff"/><text x="40" y="36" font-size="22">Chart ${number}</text>`
    + `${bars.join("")}</svg>\n`;
}

/**
 * What one tenth section of the `references` variant holds: a labelled section, a `{ref}` to it, a
 * footnote, a link definition and a numbered figure. Fixed text, so it draws nothing from the generator.
 */
function references(number: number): Block {
  return plain(
    `(ref-target-${number})=`, `### Labelled section ${number}`, "",
    `A note follows this sentence.[^note-${number}] See {ref}\`ref-target-${number}\` and the [definition ${number}][def-${number}].`, "",
    ":::{figure} svg/chart-001.svg", `:name: fig-${number}`, "", `Numbered figure ${number}.`, ":::", "",
    `[^note-${number}]: Footnote text ${number}.`, "", `[def-${number}]: https://example.org/references/${number}`,
  );
}

export function perfComplexDocument(
  size: PerfComplexSize, variant: PerfComplexVariant = "mix", seed = DEFAULT_SEED,
): PerfComplexResult {
  const { units, bytes: targetBytes } = PERF_COMPLEX_SIZES[size];
  const text = textOf(seeded(seed));
  // `references` is the 500 kB mix plus its constructs, so that it differs from `500k` by them alone.
  const mixed = variant === "mix" || variant === "references";
  const withDiagrams = mixed || variant === "diagrams";
  const withNesting = mixed || variant === "nesting";
  const withThreads = mixed || variant === "comments";
  const withImages = mixed;
  const files: Record<string, string> = {};
  const counts: PerfComplexCounts = {
    bytes: 0, mainBytes: 0, lines: 0, mermaid: 0, plantuml: 0, vegaLite: 0, drawio: 0, admonitions: 0, grids: 0,
    tabSets: 0, tables: 0, includes: 0, images: 0, threads: 0, threadsInCells: 0, messages: 0, references: 0,
  };

  // The factor blocks, interleaved by kind, then dealt to the sections in turn.
  const kinds: (() => Block)[][] = [];
  if (withDiagrams) {
    const each = PER_UNIT.diagramsPerKind * units;
    kinds.push(Array.from({ length: each }, (_, n) => () => (counts.mermaid += 1, mermaid(text, n))));
    kinds.push(Array.from({ length: each }, (_, n) => () => (counts.plantuml += 1, plantuml(text, n))));
    kinds.push(Array.from({ length: each }, (_, n) => () => (counts.vegaLite += 1, vegaLite(text, n))));
    kinds.push(Array.from({ length: each }, (_, n) => () => (counts.drawio += 1, drawio(text, n))));
  }
  if (withNesting) {
    kinds.push(Array.from({ length: PER_UNIT.admonitionStacks * units }, (_, n) =>
      () => (counts.admonitions += 3, admonitions(text, n))));
    kinds.push(Array.from({ length: PER_UNIT.grids * units }, (_, n) => () => (counts.grids += 1, grid(text, n))));
    kinds.push(Array.from({ length: PER_UNIT.tabSets * units }, (_, n) =>
      () => (counts.tabSets += 1, counts.tables += 3, tabSet(text, n))));
    kinds.push(Array.from({ length: PER_UNIT.tables * units }, (_, n) =>
      () => (counts.tables += 1, table(text, `${n}`))));
    kinds.push(Array.from({ length: PER_UNIT.includes * units }, (_, n) => () => {
      const name = `include/part-${String(n + 1).padStart(3, "0")}.md`;
      const part = [`### Included part ${n + 1}`, ""];
      for (let index = 0; index < 8; index += 1) part.push(text.paragraph(), "");
      part.push(...table(text, `i${n}`).lines, `- ${text.sentence(9)}`, `- ${text.sentence(8)}`, "");
      files[name] = part.join("\n");
      counts.includes += 1;
      counts.tables += 1;
      return plain("```{include} " + name, "```");
    }));
  }
  if (withImages) {
    kinds.push(Array.from({ length: PER_UNIT.images * units }, (_, n) => () => {
      const name = `svg/chart-${String(n + 1).padStart(3, "0")}.svg`;
      files[name] = svg(text, n + 1);
      counts.images += 1;
      return plain(`![Chart ${n + 1} ${text.words(2)}](${name})`);
    }));
  }
  // Round-robin over the kinds, each kind spread evenly over the whole document.
  const queue = kinds.flatMap((list, kind) => list.map((make, index) => ({ at: (index + 0.5) / list.length, kind, make })))
    .sort((a, b) => a.at - b.at || a.kind - b.kind);
  const sectionCount = (variant === "chunks" ? CHUNK_SECTIONS_PER_UNIT : PER_UNIT.sections) * units;
  const factors: Block[][] = Array.from({ length: sectionCount }, () => []);
  queue.forEach((item, index) => factors[Math.floor((index * sectionCount) / queue.length)]!.push(item.make()));

  const head = [
    "---", "type: Reference", `title: Lorem ipsum ${variant} ${size}`,
    "description: Generated very complex document.", "tags: [lorem, performance]", "---", "",
    `# Lorem ipsum ${variant} ${size}`, "",
    "Livemarker paragraph.", "",
    "Commitmarker paragraph stays here for the block editor.", "",
  ];
  const lines: string[] = [...head];
  const marks: { line: number; quote: string; cell: boolean }[] = [];
  const includedBytes = (): number => Object.entries(files)
    .filter(([name]) => name.startsWith("include/")).reduce((sum, [, content]) => sum + content.length, 0);
  const push = (block: Block): void => {
    for (const mark of block.marks) marks.push({ line: lines.length + mark.offset + 1, quote: mark.quote, cell: mark.cell });
    lines.push(...block.lines);
  };
  const included = includedBytes();
  const perSection = (targetBytes - included) / sectionCount;
  let probe = 0;
  for (let section = 0; section < sectionCount; section += 1) {
    const start = lines.length;
    const used = (): number => lines.slice(start).reduce((sum, line) => sum + line.length + 1, 0);
    push(plain(`## Section ${section + 1} ${text.words(2)}`));
    // Three paragraphs no thread points at: the measure selects and comments words of these.
    for (let index = 0; index < 3; index += 1) {
      probe += 1;
      push(plain(`Probe ${probe}. ${text.paragraph()}`));
    }
    for (const [index, block] of factors[section]!.entries()) {
      if (index % 2 === 0) push(plain(`### ${text.words(3)}`));
      push(block);
    }
    if (variant === "references" && (section + 1) % REFERENCES_EVERY === 0) {
      push(references(section + 1));
      counts.references += 1;
    }
    let filler = 0;
    while (used() < perSection - 200) {
      filler += 1;
      if (variant === "chunks") {
        push(wrapped(text));
      } else if (filler % 5 === 0) {
        push(plain(`- ${text.sentence(9)}`, `- ${text.sentence(11)}`, `- ${text.sentence(8)}`));
      } else {
        const quote = `mark${section}p${filler} ${text.word()} ${text.word()}`;
        push({ lines: [`${text.sentence(16)} The ${quote} closes this part, with **${text.words(2)}** and `
          + `\`${text.word()}\` inline. ${text.sentence(20)}`, ""], marks: [{ offset: 0, quote, cell: false }] });
      }
    }
  }
  files[PERF_COMPLEX_FILE] = `${lines.join("\n")}\n`;

  if (withThreads) {
    const total = PER_UNIT.threads * units;
    const cells = marks.filter((mark) => mark.cell);
    const others = marks.filter((mark) => !mark.cell);
    const pick = (pool: typeof marks, count: number): typeof marks =>
      Array.from({ length: Math.min(count, pool.length) }, (_, index) =>
        pool[Math.floor((index * pool.length) / Math.min(count, pool.length))]!);
    const fromCells = pick(cells, Math.floor(total / 2));
    const chosen = [...fromCells, ...pick(others, total - fromCells.length)].sort((a, b) => a.line - b.line);
    const threads = chosen.map((mark, thread) => {
      const createdAt = `2026-11-${String(10 + (thread % 15)).padStart(2, "0")}T10:00:00.000Z`;
      const comments = Array.from({ length: 1 + (thread % 3) }, (_, reply) => ({
        id: `c_${(thread * 10 + reply + 1).toString(16).padStart(8, "0")}`,
        author: reply % 2 ? "Grace" : "Ada",
        createdAt,
        body: text.sentence(18),
      }));
      counts.messages += comments.length;
      return {
        id: `t_${(thread + 1).toString(16).padStart(8, "0")}`,
        anchor: { line: mark.line, endLine: mark.line, quote: mark.quote, prefix: "", suffix: "" },
        resolved: thread % 10 === 9,
        createdAt,
        comments,
      };
    });
    counts.threads = threads.length;
    counts.threadsInCells = fromCells.length;
    files[PERF_COMPLEX_FILE.replace(/\.md$/u, ".comments.json")] =
      `${JSON.stringify({ version: 1, document: PERF_COMPLEX_FILE, threads }, null, 2)}\n`;
  }
  counts.mainBytes = files[PERF_COMPLEX_FILE]!.length;
  counts.bytes = counts.mainBytes + includedBytes();
  counts.lines = lines.length;
  return { files, counts };
}

/** One digest of every file, in path order. */
export function perfComplexDigest(files: Record<string, string>): string {
  const hash = createHash("sha256");
  for (const name of Object.keys(files).sort()) hash.update(`${name}\0${files[name]}\0`);
  return hash.digest("hex");
}

if (require.main === module) {
  const out = process.argv[2];
  if (!out) throw new Error("usage: node perfComplexDocument.js <output folder>");
  for (const { size, variant } of Object.values(PERF_COMPLEX_DOCUMENTS)) {
    const result = perfComplexDocument(size, variant);
    for (const [name, content] of Object.entries(result.files)) {
      const target = path.join(out, `${size}-${variant}`, name);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, content);
    }
    console.log(JSON.stringify({ size, variant, ...result.counts, sha256: perfComplexDigest(result.files) }));
  }
}
