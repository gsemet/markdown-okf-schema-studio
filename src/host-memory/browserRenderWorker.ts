/**
 * The browser render worker's entry: the source renders of a preview, served over the worker's own
 * message channel. Built into one self-contained script (`scripts/check-browser-build.mjs`).
 */

import { serveSourceRenders, type ToRenderWorker } from "../core/render/renderWorkerProtocol";

const scope = self as unknown as {
  postMessage(message: unknown): void;
  addEventListener(type: "message", listener: (event: { data: ToRenderWorker }) => void): void;
};

serveSourceRenders({
  postMessage: (message) => scope.postMessage(message),
  onMessage: (listener) => scope.addEventListener("message", (event) => listener(event.data)),
});
