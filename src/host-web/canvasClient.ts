import { FRAME_CHANNEL } from "../core/protocol/framePage";
import { isPageToHostMessage } from "../core/protocol/pageToHost";
import type { HostDocument } from "../host-api/documentStore";
import type { Studio, StudioOptions } from "./types";
import { createUrlIframeFrame } from "./webPanel";
import { createWebStudioParts } from "./webStudio";

async function loadEmbedAsset(name: string): Promise<string | undefined> {
  const { default: assets } = await import("@studio/embed-page-assets");
  const load = Object.hasOwn(assets, name) ? assets[name] : undefined;
  return load ? (await load()).default : undefined;
}

interface State {
  path: string;
  text: string;
  version: string;
  resources: string;
  notifyComments: boolean;
  hasDraft: boolean;
  warning?: string;
  userName?: string;
}

const element = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const status = element("status");
const container = element("studio");
const notifications = element<HTMLInputElement>("notifications");
const draft = element<HTMLAnchorElement>("draft");
let studio: Studio;
let studioDocument: HostDocument;
let storeChange: { dispose(): void } | undefined;
let state: State;
let resources = "";
let offeredVersion = "";
let offeredText: string | undefined;
let blocked = false;
let ready = false;
let polling = false;
let pending = 0;
let writes = Promise.resolve();
let reloading = false;

async function request<T>(route: string, body?: object): Promise<T> {
  const response = await fetch(route, body === undefined ? {} : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const value: unknown = await response.json();
  if (!response.ok) throw new Error(value && typeof value === "object" && "error" in value ? String(value.error) : `Studio request failed (${response.status}).`);
  return value as T;
}

function show(message: string): void {
  status.textContent = message;
  status.hidden = message.length === 0;
  draft.hidden = !state?.hasDraft && !blocked;
  notifications.disabled = !ready;
  notifications.checked = state?.notifyComments ?? false;
}

function failure(error: unknown): void {
  blocked = true;
  show(`${error instanceof Error ? error.message : String(error)} Automatic saving is paused. Download your kept draft or reload the saved file.`);
}

// @implements_req SwRS-MDOKFSTUDIO-DELIV-044
function onChange(text: string): void {
  if (reloading) return;
  pending += 1;
  writes = writes.then(async () => {
    const next = blocked
      ? await request<State>("draft", { text })
      : await request<State>("save", { text, version: state.version });
    state = { ...state, ...next };
    if (!blocked) show(state.warning ?? "Saved.");
  }).catch(failure).finally(() => { pending -= 1; });
}

const darkMedia = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-color-scheme: dark)") : undefined;
const theme = (): "dark" | "light" => {
  const mode = document.documentElement.dataset.colorMode;
  if (mode === "dark" || mode === "light") return mode;
  return darkMedia?.matches ? "dark" : "light";
};

async function mount(): Promise<void> {
  let rendered = false;
  let timedOut = false;
  let frameHtmlLength = 0;
  let frameError: unknown;
  let wake = (): void => {};
  let abortMount = (error: unknown): void => { frameError = error; };
  let timer: number | undefined;
  const messages = new Set<string>();
  const onMessage = (event: MessageEvent<unknown>): void => {
    if (event.source !== container.querySelector("iframe")?.contentWindow) return;
    const value = event.data;
    if (!value || typeof value !== "object" || !("channel" in value) || value.channel !== FRAME_CHANNEL
      || !("kind" in value) || value.kind !== "message" || !("payload" in value) || !isPageToHostMessage(value.payload)) return;
    if (messages.size < 16) messages.add(value.payload.type);
    if (value.payload.type === "previewReady") { rendered = true; wake(); }
  };
  const report = async (phase: "starting" | "ready" | "failed", failure?: "preview-not-ready" | "initialization-failed"): Promise<void> => {
    const frame = container.querySelector("iframe");
    const box = frame?.getBoundingClientRect();
    await request("renderer", {
      phase, userAgent: navigator.userAgent.slice(0, 512), frameWidth: box?.width ?? 0, frameHeight: box?.height ?? 0,
      frameHtmlLength, messages: [...messages],
      ...(failure ? { failure } : {}),
    });
  };
  window.addEventListener("message", onMessage);
  status.textContent = "Opening the Studio preview...";
  status.hidden = false;
  try {
    await report("starting");
    const frame = createUrlIframeFrame(
      container,
      async (html) => {
        frameHtmlLength = html.length;
        const { url } = await request<{ url: string }>("frame", { html });
        return new URL(url, location.href).href;
      },
      (error) => abortMount(error),
    );
    const parts = await createWebStudioParts(container, {
      path: state.path, text: state.text, theme: theme(), mode: blocked ? "readonly" : "readwrite", userName: state.userName,
      onChange,
      onOpen: () => show("Ask Copilot to open the linked workspace Markdown file in another Studio canvas. External navigation is disabled."),
      files: {
        read: (file) => request<string | null>(`read?path=${encodeURIComponent(file)}`),
        list: (dir) => request<Awaited<ReturnType<StudioOptions["files"]["list"]>>>(`list?path=${encodeURIComponent(dir)}`),
        url: async (file) => new URL(`media?path=${encodeURIComponent(file)}`, location.href).href,
      },
    }, { assets: (name) => loadEmbedAsset(name), frame });
    studio = parts.studio;
    studioDocument = parts.internals.document;
    storeChange?.dispose();
    storeChange = parts.internals.store.onDidChange(() => {
      if (offeredText !== undefined && studioDocument.getText() === offeredText) {
        state = { ...state, version: offeredVersion, text: offeredText };
        offeredVersion = "";
        offeredText = undefined;
      }
    });
    if (frameError !== undefined) throw frameError;
    if (!rendered) {
      await new Promise<void>((resolve, reject) => {
        wake = resolve;
        abortMount = reject;
        timer = window.setTimeout(() => {
          timedOut = true;
          reject(new Error("Studio did not confirm rendered content. The preview frame may be blocked; rendering diagnostics are available through the canvas status action."));
        }, 15_000);
      });
    }
    abortMount = failure;
    resources = (await request<State>("state")).resources;
    state = { ...state, resources };
    await report("ready");
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    try { await report("failed", timedOut ? "preview-not-ready" : "initialization-failed"); }
    catch (reportError) { throw new Error(`${detail} Diagnostics could not be reported: ${reportError instanceof Error ? reportError.message : String(reportError)}`, { cause: error }); }
    throw error;
  } finally {
    window.clearTimeout(timer);
    window.removeEventListener("message", onMessage);
  }
}

