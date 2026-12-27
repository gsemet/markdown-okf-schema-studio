import type { CommentSelection } from "../../core/comments/inFileFormat";
import type { CodeTarget } from "../../core/comments/codeTarget";
import type { DiagramTarget } from "../../core/comments/diagramTarget";
import type { ImageFrame, ImageTargetRequest } from "../../core/comments/imageTarget";
import type { RawCopyPoint } from "../../core/mapping/rawCopyTree";
import { codePassage } from "./codeSelection";
import { selectionBetween } from "./selectionBetween";
import { BOX, buildCommentBox, CANCEL, INPUT, MAX_BODY, paintCommentBox, SAVE, setBoxAlert } from "./commentBoxView";
import { type CommentDraft, type CommentDrafts, createCommentDrafts, hasText } from "./commentDrafts";
import { DISCARD_KEEP, DISCARD_YES, discardQuestion, floatingTop, isGone } from "./commentEditorBehaviour";
import { COMMENTS_TOGGLE, linesRect, type Rect, SELECT_AGAIN } from "./commentEditorParts";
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
 *
 * The box is a view of a draft (commentDrafts.ts), which outlives it: a render that replaces the
 * page, hidden comments and "Select again" close the box, not the draft. `conflict` in an answer
 * means the passage is gone or in doubt: "Select again" folds the box, and the next one opened on
 * the document takes its text.
 */
