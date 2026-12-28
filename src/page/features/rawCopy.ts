/**
 * What leaves the page by a copy or a drag, with no local path in it (CR-719). The raw copy:
 * Ctrl/Cmd+C of a native selection of the page puts the Markdown under the selection
 * on the clipboard (text/plain) and the rendered selection without chrome (text/html). The host
 * sends the render's source text (`previewSourceText`); the copy event is answered at once from it,
 * since the clipboard must be set while the event runs. The rules that place an edge in the source
 * are `src/core/mapping/rawCopy.ts`; this module reads the DOM into the two edges.
 *
 * A copy the raw copy cannot answer (no source text yet, an edge it cannot place, a block selection)
 * and a drag of selected content or of an image carry the shown text and the same cleaned HTML.
 */

import { readPreviewBootSettings } from "../../core/configuration/previewConfiguration";
import { isChromeProbe, type ChromeProbe } from "../../core/export/chromeMarks";
import { rawMarkdownForSelection } from "../../core/mapping/rawCopy";
import { RawCopyTree, type RawCopyPoint, type RawCopyTreeAdapter } from "../../core/mapping/rawCopyTree";
import type { PreviewRuntimeContext } from "../../core/protocol/bootContext";
import type { HostMessageRouter } from "../hostMessages";

const CONTENT_ID = "sphinx-myst-preview-content";
const CARD = "[data-okf-sbs-card]";
/** The address of a file, or of a page or a resource of the editor's webview: a drag never gives it away. */
const LOCAL_ADDRESS = /^(?:file:|vscode-(?:webview|resource|file)[\w-]*:|https?:\/\/[^/?#]*vscode-(?:webview|resource|cdn))/iu;

/** Where a copy or a drag stays the browser's own: a text control, an open editor, the find bar, a compose box. */
const NATIVE_COPY_SURFACES = "textarea, input:not([type=\"checkbox\"]):not([type=\"radio\"]), "
  + "[contenteditable]:not([contenteditable=\"false\"]), "
  + "[data-sphinx-preview-block-editor], [data-okf-frontmatter-editor], [data-sphinx-preview-table-cell-editor], "
  + "[data-sphinx-preview-find], [data-okf-comment-compose]";

/**
 * What the page adds to the chrome of the export: cards of the side-by-side view, hidden math. A code
 * line's number is an attribute of the line (`data-line-number`), not an element: the line is code text.
 */
export function isPageChrome(probe: ChromeProbe): boolean {
  return isChromeProbe(probe) || probe.hasClass("katex-mathml")
    || probe.attributeNames().some((name) => name === "data-okf-sbs-card"
      || name === "data-okf-sbs-replaced" || name === "data-okf-comment-popover");
}

const isElement = (node: Node): node is Element => node.nodeType === 1;

/**
 * The page's live DOM, as the rules that place a selection edge in the source read it. A node that is
 * neither a text nor an element (the comment a MyST `% text` line leaves) has no name, class or
 * attribute. It stays a child: the offset of a selection point counts it.
 */
export const domTree: RawCopyTreeAdapter<Node> = {
  isText: (node) => node.nodeType === 3,
  data: (node) => (node as Text).data,
  tagName: (node) => isElement(node) ? node.tagName.toLowerCase() : "",
  hasClass: (node, name) => isElement(node) && node.classList.contains(name),
  attributeNames: (node) => isElement(node) ? node.getAttributeNames() : [],
  attribute: (node, name) => isElement(node) ? node.getAttribute(name) : null,
  parent: (node) => node.parentNode ?? undefined,
  children: (node) => Array.from(node.childNodes),
};

const probeOf = (element: Element): ChromeProbe => ({
  tagName: element.tagName.toLowerCase(),
  hasClass: (name) => element.classList.contains(name),
  attributeNames: () => element.getAttributeNames(),
});

/** What the page needs to take a copy. */
export interface RawCopyDeps {
  context: PreviewRuntimeContext;
  /** True while a block selection is active in edit mode: its copy is the block copy. */
  blockSelectionActive(): boolean;
}

/** The index path of a node under an ancestor. */
function pathBetween(ancestor: Node, node: Node): number[] | undefined {
  const path: number[] = [];
  for (let current: Node | null = node; current && current !== ancestor; current = current.parentNode) {
    const parent: Node | null = current.parentNode;
    if (!parent) return undefined;
    path.unshift(Array.prototype.indexOf.call(parent.childNodes, current) as number);
  }
  return path;
}

/**
 * A point in the current side of a side-by-side card, moved to the page block the card copies (the
 * hidden original), or `undefined` when it cannot be resolved so (an old side, a removed card).
 */
function pointInPageBlock(point: RawCopyPoint<Node>): RawCopyPoint<Node> | undefined {
  const element = point.node.nodeType === 1 ? point.node as Element : point.node.parentElement;
  const card = element?.closest(CARD);
  if (!card) return point;
  const side = element?.closest("[data-okf-sbs-side]");
  const original = card.nextElementSibling;
  const copy = side?.firstElementChild;
  if (side?.getAttribute("data-okf-sbs-side") !== "current" || !copy || !original?.hasAttribute("data-okf-sbs-replaced")) {
    return undefined;
  }
  const path = pathBetween(copy, point.node);
  if (!path) return undefined;
  let node: Node = original;
  for (const index of path) {
    const child = node.childNodes[index];
    if (!child) return undefined;
    node = child;
  }
  return node.nodeType === point.node.nodeType && node.childNodes.length === point.node.childNodes.length
    ? { node, offset: point.offset }
    : undefined;
}

/** A boundary point of the range, moved to the content container's edge when it lies outside it. */
function contentPoint(content: Element, node: Node, offset: number, side: "start" | "end"): RawCopyPoint<Node> {
  if (content.contains(node)) return { node, offset };
  return { node: content, offset: side === "start" ? 0 : content.childNodes.length };
}

/** The attributes that hold the address of a resource; on a link, `href` stays. */
const ADDRESS_ATTRIBUTES = new Set(["src", "srcset", "poster", "data", "href", "xlink:href"]);
/** An address that says nothing about where the document is: a `data:` address or a fragment. */
const PATHLESS_ADDRESS = /^\s*(?:data:|#)/iu;
/** A `srcset` of one `data:` candidate; any other list may hold a local address after its first one. */
const PATHLESS_SRCSET = /^\s*data:\S+(?:\s+[\d.]+[wx])?\s*$/iu;

/**
 * Removes what can tell where the document is on the disk: every `data-*` attribute (the source
 * mapping, the include base, and whatever is added later) and, off a link, every address of a
 * resource. A local image keeps its `alt`.
 */
// @implements_req SwRS-MDOKFSTUDIO-EDIT-060
// @implements_req SwRS-MDOKFSTUDIO-EDIT-141
function removeLocalAddresses(element: Element): void {
  const link = element.tagName.toLowerCase() === "a";
  for (const name of element.getAttributeNames()) {
    const address = !link && ADDRESS_ATTRIBUTES.has(name)
      && !(name === "srcset" ? PATHLESS_SRCSET : PATHLESS_ADDRESS).test(element.getAttribute(name) ?? "");
    if (address || name.startsWith("data-")) element.removeAttribute(name);
  }
}

/** True for chrome that leaves a copy with its content. A card stays: its current side is the block now. */
const isRemovedChrome = (element: Element): boolean =>
  !element.hasAttribute("data-okf-sbs-card") && isPageChrome(probeOf(element));

/** True for a node that is, or lies in, chrome of the content: the range's contents then miss that wrapper. */
function inChrome(content: Element | null, node: Node | undefined): boolean {
  let element = node && (node.nodeType === 1 ? node as Element : node.parentElement);
  for (; element && element !== content && content?.contains(element); element = element.parentElement) {
    if (isRemovedChrome(element)) return true;
  }
  return false;
}

/** True for a node in the old side of a side-by-side card. */
function inOldSide(node: Node | undefined): boolean {
  const element = node && (node.nodeType === 1 ? node as Element : node.parentElement);
  return Boolean(element?.closest("[data-okf-sbs-side=\"base\"]"));
}

/**
 * The rendered selection as HTML: the range's contents without chrome, without the old side of a
 * card and without local addresses. A card stays (its current side is the block now); the hidden
 * original it replaces goes. Empty for a selection inside an old side or inside chrome.
 */
// @implements_req SwRS-MDOKFSTUDIO-EDIT-059
function renderedHtml(document: Document, range: Range): string {
  // The range's contents do not hold the old side's own element when the whole range is inside it.
  if (inOldSide(range.commonAncestorContainer)) return "";
  // Nor the chrome element that holds the whole range.
  if (inChrome(document.getElementById(CONTENT_ID), range.commonAncestorContainer)) return "";
  const holder = document.createElement("div");
  holder.appendChild(range.cloneContents());
  for (const element of Array.from(holder.querySelectorAll("*"))) {
    if (isRemovedChrome(element) || element.closest("[data-okf-sbs-side=\"base\"]")) element.remove();
  }
  // After the chrome rules, which read some of these attributes.
  for (const element of Array.from(holder.querySelectorAll("*"))) removeLocalAddresses(element);
  return holder.innerHTML;
}

/**
 * Installs the raw copy. Handles `previewSourceText`: the text is kept with the identity of the
 * render it came for, and used only while the page shows that render.
 */
export function installRawCopy(
  document: Document,
  window: Window & typeof globalThis,
  router: HostMessageRouter,
  deps: RawCopyDeps,
): void {
  const { context } = deps;
  // `preview.rawCopy.balanceEdges`, read once: a change reloads the page (a startup setting).
  const balanceEdges = readPreviewBootSettings(context)["rawCopy.balanceEdges"];
  let held: { text: string; documentId: string; revision: number; requestId: number } | undefined;
  router.on("previewSourceText", (message) => {
    held = { text: message.text, documentId: message.documentId, revision: message.revision, requestId: message.requestId };
  });

  const sourceText = (): string | undefined => held
    && held.documentId === context.documentId && held.revision === context.revision && held.requestId === context.requestId
    ? held.text : undefined;

  const inNativeSurface = (node: Node | null): boolean => {
    const element = node && node.nodeType === 1 ? node as Element : node?.parentElement;
    return Boolean(element?.closest(NATIVE_COPY_SURFACES));
  };

  const markdownOf = (text: string, range: Range, content: HTMLElement): string | undefined => {
    const start = pointInPageBlock(contentPoint(content, range.startContainer, range.startOffset, "start"));
    const end = pointInPageBlock(contentPoint(content, range.endContainer, range.endOffset, "end"));
    if (!start || !end) return undefined;
    const tree = new RawCopyTree(domTree, content, isPageChrome);
    return rawMarkdownForSelection(text, tree.edge(start, "start"), tree.edge(end, "end"), { balanceEdges });
  };

  /**
   * The range of a selection of the content that the page answers for: not collapsed, touching the
   * content, and neither in a text control nor in an open editor.
   */
  const contentSelection = (content: HTMLElement): { selection: Selection; range: Range } | undefined => {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return undefined;
    const range = selection.getRangeAt(0);
    if (!range.intersectsNode(content) || inNativeSurface(selection.anchorNode) || inNativeSurface(selection.focusNode)) return undefined;
    return { selection, range };
  };

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-055
  // @implements_req SwRS-MDOKFSTUDIO-EDIT-060
  // @implements_req SwRS-MDOKFSTUDIO-EDIT-061
  document.addEventListener("copy", (event: ClipboardEvent) => {
    const content = document.getElementById(CONTENT_ID);
    if (!content || !event.clipboardData || inNativeSurface(document.activeElement)) return;
    const selected = contentSelection(content);
    if (!selected) return;
    const { selection, range } = selected;
    const text = sourceText();
    const markdown = text === undefined || deps.blockSelectionActive() ? undefined : markdownOf(text, range, content);
    // Without its Markdown the copy holds the shown text; the browser's own would keep the page's attributes.
    event.clipboardData.setData("text/plain", markdown || selection.toString());
    const html = renderedHtml(document, range);
    // Without Markdown an empty HTML would paste as nothing where the plain text says something.
    if (markdown || html) event.clipboardData.setData("text/html", html);
    event.preventDefault();
  });

  // A drag writes the same kind of HTML as a native copy, and the address of an image or of a link besides.
  // A link dragged on its own goes with what it wraps, which for a diagram file link holds the file's path;
  // a link inside the document has the address of the page, which only a web link keeps. The handles
  // (`draggable="true"`) and a drag another listener cancelled are left alone.
  // @implements_req SwRS-MDOKFSTUDIO-EDIT-141
  document.addEventListener("dragstart", (event: DragEvent) => {
    const data = event.dataTransfer;
    const target = event.target as Node | null;
    if (!data || !target || event.defaultPrevented || inNativeSurface(target)) return;
    const element = target.nodeType === 1 ? target as Element : target.parentElement;
    if (element?.closest("[draggable=\"true\"]")) return;
    const content = document.getElementById(CONTENT_ID);
    const selected = content ? contentSelection(content) : undefined;
    const image = element?.tagName.toLowerCase() === "img" ? element : undefined;
    const node = image ?? element?.closest("a");
    let range = selected?.range.intersectsNode(target) ? selected.range : undefined;
    if (!range && node) {
      range = document.createRange();
      range.selectNode(node);
    }
    if (!range) return;
    // The browser already filled both formats: what stays unset here would leave the page as it was.
    data.clearData("text/html");
    const html = renderedHtml(document, range);
    if (html) data.setData("text/html", html);
    const address = data.getData("text/uri-list");
    const local = LOCAL_ADDRESS.test(address);
    if (image || local) data.clearData("text/uri-list");
    // A dragged link's text is its address: the drop gets what the link shows instead.
    if (local && data.getData("text/plain") === address) {
      data.setData("text/plain", (node as HTMLElement | undefined)?.innerText ?? "");
    }
  });
}
