/** The `dir` attribute of the preview: which elements get one, and which values it may keep. */

/** Block elements that get `dir="auto"` so right-to-left text aligns to the right like GitHub. */
const AUTO_DIRECTION_ELEMENTS = new Set([
  "p", "h1", "h2", "h3", "h4", "h5", "h6", "li", "blockquote", "td", "th",
]);
/** The elements that, first in a list item, leave the direction to the item. */
const ITEM_TEXT_ELEMENTS = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6"]);
/** What follows the direction of its item: a nested list (its bullets) and the elements of a line of text. */
const FOLLOWS_ITEM_ELEMENTS = new Set([
  "ul", "ol", "a", "abbr", "b", "bdi", "bdo", "br", "cite", "data", "del", "dfn", "em", "i", "input", "ins",
  "label", "mark", "q", "rp", "rt", "ruby", "s", "small", "span", "strong", "sub", "sup", "time", "u", "var", "wbr",
]);
/** The only values the `dir` attribute may keep. */
export const SAFE_DIR_VALUES = new Set(["ltr", "rtl", "auto"]);

interface ChildNode {
  readonly nodeName: string;
  readonly tagName?: string;
  readonly value?: string;
  readonly attrs?: readonly { readonly name: string }[];
  readonly childNodes?: readonly ChildNode[];
}

/** The parent of the element being rewritten, as the sanitizer walks it. */
interface ParentFrame {
  readonly node: { readonly tagName?: string };
  readonly children: readonly ChildNode[];
  readonly removed: ReadonlySet<object> | undefined;
}

const isText = (node: ChildNode): boolean => node.nodeName === "#text" && Boolean(node.value?.trim());

const hasAttribute = (node: ChildNode, wanted: string): boolean =>
  Boolean(node.attrs?.some(({ name }) => name.toLowerCase() === wanted));

/** The paragraph or heading a list item starts with: its first element, with no text before it. */
function textBlockOfItem(item: ParentFrame): ChildNode | undefined {
  if (item.node.tagName !== "li") return undefined;
  const first = item.children.find((child) => !item.removed?.has(child) && (child.tagName !== undefined || isText(child)));
  return first?.tagName !== undefined && ITEM_TEXT_ELEMENTS.has(first.tagName) ? first : undefined;
}

// @implements_req SwRS-MDOKFSTUDIO-GFM-003
/**
 * The `dir` to give an element that has none of its author, if any.
 *
 * The paragraph or heading a list item starts with gets none: `dir="auto"` on the item reads no text of
 * a child that has its own `dir`, so the item takes its direction, and the side of its bullet, from that
 * text, which inherits it. The other blocks of such an item must not turn with it (code would be painted
 * right to left, table columns would swap): they get `ltr`. A block of bare text without a class, raw
 * HTML of the author, follows its own text instead.
 */
export function addedDirection(tagName: string, node: ChildNode, parent: ParentFrame): "auto" | "ltr" | undefined {
  const itemText = textBlockOfItem(parent);
  if (itemText === node) return undefined;
  if (AUTO_DIRECTION_ELEMENTS.has(tagName)) return "auto";
  // Nothing turns when the item takes no direction from its first block.
  if (!itemText || hasAttribute(itemText, "dir") || FOLLOWS_ITEM_ELEMENTS.has(tagName)) return undefined;
  const bareText = tagName !== "pre" && tagName !== "code" && !hasAttribute(node, "class") && node.childNodes?.some(isText);
  return bareText ? "auto" : "ltr";
}
