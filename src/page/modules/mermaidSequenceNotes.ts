/**
 * The notes of a sequence diagram that are too narrow for their text (SwRS DIAG-045).
 *
 * Mermaid makes a note over two participants as wide as the distance between their lifelines and a
 * margin, whatever its text: a long text, or a large size set by the author, runs out of it, on the
 * sides the note's alignment says. No text is moved: the box of such a note grows on the side or
 * sides its text reaches, so every alignment stays as Mermaid drew it, and the picture grows with
 * the box. A line of text is measured run by run, each in its own font (bold, italic, a subscript,
 * or the author's note font), a formula by the paths that draw it.
 */
import { drawnFontSize, hasRole } from "./mermaidTheme";

/** The room, in px, between the text of a note and each side of its box (Mermaid's `noteMargin`). */
const NOTE_PADDING = 10;

/** The width in px of one line of text drawn with a CSS `font`. */
export type TextWidth = (text: string, font: string) => number;

/** The width of a text as a canvas of the page measures it, as Mermaid measures its labels. */
const canvasWidth: TextWidth = (text, font) => {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return 0;
  context.font = font;
  return context.measureText(text).width;
};

/** The font family the root of a Mermaid 13 SVG draws its texts with. */
function familyOf(root: Element): string {
  return /--mermaid-fontFamily,\s*([^;]*?)\)\s*(?:;|$)/u.exec(root.getAttribute("style") ?? "")?.[1] ?? "sans-serif";
}

/** The font of the texts that name none of their own: the one the root of the SVG says. */
interface RootFont {
  readonly size: number;
  readonly family: string;
}

/** The attribute `name` of `node` or of its closest ancestor under the root, which only names variables. */
function inherited(node: Element, name: string): string | null {
  for (let current: Element = node; current.parentElement; current = current.parentElement) {
    const value = current.getAttribute(name);
    if (value !== null) return value;
  }
  return null;
}

/** The CSS `font` the run of text `run` is drawn with. */
function fontOf(run: Element, root: RootFont): string {
  const size = Number.parseFloat(inherited(run, "font-size") ?? "") || root.size;
  return `${inherited(run, "font-style") ?? "normal"} ${inherited(run, "font-weight") ?? "normal"} ${size}px ${inherited(run, "font-family") ?? root.family}`;
}

/** The runs of each line of `text`: a `tspan` with an `x` starts one; a text with none is its own run. */
function linesOf(text: Element): Element[][] {
  const lines: Element[][] = [];
  for (const run of text.querySelectorAll("tspan")) {
    if (run.hasAttribute("x") || lines.length === 0) lines.push([run]);
    else lines.at(-1)!.push(run);
  }
  return lines.length ? lines : [[text]];
}

/** Where a piece of a note lies along the x axis of the picture: its left and right ends. */
type Span = readonly [from: number, to: number];

/** Where one line of text lies. Mermaid anchors it by its middle, or else by its left end. */
function lineSpan(runs: readonly Element[], root: RootFont, widthOf: TextWidth): Span {
  const width = runs.reduce((sum, run) => sum + widthOf(run.textContent ?? "", fontOf(run, root)), 0);
  const x = Number(inherited(runs[0]!, "x"));
  const from = inherited(runs[0]!, "text-anchor") === "middle" ? x - width / 2 : x;
  return [from, from + width];
}

/**
 * Where a formula lies. It is no text: Mermaid moves its group to its left end and draws it as
 * paths of absolute `M`, `L`, `C` and `Z` commands, so every other number of a path is an x.
 */
function formulaSpan(group: Element): Span {
  const left = Number(/translate\(\s*(-?\d+(?:\.\d+)?)/u.exec(group.getAttribute("transform") ?? "")?.[1]);
  let width = 0;
  for (const path of group.querySelectorAll("path")) {
    const numbers = path.getAttribute("d")?.match(/-?\d+(?:\.\d+)?/gu) ?? [];
    for (let at = 0; at < numbers.length; at += 2) width = Math.max(width, Number(numbers[at]));
  }
  return [left, left + width];
}

/** Where everything the note group `note` says lies: its lines of text and its formulas. */
function spansOf(note: Element, root: RootFont, widthOf: TextWidth): Span[] {
  return [...note.querySelectorAll(".noteText")].flatMap((piece) => piece.localName === "text"
    ? linesOf(piece).map((runs) => lineSpan(runs, root, widthOf))
    : [formulaSpan(piece)]);
}

/** The viewBox of `root` grown so that it holds the span from `left` to `right`, with its width. */
function widenPicture(root: Element, left: number, right: number): void {
  const [x, y, width, height] = (root.getAttribute("viewBox") ?? "").split(/\s+/u).map(Number);
  if (height === undefined || !Number.isFinite(height)) return;
  const from = Math.min(x!, left - NOTE_PADDING);
  const to = Math.max(x! + width!, right + NOTE_PADDING);
  if (from === x && to === x! + width!) return;
  root.setAttribute("viewBox", `${from} ${y} ${to - from} ${height}`);
  root.setAttribute("width", String(to - from));
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-045
/**
 * A sequence diagram whose notes hold their text. Any other diagram, a sequence diagram that is
 * not well-formed XML and one with no narrow note are returned as they are.
 */
export function fitSequenceNotes(svg: string, widthOf: TextWidth = canvasWidth): string {
  if (!hasRole(svg, "sequence")) return svg;
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
  if (doc.querySelector("parsererror")) return svg;
  const root = doc.documentElement;
  const rootFont: RootFont = { size: drawnFontSize(svg) ?? 16, family: familyOf(root) };
  let widened = false;
  for (const box of doc.querySelectorAll("rect.note")) {
    const spans = spansOf(box.parentElement!, rootFont, widthOf);
    const x = Number(box.getAttribute("x"));
    const end = x + Number(box.getAttribute("width"));
    const left = Math.min(x, ...spans.map(([from]) => from - NOTE_PADDING));
    const right = Math.max(end, ...spans.map(([, to]) => to + NOTE_PADDING));
    if (!(left < x || right > end)) continue;
    box.setAttribute("x", String(left));
    box.setAttribute("width", String(right - left));
    widenPicture(root, left, right);
    widened = true;
  }
  return widened ? new XMLSerializer().serializeToString(doc) : svg;
}
