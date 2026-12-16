import { MAX_SELECTION_TEXT, type CommentSelection, type SelectionEdge } from "../../core/comments/inFileFormat";
import type { CodeTarget } from "../../core/comments/codeTarget";
import type { ImageTargetRequest } from "../../core/comments/imageTarget";
import type { RawCopyEdge } from "../../core/mapping/rawCopy";
import { RawCopyTree, type RawCopyPoint } from "../../core/mapping/rawCopyTree";
import { domTree, isPageChrome } from "../features/rawCopy";
import { codePassage } from "./codeSelection";
import { DISCARD_KEEP, DISCARD_YES, discardQuestion, floatingTop, isGone } from "./commentEditorBehaviour";
import { watchShownContent } from "./shownContent";
import { isApplePlatform } from "../pageSettings";
import { undoKeyInField } from "./fieldUndoKey";

/**
 * Writing a review comment in the page (T43).
 *
 * Selecting text inside mapped body blocks shows a small "Comment" button near the selection
 * rectangle; the button, or Cmd/Ctrl+Alt+M, opens a box with a text area. Save (or Cmd/Ctrl+Enter)
 * posts `previewCommentCreate { selection, body }` through `hooks.post`; Cancel closes the box.
 * Escape (wherever the focus is) and a press outside the box close it when its text is blank, and
 * otherwise ask "Discard / Keep editing" inside the box (no `window.confirm`: a webview has none).
 * The box is placed entirely inside the window (above the text near the bottom) and follows the
 * selected text on scroll, even out of view. The selection is read at most once per frame while it
 * changes, and once more after the page changed under it; a scroll moves the button with the text
 * and does not read it. The selection of the message is what the host needs to find the passage in
 * the source: each end's mapped element (its lines and rendered text) and the end's offset in it
 * (a table cell, a list item and an admonition line too), or, where an end cannot be read, the range
 * of lines of the blocks. A selection inside one code block also names the exact passage, as the
 * `target` of the message (see `codeSelection.ts`); its selection is the lines of that block.
 *
 * The frames drawn on a picture (imageDrawing.ts) write their comment in the same box: it quotes
 * what the drawing says, and Save works only while a frame is drawn.
 *
 * Nothing here takes over the selection: the button only cancels its own mousedown, every other
 * mouse and key event keeps its default, and the button is not shown while the mouse drags, while
 * `hooks.busy()` is true (a block editor is open, blocks are selected), or when a selection end is
 * in the properties table, an editor, a comment chip or included content, or one end only is in a
 * code block, or the selected passage of a code block is longer than a thread can hold. While review
 * comments are turned off (`preview.showComments`) there is no button and the shortcut does
 * nothing. Every string shown in the box (the quote) goes through `textContent`.
 *
 * The typed text is never dropped before the host answers: Save sends the message and waits for
 * `previewCommentResult`. `ok: true` closes the box; `ok: false` keeps the box and the text and
 * shows the reason (`textContent`, role="alert") so Save can be pressed again. If no answer comes
 * within 15 seconds the box says so and Save works again; the text stays.
 */
/** The comment the frames drawn on a picture are written in. */
export interface PictureDraft {
  selection: CommentSelection;
  quote(): string;
  /** Where the picture is now: the box follows it. */
  live(): { left: number; top: number; right: number; bottom: number };
  /** The target of the message; `undefined` while no frame is drawn. */
  target(): ImageTargetRequest | undefined;
  /** The box closed: the frames go with it. */
  closed(): void;
}

