import { baseSpanOf, spanChanged, type LineHunk, type LineSpan } from "../../core/mapping/lineDiff";
import { diffSegments, sharedWordRatio } from "../../core/mapping/wordDiff";
import type { ChangeTarget } from "./incomingChanges";

const CONTENT_ID = "sphinx-myst-preview-content";
const CARD = "data-okf-sbs-card";
const CARD_SINGLE = "data-okf-sbs-single";
const REPLACED = "data-okf-sbs-replaced";
const UNAVAILABLE = "data-okf-sbs-unavailable";
/** What the page says, while the mode is on, for a document with no comparison with its last commit. */
const UNAVAILABLE_TEXT = "No comparison with the last commit is available for this document.";
/** Content the diff never touches: open editors, included files, cards already made. */
const EXCLUDED = "[data-sphinx-preview-block-editor], [data-sphinx-preview-editing], [data-sphinx-preview-included], [data-okf-sbs-card]";
/** Parts of a block that cannot stand alone in a card: the whole list or table is the block. */
const PARTS = new Set(["LI", "TR", "TD", "TH", "THEAD", "TBODY", "TFOOT", "DT", "DD", "CAPTION"]);
/** Text the word diff leaves out: it is not text a reader reads. */
const NOT_TEXT = "svg, script, style, math, .katex-mathml";
/** Attributes of a rendered block that tie it to the page or to the source: the cards carry none. */
const PAGE_ATTRIBUTES = [
  "id", "tabindex", "data-line", "data-end-line", "data-sphinx-source-file", "data-sphinx-source-line",
  "data-sphinx-source-end-line", "data-sphinx-preview-document", "data-sphinx-preview-block",
  "data-sphinx-preview-changed", REPLACED,
];

export interface SideBySideContext {
  documentId: string;
  revision: number;
  requestId: number;
  /** The panel's side-by-side choice: the page starts with the mode on (host boot context). */
  initialSideBySide?: boolean;
}

interface Baseline {
  revision: number;
  /** False: no comparison with the last commit can be made for this document (the page says so). */
  available: boolean;
  hunks: readonly LineHunk[];
  content: DocumentFragment;
}

function spanOf(element: Element): LineSpan | undefined {
  let start = Infinity;
  let end = -Infinity;
  const take = (node: Element): void => {
    const first = Number(node.getAttribute("data-line"));
    if (!Number.isSafeInteger(first) || first < 1) return;
    const last = Number(node.getAttribute("data-end-line"));
    start = Math.min(start, first);
    end = Math.max(end, Number.isSafeInteger(last) && last >= first ? last : first);
  };
  take(element);
  element.querySelectorAll("[data-line]").forEach(take);
  return end >= start ? { start, end } : undefined;
}

/** The block a mapped element belongs to as a card shows it: a list item is its whole list. */
function lift(element: Element): Element {
  let node = element;
  const parent = node.parentElement;
  if (node.tagName === "CODE" && parent && parent.tagName === "PRE") node = parent;
  for (let up = node.parentElement; up && (PARTS.has(node.tagName) || PARTS.has(up.tagName)); up = node.parentElement) {
    node = up;
  }
  return node;
}

/**
 * The blocks of `root` whose lines satisfy `keep`: the innermost mapped elements that do, each lifted to
 * its block, without one inside another.
 */
function blocksOf(root: ParentNode, keep: (span: LineSpan) => boolean): Element[] {
  const candidates: Element[] = [];
  root.querySelectorAll("[data-line]").forEach((element) => {
    const span = spanOf(element);
    if (span && keep(span) && !element.closest(EXCLUDED)) candidates.push(element);
  });
  const outer = new Set<Element>();
  for (const element of candidates) {
    for (let node = element.parentElement; node; node = node.parentElement) outer.add(node);
  }
  const lifted = new Set<Element>();
  for (const element of candidates) {
    if (!outer.has(element)) lifted.add(lift(element));
  }
  return Array.from(lifted).filter((element) => {
    for (let node = element.parentElement; node; node = node.parentElement) if (lifted.has(node)) return false;
    return true;
  });
}

/** A copy of a rendered block for a card: no id, no source mapping, nothing the page binds to. */
function copyOf(element: Element): Element {
  const copy = element.cloneNode(true) as Element;
  const strip = (node: Element): void => {
    for (const name of PAGE_ATTRIBUTES) node.removeAttribute(name);
  };
  strip(copy);
  copy.querySelectorAll("*").forEach(strip);
  return copy;
}

function textNodesOf(document: Document, roots: readonly Element[]): Text[] {
  const nodes: Text[] = [];
  for (const root of roots) {
    const walker = document.createTreeWalker(root, 4);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = (node as Text).parentElement;
      if (parent && !parent.closest(NOT_TEXT)) nodes.push(node as Text);
    }
  }
  return nodes;
}

