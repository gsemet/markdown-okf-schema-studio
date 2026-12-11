/**
 * What a page inside an application tells its host beyond the preview's own messages: a key the page
 * did not handle (the host hands it back to the application around the Studio), and an image or
 * media element that did not load (the host may know a new address, and sends it back as
 * `previewAssetUrl`). A page of the VS Code host posts neither: its host hides no control and the
 * boot context names no mode, so the page is not in an application.
 */

import { isHiddenControlList } from "../../core/protocol/studioMode";
import type { PageRuntime } from "./pageRuntime";

/** The keys that are a modifier alone: nothing to hand back. */
const MODIFIER_KEYS: ReadonlySet<string> = new Set(["Shift", "Control", "Alt", "Meta", "AltGraph", "CapsLock", "Dead", "Process"]);
/** The elements that load an image or a media file by their `src`. */
const ASSET_ELEMENTS: ReadonlySet<string> = new Set(["IMG", "VIDEO", "AUDIO", "SOURCE"]);
const ASSET_SELECTOR = "img, video, audio, source";
const MAX_ASSET_SRC_LENGTH = 4096;

/** True when the boot context says the page runs inside an application (its host set a mode or hid a control). */
export function isEmbeddedPage(context: PageRuntime["context"]): boolean {
  return context.studioMode !== undefined || (isHiddenControlList(context.hiddenControls) && context.hiddenControls.length > 0);
}

/** True for a target the reader types in: a key there is typing, not a shortcut. */
function isTypingTarget(target: EventTarget | null): boolean {
  const element = target as Partial<HTMLElement> | null;
  if (!element || typeof element.tagName !== "string") return false;
  if (element.tagName === "INPUT" || element.tagName === "TEXTAREA" || element.tagName === "SELECT") return true;
  return element.isContentEditable === true || element.closest?.("[contenteditable]:not([contenteditable=\"false\"])") != null;
}

// @implements_req SwRS-MDOKFSTUDIO-TRUST-099
/** Installs the key hand-back and the image failure report of a page inside an application. */
export function installHostHandBack(rt: PageRuntime): void {
  const { document, context, host, hostMessages } = rt;
  const identity = (): Record<string, unknown> => ({
    documentId: context.documentId, revision: context.revision, requestId: context.requestId,
  });

  hostMessages.on("previewAssetUrl", (message) => {
    document.querySelectorAll<HTMLElement>(ASSET_SELECTOR).forEach((element) => {
      if (element.getAttribute("src") !== message.src) return;
      element.setAttribute("src", message.url);
      (element as Partial<HTMLMediaElement>).load?.();
    });
  });

  if (!isEmbeddedPage(context)) return;

  // @implements_req SwRS-MDOKFSTUDIO-TRUST-099
  // A key nothing in the page consumed goes to the host. Typing in a text box is not handed back
  // (it is typing); the save key is, whatever has the focus.
  document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.isComposing || MODIFIER_KEYS.has(event.key) || event.key === "" || event.key.length > 50) return;
    const command = event.ctrlKey || event.metaKey;
    if (isTypingTarget(event.target) && !(command && event.key.toLowerCase() === "s")) return;
    host.postMessage({
      type: "previewKeyDown",
      ...identity(),
      key: event.key,
      code: event.code,
      ctrlKey: event.ctrlKey,
      metaKey: event.metaKey,
      shiftKey: event.shiftKey,
      altKey: event.altKey,
    });
  });

  const reported = new Set<string>();
  // A load error does not bubble: it is heard while it travels down.
  document.addEventListener("error", (event) => {
    const target = event.target as Partial<HTMLElement> | null;
    if (!target || typeof target.tagName !== "string" || !ASSET_ELEMENTS.has(target.tagName)) return;
    const src = target.getAttribute?.("src") ?? "";
    if (src === "" || src.length > MAX_ASSET_SRC_LENGTH || reported.has(src)) return;
    reported.add(src);
    host.postMessage({ type: "previewAssetFailed", ...identity(), src });
  }, true);
}
