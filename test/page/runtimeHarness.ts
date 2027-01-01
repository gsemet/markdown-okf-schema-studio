/**
 * The fake page of the preview runtime unit tests: a minimal DOM, window and webview API in which
 * the runtime script runs under `node:vm`, with the queues (frames, timers, microtasks) the tests
 * drive by hand. Moved out of `scrollSync.test.ts` so other test files can boot the page; the
 * delay-aware clock (`advanceTimers`, `virtualClock`) and `runtimeScript` are opt-in additions that
 * leave the behaviour the existing tests see unchanged.
 */
import type { HiddenControl } from "../../src/core/protocol/studioMode";
import type { ViewPreferences } from "../../src/core/state/previewViewPreferences";
import * as assert from "node:assert/strict";
import * as path from "node:path";
import * as vm from "node:vm";

import { buildSync, type BuildOptions } from "esbuild";

import { RUNTIME_CONTEXT_ATTRIBUTE, serializeRuntimeContext } from "../../src/core/protocol/bootContext";
import { highlightLanguageNames } from "../../src/core/render/highlight";
import { HARNESS_PAGE } from "../shared/previewIdentity";

const repositoryRoot = path.resolve(__dirname, "../../..");

const pageBundles = new Map<number, string>();

/**
 * The measured zone the test bundle uses by default, in viewport heights each side: so wide that the
 * zone covers a whole fake page and the page measures every block, as the tests written before the
 * zone expect. A test of the zone itself asks for the shipped margin (1) with `zoneMarginViewports`.
 */
const WHOLE_PAGE_ZONE_MARGIN = 1_000;

/**
 * The page runtime the tests run: the page bundle (src/page/main.ts) built in memory with the
 * options of the shipped bundle (scripts/page-bundle.mjs), not minified, once per test process and
 * zone margin (`STUDIO_ZONE_MARGIN_VIEWPORTS`, src/page/buildConstants.ts).
 */
export function pageRuntimeScript(zoneMarginViewports = WHOLE_PAGE_ZONE_MARGIN): string {
  let bundle = pageBundles.get(zoneMarginViewports);
  if (bundle === undefined) {
    const { pageBundleOptions } = require(path.join(repositoryRoot, "scripts", "page-bundle.mjs")) as {
      pageBundleOptions(options: { highlightLanguages: readonly string[]; minify: boolean }): BuildOptions;
    };
    const options = pageBundleOptions({ highlightLanguages: highlightLanguageNames(), minify: false });
    const result = buildSync({
      ...options,
      define: { ...options.define, STUDIO_ZONE_MARGIN_VIEWPORTS: String(zoneMarginViewports) },
      absWorkingDir: repositoryRoot,
      write: false,
      logLevel: "silent",
    });
    bundle = result.outputFiles[0]!.text;
    pageBundles.set(zoneMarginViewports, bundle);
  }
  return bundle;
}

export type RuntimeListener = (event: unknown) => void;

/** A text node of the fake page: its data and the viewport top of the character at an index. */
export interface FakeTextNode {
  data: string;
  topAt(index: number): number;
}

const hasClass = (element: RuntimeElement, name: string): boolean =>
  `${element.getAttribute("class") ?? ""} ${element.className}`.split(" ").includes(name);

/** The attribute selectors of the comment and thread controls of the page. */
/** The selector of the mapped blocks (`MAPPINGS_SELECTOR`, src/page/features/pageRuntime.ts), for the query counter. */
const MAPPED_BLOCK_SELECTOR = "[data-sphinx-source-file][data-sphinx-source-line]";
const COMMENT_CONTROL_ATTRIBUTE = /^\[data-okf-(?:comment-(?:create|reply-input|reply-send|resolve|delete|delete-yes|retarget)|thread-(?:reply|delete))\]$/u;

export class RuntimeElement {
  private readonly attributes: Record<string, string>;
  private readonly listeners = new Map<string, RuntimeListener[]>();
  private readonly styleValues = new Map<string, string>();
  public readonly tagName: string;

  public readonly style = {
    height: "",
    getPropertyValue: (name: string): string => this.styleValues.get(name) ?? "",
    setProperty: (name: string, value: string): void => {
      this.styleValues.set(name, value);
    },
    removeProperty: (name: string): string => {
      const old = this.styleValues.get(name) ?? "";
      this.styleValues.delete(name);
      return old;
    },
  };

  /** Computed style values a test gives this element (for example `paddingLeft: "10px"`). */
  public computedStyle: Record<string, string> = {};

  public constructor(
    attributes: Record<string, string>,
    private readonly windowState: { scrollY: number; paletteHeight?: number; panelHeight?: number; focused?: RuntimeElement; blurOnFocusChange?: boolean },
    public top: number,
    public height = 40,
    tagName = "div",
  ) {
    this.attributes = attributes;
    this.tagName = tagName.toUpperCase();
  }

  public scrollHeight = 2_000;
  public scrollWidth = 0;
  private scrollLeftValue = 0;
  // An accessor, not a field, so a test element can override it with the browser's clamp.
  public get scrollLeft(): number {
    return this.scrollLeftValue;
  }
  public set scrollLeft(value: number) {
    this.scrollLeftValue = value;
  }
  public clientWidth = 0;
  public className = "";
  public textContent = "";
  public innerHTML = "";
  private textValue = "";
  // A text area returns every line break as LF, whatever it was given (the HTML value
  // normalisation): the harness does the same, so a CR LF source shows what a browser shows.
  public get value(): string {
    return this.textValue;
  }
  public set value(next: string) {
    this.textValue = this.tagName === "TEXTAREA" ? next.replace(/\r\n|\r/gu, "\n") : next;
  }
  public selectionStart = 0;
  public selectionEnd = 0;
  public type = "";
  public step = "";
  public checked = false;
  public hidden = true;
  public selected = false;
  public colSpan = 0;
  public disabled = false;
  public rows: number | RuntimeElement[] = 2;
  public cells: RuntimeElement[] = [];
  public rowIndex = 0;
  public cellIndex = 0;
  public focusOptions: FocusOptions | undefined;
  public selectionRange: [number, number] | undefined;
  public parentElement: RuntimeElement | undefined;
  public readonly childElements: RuntimeElement[] = [];
  public readonly insertedElements: RuntimeElement[] = [];
  public removed = false;
  public rectProvider: (() => { top: number; height: number; bottom?: number; left?: number; width?: number }) | undefined;
  public rectReadCount = 0;
  /** How many times the page read the computed style of this element (`window.getComputedStyle`). */
  public computedStyleReadCount = 0;
  /** How many times the page read the client rectangles of this element (once `trackClientRects` installed them). */
  public clientRectsReadCount = 0;
  /** True: the element has no box (display none, the content of a closed disclosure): it has no client rectangle. */
  public noBox = false;
  /** Absent like in the other fake elements, until `trackClientRects` gives the element client rectangles. */
  public getClientRects: (() => unknown[]) | undefined;
  /** Text nodes of the element, for `createTreeWalker` (a soft-wrapped paragraph's measured line tops). */
  public textNodes: FakeTextNode[] = [];

  public get childNodes(): RuntimeElement[] {
    return this.childElements;
  }

  public get children(): RuntimeElement[] {
    return this.childElements;
  }

  public get parentNode(): RuntimeElement | null {
    return this.parentElement ?? null;
  }

  public get childElementCount(): number {
    return this.childElements.length;
  }

  public get firstChild(): RuntimeElement | null {
    return this.childElements[0] ?? null;
  }

  public get firstElementChild(): RuntimeElement | null {
    return this.childElements[0] ?? null;
  }

