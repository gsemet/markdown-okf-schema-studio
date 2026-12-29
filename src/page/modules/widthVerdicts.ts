/**
 * Which wide candidates of Auto width keep the verdict of the last measure (widthMode.ts). A measure
 * uncaps every candidate, so measuring them all at each content update restyles them all. A verdict
 * is kept only while everything it was read from is seen to be the same; in every other case the
 * element is measured again.
 */
import { ALIGNED_FLOAT_ATTRIBUTE } from "../../core/preview/alignedFloat";
import { BADGE, MARK } from "./commentPlan";
import { BADGE_AFTER, BADGED } from "./commentPlacements";
import { SOURCE_POSITION_ATTRIBUTES } from "./contentMorph";

/** Elements whose size can change with no change of the page that is seen here. */
const SELF_SIZING = "input, video, iframe, canvas, object, embed";
/**
 * Attributes of the content, the body and the root that change during normal reading and a content
 * update, and size nothing: the identity of the shown render, the passing hint of the collapsed
 * toolbar, what moved last (pointer or keyboard), whether motion is allowed, whether a sticky
 * heading shows, and whether incoming changes are shown (style rules read it only to hide toolbar
 * buttons).
 */
const NO_SIZE = new Set([
  "data-sphinx-preview-document-version", "data-sphinx-preview-request-id",
  "data-sphinx-preview-toolbar-hint", "data-sphinx-preview-actions-owner",
  "data-sphinx-preview-motion", "data-sphinx-preview-sticky-headings-active",
  "data-okf-incoming-changes",
]);
/**
 * Root properties the page writes while the reader scrolls or the toolbar settles. Style rules use
 * them for vertical places only, but for the two sizes of the float beside the toolbar, and what is
 * beside that float is never kept.
 */
const VERTICAL = /--sphinx-preview-(?:reading-offset|toolbar-bottom|first-bar-bottom|first-clearance|toolbar-float-width|toolbar-float-height):[^;]*;?/gu;
const FLOAT_HEIGHT = "--sphinx-preview-toolbar-float-height";
/**
 * Attributes of a block that size nothing: line numbers, the mark of a block with a comment badge, and
 * the mark of a block an incoming change meets (no style rule reads it).
 */
const NOT_CONTENT = new Set<string>([...SOURCE_POSITION_ATTRIBUTES, BADGED, "data-sphinx-preview-changed"]);
/**
 * What a comment highlight writes on an image or a code block it frames (commentPlacements.ts): it
 * sizes nothing. A code block is a tab stop with or without a thread, so its `tabindex` is not ignored.
 */
const IMAGE_MARK = new Set<string>([MARK, "data-okf-comment-resolved", "tabindex", "role", "aria-haspopup"]);
const CODE_MARK = new Set<string>([MARK, "data-okf-comment-resolved", "role", "aria-haspopup"]);
const FRAMED = new Map<string, ReadonlySet<string>>([["IMG", IMAGE_MARK], ["PRE", CODE_MARK]]);

export interface WidthVerdicts {
  /** Of `wrappers`, those whose verdict of the last measure still holds. */
  keep(wrappers: Element[]): Element[];
  /** Call at the end of a measure with the wrappers it decided, and those it left as `keep` saw them. */
  remember(wrappers: Element[], untouched: ReadonlySet<Element>): void;
  forget(): void;
}

// The content of a node as far as it sizes. A comment highlight is its text and a badge out of the
// flow is nothing (commentStyles.ts), so showing the comments again changes no content.
const contentOf = (node: Node): string => {
  if (node.nodeType === 3) return (node.nodeValue ?? "").replace(/</gu, "&lt;");
  if (node.nodeType !== 1) return "";
  const element = node as Element;
  const inner = (): string => Array.from(element.childNodes ?? [], contentOf).join("");
  if (element.tagName === "MARK" && element.hasAttribute(MARK)) return inner();
  if (element.tagName === "BUTTON" && element.hasAttribute(BADGE) && !element.hasAttribute(BADGE_AFTER)) return "";
  const framed = element.hasAttribute(MARK) ? FRAMED.get(element.tagName) : undefined;
  const attributes = Array.from(element.attributes ?? [])
    .filter((attribute) => !NOT_CONTENT.has(attribute.name) && !framed?.has(attribute.name))
    .map((attribute) => ` ${attribute.name}=${JSON.stringify(attribute.value)}`);
  return `<${element.tagName}${attributes.join("")}>${inner()}</>`;
};

