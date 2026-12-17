/**
 * The state the rendering controller keeps per page: loads, content patches and their
 * acknowledgements, the pending overlay, and the toolbar state a page starts with. The session
 * owns one of each (`src/session/previewSession.ts`); `rendering.ts` works on them.
 */

import type { PaletteMode } from "../../core/configuration/editingConfiguration";
import type { RuntimeContextSettings } from "../../core/preview/contentPatch";
import type { HiddenControl, StudioMode } from "../../core/protocol/studioMode";

/** Loads, patches and acknowledgements of one page (owned by the rendering controller). */
export interface PageLoadState {
  /** requestId of the stage whose rendered document reported ready in the current webview document. */
  readyRequestId?: number;
  /** requestId of the stage the html of the last document assignment was built for. */
  assignedRequestId?: number;
  /**
   * requestId the page has once it has handled every message sent so far: set when a content patch
   * is posted, cleared when a new document is assigned. The webview handles messages in order, and a
   * patch changes its identifiers synchronously, so a further patch can be addressed to it before
   * the page acknowledged the previous one.
   */
  patchedRequestId?: number;
  /**
   * requestId of the newest content patch the page confirmed it received (`previewContentPatchReceived`)
   * in the current webview document; cleared when a new document is assigned.
   */
  receivedRequestId?: number;
  /**
   * requestId of the newest content patch the page acknowledged and has not yet reported ready or
   * failed: while set, the page is inside a patch, the 30 s apply guard runs and no 2 s delivery
   * wait does. Cleared by a new document, a ready report and a failure report.
   */
  insidePatchRequestId?: number;
  /** requestId of the newest earlier patch of a chain the page reported ready (the newest is not it). */
  chainReadyRequestId?: number;
  /**
   * The page took a thread-only change in place after the last render was shown: the queue's last
   * good render (html and all) is of the text before it, though its stage was updated to the new text.
   * Cleared when a render is shown.
   */
  renderPredatesThreadChange?: boolean;
  /** The record carries the nonce of the loaded document, not one of its own (see freshNonceRecord). */
  recordKeepsLoadedNonce: boolean;
  /** Settings the loaded runtime read at startup; a content patch needs the same ones (T34). */
  loadedContext?: RuntimeContextSettings;
  /**
   * The one wait on a content patch: the 2 s delivery wait of the newest patch, or, while the page is
   * inside an acknowledged patch, the 30 s apply guard. Loads the full document when it expires.
   */
  contentPatchTimer?: ReturnType<typeof setTimeout>;
  /** Sequence number of the last properties-table message posted to the loaded page. */
  propertiesTableSeq: number;
  /**
   * Seq of a properties-table message the page may not have applied yet (it echoes the last one it
   * applied on `<html data-okf-properties-seq>`). Cleared by a new document or a content patch,
   * which carry the latest table themselves.
   */
  propertiesTableAwaited?: number;
  /**
   * The properties table the host patched into the loaded document since its assignment. The
   * panel's html keeps the first paint, so a page the host discards while the panel is hidden and
   * reloads when it is shown again starts from the pending links: it gets this table again when it
   * reports ready. Cleared by a new document or a content patch (they carry the table themselves).
   */
  patchedPropertiesTable?: string;
  /** The mode the last html of the page was built with (its boot context); see `StudioController`. */
  bootedMode?: StudioMode;
  /** The folders the page may load files from, as last set on the panel. */
  resourceRoots: readonly string[];
  /** Generation of the deferred work of the current render (link enrichment, PlantUML). */
  enrichmentGeneration: number;
  /**
   * Document revision after the last change made outside the preview, or an undo / redo (CR 046):
   * the content patch that first shows it makes the updated blocks glow.
   */
  outsideChangeVersion?: number;
  /**
   * A change that touched a cursor before any keystroke was seen (CR 139): typing, when the
   * keystroke arrives right after it, an outside change otherwise. Settled by the next patch.
   */
  pendingOutsideChange?: { version: number; at: number };
}

/** The floating pending overlay of one page (D-22). */
export interface OverlayState {
  /** Armed while a render is pending over a rendered page; shows the overlay after the delay. */
  timer?: ReturnType<typeof setTimeout>;
  /** The delay elapsed while the page was still loading; post the overlay on the next ready report. */
  due: boolean;
  /** The loaded page shows the floating pending overlay. */
  visible: boolean;
  /** Message the overlay shows (the latest pending queue message). */
  message: string;
}

/** A fresh {@link PageLoadState}. */
export function createPageLoadState(): PageLoadState {
  return { recordKeepsLoadedNonce: false, propertiesTableSeq: 0, resourceRoots: [], enrichmentGeneration: 0 };
}

/** A fresh {@link OverlayState}. */
export function createOverlayState(): OverlayState {
  return { due: false, visible: false, message: "" };
}

/** How long a render may stay pending over a rendered page before the overlay appears (D-22). */
export const PENDING_OVERLAY_DELAY_MS = 1_500;

/**
 * How long the newest content patch has to reach the page (be acknowledged) before the full document
 * is loaded instead. It never covers the page's work on a patch it acknowledged.
 */
export const CONTENT_PATCH_ACK_TIMEOUT_MS = 2_000;

/**
 * How long a page that acknowledged a content patch has, from the receipt, to report ready or
 * failed before the full document is loaded instead.
 */
export const CONTENT_PATCH_APPLY_TIMEOUT_MS = 30_000;

/** How many content patch timings the test probe keeps (`SessionProbe.patchTimings`). */
export const MAX_PATCH_TIMINGS = 400;

/** The toolbar state a page starts with. */
export interface ToolbarState {
  pairedTextEditor: boolean;
  /** True in the Studio pane of a source/Studio pair: the anchor button is the pair's link and stays usable. */
  sourceStudioPair?: boolean;
  initialPaletteMode: PaletteMode;
  /** The panel's side-by-side choice: the page starts with the mode on or off (kept across documents). */
  initialSideBySide?: boolean;
  /** True when the page offers the Comment button and the reply box (Restricted Mode and standalone files too). */
  commentsEnabled: boolean;
  /** The Studio mode, set only when it is not read-write (see `studioMode.ts`). */
  studioMode?: StudioMode;
  /** The controls the host hides, set only when there are some. */
  hiddenControls?: readonly HiddenControl[];
  /** False when the Problems link is hidden (the host has no Problems view). */
  warningsInProblems?: boolean;
}
