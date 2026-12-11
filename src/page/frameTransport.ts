/**
 * The transport of a standalone page, which runs in a sandboxed `srcdoc` frame (an opaque origin):
 * what it sends goes to the parent frame in an envelope (see `src/core/protocol/framePage.ts`), it
 * listens to its parent only, and it writes no storage — its saved state goes through the parent.
 * {@link createPageTransport} picks it, or the VS Code one, for the page entry.
 */

import { FRAME_CHANNEL, type FrameEnvelope, PAGE_STATE_ATTRIBUTE } from "../core/protocol/framePage";
import { createVsCodeTransport, type HostTransport, type VsCodeWebviewApi } from "./hostTransport";

declare function acquireVsCodeApi(): VsCodeWebviewApi;

/** The window members the frame transport uses. */
export type FrameWindow = Pick<Window, "addEventListener" | "parent">;

/**
 * The state the host wrote into the page, or `undefined` when the page carries none or the element
 * does not hold a JSON object.
 */
// @implements_req SwRS-MDOKFSTUDIO-TRUST-097
export function readPageState(document: Pick<Document, "querySelector">): unknown {
  const text = document.querySelector(`script[${PAGE_STATE_ATTRIBUTE}]`)?.textContent;
  if (!text) return undefined;
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The transport of a page in a frame. A host message is taken only from the parent frame: a message
 * of any other window, frame or opener, one the page posted to itself, and one of a page that has no
 * parent, are dropped. Messages go to the parent with the target `*`: an opaque origin cannot name it.
 */
// @implements_req SwRS-MDOKFSTUDIO-TRUST-097
export function createFrameTransport(window: FrameWindow, initialState: unknown): HostTransport {
  let state = initialState;
  const send = (kind: FrameEnvelope["kind"], payload: unknown): void => {
    const envelope: FrameEnvelope = { channel: FRAME_CHANNEL, kind, payload };
    window.parent.postMessage(envelope, "*");
  };
  return {
    postMessage: (message) => send("message", message),
    getState: () => state,
    setState: (next) => {
      state = next;
      send("state", next);
    },
    onMessage: (listener) =>
      window.addEventListener("message", (event) => {
        const { source, data } = event as MessageEvent;
        // A page that is not framed is its own parent: nothing is a host then.
        if (source === window.parent && window.parent !== (window as unknown)) listener(data);
      }),
  };
}

/**
 * The transport of this page: the VS Code webview one where the webview API exists, else the frame one.
 */
// @implements_req SwRS-MDOKFSTUDIO-TRUST-097
export function createPageTransport(window: FrameWindow, document: Pick<Document, "querySelector">): HostTransport {
  return typeof acquireVsCodeApi === "function"
    ? createVsCodeTransport(acquireVsCodeApi(), window)
    : createFrameTransport(window, readPageState(document));
}
