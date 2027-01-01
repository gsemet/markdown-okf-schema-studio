/**
 * Fast Markdown-AST to HTML writer built on `myst-to-html`'s `mystToHast` and `State`.
 *
 * Replaces `myst-to-html`'s `unified` + `unist-util-select` (`selectAll`) pipeline with direct
 * linear walks over the AST and a direct HAST-to-HTML serializer, cutting full-document HTML
 * generation time and temporary allocations without changing rendered output. Also accepts optional
 * starting target counts so incremental chunk renders preserve document-wide numbering.
 */

import type { MystNode } from "./mystNode";

interface HastNode {
  type: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
  value?: string;
}

export interface TargetCounts {
  heading?: Array<number | null>;
  figure?: number;
  table?: number;
  math?: number;
  code?: number;
  [key: string]: unknown;
}

export interface MystHtmlState {
  targets: Record<string, { node: MystNode & { enumerator?: string | null }; kind: string }>;
  targetCounts: TargetCounts;
  addTarget(node: MystNode): void;
  getTarget(identifier?: string): { node: MystNode & { enumerator?: string | null }; kind: string } | undefined;
  resolveReferenceContent(node: MystNode): void;
}

export interface MystHtmlPrimitives {
  State: new (targetCounts?: TargetCounts) => MystHtmlState;
  mystToHast: (opts?: Record<string, unknown>) => (tree: MystNode) => HastNode;
}

const ADMONITION_TITLES: Record<string, string> = {
  admonition: "Admonition",
  attention: "Attention",
  caution: "Caution",
  danger: "Danger",
  error: "Error",
  important: "Important",
  hint: "Hint",
  note: "Note",
  seealso: "See Also",
  tip: "Tip",
  warning: "Warning",
};

const VOID_ELEMENTS = new Set([
  "area", "base", "basefont", "bgsound", "br", "col", "command", "embed", "frame", "hr",
  "image", "img", "input", "keygen", "link", "meta", "param", "source", "track", "wbr",
]);

const BOOLEAN_ATTRIBUTES = new Set([
  "allowfullscreen", "async", "autofocus", "autoplay", "checked", "controls", "default", "defer",
  "disabled", "formnovalidate", "hidden", "inert", "ismap", "itemscope", "loop", "multiple",
  "muted", "nomodule", "novalidate", "open", "playsinline", "readonly", "required", "reversed",
  "selected", "truespeed",
]);

const SPACE_SEPARATED_PROPERTIES = new Set([
  "class", "rel", "headers", "sandbox", "itemprop", "itemref", "itemtype", "accesskey",
  "aria-controls", "aria-describedby", "aria-details", "aria-flowto", "aria-labelledby", "aria-owns",
]);

const PROPERTY_TO_ATTRIBUTE: Record<string, string> = {
  className: "class",
  htmlFor: "for",
  httpEquiv: "http-equiv",
  acceptCharset: "accept-charset",
  tabIndex: "tabindex",
  readOnly: "readonly",
  colSpan: "colspan",
  rowSpan: "rowspan",
  maxLength: "maxlength",
  minLength: "minlength",
  contentEditable: "contenteditable",
  crossOrigin: "crossorigin",
  dateTime: "datetime",
  encType: "enctype",
  formAction: "formaction",
  formEncType: "formenctype",
  formMethod: "formmethod",
  formNoValidate: "formnovalidate",
  formTarget: "formtarget",
  frameBorder: "frameborder",
  hrefLang: "hreflang",
  inputMode: "inputmode",
  isMap: "ismap",
  noModule: "nomodule",
  noValidate: "novalidate",
  playsInline: "playsinline",
  referrerPolicy: "referrerpolicy",
  srcDoc: "srcdoc",
  srcLang: "srclang",
  srcSet: "srcset",
  useMap: "usemap",
  autoComplete: "autocomplete",
  autoFocus: "autofocus",
  autoPlay: "autoplay",
  cellPadding: "cellpadding",
  cellSpacing: "cellspacing",
  charSet: "charset",
  viewBox: "viewBox",
  preserveAspectRatio: "preserveAspectRatio",
};

function attributeName(property: string): string {
  const mapped = PROPERTY_TO_ATTRIBUTE[property];
  if (mapped !== undefined) return mapped;
  if (property.startsWith("data") && property.length > 4 && property[4] >= "A" && property[4] <= "Z") {
    return "data" + property.slice(4).replace(/[A-Z]/gu, (letter) => `-${letter.toLowerCase()}`);
  }
  if (property.startsWith("aria") && property.length > 4 && property[4] >= "A" && property[4] <= "Z") {
    return "aria-" + property.slice(4).toLowerCase();
  }
  return property;
}

