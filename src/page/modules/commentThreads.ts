import type { CodeTarget } from "../../core/comments/codeTarget";
import type { ImageRetarget } from "../../core/comments/imageTarget";
import type { TextRetarget } from "../../core/comments/textRetarget";
import { GRIP, installCodeRetarget, RETARGET } from "./codeRetarget";
import type { DiagramPick } from "./diagramPick";
import { sanitize, type PageCommentThread } from "./commentThreadData";
import { ACTIONS, buildThreadPopover, paintThreadActions, positionPopover } from "./commentPopoverView";
import { type CommentDraft, type CommentDrafts, createCommentDrafts, hasText } from "./commentDrafts";
import { COMMENTS_TOGGLE, REPLY_CANCEL, SELECT_AGAIN } from "./commentEditorParts";
import { createCommentReplies, REPLY_INPUT, REPLY_SEND, type ReplyThread } from "./commentReply";
import { DISCARD, DISCARD_KEEP, DISCARD_YES, discardQuestion } from "./commentEditorBehaviour";
import { createCommentPlacements } from "./commentPlacements";
import { BADGE, MARK, ORPHAN, POPOVER } from "./commentPlan";
import { FRAME, OUTLINE } from "./imageOverlay";
import { installImageRetarget } from "./imageRetarget";
import { installTextRetarget, TEXT_GRIP } from "./textRetarget";
import { isApplePlatform } from "../pageSettings";
import { undoKeyInField } from "./fieldUndoKey";
import { WHOLE_CHANGE, type ContentChange } from "./contentChange";

/**
 * Review comments in the page (T42).
 *
 * Thread content comes from the document or from a file next to it and is untrusted: every string reaches the
 * page through `textContent` or `setAttribute`, never as markup. For each thread the innermost
 * mapped block (`data-line` .. `data-end-line`) that covers the anchor line of a comments file
 * thread is searched for the
 * first occurrence of the quote that no earlier thread took, inside ONE run of text: a text node as
 * it is without any highlight (a quote that spans several elements is not found). That text is
 * wrapped in `mark[data-okf-comment-thread]`. A thread whose quote is not found gets an empty
 * `button[data-okf-comment-badge]` inside its block, or below a block that cannot take it. No
 * highlight is made in code, diagrams, math, the properties table, open inline editors or included
 * content (O10). commentPlan.ts finds the places and commentPlacements.ts changes the page: when
 * the host posts the threads again, `setThreads` changes only the elements of the threads whose
 * place or state differs. The last threads are kept, so `apply()` puts them back on content that
 * was replaced by a patch. A patch of a delta changes only the blocks it made, so only the threads
 * that look at one of them, or that were not placed, are planned again (commentPlanMemory.ts) and the
 * highlights of the others stay the same elements; a patch of the whole content plans every thread.
 * The posted list that follows a patch plans only the threads whose data differs. A highlight that
 * starts or ends where two text nodes touch can differ from a plan of every thread: removing it
 * leaves one node, in which a quote across that place is then found. Clicking a
 * mark or badge opens a popover with the thread (author, date, plain-text bodies, resolved state).
 * When `hooks.reply` is given
 * (writable previews only, T43), the popover ends with a reply box: Reply or Cmd/Ctrl+Enter hands
 * the thread id and the trimmed text (1 to 10 000 characters) to the hook. The text stays in the
 * box until the host answers `ok: true` through `result()`; a refusal shows its reason
 * (`textContent`, role="alert") and keeps the text, and so does a missing answer after 15 seconds.
 * A reply draft (commentReply.ts) survives the threads being posted again, a render that replaces the
 * page and hidden comments. Once its thread is gone, or a reply is refused with `conflict`, the
 * popover shows the text, why, "Select again" and Cancel.
 *
 * T44: `hooks.resolve` and `hooks.remove` (writable previews only) add Resolve / Reopen and Delete
 * to the popover. Delete asks "Delete thread?" with Yes / No inside the popover (no
 * `window.confirm`). Both wait for the host's answer like a reply: nothing changes before the
 * thread list is posted again, and a refusal shows its reason in an alert line.
 *
 * A thread written in the document (`source: "document"`) is highlighted on the text between its
 * marker elements, in as many marks as that text has parts, or gets the badge when that text takes
 * none; orphaned, its entry in the box says why. The code blocks between its markers (no target)
 * are highlighted whole, by attributes on their `pre`, and carry the badge when the markers hold
 * nothing else; a click in such a block opens the thread, a drag selection in it does not.
 *
 * A thread with no mapped block at its line is highlighted elsewhere only when its quote has at
 * least 12 characters and occurs exactly once in the eligible blocks; otherwise it is an orphan,
 * listed in an "Orphaned comments" box that commentPlacements.ts keeps after the content element,
 * never inside it (`setThreads` changes the entries that differ, `apply()` builds the box again).
 * Each entry opens the same popover. The page never writes anything for an orphan: the thread
 * stays in the file untouched.
 *
 * `hooks.retarget` (writable previews only) lets the target of a thread on a code block be moved:
 * grips on the highlight of the open thread and "Set target" (`codeRetarget.ts`); and the frames of
 * a thread on a picture be moved, resized, removed and added (`imageRetarget.ts`).
 *
 * T45: the host re-anchors threads against the document text and posts `orphaned` with each
 * thread. `orphaned: true` goes straight to the box; `orphaned: false` trusts the posted lines
 * (the page never searches the quote elsewhere for such a thread). Threads without the field
 * (older hosts, tests) keep the T44 placement rules: the search elsewhere above.
 *
 * Placement and dismissal of the popover follow `commentEditorBehaviour.ts`: it sits inside the window,
 * follows its text on scroll, and Escape or a press outside closes it, or, when the reply box holds
 * text, asks "Discard / Keep editing" inside the popover first (no `window.confirm`).
 *
 * `trace` (diagnostics only) hears why an open popover went away: a press outside, Escape, a toggle
 * of its own thread, a discarded draft, hidden comments, a close by the page, or new threads or a
 * re-apply that left it no thread or no holder. Opening another thread over it is not traced.
 *
 * While comments are hidden (`<html>` carries `data-sphinx-preview-comments="off"` from the toolbar
 * Comments button or `data-okf-show-comments="false"` from the setting; the stylesheet hides the
 * paint) every mark is plain text: clicks and keys pass through to the page, highlights leave the
 * Tab order and no popover opens. `visibilityChanged()` closes an open popover, keeping a typed
 * reply for when comments show again, and updates the Tab order after either attribute changed.
 */