async function reload(): Promise<void> {
  await studio.setMode("readonly");
  await writes;
  reloading = true;
  try {
    storeChange?.dispose();
    storeChange = undefined;
    await studio.dispose();
    state = { ...state, ...await request<State>("state") };
    offeredVersion = "";
    offeredText = undefined;
    blocked = false;
    await mount();
    show(state.warning ?? (state.hasDraft ? "Kept draft remains downloadable." : ""));
  } finally { reloading = false; }
}

// @implements_req SwRS-MDOKFSTUDIO-DELIV-043
async function start(): Promise<void> {
  element<HTMLButtonElement>("reload").onclick = () => { location.reload(); };
  state = await request<State>("state");
  const pathLabel = element("path");
  pathLabel.textContent = state.path;
  pathLabel.title = state.path;
  blocked = state.hasDraft;
  show("Opening Studio...");
  await mount();
  ready = true;
  show(state.hasDraft
    ? "A draft from an earlier canvas is kept. Download it before reloading or editing."
    : state.warning ?? "");
  notifications.onchange = () => {
    void request<State>("notifications", { enabled: notifications.checked }).then((next) => {
      state = { ...state, ...next };
      show(state.notifyComments ? "Saved annotations notify this conversation so Copilot can read the thread." : "Comment notifications are off.");
    }).catch(failure);
  };
  element<HTMLButtonElement>("reload").onclick = () => { void reload().catch(failure); };
  const syncTheme = (): void => { studio.setTheme(theme()); };
  new MutationObserver(syncTheme).observe(document.documentElement, { attributes: true, attributeFilter: ["data-color-mode"] });
  darkMedia?.addEventListener("change", syncTheme);
  setInterval(() => {
    if (polling || pending || blocked || reloading) return;
    polling = true;
    void (async () => {
      const next = await request<State>("state");
      if ((next.version !== state.version && next.version !== offeredVersion) || next.resources !== resources) {
        // A resource refresh also replaces the page; flush before either kind of refresh.
        await studio.setMode("readonly");
        await writes;
        if (blocked) return;
        const fresh = await request<State>("state");
        const documentChanged = fresh.version !== state.version;
        const resourcesChanged = fresh.resources !== resources;
        if (documentChanged) studio.setText(fresh.text);
        if (!documentChanged || studioDocument.getText() === fresh.text) {
          state = { ...state, ...fresh };
          offeredVersion = "";
          offeredText = undefined;
        } else {
          state = { ...state, notifyComments: fresh.notifyComments, hasDraft: fresh.hasDraft, warning: fresh.warning };
          offeredVersion = fresh.version;
          offeredText = fresh.text;
        }
        if (resourcesChanged) {
          studio.refresh();
          resources = fresh.resources;
        }
        await studio.setMode("readwrite");
      }
      if (next.warning) { state.warning = next.warning; show(next.warning); }
    })().catch(failure).finally(() => { polling = false; });
  }, 1000);
  window.addEventListener("beforeunload", (event) => {
    if (pending || blocked) { event.preventDefault(); event.returnValue = ""; }
  });
}

void start().catch((error: unknown) => {
  status.textContent = error instanceof Error ? error.message : String(error);
  status.hidden = false;
});