// The boxes of the wrapper a verdict is read from; undefined: never kept.
const boxesOf = (wrapper: Element): string | undefined => {
  const element = wrapper as HTMLElement;
  if (!(element.offsetWidth > 0) || wrapper.matches?.(SELF_SIZING) || wrapper.querySelector?.(SELF_SIZING)) {
    return undefined;
  }
  const sizes = [element.offsetWidth, element.offsetHeight, element.offsetLeft, element.scrollWidth];
  for (const box of Array.from(wrapper.querySelectorAll?.("table, pre") ?? [])) {
    sizes.push(box.scrollWidth, box.clientWidth);
  }
  const images = wrapper.tagName === "IMG" ? [wrapper] : Array.from(wrapper.querySelectorAll?.("img") ?? []);
  for (const image of images as HTMLImageElement[]) {
    if (!image.complete) return undefined;
    sizes.push(image.naturalWidth, image.naturalHeight);
  }
  return sizes.join(" ");
};

// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-022
// @implements_req SwRS-MDOKFSTUDIO-REVIEW-043
export function createWidthVerdicts(
  document: Document,
  window: Window & typeof globalThis,
  content: Element | null,
): WidthVerdicts {
  let verdicts = new Map<Element, string>();
  let environment = "";
  // Style sheets added or changed, and fonts that finished loading.
  let styleChanges = 0;
  // Without a way to see the style sheets change, nothing is kept.
  const watched = content !== null && typeof MutationObserver !== "undefined";

  if (watched) {
    if (document.head) {
      new MutationObserver(() => { styleChanges += 1; })
        .observe(document.head, { subtree: true, childList: true, characterData: true, attributes: true });
    }
    document.fonts?.addEventListener?.("loadingdone", () => { styleChanges += 1; });
  }

  // Whether the element is beside the float that keeps the first lines clear of the toolbar.
  const besideToolbar = (element: Element): boolean => {
    const float = parseFloat(document.documentElement.style?.getPropertyValue?.(FLOAT_HEIGHT) ?? "") || 0;
    if (float === 0) return false;
    const padding = parseFloat(window.getComputedStyle?.(content!)?.paddingTop ?? "") || 0;
    return element.getBoundingClientRect().top - content!.getBoundingClientRect().top < padding + float;
  };

  // The content `keep` read of each wrapper, for `remember` of the same pass.
  let contents = new Map<Element, string>();

  /** What the verdict of the wrapper holds for: its content and its boxes. */
  const verdictSource = (wrapper: Element, known?: string): string | undefined => {
    const boxes = besideToolbar(wrapper) ? undefined : boxesOf(wrapper);
    if (boxes === undefined) return undefined;
    const inner = known ?? contentOf(wrapper);
    contents.set(wrapper, inner);
    return `${boxes} ${inner}`;
  };

  // Everything outside the blocks a style rule can read: theme, modes, zoom, TOC, fonts.
  const surroundings = (): string => {
    const parts: unknown[] = [
      window.devicePixelRatio, window.innerHeight, window.getComputedStyle?.(content!)?.font, styleChanges,
    ];
    for (let element: Element | null = content; element; element = element.parentElement) {
      for (const attribute of Array.from(element.attributes ?? [])) {
        if (NO_SIZE.has(attribute.name)) continue;
        parts.push(attribute.name, attribute.name === "style"
          ? attribute.value.replace(VERTICAL, "").replace(/\s+/gu, "") : attribute.value);
      }
    }
    return JSON.stringify(parts);
  };

  const forget = (): void => {
    verdicts = new Map();
  };

  return {
    forget,
    keep(wrappers) {
      contents = new Map();
      // A float narrows whatever is beside it, from wherever it is written.
      if (verdicts.size === 0 || content!.hasAttribute(ALIGNED_FLOAT_ATTRIBUTE) || surroundings() !== environment) return [];
      return wrappers.filter((wrapper) => verdicts.has(wrapper) && verdictSource(wrapper) === verdicts.get(wrapper));
    },
    remember(wrappers, untouched) {
      if (!watched) return;
      forget();
      for (const wrapper of wrappers) {
        const source = verdictSource(wrapper, untouched.has(wrapper) ? contents.get(wrapper) : undefined);
        if (source !== undefined) verdicts.set(wrapper, source);
      }
      contents = new Map();
      environment = surroundings();
    },
  };
}