  public getAttribute(name: string): string | null {
    return this.attributes[name] ?? null;
  }

  public hasAttribute(name: string): boolean {
    return this.getAttribute(name) !== null;
  }

  public querySelector(selector: string): RuntimeElement | null {
    if (selector === ".okf-name-cell") {
      return this.childElements.find((child) => child.getAttribute("class") === "okf-name-cell") ?? null;
    }
    if (selector === "[data-okf-value-display]") {
      return this.childElements.find((child) => child.getAttribute("data-okf-value-display") !== null) ?? null;
    }
    if (selector === "[data-okf-value-cell]") {
      return this.childElements.find((child) => child.getAttribute("data-okf-value-cell") !== null) ?? null;
    }
    if (selector === '[data-okf-edit-cell="value"]') {
      return this.childElements.find((child) => child.getAttribute("data-okf-edit-cell") === "value") ?? null;
    }
    if (selector === "[data-okf-list-item-input]") {
      return this.querySelectorAll(selector)[0] ?? null;
    }
    if (selector === "button") {
      return this.childElements.find((child) => child.tagName === "BUTTON") ?? null;
    }
    return null;
  }

  /** No element of this harness is a diagram: `matches` answers that and no more. */
  public matches(_selector: string): boolean {
    return false;
  }

  public querySelectorAll(selector: string): RuntimeElement[] {
    const matches = (element: RuntimeElement): boolean => {
      if (selector === "[data-okf-list-item-input]") {
        return element.getAttribute("data-okf-list-item-input") !== null;
      }
      if (selector === "input, button") {
        return element.tagName === "INPUT" || element.tagName === "BUTTON";
      }
      if (selector === "th, td") {
        return element.tagName === "TH" || element.tagName === "TD";
      }
      if (selector === "table") {
        return element.tagName === "TABLE";
      }
      if (selector === "button, input, textarea, select, a, span, p") {
        return ["BUTTON", "INPUT", "TEXTAREA", "SELECT", "A", "SPAN", "P"].includes(element.tagName);
      }
      // MAPPINGS_SELECTOR: the mapped blocks inside an element (the lines of a list or an item).
      if (selector === "[data-sphinx-source-file][data-sphinx-source-line]") {
        return element.getAttribute("data-sphinx-source-file") !== null
          && element.getAttribute("data-sphinx-source-line") !== null;
      }
      if (selector === "[data-okf-marker-line]") return element.getAttribute("data-okf-marker-line") !== null;
      if (selector === "tr[data-okf-field]") {
        return element.tagName === "TR" && element.getAttribute("data-okf-field") !== null;
      }
      if (selector === ".myst-code-line") return element.className.split(" ").includes("myst-code-line");
      if (selector === ".myst-tab-set" || selector === ".myst-tab") return hasClass(element, selector.slice(1));
      if (selector === "table, figure, img, pre, .myst-mermaid-diagram, .myst-diagram") {
        return ["TABLE", "FIGURE", "IMG", "PRE"].includes(element.tagName)
          || element.className.split(" ").some((name) => name === "myst-mermaid-diagram" || name === "myst-diagram");
      }
      return false;
    };
    const descendants = (element: RuntimeElement): RuntimeElement[] => element.childElements
      .flatMap((child) => [
        ...(matches(child) ? [child] : []),
        ...descendants(child),
      ]);
    return descendants(this);
  }

  public setAttribute(name: string, value: string): void {
    this.attributes[name] = value;
  }

  /** A copy with the same attributes and text (the HTML export clones the content). */
  public cloneNode(_deep?: boolean): RuntimeElement {
    const copy = new RuntimeElement({ ...this.attributes }, this.windowState, this.top, this.height, this.tagName.toLowerCase());
    copy.innerHTML = this.innerHTML;
    return copy;
  }

  /** The element as markup: its tag, attributes and `innerHTML` (the children are not serialized). */
  public get outerHTML(): string {
    const tag = this.tagName.toLowerCase();
    const attributes = Object.entries(this.attributes).map(([name, value]) => ` ${name}="${value}"`).join("");
    return `<${tag}${attributes}>${this.innerHTML}</${tag}>`;
  }

  public removeAttribute(name: string): void {
    delete this.attributes[name];
  }

  /** Gives the element `getClientRects`, counted in `clientRectsReadCount`, empty when it has `noBox`. */
  public trackClientRects(): this {
    this.getClientRects = () => {
      this.clientRectsReadCount += 1;
      if (this.noBox) return [];
      const top = this.top - this.windowState.scrollY;
      return [this.rectProvider ? this.rectProvider() : { top, height: this.height, left: 0, bottom: top + this.height, width: 200 }];
    };
    return this;
  }

  public getBoundingClientRect(): { top: number; height: number; left?: number; bottom?: number; width?: number } {
    this.rectReadCount += 1;
    if (this.rectProvider) return this.rectProvider();
    if (this.getAttribute("data-sphinx-preview-editing") === "true") {
      return { top: 0, height: 0 };
    }
    const top = this.top - this.windowState.scrollY;
    return { top, height: this.height, left: 0, bottom: top + this.height, width: 200 };
  }

