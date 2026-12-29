/**
 * What the walks of the preview use cases read and press in a preview page, the same on the walk
 * bench and in a real window. The functions that read run in the page (`page.evaluate`,
 * `locator.evaluate`), so each one stands alone.
 */
import type { Page } from "playwright-core";

/** Presses a toolbar button, named by its attribute, after showing the view controls when it needs them. */
export async function pressToolbar(surface: Pick<Page, "locator">, attribute: string): Promise<void> {
  const firstRow = ["data-sphinx-preview-refresh", "data-sphinx-preview-edit-toggle"];
  if (!firstRow.includes(attribute)
    && await surface.locator("html").getAttribute("data-sphinx-preview-toolbar-state") === "collapsed") {
    await surface.locator("[data-sphinx-preview-toolbar-collapse]").click();
  }
  await surface.locator(`[${attribute}]`).click();
}

/** How far the page scrolls sideways; 1 px is rounding. */
export function pageOverflow(): number {
  return document.documentElement.scrollWidth - document.documentElement.clientWidth;
}

/** A table: its width, how much of it its own box hides, and how far the last column lies out of the box. */
export function tableBox(table: Element): { width: number; hidden: number; lastColumnOut: number } {
  const box = table.getBoundingClientRect();
  const last = Array.from(table.querySelectorAll("tr > :last-child")).at(-1)!.getBoundingClientRect();
  return { width: box.width, hidden: table.scrollWidth - table.clientWidth, lastColumnOut: last.right - box.right };
}

/** The text column, and the room on each of its two sides in the page. */
export function columnBox(): { width: number; left: number; right: number } {
  const box = document.querySelector("#sphinx-myst-preview-content")!.getBoundingClientRect();
  return { width: box.width, left: box.left, right: document.documentElement.clientWidth - box.right };
}

/** How far below the top of the pane the first element of the document starts. */
export function firstElementTop(): number {
  return document.querySelector("#sphinx-myst-preview-content")!.firstElementChild!.getBoundingClientRect().top;
}

/** The words of the document's text lines that lie under the floating toolbar. */
export function textUnderToolbar(): string[] {
  const bar = document.querySelector("[data-sphinx-preview-toolbar]")!.getBoundingClientRect();
  const texts = document.createTreeWalker(document.querySelector("#sphinx-myst-preview-content")!, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => (node.textContent?.trim() && !node.parentElement?.closest("button")
      ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
  });
  const covered: string[] = [];
  for (let node = texts.nextNode(); node; node = texts.nextNode()) {
    const range = document.createRange();
    range.selectNodeContents(node);
    if (Array.from(range.getClientRects()).some((line) => line.width > 0 && line.right > bar.left + 1
      && line.left < bar.right - 1 && line.bottom > bar.top + 1 && line.top < bar.bottom - 1)) {
      covered.push((node.textContent ?? "").trim());
    }
  }
  return covered;
}

/** True when the floating toolbar covers a part of the element. */
export function underToolbar(element: Element): boolean {
  const bar = document.querySelector("[data-sphinx-preview-toolbar]")!.getBoundingClientRect();
  const box = element.getBoundingClientRect();
  return box.right > bar.left + 1 && box.left < bar.right - 1 && box.bottom > bar.top + 1 && box.top < bar.bottom - 1;
}

/** How far below the floating toolbar an element starts; negative when it starts beside it. */
export function belowToolbar(element: Element): number {
  return element.getBoundingClientRect().top
    - document.querySelector("[data-sphinx-preview-toolbar]")!.getBoundingClientRect().bottom;
}

/** The room on each side of the text of an element, inside its padding. */
export function textRoom(element: Element): { left: number; right: number } {
  const texts = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => (node.textContent?.trim() && !node.parentElement?.closest("button")
      ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
  });
  const rects: DOMRect[] = [];
  for (let node = texts.nextNode(); node; node = texts.nextNode()) {
    const range = document.createRange();
    range.selectNodeContents(node);
    rects.push(...Array.from(range.getClientRects()));
  }
  const box = element.getBoundingClientRect();
  const style = getComputedStyle(element);
  return {
    left: Math.min(...rects.map((rect) => rect.left)) - box.left - parseFloat(style.paddingLeft),
    right: box.right - parseFloat(style.paddingRight) - Math.max(...rects.map((rect) => rect.right)),
  };
}

/** The elements of a document in Arabic and in English, by selector and first words. */
export const SCRIPT_PAIRS: ReadonlyArray<readonly [selector: string, arabic: string, english: string]> = [
  ["p", "هذه فقرة", "This paragraph is in English"],
  ["h1, h2", "عنوان باللغة", "An English title"],
  ["li", "عنصر قائمة", "A list item in English"],
  ["blockquote p", "اقتباس", "A quote in English"],
  ["td, th", "خلية", "Cell"],
];