export function installCommentThreads(
  document: Document,
  window: Window & typeof globalThis,
  hooks?: {
    reply?: (threadId: string, body: string, boxId?: string) => void;
    /** The kept texts; absent: they live as long as this page. */
    drafts?: CommentDrafts;
    resolve?: (threadId: string, resolved: boolean) => void;
    remove?: (threadId: string) => void;
    retarget?: (threadId: string, target: CodeTarget | ImageRetarget | TextRetarget) => void;
    /** "Set target" on an element of a diagram (diagramPick.ts): what it awaits, and its answers. */
    elements?: Pick<DiagramPick, "pending" | "result">;
    /** The Studio is read-only now: a comment on text shows no grip. Absent: never. */
    readOnly?: () => boolean;
    /** Told each thread a plan visits: a test counts the threads planned again. The page gives none. */
    planned?: (threadId: string) => void;
  },
  trace?: (event: string, detail: string) => void,
): {
  /**
   * Shows the threads the host posted. True when a block of the content can have moved (see
   * commentPlacements.ts).
   */
  setThreads(threads: unknown): boolean;
  /**
   * Puts the threads back on the content a patch changed. `change`: what the patch made, removed and
   * moved; only the threads it concerns are planned again (commentPlanMemory.ts). Without it, or for
   * a whole content, every thread is planned again.
   */
  apply(change?: ContentChange): void;
  close(): void;
  /** Whether a thread popover is open. */
  isOpen(): boolean;
  openThread(id: string): boolean;
  threadOn: ReturnType<typeof createCommentPlacements>["threadOn"];
  /** The thread of that key; without one, the thread of the open popover. */
  threadFor(key?: string): PageCommentThread | undefined;
  /**
   * Takes the highlights of the threads `ids` (host IDs) off the content, so a marker can go to a text they wrapped
   * (the move of the edges of a text thread). `restore()` draws them again after a refusal; `setThreads` does after a change.
   */
  withdraw(ids: readonly string[]): void;
  restore(): void;
  /** The Studio mode changed: a read-only one removes the grips of text comments and ends their drag. */
  modeChanged(): void;
  /** The comments were hidden or shown: closes an open popover when hidden, updates the Tab order. */
  visibilityChanged(): void;
  /** Feeds a `previewCommentResult` of the host; true when it answered a reply. */
  result(message: {
    kind?: unknown; threadId?: unknown; ok?: unknown; reason?: unknown; conflict?: unknown; boxId?: unknown;
  }): boolean;
  /**
   * A comment box is about to open: closes the popover, unless it holds a typed reply, which it
   * then asks about. False when it asked: the box must not open.
   */
  makeWay(): boolean;
  /** Whether `makeWay` would let a box open now, asking nothing. */
  mayMakeWay(): boolean;
  /** The selection the Comment button is shown for, where "Set target" is offered beside it. */
  selected(at?: { range: Range; left: number; top: number }): void;
} {
  let threads: PageCommentThread[] = [];
  let popover: Element | undefined;
  let openId: string | undefined;
  const ANSWER_TIMEOUT_MS = 15000;
  // The host's ID of the open popover's thread, and whether that popover shows a thread that is gone.
  let openHost: string | undefined;
  let goneOpen = false;
  // A list of the threads of the document was posted: a thread that is not in it is gone.
  let threadsPosted = false;

  // The resolve or delete waiting for the host's answer, and the thread whose Delete is being asked.
  let act: { threadId: string; kind: "resolve" | "delete"; timer?: number; waiting: boolean; error: string } | undefined;
  let confirming: string | undefined;
  // The thread whose reply draft is being asked about, and the element the popover is anchored to.
  let discarding: string | undefined;
  let openTarget: Element | undefined;

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-027
  // Read at event time from the attributes the stylesheet hides the marks with.
  const hidden = (): boolean => {
    const root = document.documentElement;
    return root?.getAttribute("data-sphinx-preview-comments") === "off"
      || root?.getAttribute("data-okf-show-comments") === "false";
  };

  // A shown highlight is a button in the Tab order; a hidden one is plain text. A code block (`pre`)
  // is a tab stop of its own, so that its text can be copied: it keeps it, hidden or not.
  const paintFocus = (mark: Element): void => {
    const shown = !hidden();
    const code = mark.tagName.toUpperCase() === "PRE";
    for (const [name, value] of [["tabindex", "0"], ["role", "button"], ["aria-haspopup", "dialog"]] as const) {
      if (code && name === "tabindex") {
        if (!mark.hasAttribute(name)) mark.setAttribute(name, value);
      } else if (!shown) mark.removeAttribute(name);
      else if (mark.getAttribute(name) !== value) mark.setAttribute(name, value);
    }
  };
  const placements = createCommentPlacements(document, window, paintFocus, () => image.paint(), hooks?.planned);
  // Its listeners come before the ones below: a press or a click on a grip stops there.
  const retarget = installCodeRetarget(document, window, {
    ...(hooks?.retarget ? { send: hooks.retarget } : {}),
    thread: (key) => threads.find((thread) => thread.id === key),
    openId: () => openId,
    hidden,
    replace: () => replaceShown(),
    repaint: () => paintReply(),
  });
  const image = installImageRetarget(document, window, {
    ...(hooks?.retarget ? { send: hooks.retarget } : {}),
    thread: (key) => threads.find((thread) => thread.id === key),
    openId: () => openId,
    hidden,
    replace: () => replaceShown(),
    repaint: () => paintReply(),
  });

  const textGrips = installTextRetarget(document, window, {
    ...(hooks?.retarget ? { send: hooks.retarget } : {}),
    thread: (key) => threads.find((thread) => thread.id === key),
    openId: () => openId,
    hidden,
    readOnly: () => hooks?.readOnly?.() === true,
    typedReply: () => draftChanged(),
    openThread: (key) => { openById(key); },
    replace: () => replaceShown(),
    repaint: () => paintReply(),
    hostId: (key) => hostId(key),
  });

  /** Places the threads, each with the target it waits for an answer on. */
  const placeShown = (change?: ContentChange): boolean =>
    placements.update(threads.map((thread) => textGrips.shown(image.shown(retarget.shown(thread)))),
      retarget.dragged() ?? textGrips.dragged(), change);
  const replaceShown = (): void => {
    retarget.clearGrips();
    textGrips.clearGrips();
    placeShown();
    if (!openTarget?.isConnected || idOf(openTarget) !== openId) openTarget = placements.holders().find((holder) => idOf(holder) === openId) ?? openTarget;
    retarget.paintGrips();
    textGrips.paintGrips();
  };

  /** The ID the host knows a thread by (the page keys a repeated ID apart). */
  const hostId = (key: string): string => threads.find((thread) => thread.id === key)?.hostId ?? key;

  const drafts = hooks?.drafts ?? createCommentDrafts(document, window, { post: () => undefined });
  const replies = createCommentReplies(document, window, {
    drafts,
    ...(hooks?.reply ? { send: hooks.reply } : {}),
    repaint: () => paintReply(),
  });

  const replyInput = (): { value: string } | undefined =>
    (popover?.querySelector(`[${REPLY_INPUT}]`) ?? undefined) as unknown as { value: string } | undefined;

  // Shows the state of `sent` in the open popover: error line and Reply button.
  const paintReply = (): void => {
    paintReplyContent();
    if (popover && openTarget) position(openTarget); // the rows changed the height
  };

  const paintReplyContent = (): void => {
    if (!popover) return;
    paintActions();
    paintDiscard(false);
    const reply = popover.querySelector("[data-okf-comment-reply]");
    const send = popover.querySelector(`[${REPLY_SEND}]`);
    if (!reply || !send) return;
    if (pendingFor(openId)) send.setAttribute("disabled", "true");
    else send.removeAttribute("disabled");
    let line = popover.querySelector("[data-okf-comment-error]");
    const text = (openHost === undefined ? undefined : drafts.replyTo(openHost)?.error) ?? "";
    if (text === "") {
      line?.remove();
      return;
    }
    if (!line) {
      line = document.createElement("div");
      line.setAttribute("data-okf-comment-error", "true");
      line.setAttribute("role", "alert");
      reply.insertBefore(line, send);
    }
    line.textContent = text;
  };

  // A resolve, a delete or a reply of this thread is waiting for the host: the others wait too.
  const pendingFor = (threadId: string | undefined): boolean =>
    (act !== undefined && act.threadId === threadId && act.timer !== undefined)
    || (threadId !== undefined && replies.pending(hostId(threadId)))
    || retarget.pending(threadId) || image.pending(threadId) || textGrips.pending(threadId)
    || hooks?.elements?.pending(threadId) === true;

  // Resolve / Reopen and Delete, or the Delete question, plus the alert line of a refused action.
  const paintActions = (): void => {
    const row = popover?.querySelector(`[${ACTIONS}]`);
    if (!row) return;
    paintThreadActions(document, row, {
      confirming: confirming !== undefined && confirming === openId,
      busy: pendingFor(openId),
      resolve: Boolean(hooks?.resolve),
      remove: Boolean(hooks?.remove),
      resolved: threads.find((candidate) => candidate.id === openId)?.resolved === true,
      message: retarget.alert(openId) || image.alert(openId) || textGrips.alert(openId)
        || (act !== undefined && act.threadId === openId ? act.error : ""),
    });
    if (openTarget) position(openTarget);
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-018
  const startAction = (kind: "resolve" | "delete", send: (threadId: string) => void): void => {
    const threadId = openId;
    if (threadId === undefined || pendingFor(threadId)) return;
    if (act?.timer !== undefined) window.clearTimeout(act.timer);
    const mine = {
      threadId,
      kind,
      waiting: true,
      error: "",
      timer: window.setTimeout(() => {
        if (act !== mine) return;
        mine.timer = undefined;
        confirming = undefined;
        mine.error = "No answer from the editor. Nothing changed here: try again.";
        paintReply();
      }, ANSWER_TIMEOUT_MS) as number | undefined,
    };
    act = mine;
    retarget.dismiss();
    image.dismiss();
    textGrips.dismiss();
    paintReply();
    send(hostId(threadId));
  };

  const replyThread = (): ReplyThread | undefined => {
    if (openHost === undefined) return undefined;
    const anchor = threads.find((thread) => thread.id === openId)?.anchor;
    return { threadId: openHost, line: anchor?.line ?? 0, endLine: anchor?.endLine ?? 0 };
  };

  /** Keeps what the reply box holds now. */
  const syncReply = (): void => {
    const thread = replyThread();
    const field = replyInput();
    if (thread && typeof field?.value === "string") replies.typed(thread, field.value);
  };

  const close = (why?: string): void => {
    if (why !== undefined && popover) trace?.("comment popover closed", `${why}, thread ${openId ?? "none"}`);
    const closing = openId;
    const host = openHost;
    popover?.remove();
    popover = undefined;
    openId = undefined;
    openHost = undefined;
    goneOpen = false;
    confirming = undefined;
    discarding = undefined;
    openTarget = undefined;
    retarget.closed(closing, why);
    textGrips.closed(closing, why);
    // Without `why` the popover is only built again: a refused frame change keeps its reason.
    if (why !== undefined) image.dismiss();
    image.paint();
    if (why === undefined || host === undefined) return;
    // @implements_req SwRS-MDOKFSTUDIO-REVIEW-085
    // Hidden comments keep a typed reply; every other close was asked for, or had nothing to keep.
    const draft = drafts.replyTo(host);
    if (draft && (why !== "comments hidden" || !hasText(draft))) replies.discard(host);
    // A text kept behind this popover comes back once the event is over.
    if (why !== "comments hidden") drafts.restoreLater();
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-038
  // The question under the reply box; only the user's trigger, not a repaint, focuses Keep editing.
  const paintDiscard = (focusKeep: boolean): void => {
    if (!popover) return;
    const shown = popover.querySelector(`[${DISCARD}]`);
    const wanted = discarding !== undefined && discarding === openId;
    if (shown && wanted) return;
    shown?.remove();
    if (!wanted) return;
    const row = discardQuestion(document, "Discard this reply?");
    popover.appendChild(row);
    if (focusKeep) (row.querySelector(`[${DISCARD_KEEP}]`) as HTMLElement | null)?.focus?.();
  };
  const keepEditing = (): void => {
    discarding = undefined;
    paintDiscard(false);
    if (openTarget) position(openTarget);
    (replyInput() as unknown as HTMLElement | undefined)?.focus?.();
  };

  const draftChanged = (): boolean => {
    const field = replyInput();
    return popover !== undefined && typeof field?.value === "string" && field.value.trim() !== "";
  };

  // Closes at once, or asks first when the reply box holds text. Returns false when it asked.
  const closeOrAsk = (why: string): boolean => {
    if (!draftChanged()) {
      close(why);
      return true;
    }
    discarding = openId;
    paintDiscard(true);
    if (openTarget) position(openTarget);
    return false;
  };

  // Places the threads in the page, from nothing when the content was replaced. An open popover
  // stays open (a render re-posts the same threads) when its thread is still there; the holder is
  // its mark, badge or orphan entry. Not while hidden. True when a block may have moved.
  const place = (afresh: boolean, change?: ContentChange): boolean => {
    const moved = placeAgain(afresh, change);
    retarget.paint();
    return moved;
  };
  const placeAgain = (afresh: boolean, change?: ContentChange): boolean => {
    syncReply();
    const reopen = hidden() ? undefined : openId;
    const host = openHost;
    const asking = confirming, held = openTarget;
    const discardAsked = discarding;
    retarget.cancelDrag();
    image.cancelDrag();
    textGrips.cancelDrag();
    close();
    if (afresh) placements.pruneDisconnected();
    const moved = placeShown(change);
    if (reopen === undefined || host === undefined) return moved;
    const thread = threads.find((candidate) => (candidate.hostId ?? candidate.id) === host);
    const holder = thread && placements.holders().filter((one) => idOf(one) === thread.id).reduce<Element | undefined>((first, one) => (one === held ? one : first ?? one), undefined);
    const draft = drafts.replyTo(host);
    const typed = draft !== undefined && hasText(draft);
    if (thread && (holder || typed)) {
      open(thread, holder ?? replies.anchor(thread.anchor));
      confirming = asking === reopen ? asking : undefined;
    } else if (typed) {
      openGone(draft);
    } else {
      const without = threads.length === 0 ? "without threads" : `without ${thread ? "a holder" : "the thread"}`;
      trace?.("comment popover closed", `re-apply ${without}, thread ${reopen}`
        + (threads.length === 0 ? "" : `, ${threads.length} thread(s)`));
      return moved;
    }
    discarding = discardAsked === reopen ? openId : undefined;
    paintReply();
    paintActions();
    return moved;
  };

  const position = (target: Element): void => {
    if (!popover) return;
    openTarget = target;
    positionPopover(window, popover, target, image.area());
  };

  const open = (thread: PageCommentThread, target: Element): void => {
    close();
    const draft = drafts.replyTo(thread.hostId ?? thread.id);
    if (draft?.conflict !== undefined) {
      openGone(draft, target);
      return;
    }
    // A drawing can fail to give the element the source holds: only the placements know.
    const root = buildThreadPopover(document, placements.lost(thread.id) ? { ...thread, targetNotFound: true } : thread, {
      actions: Boolean(hooks && (typeof hooks.resolve === "function" || typeof hooks.remove === "function"
        || typeof hooks.retarget === "function")),
      reply: typeof hooks?.reply === "function",
      typed: draft?.text ?? "",
    });
    if (draft) replies.resume(draft);
    document.body.appendChild(root);
    popover = root;
    openId = thread.id;
    openHost = thread.hostId ?? thread.id;
    position(target);
    paintReply();
    retarget.opened();
    image.paint();
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-085
  /** The popover of a typed reply whose thread is gone, where the thread was. */
  const openGone = (draft: CommentDraft, target: Element = replies.anchor(draft)): void => {
    close();
    const root = replies.gone(draft);
    document.body.appendChild(root);
    popover = root;
    openId = draft.threadId;
    openHost = draft.threadId;
    goneOpen = true;
    position(target);
    image.paint();
  };

  /** Opens the popover of a kept reply: after a reload, or once comments show again. */
  const show = (draft: CommentDraft): boolean => {
    if (popover || hidden()) return false;
    const thread = threads.find((candidate) => (candidate.hostId ?? candidate.id) === draft.threadId);
    if (thread) {
      const holder = placements.holders().find((candidate) => idOf(candidate) === thread.id);
      open(thread, holder ?? replies.anchor(thread.anchor));
      return true;
    }
    // Until the threads of a loaded page had time to arrive, nothing says this one is gone.
    if (!threadsPosted && !draft.absent && !drafts.settled(draft.boxId)) return false;
    openGone(draft);
    return true;
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-085
  /** An answer changed the draft: the open popover of its thread follows. */
  const changed = (draft: CommentDraft, sent?: string): void => {
    if (!popover || openHost !== draft.threadId) return;
    const kept = drafts.replyTo(draft.threadId!);
    const field = replyInput();
    if (!kept) {
      // Saved. Only the text that was sent is removed; anything typed since stays.
      if (goneOpen) close("reply saved");
      else {
        if (field && (sent === undefined || field.value.trim() === sent)) field.value = "";
        paintReply();
      }
    } else if (goneOpen || kept.conflict !== undefined) {
      openGone(kept, openTarget);
    } else paintReply();
  };
  drafts.use("reply", { isOpen: () => popover !== undefined, show, changed: (draft) => changed(draft) });

  const holderOf = (target: Element): Element | null => target.closest(`[${MARK}], [${BADGE}], [${ORPHAN}]`);
  const idOf = (holder: Element): string | null =>
    holder.getAttribute(MARK) ?? holder.getAttribute(BADGE) ?? holder.getAttribute(ORPHAN);

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-010
  const toggle = (holder: Element): boolean => {
    const id = idOf(holder);
    const thread = threads.find((candidate) => candidate.id === id);
    if (!thread) return false;
    if (openId === thread.id) closeOrAsk("toggled");
    else if (draftChanged()) closeOrAsk("switched");
    else open(thread, holder);
    return true;
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-010
  // The click that ends a drag in a highlighted code block leaves text selected in it: selecting
  // code never opens or closes its thread (the reader may set the target of it).
  const endsSelection = (holder: Element): boolean => {
    if (holder.tagName.toUpperCase() !== "PRE") return false;
    const selection = window.getSelection?.();
    return !!selection && !selection.isCollapsed && selection.rangeCount > 0
      && holder.contains(selection.getRangeAt(0).commonAncestorContainer);
  };

  const openById = (id: string): boolean => {
    if (hidden()) return false;
    // Compared in code, never put into a selector: the id is file data.
    const holder = Array.from(document.querySelectorAll(`[${MARK}], [${BADGE}], [${ORPHAN}]`))
      .find((candidate) => idOf(candidate) === id);
    return holder ? toggle(holder) : false;
  };

  // Registered in the capture phase, before the handlers that edit or reveal the clicked block.
  const intercept = (event: Event): void => {
    const target = event.target;
    const holder = target instanceof Element ? holderOf(target) : null;
    // Hidden comments: the click is a click on plain text (reveal the source, edit the block).
    if (!holder || hidden()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.type === "click" && !endsSelection(holder)) toggle(holder);
  };
  // Sends the text of the reply box of the open popover. The text stays until the host says ok.
  const sendReply = (input: Element): void => {
    const field = input as unknown as { value: string };
    const thread = replyThread();
    if (!thread || goneOpen || typeof field.value !== "string" || pendingFor(openId)) return;
    if (replies.send(thread, field.value)) paintReply();
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-085
  /** "Select again" of a popover whose thread is gone: the reply waits for the next comment box. */
  const selectAgain = (): void => {
    syncReply();
    const draft = openHost === undefined ? undefined : drafts.replyTo(openHost);
    if (draft && draft.text.trim() !== "") {
      replies.stopWaiting(draft);
      drafts.fold(draft);
    }
    close("selected again");
  };
  document.addEventListener("input", (event) => {
    const target = event.target;
    if (target instanceof Element && target.closest(`[${REPLY_INPUT}]`)) syncReply();
  }, true);
  document.addEventListener("click", (event) => {
    const target = event.target;
    const send = target instanceof Element ? target.closest(`[${REPLY_SEND}]`) : null;
    if (!send) return;
    event.preventDefault();
    const input = popover?.querySelector(`[${REPLY_INPUT}]`);
    if (input) sendReply(input);
  }, true);
  document.addEventListener("click", (event) => {
    const target = event.target;
    const hit = (attribute: string): boolean => target instanceof Element && target.closest(`[${attribute}]`) !== null;
    const resolveHook = hooks?.resolve;
    const removeHook = hooks?.remove;
    if (hit("data-okf-comment-resolve") && resolveHook) {
      event.preventDefault();
      const thread = threads.find((candidate) => candidate.id === openId);
      if (thread) startAction("resolve", (threadId) => resolveHook(threadId, !thread.resolved));
    } else if (hit("data-okf-comment-delete") && removeHook) {
      event.preventDefault();
      if (openId !== undefined && !pendingFor(openId)) {
        confirming = openId;
        if (act !== undefined && act.threadId === openId) act.error = "";
        paintActions();
      }
    } else if (hit("data-okf-comment-delete-no")) {
      event.preventDefault();
      if (!pendingFor(openId)) {
        confirming = undefined;
        paintActions();
      }
    } else if (hit("data-okf-comment-delete-yes") && removeHook) {
      event.preventDefault();
      if (confirming === openId) startAction("delete", (threadId) => removeHook(threadId));
    } else if (popover && target instanceof Element && hit(DISCARD_YES) && target.closest(`[${POPOVER}]`)) {
      event.preventDefault();
      close("discarded");
    } else if (popover && target instanceof Element && hit(DISCARD_KEEP) && target.closest(`[${POPOVER}]`)) {
      event.preventDefault();
      keepEditing();
    } else if (popover && goneOpen && hit(SELECT_AGAIN)) {
      event.preventDefault();
      selectAgain();
    } else if (popover && goneOpen && hit(REPLY_CANCEL)) {
      event.preventDefault();
      closeOrAsk("cancelled");
    }
  }, true);
  document.addEventListener("click", intercept, true);
  document.addEventListener("dblclick", intercept, true);
  document.addEventListener("keydown", (event) => {
    const target = event.target;
    if (event.key === "Escape") {
      // During a drag Escape drops it, and the popover stays.
      if (retarget.cancelDrag() || image.cancelDrag() || textGrips.cancelDrag()) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      if (!popover) return;
      // While the question shows, Escape means Keep editing.
      if (discarding !== undefined) {
        keepEditing();
      } else {
        closeOrAsk("Escape");
      }
      event.stopImmediatePropagation();
      return;
    }
    // Typing in the reply box stays in the box: no other key handler of the page sees it.
    const field = target instanceof Element ? target.closest(`[${REPLY_INPUT}]`) : null;
    if (field) {
      undoKeyInField(event, isApplePlatform(), document);
      // A new comment box does not drop a typed reply: the popover asks first.
      const commentKey = (event.metaKey || event.ctrlKey) && event.altKey && !event.shiftKey
        && (event.key === "m" || event.key === "M" || event.code === "KeyM");
      if (commentKey && draftChanged()) {
        event.preventDefault();
        closeOrAsk("comment shortcut");
      }
      if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && !event.isComposing) {
        event.preventDefault();
        sendReply(field);
      }
      event.stopImmediatePropagation();
      return;
    }
    const holder = target instanceof Element ? holderOf(target) : null;
    if ((event.key !== "Enter" && event.key !== " ") || !holder || hidden()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    toggle(holder);
  }, true);
  const pressOutside = (event: Event): void => {
    const target = event.target;
    if (!popover || discarding !== undefined) return;
    // @implements_req SwRS-MDOKFSTUDIO-REVIEW-038
    if (target instanceof Element) {
      // The Comments button hides the popover and keeps its reply: that press is not one outside.
      if (target.closest(`[${POPOVER}], [${GRIP}], [${RETARGET}], [${TEXT_GRIP}], [${COMMENTS_TOGGLE}]`)
        || image.owns(target)) return;
      const holder = holderOf(target);
      // A text, a badge or an entry opens its own thread; so do a picture or a frame of this one, but
      // a press on a picture or a frame of another thread is a press outside this popover.
      if (holder && (idOf(holder) === openId || !holder.matches(`img, [${FRAME}], [${OUTLINE}]`))) return;
    }
    closeOrAsk(`pointerdown outside on ${target instanceof Element ? target.tagName.toLowerCase() : "no element"}`);
  };
  document.addEventListener("pointerdown", pressOutside, true);
  document.addEventListener("mousedown", pressOutside, true);
  // A drag on a picture of the open thread that takes no frames is a press outside too (CR 591). It
  // starts a native drag, which no click follows: the press alone is left to the click, which closes.
  document.addEventListener("dragstart", (event) => {
    const target = event.target;
    if (!popover || discarding !== undefined || !(target instanceof Element) || image.owns(target)) return;
    if (target.matches(`img[${MARK}]`) && idOf(target) === openId) closeOrAsk("drag on a picture that takes no frame");
  }, true);
  // The popover follows its text: scroll events of the page and of any scrolling container.
  document.addEventListener("scroll", () => { if (openTarget) position(openTarget); }, { capture: true, passive: true });

  return {
    selected: retarget.selected,
    result(message) {
      if (message.kind === "retarget") {
        return hooks?.elements?.result(message) || retarget.result(message) || image.result(message) || textGrips.result(message);
      }
      if ((message.kind === "resolve" || message.kind === "delete") && act !== undefined) {
        if (!act.waiting || act.kind !== message.kind || message.threadId !== hostId(act.threadId)) return false;
        if (act.timer !== undefined) window.clearTimeout(act.timer);
        act.timer = undefined;
        act.waiting = false;
        if (message.ok === true) {
          act = undefined;
        } else {
          act.error = typeof message.reason === "string" && message.reason !== ""
            ? message.reason.slice(0, 500) : "The change was not saved.";
        }
        confirming = undefined;
        paintReply();
        return true;
      }
      if (message.kind !== "reply") return false;
      const draft = replies.answeredBy(message);
      if (!draft) return drafts.answered(message);
      const sent = draft.sent;
      replies.stopWaiting(draft);
      if (openHost === draft.threadId) syncReply();
      drafts.settle(draft, message);
      changed(draft, sent);
      return true;
    },
    setThreads(next) {
      syncReply();
      threads = sanitize(next);
      // The list posted while the setting turns comments off is empty, whatever the threads; the toolbar
      // button only hides them.
      threadsPosted = document.documentElement?.getAttribute("data-okf-show-comments") !== "false";
      if (threadsPosted) replies.posted(new Set(threads.map((thread) => thread.hostId ?? thread.id)));
      textGrips.threadsPosted();
      const moved = place(false);
      drafts.restore();
      return moved;
    },
    apply: (change) => { place(true, change ?? WHOLE_CHANGE); },
    close: () => close("closed by the page"),
    isOpen: () => popover !== undefined,
    // @implements_req SwRS-MDOKFSTUDIO-REVIEW-027
    visibilityChanged() {
      if (hidden()) {
        syncReply();
        close("comments hidden");
      } else drafts.restore();
      placements.marks().forEach(paintFocus);
      retarget.paint();
      image.paint();
    },
    openThread: (id) => openById(id),
    threadOn: placements.threadOn,
    threadFor: (key) => threads.find((thread) => thread.id === (key ?? openId)),
    // @implements_req SwRS-MDOKFSTUDIO-REVIEW-085
    mayMakeWay: () => !popover || !draftChanged(),
    makeWay() {
      if (!popover) return true;
      if (draftChanged()) {
        if (discarding === undefined) closeOrAsk("a comment box opens");
        return false;
      }
      close("closed by the page");
      return true;
    },
    modeChanged: () => textGrips.modeChanged(),
    // @implements_req SwRS-MDOKFSTUDIO-REVIEW-083
    withdraw(ids) {
      const gone = new Set(ids);
      retarget.clearGrips();
      textGrips.clearGrips();
      placements.update(threads.filter((thread) => !gone.has(hostId(thread.id)))
        .map((thread) => textGrips.shown(image.shown(retarget.shown(thread)))), undefined);
    },
    restore: () => replaceShown(),
  };
}