/** The comment the frames drawn on a picture, or an element of a diagram, are written in. */
export interface PictureDraft<Target = ImageTargetRequest> {
  selection: CommentSelection;
  quote(): string;
  /** Where the picture is now: the box follows it. */
  live(): { left: number; top: number; right: number; bottom: number };
  /** The target of the message; `undefined` while no frame is drawn. */
  target(): Target | undefined;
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
    /** Closes what the box replaces; false when that keeps a typed text and asks first. */
    beforeOpen?(): boolean | void;
    /** The kept texts; absent: they live as long as the box. */
    drafts?: CommentDrafts;
    /** The frames of a kept box, on its picture where it is now. */
    picture?(
      opened: ImageTargetRequest, now: { image: number; line: number; endLine: number }, frames: ImageFrame[],
    ): PictureDraft | undefined;
    /** The box of a kept text on an element of a diagram, outlined where the host says it is now. */
    element?(kept: DiagramTarget, located: DiagramTarget, now: { line: number; endLine: number }, quote: string): PictureDraft<DiagramTarget>;
    /** The selection the Comment button is shown for, and where the button is; none when it goes. */
    selection?(at?: { range: Range; left: number; top: number }): void;
  },
): {
  refresh(): void;
  /** Feeds a `previewCommentResult` of the host; true when it answered the box. */
  result(message: {
    kind?: unknown; threadId?: unknown; ok?: unknown; reason?: unknown; conflict?: unknown; boxId?: unknown;
  }): boolean;
  /** Comments were hidden or shown again: the box goes, or comes back. */
  visibilityChanged(): void;
  open(): boolean;
  /** Opens the box for a comment on a whole block (the Thread action of a nested block's editor). */
  openBlock(block: Element, line: number, endLine: number): boolean;
  close(): void;
  isOpen(): boolean;
  /** Opens the box on the frames of a picture. */
  openPicture(draft: PictureDraft<ImageTargetRequest | DiagramTarget>): boolean;
  /** The frames of the open box changed. */
  pictureChanged(): void;
  /** A press outside the box: a blank one closes, a written one asks first. */
  dismiss(): void;
  /** Places the open box again: what it is about was drawn or moved. */
  reposition(): void;
} {
  const BUTTON = "data-okf-comment-create";
  // "Set target" (codeRetarget.ts): pressed like the Comment button, it keeps the selection.
  const BESIDE = "data-okf-comment-retarget";
  const SKIP = "pre, code, script, style, textarea, svg, .katex, .math, .math-inline, .math-display, "
    + ".myst-mermaid-figure, .myst-plantuml-figure, .myst-vega-figure, .myst-diagram-figure, [data-okf-properties], "
    + ".okf-comment, .okf-chip, [data-sphinx-preview-block-editor], [data-sphinx-preview-editing], "
    + `[data-sphinx-preview-included], [data-okf-comment-popover], [${BOX}], [${BUTTON}], [${BESIDE}]`;
  const MAX_QUOTE = 500;
  const CONTENT_ID = "sphinx-myst-preview-content";
  const ANSWER_TIMEOUT_MS = 15000;
  let button: Element | undefined;
  let box: Element | undefined;
  let pointerDown = false;
  const drafts = hooks.drafts ?? createCommentDrafts(document, window, { post: hooks.post, revision: hooks.revision });
  // The text the open box shows, and where a box was when comments were hidden.
  let draft: CommentDraft | undefined;
  const left = new Map<string, { live: () => Rect; revision: number | undefined }>();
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

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-014
  // Read when the box opens, not at every selection change: it walks from both ends of the selection.
  const selectionOf = (picked: Picked): CommentSelection => {
    const blocks: CommentSelection = { kind: "block", line: picked.line, endLine: picked.endLine };
    if (picked.target) return blocks;
    const first: RawCopyPoint<Node> = { node: picked.range.startContainer, offset: picked.range.startOffset };
    const last: RawCopyPoint<Node> = picked.cut
      ? { node: picked.endBlock, offset: picked.endBlock.childNodes.length }
      : { node: picked.range.endContainer, offset: picked.range.endOffset };
    return selectionBetween(document, first, last) ?? blocks;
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

  /** Takes the box away, and its frames; the draft is left as it is. */
  const removeView = (): void => {
    settle();
    box?.remove();
    box = undefined;
    draft = undefined;
    question = undefined;
    actionsRow = undefined;
    anchorRect = undefined;
    lastRect = undefined;
    const drawn = picture;
    picture = undefined;
    drawn?.closed();
  };

  /** Saved, discarded or closed blank: the box and its text go. */
  const close = (): void => {
    const gone = draft;
    removeView();
    if (gone) drafts.drop(gone);
  };

  /** Discards the box; a text kept behind it comes back once the event is over. */
  const discard = (): void => {
    close();
    refresh();
    drafts.restoreLater();
  };

  const syncText = (): void => {
    const input = box?.querySelector(`[${INPUT}]`) as unknown as { value: string } | null | undefined;
    if (draft && typeof input?.value === "string") draft.text = input.value;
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
      discard();
      return;
    }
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

  const setError = (text: string): void => {
    if (!box || !actionsRow) return;
    setBoxAlert(document, box, actionsRow, text);
    placeBox();
  };

  const paint = (): void => {
    if (!box || !actionsRow || !draft) return;
    paintCommentBox(document, box, actionsRow, draft);
    placeBox();
  };

  const setSending = (value: boolean): void => {
    const save = actionsRow?.querySelector(`[${SAVE}]`);
    if (!save) return;
    if (value || (picture && !picture.target())) save.setAttribute("disabled", "true");
    else save.removeAttribute("disabled");
  };

  const settle = (): void => {
    if (sending !== undefined) window.clearTimeout(sending);
    sending = undefined;
  };

  // The draft stays marked as sent after the timeout: a late answer counts.
  const waitAnswer = (): void => {
    setSending(true);
    sending = window.setTimeout(() => {
      sending = undefined;
      setSending(false);
      setError("No answer from the editor. Your text is kept: try Save again.");
    }, ANSWER_TIMEOUT_MS);
  };

  const submit = (): void => {
    const input = box?.querySelector(`[${INPUT}]`) as unknown as { value: string } | null | undefined;
    const body = input && typeof input.value === "string" ? input.value.trim() : "";
    const target = picture ? picture.target() : draft?.target;
    if (!draft || draft.conflict !== undefined || body === "" || body.length > MAX_BODY || !draft.selection
      || sending !== undefined || (picture && !target)) return;
    delete draft.error;
    setError("");
    syncText();
    draft.sent = body;
    drafts.save(draft);
    waitAnswer();
    // The revision of the render the selection names, not of the one shown at Save: the host then
    // knows the lines may have moved under the open box.
    hooks.post("previewCommentCreate", {
      selection: draft.selection, body,
      ...(target ? { target } : {}),
      ...(draft.revision === undefined ? {} : { revision: draft.revision }),
      boxId: draft.boxId,
    });
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-085
  const result = (message: {
    kind?: unknown; ok?: unknown; reason?: unknown; conflict?: unknown; boxId?: unknown;
  }): boolean => {
    if (message.kind !== "create") return false;
    const answered = draft;
    if (!box || answered?.sent === undefined
      || (message.boxId !== undefined && message.boxId !== answered.boxId)) return drafts.answered(message);
    settle();
    if (message.ok === true) {
      removeView();
      drafts.settle(answered, message);
      window.getSelection?.()?.removeAllRanges?.();
      refresh();
      drafts.restoreLater();
    } else {
      drafts.settle(answered, message);
      setSending(false);
      paint();
    }
    return true;
  };
  // The frames the open box comments, in place of a selection.
  let picture: PictureDraft<ImageTargetRequest | DiagramTarget> | undefined;

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-013
  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-012
  const open = (): boolean => {
    if (box) return true;
    // Before the frame, the earlier selection would be the fallback below.
    if (unanswered) refresh();
    current = readSelection() ?? current;
    if (!current || hooks.busy() || turnedOff()) return false;
    openNew({
      quote: current.quote, selection: selectionOf(current), revision: current.revision, target: current.target,
    }, current.live);
    return true;
  };

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-092
  const openBlock = (block: Element, line: number, endLine: number): boolean => {
    if (box || hooks.busy() || turnedOff()) return false;
    const quote = (block.textContent ?? "").replace(/\s+/gu, " ").trim().slice(0, MAX_QUOTE);
    openNew({ quote, selection: { kind: "block", line, endLine }, revision: hooks.revision?.() }, () => {
      const now = block.getBoundingClientRect();
      return { left: now.left, top: now.top, right: now.right, bottom: now.bottom };
    });
    return true;
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-069
  const openPicture = (drawn: PictureDraft<ImageTargetRequest | DiagramTarget>): boolean => {
    if (box || hooks.busy() || turnedOff()) return false;
    const target = drawn.target();
    const opened = openNew({
      quote: drawn.quote(), selection: drawn.selection, revision: hooks.revision?.(), target,
      frames: target && "frames" in target ? target.frames : undefined,
    }, drawn.live);
    if (opened) picture = drawn;
    return opened;
  };

  const pictureChanged = (): void => {
    const quote = box?.querySelector("[data-okf-comment-quote]");
    if (!quote || !picture || !draft) return;
    quote.textContent = picture.quote();
    const target = picture.target();
    draft.quote = picture.quote();
    draft.frames = target && "frames" in target ? target.frames : [];
    if (target) draft.target = target;
    drafts.save(draft);
    setSending(sending !== undefined);
    placeBox();
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-085
  /** A box on a new passage: it takes the oldest text waiting for one. False when it cannot open. */
  const openNew = (
    passage: Pick<CommentDraft, "quote" | "selection" | "revision" | "target" | "frames">, live: () => Rect,
  ): boolean => {
    if (hooks.beforeOpen?.() === false) return false;
    const waiting = drafts.takeFolded();
    const next = waiting ?? drafts.create("comment", {});
    delete next.folded;
    Object.assign(next, passage, { hosted: true });
    drafts.save(next);
    hooks.post("previewCommentBoxOpen", {
      boxId: next.boxId, ...(passage.revision === undefined ? {} : { revision: passage.revision }),
    });
    showBox(next, live);
    (box!.querySelector(`[${INPUT}]`) as HTMLElement | null)?.focus?.();
    return true;
  };

  const showBox = (shown: CommentDraft, live: () => Rect): void => {
    const built = buildCommentBox(document, shown);
    hideButton();
    document.body.appendChild(built.root);
    box = built.root;
    actionsRow = built.actions;
    draft = shown;
    anchorRect = live;
    paint();
    placeBox();
  };

  /** Opens the box of a kept text: after a reload, or once comments show again. */
  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-085
  const show = (kept: CommentDraft): boolean => {
    if (box || hooks.busy() || turnedOff()) return false;
    const before = left.get(kept.boxId);
    left.delete(kept.boxId);
    // The page was rendered again while the box was away: the host says where its passage is now.
    if (before && before.revision !== hooks.revision?.()) {
      drafts.locate(kept);
      return false;
    }
    const found = drafts.place(kept.boxId);
    const selection = kept.selection;
    const line = found?.line ?? (selection?.kind === "range" ? selection.start.line : selection?.line) ?? 1;
    const endLine = found?.endLine
      ?? (selection?.kind === "range" ? selection.end.endLine : selection?.endLine) ?? line;
    const opened = kept.target;
    // @implements_req SwRS-MDOKFSTUDIO-REVIEW-085
    const element = kept.conflict === undefined && opened?.kind === "diagram" ? hooks.element?.(opened,
      found?.target?.kind === "diagram" ? found.target : opened, { line, endLine }, kept.quote ?? "") : undefined;
    const drawn = element ?? (kept.conflict === undefined && opened?.kind === "image"
      ? hooks.picture?.(opened, found?.target?.kind === "image" ? found.target : { image: opened.image, line, endLine },
        kept.frames ?? opened.frames) : undefined);
    showBox(kept, drawn?.live ?? before?.live ?? linesRect(document, line, endLine));
    picture = drawn;
    if (drawn) setSending(false);
    if (kept.sent !== undefined) waitAnswer();
    return true;
  };
  drafts.use("comment", { isOpen: () => box !== undefined, show });

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-085
  /** Hidden comments take the box away without a question; its text is kept, unless blank. */
  const hide = (): void => {
    if (!box || !draft) return;
    syncText();
    if (!hasText(draft)) {
      close();
      return;
    }
    const kept = draft;
    if (anchorRect) left.set(kept.boxId, { live: anchorRect, revision: hooks.revision?.() });
    removeView();
    drafts.save(kept);
  };

  let wasHidden = drafts.hidden();
  const visibilityChanged = (): void => {
    const now = drafts.hidden();
    if (now && !wasHidden) hide();
    wasHidden = now;
    if (!now) drafts.restore();
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-085
  const selectAgain = (): void => {
    if (!draft) return;
    syncText();
    if (draft.text.trim() === "") {
      discard();
      return;
    }
    const folded = draft;
    removeView();
    drafts.fold(folded);
    refresh();
    drafts.restoreLater();
  };

  document.addEventListener("input", (event) => {
    const target = event.target;
    if (!draft || !(target instanceof Element) || !target.closest(`[${INPUT}]`)) return;
    syncText();
    drafts.save(draft);
  }, true);

  document.addEventListener("mousedown", (event) => {
    const target = event.target;
    if (target instanceof Element && target.closest(`[${BUTTON}], [${BESIDE}]`)) {
      // Keeps the selection while the button is pressed.
      event.preventDefault();
      return;
    }
    if (target instanceof Element && target.closest(`[${BOX}]`)) return;
    pointerDown = true;
    // The Comments button hides the box and keeps its text: that press is not a press outside.
    if (!(target instanceof Element && target.closest(`[${COMMENTS_TOGGLE}]`))) dismiss();
  }, true);
  // A press outside the box as a pointer event (a mouse also sends mousedown right after).
  document.addEventListener("pointerdown", (event) => {
    const target = event.target;
    if (!box || !(target instanceof Element)
      || target.closest(`[${BOX}], [${BUTTON}], [${BESIDE}], [${COMMENTS_TOGGLE}]`)) return;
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
      // A text that was once in conflict is asked about.
      if (draft?.kept && draftChanged()) dismiss();
      else discard();
    } else if (box && target.closest(`[${SELECT_AGAIN}]`) && target.closest(`[${BOX}]`)) {
      event.preventDefault();
      selectAgain();
    } else if (box && target.closest(`[${DISCARD_YES}]`) && target.closest(`[${BOX}]`)) {
      event.preventDefault();
      discard();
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

  return {
    refresh, result, visibilityChanged, open, openBlock, close, isOpen: () => box !== undefined,
    openPicture, pictureChanged, dismiss, reposition: placeBox,
  };
}
