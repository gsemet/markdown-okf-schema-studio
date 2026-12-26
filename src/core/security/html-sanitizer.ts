import { parse, parseFragment, serialize, serializeOuter, type DefaultTreeAdapterTypes } from "parse5";
import { directiveAttributeRule } from "../directives/registry";
import { markAlignedFloat } from "../preview/alignedFloat";
import { countPageParse } from "../preview/pageParseCounter";
import { createNonce } from "./csp";
import { isSafeOkfColor, SAFE_COLOR_NAME_PATTERN } from "./spanColors";
import { END_OF_CHUNK_SENTINEL, MAX_FRAGMENT_DEPTH, fragmentDepth } from "./fragmentDepth";
import { isSafeSvgPresentationValue, MAX_SANITIZER_DEPTH, SVG_ATTRIBUTE_NAMES } from "./svgSanitizer";

import {
  ResourcePolicy,
  rewriteSrcset,
  SecurityDiagnostic,
} from "./resource-policy";

interface HtmlAttribute {
  name: string;
  value: string;
}

interface HtmlNode {
  nodeName: string;
  tagName?: string;
  attrs?: HtmlAttribute[];
  childNodes?: HtmlNode[];
  namespaceURI?: string;
  value?: string;
}

export interface ResolvedResource {
  path: string;
  uri: string;
}

export interface HtmlRewriteContext {
  outputRoot: string;
  policy: ResourcePolicy;
  nonce: string;
  sourceMapping?: { sourceFile: string; documentId: string };
  resolveResource: (request: string, baseDirectory: string) => ResolvedResource | undefined;
  resolveNavigation: (
    request: string,
    baseDirectory: string,
  ) => { kind: "anchor" | "external" | "deferred" | "blocked"; value?: string; reason?: string } | ResolvedResource;
  processStylesheet?: (stylesheetPath: string) => void;
  /**
   * Called with the sanitized tree, after the sanitizer's own changes and before it is serialized
   * (the page builder typesets the formulas here, so the page is parsed once).
   */
  transformTree?: (document: DefaultTreeAdapterTypes.Document, hints?: { hasMath: boolean }) => void;
  /** When true and `parts` is returned, omits building the combined `html` string (saves a full copy). */
  skipCombinedHtml?: boolean;
}

/** The page the sanitizer wrote, in two parts: what surrounds the content container, and the content. */
export interface SanitizedPageParts {
  /** The page with `token` where the content of the content container goes. */
  shell: string;
  /** The inner HTML of the content container, as the page has it. */
  content: string;
  /** A comment with a random text, that stands for the content in `shell`: the text of the document cannot hold it. */
  token: string;
  /** The opening tag of the content container (what comes right before `token` in `shell`). */
  openingTag: string;
}

export interface HtmlRewriteResult {
  /** The whole page: `parts.shell` with the content in place of the token. */
  html: string;
  diagnostics: SecurityDiagnostic[];
  /** Absent when the document has no body (the page then has no content container). */
  parts?: SanitizedPageParts;
}

/**
 * Elements the preview keeps. Every other element is removed with its content, so a new or exotic
 * element never reaches the page until it is listed here. `script`, `style`, `meta`, `link` and the
 * active elements have their own rules in {@link rewriteNode}.
 */