  public closest(selector: string): RuntimeElement | null {
    if (selector === "a") return null;
    // The controls that keep their own keys: the nearest of any of them.
    if (selector.startsWith("[data-sphinx-preview-block-editor], ") || selector.startsWith("[data-okf-properties], ")) {
      return selector.split(", ").map((part) => this.closest(part)).find(Boolean) ?? null;
    }
    let current: RuntimeElement | undefined = this;
    while (current) {
      if (
        (selector === "a.okf-frontmatter-link" && current.tagName === "A"
          && current.getAttribute("class") === "okf-frontmatter-link")
        || (selector === ".okf-frontmatter-link" && hasClass(current, "okf-frontmatter-link"))
        || (selector === '.okf-frontmatter-link:not([data-okf-link-status="pending"])'
          && (current.getAttribute("class") ?? "").split(" ").includes("okf-frontmatter-link")
          && current.getAttribute("data-okf-link-status") !== "pending")
        || (selector === "[data-okf-badge]" && current.getAttribute("data-okf-badge") !== null)
        || (selector === "a[data-sphinx-preview-navigation]" && current.tagName === "A"
          && current.getAttribute("data-sphinx-preview-navigation") !== null)
        || (selector === 'a[data-sphinx-preview-navigation^="okf-link:"]' && current.tagName === "A"
          && (current.getAttribute("data-sphinx-preview-navigation") ?? "").startsWith("okf-link:"))
        || (selector === "[data-okf-edit-cell]" && current.getAttribute("data-okf-edit-cell") !== null)
        || (selector === "[data-okf-description-toggle]" && current.getAttribute("data-okf-description-toggle") !== null)
        || (selector === "[data-okf-frontmatter-toggle]" && current.getAttribute("data-okf-frontmatter-toggle") !== null)
        || (selector === "[data-okf-frontmatter-editor]" && current.getAttribute("data-okf-frontmatter-editor") !== null)
        || (selector === "[data-okf-frontmatter-menu]" && current.getAttribute("data-okf-frontmatter-menu") !== null)
        || (selector === "tr[data-okf-field]" && current.tagName === "TR" && current.getAttribute("data-okf-field") !== null)
        || (selector === ".myst-tab-panel"
          && (current.getAttribute("class") ?? current.className).split(" ").includes("myst-tab-panel"))
        || ((selector === ".myst-tab-set" || selector === ".myst-tab") && hasClass(current, selector.slice(1)))
        || (selector === "td, th" && ["TD", "TH"].includes(current.tagName))
        || (selector === "table" && current.tagName === "TABLE")
        || (selector === "details" && current.tagName === "DETAILS")
        || (selector === "[data-okf-row-handle]" && current.getAttribute("data-okf-row-handle") !== null)
        || (selector === "[data-okf-col-handle]" && current.getAttribute("data-okf-col-handle") !== null)
        || (selector === "[data-okf-list-item-handle]" && current.getAttribute("data-okf-list-item-handle") !== null)
        // The alerts and admonitions (features/mappedBlocks.ts); with `blockquote`, the containers
        // whose box the handles of a list inside them stay out of (features/listItemMove.ts).
        || (selector.startsWith("[data-okf-github-alert], aside.admonition, details.admonition")
          && (current.getAttribute("data-okf-github-alert") !== null
            || (selector.endsWith(", blockquote") && current.tagName === "BLOCKQUOTE")
            || (["ASIDE", "DETAILS"].includes(current.tagName)
              && (current.getAttribute("class") ?? current.className).split(" ").includes("admonition"))))
        || (selector === "ul, ol" && ["UL", "OL"].includes(current.tagName))
        || (selector === "li" && current.tagName === "LI")
        || (selector === "[data-sphinx-preview-block-editor]"
          && current.getAttribute("data-sphinx-preview-block-editor") !== null)
        || (selector === "pre" && current.tagName === "PRE")
        || (selector === ".sphinx-preview-insert-point"
          && current.className.split(" ").includes("sphinx-preview-insert-point"))
        // The targets that keep Delete and Backspace (features/blockSelectionView.ts).
        || (selector === "button, a, summary, .sphinx-preview-insert-point"
          && (["BUTTON", "A", "SUMMARY"].includes(current.tagName)
            || current.className.split(" ").includes("sphinx-preview-insert-point")))
        || (selector === "[data-okf-properties]" && current.getAttribute("data-okf-properties") !== null)
        || ([".okf-comment-body", ".okf-chip", ".okf-anchor"].includes(selector)
          && (current.getAttribute("class") ?? "").split(" ").includes(selector.slice(1)))
        || (selector === "input.myst-checkbox" && current.tagName === "INPUT"
          && current.getAttribute("class") === "myst-checkbox")
        || (selector === ".myst-radio" && (current.getAttribute("class") ?? "").split(" ").includes("myst-radio"))
        || (selector.includes("data-sphinx-source-line") && current.getAttribute("data-sphinx-source-line") !== null)
        || (selector === "[data-edit-option],[data-edit-action]"
          && (current.getAttribute("data-edit-option") !== null || current.getAttribute("data-edit-action") !== null))
        // The holders of a review thread (modules/commentThreads.ts): highlight, badge, orphan entry.
        || (selector === "[data-okf-comment-thread], [data-okf-comment-badge], [data-okf-comment-orphan]"
          && ["data-okf-comment-thread", "data-okf-comment-badge", "data-okf-comment-orphan"]
            .some((name) => current!.getAttribute(name) !== null))
      ) {
        return current;
      }
      current = current.parentElement;
    }
    return null;
  }

  public addEventListener(type: string, listener: RuntimeListener): void {
    const listeners = this.listeners.get(type) ?? [];
    listeners.push(listener);
    this.listeners.set(type, listeners);
  }

  public appendChild(child: RuntimeElement): RuntimeElement {
    child.parentElement?.removeChild(child);
    child.parentElement = this;
    child.removed = false;
    this.childElements.push(child);
    if (this.tagName === "SELECT" && child.selected) this.value = child.value;
    return child;
  }

  public insertBefore(child: RuntimeElement, reference: RuntimeElement | null): RuntimeElement {
    child.parentElement?.removeChild(child);
    child.parentElement = this;
    // Inserted children sit where their parent sits (the fake has no layout of its own).
    if (child.top === 0 && child.tagName === "DIV") child.top = reference?.top ?? this.top;
    // Opt-in layout for the edition palette: it pushes what follows it down, with the content of
    // those siblings (the palette now sits in a host above the editor frame, not inside it).
    if (child.className === "sphinx-preview-edit-palette" && this.windowState.paletteHeight) {
      const push = (element: RuntimeElement): void => {
        element.top += this.windowState.paletteHeight!;
        element.childElements.forEach(push);
      };
      const at = reference ? this.childElements.indexOf(reference) : -1;
      (at < 0 ? [] : this.childElements.slice(at)).forEach(push);
    }
    // The link panel is laid out the same way, and its removal gives the height back.
    if (child.className === "sphinx-preview-link-panel" && this.windowState.panelHeight) {
      for (const sibling of this.childElements) sibling.top += this.windowState.panelHeight;
    }
    const index = reference ? this.childElements.indexOf(reference) : -1;
    if (index < 0) {
      this.childElements.push(child);
    } else {
      this.childElements.splice(index, 0, child);
    }
    return child;
  }

  public removeChild(child: RuntimeElement): RuntimeElement {
    const index = this.childElements.indexOf(child);
    if (index >= 0) this.childElements.splice(index, 1);
    child.parentElement = undefined;
    return child;
  }

  public remove(): void {
    this.removed = true;
    if (this.className === "sphinx-preview-link-panel" && this.windowState.panelHeight) {
      for (const sibling of this.parentElement?.childElements ?? []) {
        if (sibling !== this) sibling.top -= this.windowState.panelHeight;
      }
    }
    this.parentElement?.removeChild(this);
    this.onRemove?.();
  }

  public onRemove: (() => void) | undefined;
  public adjacentHtmlHandler: ((position: string, markup: string) => void) | undefined;

  public insertAdjacentHTML(position: string, markup: string): void {
    this.adjacentHtmlHandler?.(position, markup);
  }

  public contains(candidate: RuntimeElement): boolean {
    return this.childElements.some((child) => child === candidate || child.contains(candidate));
  }

  /** ChildNode.before: the node takes this element's place in its parent, at its position. */
  public before(node: RuntimeElement): void {
    node.parentElement?.removeChild(node);
    node.parentElement = this.parentElement;
    if (node.top === 0 && node.tagName === "DIV") node.top = this.top;
    const siblings = this.parentElement?.childElements;
    const index = siblings ? siblings.indexOf(this) : -1;
    if (siblings && index >= 0) siblings.splice(index, 0, node);
  }

  /** Opt-in: `nextElementSibling` answers with the last element inserted after this one. */
  public siblingsFollowInsertions = false;

  /** Opt-in: the element siblings are read from the parent's children (the items of a list). */
  public siblingsFromParent = false;

  public get nextElementSibling(): RuntimeElement | null {
    if (this.siblingsFromParent) return this.siblingAt(1);
    return this.siblingsFollowInsertions ? (this.insertedElements.at(-1) ?? null) : null;
  }

  public get previousElementSibling(): RuntimeElement | null {
    return this.siblingsFromParent ? this.siblingAt(-1) : null;
  }

  private siblingAt(step: number): RuntimeElement | null {
    const siblings = this.parentElement?.childElements ?? [];
    const index = siblings.indexOf(this);
    return index >= 0 ? siblings[index + step] ?? null : null;
  }

  public insertAdjacentElement(_position: string, element: RuntimeElement): RuntimeElement {
    element.parentElement = this.parentElement;
    element.top = this.top;
    this.insertedElements.push(element);
    return element;
  }

  public focus(options?: FocusOptions): void {
    this.focusOptions = options;
    const previous = this.windowState.focused;
    this.windowState.focused = this;
    // As a browser does: the element that loses the focus gets a blur naming the new one.
    if (this.windowState.blurOnFocusChange && previous && previous !== this) {
      previous.dispatch("blur", { target: previous, relatedTarget: this });
    }
    if (!options?.preventScroll) this.windowState.scrollY = this.top;
  }