export function installCommentCompose(
  document: Document,
  window: Window & typeof globalThis,
  hooks: {
    post(type: string, fields: Record<string, unknown>): void;
    /** The revision of the render the page shows now. */
    revision?(): number;
    busy(): boolean;
    beforeOpen?(): void;
    /** The selection the Comment button is shown for, and where the button is; none when it goes. */
    selection?(at?: { range: Range; left: number; top: number }): void;
  },
): {
  refresh(): void;
  /** Feeds a `previewCommentResult` of the host; true when it answered the box. */
  result(message: { kind?: unknown; threadId?: unknown; ok?: unknown; reason?: unknown }): boolean;
  open(): boolean;
  /** Opens the box for a comment on a whole block (the Thread action of a nested block's editor). */
  openBlock(block: Element, line: number, endLine: number): boolean;
  close(): void;
  isOpen(): boolean;
  /** Opens the box on the frames of a picture. */
  openPicture(draft: PictureDraft): boolean;
  /** The frames of the open box changed. */
  pictureChanged(): void;
  /** A press outside the box: a blank one closes, a written one asks first. */
  dismiss(): void;
} {
  const BUTTON = "data-okf-comment-create";
  const BOX = "data-okf-comment-compose";
  const INPUT = "data-okf-comment-compose-input";
  const SAVE = "data-okf-comment-compose-save";
  const CANCEL = "data-okf-comment-compose-cancel";
  // "Set target" (codeRetarget.ts): pressed like the Comment button, it keeps the selection.
  const BESIDE = "data-okf-comment-retarget";
  const SKIP = "pre, code, script, style, textarea, svg, .katex, .math, .math-inline, .math-display, "
    + ".myst-mermaid-figure, .myst-plantuml-figure, .myst-vega-figure, .myst-diagram-figure, [data-okf-properties], "
    + ".okf-comment, .okf-chip, [data-sphinx-preview-block-editor], [data-sphinx-preview-editing], "
    + `[data-sphinx-preview-included], [data-okf-comment-popover], [${BOX}], [${BUTTON}], [${BESIDE}]`;
  const MAX_QUOTE = 500;
  const CONTENT_ID = "sphinx-myst-preview-content";
  const MAX_BODY = 10000;
  const ANSWER_TIMEOUT_MS = 15000;
  let button: Element | undefined;
  let box: Element | undefined;
  let pointerDown = false;
  type Rect = { left: number; top: number; right: number; bottom: number };
  /** The selected passage as last read: its text, its range, and the mapped blocks of its two ends. */
  interface Picked {
    quote: string;
    range: Range;
    startBlock: Element;
    endBlock: Element;
    /** The selection ends at the start of a block: the passage ends with the block before it. */
    cut: boolean;
    line: number;
    endLine: number;
    rect: Rect;
    live: () => Rect;
    /** The render the passage was read from. */
    revision: number | undefined;
    /** The passage of a code block the selection is in. */
    target?: CodeTarget;
  }
  let current: Picked | undefined;
  // The open box follows this rectangle, read again at every scroll; the question replaces its buttons.
  let anchorRect: (() => Rect) | undefined;
  let lastRect: Rect | undefined;
  let question: Element | undefined;
  let actionsRow: Element | undefined;

  const elementOf = (node: Node | null | undefined): Element | null =>
    !node ? null : (node.nodeType === 1 ? node as Element : node.parentNode as Element | null);

  const collapse = (value: string): string => value.replace(/\s+/gu, " ");

  const spanOf = (element: Element): [number, number] | undefined => {
    const start = Number(element.getAttribute("data-line"));
    if (!Number.isSafeInteger(start) || start < 1) return undefined;
    const endValue = Number(element.getAttribute("data-end-line"));
    return [start, Number.isSafeInteger(endValue) && endValue >= start ? endValue : start];
  };

  // The innermost mapped block around a point, unless the point is somewhere comments never go.
  const blockAt = (node: Node | null): Element | undefined => {
    let element = elementOf(node);
    // Inline code and inline math take a comment: its end is written outside the whole construct.
    const inline = element?.closest(".math-inline") ?? element?.closest("code");
    if (inline && !inline.closest("pre, .math-display")) element = inline.parentElement;
    if (!element || element.closest(SKIP)) return undefined;
    const block = element.closest("[data-line]");
    return block && spanOf(block) ? block : undefined;
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-014
  // A selection that ends at offset 0 (a triple click ends at the start of the next block) belongs
  // to the block that comes before: the last mapped block that is not around the end point.
  // The walk goes back from the end block, so it costs what lies between the two blocks, never the
  // whole document.
  const blockBefore = (end: Element): Element | undefined => {
    // The last mapped block of a node: of its descendants (last child first), then the node itself.
    const lastMapped = (node: Node): Element | undefined => {
      if (node.nodeType !== 1) return undefined;
      for (let child = node.childNodes[node.childNodes.length - 1] as Node | null | undefined; child; child = child.previousSibling) {
        const found = lastMapped(child);
        if (found) return found;
      }
      const element = node as Element;
      return element.matches("[data-line]") && spanOf(element) ? element : undefined;
    };
    // Earlier siblings of the end block, then of each block around it (those hold the end: skipped).
    for (let node: Node | null = end; node; node = node.parentNode) {
      for (let before = node.previousSibling; before; before = before.previousSibling) {
        let best = lastMapped(before);
        if (!best) continue;
        for (let parent = best.parentNode as Element | null; parent && parent.nodeType === 1; parent = parent.parentNode as Element | null) {
          if (parent.matches?.("[data-line]") && !parent.contains(end) && spanOf(parent)) best = parent;
        }
        return best;
      }
    }
    return undefined;
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-050
  const turnedOff = (): boolean => document.documentElement?.getAttribute("data-okf-show-comments") === "false";

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-014
  const readSelection = (): typeof current => {
    const selection = window.getSelection?.();
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed || turnedOff()) return undefined;
    const quote = collapse(selection.toString()).trim().slice(0, MAX_QUOTE);
    if (quote === "") return undefined;
    const range = selection.getRangeAt(0);
    const content = document.getElementById?.(CONTENT_ID) ?? null;
    const passage = codePassage(range, selection.toString(), content);
    // A code block takes its source lines from itself or from the mapped block around it.
    const startBlock = passage ? passage.code.closest("[data-line]") ?? undefined : blockAt(range.startContainer);
    let endBlock = passage ? startBlock : blockAt(range.endContainer);
    if (!startBlock || !endBlock) return undefined;
    let cut = false;
    if (!passage && range.endOffset === 0 && endBlock !== startBlock && !startBlock.contains(endBlock)) {
      const before = blockBefore(endBlock);
      cut = before !== undefined;
      endBlock = before ?? endBlock;
    }
    const startSpan = spanOf(startBlock);
    const endSpan = spanOf(endBlock);
    if (!startSpan || !endSpan) return undefined;
    const rectangle = range.getBoundingClientRect();
    // A copy of the range keeps following the text after the selection itself moved on.
    const kept = typeof range.cloneRange === "function" ? range.cloneRange() : range;
    const live = (): Rect => {
      const now = kept.getBoundingClientRect();
      return { left: now.left, top: now.top, right: now.right, bottom: now.bottom };
    };
    return {
      quote,
      range: kept,
      startBlock,
      endBlock,
      cut,
      line: Math.min(startSpan[0], endSpan[0]),
      endLine: Math.max(startSpan[1], endSpan[1]),
      rect: { left: rectangle.left, top: rectangle.top, right: rectangle.right, bottom: rectangle.bottom },
      live,
      revision: hooks.revision?.(),
      ...(passage ? { target: passage.target } : {}),
    };
  };

  const edgeOf = (edge: RawCopyEdge): SelectionEdge | undefined => {
    const frame = edge.frames[edge.frames.length - 1];
    if (!frame || edge.clamp !== undefined) return undefined;
    const readable = edge.text.length <= MAX_SELECTION_TEXT;
    return {
      line: frame.line,
      endLine: Math.max(frame.line, frame.endLine),
      text: readable ? edge.text : "",
      offset: readable ? Math.max(0, Math.min(edge.offset, edge.text.length)) : 0,
    };
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-014
  // Read when the box opens, not at every selection change: it numbers the nodes of the content.
  const selectionOf = (picked: Picked): CommentSelection => {
    const blocks: CommentSelection = { kind: "block", line: picked.line, endLine: picked.endLine };
    if (picked.target) return blocks;
    const first: RawCopyPoint<Node> = { node: picked.range.startContainer, offset: picked.range.startOffset };
    const last: RawCopyPoint<Node> = picked.cut
      ? { node: picked.endBlock, offset: picked.endBlock.childNodes.length }
      : { node: picked.range.endContainer, offset: picked.range.endOffset };
    const content = document.getElementById?.(CONTENT_ID) ?? document.body;
    const tree = new RawCopyTree<Node>(domTree, content, isPageChrome);
    const start = edgeOf(tree.edge(first, "start"));
    const end = edgeOf(tree.edge(last, "end"));
    return start && end && end.endLine >= start.line ? { kind: "range", start, end } : blocks;
  };

  const place = (element: Element, rect: { left: number; right: number; bottom: number }, width: number) => {
    const viewportWidth = window.innerWidth || 800;
    const viewportHeight = window.innerHeight || 600;
    const left = Math.max(8, Math.min(rect.right - width / 2, viewportWidth - width - 8));
    const top = Math.max(8, Math.min(rect.bottom + 6, viewportHeight - 48));
    (element as HTMLElement).style.setProperty("left", `${left}px`);
    (element as HTMLElement).style.setProperty("top", `${top}px`);
    return { left, top };
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-037
  // The box sits next to the selected text, entirely inside the window while the text is in view.
  const placeBox = (): void => {
    if (!box || !anchorRect) return;
    let rect = anchorRect();
    if (isGone(rect) && lastRect) rect = lastRect;
    lastRect = rect;
    const viewportWidth = window.innerWidth || 800;
    const width = Math.min(320, viewportWidth - 16);
    const left = Math.max(8, Math.min(rect.right - width / 2, viewportWidth - width - 8));
    (box as HTMLElement).style.setProperty("left", `${left}px`);
    (box as HTMLElement).style.setProperty("top", `${floatingTop(box, rect, window.innerHeight || 600)}px`);
  };

  const hideButton = (): void => {
    button?.remove();
    button = undefined;
    hooks.selection?.();
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-012
  const showButton = (): void => {
    if (!button) {
      const created = document.createElement("button");
      created.setAttribute("type", "button");
      created.setAttribute(BUTTON, "true");
      created.setAttribute("aria-label", "Add a comment on the selected text");
      created.setAttribute("aria-keyshortcuts", "Control+Alt+M Meta+Alt+M");
      created.textContent = "Comment";
      document.body.appendChild(created);
      button = created;
    }
    if (!current) return;
    const at = place(button, current.rect, 90);
    hooks.selection?.({ range: current.range, ...at });
  };

  const close = (): void => {
    if (sending !== undefined) window.clearTimeout(sending);
    sending = undefined;
    awaiting = false;
    box?.remove();
    box = undefined;
    question = undefined;
    anchorRect = undefined;
    lastRect = undefined;
    const draft = picture;
    picture = undefined;
    draft?.closed();
  };

  const draftChanged = (): boolean => {
    const input = box?.querySelector(`[${INPUT}]`) as unknown as { value: string } | null | undefined;
    return typeof input?.value === "string" && input.value.trim() !== "";
  };

  const keepEditing = (): void => {
    if (!box || !question) return;
    const actions = actionsRow;
    question.remove();
    question = undefined;
    // The buttons come back under the text; the text and its place in the box are untouched.
    if (actions) box.appendChild(actions);
    placeBox();
    (box.querySelector(`[${INPUT}]`) as HTMLElement | null)?.focus?.();
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-038
  // Escape and a press outside: a blank box closes; a changed draft asks before it is dropped.
  const dismiss = (): void => {
    if (!box || question) return;
    if (!draftChanged()) {
      close();
      refresh();
      return;
    }
    actionsRow = box.querySelector("[data-okf-comment-actions]") ?? undefined;
    question = discardQuestion(document, "Discard this comment?");
    if (actionsRow) box.removeChild(actionsRow);
    box.appendChild(question);
    placeBox();
    (question.querySelector(`[${DISCARD_KEEP}]`) as HTMLElement | null)?.focus?.();
  };

  // After a page change under the followed selection: the read the next frame makes (and whether a
  // scroll waits for it), then what it found, which the next scroll shows.
  let rereading: { scrolled: boolean } | undefined;
  let reread: { found: typeof current } | undefined;

  // A selection change announced and not yet answered: the next frame, or the shortcut, answers it.
  let unanswered = false;

  const refresh = (): void => {
    if (box) return;
    unanswered = false;
    rereading = undefined;
    reread = undefined;
    if (pointerDown || hooks.busy()) {
      current = undefined;
      hideButton();
      return;
    }
    current = readSelection();
    if (current) showButton();
    else hideButton();
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-012
  // The selection changes many times between two frames (a drag): it is read once, at the frame.
  let framed = false;
  const refreshAtFrame = (): void => {
    unanswered = true;
    if (framed) return;
    framed = true;
    window.requestAnimationFrame(() => {
      framed = false;
      if (unanswered) refresh();
    });
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-012
  // A scroll moves the button with its text and does not read the selection.
  const follow = (): void => {
    if (box || !current) return;
    if (pointerDown || hooks.busy()) {
      current = undefined;
      hideButton();
      return;
    }
    // A page change is still to be read: its frame, which comes before the paint, answers this scroll.
    if (rereading) {
      rereading.scrolled = true;
      return;
    }
    if (reread) {
      current = reread.found;
      reread = undefined;
      if (!current) {
        hideButton();
        return;
      }
    }
    current.rect = current.live();
    showButton();
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-012
  // The page can remove or hide the selected text without a selection change. The change, never the
  // scroll, has the selection read again, once at the next frame; the button changes at a scroll.
  watchShownContent(document, () => {
    if (box || !current || rereading) return;
    rereading = { scrolled: false };
    window.requestAnimationFrame(() => {
      const waiting = rereading;
      rereading = undefined;
      if (!waiting || box || !current) return;
      reread = { found: readSelection() };
      if (waiting.scrolled) follow();
    });
  });

  let sending: number | undefined;
  // True from Save until the host answers, even after the safety timeout (a late answer counts).
  let awaiting = false;

  const setError = (text: string): void => {
    if (!box) return;
    let line = box.querySelector("[data-okf-comment-error]");
    if (text === "") {
      line?.remove();
      return;
    }
    if (!line) {
      line = document.createElement("div");
      line.setAttribute("data-okf-comment-error", "true");
      line.setAttribute("role", "alert");
      const actions = box.querySelector("[data-okf-comment-actions]");
      box.insertBefore(line, actions);
    }
    line.textContent = text;
    placeBox();
  };

  const setSending = (value: boolean): void => {
    const save = box?.querySelector(`[${SAVE}]`);
    if (!save) return;
    if (value || (picture && !picture.target())) save.setAttribute("disabled", "true");
    else save.removeAttribute("disabled");
  };

  const settle = (): void => {
    if (sending !== undefined) window.clearTimeout(sending);
    sending = undefined;
  };

  const submit = (): void => {
    const input = box?.querySelector(`[${INPUT}]`) as unknown as { value: string } | null | undefined;
    const body = input && typeof input.value === "string" ? input.value.trim() : "";
    const target = picture ? picture.target() : pendingTarget;
    if (body === "" || body.length > MAX_BODY || !pendingSelection || sending !== undefined || (picture && !target)) return;
    setError("");
    setSending(true);
    awaiting = true;
    sending = window.setTimeout(() => {
      sending = undefined;
      setSending(false);
      setError("No answer from the editor. Your text is kept: try Save again.");
    }, ANSWER_TIMEOUT_MS);
    // The revision of the render the selection names, not of the one shown at Save: the host then
    // knows the lines may have moved under the open box.
    hooks.post("previewCommentCreate", {
      selection: pendingSelection, body,
      ...(target ? { target } : {}),
      ...(pendingRevision === undefined ? {} : { revision: pendingRevision }),
    });
  };

  const result = (message: { kind?: unknown; threadId?: unknown; ok?: unknown; reason?: unknown }): boolean => {
    if (message.kind !== "create" || !box || !awaiting) return false;
    settle();
    awaiting = false;
    if (message.ok === true) {
      close();
      pendingSelection = undefined;
      window.getSelection?.()?.removeAllRanges?.();
      refresh();
    } else {
      setSending(false);
      setError(typeof message.reason === "string" && message.reason !== "" ? message.reason.slice(0, 500) : "The comment was not saved.");
    }
    return true;
  };
  let pendingSelection: CommentSelection | undefined;
  let pendingTarget: CodeTarget | undefined;
  let pendingRevision: number | undefined;
  // The frames the open box comments, in place of a selection.
  let picture: PictureDraft | undefined;

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-013
  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-012
  const open = (): boolean => {
    if (box) return true;
    // Before the frame, the earlier selection would be the fallback below.
    if (unanswered) refresh();
    current = readSelection() ?? current;
    if (!current || hooks.busy() || turnedOff()) return false;
    return showBox(current.quote, selectionOf(current), current.live, current.revision, current.target);
  };

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-092
  const openBlock = (block: Element, line: number, endLine: number): boolean => {
    if (box || hooks.busy() || turnedOff()) return false;
    const quote = (block.textContent ?? "").replace(/\s+/gu, " ").trim().slice(0, MAX_QUOTE);
    return showBox(quote, { kind: "block", line, endLine }, () => {
      const now = block.getBoundingClientRect();
      return { left: now.left, top: now.top, right: now.right, bottom: now.bottom };
    }, hooks.revision?.());
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-069
  const openPicture = (draft: PictureDraft): boolean => {
    if (box || hooks.busy() || turnedOff()) return false;
    showBox(draft.quote(), draft.selection, draft.live, hooks.revision?.());
    picture = draft;
    return true;
  };

  const pictureChanged = (): void => {
    const quote = box?.querySelector("[data-okf-comment-quote]");
    if (!quote || !picture) return;
    quote.textContent = picture.quote();
    setSending(sending !== undefined);
    placeBox();
  };

  const showBox = (quoted: string, selection: CommentSelection, live: () => Rect, revision: number | undefined,
    target?: CodeTarget): boolean => {
    hooks.beforeOpen?.();
    pendingSelection = selection;
    pendingTarget = target;
    pendingRevision = revision;
    const root = document.createElement("div");
    root.setAttribute(BOX, "true");
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-label", "New comment");
    const quote = document.createElement("div");
    quote.setAttribute("data-okf-comment-quote", "true");
    quote.textContent = quoted;
    const input = document.createElement("textarea");
    input.setAttribute(INPUT, "true");
    input.setAttribute("maxlength", String(MAX_BODY));
    input.setAttribute("rows", "3");
    input.setAttribute("aria-label", "Comment");
    input.setAttribute("placeholder", "Write a comment");
    const actions = document.createElement("div");
    actions.setAttribute("data-okf-comment-actions", "true");
    const save = document.createElement("button");
    save.setAttribute("type", "button");
    save.setAttribute(SAVE, "true");
    save.textContent = "Save";
    const cancel = document.createElement("button");
    cancel.setAttribute("type", "button");
    cancel.setAttribute(CANCEL, "true");
    cancel.textContent = "Cancel";
    actions.appendChild(save);
    actions.appendChild(cancel);
    root.appendChild(quote);
    root.appendChild(input);
    root.appendChild(actions);
    hideButton();
    document.body.appendChild(root);
    box = root;
    anchorRect = live;
    placeBox();
    (input as HTMLElement).focus?.();
    return true;
  };

  document.addEventListener("mousedown", (event) => {
    const target = event.target;
    if (target instanceof Element && target.closest(`[${BUTTON}], [${BESIDE}]`)) {
      // Keeps the selection while the button is pressed.
      event.preventDefault();
      return;
    }
    if (target instanceof Element && target.closest(`[${BOX}]`)) return;
    pointerDown = true;
    dismiss();
  }, true);
  // A press outside the box as a pointer event (a mouse also sends mousedown right after).
  document.addEventListener("pointerdown", (event) => {
    const target = event.target;
    if (!box || !(target instanceof Element) || target.closest(`[${BOX}], [${BUTTON}], [${BESIDE}]`)) return;
    dismiss();
  }, true);
  // The mouse release the selection KPI times (the Comment button shown after it):
  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-051
  const released = (): void => {
    if (!pointerDown) return;
    pointerDown = false;
    refresh();
  };
  document.addEventListener("mouseup", released, true);
  document.addEventListener("dragend", released, true);
  window.addEventListener("blur", released);
  document.addEventListener("selectionchange", refreshAtFrame);
  window.addEventListener("scroll", follow, { passive: true } as AddEventListenerOptions);
  // The open box follows its text: scroll events of the page and of any scrolling container.
  document.addEventListener("scroll", () => placeBox(), { capture: true, passive: true } as AddEventListenerOptions);
  window.addEventListener("resize", () => refresh());

  // Block selection (Shift+click, Shift+Arrows) and editors change `busy()` without moving the text
  // selection: look again once the other handlers of the event ran. Nothing is cancelled here.
  const later = (): void => { window.setTimeout(refresh, 0); };
  document.addEventListener("click", later, true);
  document.addEventListener("keyup", later, true);

  document.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest(`[${BUTTON}]`)) {
      event.preventDefault();
      open();
    } else if (target.closest(`[${SAVE}]`)) {
      event.preventDefault();
      submit();
    } else if (target.closest(`[${CANCEL}]`)) {
      event.preventDefault();
      close();
      refresh();
    } else if (box && target.closest(`[${DISCARD_YES}]`) && target.closest(`[${BOX}]`)) {
      event.preventDefault();
      close();
      refresh();
    } else if (box && target.closest(`[${DISCARD_KEEP}]`) && target.closest(`[${BOX}]`)) {
      event.preventDefault();
      keepEditing();
    }
  }, true);

  document.addEventListener("keydown", (event) => {
    const target = event.target;
    // Escape acts on the open box wherever the focus is; while the question shows it means Keep editing.
    if (event.key === "Escape" && box) {
      if (question) keepEditing();
      else dismiss();
      event.stopImmediatePropagation();
      return;
    }
    if (target instanceof Element && target.closest(`[${BOX}]`)) {
      undoKeyInField(event, isApplePlatform(), document);
      if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && !event.isComposing) {
        event.preventDefault();
        submit();
      }
      // Typing in the box stays in the box: no other key handler of the page sees it.
      event.stopImmediatePropagation();
      return;
    }
    // Cmd/Ctrl+Alt+M comments on the current selection. `code` backs the key because Option
    // changes the character on macOS.
    const mod = event.metaKey || event.ctrlKey;
    const isM = event.key === "m" || event.key === "M" || event.code === "KeyM";
    if (!mod || !event.altKey || event.shiftKey || !isM) return;
    if (open()) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);

  return { refresh, result, open, openBlock, close, isOpen: () => box !== undefined, openPicture, pictureChanged, dismiss };
}