const ALLOWED_ELEMENTS = new Set([
  "html", "head", "body", "title", "meta", "script", "style", "main", "article", "aside", "section", "nav",
  "header", "footer", "address", "hgroup", "div", "span", "p", "br", "hr", "wbr", "pre", "code",
  "kbd", "samp", "var", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "q", "cite", "dl", "dt",
  "dd", "ol", "ul", "li", "menu", "a", "abbr", "acronym", "b", "bdi", "bdo", "big", "center", "dfn",
  "em", "font", "i", "mark", "s", "small", "strike", "strong", "sub", "sup", "time", "tt", "u",
  "del", "ins", "details", "summary", "figure", "figcaption", "img", "picture", "source", "video",
  "audio", "track", "table", "caption", "col", "colgroup", "tbody", "td", "tfoot", "th", "thead",
  "tr", "button", "input", "label", "select", "option", "optgroup", "textarea", "fieldset",
  "legend", "progress", "meter", "output", "ruby", "rt", "rp", "map", "area", "canvas",
  "svg", "g", "path", "circle", "ellipse", "line", "polygon", "polyline", "rect", "text", "tspan",
  "defs", "desc", "symbol", "use", "marker", "pattern", "clippath", "mask", "lineargradient",
  "radialgradient", "stop", "image", "textpath",
  "math", "mi", "mn", "mo", "ms", "mtext", "mrow", "mfrac", "msqrt", "mroot", "msub", "msup",
  "msubsup", "munder", "mover", "munderover", "mtable", "mtr", "mtd", "mspace", "mstyle",
  "semantics", "annotation",
]);
const ALLOWED_ATTRIBUTES = new Set([
  "id", "class", "title", "lang", "dir", "role", "tabindex", "hidden", "translate", "name", "href",
  "xlink:href", "src", "srcset", "sizes", "poster", "data", "alt", "width", "height", "colspan",
  "rowspan", "headers", "scope", "span", "align", "valign", "start", "reversed", "type", "value",
  "open", "disabled", "checked", "readonly", "required", "placeholder", "for", "min", "max",
  "low", "high", "optimum", "rel", "target", "download", "hreflang", "cite", "datetime",
  "controls", "loop", "muted", "preload", "autoplay", "loading", "decoding", "media", "usemap",
  "shape", "coords", "charset", "content", "color", "face", "size", "border", "cellpadding",
  "cellspacing", "async", "defer", "crossorigin", "integrity", "referrerpolicy",
  "xmlns", "xmlns:xlink", "xml:space", "viewbox", "preserveaspectratio", "version",
  "d", "x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry", "points", "transform",
  "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-dasharray",
  "stroke-opacity", "fill-opacity", "opacity", "offset", "stop-color", "stop-opacity", "gradientunits",
  "gradienttransform", "markerwidth", "markerheight", "refx", "refy", "orient", "markerunits",
  "text-anchor", "dominant-baseline", "font-size", "font-family", "font-weight", "dx", "dy",
  "clip-path", "mask", "patternunits", "fill-rule", "clip-rule", "display", "focusable",
  "mathvariant", "mathsize", "mathcolor", "mathbackground", "displaystyle",
  "scriptlevel", "linethickness", "columnalign", "rowalign", "encoding", "close",
  "separators", "fence", "stretchy", "lspace", "rspace", "accent", "accentunder", "movablelimits",
]);
const ALLOWED_ATTRIBUTE_PREFIXES = ["aria-", "data-sphinx-", "data-okf-", "data-myst-", "data-plantuml-", "data-footnote"];
const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
// @implements_req SwRS-MDOKFSTUDIO-EDIT-043
// `data-single-line`: a one-line card part whose editor takes Enter as done.
const ALLOWED_DATA_ATTRIBUTES = new Set([
  "data-line", "data-end-line", "data-single-line", "data-line-number", "data-footnotes",
]);
// The geometry and presentation attributes of a sanitized SVG picture (svgSanitizer.ts) that the
// list above does not already allow. On an SVG element only, they pass only with a value that holds
// no scheme, no function but the allowed ones and no url() but url(#id). The attributes the lists
// above allow (aria-* included) keep their own rules, but those that load a url() follow this one too.
const SVG_URL_PAINT_ATTRIBUTES = new Set(["fill", "stroke", "clip-path", "mask"]);
const SVG_VALUE_ATTRIBUTES = new Set(SVG_ATTRIBUTE_NAMES.map((name) => name.toLowerCase())
  .filter((name) => SVG_URL_PAINT_ATTRIBUTES.has(name) || !isAllowedAttribute(name)));

function isAllowedAttribute(name: string): boolean {
  return ALLOWED_ATTRIBUTES.has(name)
    || ALLOWED_DATA_ATTRIBUTES.has(name)
    || ALLOWED_ATTRIBUTE_PREFIXES.some((prefix) => name.startsWith(prefix));
}

const RESOURCE_ATTRIBUTES = new Set(["src", "poster", "data"]);
const REMOVED_ELEMENTS = new Set(["embed", "foreignobject", "form", "iframe", "object"]);
const TABLE_STYLE_ELEMENTS = new Set([
  "caption", "col", "colgroup", "table", "tbody", "td", "tfoot", "th", "thead", "tr",
]);
const SAFE_GRADIENT_COLOR = String.raw`(?:#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})|${SAFE_COLOR_NAME_PATTERN})`;
const SAFE_GRADIENT_STOP = `${SAFE_GRADIENT_COLOR}(?:\\s+(?:\\d+(?:\\.\\d+)?|\\.\\d+)%?)?`;
const SAFE_LINEAR_GRADIENT = new RegExp(
  `^(?:-webkit-)?linear-gradient\\(\\s*(?:(?:-?\\d+(?:\\.\\d+)?(?:deg|grad|rad|turn)|to (?:top|bottom|left|right)(?: (?:top|bottom|left|right))?)\\s*,\\s*)?${SAFE_GRADIENT_STOP}(?:\\s*,\\s*${SAFE_GRADIENT_STOP})+\\s*\\)$`,
  "iu",
);

