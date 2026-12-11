/**
 * The counted pictures of a source, found in a parse of it the way the renderer builds the page: the
 * page counts the `<img>` elements and the drawn SVG pictures between the markers of a thread, this
 * module counts the same pictures of the parsed tree, so a picture rank means the same picture on
 * both sides. Counted: a Markdown image, inline or by reference, an HTML `<img>` tag, an `{image}` or
 * `{figure}` directive, an `svg` fence and a raw `<svg>` block. Not counted: an image that names a
 * diagram file, an `<svg>` written inside a sentence and a refused SVG.
 *
 * The address of a picture is compared in one canonical form: backslash escapes and entities read,
 * then percent-encoding decoded, whatever the way the source or the parser writes it.
 *
 * Pure module with no host API and no DOM.
 */

import MarkdownIt from "markdown-it";
import { type DefaultTreeAdapterMap, parseFragment } from "parse5";

import { diagramKindOfImageUrl } from "../render/diagramKinds";
import type { MystNode } from "../render/mystNode";
import { sanitizeSvg } from "../security/svgSanitizer";

/** One counted picture of a source. */
export interface ShownPicture {
  /** The address the parser reads, empty for an `<img>` with none; absent for a picture written as `<svg>`. */
  url?: string;
  /** The other addresses the page can show for it: the colour-scheme sources of its `<picture>`. */
  others?: string[];
  svg?: true;
  /** Written by an `{image}` or `{figure}` directive. */
  directive?: true;
  /** The 0-based line, in the file, of the block that holds it. */
  line: number;
}

export type Written = Pick<ShownPicture, "url" | "others" | "svg">;

type Element = DefaultTreeAdapterMap["element"];

const attributeOf = (element: Element, name: string): string | undefined =>
  element.attrs.find((attribute) => attribute.name === name)?.value;

/** The first address of each `<source srcset>` of the `<picture>` that holds `image`. */
function themeSources(image: Element): string[] {
  const parent = image.parentNode;
  if (!parent || !("tagName" in parent) || parent.tagName !== "picture") return [];
  return parent.childNodes.flatMap((child) => {
    if (!("tagName" in child) || child.tagName !== "source") return [];
    const first = attributeOf(child, "srcset")?.split(",")[0]!.trim().split(/\s+/u)[0];
    return first ? [first] : [];
  });
}