function normalizeIdentifier(label: string | undefined): string | undefined {
  if (!label) return undefined;
  return label
    .replace(/[\t\n\r ]+/gu, " ")
    .replace(/['‘’"“”]+/gu, "")
    .trim()
    .toLowerCase();
}

function escapeText(value: string): string {
  let out = "";
  let last = 0;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    let replacement: string | undefined;
    if (code === 38) replacement = "&#x26;";
    else if (code === 60) replacement = "&#x3C;";
    else if (code === 160) replacement = "&#xA0;";
    if (replacement !== undefined) {
      if (index > last) out += value.slice(last, index);
      out += replacement;
      last = index + 1;
    }
  }
  return last === 0 ? value : out + value.slice(last);
}

function escapeAttr(value: string): string {
  let out = "";
  let last = 0;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    let replacement: string | undefined;
    if (code === 38) replacement = "&#x26;";
    else if (code === 34) replacement = "&#x22;";
    else if (code === 160) replacement = "&#xA0;";
    if (replacement !== undefined) {
      if (index > last) out += value.slice(last, index);
      out += replacement;
      last = index + 1;
    }
  }
  return last === 0 ? value : out + value.slice(last);
}

// @implements_req SwRS-MDOKFSTUDIO-TRUST-009
function serializeHastNode(node: HastNode, parts: string[], rawParent: boolean): void {
  const type = node.type;
  if (type === "text") {
    const value = node.value ?? "";
    if (value) parts.push(rawParent ? value : escapeText(value));
    return;
  }
  if (type === "element") {
    const named = node.tagName ?? "div";
    // A tag alone, of a raw HTML element taken out of a tree too deep to walk (`capTreeDepth`).
    if (named.startsWith("</")) {
      parts.push(named, ">");
      return;
    }
    const openingOnly = named.startsWith("<");
    const tag = openingOnly ? named.slice(1) : named;
    parts.push("<", tag);
    const props = node.properties;
    if (props) {
      for (const key in props) {
        const value = props[key];
        if (value === undefined || value === null || value === false) continue;
        if (typeof value === "number" && Number.isNaN(value)) continue;
        const name = attributeName(key);
        if (value === true) {
          parts.push(" ", name, BOOLEAN_ATTRIBUTES.has(name) || name.startsWith("data-") ? "" : '=""');
          continue;
        }
        let serialized: string;
        if (Array.isArray(value)) {
          serialized = value.join(SPACE_SEPARATED_PROPERTIES.has(name) ? " " : ", ");
        } else {
          serialized = String(value);
        }
        parts.push(" ", name, '="', escapeAttr(serialized), '"');
      }
    }
    parts.push(">");
    if (openingOnly || VOID_ELEMENTS.has(tag)) return;
    const children = node.children;
    if (children && children.length > 0) {
      const isRaw = tag === "script" || tag === "style";
      for (let index = 0; index < children.length; index += 1) {
        serializeHastNode(children[index]!, parts, isRaw);
      }
    }
    parts.push("</", tag, ">");
    return;
  }
  if (type === "comment") {
    parts.push("<!--", escapeCommentValue(node.value ?? ""), "-->");
    return;
  }
  if (type === "root" && node.children) {
    for (let index = 0; index < node.children.length; index += 1) {
      serializeHastNode(node.children[index]!, parts, false);
    }
  }
}

/** What can close a comment, or open one inside it, as `hast-util-to-html` finds it. */
const COMMENT_BREAKERS = /^>|^->|<!--|-->|--!>|<!-$/g;

/**
 * The text of a comment as the stock writer (`hast-util-to-html`, `lib/handle/comment.js`) writes it: in
 * each sequence that could end the comment early, `<` and `>` are character references, so a text of the
 * document can never close the comment and let markup out of it.
 */
// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-012
function escapeCommentValue(value: string): string {
  return value.replace(COMMENT_BREAKERS, (match) => match.replaceAll("<", "&#x3C;").replaceAll(">", "&#x3E;"));
}

function serializeHast(root: HastNode): string {
  const parts: string[] = [];
  serializeHastNode(root, parts, false);
  return parts.join("").trim();
}

/**
 * First pass: ensure captions wrap content in a paragraph, propagate `mystTarget` identifiers to
 * their next sibling and drop `mystTarget` nodes, and collect heading depths, containers,
 * math, headings, links, crossReferences and admonitions in a single traversal.
 */