/** Block elements that get `dir="auto"` so right-to-left text aligns to the right like GitHub. */
const AUTO_DIRECTION_ELEMENTS = new Set([
  "p", "h1", "h2", "h3", "h4", "h5", "h6", "li", "blockquote", "td", "th",
]);
/** The only values the `dir` attribute may keep. */
const SAFE_DIR_VALUES = new Set(["ltr", "rtl", "auto"]);

const NATURALLY_FOCUSABLE_ELEMENTS = new Set(["a", "button", "input", "select", "textarea", "summary"]);

// @implements_req SwRS-MDOKFSTUDIO-GFM-017
export function sanitizeTableStyle(tagName: string, style: string): string | undefined {
  if (!TABLE_STYLE_ELEMENTS.has(tagName.toLowerCase())) {
    return undefined;
  }

  const declarations = new Map<string, string>();
  for (const declaration of style.split(";")) {
    const separator = declaration.indexOf(":");
    if (separator < 0) {
      continue;
    }
    const property = declaration.slice(0, separator).trim().toLowerCase();
    const value = declaration.slice(separator + 1).trim().toLowerCase();
    const safeValue = safeTableStyleValue(property, value);
    if (safeValue) {
      declarations.set(property, safeValue);
    }
  }

  return declarations.size > 0
    ? Array.from(declarations, ([property, value]) => `${property}: ${value}`).join("; ")
    : undefined;
}

function safeTableStyleValue(property: string, value: string): string | undefined {
  if (property === "background" && SAFE_LINEAR_GRADIENT.test(value)) {
    return value;
  }
  if (property === "width" && /^(?:\d{1,2}(?:\.\d{1,2})?|100)%$/u.test(value)) {
    return value;
  }
  if (property === "-webkit-background-clip" && value === "text") {
    return value;
  }
  if (
    ["background-color", "color", "-webkit-text-fill-color"].includes(property)
    && isSafeOkfColor(value)
  ) {
    return value;
  }
  return undefined;
}

function attr(node: HtmlNode, name: string): HtmlAttribute | undefined {
  return node.attrs?.find((candidate) => candidate.name === name);
}

function setAttr(node: HtmlNode, name: string, value: string): void {
  const existing = attr(node, name);
  if (existing) {
    existing.value = value;
    return;
  }
  node.attrs ??= [];
  node.attrs.push({ name, value });
}

function removeAttr(node: HtmlNode, name: string): void {
  if (node.attrs) {
    node.attrs = node.attrs.filter((candidate) => candidate.name !== name);
  }
}

/** Content nested deeper than {@link MAX_SANITIZER_DEPTH} is cut with this visible marker. */
const DEPTH_MARKER_TEXT = "[Content cut: nesting is too deep for the preview.]";

interface WalkFrame {
  node: HtmlNode;
  children: HtmlNode[];
  index: number;
  removed: Set<HtmlNode> | undefined;
}

interface WalkStats {
  hasMath: boolean;
}

function addDiagnostic(
  diagnostics: SecurityDiagnostic[],
  code: string,
  message: string,
  value?: string,
): void {
  diagnostics.push({ code, message, value });
}

/**
 * Rewrites the descendants of `root` depth first with an explicit stack, so the nesting depth of
 * the input never reaches the call stack. Content below {@link MAX_SANITIZER_DEPTH} is replaced
 * by a visible marker.
 */
function walkChildren(
  root: HtmlNode,
  context: HtmlRewriteContext,
  diagnostics: SecurityDiagnostic[],
  tableStyles: Map<string, string>,
  stats: WalkStats,
): void {
  if (!root.childNodes || root.childNodes.length === 0) return;
  const stack: WalkFrame[] = [{ node: root, children: root.childNodes, index: 0, removed: undefined }];
  while (stack.length > 0) {
    const frame = stack[stack.length - 1]!;
    if (frame.index >= frame.children.length) {
      if (frame.removed !== undefined && frame.node.childNodes) {
        frame.node.childNodes = frame.node.childNodes.filter((candidate) => !frame.removed!.has(candidate));
      }
      stack.pop();
      continue;
    }
    const child = frame.children[frame.index++]!;
    // Text and comment nodes carry no tag or attributes: skip `rewriteNode` completely.
    if (child.tagName === undefined && (child.nodeName === "#text" || child.nodeName === "#comment")) {
      continue;
    }
    if (!rewriteNode(child, frame, context, diagnostics, tableStyles, stats)) {
      continue;
    }
    const grandChildren = child.childNodes;
    if (!grandChildren || grandChildren.length === 0) {
      continue;
    }
    if (stack.length >= MAX_SANITIZER_DEPTH) {
      child.childNodes = [{ nodeName: "#text", value: DEPTH_MARKER_TEXT }];
      addDiagnostic(diagnostics, "truncated-depth", "Cut content nested too deeply for the preview.");
      continue;
    }
    stack.push({ node: child, children: grandChildren, index: 0, removed: undefined });
  }
}