function htmlImages(html: string): Written[] {
  if (!/<img/iu.test(html)) return [];
  const found: Written[] = [];
  const visit = (node: DefaultTreeAdapterMap["node"]): void => {
    if (!("childNodes" in node)) return;
    if ("tagName" in node && node.tagName === "img") {
      const others = themeSources(node);
      found.push({ url: attributeOf(node, "src") ?? "", ...(others.length > 0 ? { others } : {}) });
    }
    node.childNodes.forEach(visit);
  };
  visit(parseFragment(html));
  return found;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-246
/** The counted pictures the node writes itself (its children excluded). */
export function nodePictures(node: MystNode): Written[] {
  if (node.type === "image") return node.url === undefined || diagramKindOfImageUrl(node.url) ? [] : [{ url: node.url }];
  if (node.type === "html") return htmlImages(node.value ?? "");
  if (node.type !== "code" || node.lang?.toLowerCase() !== "svg") return [];
  return sanitizeSvg(node.value ?? "", "okf-svg-count-") ? [{ svg: true }] : [];
}

/** HTML that shows its `<img>` tags and no text: the wrappers a picture is centred or linked with. */
const PICTURE_ONLY_HTML = /^(?:\s|<!--(?:(?!-->)[\s\S])*-->|<\/?(?:a|br|center|div|figure|img|p|picture|source|span)(?=[\s/>])(?:[^<>"']|"[^"]*"|'[^']*')*>)*$/iu;

const only = <T>(found: readonly T[]): T | undefined => found.length === 1 ? found[0] : undefined;

const allPictures = (node: MystNode): Written[] => [...nodePictures(node), ...(node.children ?? []).flatMap(allPictures)];

const htmlPicture = (html: string): Written | undefined => PICTURE_ONLY_HTML.test(html) ? only(htmlImages(html)) : undefined;

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-254
/**
 * The one picture the node shows and nothing else: a picture alone in its paragraph or its link, an
 * image or a figure directive, a drawn SVG block, HTML that holds one `<img>` and no text.
 */
export function lonePicture(node: MystNode): Written | undefined {
  if (node.type === "paragraph" || node.type === "link") {
    const children = (node.children ?? []).filter((child) => child.type !== "break" && (child.type !== "text" || child.value?.trim()));
    if (children.length > 0 && children.every((child) => child.type === "html")) {
      return htmlPicture(children.map((child) => child.value ?? "").join(""));
    }
    return children.length === 1 ? lonePicture(children[0]!) : undefined;
  }
  if (node.type === "mystDirective") {
    return node.name === "image" || node.name === "figure" ? only(allPictures(node)) : undefined;
  }
  return node.type === "html" ? htmlPicture(node.value ?? "") : only(nodePictures(node));
}

let entities: MarkdownIt | undefined;

const percentDecoded = (value: string): string => value.replace(/(?:%[0-9a-f]{2})+/giu, (run) => {
  try {
    return decodeURIComponent(run);
  } catch {
    return run;
  }
});

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-248
/** The form two addresses are compared in: `<my pic é.png>` and `my%20pic%20%C3%A9.png` give one. */
export function canonicalAddress(written: string): string {
  entities ??= new MarkdownIt();
  return percentDecoded(entities.utils.unescapeAll(written.trim()));
}

const DESTINATIONS: readonly RegExp[] = [
  // `](<an address>)` and `](address)`, with one level of balanced parentheses.
  /\]\([ \t]*(?:<([^<>\r\n]*)>|((?:\\[^\r\n]|\((?:\\[^\r\n]|[^()\s\\])*\)|[^()\s\\])+))/gu,
  // A reference definition.
  /^[ \t>]*(?:[-+*][ \t]+)?\[(?:\\.|[^\]\\\r\n])+\]:[ \t]*(?:(?:\r\n|\n|\r)[ \t>]*)?(?:<([^<>\r\n]*)>|(\S+))/gmu,
  // The argument of an image or a figure directive.
  /(?:`{3,}|~{3,}|:{3,})\{(?:image|figure)\}[ \t]+([^\r\n]*?)[ \t]*(?=[\r\n]|$)/gu,
];
const IMG_TAG = /<img(?=[\s/>])(?:[^<>"']|"[^"]*"|'[^']*')*>/giu;
const IMG_SRC = /[\s/]src[ \t\r\n]*=[ \t\r\n]*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/iu;

/** Every place of `source` that can write the address of a picture, with its offset. */
function writtenAddresses(source: string): Array<{ at: number; address: string }> {
  const found: Array<{ at: number; address: string }> = [];
  for (const form of DESTINATIONS) {
    for (const match of source.matchAll(form)) {
      const address = match.slice(1).find((group) => group !== undefined);
      if (address !== undefined) found.push({ at: match.index, address });
    }
  }
  for (const tag of source.matchAll(IMG_TAG)) {
    const src = IMG_SRC.exec(tag[0]);
    const address = src?.slice(1).find((group) => group !== undefined);
    if (address !== undefined) found.push({ at: tag.index, address });
  }
  return found.sort((left, right) => left.at - right.at);
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-245
/**
 * The address `url`, as the parser reads it, in the form `source` writes it: from the lines of its
 * block (`from` to `to`, offsets) when written there, else from the rest of the file (a reference
 * definition). An address the source does not write as a whole is given decoded.
 */
export function writtenAddress(source: string, url: string, from: number, to: number): string {
  const wanted = canonicalAddress(url);
  const same = writtenAddresses(source).filter((written) => canonicalAddress(written.address) === wanted);
  const near = same.find((written) => written.at >= from && written.at < to);
  return (near ?? same[0])?.address.trim() ?? percentDecoded(url);
}
