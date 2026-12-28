/**
 * The inline edit actions of the palette: emphasis and strikethrough, TODO and thread comments,
 * MyST roles (sub, sup, label, ref, doc, kbd) and emoji.
 */

import { markerText, serializeThreadBlock, threadTag } from "../../core/comments/inFileFormat";
import { isGluedSingleTilde } from "../../core/syntax/gluedTilde";
import { isSpace, isWordChar, touchedLines, validSelection } from "./editActionHelpers";
import type { EditActionContext } from "./editActions";
import type { TextEdit } from "./textEditing";

// @implements_req SwRS-MDOKFSTUDIO-EDIT-129
/**
 * Toggles an inline `*` marker pair (`*` italic, `**` bold) around the selection. A run of `n`
 * asterisks around the content holds bold when `n >= 2` and italic when `n` is odd, so
 * `***x***` carries both and each toggle removes only its own share.
 */
export function toggleAsterisks(ctx: EditActionContext, width: number): TextEdit | undefined {
  const { value } = ctx;
  const selectionStart = ctx.selectionStart;
  const selectionEnd = ctx.selectionEnd;
  if (selectionStart < 0 || selectionEnd > value.length || selectionStart > selectionEnd) {
    return undefined;
  }
  const marker = "*".repeat(width);

  // Content range: the selection without surrounding whitespace.
  let start = selectionStart;
  let end = selectionEnd;
  while (start < end && isSpace(value.charAt(start))) start += 1;
  while (end > start && isSpace(value.charAt(end - 1))) end -= 1;
  if (start === end) {
    start = selectionStart;
    end = selectionStart;
  }
  const collapsed = selectionStart === selectionEnd;
  if (collapsed) {
    // Detect the markers around the word at the caret; a caret outside a word uses the caret.
    let wordStart = start;
    let wordEnd = end;
    while (wordStart > 0 && isWordChar(value.charAt(wordStart - 1))) wordStart -= 1;
    while (wordEnd < value.length && isWordChar(value.charAt(wordEnd))) wordEnd += 1;
    start = wordStart;
    end = wordEnd;
  }

  // Asterisk runs flanking the content, whether they lie inside or outside the selection.
  let contentStart = start;
  let contentEnd = end;
  const inner = value.slice(start, end);
  if (inner.length > 0 && /[^*]/u.test(inner)) {
    while (value.charAt(contentStart) === "*") contentStart += 1;
    while (value.charAt(contentEnd - 1) === "*") contentEnd -= 1;
  }
  let runStart = contentStart;
  while (runStart > 0 && value.charAt(runStart - 1) === "*") runStart -= 1;
  let runEnd = contentEnd;
  while (runEnd < value.length && value.charAt(runEnd) === "*") runEnd += 1;
  const content = value.slice(contentStart, contentEnd);
  const flanked =
    content.length === 0 ||
    (!isSpace(content.charAt(0)) && !isSpace(content.charAt(content.length - 1)));
  const run = flanked ? Math.min(contentStart - runStart, runEnd - contentEnd) : 0;
  const present = width === 2 ? run >= 2 : run % 2 === 1;
  // A selection that cuts into a marker run on one side only would produce garbled markup.
  if (!present && !collapsed && flanked) {
    const leftRun = contentStart - runStart;
    const rightRun = runEnd - contentEnd;
    if (Math.min(leftRun, rightRun) === 0 && Math.max(leftRun, rightRun) > 0) return undefined;
  }

  if (present) {
    const from = contentStart - width;
    const to = contentEnd + width;
    const selectionFrom = from;
    if (collapsed) {
      const caret = Math.max(from, selectionStart - width);
      const bounded = Math.min(caret, from + content.length);
      return {
        start: from,
        end: to,
        text: content,
        selectionStart: bounded,
        selectionEnd: bounded,
      };
    }
    return {
      start: from,
      end: to,
      text: content,
      selectionStart: selectionFrom,
      selectionEnd: selectionFrom + content.length,
    };
  }

  if (collapsed) {
    return {
      start: selectionStart,
      end: selectionStart,
      text: marker + marker,
      selectionStart: selectionStart + width,
      selectionEnd: selectionStart + width,
    };
  }
  const wrapStart = start;
  const wrapEnd = end;
  return {
    start: wrapStart,
    end: wrapEnd,
    text: marker + value.slice(wrapStart, wrapEnd) + marker,
    selectionStart: wrapStart + width,
    selectionEnd: wrapEnd + width,
  };
}

