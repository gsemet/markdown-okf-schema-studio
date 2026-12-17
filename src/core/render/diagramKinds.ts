/**
 * The diagram kinds of the common renderer: one descriptor each, and the only list of them. The
 * recognised forms, the sanitizer rules, the injected scripts and the page runtime read it; other
 * code selects the generic classes `myst-diagram-figure` and `myst-diagram`. A descriptor holds
 * data and pure predicates only, so the host and the page share this module.
 */
import type { DirectiveAttributeRule } from "../directives/directive";

/** One directive option a kind adds to the shared ones (`:<name>: value`). */
export interface DiagramKindOption {
  readonly name: string;
  /** The allowed values; absent: any non-empty text. */
  readonly values?: readonly string[];
}

/** The settings a kind's script condition reads. */
export interface DiagramScriptSettings {
  readonly plantUmlRenderer: string;
}

/** The page script of a kind: a bundle under `out/bundle/`, loaded when a page needs it. */
export interface DiagramKindScript {
  readonly bundle: string;
  /** The attribute of the script element, `data-sphinx-preview-<...>`. */
  readonly attribute: string;
  /** `classic` loads with `defer`; `module` with `type="module"`. */
  readonly type: "classic" | "module";
  /** HTML texts that ask for the script, any one is enough; default `data-diagram-kind="<id>"`. */
  readonly markers?: readonly string[];
  /** Whether the settings allow the script; default: always. */
  readonly loadWhen?: (settings: DiagramScriptSettings) => boolean;
}

export interface DiagramKindDescriptor {
  /** Written as `data-diagram-kind`; the first part of the drawing cache key. */
  readonly id: string;
  /** The class stem (`myst-<cssName>-figure` ...); default `id`. */
  readonly cssName?: string;
  /** The name in messages and in `aria-label`. */
  readonly label: string;
  /** The article before the label in a sentence ("A Mermaid ...", "An Excalidraw ..."); default "A". */
  readonly article?: "A" | "An";
  /** Code block languages, lower case. */
  readonly fences: readonly string[];
  /** Directive names, lower case. */
  readonly directives: readonly string[];
  /** File endings an image link is drawn for, lower case, matched case-insensitively. */
  readonly extensions: readonly string[];
  /** File endings that stay plain images although they carry the kind's name, lower case. */
  readonly plainImageSuffixes: readonly string[];
  /** The highlight language of the source panel. */
  readonly sourceLanguage: string;
  /** The summary of the source panel; default "Diagram source". */
  readonly sourceSummary?: string;
  /** The kind's own directive options. */
  readonly options: readonly DiagramKindOption[];
  /** Sanitizer rules of the kind's own `data-*` attributes on the diagram element. */
  readonly attributes?: Readonly<Record<string, DirectiveAttributeRule>>;
  /** An extra class on the paragraph that says why a file is not read. */
  readonly fileMessageClass?: string;
  /** Absent: the registry injects nothing. */
  readonly script?: DiagramKindScript;
  /** True: the kind's own page module draws it, and the common page runtime leaves it alone. */
  readonly ownPageModule: boolean;
}

/** The kinds the extension ships. */
const SHIPPED_DIAGRAM_KINDS: readonly DiagramKindDescriptor[] = [
  {
    id: "mermaid",
    label: "Mermaid",
    fences: ["mermaid"],
    directives: ["mermaid"],
    extensions: [".mmd"],
    plainImageSuffixes: [],
    sourceLanguage: "text",
    options: [],
    script: { bundle: "mermaidPreview.js", attribute: "data-sphinx-preview-mermaid", type: "module" },
    ownPageModule: true,
  },
  {
    id: "plantuml",
    label: "PlantUML",
    fences: ["plantuml"],
    directives: ["uml", "plantuml"],
    extensions: [".puml"],
    plainImageSuffixes: [],
    sourceLanguage: "text",
    options: [],
    fileMessageClass: "myst-plantuml-error",
    script: {
      bundle: "plantumlPreview.js",
      attribute: "data-sphinx-preview-plantuml",
      type: "classic",
      loadWhen: (settings) => settings.plantUmlRenderer === "builtin",
    },
    ownPageModule: true,
  },
  ...(["vega-lite", "vega"] as const).map((id): DiagramKindDescriptor => ({
    id,
    cssName: "vega",
    label: "Chart",
    fences: [id],
    directives: [id],
    extensions: [id === "vega" ? ".vg.json" : ".vl.json"],
    plainImageSuffixes: [],
    sourceLanguage: "text",
    sourceSummary: "Chart source",
    options: [],
    // One script for both kinds: they agree on the attribute, the type and the condition.
    script: { bundle: "vegaPreview.js", attribute: "data-sphinx-preview-vega", type: "classic" },
    ownPageModule: true,
  })),
  {
    id: "excalidraw",
    label: "Excalidraw",
    article: "An",
    fences: ["excalidraw"],
    directives: ["excalidraw"],
    extensions: [".excalidraw"],
    plainImageSuffixes: [".excalidraw.svg", ".excalidraw.png"],
    sourceLanguage: "json",
    options: [],
    script: { bundle: "excalidrawPreview.js", attribute: "data-sphinx-preview-excalidraw", type: "classic" },
    ownPageModule: false,
  },
  {
    id: "drawio",
    label: "draw.io",
    fences: ["drawio"],
    directives: ["drawio"],
    extensions: [".drawio"],
    plainImageSuffixes: [".drawio.svg", ".drawio.png"],
    sourceLanguage: "xml",
    options: [{ name: "page" }],
    script: { bundle: "drawioPreview.js", attribute: "data-sphinx-preview-drawio", type: "classic" },
    ownPageModule: false,
  },
];