  /** The element lets the focus go to nothing (the body), as `HTMLElement.blur()` does. */
  public blur(): void {
    if (this.windowState.focused !== this) return;
    this.windowState.focused = undefined;
    if (this.windowState.blurOnFocusChange) this.dispatch("blur", { target: this, relatedTarget: null });
  }

  public selectionDirection = "none";

  public setSelectionRange(start: number, end: number, direction = "none"): void {
    this.selectionDirection = direction;
    this.selectionStart = start;
    this.selectionEnd = end;
    this.selectionRange = [start, end];
  }

  public scrollIntoView(): void {
    this.windowState.scrollY = Math.max(0, this.top - 20);
  }

  public dispatch(type: string, event: unknown = {}): void {
    for (const listener of this.listeners.get(type) ?? []) {
      listener(event);
    }
  }
}

export interface RuntimeHarness {
  readonly anchor: RuntimeElement;
  readonly image: RuntimeElement;
  readonly mappings: RuntimeElement[];
  /** The `.myst-tab-set` elements of the content, as `document.querySelectorAll(".myst-tab-set")` finds them. */
  readonly tabSets: RuntimeElement[];
  readonly headings: RuntimeElement[];
  readonly stickyHeadings: RuntimeElement;
  readonly toolbar: RuntimeElement;
  readonly previewContent: RuntimeElement;
  readonly body: RuntimeElement;
  readonly observedResizeTarget: RuntimeElement | undefined;
  readonly themeButton: RuntimeElement;
  readonly refreshButton: RuntimeElement;
  readonly exportButton: RuntimeElement;
  /** The diagram containers `document.querySelectorAll` returns for the HTML export's wait. */
  readonly diagrams: RuntimeElement[];
  readonly zoomOutButton: RuntimeElement;
  readonly zoomInButton: RuntimeElement;
  readonly widthButton: RuntimeElement;
  readonly diffButton: RuntimeElement;
  readonly sideBySideButton: RuntimeElement;
  readonly collapseButton: RuntimeElement;
  readonly moreRows: RuntimeElement;
  readonly backButton: RuntimeElement;
  readonly nextButton: RuntimeElement;
  readonly anchorButton: RuntimeElement;
  readonly editModeButton: RuntimeElement;
  readonly checkbox: RuntimeElement;
  /** The comment controls a test adds (Comment, reply, resolve, delete): `document.querySelectorAll` finds them by attribute. */
  readonly commentControls: RuntimeElement[];
  /** The options of the radio group the `radioGroup` option asked for, in source order (else empty). */
  readonly radios: RuntimeElement[];
  readonly descriptionButton: RuntimeElement;
  readonly frontmatterToggleButton: RuntimeElement;
  readonly frontmatterNameCell: RuntimeElement;
  readonly frontmatterNameDisplay: RuntimeElement;
  readonly frontmatterValueCell: RuntimeElement;
  readonly frontmatterValueDisplay: RuntimeElement;
  readonly frontmatterRow: RuntimeElement;
  readonly documentElement: RuntimeElement;
  readonly createdElements: RuntimeElement[];
  readonly contentTables: RuntimeElement[];
  /** The lists of the content, as `#sphinx-myst-preview-content ul, ...ol` finds them. */
  readonly contentLists: RuntimeElement[];
  /** The status region the page was loaded with (null when the harness has none). */
  readonly statusRegion: RuntimeElement | null;
  /** The links of the content, as `a[data-sphinx-preview-navigation]` finds them. */
  readonly contentLinks: RuntimeElement[];
  /** The `details` elements of the content (each may carry an `open` property). */
  readonly details: RuntimeElement[];
  /** Links the fake IntersectionObserver was asked to observe (needs `intersectionObserver`). */
  readonly observedLinks: RuntimeElement[];
  /** Reports the observed link as visible, like the real observer would. */
  intersect(link: RuntimeElement): void;
  flushMicrotasks(): void;
  /** Types of the events dispatched on the document. */
  readonly dispatchedEvents: string[];
  readonly messages: Array<Record<string, unknown>>;
  readonly htmlInsertions: Array<{ position: string; markup: string }>;
  readonly frontmatterProperties: RuntimeElement;
  currentProperties(): RuntimeElement | null;
  readonly windowState: { scrollY: number; paletteHeight?: number; panelHeight?: number };
  /** The fake `window` / `document`: tests stub measurement and `execCommand` on them. */
  readonly window: Record<string, unknown>;
  readonly document: Record<string, unknown>;
  getWebviewState(): Record<string, unknown>;
  /** How many times the runtime wrote the webview state. */
  readonly setStateCalls: number;
  dispatchDocument(type: string, event: unknown): void;
  /** How many listeners the page registered on the document for an event type. */
  documentListenerCount(type: string): number;
  dispatchMessage(message: Record<string, unknown>): void;
  dispatchVisualViewportResize(): void;
  dispatchWindow(type: string, event?: unknown): void;
  setVisibilityState(state: string): void;
  /** How many times the page read what the measure counts: computed styles, queries of the mapped blocks. */
  readonly counters: { computedStyleReads: number; mappedBlockQueries: number };
  /** Records the page's mapped-block observer is to be told of (needs `mutationObserver`). */
  queueMutations(records: readonly unknown[]): void;
  /** Delivers the queued records to the page, as the browser does after the task (needs `mutationObserver`). */
  deliverMutations(): void;
  flushFrames(): void;
  flushTimers(): void;
  pendingTimerCount(): number;
  triggerResizeObserver(): void;
  /**
   * Runs, in due order, the timers due within the next `ms` milliseconds of the page clock, then
   * moves the clock to that time. Timers keep their requested delay; `flushTimers` ignores it.
   */
  advanceTimers(ms: number): void;
  /** The page clock in milliseconds (moved by `advanceTimers` only). */
  now(): number;
}

function elementWithId(id: string, roots: RuntimeElement[]): RuntimeElement | null {
  for (const root of roots) {
    if (root.getAttribute("id") === id) return root;
    const found = elementWithId(id, root.childElements);
    if (found) return found;
  }
  return null;
}

