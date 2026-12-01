/**
 * Excalidraw scenes for the tests: small scene files written the way the editor saves them, with only
 * the fields the package's `restore` cannot infer.
 */

/** Excalidraw's `FONT_FAMILY` numbers the tests use. */
export const EXCALIFONT = 5;
export const CASCADIA = 3;

interface TextSpec {
  readonly text: string;
  readonly fontFamily: number;
  readonly y: number;
}

let counter = 0;

function base(type: string, x: number, y: number, width: number, height: number): Record<string, unknown> {
  counter += 1;
  return {
    id: `el${counter}`, type, x, y, width, height, angle: 0, strokeColor: "#1e1e1e", backgroundColor: "transparent",
    fillStyle: "solid", strokeWidth: 2, strokeStyle: "solid", roughness: 1, opacity: 100, groupIds: [], frameId: null,
    roundness: null, seed: 1000 + counter, version: 1, versionNonce: 2000 + counter, isDeleted: false, boundElements: null,
    updated: 1, link: null, locked: false,
  };
}

/** A text element (the editor's own shape of one). */
export function textElement({ text, fontFamily, y }: TextSpec): Record<string, unknown> {
  return {
    ...base("text", 20, y, 220, 30), text, originalText: text, fontSize: 24, fontFamily, textAlign: "left", verticalAlign: "top",
    containerId: null, lineHeight: 1.25, autoResize: true,
  };
}

export function rectangleElement(): Record<string, unknown> {
  return { ...base("rectangle", 10, 10, 260, 50), backgroundColor: "#a5d8ff", roundness: { type: 3 } };
}

/** The text of a scene file. */
export function sceneText(elements: readonly Record<string, unknown>[], extra: Record<string, unknown> = {}): string {
  return JSON.stringify({ type: "excalidraw", version: 2, source: "tests", elements, appState: { viewBackgroundColor: "#ffffff" }, files: {}, ...extra }, null, 2);
}

/** A rectangle and one line of text per spec: the scene the page tests draw. */
export function sampleScene(texts: readonly Pick<TextSpec, "text" | "fontFamily">[] = [{ text: "Hello Studio", fontFamily: EXCALIFONT }]): string {
  return sceneText([rectangleElement(), ...texts.map((spec, index) => textElement({ ...spec, y: 80 + index * 50 }))]);
}

/** A scene whose only element is text in one family, for the pixel comparison. */
export function textOnlyScene(fontFamily: number, text = "Wide Mighty Wilma 0123"): string {
  return sceneText([textElement({ text, fontFamily, y: 20 })]);
}

/** A one-pixel PNG as a data URL, a scene picture the drawer keeps. */
export const PNG_DATA_URL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
