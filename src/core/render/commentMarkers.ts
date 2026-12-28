/**
 * Comment and TODO chips.
 *
 * Raw HTML is never rendered, so an HTML comment is invisible in the preview. This stage turns a
 * comment into a small gray chip (labelled "comment") and the word TODO, or a `<!-- TODO … -->` comment, into
 * a green chip. The comment text is carried as a hast text node (never raw HTML) in a hidden body
 * that the chip's `title` mirrors; expanding it is up to the page script.
 *
 * Tool comments (`markdownlint-*`, `prettier-ignore`, `toc`, `cspell:`, `vale `) stay hidden, and so
 * does a comment that starts with a prefix the user listed (`preview.hiddenComments`).
 */

import { threadTag } from "../comments/inFileFormat";
import { parseThreadBody, type ThreadMessage } from "../comments/inlineThread";
import { commentTagTitle } from "./blockTagTitle";

export interface CommentMarkerNode {
  type: string;
  children?: CommentMarkerNode[];
  value?: string;
  position?: { start?: { line?: number }; end?: { line?: number } };
  data?: Record<string, unknown>;
}

export type CommentKind = "comment" | "todo" | "thread";

interface HastText {
  type: "text";
  value: string;
}

interface HastElement {
  type: "element";
  tagName: string;
  properties: Record<string, unknown>;
  children: Array<HastElement | HastText>;
}

const COMMENT = /^<!--([\s\S]*?)-->$/u;
const TOOL_COMMENT = /^(?:markdownlint-|prettier-ignore|toc(?![\p{L}\p{N}_])|\/toc(?![\p{L}\p{N}_])|cspell:|vale\s)/iu;
// A TODO comment: the text starts with TODO in any case, the colon and what follows are optional.
const TODO_COMMENT = /^TODO(?![\p{L}\p{N}_])/iu;
const TODO_WORD = /(?<![\p{L}\p{N}_])TODO(?![\p{L}\p{N}_])/gu;

// Nodes whose text is literal or already carries its own meaning.
const SKIP_PARENTS = new Set([
  "code", "inlineCode", "html", "link", "linkReference", "image", "imageReference",
  "crossReference", "cite", "footnoteReference", "mystRole", "mystTarget", "math", "inlineMath",
  "mystComment", "comment",
]);

// Parents whose `html` children are inline (inside a line of prose) rather than a block.
const PHRASING_PARENTS = new Set([
  "paragraph", "heading", "tableCell", "emphasis", "strong", "delete", "mystRole",
]);

/** The trimmed comment text, or undefined when the value is not exactly one comment. */
function commentText(value: string | undefined): string | undefined {
  const match = value === undefined ? undefined : COMMENT.exec(value.trim());
  // `<!-- a --> <!-- b -->` matches lazily as one comment only when no `-->` precedes the end.
  if (!match || match[1].includes("-->")) return undefined;
  return match[1].trim();
}

const COMMENT_GLOBAL = /<!--([\s\S]*?)-->/gu;

/**
 * The bodies of an html value made only of several comments (`<!-- a --> <!-- b -->`, which the
 * parser keeps as one html node), or undefined when it is anything else.
 */
function commentBodies(value: string | undefined): string[] | undefined {
  if (value === undefined) return undefined;
  const bodies = Array.from(value.matchAll(COMMENT_GLOBAL), (match) => match[1].trim());
  if (bodies.length < 2 || value.replace(COMMENT_GLOBAL, "").trim() !== "") return undefined;
  return bodies;
}

/** Whether an html value is only comments, which edit mode treats as blocks of their own. */
export function isCommentHtml(value: string | undefined): boolean {
  return commentText(value) !== undefined || commentBodies(value) !== undefined;
}