function markRemoved(frame: WalkFrame, child: HtmlNode): void {
  frame.removed ??= new Set();
  frame.removed.add(child);
}

// @implements_req SwRS-MDOKFSTUDIO-GFM-016
// @implements_req SwRS-MDOKFSTUDIO-MDEXT-002
function rewriteNode(
  node: HtmlNode,
  frame: WalkFrame,
  context: HtmlRewriteContext,
  diagnostics: SecurityDiagnostic[],
  tableStyles: Map<string, string>,
  stats: WalkStats,
): boolean {
  const tagName = (node.tagName ?? node.nodeName).toLowerCase();
  // @implements_req SwRS-MDOKFSTUDIO-TRUST-009
  if (REMOVED_ELEMENTS.has(tagName)) {
    markRemoved(frame, node);
    addDiagnostic(diagnostics, "blocked-active-element", `Removed <${tagName}> from preview output.`);
    return false;
  }

  // @implements_req SwRS-MDOKFSTUDIO-TRUST-010
  if (tagName === "link") {
    markRemoved(frame, node);
    const isStylesheet = attr(node, "rel")?.value.toLowerCase().split(/\s+/u).includes("stylesheet");
    const stylesheet = attr(node, "href");
    if (!isStylesheet || !stylesheet) {
      addDiagnostic(diagnostics, "blocked-element", "Removed <link> from preview output.");
      return false;
    }
    const resolved = context.resolveResource(stylesheet.value, context.outputRoot);
    if (resolved) {
      context.processStylesheet?.(resolved.path);
    } else {
      addDiagnostic(diagnostics, "blocked-stylesheet", "Removed a stylesheet outside staged output.", stylesheet.value);
    }
    return false;
  }

  if (!tagName.startsWith("#") && !ALLOWED_ELEMENTS.has(tagName)) {
    markRemoved(frame, node);
    addDiagnostic(diagnostics, "blocked-element", `Removed <${tagName}> from preview output.`);
    return false;
  }

  // @implements_req SwRS-MDOKFSTUDIO-TRUST-005
  if (tagName === "script") {
    // No document script reaches the preview. The host adds its own scripts after sanitizing.
    markRemoved(frame, node);
    if (attr(node, "src")) {
      addDiagnostic(diagnostics, "blocked-script", "Removed script from preview output.");
    } else {
      addDiagnostic(diagnostics, "blocked-inline-script", "Removed inline script from preview output.");
    }
    return false;
  }

  if (tagName === "style") {
    markRemoved(frame, node);
    addDiagnostic(diagnostics, "blocked-inline-style", "Removed inline style from preview output.");
    return false;
  }

  // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-003
  if (tagName === "img" && !attr(node, "alt")) {
    setAttr(node, "alt", "");
  }

  if (tagName === "meta" && attr(node, "http-equiv")?.value.trim().toLowerCase() === "refresh") {
    markRemoved(frame, node);
    addDiagnostic(diagnostics, "blocked-refresh", "Removed automatic navigation from preview output.");
    return false;
  }

  let hasDir = false;
  let hasTabindex = false;
  let hasSourceFile = false;
  let hasSourceLine = false;
  let hasPreviewBlock = false;

  const attrs = node.attrs;
  if (attrs && attrs.length > 0) {
    // Iterate by snapshot only when attrs exist; fast path avoids copying when untouched.
    const snapshot = attrs.slice();
    for (let index = 0; index < snapshot.length; index += 1) {
      const attribute = snapshot[index]!;
      const name = attribute.name.toLowerCase();
      if (name === "class") {
        if (!stats.hasMath && attribute.value.includes("math")) stats.hasMath = true;
        continue;
      }
      if (name === "data-myst-table-style") {
        removeAttr(node, attribute.name);
        const safeStyle = sanitizeTableStyle(tagName, attribute.value);
        if (safeStyle) {
          const className = `myst-inline-table-style-${tableStyles.size + 1}`;
          const classNames = (attr(node, "class")?.value ?? "").split(/\s+/u).filter(Boolean);
          if (!classNames.includes(className)) {
            classNames.push(className);
          }
          setAttr(node, "class", classNames.join(" "));
          tableStyles.set(className, safeStyle);
        } else {
          addDiagnostic(
            diagnostics,
            "blocked-inline-table-style",
            "Removed an unsupported inline table style.",
          );
        }
        continue;
      }
      // @implements_req SwRS-MDOKFSTUDIO-GFM-003
      if (name === "dir") {
        const direction = attribute.value.trim().toLowerCase();
        if (SAFE_DIR_VALUES.has(direction)) {
          attribute.value = direction;
          hasDir = true;
        } else {
          removeAttr(node, attribute.name);
          addDiagnostic(diagnostics, "blocked-dir", "Removed an unsupported dir value.", attribute.value);
        }
        continue;
      }
      const directiveRule = directiveAttributeRule(name);
      if (directiveRule) {
        if (!directiveRule.valid(attribute.value, tagName)) {
          removeAttr(node, attribute.name);
          addDiagnostic(diagnostics, directiveRule.diagnostic.code, directiveRule.diagnostic.message);
        }
        continue;
      }
      // @implements_req SwRS-MDOKFSTUDIO-MDEXT-004
      if (name === "data-okf-color" || name === "data-okf-background") {
        if (tagName !== "span" || !isSafeOkfColor(attribute.value)) {
          removeAttr(node, attribute.name);
          addDiagnostic(diagnostics, "removed-unsafe-style", "Removed unsafe style attribute.");
        }
        continue;
      }
      if (name === "style" && tagName === "span") {
        removeAttr(node, attribute.name);
        let dropped = false;
        const kept = new Map<string, string>();
        for (const declaration of attribute.value.split(";")) {
          if (declaration.trim() === "") continue;
          const separator = declaration.indexOf(":");
          const property = separator < 0 ? "" : declaration.slice(0, separator).trim().toLowerCase();
          const value = separator < 0 ? "" : declaration.slice(separator + 1).trim();
          if ((property === "color" || property === "background-color") && isSafeOkfColor(value)) {
            kept.set(property, value);
          } else {
            dropped = true;
          }
        }
        if (kept.has("color")) setAttr(node, "data-okf-color", kept.get("color") ?? "");
        if (kept.has("background-color")) setAttr(node, "data-okf-background", kept.get("background-color") ?? "");
        if (dropped || kept.size === 0) {
          addDiagnostic(diagnostics, "removed-unsafe-style", "Removed unsafe style attribute.");
        }
        continue;
      }
      // @implements_req SwRS-MDOKFSTUDIO-TRUST-009
      if (name.startsWith("on") || name === "srcdoc" || name === "style") {
        removeAttr(node, attribute.name);
        addDiagnostic(diagnostics, "blocked-event-attribute", `Removed unsafe ${attribute.name} attribute.`);
        continue;
      }

      const svgValue = node.namespaceURI === SVG_NAMESPACE && SVG_VALUE_ATTRIBUTES.has(name);
      if (svgValue && !isSafeSvgPresentationValue(attribute.value)) {
        removeAttr(node, attribute.name);
        addDiagnostic(diagnostics, "blocked-attribute", `Removed unsafe ${attribute.name} value.`);
        continue;
      }

      if (!isAllowedAttribute(name) && !svgValue) {
        removeAttr(node, attribute.name);
        addDiagnostic(diagnostics, "blocked-attribute", `Removed unsupported ${attribute.name} attribute.`);
        continue;
      }

      if (name === "tabindex") hasTabindex = true;
      else if (name === "data-sphinx-source-file") hasSourceFile = true;
      else if (name === "data-sphinx-source-line") hasSourceLine = true;
      else if (name === "data-sphinx-preview-block") hasPreviewBlock = true;

      // @implements_req SwRS-MDOKFSTUDIO-TRUST-008
      if (name === "srcset") {
        const rewritten = rewriteSrcset(attribute.value, (request) => {
          const resolved = context.resolveResource(request, context.outputRoot);
          return resolved?.uri;
        });
        if (rewritten) {
          attribute.value = rewritten;
        } else {
          removeAttr(node, attribute.name);
          addDiagnostic(diagnostics, "blocked-srcset", "Removed a srcset with no safe local candidates.");
        }
        continue;
      }

      // @implements_req SwRS-MDOKFSTUDIO-TRUST-008
      if (RESOURCE_ATTRIBUTES.has(name)) {
        const resolved = context.resolveResource(attribute.value, context.outputRoot);
        if (resolved) {
          attribute.value = resolved.uri;
        } else {
          removeAttr(node, attribute.name);
          addDiagnostic(diagnostics, "blocked-resource", "Removed a resource outside staged output.", attribute.value);
        }
        continue;
      }

      // @implements_req SwRS-MDOKFSTUDIO-TRUST-010
      // parse5 reports `xlink:href` of an SVG link with the local name `href`, so an SVG link is handled
      // exactly like an HTML link here; the `xlink:href` comparisons are kept as defence.
      if (name === "href" || name === "xlink:href") {
        const originalRequest = attribute.value;
        const link = context.resolveNavigation(originalRequest, context.outputRoot);
        // @implements_req SwRS-MDOKFSTUDIO-TRUST-009
        if (!("uri" in link) && link.kind === "external" && node.namespaceURI === SVG_NAMESPACE && (tagName === "image" || tagName === "use")) {
          // Loaded, not followed: removed by identity, so a local `href` beside a remote `xlink:href` stays.
          node.attrs = node.attrs!.filter((candidate) => candidate !== attribute);
          addDiagnostic(diagnostics, "blocked-resource", "Removed a remote reference of an SVG picture.", originalRequest);
        } else if ("uri" in link) {
          attribute.value = name === "href" && tagName === "a" ? "#" : link.uri;
          if (name === "href" && tagName === "a") {
            setAttr(node, "data-sphinx-preview-navigation", originalRequest);
          }
        } else if (link.kind === "anchor" || link.kind === "external") {
          attribute.value = link.value ?? "#";
          if (name === "href") {
            setAttr(node, "data-sphinx-preview-navigation", originalRequest);
          }
        } else if (link.kind === "deferred") {
          attribute.value = "#";
          if (name === "href") {
            setAttr(node, "data-sphinx-preview-navigation", originalRequest);
          }
        } else {
          removeAttr(node, attribute.name);
          if (name === "href") {
            setAttr(node, "data-sphinx-preview-navigation", originalRequest);
            // An unsupported link has no click action; its tooltip names the reason.
            if (link.reason && !attr(node, "title")) setAttr(node, "title", link.reason);
          }
          addDiagnostic(diagnostics, "blocked-navigation", "Removed navigation outside the preview policy.", originalRequest);
        }
      }
    }
  }

  // @implements_req SwRS-MDOKFSTUDIO-GFM-003
  if (AUTO_DIRECTION_ELEMENTS.has(tagName) && !hasDir) {
    setAttr(node, "dir", "auto");
  }

  // @implements_req SwRS-MDOKFSTUDIO-MDEXT-005
  // A mapped block is a tab stop unless it already says otherwise (a radio group's list is not).
  if (
    hasSourceFile
    && hasSourceLine
    && hasPreviewBlock
    && !NATURALLY_FOCUSABLE_ELEMENTS.has(tagName)
    && !hasTabindex
  ) {
    setAttr(node, "tabindex", "0");
  }

  return true;
}

