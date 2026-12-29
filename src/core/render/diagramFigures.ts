/**
 * The "diagram figures" pass: every form of a registered diagram kind (a fence, a directive, an
 * image link, the picture of a `{figure}` or `{image}`) becomes one MyST figure holding the common
 * markup, early enough for captions, numbers, references and image wrapping to treat it as a
 * `{figure}`. A pass that parses Markdown later applies the same conversion to what it parsed.
 */
import { type DiagramDirectiveParts, splitDiagramDirective } from "./diagramDirective";
import {
  diagramCssName,
  type DiagramKindDescriptor,
  diagramKindOfDirective,
  diagramKindOfFence,
  diagramKindOfImageUrl,
} from "./diagramKinds";
import { emptyDiagramDirectiveText, unreadDiagramFileText } from "./diagramRefusal";
import { diagramAttributesOf } from "./diagramKindSteps";
import { isLoneImage } from "./diagramSites";
import { type MystNode, setHast, sourcePositionProperties } from "./mystNode";
import { normalizeImageSize } from "./mystNormalize";
import type { RenderDiagnostic } from "./mystTypes";

/** What the conversion needs from the render. */
export interface DiagramConversion {
  readonly diagnostics: RenderDiagnostic[];
  /** Parses the Markdown of a caption. */
  readonly parse: (source: string) => MystNode;
  /**
   * Receives each PlantUML include base written to the HTML (`data-plantuml-base`): the host
   * accepts these, and only these, as the base of an include request. The AST is the only source.
   */
  readonly plantUmlBases?: Set<string>;
}

/** The node fields the conversion reads or sets besides those every pass shares. */
type DiagramNode = MystNode & { alt?: string; width?: string; enumerated?: boolean };

/** Where a node is: the nearest node with source lines, and what surrounds it. */
interface Place {
  readonly owner: MystNode;
  readonly inLink: boolean;
}

/** One drawing: what the diagram element and its source panel show. */
interface Drawing {
  readonly source: string;
  readonly alt?: string;
  readonly width?: string;
  /** The file as written, and the link to it. */
  readonly file?: { readonly request: string; readonly href: string };
  readonly options?: ReadonlyMap<string, string>;
  /** `data-*` attributes a per-kind step set on the node. */
  readonly attributes?: Readonly<Record<string, string>>;
}

/** How a drawing's figure is placed and named. */
interface Framing {
  readonly align?: string;
  readonly label?: string;
  readonly caption?: string;
  readonly classes?: string;
  /** False: the figure takes no number, even with a label. */
  readonly numbered?: boolean;
}

const ALIGNMENTS = new Set(["left", "center", "right"]);
const SHARED_OPTIONS = new Set(["alt", "width", "align", "caption", "label", "name"]);

function lineOf(node: MystNode): number | undefined {
  return node.position?.start?.line;
}

function warn(conversion: DiagramConversion, message: string, node: MystNode): void {
  const line = lineOf(node);
  conversion.diagnostics.push({ message, severity: "warning", ...(line === undefined ? {} : { line }) });
}

/** A node that renders as one element built here; the writer reads no child of it. */
function elementNode(type: string, tagName: string, properties: Record<string, unknown>, children: unknown[]): MystNode {
  const node: MystNode = { type, children: [] };
  setHast(node, tagName, properties, children);
  return node;
}

function element(tagName: string, properties: Record<string, unknown>, children: unknown[]): unknown {
  return { type: "element", tagName, properties, children };
}

function textValue(value: string): unknown {
  return { type: "text", value };
}