/** Records the text of every block the page marks as updated, from now on. */
export function watchUpdatedBlocks(): void {
  const updated: string[] = [];
  Object.assign(document, { walkUpdated: updated });
  new MutationObserver((records) => {
    for (const record of records) {
      const element = record.target as Element;
      if (element.hasAttribute("data-sphinx-preview-updated")) updated.push((element.textContent ?? "").trim());
    }
  }).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ["data-sphinx-preview-updated"] });
}

/** The blocks recorded since `watchUpdatedBlocks`. */
export function updatedBlocks(): string[] {
  return (document as unknown as { walkUpdated: string[] }).walkUpdated;
}

/**
 * The paragraph a writer adds whose render the test makes fail (`setRenderOverrideForTests` with
 * {@link failingRender}): the text itself renders. The failure is simulated, so that no fix of the
 * renderer takes it away.
 */
export const FAILING_PARAGRAPH = "The render of this paragraph fails.";
/** The reason that failed render gives. */
export const RENDER_FAILURE_REASON = "Simulated render failure";

/** A render override that always fails, with that reason only for a source that holds the paragraph. */
export function failingRender(source: string): Promise<never> {
  return Promise.reject(new Error(source.includes(FAILING_PARAGRAPH)
    ? RENDER_FAILURE_REASON : "A render of a source without the added paragraph"));
}

/** What a theme mode paints: the page, the toolbar, the heading band and the border of a note. */
export function themeColours(): { page: string; toolbar: string; band: string; bandText: string; noteBorder: string } {
  const style = (selector: string): CSSStyleDeclaration => getComputedStyle(document.querySelector(selector)!);
  return {
    page: style("body").backgroundColor,
    toolbar: style("[data-sphinx-preview-toolbar]").backgroundColor,
    band: style("[data-sphinx-preview-sticky-headings]").backgroundColor,
    bandText: style("[data-sphinx-preview-sticky-headings]").color,
    noteBorder: style("#sphinx-myst-preview-content .admonition").borderTopColor,
  };
}

/** The colours of the three modes that paint the page themselves. */
export const FORCED_COLOURS: Readonly<Record<"dark" | "white" | "cream", ReturnType<typeof themeColours>>> = {
  dark: {
    page: "rgb(30, 30, 30)", toolbar: "rgb(37, 37, 38)", band: "rgb(30, 30, 30)", bandText: "rgb(212, 212, 212)",
    noteBorder: "rgb(69, 69, 69)",
  },
  white: {
    page: "rgb(255, 255, 255)", toolbar: "rgb(243, 243, 243)", band: "rgb(255, 255, 255)", bandText: "rgb(31, 31, 31)",
    noteBorder: "rgb(200, 200, 200)",
  },
  cream: {
    page: "rgb(245, 241, 232)", toolbar: "rgb(251, 248, 241)", band: "rgb(245, 241, 232)", bandText: "rgb(43, 42, 39)",
    noteBorder: "rgb(214, 205, 189)",
  },
};

/** The modes the Theme button goes through from Cream, the default, with what it says in each. */
export const THEME_CYCLE: ReadonlyArray<readonly [mode: string, label: string, tooltip: string]> = [
  ["current", "Preview theme: Current theme", "Current theme (click for dark theme)"],
  ["dark", "Preview theme: Dark theme", "Dark theme (click for white theme)"],
  ["white", "Preview theme: White theme", "White theme (click for cream theme)"],
  ["cream", "Preview theme: Cream theme", "Cream theme (click for current theme)"],
];

/** Records every transition and animation that starts in the page, from now on. */
export function watchMotion(): void {
  const target = window as unknown as { walkMotion?: string[] };
  if (target.walkMotion) {
    target.walkMotion.length = 0;
    return;
  }
  const seen: string[] = [];
  target.walkMotion = seen;
  document.addEventListener("transitionrun", (event) => {
    seen.push(`transition ${(event as TransitionEvent).propertyName} of ${(event.target as Element).tagName}`);
  }, true);
  document.addEventListener("animationstart", (event) => {
    seen.push(`animation ${(event as AnimationEvent).animationName} of ${(event.target as Element).tagName}`);
  }, true);
}

/** What `watchMotion` recorded; `undefined` when the page it watched is gone. */
export function recordedMotion(): string[] | undefined {
  return (window as unknown as { walkMotion?: string[] }).walkMotion;
}

/** The size of the document's text and the width of its column. */
export function textSizes(): { font: number; column: number } {
  const content = document.querySelector("#sphinx-myst-preview-content")!;
  return {
    font: parseFloat(getComputedStyle(content.querySelector("p")!).fontSize),
    column: content.getBoundingClientRect().width,
  };
}

/**
 * Watches the toolbar rows of a page from its start: the load hint unrolls them for less than a
 * second, so the watch is set before the page runs.
 */