// @implements_req SwRS-MDOKFSTUDIO-WORK-020
function injectSourceMappings(
  node: HtmlNode,
  sourceMapping: { sourceFile: string; documentId: string },
): number {
  let blockNumber = 0;
  const visit = (current: HtmlNode): void => {
    const line = attr(current, "data-line")?.value;
    if (line && /^[1-9]\d*$/u.test(line) && Number.isSafeInteger(Number(line))) {
      blockNumber += 1;
      setAttr(current, "data-sphinx-source-file", sourceMapping.sourceFile);
      setAttr(current, "data-sphinx-source-line", line);
      const endLine = attr(current, "data-end-line")?.value;
      setAttr(
        current,
        "data-sphinx-source-end-line",
        endLine && /^[1-9]\d*$/u.test(endLine) && Number(endLine) >= Number(line) ? endLine : line,
      );
      setAttr(current, "data-sphinx-preview-document", sourceMapping.documentId);
      setAttr(current, "data-sphinx-preview-block", `source-block-${blockNumber}`);
      const tagName = (current.tagName ?? current.nodeName).toLowerCase();
      if (!NATURALLY_FOCUSABLE_ELEMENTS.has(tagName) && !attr(current, "tabindex")) {
        setAttr(current, "tabindex", "0");
      }
    }
    for (const child of current.childNodes ?? []) {
      visit(child);
    }
  };
  visit(node);
  return blockNumber;
}