export function createRuntimeHarness(configuration: Partial<{
  scrollPreviewWithEditor: boolean;
  scrollEditorWithPreview: boolean;
  markEditorSelection: boolean;
  "rawCopy.balanceEdges": boolean;
  stickyHeadingDepth: number;
  toolbarBottom: number;
  controlsHeight: number;
  tocReserve: number;
  viewportHeight: number;
  viewportWidth: number;
  firstMappedSourceLine: number;
  /** Last source line of the second mapped block (it starts at line 50). */
  secondBlockEndLine: number;
  firstMappedTop: number;
  frontmatterHeight: number;
  mapFrontmatter: boolean;
  initialState: { descriptionsCollapsed: boolean };
  carriedView: { descriptionsCollapsed?: boolean; frontmatterCollapsed?: boolean };
  initialPin: { line: number; viewportTop: number };
  initialAnchor: number;
  savedDescriptionsCollapsed: boolean;
  emptyBody: boolean;
  propertiesMapped: boolean;
  previewStatus: string;
  requestId: number;
  savedState: Record<string, unknown>;
  frontmatterRowAttributes: Record<string, string>;
  pairedTextEditor: boolean;
  initialPaletteMode: "strict" | "gfm" | "myst" | "full";
  /** The panel's side-by-side choice the host puts in the boot context (absent: off). */
  initialSideBySide: boolean;
  initialViewPreferences: ViewPreferences;
  commentsEnabled: boolean;
  /** The mode of the Studio the host puts in the boot context (absent: read-write, the VS Code page). */
  studioMode: "readwrite" | "limited" | "readonly";
  /** The controls the host hides, in the boot context (absent: none). */
  hiddenControls: readonly HiddenControl[];
  intersectionObserver: boolean;
  /** `navigator.platform` of the page (absent: no navigator, like a non-Apple platform). */
  platform: string;
  /**
   * True gives the page `window.performance.now()` read from the harness clock, so time-based
   * throttles follow `advanceTimers` instead of the wall clock (absent: no `performance`).
   */
  virtualClock: boolean;
  /** True gives the page a `document.activeElement`: the last element focused (absent: undefined). */
  trackFocus: boolean;
  /**
   * With `trackFocus`, true makes `focus()` dispatch a `blur` (with its `relatedTarget`) on the
   * element that loses the focus, as a browser does (absent: no blur).
   */
  blurOnFocusChange: boolean;
  /**
   * A runtime script to run instead of the test build of the page bundle (the shipped, minified
   * file). The page carries the context as the JSON element the runtime reads.
   */
  runtimeScript: string;
  /**
   * A radio group in the second mapped block, one option per entry (`x` selected, ` ` not), on
   * source lines 60, 61, ... at column 2, rendered as the renderer does (roving tabindex).
   */
  radioGroup: ReadonlyArray<"x" | " ">;
  /**
   * True runs the document listeners registered for the capture phase before the bubble ones, as a
   * browser does for an event on an element of the page (absent: registration order only).
   */
  captureOrder: boolean;
  /**
   * The measured zone's margin in viewport heights, built into the page (absent: so wide that the zone
   * covers the whole fake page, which the tests written before the zone expect; 1 is the shipped value).
   */
  zoneMarginViewports: number;
  /**
   * True gives the page a `MutationObserver` the test drives with `queueMutations` and `deliverMutations`
   * (absent: none, and the page reads its mapped blocks again at each measure).
   */
  mutationObserver: boolean;
}> = {}, savedThemeMode?: string, sharedThemeMode?: "current" | "dark" | "white", savedAnchorMode?: boolean): RuntimeHarness {
  const {
    firstMappedSourceLine = 1,
    secondBlockEndLine = 52,
    firstMappedTop = 0,
    frontmatterHeight = 0,
    mapFrontmatter = false,
    toolbarBottom = 0,
    controlsHeight = 0,
    tocReserve = 0,
    savedDescriptionsCollapsed,
    emptyBody = false,
    propertiesMapped = false,
    previewStatus,
    savedState = {},
    frontmatterRowAttributes = {},
    intersectionObserver = false,
    platform,
    virtualClock = false,
    runtimeScript,
    blurOnFocusChange = false,
    radioGroup = [],
    captureOrder = false,
    zoneMarginViewports,
    mutationObserver = false,
    ...runtimeConfiguration
  } = configuration;
  const windowState: { scrollY: number; paletteHeight?: number; panelHeight?: number; focused?: RuntimeElement; blurOnFocusChange?: boolean } = { scrollY: 0, blurOnFocusChange };
  const mappings = emptyBody ? [] : [
    ...(frontmatterHeight > 0 ? [new RuntimeElement(
      {
        "data-sphinx-preview-document": "file:///active.md",
        "data-sphinx-source-end-line": String(firstMappedSourceLine - 1),
        "data-sphinx-source-file": "/workspace/active.md",
        "data-sphinx-source-line": "1",
      },
      windowState,
      0,
      frontmatterHeight,
      "section",
    )] : []),
    new RuntimeElement(
      {
        "data-sphinx-preview-document": "file:///active.md",
        "data-sphinx-source-end-line": String(firstMappedSourceLine),
        "data-sphinx-source-file": "/workspace/active.md",
        "data-sphinx-source-line": String(firstMappedSourceLine),
      },
      windowState,
      firstMappedTop,
    ),
    new RuntimeElement(
      {
        "data-sphinx-preview-document": "file:///active.md",
        "data-sphinx-source-end-line": String(secondBlockEndLine),
        "data-sphinx-source-file": "/workspace/active.md",
        "data-sphinx-source-line": "50",
      },
      windowState,
      500,
    ),
    new RuntimeElement(
      {
        "data-sphinx-preview-document": "file:///active.md",
        "data-sphinx-source-end-line": "100",
        "data-sphinx-source-file": "/workspace/active.md",
        "data-sphinx-source-line": "100",
      },
      windowState,
      1_000,
    ),
  ];
  const headings = [
    new RuntimeElement({}, windowState, 10, 24, "h1"),
    new RuntimeElement({}, windowState, 160, 24, "h2"),
    new RuntimeElement({}, windowState, 300, 24, "h3"),
    new RuntimeElement({}, windowState, 500, 24, "h2"),
  ];
  headings[0].textContent = "Chapter";
  headings[1].textContent = "Section";
  headings[2].textContent = "Topic";
  headings[3].textContent = "Next section";
  const image = new RuntimeElement({}, windowState, 0, 0);
  const anchor = new RuntimeElement({}, windowState, 800, 40);
  const themeButton = new RuntimeElement({ "data-theme-mode": "current" }, windowState, 0, 34);
  const refreshButton = new RuntimeElement({}, windowState, 0, 30);
  const exportButton = new RuntimeElement({}, windowState, 0, 30, "button");
  /** The diagram containers of the page (the HTML export waits for them); none by default. */
  const diagrams: RuntimeElement[] = [];
  const tabSets: RuntimeElement[] = [];
  const zoomOutButton = new RuntimeElement({}, windowState, 0, 30, "button");
  const zoomInButton = new RuntimeElement({}, windowState, 0, 30, "button");
  const widthButton = new RuntimeElement({}, windowState, 0, 30, "button");
  const diffButton = new RuntimeElement({}, windowState, 0, 30, "button");
  const sideBySideButton = new RuntimeElement({}, windowState, 0, 30, "button");
  const collapseButton = new RuntimeElement({ "aria-expanded": "true" }, windowState, 0, 30, "button");
  const moreRows = new RuntimeElement({}, windowState, 0, 60);
  const backButton = new RuntimeElement({}, windowState, 0, 30, "button");
  const nextButton = new RuntimeElement({}, windowState, 0, 30, "button");
  const anchorButton = new RuntimeElement({}, windowState, 0, 30);
  const editModeButton = new RuntimeElement({}, windowState, 0, 30);
  const toolbar = new RuntimeElement({}, windowState, 12, Math.max(0, toolbarBottom - 12));
  toolbar.rectProvider = () => ({
    top: 12,
    height: toolbar.height,
    bottom: 12 + toolbar.height,
  });
  const checkbox = new RuntimeElement({
    class: "myst-checkbox",
    "data-myst-checkbox-line": "51",
    "data-myst-checkbox-column": "2",
  }, windowState, 510, 14, "input");
  if (mappings.length >= 2) mappings[mappings.length - 2].appendChild(checkbox);
  const commentControls: RuntimeElement[] = [];
  const focusedRadio = Math.max(0, radioGroup.indexOf("x"));
  const radios = radioGroup.map((state, index) => new RuntimeElement({
    class: "myst-radio",
    role: "radio",
    "aria-checked": state === "x" ? "true" : "false",
    tabindex: index === focusedRadio ? "0" : "-1",
    "data-myst-radio-group": "myst-radio-group-60",
    "data-myst-radio-line": String(60 + index),
    "data-myst-radio-column": "2",
  }, windowState, 520 + index * 20, 14, "span"));
  if (mappings.length >= 2) radios.forEach((radio) => mappings[mappings.length - 2].appendChild(radio));
  const stickyHeadings = new RuntimeElement({}, windowState, 0, 0);
  stickyHeadings.rectProvider = () => ({ top: 116, height: stickyHeadings.height, bottom: 116 + stickyHeadings.height });
  const descriptionButton = new RuntimeElement({ "data-okf-description-toggle": "" }, windowState, 0, 24, "button");
  const frontmatterToggleButton = new RuntimeElement({ "data-okf-frontmatter-toggle": "", "aria-expanded": "true" }, windowState, 0, 24, "button");
  const frontmatterRow = new RuntimeElement({
    "data-okf-editable": "true",
    "data-okf-enums": '["draft","active"]',
    "data-okf-field": "lifecycle",
    "data-okf-schema-found": "true",
    "data-okf-type": "enum",
    "data-okf-value": '"draft"',
    "data-okf-value-yaml": "draft\n",
    ...frontmatterRowAttributes,
  }, windowState, 0, 30, "tr");
  const frontmatterNameCell = new RuntimeElement({ "data-okf-edit-cell": "name" }, windowState, 0, 30, "th");
  const frontmatterNameDisplay = new RuntimeElement({ class: "okf-name-cell" }, windowState, 0, 30, "span");
  const frontmatterValueCell = new RuntimeElement({
    "data-okf-edit-cell": "value",
    "data-okf-value-cell": "true",
  }, windowState, 0, 30, "td");
  const frontmatterValueDisplay = new RuntimeElement({ "data-okf-value-display": "true" }, windowState, 0, 30, "span");
  const frontmatterProperties = new RuntimeElement({
    "data-okf-properties": "true",
    "data-okf-available-keys": '["status","owner"]',
    "data-okf-available-fields": '[{"name":"status","fieldType":"enum","enums":["draft","active"],"defaultValue":"draft"},{"name":"owner","fieldType":"text","enums":null,"defaultValue":""}]',
    ...(mapFrontmatter ? {
      "data-sphinx-preview-document": "file:///active.md",
      "data-sphinx-source-file": "/workspace/active.md",
      "data-sphinx-source-line": "1",
    } : {}),
  }, windowState, 0, mapFrontmatter ? 30 : 0, "section");
  const frontmatterTable = new RuntimeElement({}, windowState, 0, 0, "table");
  const frontmatterBody = new RuntimeElement({}, windowState, 0, 0, "tbody");
  frontmatterNameCell.appendChild(frontmatterNameDisplay);
  frontmatterValueCell.appendChild(frontmatterValueDisplay);
  frontmatterRow.appendChild(frontmatterNameCell);
  frontmatterRow.appendChild(frontmatterValueCell);
  frontmatterProperties.appendChild(frontmatterTable);
  frontmatterTable.appendChild(frontmatterBody);
  frontmatterBody.appendChild(frontmatterRow);
  const documentElement = new RuntimeElement({}, windowState, 0);
  const body = new RuntimeElement({}, windowState, 0, 0, "body");
  const previewContent = new RuntimeElement({}, windowState, 0, 1, "main");
  // The properties section as the runtime finds it in the content. Markup inserted through
  // insertAdjacentHTML becomes a new section whose edit cells are counted from the markup.
  let currentProperties: RuntimeElement | null = frontmatterProperties;
  let pendingReplacement: RuntimeElement | undefined;
  const htmlInsertions: Array<{ position: string; markup: string }> = [];
  const makeSection = (markup: string): RuntimeElement => {
    const section = new RuntimeElement({ "data-okf-properties": "true" }, windowState, 0, 0, "section");
    section.innerHTML = markup;
    for (let index = 0; index < (markup.match(/data-okf-edit-cell/gu) ?? []).length; index += 1) {
      section.appendChild(new RuntimeElement({ "data-okf-edit-cell": "value" }, windowState, 0, 30, "td"));
    }
    section.adjacentHtmlHandler = (position, inserted) => {
      htmlInsertions.push({ position, markup: inserted });
      if (position === "beforebegin") pendingReplacement = makeSection(inserted);
    };
    section.onRemove = () => {
      if (currentProperties === section) currentProperties = pendingReplacement ?? null;
      pendingReplacement = undefined;
    };
    return section;
  };
  frontmatterProperties.adjacentHtmlHandler = (position, markup) => {
    htmlInsertions.push({ position, markup });
    if (position === "beforebegin") pendingReplacement = makeSection(markup);
  };
  frontmatterProperties.onRemove = () => {
    if (currentProperties === frontmatterProperties) currentProperties = pendingReplacement ?? null;
    pendingReplacement = undefined;
  };
  previewContent.querySelector = (selector: string): RuntimeElement | null => (
    selector === "[data-okf-properties]" ? currentProperties : null
  );
  previewContent.adjacentHtmlHandler = (position, markup) => {
    htmlInsertions.push({ position, markup });
    if (position === "afterbegin") currentProperties = makeSection(markup);
  };
  const statusElement = previewStatus
    ? new RuntimeElement({ "data-sphinx-preview-status": previewStatus }, windowState, 0, 0, "aside")
    : null;
  const createdElements: RuntimeElement[] = [];
  const contentTables: RuntimeElement[] = [];
  const contentLists: RuntimeElement[] = [];
  const contentLinks: RuntimeElement[] = [];
  const details: RuntimeElement[] = [];
  const observedLinks: RuntimeElement[] = [];
  const dispatchedEvents: string[] = [];
  const microtaskQueue: Array<() => void> = [];
  let intersectionCallback: ((entries: Array<{ isIntersecting: boolean; target: RuntimeElement }>) => void) | undefined;
  const messages: Array<Record<string, unknown>> = [];
  let setStateCalls = 0;
  let webviewState: Record<string, unknown> = {
    ...(savedDescriptionsCollapsed !== undefined
      ? { documentId: "file:///active.md", descriptionsCollapsed: savedDescriptionsCollapsed } : {}),
    ...(savedThemeMode ? { previewThemeMode: savedThemeMode } : {}),
    ...(savedAnchorMode !== undefined ? { anchorToEditor: savedAnchorMode } : {}),
    ...savedState,
  };
  const windowListeners = new Map<string, RuntimeListener[]>();
  const documentListeners = new Map<string, RuntimeListener[]>();
  const captureListeners = new Set<RuntimeListener>();
  const viewportListeners: RuntimeListener[] = [];
  const frameQueue: Array<() => void> = [];
  const timerQueue = new Map<number, () => void>();
  const timerDue = new Map<number, number>();
  let clock = 0;
  let nextTimerId = 1;
  let visibilityState = "visible";
  let resizeObserverCallback: (() => void) | undefined;
  let observedResizeTarget: RuntimeElement | undefined;

  const addListener = (
    listenerMap: Map<string, RuntimeListener[]>,
    type: string,
    listener: RuntimeListener,
  ): void => {
    const listeners = listenerMap.get(type) ?? [];
    listeners.push(listener);
    listenerMap.set(type, listeners);
  };
  const dispatch = (
    listenerMap: Map<string, RuntimeListener[]>,
    type: string,
    event: unknown,
  ): void => {
    for (const listener of listenerMap.get(type) ?? []) {
      listener(event);
      if ((event as { immediatePropagationStopped?: boolean } | undefined)?.immediatePropagationStopped) break;
    }
  };

  const counters = { computedStyleReads: 0, mappedBlockQueries: 0 };
  const window = {
    // Reads a pasted file synchronously: the test file carries its data URL.
    FileReader: class {
      public result: unknown;
      public onload?: () => void;
      public onerror?: () => void;
      public readAsDataURL(file: { dataUrl?: string }): void {
        if (file.dataUrl === undefined) this.onerror?.();
        else {
          this.result = file.dataUrl;
          this.onload?.();
        }
      }
    },
    getComputedStyle: (element?: RuntimeElement) => {
      counters.computedStyleReads += 1;
      if (element) element.computedStyleReadCount += 1;
      return {
      ...(element?.computedStyle ?? {}),
      getPropertyValue: (name: string): string => name === "--sphinx-preview-controls-height"
        ? String(controlsHeight) + "px"
        : name === "--sphinx-preview-toc-reserve" ? String(tocReserve) + "px" : "",
      };
    },
    get scrollY(): number {
      return windowState.scrollY;
    },
    innerHeight: configuration.viewportHeight ?? 100,
    innerWidth: configuration.viewportWidth ?? 360,
    visualViewport: {
      addEventListener: (type: string, listener: RuntimeListener): void => {
        if (type === "resize") {
          viewportListeners.push(listener);
        }
      },
    },
    addEventListener: (type: string, listener: RuntimeListener): void => {
      addListener(windowListeners, type, listener);
    },
    removeEventListener: (type: string, listener: RuntimeListener): void => {
      windowListeners.set(type, (windowListeners.get(type) ?? []).filter((entry) => entry !== listener));
    },
    requestAnimationFrame: (callback: () => void): number => {
      frameQueue.push(callback);
      return frameQueue.length;
    },
    setTimeout: (callback: () => void, _delay?: number): number => {
      const id = nextTimerId;
      nextTimerId += 1;
      timerQueue.set(id, callback);
      timerDue.set(id, clock + Math.max(0, Number(_delay) || 0));
      return id;
    },
    clearTimeout: (id: number | undefined): void => {
      if (id !== undefined) {
        timerQueue.delete(id);
        timerDue.delete(id);
      }
    },
    ...(virtualClock ? { performance: { now: (): number => clock } } : {}),
    scrollTo: ({ top }: { top: number }): void => {
      windowState.scrollY = top;
    },
    queueMicrotask: (callback: () => void): void => {
      microtaskQueue.push(callback);
    },
    ...(intersectionObserver ? {
      IntersectionObserver: class {
        public constructor(callback: (entries: Array<{ isIntersecting: boolean; target: RuntimeElement }>) => void) {
          intersectionCallback = callback;
        }

        public observe(target: RuntimeElement): void {
          observedLinks.push(target);
        }

        public unobserve(): void {}

        public disconnect(): void {}
      },
    } : {}),
  };
  const document = {
    get visibilityState(): string {
      return visibilityState;
    },
    body,
    documentElement,
    getElementById: (id: string): RuntimeElement | null => (
      id === "section" || id === "%41" ? anchor
        : id === "sphinx-myst-preview-content" ? previewContent
          : elementWithId(id, [...tabSets, ...mappings])
    ),
    // A text walker over the fake text nodes of an element, and a range that measures one character.
    createTreeWalker: (element: RuntimeElement) => {
      let next = 0;
      return { nextNode: (): FakeTextNode | null => element.textNodes[next++] ?? null };
    },
    createRange: () => {
      let node: FakeTextNode | undefined;
      let index = 0;
      const rectangle = () => ({ top: node?.topAt(index) ?? Number.NaN, height: 20 });
      return {
        setStart: (target: FakeTextNode, at: number): void => { node = target; index = at; },
        setEnd: (): void => undefined,
        getClientRects: () => [rectangle()],
      };
    },
    querySelector: (selector: string): RuntimeElement | null => {
      if (selector === "[data-sphinx-preview-theme-toggle]") return themeButton;
      if (selector === "[data-sphinx-preview-refresh]") return refreshButton;
      if (selector === "[data-sphinx-preview-export]") return exportButton;
      if (selector === "[data-sphinx-preview-zoom-out]") return zoomOutButton;
      if (selector === "[data-sphinx-preview-zoom-in]") return zoomInButton;
      if (selector === "[data-sphinx-preview-width-toggle]") return widthButton;
      if (selector === "[data-sphinx-preview-diff-toggle]") return diffButton;
      if (selector === "[data-sphinx-preview-sbs-toggle]") return sideBySideButton;
      if (selector === "[data-sphinx-preview-toolbar-collapse]") return collapseButton;
      if (selector === "[data-sphinx-preview-toolbar-more]") return moreRows;
      if (selector === "[data-sphinx-preview-back]") return backButton;
      if (selector === "[data-sphinx-preview-next]") return nextButton;
      if (selector === "[data-sphinx-preview-anchor]") return anchorButton;
      if (selector === "[data-sphinx-preview-edit-toggle]") return editModeButton;
      if (selector === "[data-sphinx-preview-toolbar]") return toolbar;
      if (selector === "[data-sphinx-preview-sticky-headings]") return stickyHeadings;
      if (selector === "[data-sphinx-preview-block-editor]") {
        return createdElements.find((element) => !element.removed
          && element.getAttribute("data-sphinx-preview-block-editor") !== null) ?? null;
      }
      if (selector === "[data-sphinx-preview-status]") {
        // A status region the runtime built replaces the one of the page.
        return body.childElements.find((child) => child.getAttribute("data-sphinx-preview-status") !== null)
          ?? (statusElement && !statusElement.removed ? statusElement : null);
      }
      if (selector === "tr[data-okf-field].okf-error, tr[data-okf-field].okf-warning, tr[data-okf-field].okf-info") {
        return (frontmatterRow.getAttribute("class") ?? "").split(" ")
          .some((name) => ["okf-error", "okf-warning", "okf-info"].includes(name)) ? frontmatterRow : null;
      }
      return null;
    },
    addEventListener: (type: string, listener: RuntimeListener, options?: boolean | { capture?: boolean }): void => {
      const capture = options === true || (typeof options === "object" && options.capture === true);
      if (!captureOrder || !capture) {
        addListener(documentListeners, type, listener);
        return;
      }
      // After the capture listeners already there, before every bubble listener.
      const listeners = documentListeners.get(type) ?? [];
      const firstBubble = listeners.findIndex((entry) => !captureListeners.has(entry));
      listeners.splice(firstBubble < 0 ? listeners.length : firstBubble, 0, listener);
      captureListeners.add(listener);
      documentListeners.set(type, listeners);
    },
    createElement: (tagName: string): RuntimeElement => {
      const element = new RuntimeElement({}, windowState, 0, 0, tagName);
      createdElements.push(element);
      return element;
    },
    dispatchEvent: (event: { type: string }): boolean => {
      dispatchedEvents.push(event.type);
      return true;
    },
    querySelectorAll: (selector: string): RuntimeElement[] => {
      if (selector === MAPPED_BLOCK_SELECTOR) counters.mappedBlockQueries += 1;
      return (
      selector === "[data-okf-thread-actions] textarea" ? commentControls.filter((control) => control.tagName === "TEXTAREA")
        : COMMENT_CONTROL_ATTRIBUTE.test(selector)
          ? commentControls.filter((control) => control.getAttribute(selector.slice(1, -1)) !== null)
        : selector === ".myst-mermaid-diagram, .myst-vega-diagram, .myst-plantuml-diagram, .myst-diagram" ? diagrams
        : selector === ".myst-tab-set" ? tabSets
        : selector === "img" ? [image]
        : selector === "input.myst-checkbox" ? [checkbox]
        : selector === ".myst-radio" ? radios
        : selector === "[data-okf-description-toggle]" ? [descriptionButton]
        : selector === "[data-okf-frontmatter-toggle]" ? [frontmatterToggleButton]
        : selector === ".okf-info-row th[colspan]" ? []
        : selector === "#sphinx-myst-preview-content table" ? [frontmatterTable, ...contentTables]
        : selector === "#sphinx-myst-preview-content ul, #sphinx-myst-preview-content ol" ? contentLists
        : selector === "[data-okf-edit-cell]" ? (currentProperties === frontmatterProperties
          ? [frontmatterNameCell, frontmatterValueCell]
          : currentProperties?.childElements ?? [])
        : selector === "tr[data-okf-field]" ? [frontmatterRow]
          : selector === "details" ? details
            : selector === "a[data-sphinx-preview-navigation]" ? contentLinks
            : selector === "h1, h2, h3, h4, h5, h6" ? headings
            : propertiesMapped ? [frontmatterProperties, ...mappings] : mappings
      );
    },
  };
  // Tests that set `document.activeElement` themselves keep doing so; with `trackFocus` it follows
  // the last `focus()` and can still be set.
  if (configuration.trackFocus) {
    Object.defineProperty(document, "activeElement", {
      configurable: true,
      enumerable: true,
      get: (): RuntimeElement | null => windowState.focused ?? null,
      set: (element: RuntimeElement | undefined) => {
        windowState.focused = element;
      },
    });
  }
  // The fake MutationObserver: the records a test queues are held until it delivers them, or the page takes them.
  // The one that watches the mapped blocks (it asks for the mapping attributes) is the one `queueMutations` feeds.
  const mutationObservers: Array<{ callback: (records: unknown[]) => void; pending: unknown[]; mapping: boolean }> = [];
  class FakeMutationObserver {
    private readonly state: { callback: (records: unknown[]) => void; pending: unknown[]; mapping: boolean };

    public constructor(callback: (records: unknown[]) => void) {
      this.state = { callback, pending: [], mapping: false };
      mutationObservers.push(this.state);
    }

    public observe(_target?: unknown, options?: { attributeFilter?: string[] }): void {
      if (options?.attributeFilter?.includes("data-sphinx-source-line")) this.state.mapping = true;
    }

    public disconnect(): void {}

    public takeRecords(): unknown[] {
      return this.state.pending.splice(0);
    }
  }
  class ResizeObserver {
    public constructor(callback: () => void) {
      resizeObserverCallback = callback;
    }

    public observe(target: RuntimeElement): void {
      observedResizeTarget = target;
    }
  }
  const context = {
    acquireVsCodeApi: () => ({
      getState: () => webviewState,
      postMessage: (message: Record<string, unknown>): void => {
        messages.push(message);
      },
      setState: (state: Record<string, unknown>): void => {
        setStateCalls += 1;
        webviewState = state;
      },
    }),
    document,
    Element: RuntimeElement,
    ...(platform === undefined ? {} : { navigator: { platform } }),
    ResizeObserver,
    ...(mutationObserver ? { MutationObserver: FakeMutationObserver } : {}),
    CustomEvent: class {
      public constructor(public readonly type: string) {}
    },
    window,
  };
  const runtimeContext = {
    ...HARNESS_PAGE,
    activeSourceFile: "/workspace/active.md",
    ...(sharedThemeMode ? { previewThemeMode: sharedThemeMode } : {}),
    ...runtimeConfiguration,
  };
  // The boot context is the JSON element the runtime reads first (src/page/bootContext.ts).
  const pageQuerySelector = document.querySelector;
  document.querySelector = (selector: string): RuntimeElement | null => {
    if (selector === `script[${RUNTIME_CONTEXT_ATTRIBUTE}]`) {
      const contextElement = new RuntimeElement({ [RUNTIME_CONTEXT_ATTRIBUTE]: "" }, windowState, 0, 0, "script");
      contextElement.textContent = serializeRuntimeContext(runtimeContext);
      return contextElement;
    }
    return pageQuerySelector(selector);
  };
  vm.runInNewContext(runtimeScript ?? pageRuntimeScript(zoneMarginViewports), context);

  return {
    anchor,
    image,
    mappings,
    tabSets,
    headings,
    stickyHeadings,
    descriptionButton,
    frontmatterToggleButton,
    previewContent,
    body,
    observedResizeTarget,
    toolbar,
    themeButton,
    refreshButton,
    exportButton,
    diagrams,
    zoomOutButton,
    zoomInButton,
    widthButton,
    diffButton,
    sideBySideButton,
    collapseButton,
    moreRows,
    backButton,
    nextButton,
    anchorButton,
    editModeButton,
    checkbox,
    commentControls,
    radios,
    frontmatterNameCell,
    frontmatterNameDisplay,
    frontmatterValueCell,
    frontmatterValueDisplay,
    frontmatterRow,
    documentElement,
    createdElements,
    contentTables,
    contentLists,
    statusRegion: statusElement,
    contentLinks,
    details,
    observedLinks,
    intersect: (link: RuntimeElement) => intersectionCallback?.([{ isIntersecting: true, target: link }]),
    flushMicrotasks: () => {
      for (let round = 0; microtaskQueue.length > 0; round += 1) {
        assert.ok(round < 100, "Webview microtasks did not settle");
        microtaskQueue.splice(0).forEach((callback) => callback());
      }
    },
    dispatchedEvents,
    messages,
    htmlInsertions,
    currentProperties: () => currentProperties,
    frontmatterProperties,
    windowState,
    window,
    document,
    getWebviewState: () => webviewState,
    get setStateCalls(): number {
      return setStateCalls;
    },
    dispatchDocument: (type, event) => dispatch(documentListeners, type, event),
    documentListenerCount: (type) => documentListeners.get(type)?.length ?? 0,
    dispatchMessage: (message) => dispatch(windowListeners, "message", { data: message }),
    dispatchVisualViewportResize: () => {
      for (const listener of viewportListeners) {
        listener({});
      }
    },
    dispatchWindow: (type, event = {}) => dispatch(windowListeners, type, event),
    setVisibilityState: (state: string) => {
      visibilityState = state;
    },
    counters,
    queueMutations: (records) => { mutationObservers.find((observer) => observer.mapping)?.pending.push(...records); },
    deliverMutations: () => {
      for (const observer of mutationObservers.filter((candidate) => candidate.mapping)) {
        const records = observer.pending.splice(0);
        if (records.length > 0) observer.callback(records);
      }
    },
    flushFrames: () => {
      for (let frame = 0; frameQueue.length > 0; frame += 1) {
        assert.ok(frame < 100, "Webview animation frames did not settle");
        const callbacks = frameQueue.splice(0);
        for (const callback of callbacks) {
          callback();
        }
      }
    },
    flushTimers: () => {
      for (let round = 0; timerQueue.size > 0; round += 1) {
        assert.ok(round < 100, "Webview timers did not settle");
        const callbacks = [...timerQueue.values()];
        timerQueue.clear();
        timerDue.clear();
        for (const callback of callbacks) {
          callback();
        }
      }
    },
    pendingTimerCount: () => timerQueue.size,
    triggerResizeObserver: () => resizeObserverCallback?.(),
    advanceTimers: (ms: number) => {
      const target = clock + ms;
      for (let round = 0; ; round += 1) {
        assert.ok(round < 1_000, "Webview timers did not settle");
        let nextId: number | undefined;
        for (const id of timerQueue.keys()) {
          const due = timerDue.get(id) ?? clock;
          if (due <= target && (nextId === undefined || due < (timerDue.get(nextId) ?? clock))) nextId = id;
        }
        if (nextId === undefined) break;
        const callback = timerQueue.get(nextId)!;
        clock = Math.max(clock, timerDue.get(nextId) ?? clock);
        timerQueue.delete(nextId);
        timerDue.delete(nextId);
        callback();
      }
      clock = target;
    },
    now: () => clock,
  };
}