const TODO_OPEN = "<!-- TODO: ";

const COMMENT_CLOSE = " -->";

const TODO_LINE = /^([ \t]*)<!--[ \t]*TODO:[ \t]?(.*?)[ \t]?-->[ \t]*$/u;

const COMMENT_OPEN = "<!-- ";

/**
 * A line that is one plain comment. A TODO or THREAD comment is not plain: Ctrl+/ leaves it alone
 * instead of stripping the comment marks and leaving the word behind.
 */
const COMMENT_LINE = /^([ \t]*)<!--(?![ \t]*(?:TODO|THREAD)\b)[ \t]?(.*?)[ \t]?-->[ \t]*$/iu;

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-028
/**
 * Toggles `<!-- TODO: … -->` around each non-blank line touched by the selection: when every
 * such line is already wrapped they are unwrapped, otherwise the unwrapped ones are wrapped.
 * A blank line gets an empty comment with the caret inside.
 */
export function toggleTodo(ctx: EditActionContext): TextEdit | undefined {
  return toggleLineComments(ctx, TODO_OPEN, TODO_LINE);
}

// @implements_req SwRS-MDOKFSTUDIO-EDIT-123
/**
 * Toggles a plain `<!-- … -->` around each non-blank line touched by the selection, like a code
 * editor's Toggle Line Comment: when every such line is already a plain comment they are
 * unwrapped, otherwise the other lines are wrapped. A TODO or THREAD comment line is left alone.
 */
export function toggleComment(ctx: EditActionContext): TextEdit | undefined {
  return toggleLineComments(ctx, COMMENT_OPEN, COMMENT_LINE);
}

function toggleLineComments(ctx: EditActionContext, open: string, commentLine: RegExp): TextEdit | undefined {
  const { value, selectionStart, selectionEnd } = ctx;
  if (selectionStart < 0 || selectionEnd > value.length || selectionStart > selectionEnd) {
    return undefined;
  }
  const firstStart = value.lastIndexOf("\n", selectionStart - 1) + 1;
  // A non-empty selection that ends at a line start does not include that last line.
  const probe =
    selectionEnd > selectionStart && value.charAt(selectionEnd - 1) === "\n"
      ? selectionEnd - 1
      : selectionEnd;
  const lastBreak = value.indexOf("\n", probe);
  const lastEnd = lastBreak === -1 ? value.length : lastBreak;
  const lines = value.slice(firstStart, lastEnd).split("\n");

  if (lines.length === 1 && lines[0].trim() === "") {
    const indent = lines[0];
    const caret = firstStart + indent.length + open.length;
    return {
      start: firstStart,
      end: lastEnd,
      text: indent + open + COMMENT_CLOSE,
      selectionStart: caret,
      selectionEnd: caret,
    };
  }

  // A line holding `-->` would end the comment early; such lines are never wrapped.
  const wrappable = (line: string): boolean => commentLine.test(line) || !line.includes("-->");
  const filled = lines.filter((line) => line.trim() !== "");
  const unwrap = filled.length > 0 && filled.every((line) => commentLine.test(line));
  const out = lines.map((line) => {
    if (line.trim() === "") return line;
    const wrapped = commentLine.exec(line);
    if (unwrap) return wrapped![1] + wrapped![2];
    if (wrapped || !wrappable(line)) return line;
    const indent = /^[ \t]*/u.exec(line)![0];
    return indent + open + line.slice(indent.length).trimEnd() + COMMENT_CLOSE;
  });
  const text = out.join("\n");
  if (text === lines.join("\n")) return undefined;

  if (selectionStart === selectionEnd && lines.length === 1) {
    const indentLength = /^[ \t]*/u.exec(lines[0])![0].length;
    const column = selectionStart - firstStart;
    const shift = unwrap ? -open.length : open.length;
    const next = Math.max(indentLength, Math.min(column + shift, out[0].length));
    const caret = firstStart + (column < indentLength ? column : next);
    return { start: firstStart, end: lastEnd, text, selectionStart: caret, selectionEnd: caret };
  }
  return {
    start: firstStart,
    end: lastEnd,
    text,
    selectionStart: firstStart,
    selectionEnd: firstStart + text.length,
  };
}