/**
 * Sanitizes one body-level HTML fragment and returns its serialized HTML, block count and metadata.
 * `selfContained` is false when the fragment is not a balanced piece of the page (an element, comment,
 * tag, character reference or raw text left open at its end, or nesting near the depth limit): the
 * whole page would parse it differently, so a caller that reuses the result per chunk must not.
 */
export function sanitizeHtmlFragment(fragmentHtml: string, context: HtmlRewriteContext) {
  const fragment = parseFragment(`${fragmentHtml}<!--${END_OF_CHUNK_SENTINEL}-->`) as unknown as HtmlNode;
  const children = fragment.childNodes ?? [];
  const last = children[children.length - 1];
  let selfContained = last?.nodeName === "#comment" && (last as { data?: string }).data === END_OF_CHUNK_SENTINEL;
  if (selfContained) {
    children.pop();
    selfContained = fragmentDepth(fragment) <= MAX_FRAGMENT_DEPTH;
  }
  const diagnostics: SecurityDiagnostic[] = [];
  const tableStyles = new Map<string, string>();
  const stats: WalkStats = { hasMath: false };
  walkChildren(fragment, context, diagnostics, tableStyles, stats);
  const blockCount = context.sourceMapping ? injectSourceMappings(fragment, context.sourceMapping) : 0;
  const probe: HtmlNode = { nodeName: "main", tagName: "main", attrs: [], childNodes: fragment.childNodes ?? [] };
  markAlignedFloat(probe);
  const hasAlignedFloat = (probe.attrs ?? []).some(({ name }) => name === "data-okf-aligned-float");
  context.transformTree?.(fragment as unknown as DefaultTreeAdapterTypes.Document, { hasMath: stats.hasMath });
  const topElementCount = (fragment.childNodes ?? []).filter((child) => child.tagName !== undefined).length;
  return {
    html: serialize(fragment as unknown as DefaultTreeAdapterTypes.DocumentFragment),
    diagnostics, tableStyles, blockCount, hasMath: stats.hasMath, hasAlignedFloat, topElementCount, selfContained,
  };
}