export function watchToolbarHint(): void {
  const seen: string[] = [];
  (window as unknown as { __walkHint: string[] }).__walkHint = seen;
  new MutationObserver(() => {
    const rows = document.querySelector<HTMLElement>("[data-sphinx-preview-toolbar-more]");
    if (!rows) return;
    const hint = document.documentElement.hasAttribute("data-sphinx-preview-toolbar-hint");
    const now = rows.hidden ? "rolled up" : hint ? "unrolled" : "open";
    if (seen[seen.length - 1] !== now) seen.push(now);
  }).observe(document, { attributes: true, childList: true, subtree: true });
}

export const toolbarHint = (): string[] => (window as unknown as { __walkHint?: string[] }).__walkHint ?? [];

/** The expanded toolbar: the buttons of each row, and the ones without a title, outside the pane or overlapping. */
export function toolbarLayout(): { rows: number[]; untitled: number; outside: number; overlapping: number } {
  const rows = Array.from(document.querySelectorAll("[data-sphinx-preview-toolbar-row]")).map((row) =>
    Array.from(row.querySelectorAll("button")).filter((button) => button.getBoundingClientRect().width > 0));
  const buttons = rows.flat();
  const boxes = buttons.map((button) => button.getBoundingClientRect());
  return {
    rows: rows.map((row) => row.length),
    untitled: buttons.filter((button) => !button.getAttribute("title")).length,
    outside: boxes.filter((box) => box.left < 0 || box.right > window.innerWidth || box.top < 0).length,
    overlapping: boxes.filter((box, index) => boxes.slice(index + 1).some((other) =>
      box.right - other.left > 1 && other.right - box.left > 1 && box.bottom - other.top > 1 && other.bottom - box.top > 1)).length,
  };
}

/** The sticky band: its lines, whether it casts a shadow, and whether a paragraph passes under it. */
export function stickyBand(): { lines: string[]; shadow: boolean; textUnder: boolean } {
  const band = document.querySelector<HTMLElement>("[data-sphinx-preview-sticky-headings]");
  if (!band || band.hidden) return { lines: [], shadow: false, textUnder: false };
  const box = band.getBoundingClientRect();
  return {
    lines: (band.textContent ?? "").split("\n").filter((line) => line !== ""),
    shadow: band.hasAttribute("data-scrolled-under") && getComputedStyle(band).boxShadow !== "none",
    textUnder: Array.from(document.querySelectorAll("#sphinx-myst-preview-content p")).some((paragraph) => {
      const rect = paragraph.getBoundingClientRect();
      return rect.height > 0 && rect.top < box.bottom && rect.bottom > box.top;
    }),
  };
}

/** The entries of the table of contents column, in order, and the one marked as current. */
export function tocEntries(): { entries: string[]; current: string | null; visible: boolean } {
  const items = Array.from(document.querySelectorAll("[data-sphinx-preview-toc-entry]"));
  const text = (item: Element): string =>
    item.querySelector("button:not([data-sphinx-preview-toc-twisty])")?.textContent?.trim() ?? "";
  const current = items.find((item) => item.hasAttribute("data-sphinx-preview-toc-current"));
  const column = document.querySelector<HTMLElement>("nav[data-sphinx-preview-toc]");
  return {
    entries: items.map(text),
    current: current ? text(current) : null,
    visible: !!column && column.getBoundingClientRect().width > 0 && getComputedStyle(column).visibility !== "hidden",
  };
}

/** How far the heading with `text` is from the reading line of the page, in pixels. */
export function fromReadingLine(text: string): number {
  const heading = Array.from(document.querySelectorAll("#sphinx-myst-preview-content :is(h1, h2, h3, h4)"))
    .find((element) => element.textContent?.includes(text));
  if (!heading) throw new Error(`no heading "${text}"`);
  const line = Number.parseFloat(document.documentElement.style.getPropertyValue("--sphinx-preview-reading-offset")) || 0;
  return heading.getBoundingClientRect().top - line;
}

/** The source line of the first block that shows below the reading line: where the reader is. */
export function readingBlockLine(): number {
  const line = Number.parseFloat(document.documentElement.style.getPropertyValue("--sphinx-preview-reading-offset")) || 0;
  const block = Array.from(document.querySelectorAll<HTMLElement>("#sphinx-myst-preview-content > [data-sphinx-source-line]"))
    .find((element) => element.getBoundingClientRect().bottom > line);
  if (!block) throw new Error("no block below the reading line");
  return Number(block.dataset.sphinxSourceLine);
}

/** Whether an element starts at or below the bottom of the band of sticky headings. */
export function startsBelowBand(element: Element): boolean {
  const band = document.querySelector("[data-sphinx-preview-sticky-headings]")!;
  return element.getBoundingClientRect().top >= band.getBoundingClientRect().bottom - 1;
}