/** The line flags a node built from `source` keeps (an included or unmapped block). */
function lineData(source: MystNode): Record<string, unknown> {
  return {
    ...(source.data?.included === true ? { included: true } : {}),
    ...(source.data?.noSourceLine === true ? { noSourceLine: true } : {}),
  };
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-029
// @implements_req SwRS-MDOKFSTUDIO-DIAG-036
// @implements_req SwRS-MDOKFSTUDIO-DIAG-042
/** The diagram element (inside a link to its file, when it has one) and the source panel. */
function drawingNodes(conversion: DiagramConversion, kind: DiagramKindDescriptor, drawing: Drawing): MystNode[] {
  const css = diagramCssName(kind);
  const options = drawing.options && drawing.options.size > 0
    ? JSON.stringify(Object.fromEntries([...drawing.options].sort(([a], [b]) => (a < b ? -1 : 1))))
    : undefined;
  const generic: Record<string, unknown> = {
    className: ["myst-diagram", `myst-${css}-diagram`],
    "data-diagram-kind": kind.id,
    "aria-label": `${kind.label} diagram`,
    ...(drawing.alt ? { "data-diagram-alt": drawing.alt } : {}),
    ...(drawing.width ? { "data-okf-width": drawing.width } : {}),
    ...(drawing.file ? { "data-diagram-file": drawing.file.request } : {}),
    ...(options ? { "data-diagram-options": options } : {}),
  };
  const extra = Object.entries(drawing.attributes ?? {})
    .filter(([name]) => name.startsWith("data-") && !Object.hasOwn(generic, name));
  const properties = { ...generic, ...Object.fromEntries(extra) };
  const base = properties["data-plantuml-base"];
  if (typeof base === "string") conversion.plantUmlBases?.add(base);
  const source = textValue(drawing.source);
  const content = drawing.file
    ? elementNode("diagramLink", "a", { className: ["myst-diagram-file"], href: drawing.file.href }, [
      element("div", properties, [source]),
    ])
    : elementNode("diagramContent", "div", properties, [source]);
  const panel = elementNode("diagramSource", "details", { className: ["myst-diagram-source", `myst-${css}-source`] }, [
    element("summary", {}, [textValue(kind.sourceSummary ?? "Diagram source")]),
    element("pre", {}, [element("code", { className: [`language-${kind.sourceLanguage}`] }, [textValue(drawing.source)])]),
  ]);
  return [content, panel];
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-087
/**
 * What stands in place of a diagram that cannot be shown. `refusedFile`: it names a file, so it still
 * counts in the rank of the diagrams; an empty directive does not.
 */
function refusalNode(kind: DiagramKindDescriptor, message: string, source: MystNode, refusedFile = false): MystNode {
  const css = diagramCssName(kind);
  const node = elementNode("diagramFileError", "div", {
    class: `myst-diagram-file-error myst-${css}-file-error`,
    ...(refusedFile ? { "data-diagram-refused": "true" } : {}),
    ...sourcePositionProperties(source, lineOf(source)),
  }, [
    element("p", {
      className: ["myst-diagram-file-message", ...(kind.fileMessageClass ? [kind.fileMessageClass] : [])],
    }, [textValue(message)]),
  ]);
  node.position = source.position;
  return node;
}

/** The identifier a label gives, as MyST normalizes it. */
function identifierOf(label: string): string {
  return label.replace(/[\t\n\r ]+/gu, " ").replace(/['‘’"“”]+/gu, "").trim().toLowerCase();
}

/** Without lines of its own: a click on it reaches the figure. */
function unpositioned(node: MystNode): MystNode {
  delete node.position;
  node.children?.forEach(unpositioned);
  return node;
}

function captionNode(conversion: DiagramConversion, caption: string): MystNode {
  const first = conversion.parse(caption).children?.[0];
  const paragraph: MystNode = first?.type === "paragraph"
    ? unpositioned(first)
    : { type: "paragraph", children: [{ type: "text", value: caption }] };
  paragraph.data = { ...paragraph.data, noSourceLine: true };
  return { type: "caption", children: [paragraph] };
}

// A MyST figure container, so that "figure captions", numbering and references see a `{figure}`.
function figureNode(
  conversion: DiagramConversion,
  kind: DiagramKindDescriptor,
  content: MystNode[],
  framing: Framing,
  source: MystNode,
): MystNode {
  const classes = [
    "myst-diagram-figure",
    `myst-${diagramCssName(kind)}-figure`,
    framing.classes,
    framing.align ? `align-${framing.align}` : undefined,
  ].filter(Boolean).join(" ");
  const caption = framing.caption ? captionNode(conversion, framing.caption) : undefined;
  const identifier = framing.label ? identifierOf(framing.label) : "";
  const numbered = framing.numbered ?? Boolean(caption || identifier);
  const figure: DiagramNode = {
    type: "container",
    kind: "figure",
    class: classes,
    position: source.position,
    children: [...content, ...(caption ? [caption] : [])],
    ...(identifier ? { identifier, label: framing.label } : {}),
    ...(numbered ? {} : { enumerated: false }),
  };
  figure.data = {
    ...lineData(source),
    // Only these classes: the writer adds `numbered` of its own.
    hProperties: { class: classes, ...sourcePositionProperties(source, lineOf(source)) },
  };
  return figure;
}

/** What the parser makes of an option written with no value (`:page:`) once the directive is folded back to text. */
const BARE_OPTION_VALUE = "true";

interface DirectiveOptions {
  readonly alt?: string;
  readonly width?: string;
  readonly align?: string;
  readonly caption?: string;
  readonly label?: string;
  readonly kindOptions: ReadonlyMap<string, string>;
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-034
/** The options of a diagram directive; each one it cannot use gives a warning and is ignored. */
function readOptions(
  conversion: DiagramConversion,
  kind: DiagramKindDescriptor,
  node: MystNode,
  written: ReadonlyMap<string, string>,
): DirectiveOptions {
  const directive = `The {${node.name}} directive`;
  const kindOptions = new Map<string, string>();
  const refuse = (name: string, value: string): void =>
    warn(conversion, `${directive} does not allow "${value}" for :${name}:; it is ignored.`, node);
  for (const [name, value] of written) {
    if (SHARED_OPTIONS.has(name)) continue;
    const option = kind.options.find((candidate) => candidate.name === name);
    if (!option) warn(conversion, `${directive} has no :${name}: option; it is ignored.`, node);
    else {
      // The parser reads an option written without a value as `true`: for an option that has no
      // `values`, that is no value (a page named `true` is picked by its number).
      const given = !option.values && value === BARE_OPTION_VALUE ? "" : value;
      if (option.values ? option.values.includes(given) : given !== "") kindOptions.set(name, given);
      else refuse(name, given);
    }
  }
  let align = written.get("align");
  if (align !== undefined && !ALIGNMENTS.has(align)) {
    refuse("align", align);
    align = undefined;
  }
  // As in mystmd: the option is `label`, `name` its alias.
  if (written.has("label") && written.has("name")) {
    warn(conversion, `${directive} ignores :name: because :label: is given.`, node);
  }
  const sized: DiagramNode = { type: "image", width: written.get("width") };
  normalizeImageSize(sized);
  const width = (sized.data?.hProperties as Record<string, string> | undefined)?.["data-okf-width"];
  return {
    alt: written.get("alt") || undefined,
    width,
    align,
    caption: written.get("caption") || undefined,
    label: (written.has("label") ? written.get("label") : written.get("name")) || undefined,
    kindOptions,
  };
}

/** A path as a link target: `#`, `?` and `%` are characters of the file name there. */
function fileHref(path: string): string {
  return path.replace(/%/gu, "%25").replace(/#/gu, "%23").replace(/\?/gu, "%3F");
}

/** The link target of a node's file: the request, or its path from the previewed document when an include moved it. */
function hrefOf(node: MystNode, request: string): string {
  return typeof node.data?.diagramFileHref === "string" ? node.data.diagramFileHref : request;
}

/** Why a node that names a file has no text of it; reported here unless the file read did. */
function missingFile(
  conversion: DiagramConversion,
  kind: DiagramKindDescriptor,
  node: MystNode,
  request: string,
): string | undefined {
  if (typeof node.data?.diagramFileError === "string") return node.data.diagramFileError;
  if (typeof node.data?.diagramFile === "string") return undefined;
  const message = unreadDiagramFileText(kind.label, request);
  warn(conversion, message, node);
  return message;
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-033
function fromDirective(conversion: DiagramConversion, kind: DiagramKindDescriptor, node: MystNode): MystNode {
  // The file read replaced the body with the file's text and kept the parts it had.
  const parts = (node.data?.diagramDirective as DiagramDirectiveParts | undefined) ?? splitDiagramDirective(node);
  const options = readOptions(conversion, kind, node, parts.options);
  let source = parts.source;
  let file: Drawing["file"];
  if (!source) {
    if (!parts.path) {
      const message = emptyDiagramDirectiveText(node.name ?? kind.id);
      warn(conversion, message, node);
      return refusalNode(kind, message, node);
    }
    const missing = missingFile(conversion, kind, node, parts.path);
    if (missing !== undefined) return refusalNode(kind, missing, node, true);
    source = node.value ?? "";
    file = { request: parts.path, href: fileHref(hrefOf(node, parts.path)) };
  }
  const content = drawingNodes(conversion, kind, {
    source,
    alt: options.alt,
    width: options.width,
    file,
    options: options.kindOptions,
    attributes: diagramAttributesOf(kind, node),
  });
  return figureNode(conversion, kind, content, options, node);
}

/** The drawing of a diagram image (its link, or the picture of a `{figure}` / `{image}`). */
function imageDrawing(
  conversion: DiagramConversion,
  kind: DiagramKindDescriptor,
  image: DiagramNode,
  place: MystNode,
): { nodes: MystNode[] } | { refusal: MystNode } {
  const url = image.url ?? "";
  // A picture the directive builds has no lines of its own: its messages take the directive's.
  const located: MystNode = { ...image, position: image.position ?? place.position };
  const missing = missingFile(conversion, kind, located, url);
  if (missing !== undefined) return { refusal: refusalNode(kind, missing, place, true) };
  const sized: DiagramNode = { type: "image", width: image.width };
  normalizeImageSize(sized);
  return {
    nodes: drawingNodes(conversion, kind, {
      source: image.value ?? "",
      alt: image.alt || undefined,
      width: (sized.data?.hProperties as Record<string, string> | undefined)?.["data-okf-width"],
      file: { request: url, href: hrefOf(image, url) },
      attributes: diagramAttributesOf(kind, image),
    }),
  };
}

function imageAlign(image: MystNode): string | undefined {
  return image.align !== undefined && ALIGNMENTS.has(image.align) ? image.align : undefined;
}

/** An image link, or the picture of an `{image}`, as a figure of its own. */
function fromImage(
  conversion: DiagramConversion,
  kind: DiagramKindDescriptor,
  image: DiagramNode,
  source: MystNode,
): MystNode {
  const drawing = imageDrawing(conversion, kind, image, source);
  if ("refusal" in drawing) return drawing.refusal;
  // An `{image}` may carry a label and classes: kept for references and styles, without a number.
  return figureNode(conversion, kind, drawing.nodes, {
    align: imageAlign(image),
    label: image.label,
    classes: image.class,
    numbered: false,
  }, source);
}

/** A diagram image inside a sentence stays a link to its file. */
// @implements_req SwRS-MDOKFSTUDIO-DIAG-033
function asSentenceLink(
  conversion: DiagramConversion,
  kind: DiagramKindDescriptor,
  image: DiagramNode,
  place: Place,
): MystNode {
  warn(
    conversion,
    `${kind.article ?? "A"} ${kind.label} image link is drawn only when it is alone in its paragraph.`,
    image.position ? image : place.owner,
  );
  const text: MystNode = { type: "text", value: image.alt || image.url, position: image.position };
  // Inside a link there is no second link: its text stays.
  return place.inLink ? text : { type: "link", url: image.url, children: [text], position: image.position };
}

/** The image of a paragraph that holds nothing else. */
function onlyImageOfParagraph(node: MystNode): DiagramNode | undefined {
  if (node.type !== "paragraph") return undefined;
  const content = (node.children ?? []).filter((child) => child.type !== "text" || child.value?.trim());
  return content.length === 1 && content[0].type === "image" ? content[0] : undefined;
}

/** The drawing of a figure `convertNode` built for a fence or a directive, when it has no figure traits of its own. */
function plainDrawing(built: MystNode): MystNode[] | undefined {
  const children = built.children ?? [];
  const bare = built.type === "container" && !built.identifier && !/\balign-/u.test(built.class ?? "")
    && !children.some((child) => child.type === "caption");
  return bare ? children : undefined;
}

/**
 * The picture and other lone diagrams of a figure: its own element takes them (never a figure in a
 * figure), with the classes of the first and that image's alignment. A picture that cannot be shown
 * replaces the whole figure. A fence or a directive of a kind takes the same way, unless it has a
 * label, a caption or an alignment of its own: that one stays a figure inside the figure.
 */
function convertFigure(conversion: DiagramConversion, figure: MystNode, place: Place): MystNode {
  const children = figure.children ?? [];
  const picture = children.find((child) => child.type === "image");
  const converted: MystNode[] = [];
  let first: { kind: DiagramKindDescriptor; image?: MystNode } | undefined;
  for (const child of children) {
    const image: DiagramNode | undefined = child.type === "image" ? child : onlyImageOfParagraph(child);
    const kind = image && diagramKindOfImageUrl(image.url);
    if (!image || !kind || !isLoneImage(image, child === image ? figure : child)) {
      const built = convertNode(conversion, child, figure, place);
      const own = child.type === "code" ? diagramKindOfFence(child.lang)
        : child.type === "mystDirective" ? diagramKindOfDirective(child.name) : undefined;
      const drawing = own && built.length === 1 ? plainDrawing(built[0]) : undefined;
      if (own && drawing) {
        first ??= { kind: own };
        converted.push(...drawing);
      } else {
        converted.push(...built);
      }
      continue;
    }
    const isPicture = image === picture;
    const drawing = imageDrawing(conversion, kind, image, isPicture || !image.position ? place.owner : image);
    if ("refusal" in drawing) {
      if (isPicture) return drawing.refusal;
      converted.push(drawing.refusal);
      continue;
    }
    first ??= { kind, image };
    converted.push(...drawing.nodes);
  }
  figure.children = converted;
  if (first) {
    const align = first.image ? imageAlign(first.image) : undefined;
    figure.class = [
      figure.class,
      "myst-diagram-figure",
      `myst-${diagramCssName(first.kind)}-figure`,
      align ? `align-${align}` : undefined,
    ].filter(Boolean).join(" ");
  }
  return figure;
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-029
// @implements_req SwRS-MDOKFSTUDIO-DIAG-037
/** The nodes `node`, a child of `parent`, becomes. */
function convertNode(conversion: DiagramConversion, node: MystNode, parent: MystNode, outer: Place): MystNode[] {
  const place: Place = {
    owner: node.position ? node : outer.owner,
    inLink: outer.inLink || node.type === "link" || node.type === "linkReference",
  };
  if (node.type === "code") {
    const kind = diagramKindOfFence(node.lang);
    if (!kind) return [node];
    const content = drawingNodes(conversion, kind, { source: node.value ?? "", attributes: diagramAttributesOf(kind, node) });
    return [figureNode(conversion, kind, content, {}, node)];
  }
  if (node.type === "mystDirective") {
    const kind = diagramKindOfDirective(node.name);
    if (kind) return [fromDirective(conversion, kind, node)];
  }
  if (node.type === "container" && node.kind === "figure") return [convertFigure(conversion, node, place)];
  const alone = onlyImageOfParagraph(node);
  const aloneKind = alone && diagramKindOfImageUrl(alone.url);
  if (alone && aloneKind) return [fromImage(conversion, aloneKind, alone, node)];
  if (node.type === "image") {
    const kind = diagramKindOfImageUrl(node.url);
    if (!kind) return [node];
    return [isLoneImage(node, parent)
      ? fromImage(conversion, kind, node, place.owner)
      : asSentenceLink(conversion, kind, node, place)];
  }
  convertChildren(conversion, node, place);
  return [node];
}

function convertChildren(conversion: DiagramConversion, node: MystNode, place: Place): void {
  if (!node.children) return;
  node.children = node.children.flatMap((child) => convertNode(conversion, child, node, place));
}

/** Turns every diagram under `root` into the common markup, in place. */
export function convertDiagrams(root: MystNode, conversion: DiagramConversion): void {
  convertChildren(conversion, root, { owner: root, inLink: false });
}
