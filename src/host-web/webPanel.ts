/**
 * The `PreviewPanel` port of the web host: one sandboxed frame (`sandbox="allow-scripts"`, no
 * `allow-same-origin`) that shows a standalone page as `srcdoc`. The panel assembles the page (the
 * assets as text, the saved page state), turns the image placeholders the session writes
 * ({@link assetUrlOf}) into the addresses the application's `files.url` gives, and keeps the page's
 * policy in step with the origins of those addresses. It unwraps what the frame posts (the page's
 * messages, its saved state) and hands the web-only messages (notice and picker answers, keys, an
 * image that failed) to the host rather than the session. The frame itself is a {@link PageFrame}, so
 * a test drives the panel without a browser. No host API, no Node built-ins.
 */

import { assembleStandalonePage, type PageAssetName } from "../core/preview/standalonePage";
import { FRAME_CHANNEL, type FrameEnvelope } from "../core/protocol/framePage";
import { isPageToHostMessage, type PageToHostMessage } from "../core/protocol/pageToHost";
import type { AssetResolver } from "../host-api/assetResolver";
import { EventSource, type Disposable, type HostEvent } from "../host-api/events";
import type { Logger } from "../host-api/logger";
import type { PreviewPanel } from "../host-api/previewPanel";
import type { WebFiles } from "./webFiles";

/** The frame a page is shown in: what the panel needs of an `iframe`. */
export interface PageFrame {
  /** Loads a page, replacing the one shown. */
  load(html: string): void;
  /** Posts a message to the page; false when there is no page to hear it. */
  post(message: unknown): boolean;
  /** What the frame posts to the application (every message, unchecked). */
  onMessage(listener: (data: unknown) => void): Disposable;
  /** Removes the frame. */
  remove(): void;
}

function mountSandboxedFrame(container: HTMLElement): {
  frame: HTMLIFrameElement;
  post: PageFrame["post"];
  onMessage: PageFrame["onMessage"];
  remove: PageFrame["remove"];
} {
  const document = container.ownerDocument;
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-scripts");
  frame.setAttribute("title", "Markdown preview");
  frame.style.cssText = "border:0;width:100%;height:100%;display:block;";
  container.appendChild(frame);
  const listeners = new Set<(data: unknown) => void>();
  const view = document.defaultView;
  const listener = (event: MessageEvent): void => {
    if (event.source === null || event.source !== frame.contentWindow) return;
    for (const entry of [...listeners]) entry(event.data);
  };
  view?.addEventListener("message", listener);
  return {
    frame,
    // The page's origin is opaque (no `allow-same-origin`): `*` is the only target, and what is sent
    // is the document the page shows.
    post(message) {
      const target = frame.contentWindow;
      if (!target) return false;
      target.postMessage(message, "*");
      return true;
    },
    onMessage(entry) {
      listeners.add(entry);
      return { dispose: () => listeners.delete(entry) };
    },
    remove() {
      view?.removeEventListener("message", listener);
      listeners.clear();
      frame.remove();
    },
  };
}

// @implements_req SwRS-MDOKFSTUDIO-EMBED-024
/** Makes the sandboxed frame in `container`; only a message of its own window is heard. */
export function createIframeFrame(container: HTMLElement): PageFrame {
  const mounted = mountSandboxedFrame(container);
  return {
    load: (html) => { mounted.frame.srcdoc = html; },
    post: mounted.post,
    onMessage: mounted.onMessage,
    remove: mounted.remove,
  };
}

// @implements_req SwRS-MDOKFSTUDIO-EMBED-024
/**
 * Makes the sandboxed frame in `container`, loading each standalone page from the URL returned by
 * `publish` instead of `srcdoc` (for webviews whose navigation policy blocks `about:srcdoc`).
 */
