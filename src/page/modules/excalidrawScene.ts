/**
 * The pure part of the Excalidraw drawer: reading a scene from its text, keeping only the pictures
 * the drawer accepts, and building the `@font-face` rules of the families a scene uses. It touches
 * no DOM and imports no engine, so unit tests load it directly.
 */

/** The pieces of an Excalidraw scene file the drawer reads. */
export interface ExcalidrawSceneFile {
  readonly type?: unknown;
  readonly elements: readonly unknown[];
  readonly appState?: Record<string, unknown>;
  readonly files?: Record<string, unknown>;
}

/** The font families of Excalidraw (`FONT_FAMILY`) the drawer bundles, by the number a text element holds. */
export const EXCALIDRAW_FONT_FAMILIES: Readonly<Record<number, string>> = {
  1: "Virgil",
  3: "Cascadia",
  5: "Excalifont",
  6: "Nunito",
  7: "Lilita One",
  8: "Comic Shanns",
  9: "Liberation Sans",
};

/** The family a text element without a `fontFamily` takes (Excalidraw's default, Excalifont). */
const DEFAULT_FONT_FAMILY = 5;

const IMAGE_DATA_URL = /^data:image\/(?:png|jpeg|gif|webp|svg\+xml)[;,]/iu;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

// @implements_req SwRS-MDOKFSTUDIO-DIAG-133
/** Reads the scene text. Throws "Not an Excalidraw scene: ..." when it is not a scene. */
export function parseExcalidrawScene(source: string): ExcalidrawSceneFile {
  let parsed: unknown;
  try {
    parsed = JSON.parse(source);
  } catch (error) {
    throw new Error(`Not an Excalidraw scene: the text is not valid JSON (${error instanceof Error ? error.message : String(error)}).`);
  }
  if (!isRecord(parsed)) throw new Error("Not an Excalidraw scene: the JSON is not an object.");
  if (parsed.type !== undefined && parsed.type !== "excalidraw") {
    throw new Error(`Not an Excalidraw scene: "type" is ${JSON.stringify(parsed.type)}, not "excalidraw".`);
  }
  if (!Array.isArray(parsed.elements)) throw new Error('Not an Excalidraw scene: there is no "elements" list.');
  return {
    type: parsed.type,
    elements: parsed.elements,
    appState: isRecord(parsed.appState) ? parsed.appState : undefined,
    files: isRecord(parsed.files) ? parsed.files : undefined,
  };
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-131
/** The pictures of a scene whose `dataURL` is a `data:image/` PNG, JPEG, GIF, WebP or SVG URL; the others are dropped. */
export function acceptedSceneFiles(files: Record<string, unknown> | undefined): Record<string, unknown> {
  const kept: Record<string, unknown> = {};
  for (const [id, file] of Object.entries(files ?? {})) {
    if (isRecord(file) && typeof file.dataURL === "string" && IMAGE_DATA_URL.test(file.dataURL)) kept[id] = file;
  }
  return kept;
}

/** Whether `element` is drawn: an element that is not marked deleted. */
export const isVisibleElement = (element: unknown): boolean => isRecord(element) && element.isDeleted !== true;

/** The bundled families the text elements of a scene use, in first-use order. */
export function usedFontFamilies(elements: readonly unknown[]): string[] {
  const families: string[] = [];
  for (const element of elements) {
    if (!isRecord(element) || element.type !== "text" || element.isDeleted === true) continue;
    const number = typeof element.fontFamily === "number" ? element.fontFamily : DEFAULT_FONT_FAMILY;
    const family = EXCALIDRAW_FONT_FAMILIES[number];
    if (family !== undefined && !families.includes(family)) families.push(family);
  }
  return families;
}

/** One font file as the bundle holds it. */
export interface FontFileData {
  readonly family: string;
  readonly data: string;
  readonly unicodeRange?: string;
  readonly weight?: string;
}

/** The `@font-face` rules (data: URLs) of every file of the given families. */
export function fontFaceRules(families: readonly string[], files: readonly FontFileData[]): string {
  return files
    .filter((file) => families.includes(file.family))
    .map((file) => `@font-face{font-family:${JSON.stringify(file.family)};font-display:swap;src:url(data:font/woff2;base64,${file.data}) format("woff2");`
      + `${file.weight ? `font-weight:${file.weight};` : ""}${file.unicodeRange ? `unicode-range:${file.unicodeRange};` : ""}}`)
    .join("\n");
}
