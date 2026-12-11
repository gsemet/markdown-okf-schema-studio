/**
 * What a standalone page (a sandboxed `srcdoc` frame, see `src/core/preview/standalonePage.ts`) and
 * the page that frames it share: the envelope of what the page sends its parent, and the element that
 * carries the page's saved state into it. Pure module: no host API, no DOM, no Node built-ins.
 */

/** The `channel` of every message a standalone page posts to its parent. */
export const FRAME_CHANNEL = "studio-page";

/**
 * What a standalone page posts to its parent frame: `message` carries a page-to-host message (see
 * `./pageToHost.ts`), `state` the page's saved state, which the host gives back at the next full load.
 * The parent's messages to the page are the host-to-page protocol itself (`./hostToPage.ts`), not
 * wrapped.
 */
export interface FrameEnvelope {
  readonly channel: typeof FRAME_CHANNEL;
  readonly kind: "message" | "state";
  readonly payload: unknown;
}

/** Marks the inert `<script type="application/json">` element that holds the saved state of the page. */
export const PAGE_STATE_ATTRIBUTE = "data-studio-page-state";