export function createUrlIframeFrame(
  container: HTMLElement,
  publish: (html: string) => Promise<string>,
  onError?: (error: unknown) => void,
): PageFrame {
  const mounted = mountSandboxedFrame(container);
  let generation = 0;
  let removed = false;
  return {
    load(html) {
      const mine = ++generation;
      void publish(html).then((url) => {
        if (removed || mine !== generation) return;
        mounted.frame.src = url;
      }, (error: unknown) => {
        if (removed || mine !== generation) return;
        onError?.(error);
      });
    },
    post: mounted.post,
    onMessage: mounted.onMessage,
    remove() {
      removed = true;
      mounted.remove();
    },
  };
}

/** The origin the placeholders of image addresses carry: a name no one can resolve. */
const PLACEHOLDER_ORIGIN = "https://studio-embed.invalid";
const PLACEHOLDER = new RegExp(`${PLACEHOLDER_ORIGIN.replace(/[.]/gu, "\\.")}/a/([A-Za-z0-9%._~-]+)`, "gu");
const HAS_PLACEHOLDER = new RegExp(`${PLACEHOLDER_ORIGIN.replace(/[.]/gu, "\\.")}/a/`, "u");
const ASSET_PLACEHOLDER = /<script type="application\/x-studio-asset" data-studio-asset="([a-z-]+)" nonce="([^"]*)"/gu;
/** The saved page state the panel keeps at most (the page's own bound is lower). */
const MAX_STATE_LENGTH = 1_000_000;

