/**
 * The write controls of a read-only Studio, shown unavailable (CR 596): the session refuses every
 * write gesture of reading mode in that mode (`session/modeGate.ts`), and the page does not offer
 * what would be refused. Each control keeps its place and says it is unavailable: `disabled` for a
 * button, an input or a text area, and `aria-disabled` for every one (a radio option is a `div`).
 * The comment popover and the Comment button are built when needed and the popover paints its
 * actions again, so a mutation observer marks what appears while the mode lasts.
 */

import { elementsWithin } from "../modules/elementsWithin";

// @implements_req SwRS-MDOKFSTUDIO-EMBED-021
/** The selectors of the controls a read-only Studio shows unavailable, one per control. */
export const WRITE_CONTROL_SELECTORS: readonly string[] = [
  "input.myst-checkbox",
  ".myst-radio",
  "[data-okf-comment-create]",
  "[data-okf-diagram-edit]",
  "[data-okf-comment-reply-input]",
  "[data-okf-comment-reply-send]",
  "[data-okf-comment-resolve]",
  "[data-okf-comment-delete]",
  "[data-okf-comment-delete-yes]",
  "[data-okf-comment-retarget]",
  "[data-okf-thread-actions] textarea",
  "[data-okf-thread-reply]",
  "[data-okf-thread-delete]",
];

/** What a control had of its own before the Studio marked it: the marker records what was added. */
const MARKER = "data-studio-unavailable";

/** The tooltip of an unavailable control that has none. */
export const UNAVAILABLE_TITLE = "Not available: this Studio is read-only.";

const NATIVE_DISABLE = new Set(["BUTTON", "INPUT", "TEXTAREA", "SELECT"]);

/** The unavailable marks of a page. */
export interface ReadonlyControls {
  /**
   * Marks (or, outside the read-only mode, frees) the write controls now in the page; with `roots`, only
   * the ones of those blocks, which is all a patch (or a mutation) that made only them can have brought.
   */
  refresh(roots?: readonly Element[]): void;
}

/** What the marks need of the page. */
export interface ReadonlyControlsDeps {
  readonly document: Document;
  /** The mutation observer class of the window, when it has one. */
  readonly observer?: typeof MutationObserver;
  /** Whether the Studio is read-only now. */
  readonly readonly: () => boolean;
}

/** Marks one control unavailable; the marker lists what was added (d, a, t), to take only that back. */
function mark(control: Element): void {
  if (control.hasAttribute(MARKER)) return;
  let added = "";
  if (NATIVE_DISABLE.has(control.tagName) && !control.hasAttribute("disabled")) {
    control.setAttribute("disabled", "true");
    added += "d";
  }
  if (!control.hasAttribute("aria-disabled")) {
    control.setAttribute("aria-disabled", "true");
    added += "a";
  }
  if (!control.hasAttribute("title")) {
    control.setAttribute("title", UNAVAILABLE_TITLE);
    added += "t";
  }
  control.setAttribute(MARKER, added === "" ? "-" : added);
}

/** Takes back what {@link mark} added on a control. */
function free(control: Element): void {
  const added = control.getAttribute(MARKER);
  if (added === null) return;
  if (added.includes("d")) control.removeAttribute("disabled");
  if (added.includes("a")) control.removeAttribute("aria-disabled");
  if (added.includes("t")) control.removeAttribute("title");
  control.removeAttribute(MARKER);
}

/** The elements the mutation `records` added. */
function addedElements(records: readonly MutationRecord[]): Element[] {
  return records.flatMap((record) => Array.from(record.addedNodes).filter((node): node is Element => node.nodeType === 1));
}

/** Installs the marks: they follow {@link ReadonlyControlsDeps.readonly} at each `refresh`. */
export function installReadonlyControls(deps: ReadonlyControlsDeps): ReadonlyControls {
  const { document } = deps;
  let watching: MutationObserver | undefined;
  // A page that was never read-only has nothing to free: a read-write page does no work here.
  let marked = false;

  function refresh(roots?: readonly Element[]): void {
    const unavailable = deps.readonly();
    if (!unavailable && !marked) return;
    marked = true;
    // Taking the marks back (the mode changed) looks at the whole page.
    const within = unavailable ? roots : undefined;
    for (const selector of WRITE_CONTROL_SELECTORS) {
      if (within) elementsWithin(within, selector).forEach(unavailable ? mark : free);
      else document.querySelectorAll(selector).forEach(unavailable ? mark : free);
    }
    if (unavailable && !watching && deps.observer && document.body) {
      // The marks are attributes: the observer sees additions only, so it never feeds itself.
      // What the mutations added is all that can be new; a call without records looks at the whole page.
      watching = new deps.observer((records?: MutationRecord[]) => refresh(records && addedElements(records)));
      watching.observe(document.body, { childList: true, subtree: true });
    } else if (!unavailable && watching) {
      watching.disconnect();
      watching = undefined;
    }
  }

  return { refresh };
}