/** The text a reader reads in a block, for comparing two blocks. */
function readableText(document: Document, block: Element): string {
  return textNodesOf(document, [block]).map((node) => node.data).join("\n");
}

/**
 * A changed block of the page and the last-commit blocks its lines come from. `inHunk`: the block lies
 * inside the current lines of one hunk, so it keeps only one of them (the others were removed).
 */
interface Change {
  block: Element;
  candidates: Element[];
  inHunk: boolean;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-009
/**
 * The last-commit block each changed block keeps on its left: the candidate most similar to it by
 * shared words, each last-commit block kept by one changed block at most. The most similar pairs are
 * taken first; ties go to the earlier block. A changed block whose candidates are all kept by others
 * keeps none (it is shown as added).
 */
function pairBlocks(document: Document, changes: readonly Change[]): Map<Change, Element> {
  const pairs: { change: Change; candidate: Element; ratio: number; order: number }[] = [];
  const texts = new Map<Element, string>();
  const textOf = (element: Element): string => {
    let text = texts.get(element);
    if (text === undefined) {
      text = readableText(document, element);
      texts.set(element, text);
    }
    return text;
  };
  changes.forEach((change) => {
    if (!change.inHunk) return;
    const current = textOf(change.block);
    for (const candidate of change.candidates) {
      pairs.push({ change, candidate, ratio: sharedWordRatio(textOf(candidate), current), order: pairs.length });
    }
  });
  pairs.sort((first, second) => second.ratio - first.ratio || first.order - second.order);
  const kept = new Map<Change, Element>();
  const taken = new Set<Element>();
  for (const pair of pairs) {
    if (kept.has(pair.change) || taken.has(pair.candidate)) continue;
    kept.set(pair.change, pair.candidate);
    taken.add(pair.candidate);
  }
  return kept;
}

/** Wraps the character ranges of a text node in `<span data-okf-sbs-word>`. */
function markWords(document: Document, node: Text, ranges: readonly { start: number; end: number }[], kind: string): void {
  if (ranges.length === 0 || !node.parentNode) return;
  const text = node.data;
  const fragment = document.createDocumentFragment();
  let position = 0;
  for (const range of ranges) {
    if (range.start > position) fragment.appendChild(document.createTextNode(text.slice(position, range.start)));
    const word = document.createElement("span");
    word.setAttribute("data-okf-sbs-word", kind);
    word.textContent = text.slice(range.start, range.end);
    fragment.appendChild(word);
    position = range.end;
  }
  if (position < text.length) fragment.appendChild(document.createTextNode(text.slice(position)));
  node.parentNode.replaceChild(fragment, node);
}

/**
 * The side-by-side diff of changed blocks (read mode). The toolbar button turns it on; the host then
 * sends the text at the last commit rendered like the page (`setBaseline`) with the line hunks
 * between it and the shown text. Each block that changed is replaced by a card, which holds the
 * block as it was on the left and as it is on the right, with the removed and added words marked;
 * an added block has an empty left side and a removed block comes back with an empty right side.
 * The original blocks stay in the page, hidden by CSS while their card shows, so the source mapping,
 * the green bars and a content patch work as before. The state is the attribute
 * `data-sphinx-preview-sbs` ("on" / "off") on `<html>`, which the CSS follows. The button is
 * disabled in edit mode, where no card is made.
 */
export function installSideBySide(
  document: Document,
  vscode: { postMessage(message: unknown): void },
  context: SideBySideContext,
  onLayoutChange: () => void,
): {
  setBaseline(message: { html: string; hunks: readonly LineHunk[]; revision: number; available: boolean }): void;
  toggleSingle(target: ChangeTarget): void;
  apply(): void;
  sync(): void;
  on(): boolean;
} {
  const button = document.querySelector("[data-sphinx-preview-sbs-toggle]");
  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-008
  // The panel's choice: a page loaded for another document of the panel starts in the mode the reader left.
  let on = context.initialSideBySide === true;
  let baseline: Baseline | undefined;

  const editing = (): boolean => document.documentElement.getAttribute("data-sphinx-preview-edit-mode") === "on";
  // preview.showIncomingChanges off (set by the host, see incomingChanges.ts): no card and no message.
  const disabled = (): boolean => document.documentElement.getAttribute("data-okf-incoming-changes") === "false";

  // What the diff put in the page, so taking it back never searches the page (and works after a patch).
  let cards: Element[] = [];
  let replaced: Element[] = [];

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-236
  // The message of a document with no comparison: one element at the top of the content, never copied.
  let message: Element | undefined;

  /**
   * Puts the message at the top of the content when it is due and takes it back when it is not; true when
   * the page changed. A message already in place stays as it is (a status region says it once).
   */
  const showUnavailable = (): boolean => {
    const main = document.getElementById(CONTENT_ID);
    const due = on && main && !editing() && !disabled() && baseline && !baseline.available && baseline.revision === context.revision;
    if (!due) {
      const had = message !== undefined;
      message?.remove();
      message = undefined;
      return had;
    }
    if (message && message.parentNode === main && main.firstChild === message) return false;
    if (!message) {
      message = document.createElement("div");
      message.setAttribute(UNAVAILABLE, "");
      message.setAttribute("role", "status");
      message.textContent = UNAVAILABLE_TEXT;
    }
    main.insertBefore(message, main.firstChild);
    return true;
  };

  const clear = (): boolean => {
    const had = cards.length > 0 || replaced.length > 0;
    cards.forEach((card) => card.remove());
    replaced.forEach((element) => element.removeAttribute(REPLACED));
    cards = [];
    replaced = [];
    return had;
  };

  const side = (kind: "base" | "current", blocks: readonly Element[]): HTMLElement => {
    const element = document.createElement("div");
    element.setAttribute("data-okf-sbs-side", kind);
    element.setAttribute("data-okf-sbs-label", kind === "base" ? "Last commit" : "Now");
    for (const block of blocks) element.appendChild(copyOf(block));
    return element;
  };

  const card = (kind: "changed" | "added" | "removed", before: readonly Element[], after: readonly Element[]): HTMLElement => {
    const element = document.createElement("div");
    element.setAttribute(CARD, kind);
    element.setAttribute("role", "group");
    element.setAttribute("aria-label", "Change since the last commit: the last commit on the left, now on the right");
    const left = side("base", before);
    const right = side("current", after);
    element.appendChild(left);
    element.appendChild(right);
    if (before.length > 0 && after.length > 0) {
      const leftNodes = textNodesOf(document, Array.from(left.children));
      const rightNodes = textNodesOf(document, Array.from(right.children));
      const diff = diffSegments(leftNodes.map((node) => node.data), rightNodes.map((node) => node.data));
      leftNodes.forEach((node, index) => markWords(document, node, diff.removed[index], "removed"));
      rightNodes.forEach((node, index) => markWords(document, node, diff.added[index], "added"));
    }
    return element;
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-222
  // The card of one block or removal, opened by a click on its bar or marker while the global diff is off.
  let single: ChangeTarget | undefined;

  const render = (): void => {
    const main = document.getElementById(CONTENT_ID);
    const only = on ? undefined : single;
    if ((!on && !only) || !main || editing() || disabled() || !baseline || baseline.revision !== context.revision
      || !baseline.available || baseline.hunks.length === 0) return;
    const { hunks, content } = baseline;
    // One removal: its hunk only. One block: the cards of the blocks that hold it or lie inside it.
    const wanted = only && "removed" in only
      ? hunks.filter((hunk) => hunk.end < hunk.start && hunk.start === only.removed.start && hunk.baseStart === only.removed.baseStart)
      : hunks;
    const cardOf = new Map<Element, HTMLElement>();
    const changes: Change[] = [];
    const spans: LineSpan[] = [];
    for (const block of blocksOf(main, (span) => spanChanged(span, wanted))) {
      if (only && "element" in only && !block.contains(only.element) && !only.element.contains(block)) continue;
      const span = spanOf(block);
      if (!span) continue;
      spans.push(span);
      const base = baseSpanOf(span, hunks);
      const candidates = base.end >= base.start
        ? blocksOf(content, (other) => other.start <= base.end && other.end >= base.start)
        : [];
      const inHunk = hunks.some((hunk) => hunk.end >= hunk.start && hunk.start <= span.start && span.end <= hunk.end);
      changes.push({ block, candidates, inHunk });
    }
    // A hunk can hold several last-commit blocks: a block inside it keeps the most similar one on its
    // left, the others come back as removed blocks, before or after its card in their source order.
    const kept = pairBlocks(document, changes);
    const shown = new Set<Element>(kept.values());
    const lineOf = (element: Element): number => spanOf(element)?.start ?? 0;
    for (const change of changes) {
      const { block } = change;
      const before = change.inHunk ? kept.get(change) : undefined;
      const left = change.inHunk ? (before ? [before] : []) : change.candidates;
      const element = card(left.length === 0 ? "added" : "changed", left, [block]);
      block.parentNode?.insertBefore(element, block);
      block.setAttribute(REPLACED, "");
      replaced.push(block);
      cards.push(element);
      cardOf.set(block, element);
      if (!before) continue;
      // The cards after it go before what follows the (hidden) original block.
      const following = block.nextElementSibling;
      for (const other of change.candidates) {
        if (shown.has(other)) continue;
        shown.add(other);
        const removed = card("removed", [other], []);
        block.parentNode?.insertBefore(removed, lineOf(other) < lineOf(before) ? element : following);
        cards.push(removed);
      }
    }
    // Removed blocks come back where they were, unless a changed block holds the removal.
    for (const hunk of only && "element" in only ? [] : wanted) {
      if (hunk.end >= hunk.start || hunk.baseEnd < hunk.baseStart) continue;
      if (spans.some((span) => span.start < hunk.start && hunk.start <= span.end)) continue;
      const before = blocksOf(content, (other) => other.start <= hunk.baseEnd && other.end >= hunk.baseStart);
      if (before.length === 0) continue;
      const next = Array.from(main.querySelectorAll("[data-line]")).find((element) =>
        Number(element.getAttribute("data-line")) >= hunk.start && !element.closest(EXCLUDED));
      const anchor = next ? lift(next) : undefined;
      const element = card("removed", before, []);
      const target = anchor ? cardOf.get(anchor) ?? anchor : undefined;
      if (target?.parentNode) target.parentNode.insertBefore(element, target);
      else main.appendChild(element);
      cards.push(element);
    }
    if (only) {
      // The cards of a single block stay while the global diff is off: the bar shows them and a
      // second click closes them.
      cards.forEach((card) => card.setAttribute(CARD_SINGLE, ""));
      replaced.forEach((block) => block.setAttribute(REPLACED, "single"));
      if (cards.length === 0) single = undefined;
    }
  };

  const draw = (): void => {
    const hadCards = clear();
    const messaged = showUnavailable();
    render();
    if (hadCards || cards.length > 0 || messaged) onLayoutChange();
  };

  /** The page content changed or the mode switched: a single card was made for text that may be gone. */
  const apply = (): void => {
    if (!on) single = undefined;
    draw();
  };

  const sameTarget = (first: ChangeTarget, second: ChangeTarget): boolean => "element" in first
    ? "element" in second && first.element === second.element
    : "removed" in second && first.removed.start === second.removed.start && first.removed.baseStart === second.removed.baseStart;

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-222
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !single) return;
    single = undefined;
    draw();
  });

  const label = (): string => editing()
    ? "Side-by-side changes (not available in edit mode)"
    : on ? "Hide side-by-side changes since last commit" : "Show side-by-side changes since last commit";

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-008
  const paint = (): void => {
    document.documentElement.setAttribute("data-sphinx-preview-sbs", on ? "on" : "off");
    if (button) {
      const text = label();
      button.setAttribute("aria-pressed", on ? "true" : "false");
      button.setAttribute("aria-label", text);
      button.setAttribute("title", text);
      button.setAttribute("data-tooltip", text);
      if (editing()) button.setAttribute("disabled", "");
      else button.removeAttribute("disabled");
    }
  };

  const sync = (): void => {
    paint();
    apply();
  };

  const post = (): void => vscode.postMessage({
    type: "previewSideBySideChanged",
    documentId: context.documentId,
    revision: context.revision,
    requestId: context.requestId,
    on,
  });

  paint();
  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-008
  button?.addEventListener("click", () => {
    if (editing()) return;
    on = !on;
    sync();
    post();
  });

  return {
    // @implements_req SwRS-MDOKFSTUDIO-REVIEW-009
    setBaseline(message) {
      if (!on && !single) {
        // A page the reader turned off while the host still sends it: tell the host.
        post();
        return;
      }
      const template = document.createElement("template");
      template.innerHTML = message.available ? message.html : "";
      baseline = {
        revision: message.revision,
        available: message.available,
        hunks: message.available ? message.hunks : [],
        content: template.content,
      };
      draw();
      // Nothing differs any more (or the card cannot be made): the click leaves nothing open.
      if (single && cards.length === 0) single = undefined;
    },
    // @implements_req SwRS-MDOKFSTUDIO-REVIEW-222
    toggleSingle(target) {
      if (editing() || on) return;
      // A bar whose card is not showing (cleared by a content change, or never answered) opens again.
      if (single && cards.length > 0 && sameTarget(single, target)) {
        single = undefined;
        draw();
        return;
      }
      // The baseline of an earlier card may be out of date (a commit): ask the host again.
      baseline = undefined;
      single = target;
      draw();
      vscode.postMessage({
        type: "previewBaselineRequested",
        documentId: context.documentId,
        revision: context.revision,
        requestId: context.requestId,
      });
    },
    apply,
    sync,
    on: () => on,
  };
}