/** The start of an HTML block that only its closing tag ends, a blank line does not (CommonMark). */
const RAW_HTML_START = /^(?:[ \t>]|[-+*] |\d{1,9}[.)] )*<(?:pre|script|style|textarea)(?=[ \t>]|$)/iu;
const RAW_HTML_END = /<\/(?:pre|script|style|textarea)>/iu;

/** Whether a fence, a math block, a raw HTML block or an HTML comment of `text` is still open at its end. */
function leavesBlockOpen(text: string): boolean {
  let fence: string | undefined;
  let rawHtml = false;
  for (const line of text.split("\n")) {
    if (rawHtml) {
      rawHtml = !RAW_HTML_END.test(line);
      continue;
    }
    const found = /^[ \t>]*(`{3,}|~{3,}|:{3,}|\$\$)(.*)$/u.exec(line);
    if (fence === undefined) {
      // "$$x$$" opens and closes on its line.
      if (found && !(found[1] === "$$" && found[2]!.includes("$$"))) fence = found[1];
      else if (!found) rawHtml = RAW_HTML_START.test(line) && !RAW_HTML_END.test(line);
    } else if (found && found[1]![0] === fence[0] && found[1]!.length >= fence.length && found[2]!.trim() === "") {
      fence = undefined;
    }
  }
  return fence !== undefined || rawHtml || text.lastIndexOf("<!--") > text.lastIndexOf("-->");
}

/**
 * What a new thread of the text box surrounds: its text without the thread blocks that follow it
 * (`passage`), and those blocks. `undefined` when there is no block to surround: nothing is
 * written, or a block is left open that would take the markers in. A slash query on the caret line
 * is not text.
 */
export function threadRange(value: string, caret?: number): { passage: string; blocks: string } | undefined {
  let text = value;
  if (caret !== undefined) {
    const from = value.lastIndexOf("\n", caret - 1) + 1;
    if (/^[ \t]*\/[A-Za-z-]*$/u.test(value.slice(from, caret))) text = value.slice(0, from) + value.slice(caret);
  }
  let passage = text.trimEnd();
  let blocks = "";
  while (passage.endsWith("-->")) {
    const open = passage.lastIndexOf("<!--");
    if (open < 0 || threadTag(passage.slice(open + 4, -3))?.kind !== "thread") break;
    blocks = "\n\n" + passage.slice(open) + blocks;
    passage = passage.slice(0, open).trimEnd();
  }
  return passage.trim() === "" || leavesBlockOpen(passage) ? undefined : { passage, blocks };
}

/** What `holdsWholeBlock` reads of a rendered element. */
export interface RenderedElement {
  readonly id: string;
  readonly tagName: string;
  readonly parentElement: RenderedElement | null;
  readonly previousElementSibling: RenderedElement | null;
  getAttribute(name: string): string | null;
  querySelectorAll(selector: string): Iterable<RenderedElement> | ArrayLike<RenderedElement>;
}

// @implements_req SwRS-MDOKFSTUDIO-EDIT-092
/**
 * Whether the editor of the rendered `block` holds a whole Markdown block of the document, so that a
 * thread written around its text keeps the page. Not so inside a directive or the footnotes (the
 * thread block would be written inside them), nor under a label line, which the editor does not hold
 * and the start marker would part from its block.
 */
export function holdsWholeBlock(block: RenderedElement): boolean {
  const outer = block.parentElement?.tagName === "PRE" ? block.parentElement : block;
  if (outer.parentElement?.id !== "sphinx-myst-preview-content") return false;
  if (block.getAttribute("data-okf-properties") !== null) return false;
  const line = Number(block.getAttribute("data-sphinx-source-line"));
  const labelled = Array.from(block.querySelectorAll("[data-okf-label-line]"))
    .some((anchor) => Number(anchor.getAttribute("data-okf-label-line")) < line);
  if (labelled) return false;
  // The anchor of a label above a list, a table or a directive is a row of its own before it.
  for (let before = outer.previousElementSibling; before; before = before.previousElementSibling) {
    if (before.getAttribute("class") === "okf-anchor-row") return false;
    if (before.getAttribute("data-sphinx-source-line") !== null) break;
  }
  return true;
}

/** A new thread ID or message ID of the page. */
function newThreadId(prefix: "t_" | "c_"): string {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return prefix + Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

// @implements_req SwRS-MDOKFSTUDIO-EDIT-092
/**
 * Writes a review thread of the file around the text of the block editor: the start marker on the
 * line before it, the end marker on the line after it, then the thread block, with the first message
 * started by `threadAuthor` (the Git user) and the caret on its empty text line. `undefined` when
 * there is no block to surround (`threadRange`).
 */
export function insertThread(
  ctx: EditActionContext,
  threadAuthor?: string,
): { edit: TextEdit; threadId: string; commentId: string } | undefined {
  if (!validSelection(ctx)) return undefined;
  const range = threadRange(ctx.value);
  if (!range) return undefined;
  const threadId = newThreadId("t_");
  const commentId = newThreadId("c_");
  const comment = { id: commentId, author: threadAuthor ?? "", createdAt: new Date().toISOString(), body: "" };
  // A table or an HTML block would take a marker on the next line into itself.
  const gap = /^[ \t]*[|<]|^[ \t]|\n[ \t]*[|<][^\n]*$/u.test(range.passage) ? "\n\n" : "\n";
  const head = markerText(threadId, "start") + gap + range.passage + gap + markerText(threadId, "end")
    + range.blocks + "\n\n";
  const block = serializeThreadBlock(threadId, false, [comment], "\n");
  const caret = head.length + block.indexOf("\n\n</comment>") + 1;
  return {
    edit: { start: 0, end: ctx.value.length, text: head + block, selectionStart: caret, selectionEnd: caret },
    threadId,
    commentId,
  };
}

/** Whether the tilde at `index` of `value` strikes: not a single one glued between two letters or digits. */
function strikes(value: string, index: number): boolean {
  return !isGluedSingleTilde(value, index);
}

/** The number of tildes ending at `end` (going left) and starting at `start` (going right). */
function tildesBefore(value: string, end: number): number {
  let count = 0;
  while (end - count > 0 && value.charAt(end - count - 1) === "~") count += 1;
  return count;
}

function tildesAfter(value: string, start: number): number {
  let count = 0;
  while (start + count < value.length && value.charAt(start + count) === "~") count += 1;
  return count;
}

/**
 * The text `start`..`end` between two single tildes (the tildes outside it, or at its two ends when the
 * selection holds them), at least one glued (`isGluedSingleTilde`): one tilde is added to each, so both
 * are pairs and the text is struck. The caret or selection stays on the same text.
 */
function singleTildesToPairs(
  value: string,
  start: number,
  end: number,
  caretAt: number,
  collapsed: boolean,
): TextEdit | undefined {
  let open = -1;
  let close = -1;
  if (tildesBefore(value, start) === 1 && tildesAfter(value, end) === 1 && start < end) {
    open = start - 1;
    close = end;
  } else if (!collapsed && end - start >= 3 && value.charAt(start) === "~" && value.charAt(end - 1) === "~"
    && tildesAfter(value, start) === 1 && tildesBefore(value, end) === 1
    && tildesBefore(value, start) === 0 && tildesAfter(value, end) === 0) {
    open = start;
    close = end - 1;
  } else {
    return undefined;
  }
  if (!isGluedSingleTilde(value, open) && !isGluedSingleTilde(value, close)) return undefined;
  const content = value.slice(open + 1, close);
  if (collapsed) {
    return { start: open, end: close + 1, text: `~~${content}~~`, selectionStart: caretAt + 1, selectionEnd: caretAt + 1 };
  }
  return { start: open, end: close + 1, text: `~~${content}~~`, selectionStart: open + 2, selectionEnd: open + 2 + content.length };
}

// @implements_req SwRS-MDOKFSTUDIO-EDIT-129
// @implements_req SwRS-MDOKFSTUDIO-GFM-014
/**
 * Toggles a `~~` pair around the selection or the word at the caret. A text already struck with a
 * single `~` pair (GFM strikes one or two tildes) loses its single tildes instead of getting two more.
 * A text between two single tildes of which at least one is glued between two letters or digits
 * (`5~10~20`, `~x~y`, `a~x~ b`) does not strike as written: one tilde is added to each, so both become
 * pairs and the text is struck. A press always strikes.
 */
export function toggleStrikethrough(ctx: EditActionContext): TextEdit | undefined {
  const { value, selectionStart, selectionEnd } = ctx;
  if (!validSelection(ctx)) return undefined;
  const marker = "~~";
  const collapsed = selectionStart === selectionEnd;
  let start = selectionStart;
  let end = selectionEnd;
  while (start < end && isSpace(value.charAt(start))) start += 1;
  while (end > start && isSpace(value.charAt(end - 1))) end -= 1;
  if (start === end) {
    start = selectionStart;
    end = selectionStart;
  }
  if (collapsed) {
    while (start > 0 && isWordChar(value.charAt(start - 1))) start -= 1;
    while (end < value.length && isWordChar(value.charAt(end))) end += 1;
  }
  const selected = value.slice(start, end);
  const inside = tildesAfter(selected, 0);
  if (inside >= 1 && inside <= 2 && selected.length >= 2 * inside && tildesBefore(selected, selected.length) === inside
    && (inside === 2 || (strikes(value, start) && strikes(value, end - 1)))) {
    // Markers inside the selection.
    const content = value.slice(start + inside, end - inside);
    return {
      start,
      end,
      text: content,
      selectionStart: start,
      selectionEnd: start + content.length,
    };
  }
  const around = tildesBefore(value, start);
  if (around >= 1 && around <= 2 && tildesAfter(value, end) === around
    && (around === 2 || (strikes(value, start - 1) && strikes(value, end)))) {
    const content = value.slice(start, end);
    if (collapsed) {
      const caret = Math.max(start - around, selectionStart - around);
      return { start: start - around, end: end + around, text: content, selectionStart: caret, selectionEnd: caret };
    }
    return {
      start: start - around,
      end: end + around,
      text: content,
      selectionStart: start - around,
      selectionEnd: start - around + content.length,
    };
  }
  const pairs = singleTildesToPairs(value, start, end, selectionStart, collapsed);
  if (pairs) return pairs;
  if (collapsed) {
    return {
      start: selectionStart,
      end: selectionStart,
      text: marker + marker,
      selectionStart: selectionStart + 2,
      selectionEnd: selectionStart + 2,
    };
  }
  return {
    start,
    end,
    text: marker + value.slice(start, end) + marker,
    selectionStart: start + 2,
    selectionEnd: end + 2,
  };
}

/** The number of backticks ending at `end` (going left). */
function ticksBefore(value: string, end: number): number {
  let count = 0;
  while (end - count > 0 && value.charAt(end - count - 1) === "`") count += 1;
  return count;
}

/** The number of backticks starting at `start` (going right). */
function ticksAfter(value: string, start: number): number {
  let count = 0;
  while (start + count < value.length && value.charAt(start + count) === "`") count += 1;
  return count;
}

/** The smallest backtick run length that no run of `text` has, so the span cannot end early. */
function freeFenceLength(text: string): number {
  const used = new Set<number>();
  for (const run of text.match(/`+/gu) ?? []) used.add(run.length);
  let length = 1;
  while (used.has(length)) length += 1;
  return length;
}

/** The code span text without the one space CommonMark strips on each side of a padded span. */
function unpad(text: string): string {
  return text.length >= 2 && text.startsWith(" ") && text.endsWith(" ") && text.trim() !== ""
    ? text.slice(1, -1)
    : text;
}

// @implements_req SwRS-MDOKFSTUDIO-EDIT-129
/**
 * Toggles an inline code span around the selection or the word at the caret. The selection that
 * holds a backtick gets a longer run of backticks, padded with one space on each side when the text
 * starts or ends with a backtick, so the code text stays the same. With no word at the caret the two
 * backticks are inserted and the caret goes between them.
 */
export function toggleInlineCode(ctx: EditActionContext): TextEdit | undefined {
  const { value, selectionStart, selectionEnd } = ctx;
  if (!validSelection(ctx)) return undefined;
  const collapsed = selectionStart === selectionEnd;
  let start = selectionStart;
  let end = selectionEnd;
  while (start < end && isSpace(value.charAt(start))) start += 1;
  while (end > start && isSpace(value.charAt(end - 1))) end -= 1;
  if (start === end) {
    start = selectionStart;
    end = selectionStart;
  }
  if (collapsed) {
    while (start > 0 && isWordChar(value.charAt(start - 1))) start -= 1;
    while (end < value.length && isWordChar(value.charAt(end))) end += 1;
  }
  const selected = value.slice(start, end);
  const inside = ticksAfter(selected, 0);
  const innerRuns = new Set((selected.slice(inside, selected.length - inside).match(/`+/gu) ?? []).map((run) => run.length));
  if (inside > 0 && selected.length > 2 * inside && ticksBefore(selected, selected.length) === inside
    && !innerRuns.has(inside)) {
    // The span is inside the selection: take its backticks (and padding) off.
    const content = unpad(selected.slice(inside, selected.length - inside));
    return { start, end, text: content, selectionStart: start, selectionEnd: start + content.length };
  }
  // The span around the selection, its content optionally padded by one space on each side.
  const padded = value.charAt(start - 1) === " " && value.charAt(end) === " " ? 1 : 0;
  for (const pad of padded ? [1, 0] : [0]) {
    const around = ticksBefore(value, start - pad);
    // Without padding, a backtick at the edge of the selection would belong to the run.
    const edgeTick = pad === 0 && (selected.startsWith("`") || selected.endsWith("`"));
    if (around > 0 && ticksAfter(value, end + pad) === around && (start < end || collapsed) && !edgeTick) {
      const from = start - pad - around;
      const caret = collapsed ? Math.max(from, selectionStart - around - pad) : from;
      return {
        start: from,
        end: end + pad + around,
        text: selected,
        selectionStart: caret,
        selectionEnd: collapsed ? caret : from + selected.length,
      };
    }
  }
  // A bare backtick beside it may belong to another span: a new run would merge with it.
  if (value.charAt(start - 1) === "`" || value.charAt(end) === "`") return undefined;
  if (start === end) {
    return { start, end, text: "``", selectionStart: start + 1, selectionEnd: start + 1 };
  }
  const fence = "`".repeat(freeFenceLength(selected));
  const pad = selected.startsWith("`") || selected.endsWith("`") ? " " : "";
  return {
    start,
    end,
    text: fence + pad + selected + pad + fence,
    selectionStart: start + fence.length + pad.length,
    selectionEnd: end + fence.length + pad.length,
  };
}

// @implements_req SwRS-MDOKFSTUDIO-EDIT-129
/** Wraps the selection in a MyST role (`{sub}` or `{sup}`); empty puts the caret between the quotes. */
export function wrapRole(ctx: EditActionContext, role: string): TextEdit | undefined {
  if (!validSelection(ctx)) return undefined;
  const selected = ctx.value.slice(ctx.selectionStart, ctx.selectionEnd);
  if (selected.includes("`") || selected.includes("\n")) return undefined;
  const open = "{" + role + "}`";
  const caret = ctx.selectionStart + open.length;
  return {
    start: ctx.selectionStart,
    end: ctx.selectionEnd,
    text: open + selected + "`",
    selectionStart: caret,
    selectionEnd: caret + selected.length,
  };
}

// @implements_req SwRS-MDOKFSTUDIO-EDIT-099
/** Writes `(label-name)=` above the first line of the text, the name selected; refuses a second one. */
export function insertLabel(ctx: EditActionContext): TextEdit | undefined {
  if (!validSelection(ctx)) return undefined;
  const lead = (/^(?:[ \t]*\n)*/u.exec(ctx.value) ?? [""])[0].length;
  if (/^\([^()\n]+\)=[ \t]*(?:\n|$)/u.test(ctx.value.slice(lead))) return undefined;
  return {
    start: lead,
    end: lead,
    text: "(label-name)=\n",
    selectionStart: lead + 1,
    selectionEnd: lead + 11,
  };
}

/** A MyST role argument: one line, no backtick or angle bracket, bounded. */
export const roleArgument = (value: string | undefined): value is string =>
  value !== undefined && value.length > 0 && value.length <= 200 && !/[`<>\r\n]/u.test(value);

// @implements_req SwRS-MDOKFSTUDIO-EDIT-101
// @implements_req SwRS-MDOKFSTUDIO-EDIT-102
/**
 * Inserts `{role}` with the chosen target. A selection on one line becomes the link text
 * (`{ref}`text <target>``); without one the target is the text.
 */
export function insertTargetRole(ctx: EditActionContext, role: string, textAllowed: boolean): TextEdit | undefined {
  if (!validSelection(ctx) || !roleArgument(ctx.arg)) return undefined;
  const selected = ctx.value.slice(ctx.selectionStart, ctx.selectionEnd);
  if (/[`<>\r\n]/u.test(selected)) return undefined;
  const body = textAllowed && selected.trim() !== "" ? selected.trim() + " <" + ctx.arg + ">" : ctx.arg;
  const text = "{" + role + "}`" + body + "`";
  const caret = ctx.selectionStart + text.length;
  return { start: ctx.selectionStart, end: ctx.selectionEnd, text, selectionStart: caret, selectionEnd: caret };
}