/**
 * The directive names of shipped kinds that mystmd defines too (as a name or an alias). They are
 * removed from mystmd's own directives, so the parser leaves them to the common renderer.
 */
// @implements_req SwRS-MDOKFSTUDIO-DIAG-033
export const MYSTMD_DIAGRAM_DIRECTIVES: readonly string[] = ["mermaid"];

/** A directive as `myst-parser` lists it. */
export interface MystDirectiveSpec {
  readonly name: string;
  readonly alias?: string | readonly string[];
}

/** The directive specs without those whose name or alias is one of `names`. */
export function withoutMystDirectives<Spec extends MystDirectiveSpec>(
  specs: readonly Spec[],
  names: readonly string[],
): Spec[] {
  const removed = new Set(names);
  return specs.filter((spec) => ![spec.name, ...[spec.alias ?? []].flat()].some((name) => removed.has(name)));
}

let registered = SHIPPED_DIAGRAM_KINDS;

/** The registered kinds. Read it at the time of use: a test may register its own. */
export function diagramKinds(): readonly DiagramKindDescriptor[] {
  return registered;
}

/** For tests: registers `kinds` instead of the shipped ones until the returned function runs. */
export function useDiagramKindsForTest(kinds: readonly DiagramKindDescriptor[]): () => void {
  const previous = registered;
  registered = kinds;
  return () => {
    registered = previous;
  };
}

/** The class stem of a kind. */
export function diagramCssName(kind: DiagramKindDescriptor): string {
  return kind.cssName ?? kind.id;
}

/** The kind of a code block language. */
export function diagramKindOfFence(language: string | undefined): DiagramKindDescriptor | undefined {
  const name = language?.toLowerCase();
  return name ? diagramKinds().find((kind) => kind.fences.includes(name)) : undefined;
}

/** The kind of a directive name. */
export function diagramKindOfDirective(directive: string | undefined): DiagramKindDescriptor | undefined {
  const name = directive?.toLowerCase();
  return name ? diagramKinds().find((kind) => kind.directives.includes(name)) : undefined;
}

/**
 * The kind of an image URL that names a diagram file: a relative path (no scheme, not rooted),
 * without query or fragment, with one of the kind's endings and none of its plain image endings.
 */
export function diagramKindOfImageUrl(url: string | undefined): DiagramKindDescriptor | undefined {
  if (!url || /^(?:[a-z][a-z\d+.-]*:|[/\\])|[?#]/iu.test(url)) return undefined;
  const lower = url.toLowerCase();
  return diagramKinds().find((kind) => kind.extensions.some((extension) => lower.endsWith(extension))
    && !kind.plainImageSuffixes.some((suffix) => lower.endsWith(suffix)));
}

/** One script element a page needs. */
export interface DiagramScriptTag {
  readonly bundle: string;
  readonly attribute: string;
  readonly type: "classic" | "module";
}

/**
 * The scripts the rendered HTML asks for, one per bundle: a kind asks for its script when the HTML
 * holds any of its markers and its condition accepts the settings. The HTML may come in pieces (the
 * chunks of a page that is kept in parts): the markers hold no newline, so none lies across two.
 */
export function diagramScripts(html: string | readonly string[], settings: DiagramScriptSettings): DiagramScriptTag[] {
  const pieces = typeof html === "string" ? [html] : html;
  const tags = new Map<string, DiagramScriptTag>();
  for (const { id, script } of diagramKinds()) {
    if (!script || tags.has(script.bundle)) continue;
    const markers = script.markers ?? [`data-diagram-kind="${id}"`];
    if (!markers.some((marker) => pieces.some((piece) => piece.includes(marker))) || script.loadWhen?.(settings) === false) continue;
    tags.set(script.bundle, { bundle: script.bundle, attribute: script.attribute, type: script.type });
  }
  return [...tags.values()];
}

/**
 * Why two kinds that share a bundle cannot: they get one script element, so they must agree on its
 * attribute, its type and its condition (the same function).
 */
export function diagramScriptConflicts(kinds: readonly DiagramKindDescriptor[]): string[] {
  const first = new Map<string, { id: string; script: DiagramKindScript }>();
  const conflicts: string[] = [];
  for (const { id, script } of kinds) {
    if (!script) continue;
    const other = first.get(script.bundle);
    if (!other) {
      first.set(script.bundle, { id, script });
      continue;
    }
    for (const field of ["attribute", "type", "loadWhen"] as const) {
      if (other.script[field] !== script[field]) {
        conflicts.push(`${other.id} and ${id} share ${script.bundle} and differ on ${field}`);
      }
    }
  }
  return conflicts;
}