export function rewriteSphinxHtml(html: string, context: HtmlRewriteContext): HtmlRewriteResult {
  countPageParse();
  const document = parse(html) as unknown as HtmlNode;
  const diagnostics: SecurityDiagnostic[] = [];
  const tableStyles = new Map<string, string>();
  const stats: WalkStats = { hasMath: false };
  walkChildren(document, context, diagnostics, tableStyles, stats);
  if (context.sourceMapping) {
    injectSourceMappings(document, context.sourceMapping);
  }
  const body = findFirst(document, "body");
  let container: HtmlNode | undefined;
  if (body) {
    let main = findFirst(body, "main");
    if (!main) {
      main = {
        nodeName: "main",
        tagName: "main",
        attrs: [],
        childNodes: body.childNodes ?? [],
      };
      body.childNodes = [main];
    }
    setAttr(main, "id", "sphinx-myst-preview-content");
    setAttr(main, "tabindex", "-1");
    setAttr(main, "aria-label", "Markdown OKF-Schema Studio preview content");
    markAlignedFloat(main);
    container = main;
  }
  appendTableStylesheet(document, tableStyles, context.nonce);
  context.transformTree?.(document as unknown as DefaultTreeAdapterTypes.Document, { hasMath: stats.hasMath });
  if (!container) {
    return { html: serialize(document as unknown as DefaultTreeAdapterTypes.Document), diagnostics };
  }
  // The content and the rest of the page are written apart, so the builder never has to look for the
  // content in the finished text: the content container holds a comment with a random token while
  // the rest is serialized, and the token marks where the content goes.
  const asTreeElement = container as unknown as DefaultTreeAdapterTypes.Element;
  const content = serialize(asTreeElement);
  const token = createNonce().replace(/[^A-Za-z0-9]/gu, "");
  container.childNodes = [{ nodeName: "#comment", data: token } as unknown as HtmlNode];
  const shell = serialize(document as unknown as DefaultTreeAdapterTypes.Document);
  const marker = `<!--${token}-->`;
  const outer = serializeOuter(asTreeElement);
  const openingTag = outer.slice(0, outer.indexOf(marker));
  const at = shell.indexOf(marker);
  return {
    html: context.skipCombinedHtml ? "" : `${shell.slice(0, at)}${content}${shell.slice(at + marker.length)}`,
    diagnostics,
    parts: { shell, content, token: marker, openingTag },
  };
}

