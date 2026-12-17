import { inAdded, type ContentChange } from "./contentChange";

/**
 * Applies the width a MyST figure or image asked for (`:width:`). The renderer keeps it as
 * `data-okf-width` because inline styles are blocked by the CSP; the page sets it through the
 * CSSOM. A figure that floats left or right takes the width itself (its image then fills it), so a
 * percentage stays relative to the column. A drawn diagram carries the width on its image or inline
 * SVG (`diagramRuntime.ts`), which sits inside the diagram element: its figure is the nearest
 * diagram figure.
 */
export function applyFigureSizes(document: Document, change?: ContentChange): void {
  const content = "#sphinx-myst-preview-content";
  // A patch asks only the blocks it made: a kept block has its sizes already.
  size(change && !change.whole
    ? inAdded(change, SIZED) as HTMLElement[]
    : Array.from(document.querySelectorAll<HTMLElement>(`${content} img[data-okf-width], ${content} .myst-diagram svg[data-okf-width]`)));
}

const SIZED = "img[data-okf-width], .myst-diagram svg[data-okf-width]";

function size(images: readonly HTMLElement[]): void {
  const pattern = /^\d+(?:\.\d+)?(?:px|%|em|rem)?$/u;
  images.forEach((image) => {
    const requested = (image.getAttribute("data-okf-width") ?? "").trim();
    if (!pattern.test(requested)) return;
    const width = /^\d+(?:\.\d+)?$/u.test(requested) ? requested + "px" : requested;
    const parent = image.parentElement;
    const figure = parent?.tagName === "FIGURE" ? parent : image.closest<HTMLElement>("figure.myst-diagram-figure");
    if (figure && (figure.classList.contains("align-left") || figure.classList.contains("align-right"))) {
      figure.style.setProperty("width", width);
    } else {
      image.style.setProperty("width", width);
    }
  });
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-034
/** Gives the drawn element (an `img` or an inline `svg`) the width its diagram asked for. */
export function sizeDrawnDiagram(diagram: Element, drawn: Element): void {
  const width = diagram.getAttribute("data-okf-width");
  if (width !== null) drawn.setAttribute("data-okf-width", width);
  // Only the drawn element of this diagram: the others were sized when they were drawn.
  if (drawn.hasAttribute("data-okf-width")) size([drawn as HTMLElement]);
}