/** The address a page holds for an image or media file of `internalPath`, until the panel resolves it. */
export function assetUrlOf(internalPath: string): string {
  const encoded = encodeURIComponent(internalPath).replace(/[!'()*]/gu, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
  return `${PLACEHOLDER_ORIGIN}/a/${encoded}`;
}

/** The address of an image the application has none for: it fails to load, once, quietly. */
function missingUrl(encoded: string): string {
  return `data:,#${encoded}`;
}

/** The messages of a page the host answers itself, with their guard. */
const WEB_ONLY_TYPES: ReadonlySet<string> = new Set([
  "previewNoticeAnswer",
  "previewConfirmAnswer",
  "previewPickerBrowse",
  "previewPickerChoice",
  "previewKeyDown",
  "previewAssetFailed",
]);

/** What the web host needs of its panel, besides the port. */
export interface WebPanel extends PreviewPanel {
  /** The web-only messages of the page, valid (notice and picker answers, keys). The failed images are answered by the panel. */
  readonly webMessages: HostEvent<PageToHostMessage>;
  /** The page's saved state, as the frame last reported it. */
  pageState(): unknown;
  /** Hands the panel a state to write into the next page it loads (the state of the page it replaces). */
  setPageState(state: unknown): void;
}

/** What a web panel is made of. */
export interface WebPanelOptions {
  frame: PageFrame;
  files: WebFiles;
  /** The text of an asset of the page; undefined when the build has none. */
  assets: (name: PageAssetName) => Promise<string | undefined>;
  logger?: Logger;
}

// @implements_req SwRS-MDOKFSTUDIO-EMBED-001
// @implements_req SwRS-MDOKFSTUDIO-EMBED-024
// @implements_req SwRS-MDOKFSTUDIO-EMBED-026
/** Creates the panel over `options.frame`. */
export function createWebPanel(options: WebPanelOptions): WebPanel {
  const { frame, files } = options;
  const received = new EventSource<unknown>();
  const web = new EventSource<PageToHostMessage>();
  const disposed = new EventSource<void>();
  const never = new EventSource<void>();
  /** The origins the policy of the page now loaded allows for images and media. */
  const origins = new Set<string>();
  /** The addresses the panel gave, each with the file it stands for. */
  const addresses = new Map<string, string>();
  const retried = new Set<string>();
  let html = "";
  let state: unknown;
  let generation = 0;
  let loaded = false;
  let closed = false;
  /** The messages that were waiting for a page to be loaded again with a wider policy. */
  let held: unknown[] = [];

  const originOf = (url: string): string | undefined => {
    if (!/^https?:/iu.test(url)) return undefined;
    try {
      return new URL(url).origin;
    } catch {
      return undefined;
    }
  };

  /** `text` with every placeholder of an image address replaced; the origins it brings are added to `found`. */
  const resolve = async (text: string, found: Set<string>): Promise<string> => {
    const encoded = new Set<string>();
    for (const match of text.matchAll(PLACEHOLDER)) encoded.add(match[1]!);
    if (encoded.size === 0) return text;
    const urls = new Map<string, string>();
    await Promise.all([...encoded].map(async (name) => {
      let path: string;
      try {
        path = decodeURIComponent(name);
      } catch {
        urls.set(name, missingUrl(name));
        return;
      }
      const url = await files.assetUrl(path);
      if (url === null) {
        urls.set(name, missingUrl(name));
        return;
      }
      urls.set(name, url);
      addresses.set(url, path);
      const origin = originOf(url);
      if (origin) found.add(origin);
    }));
    return text.replace(PLACEHOLDER, (_match, name: string) => urls.get(name) ?? missingUrl(name));
  };

  /** The policy of the page, widened to the allowed origins of images and media. */
  const withOrigins = (page: string): string => {
    if (origins.size === 0) return page;
    const sources = [...origins].join(" ");
    return page.replace(/\b(img-src|media-src) data:/gu, (_match, directive: string) => `${directive} data: ${sources}`);
  };

  const load = async (): Promise<void> => {
    const mine = ++generation;
    loaded = false;
    let page = html;
    try {
      const names = new Map<string, string>();
      for (const match of page.matchAll(ASSET_PLACEHOLDER)) names.set(match[1]!, match[2]!);
      const nonce = [...names.values()][0] ?? "";
      const texts = new Map<string, string>();
      await Promise.all([...names.keys()].map(async (name) => {
        try {
          const text = await options.assets(name as PageAssetName);
          if (text !== undefined) texts.set(name, text);
        } catch (error) {
          options.logger?.error(`The page asset ${name} could not be loaded.`, error);
        }
      }));
      page = await resolve(page, origins);
      if (mine !== generation || closed) return;
      page = assembleStandalonePage(withOrigins(page), nonce, (name) => texts.get(name), state);
    } catch (error) {
      options.logger?.error("The page could not be prepared.", error);
      return;
    }
    if (mine !== generation || closed) return;
    frame.load(page);
    loaded = true;
  };

  /** The longest address the panel gave that `src` starts with, and the file it stands for. */
  const givenAddressOf = (src: string): { base: string; path: string } | undefined => {
    let base: string | undefined;
    for (const known of addresses.keys()) {
      if (src.startsWith(known) && (base === undefined || known.length > base.length)) base = known;
    }
    const path = base === undefined ? undefined : addresses.get(base);
    return base === undefined || path === undefined ? undefined : { base, path };
  };

  /**
   * A picture comment names its picture by the address the page shows, which is the application's:
   * the session knows only the placeholder of the file, so the address is mapped back (suffix kept).
   * A copy; anything that is no picture target, or has no address the panel gave, is returned as is.
   */
  const withPlaceholderAddress = (payload: object, type: unknown): object => {
    if (type !== "previewCommentCreate" && type !== "previewCommentRetarget" && type !== "previewCommentBoxLocate") {
      return payload;
    }
    const target = (payload as { target?: unknown }).target;
    if (typeof target !== "object" || target === null) return payload;
    const { kind, src } = target as { kind?: unknown; src?: unknown };
    if (kind !== "image" || typeof src !== "string") return payload;
    const given = givenAddressOf(src);
    if (given === undefined) return payload;
    return { ...payload, target: { ...target, src: `${assetUrlOf(given.path)}${src.slice(given.base.length)}` } };
  };

  /** A failed image: asks the application for a new address, once per file. */
  const retry = async (message: Extract<PageToHostMessage, { type: "previewAssetFailed" }>): Promise<void> => {
    const given = givenAddressOf(message.src);
    const base = given?.base;
    const path = given?.path;
    // Once per file and per refresh generation: an address that fails again stays broken.
    const attempt = `${files.generation()}:${path}`;
    if (base === undefined || path === undefined || retried.has(attempt)) return;
    retried.add(attempt);
    const url = await files.assetUrl(path, true);
    if (url === null || closed) return;
    addresses.set(url, path);
    const origin = originOf(url);
    if (origin && !origins.has(origin)) {
      // The policy of the page loaded does not allow this origin: the page is loaded again with it.
      origins.add(origin);
      void load();
      return;
    }
    frame.post({
      type: "previewAssetUrl",
      documentId: message.documentId,
      revision: message.revision,
      requestId: message.requestId,
      src: message.src,
      url: `${url}${message.src.slice(base.length)}`,
    });
  };

  let tail: Promise<void> = Promise.resolve();
  const send = async (message: unknown): Promise<boolean> => {
    if (closed || !loaded) return false;
    let text = JSON.stringify(message);
    if (!HAS_PLACEHOLDER.test(text)) return frame.post(message);
    const found = new Set<string>();
    try {
      text = await resolve(text, found);
    } catch (error) {
      options.logger?.error("An image address could not be resolved.", error);
      return false;
    }
    if (closed) return false;
    const widened = [...found].filter((origin) => !origins.has(origin));
    if (widened.length > 0) {
      // The page loaded does not allow these origins: it is loaded again, and this message follows once it is ready.
      for (const origin of widened) origins.add(origin);
      held.push(message);
      void load();
      return false;
    }
    return frame.post(JSON.parse(text));
  };

  const onFrame = (data: unknown): void => {
    if (closed || typeof data !== "object" || data === null) return;
    const envelope = data as Partial<FrameEnvelope>;
    if (envelope.channel !== FRAME_CHANNEL) return;
    if (envelope.kind === "state") {
      try {
        const json = JSON.stringify(envelope.payload);
        if (json !== undefined && json.length <= MAX_STATE_LENGTH) state = envelope.payload;
      } catch {
        // A state that is no JSON is not kept.
      }
      return;
    }
    if (envelope.kind !== "message") return;
    const payload = envelope.payload;
    if (typeof payload !== "object" || payload === null) return;
    const type = (payload as { type?: unknown }).type;
    if (typeof type === "string" && WEB_ONLY_TYPES.has(type)) {
      if (!isPageToHostMessage(payload)) return;
      if (payload.type === "previewAssetFailed") void retry(payload);
      else web.fire(payload);
      return;
    }
    received.fire(withPlaceholderAddress(payload, type));
    if (type === "previewReady" && held.length > 0) {
      const waiting = held;
      held = [];
      for (const message of waiting) void panel.postMessage(message as object);
    }
  };
  const subscription = frame.onMessage(onFrame);

  const assets: AssetResolver = {
    cspSource: "",
    resourceUri: assetUrlOf,
    bundleUri: () => undefined,
    inlineBundles: true,
  };

  const panel: WebPanel = {
    get html() {
      return html;
    },
    set html(value: string) {
      if (closed || value === html) return;
      html = value;
      void load();
    },
    cspSource: "",
    assets,
    bundleRoot: undefined,
    setResourceRoots: () => undefined,
    title: "",
    visible: true,
    active: true,
    column: undefined,
    postMessage(message) {
      // One at a time, in the order given: a message that needs an address from the application must
      // not be overtaken by the one after it.
      const sent = tail.then(() => send(message));
      tail = sent.then(() => undefined, () => undefined);
      return sent;
    },
    reveal: () => undefined,
    dispose() {
      if (closed) return;
      closed = true;
      generation += 1;
      subscription.dispose();
      frame.remove();
      disposed.fire();
    },
    onDidReceiveMessage: received.event,
    onDidChangeViewState: never.event,
    onDidChangeLayout: never.event,
    onDidDispose: disposed.event,
    webMessages: web.event,
    pageState: () => state,
    setPageState(next) {
      state = next;
    },
  };
  return panel;
}
