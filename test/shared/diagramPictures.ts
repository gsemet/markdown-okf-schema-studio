/**
 * What the diagrams of a preview hold, read in its page (Playwright `evaluate`), for the walks of
 * the diagram use cases on the walk bench and in VS Code. A walk reads the text of each picture, so
 * an empty picture does not pass.
 */

/** One diagram of the page. */
export interface Picture {
  /** `data-render-state` of the diagram. */
  readonly state: string | null;
  /** Drawn: its state is `rendered` and its image is decoded, or it holds a live `svg`. */
  readonly drawn: boolean;
  /** The text the picture writes, without its style sheets. */
  readonly text: string;
  /** The address of the image of the picture, or the markup of its live `svg`; "" without one. */
  readonly source: string;
  /** The colour of the first text of the picture; "" without one. */
  readonly textColour: string;
}

/** The diagrams of the content that match `selector`, in document order. Runs in the page. */
export function readPictures(selector: string): Picture[] {
  return Array.from(document.querySelectorAll(`#sphinx-myst-preview-content ${selector}`)).map((diagram) => {
    const image = diagram.querySelector("img");
    const live = image ? null : diagram.querySelector("svg");
    const address = image?.getAttribute("src") ?? "";
    let text = "";
    let textColour = "";
    if (address.startsWith("data:image/svg+xml")) {
      // Read as a string: parsed in the page of VS Code, the styles of the picture are refused by the
      // page's policy, and reported as if the page had broken it.
      const markup = decodeURIComponent(address.slice(address.indexOf(",") + 1))
        .replace(/<!--[\s\S]*?-->|<style\b[\s\S]*?<\/style>/gu, "");
      const named: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };
      text = markup.replace(/<!\[CDATA\[([\s\S]*?)\]\]>|<[^>]*>/gu, "$1")
        .replace(/&(#x[\da-f]+|#\d+|lt|gt|amp|quot|apos);/giu, (_entity, name: string) =>
          named[name] ?? String.fromCodePoint(Number(`0${name.slice(1)}`)));
      textColour = /<text\b[^>]*?\sfill="([^"]*)"/u.exec(markup)?.[1] ?? "";
    } else if (live) {
      text = live.textContent ?? "";
      const words = live.querySelector("text");
      textColour = words ? getComputedStyle(words).fill : "";
    }
    const state = diagram.getAttribute("data-render-state");
    return {
      state,
      drawn: state === "rendered" && (image ? image.complete && image.naturalWidth > 0 : live !== null),
      text,
      source: image ? address : live?.outerHTML ?? "",
      textColour,
    };
  });
}

/** True when the page shows exactly `count` diagrams and each is drawn. */
export const allDrawn = (pictures: readonly Picture[], count: number): boolean =>
  pictures.length === count && pictures.every((picture) => picture.drawn);

/** The SVG of the picture of an image whose address is a data URI. */
export const markupOf = (picture: Picture): string =>
  decodeURIComponent(picture.source.slice(picture.source.indexOf(",") + 1));

/**
 * How an Excalidraw picture takes the theme: the fill of the fixture's rectangle as the file writes
 * it, whether the whole drawing is turned over for a dark page, and whether it carries its fonts.
 */
export function excalidrawLook(picture: Picture): { fileFill: boolean; turnedForDark: boolean; fonts: boolean } {
  const markup = markupOf(picture);
  return {
    fileFill: markup.includes('fill="#a5d8ff"'),
    turnedForDark: /<svg\b[^>]*\sfilter="invert\(/u.test(markup),
    fonts: /@font-face[^}]*url\(\s*["']?data:/u.test(markup),
  };
}

/** The relative luminance, from 0 (black) to 1 (white), of `#rrggbb`, `rgb(...)`, `black` or `white`. */
export function luminanceOf(colour: string): number {
  const named = ({ black: "#000000", white: "#ffffff" } as Record<string, string>)[colour.toLowerCase()] ?? colour;
  const hex = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})/iu.exec(named);
  const channels = hex
    ? hex.slice(1).map((part) => Number.parseInt(part, 16))
    : (named.match(/[\d.]+/gu) ?? []).slice(0, 3).map(Number);
  if (channels.length !== 3) throw new Error(`Not a colour this reads: "${colour}"`);
  const [red, green, blue] = channels.map((value) => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
}

/** What a diagram that could not be drawn says. */
export interface Failure {
  readonly state: string | null;
  /** Its messages, one paragraph each. */
  readonly messages: string[];
  /** The reason it folds away. */
  readonly reason: string;
  readonly images: number;
}

/** The message of each diagram of `selector` that holds one, in document order. Runs in the page. */
export function readFailures(selector: string): Failure[] {
  return Array.from(document.querySelectorAll(`#sphinx-myst-preview-content ${selector}`), (diagram) => ({
    state: diagram.getAttribute("data-render-state"),
    messages: Array.from(diagram.querySelectorAll(".myst-diagram-error p, p.myst-diagram-error"), (p) => p.textContent ?? ""),
    reason: diagram.querySelector("details pre")?.textContent ?? "",
    images: diagram.querySelectorAll("img").length,
  }));
}

/** The free space on each side of the image of each diagram of `selector`, in pixels. Runs in the page. */
export function readSides(selector: string): Array<{ left: number; right: number }> {
  return Array.from(document.querySelectorAll(`#sphinx-myst-preview-content ${selector}`), (diagram) => {
    const box = diagram.getBoundingClientRect();
    const image = diagram.querySelector("img")!.getBoundingClientRect();
    return { left: image.left - box.left, right: box.right - image.right };
  });
}

/** True when each image of `sides` stands in the middle of its diagram. */
export const centred = (sides: ReadonlyArray<{ left: number; right: number }>): boolean =>
  sides.every(({ left, right }) => left > 0 && Math.abs(left - right) <= 1.5);

/** The float and the widths, in pixels, of the figure of `selector`. Runs in the page. */
export function readFigureShape(selector: string): { float: string; column: number; figure: number; picture: number } {
  const element = document.querySelector<HTMLElement>(`#sphinx-myst-preview-content ${selector}`)!;
  const column = element.parentElement!;
  const style = getComputedStyle(column);
  return {
    float: getComputedStyle(element).float,
    column: column.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight),
    figure: element.getBoundingClientRect().width,
    picture: element.querySelector("img")!.getBoundingClientRect().width,
  };
}

/** The colour behind the text of the page. Runs in the page. */
export function readPageColour(): string {
  for (const element of [document.body, document.documentElement]) {
    const colour = getComputedStyle(element).backgroundColor;
    if (!/rgba\(.*,\s*0\)$/u.test(colour)) return colour;
  }
  // A transparent page shows what is behind it: the editor in VS Code, else the white of the browser.
  return getComputedStyle(document.documentElement).getPropertyValue("--vscode-editor-background").trim() || "white";
}