export function isToolComment(text: string): boolean {
  return TOOL_COMMENT.test(text);
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-024
/**
 * Whether a comment stays hidden: a tool comment, or a comment that would be a gray chip and starts
 * with an entry of `hiddenComments` (normalized: trimmed, never empty). A TODO comment and a thread
 * block keep their green chip whatever the list holds.
 */
function staysHidden(body: string, block: boolean, hiddenComments: readonly string[]): boolean {
  if (isToolComment(body)) return true;
  if (!hiddenComments.some((prefix) => body.startsWith(prefix))) return false;
  return !TODO_COMMENT.test(body) && !(block && parseThreadBody(body));
}

function text(value: string): HastText {
  return { type: "text", value };
}

function element(
  tagName: string,
  properties: Record<string, unknown>,
  children: Array<HastElement | HastText>,
): HastElement {
  return { type: "element", tagName, properties, children };
}

function chip(label: string, kind: CommentKind, title: string): HastElement {
  return element(
    "span",
    {
      className: kind === "todo"
        ? ["okf-chip", "okf-chip--todo"]
        : kind === "thread" ? ["okf-chip", "okf-chip--thread"] : ["okf-chip"],
      role: "button",
      tabIndex: 0,
      title,
      "aria-expanded": "false",
    },
    [text(label)],
  );
}

function setHast(
  node: CommentMarkerNode,
  tagName: string,
  properties: Record<string, unknown>,
  children: unknown[],
): void {
  node.data = { ...(node.data ?? {}), hName: tagName, hProperties: properties, hChildren: children };
}

function threadChipLabel(messages: ThreadMessage[]): string {
  return messages.length > 1 ? `${messages[0].author} (${messages.length})` : messages[0].author;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-029
/** A `<!-- THREAD` comment: a green chip with the first author, a body with one entry per message. */
function threadNode(
  node: CommentMarkerNode,
  messages: ThreadMessage[],
  positionProperties: Record<string, number | string>,
): void {
  const title = messages.map((message) => `${message.author} (${message.date}): ${message.text}`).join("\n");
  const entries = messages.map((message) => element("div", { className: ["okf-thread-message"] }, [
    element("div", { className: ["okf-thread-head"] }, [
      element("span", { className: ["okf-thread-author"] }, [text(message.author)]),
      element("span", { className: ["okf-thread-date"] }, [text(message.date)]),
    ]),
    element("div", { className: ["okf-thread-text"] }, [text(message.text)]),
  ]));
  const threadChip = chip(threadChipLabel(messages), "thread", title);
  setHast(
    node,
    "div",
    {
      class: "okf-comment",
      "data-okf-comment-kind": "thread",
      "data-okf-thread-count": messages.length,
      ...positionProperties,
    },
    [threadChip, element("div", { className: ["okf-comment-body"], hidden: true }, entries)],
  );
  node.type = "okfComment";
  node.value = undefined;
  node.children = [];
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-024
// @implements_req SwRS-MDOKFSTUDIO-REVIEW-003
function commentNode(
  node: CommentMarkerNode,
  body: string,
  block: boolean,
  positionProperties: Record<string, number | string>,
): void {
  const messages = block ? parseThreadBody(body) : undefined;
  if (messages) {
    threadNode(node, messages, positionProperties);
    return;
  }
  const kind: CommentKind = TODO_COMMENT.test(body) ? "todo" : "comment";
  const wrapper = block ? "div" : "span";
  setHast(
    node,
    wrapper,
    {
      class: "okf-comment",
      "data-okf-comment-kind": kind,
      ...(block ? positionProperties : {}),
    },
    [
      chip(kind === "todo" ? "TODO" : "comment", kind, body),
      element(wrapper, {
        className: ["okf-comment-body"],
        hidden: true,
        // The title edit mode shows above the opened body (stylesheet), as data and never as HTML.
        "data-okf-tag": commentTagTitle(kind === "todo"),
      }, [text(body)]),
    ],
  );
  node.type = "okfComment";
  node.value = undefined;
  node.children = [];
}

function todoChipNode(): CommentMarkerNode {
  return {
    type: "okfTodoChip",
    data: {
      hName: "span",
      hProperties: {
        class: "okf-chip okf-chip--todo",
        role: "button",
        tabIndex: 0,
        title: "TODO",
        "aria-expanded": "false",
      },
      hChildren: [text("TODO")],
    },
  };
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-025
function splitTodo(value: string): CommentMarkerNode[] | undefined {
  const parts: CommentMarkerNode[] = [];
  let offset = 0;
  for (const match of value.matchAll(TODO_WORD)) {
    if (match.index > offset) parts.push({ type: "text", value: value.slice(offset, match.index) });
    parts.push(todoChipNode());
    offset = match.index + match[0].length;
  }
  if (parts.length === 0) return undefined;
  if (offset < value.length) parts.push({ type: "text", value: value.slice(offset) });
  return parts;
}

// Parents whose `html` children are inside a line of prose, for a thread marker.
const MARKER_PHRASING_PARENTS = new Set([...PHRASING_PARENTS, "link", "linkReference", "crossReference", "definitionTerm",
  "superscript", "subscript", "abbreviation", "underline", "smallcaps", "admonitionTitle", "mystTab"]);

/** Whether a node is the hidden element of a thread marker. */
export function isThreadMarker(node: CommentMarkerNode): boolean {
  const properties = (node.data?.hProperties ?? {}) as Record<string, unknown>;
  return node.type === "okfComment" && node.data?.noSourceLine === true
    && ("data-okf-comment-start" in properties || "data-okf-comment-end" in properties);
}

/**
 * The markers of a paragraph that holds only thread markers, as block elements, else undefined. The
 * parser wraps a marker on a line of its own inside a list item in a paragraph, which renders an
 * empty paragraph that the page without the marker does not have.
 */
function markersOnly(paragraph: CommentMarkerNode): CommentMarkerNode[] | undefined {
  const children = paragraph.children ?? [];
  const markers = children.filter(isThreadMarker);
  const rest = children.filter((child) => !isThreadMarker(child));
  if (markers.length === 0 || rest.some((child) => child.type !== "text" || (child.value ?? "").trim() !== "")) return undefined;
  for (const marker of markers) marker.data = { ...marker.data, hName: "div" };
  return markers;
}

/** One `<img>` tag, as the value of an `html` node or a part of one. */
const IMG_TAG = /<img(?=[\s/>])(?:[^<>"']|"[^"]*"|'[^']*')*>/giu;

/** Whether a node is raw HTML of one `<img>` tag, written on one line, and nothing else. */
function isImageTag(node: CommentMarkerNode): boolean {
  const value = (node.value ?? "").trim();
  // Over two lines the tag is part of a paragraph, which the page without the marker keeps.
  return node.type === "html" && !value.includes("\n") && value.match(IMG_TAG)?.[0] === value;
}

/** The parsed parents that wrap their raw HTML in a paragraph themselves: a `list-table` cell is a list item. */
const PARAGRAPH_HTML_PARENTS = new Set(["listItem", "tableCell"]);

/**
 * The image and the thread markers of a paragraph that holds nothing else, as blocks, else undefined.
 * The parser lifts a paragraph that holds only an image to the bare image, and reads a line of one
 * `<img>` tag as an HTML block; a marker beside either prevents it. The paragraphs of the document
 * itself stay: the render wraps their images back. A list item and a `list-table` cell keep theirs.
 */
function imageAndMarkers(paragraph: CommentMarkerNode, parent: string): CommentMarkerNode[] | undefined {
  const children = paragraph.children ?? [];
  const rest = children.filter((child) => !isThreadMarker(child));
  if (parent === "root" || rest.length !== 1 || children.length === 1) return undefined;
  const tag = isImageTag(rest[0]!);
  if (tag ? PARAGRAPH_HTML_PARENTS.has(parent) : rest[0]!.type !== "image") return undefined;
  for (const marker of children.filter(isThreadMarker)) marker.data = { ...marker.data, hName: "div" };
  if (tag) rest[0]!.position ??= paragraph.position;
  return children;
}

/**
 * The comments and `<img>` tags of an `html` node that holds nothing else but at least one of each,
 * one node each, else the node's value as comments only, else undefined. Markers written on the
 * lines of an `<img>` tag are in one HTML block with it.
 */
export function markerParts(node: CommentMarkerNode): Array<{ body: string } | { image: string; line: number }> | undefined {
  const value = node.value ?? "";
  const single = commentText(value);
  const bodies = single === undefined ? commentBodies(value) : [single];
  if (bodies) return bodies.map((body) => ({ body }));
  const parts: Array<{ body: string } | { image: string; line: number }> = [];
  const token = new RegExp(`\\s+|<!--([\\s\\S]*?)-->|(${IMG_TAG.source})`, "iuy");
  while (token.lastIndex < value.length) {
    const from = token.lastIndex;
    const found = token.exec(value);
    if (!found) return undefined;
    if (found[1] !== undefined) parts.push({ body: found[1].trim() });
    else if (found[2] !== undefined) parts.push({ image: found[2], line: value.slice(0, from).split("\n").length - 1 });
  }
  return parts.some((part) => "image" in part) ? parts : undefined;
}

/** The `html` node of an `<img>` tag written `line` lines below the start of `node`. */
function imagePart(node: CommentMarkerNode, image: string, line: number): CommentMarkerNode {
  const first = node.position?.start?.line;
  const start = first === undefined ? undefined : { line: first + line };
  return { type: "html", value: image, ...(start ? { position: { start, end: { ...start } } } : {}) };
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-046
/**
 * Review threads stored in the file: each marker becomes an empty hidden element that carries the
 * thread ID, and a thread block renders nothing. Other comments stay as they are. This runs before
 * the stages that read headings, so a marker never changes their text.
 */
export function convertThreadMarkers(node: CommentMarkerNode): void {
  if (!node.children) return;
  const wrapper = MARKER_PHRASING_PARENTS.has(node.type) ? "span" : "div";
  node.children = node.children.flatMap((child): CommentMarkerNode[] => {
    if (child.type !== "html") {
      convertThreadMarkers(child);
      if (child.type !== "paragraph") return [child];
      return markersOnly(child) ?? imageAndMarkers(child, node.type) ?? [child];
    }
    const parts = markerParts(child);
    if (!parts?.some((part) => "body" in part && threadTag(part.body))) return [child];
    return parts.flatMap((part): CommentMarkerNode[] => {
      if ("image" in part) return [imagePart(child, part.image, part.line)];
      const { body } = part;
      const tag = threadTag(body);
      if (!tag) return [{ type: "html", value: `<!-- ${body} -->`, position: child.position }];
      if (tag.kind === "thread") return [];
      const marker: CommentMarkerNode = { type: "okfComment", children: [], data: { noSourceLine: true } };
      setHast(marker, wrapper, { hidden: true, [`data-okf-comment-${tag.kind}`]: tag.id }, []);
      return [marker];
    });
  });
}

/**
 * Converts HTML comments and TODO words in place.
 * `positionProperties` supplies the `data-line` family for a block comment; `hiddenComments` are
 * the prefixes of the comments that stay hidden beside the tool comments.
 */
export function convertCommentMarkers(
  node: CommentMarkerNode,
  positionProperties: (node: CommentMarkerNode) => Record<string, number | string>,
  hiddenComments: readonly string[] = [],
): void {
  if (SKIP_PARENTS.has(node.type) || !node.children) return;
  const inline = PHRASING_PARENTS.has(node.type);
  node.children = node.children.flatMap((child): CommentMarkerNode[] => {
    if (child.type === "html") {
      const bodies = commentBodies(child.value);
      if (bodies) {
        // One node per comment, so each one is its own chip; hidden comments stay plain HTML.
        return bodies.map((body): CommentMarkerNode => {
          const part: CommentMarkerNode = { type: "html", value: `<!-- ${body} -->`, position: child.position };
          if (!staysHidden(body, !inline, hiddenComments)) commentNode(part, body, !inline, positionProperties(part));
          return part;
        });
      }
      const body = commentText(child.value);
      if (body !== undefined && !staysHidden(body, !inline, hiddenComments)) {
        commentNode(child, body, !inline, positionProperties(child));
      }
      return [child];
    }
    if (child.type === "text" && child.value) {
      return splitTodo(child.value) ?? [child];
    }
    convertCommentMarkers(child, positionProperties, hiddenComments);
    return [child];
  });
}