// @implements_req SwRS-MDOKFSTUDIO-EDIT-129
/** Wraps the selection in the `{kbd}` role, or inserts a sample key with the sample selected. */
export function insertKbdRole(ctx: EditActionContext): TextEdit | undefined {
  if (!validSelection(ctx)) return undefined;
  if (ctx.selectionStart === ctx.selectionEnd) {
    const open = "{kbd}`";
    const start = ctx.selectionStart + open.length;
    return {
      start: ctx.selectionStart, end: ctx.selectionEnd, text: open + "Ctrl+K`",
      selectionStart: start, selectionEnd: start + "Ctrl+K".length,
    };
  }
  return wrapRole(ctx, "kbd");
}

// @implements_req SwRS-MDOKFSTUDIO-EDIT-129
/** Wraps the selection in `<kbd>`, removes the tags when it already has them, or inserts a sample. */
export function toggleKbd(ctx: EditActionContext): TextEdit | undefined {
  if (!validSelection(ctx)) return undefined;
  const { value, selectionStart: start, selectionEnd: end } = ctx;
  const open = "<kbd>";
  const close = "</kbd>";
  const selected = value.slice(start, end);
  if (selected.length >= open.length + close.length && selected.startsWith(open) && selected.endsWith(close)) {
    const inner = selected.slice(open.length, selected.length - close.length);
    return { start, end, text: inner, selectionStart: start, selectionEnd: start + inner.length };
  }
  if (value.slice(start - open.length, start) === open && value.slice(end, end + close.length) === close) {
    return {
      start: start - open.length,
      end: end + close.length,
      text: selected,
      selectionStart: start - open.length,
      selectionEnd: end - open.length,
    };
  }
  if (selected === "") {
    return {
      start, end, text: open + "Key" + close,
      selectionStart: start + open.length, selectionEnd: start + open.length + 3,
    };
  }
  return {
    start,
    end,
    text: open + selected + close,
    selectionStart: start + open.length,
    selectionEnd: end + open.length,
  };
}

// @implements_req SwRS-MDOKFSTUDIO-EDIT-086
/** Replaces the selection with the chosen emoji character, caret after it. */
export function insertEmoji(ctx: EditActionContext): TextEdit | undefined {
  if (!validSelection(ctx)) return undefined;
  const char = ctx.arg ?? "";
  if (char === "" || char.length > 16 || !/^[\p{Extended_Pictographic}\u200d\ufe0f]+$/u.test(char)) {
    return undefined;
  }
  const caret = ctx.selectionStart + char.length;
  return { start: ctx.selectionStart, end: ctx.selectionEnd, text: char, selectionStart: caret, selectionEnd: caret };
}