function transformTree(tree: MystNode, state: MystHtmlState): void {
  const headingDepths = new Set<number>();
  const containers: MystNode[] = [];
  const maths: MystNode[] = [];
  const headings: MystNode[] = [];
  const links: MystNode[] = [];
  const crossRefs: MystNode[] = [];
  const admonitions: MystNode[] = [];
  let hasTargets = false;

  // Each `mystTarget` propagates to the next child of its own parent. `myst-to-html`'s
  // `propagateTargets` differs on nested targets: it takes their position to the top-level blocks, so
  // a label in a footnote, a list item or a quote names an unrelated block, or overwrites the id of the
  // footnote definition, whose section then disappears. Top-level targets are the same in both.
  const collectAndPrep = (node: MystNode): void => {
    const type = node.type;
    if (type === "caption" && node.children && node.children.length > 0 && node.children[0]!.type !== "paragraph") {
      node.children = [{ type: "paragraph", children: node.children }];
    } else if (type === "container") {
      containers.push(node);
    } else if (type === "math") {
      maths.push(node);
    } else if (type === "heading") {
      headings.push(node);
      const heading = node as { enumerated?: boolean; depth?: number };
      if (heading.enumerated !== false && typeof heading.depth === "number") {
        headingDepths.add(heading.depth);
      }
    } else if (type === "link") {
      links.push(node);
    } else if (type === "crossReference") {
      crossRefs.push(node);
    } else if (type === "admonition") {
      admonitions.push(node);
    }

    const children = node.children;
    if (!children || children.length === 0) return;

    let removedAny = false;
    for (let index = 0; index < children.length; index += 1) {
      const child = children[index]!;
      if (child.type === "mystTarget") {
        // @implements_req SwRS-MDOKFSTUDIO-MYST-010
        // @implements_req SwRS-MDOKFSTUDIO-GFM-019
        // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-002
        const nextNode = children[index + 1];
        const identifier = normalizeIdentifier(child.label);
        if (nextNode && identifier !== undefined) {
          nextNode.identifier = identifier;
          nextNode.label = child.label;
        }
        removedAny = true;
        continue;
      }
      collectAndPrep(child);
    }
    if (removedAny) {
      node.children = children.filter((child) => child.type !== "mystTarget");
    }
  };
  collectAndPrep(tree);

  // `enumerateTargets`: heading depth init, then containers, math, headings (exact myst-to-html order).
  if (!state.targetCounts.heading) {
    state.targetCounts.heading = [1, 2, 3, 4, 5, 6].map((depth) => (headingDepths.has(depth) ? 0 : null));
  }
  for (let index = 0; index < containers.length; index += 1) {
    const node = containers[index]!;
    state.addTarget(node);
    if (node.identifier) hasTargets = true;
  }
  for (let index = 0; index < maths.length; index += 1) {
    const node = maths[index]!;
    state.addTarget(node);
    if (node.identifier) hasTargets = true;
  }
  for (let index = 0; index < headings.length; index += 1) {
    const node = headings[index]!;
    state.addTarget(node);
    if (node.identifier) hasTargets = true;
  }

  // `resolveReferences`: only scan links when targets exist.
  if (hasTargets) {
    for (let index = 0; index < links.length; index += 1) {
      const link = links[index]!;
      const identifier = normalizeIdentifier(link.url);
      if (identifier !== undefined && identifier in state.targets) {
        link.type = "crossReference";
        link.kind = state.targets[identifier]!.kind === "math" ? "eq" : "ref";
        link.identifier = identifier;
        link.label = link.url;
        delete link.url;
        crossRefs.push(link);
      }
    }
  }
  for (let index = 0; index < crossRefs.length; index += 1) {
    state.resolveReferenceContent(crossRefs[index]!);
  }

  // Lift `mystDirective` and `mystRole` children in a single pass.
  const liftDirectivesAndRoles = (node: MystNode): void => {
    const children = node.children;
    if (!children || children.length === 0) return;
    let needsLift = false;
    for (let index = 0; index < children.length; index += 1) {
      const child = children[index]!;
      liftDirectivesAndRoles(child);
      if ((child.type === "mystDirective" || child.type === "mystRole") && child.children !== undefined) {
        needsLift = true;
      }
    }
    if (!needsLift) return;
    const lifted: MystNode[] = [];
    for (let index = 0; index < children.length; index += 1) {
      const child = children[index]!;
      if ((child.type === "mystDirective" || child.type === "mystRole") && child.children !== undefined) {
        for (let inner = 0; inner < child.children.length; inner += 1) {
          lifted.push(child.children[inner]!);
        }
      } else {
        lifted.push(child);
      }
    }
    node.children = lifted;
  };
  liftDirectivesAndRoles(tree);

  // `addAdmonitionHeaders` (for any un-normalized admonitions).
  for (let index = 0; index < admonitions.length; index += 1) {
    const node = admonitions[index]!;
    if (!node.kind || node.kind === "admonition") continue;
    const title = ADMONITION_TITLES[node.kind] ?? node.kind;
    node.children = [
      { type: "admonitionTitle", children: [{ type: "text", value: title }] },
      ...(node.children ?? []),
    ];
  }

  // `addContainerCaptionNumbers`.
  if (hasTargets) {
    for (let index = 0; index < containers.length; index += 1) {
      const container = containers[index]!;
      if ((container as { enumerator?: unknown }).enumerator === false) continue;
      const enumerator = state.getTarget(container.identifier)?.node.enumerator;
      if (!enumerator) continue;
      const caption = container.children?.find((child) => child.type === "caption");
      const para = caption?.children?.find((child) => child.type === "paragraph");
      if (para) {
        para.children = [
          { type: "captionNumber", kind: container.kind, value: enumerator } as MystNode,
          ...(para.children ?? []),
        ];
      }
    }
  }
}

// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-002
/**
 * Builds the fast `mystToHtml` function from `myst-to-html`'s `mystToHast` and `State`.
 */
export function createFastMystToHtml(primitives: MystHtmlPrimitives): (ast: MystNode, targetCounts?: TargetCounts) => string {
  const toHast = primitives.mystToHast();
  return (ast: MystNode, targetCounts?: TargetCounts): string => {
    const state = new primitives.State(targetCounts);
    transformTree(ast, state);
    const hast = toHast(ast);
    return serializeHast(hast);
  };
}