const HEAD_OPENING = /<head(?:\s[^>]*)?>/iu;
const HEAD_CLOSING = /<\/head\s*>/giu;
const CSP_META = /<meta\s[^>]*?\bhttp-equiv\s*=\s*["']?content-security-policy["']?[^>]*>/giu;

function escapeAttributeValue(value: string): string {
  return value.replace(/&/gu, "&amp;").replace(/"/gu, "&quot;").replace(/\u00a0/gu, "&nbsp;");
}

const SERIALIZED_PREFIX =
  /^(?:<!DOCTYPE[^>]*>)?(?:<!--(?:(?!-->)[\s\S])*-->)*<html(?:\s+[^\s"'>/=]+(?:="[^"]*")?)*>$/iu;

// @implements_req SwRS-MDOKFSTUDIO-TRUST-006
/**
 * Puts the policy as the first element of `<head>` and drops any policy meta the head already has.
 * A string splice on the head of a page the sanitizer wrote (one parse of the page is enough); a
 * document without an explicit head goes through the tree instead.
 */
export function injectContentSecurityPolicy(html: string, contentSecurityPolicy: string): string {
  const opening = HEAD_OPENING.exec(html);
  // The splice is safe only when everything before the head is the serializer's own prefix; a head-like
  // text inside an attribute value of the root element would otherwise swallow the policy.
  if (!opening || !SERIALIZED_PREFIX.test(html.slice(0, opening.index))) {
    return injectContentSecurityPolicyInTree(html, contentSecurityPolicy);
  }
  const headStart = opening.index + opening[0].length;
  HEAD_CLOSING.lastIndex = headStart;
  const headEnd = HEAD_CLOSING.exec(html)?.index ?? -1;
  const headContent = headEnd === -1 ? html.slice(headStart) : html.slice(headStart, headEnd);
  const meta = `<meta http-equiv="Content-Security-Policy" content="${escapeAttributeValue(contentSecurityPolicy)}">`;
  return `${html.slice(0, headStart)}${meta}${headContent.replace(CSP_META, "")}${headEnd === -1 ? "" : html.slice(headEnd)}`;
}

function injectContentSecurityPolicyInTree(html: string, contentSecurityPolicy: string): string {
  countPageParse();
  const document = parse(html) as unknown as HtmlNode;
  const head = findFirst(document, "head");
  if (!head) {
    return html;
  }
  head.childNodes = (head.childNodes ?? []).filter((node) => {
    const tagName = (node.tagName ?? node.nodeName).toLowerCase();
    return !(tagName === "meta" && attr(node, "http-equiv")?.value.toLowerCase() === "content-security-policy");
  });
  head.childNodes.unshift({
    nodeName: "meta",
    tagName: "meta",
    attrs: [
      { name: "http-equiv", value: "Content-Security-Policy" },
      { name: "content", value: contentSecurityPolicy },
    ],
    childNodes: [],
  });
  return serialize(document as unknown as DefaultTreeAdapterTypes.Document);
}

function findFirst(node: HtmlNode, tagName: string): HtmlNode | undefined {
  if ((node.tagName ?? node.nodeName).toLowerCase() === tagName) {
    return node;
  }
  for (const child of node.childNodes ?? []) {
    const found = findFirst(child, tagName);
    if (found) {
      return found;
    }
  }
  return undefined;
}

function appendTableStylesheet(document: HtmlNode, tableStyles: ReadonlyMap<string, string>, nonce: string): void {
  if (tableStyles.size === 0) return;
  const head = findFirst(document, "head");
  if (!head) return;
  const css = Array.from(tableStyles, ([className, style]) => `.${className} { ${style}; }`).join("\n");
  head.childNodes ??= [];
  head.childNodes.push({
    nodeName: "style",
    tagName: "style",
    attrs: [{ name: "nonce", value: nonce }, { name: "data-sphinx-preview-table-styles", value: "" }],
    childNodes: [{ nodeName: "#text", value: css }],
  });
}

export function sanitizeCss(
  css: string,
  resolveResource: (request: string) => string | undefined,
  onBlocked?: (kind: "import" | "url", request: string) => void,
): string {
  let sanitized = css.replace(
    /@import\b[^\n;{}]*(?:;|(?=\n|$))/giu,
    (whole) => {
      const match = whole.match(
        /@import\b\s*(?:url\(\s*)?(?:"([^"]*)"|'([^']*)'|([^\s;)]+))\s*\)?/iu,
      );
      const request = (match?.[1] ?? match?.[2] ?? match?.[3] ?? "").trim();
      const safe = request.startsWith("#") ? request : resolveResource(request);
      if (!safe && request) {
        onBlocked?.("import", request);
      }
      return safe ? `@import url("${safe}");` : "/* blocked @import */";
    },
  );
  sanitized = sanitized.replace(
    /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)/giu,
    (whole, doubleQuoted: string, singleQuoted: string, bare: string) => {
      const request = (doubleQuoted ?? singleQuoted ?? bare ?? "").trim();
      const safe = request.startsWith("#") ? request : resolveResource(request);
      if (!safe && request && !request.startsWith("#")) {
        onBlocked?.("url", request);
      }
      return `url("${safe ?? "about:blank"}")`;
    },
  );
  sanitized = sanitized.replace(/expression\s*\([^)]*\)/giu, "none");
  sanitized = sanitized.replace(/-moz-binding\s*:[^;]+;?/giu, "");
  return sanitized;
}
