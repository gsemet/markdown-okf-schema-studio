/**
 * What the tests of the web host share: an application's files that record every ask, a frame that
 * plays the page (it reports `previewReady` for the render it loads and records what the host posts),
 * a container that records the keys handed back, and `startStudio`, which creates the web Studio over
 * them. No browser: the panel, the session and the host are the real ones.
 */

import * as assert from "node:assert/strict";

import { RUNTIME_CONTEXT_ATTRIBUTE } from "../../src/core/protocol/bootContext";
import { FRAME_CHANNEL } from "../../src/core/protocol/framePage";
import type { Disposable } from "../../src/host-api/events";
import type { KeyValueStore } from "../../src/host-api/keyValueStore";
import type { OpenTarget, StudioFileEntry, StudioFiles, StudioOptions } from "../../src/host-web/types";
import type { PageFrame } from "../../src/host-web/webPanel";
import { createWebStudioParts, type WebStudioEnvironment, type WebStudioParts } from "../../src/host-web/webStudio";

/** How long the tests give the real asynchronous steps (the panel loads the page after a few ticks). */
export const settle = async (turns = 25): Promise<void> => {
  for (let index = 0; index < turns; index += 1) await new Promise<void>((resolve) => setImmediate(resolve));
};

/**
 * Gives the render queue of a session (it debounces 40 ms) a settling time, for a check that nothing
 * arrives. What is expected to arrive is waited for with `until`: a busy machine renders later.
 */
export const settleRender = async (): Promise<void> => {
  await new Promise<void>((resolve) => setTimeout(resolve, 250));
  await settle();
};

/** Waits until `condition` holds, then settles; fails with what the page of `frame` was sent. */
export async function until(frame: FakeFrame, condition: () => boolean, label: string): Promise<void> {
  const deadline = Date.now() + 30_000;
  while (!condition()) {
    if (Date.now() > deadline) {
      const sent = JSON.stringify(frame.posted.map((message) => [message.type, message.ok, message.reason]));
      assert.fail(`${label} did not arrive: the page had ${frame.loads.length} loads and was sent ${sent}`);
    }
    await new Promise<void>((resolve) => setTimeout(resolve, 5));
  }
  await settle();
}

/** What the application was asked, in order, per function. */
export interface AppCalls {
  read: string[];
  list: string[];
  url: string[];
  find: Array<{ pattern: string; limit: number }>;
}

export interface FakeApp {
  files: StudioFiles;
  calls: AppCalls;
  /** The text of the files (a key absent is not found). */
  texts: Map<string, string>;
  /** The folders, each with the names it lists. */
  folders: Map<string, StudioFileEntry[]>;
  /** The address `url()` answers by path; the function sees how many times that path was asked. */
  urls: Map<string, (asked: number) => string | null | Promise<string | null>>;
  /** Paths whose `read` rejects. */
  unreadable: Set<string>;
}

/** The application's files over maps; `find` is given only when asked for. */
export function fakeApp(initial: Record<string, string> = {}, options: { find?: (pattern: string, limit: number) => string[] } = {}): FakeApp {
  const calls: AppCalls = { read: [], list: [], url: [], find: [] };
  const texts = new Map(Object.entries(initial));
  const folders = new Map<string, StudioFileEntry[]>();
  const urls: FakeApp["urls"] = new Map();
  const unreadable = new Set<string>();
  const asked = new Map<string, number>();
  const files: StudioFiles = {
    read(path) {
      calls.read.push(path);
      if (unreadable.has(path)) return Promise.reject(new Error(`cannot read ${path}`));
      return Promise.resolve(texts.get(path) ?? null);
    },
    list(dir) {
      calls.list.push(dir);
      if (folders.has(dir)) return Promise.resolve(folders.get(dir)!);
      const names = new Map<string, StudioFileEntry["type"]>();
      for (const path of texts.keys()) {
        const prefix = dir === "" ? "" : `${dir}/`;
        if (!path.startsWith(prefix)) continue;
        const rest = path.slice(prefix.length);
        const slash = rest.indexOf("/");
        if (slash < 0) names.set(rest, "file");
        else names.set(rest.slice(0, slash), "directory");
      }
      return Promise.resolve([...names].map(([name, type]) => ({ name, type })));
    },
    url(path) {
      calls.url.push(path);
      const count = (asked.get(path) ?? 0) + 1;
      asked.set(path, count);
      const make = urls.get(path);
      return Promise.resolve(make ? make(count) : null);
    },
    ...(options.find ? {
      find(pattern: string, limit: number) {
        calls.find.push({ pattern, limit });
        return Promise.resolve(options.find!(pattern, limit));
      },
    } : {}),
  };
  return { files, calls, texts, folders, urls, unreadable };
}

/** The boot context of a page, parsed from its html. */
export function bootContextOf(html: string): Record<string, unknown> | undefined {
  const match = new RegExp(`<script[^>]*${RUNTIME_CONTEXT_ATTRIBUTE}[^>]*>([\\s\\S]*?)</script>`, "u").exec(html);
  return match ? JSON.parse(match[1]!) as Record<string, unknown> : undefined;
}

/** The frame of a test: it plays the page. */
export class FakeFrame implements PageFrame {
  readonly loads: string[] = [];
  readonly posted: Array<Record<string, any>> = [];
  readonly listeners = new Set<(data: unknown) => void>();
  removed = false;
  /** When true, a loaded page reports `previewReady` for its render at once. */
  autoReady = true;
  /** When false, `post` finds no page. */
  hasPage = true;
  /** When true, the page answers a save command and a flush request like the real one (nothing typed). */
  answersFlush = true;

  load(html: string): void {
    this.loads.push(html);
    if (this.autoReady) setImmediate(() => this.ready());
  }

  post(message: unknown): boolean {
    if (!this.hasPage) return false;
    const posted = message as Record<string, any>;
    this.posted.push(posted);
    if (this.answersFlush && posted.type === "previewSaveCommand") setImmediate(() => this.send("previewSaveRequest"));
    if (this.answersFlush && posted.type === "previewFlushEdit") setImmediate(() => this.send("previewEditFlushed", { flushId: posted.flushId }));
    return true;
  }

  onMessage(listener: (data: unknown) => void): Disposable {
    this.listeners.add(listener);
    return { dispose: () => this.listeners.delete(listener) };
  }

  remove(): void {
    this.removed = true;
    this.listeners.clear();
  }

  get html(): string {
    return this.loads[this.loads.length - 1] ?? "";
  }

  /** The identity of the render the page shown holds. */
  identity(): { documentId: string; revision: number; requestId: number } {
    const context = bootContextOf(this.html) as { documentId: string; revision: number; requestId: number };
    return { documentId: context.documentId, revision: context.revision, requestId: context.requestId };
  }

  /** What the page posts to the host: a message of its protocol, in the frame's envelope. */
  emit(payload: unknown): void {
    for (const listener of [...this.listeners]) listener({ channel: FRAME_CHANNEL, kind: "message", payload });
  }

  /** The page posts a message of the given type, with the identity of its render. */
  send(type: string, fields: Record<string, unknown> = {}): void {
    this.emit({ type, ...this.identity(), ...fields });
  }

  /** Raw data from the frame (anything, unwrapped), as another window would post it. */
  emitRaw(data: unknown): void {
    for (const listener of [...this.listeners]) listener(data);
  }

  emitState(state: unknown): void {
    for (const listener of [...this.listeners]) listener({ channel: FRAME_CHANNEL, kind: "state", payload: state });
  }

  ready(): void {
    // A status page (no render yet) has no boot context and reports nothing.
    if (!this.removed && bootContextOf(this.html)?.documentId !== undefined) this.send("previewReady", { blockEditOpen: false });
  }

  /** The posted messages of a type. */
  of(type: string): Array<Record<string, any>> {
    return this.posted.filter((message) => message.type === type);
  }
}

/** The keydown events the container received. */
export interface FakeKeyEvent {
  type: string;
  init: Record<string, unknown>;
}

class FakeKeyboardEvent {
  constructor(readonly type: string, readonly init: Record<string, unknown>) {}
}

/** A container that records the events dispatched on it; `KeyboardEvent` is faked for Node. */
export function fakeContainer(): { container: HTMLElement; events: FakeKeyEvent[] } {
  (globalThis as { KeyboardEvent?: unknown }).KeyboardEvent = FakeKeyboardEvent;
  const events: FakeKeyEvent[] = [];
  const container = {
    ownerDocument: undefined,
    dispatchEvent(event: FakeKeyEvent) {
      events.push({ type: event.type, init: event.init });
      return true;
    },
  };
  return { container: container as unknown as HTMLElement, events };
}

/** A preferences store in a map. */
export class MapPreferences implements KeyValueStore {
  readonly values = new Map<string, unknown>();
  get<T>(key: string): T | undefined {
    return this.values.get(key) as T | undefined;
  }
  keys(): readonly string[] {
    return [...this.values.keys()];
  }
  update(key: string, value: unknown): Promise<void> {
    if (value === undefined) this.values.delete(key);
    else this.values.set(key, value);
    return Promise.resolve();
  }
}

export interface StartedStudio extends WebStudioParts {
  frame: FakeFrame;
  app: FakeApp;
  /** The texts `onChange` was given. */
  changes: string[];
  /** The targets `onOpen` was given. */
  opened: OpenTarget[];
  /** The keydown events handed back to the container. */
  keys: FakeKeyEvent[];
  /** The text of the clipboard writes. */
  clipboard: { written: string[]; fail: boolean };
}

export interface StartOptions {
  text?: string;
  path?: string;
  mode?: StudioOptions["mode"];
  theme?: StudioOptions["theme"];
  userName?: string;
  hiddenComments?: StudioOptions["hiddenComments"];
  app?: FakeApp;
  /** The page assets: by default every asset is an empty script. */
  assets?: WebStudioEnvironment["assets"];
  /** The render workers of the realm; none by default (the build has no render worker script). */
  workers?: WebStudioEnvironment["workers"];
  /** What `onChange` does besides recording the text. */
  onChange?: (text: string) => void;
  logger?: WebStudioEnvironment["logger"];
}

/** Creates the web Studio over fakes and waits for the page to be ready. */
export async function startStudio(options: StartOptions = {}): Promise<StartedStudio> {
  const path = options.path ?? "doc.md";
  const text = options.text ?? "# Title\n\nHello.\n";
  const app = options.app ?? fakeApp({ [path]: text });
  const frame = new FakeFrame();
  const { container, events } = fakeContainer();
  const changes: string[] = [];
  const opened: OpenTarget[] = [];
  const clipboard = { written: [] as string[], fail: false };
  const parts = await createWebStudioParts(container, {
    path,
    text,
    ...(options.mode ? { mode: options.mode } : {}),
    theme: options.theme ?? "light",
    ...(options.userName ? { userName: options.userName } : {}),
    ...(options.hiddenComments ? { hiddenComments: options.hiddenComments } : {}),
    files: app.files,
    onChange: (next) => { changes.push(next); options.onChange?.(next); },
    onOpen: (target) => { opened.push(target); },
  }, {
    assets: options.assets ?? ((name) => Promise.resolve(name === "render-worker" ? undefined : `/* ${name} */`)),
    frame,
    ...(options.logger ? { logger: options.logger } : {}),
    ...(options.workers ? { workers: options.workers } : {}),
    preferences: new MapPreferences(),
    clipboard: {
      writeText: (value) => clipboard.fail ? Promise.reject(new Error("refused")) : Promise.resolve().then(() => { clipboard.written.push(value); }),
      readText: () => Promise.resolve(""),
    },
  });
  await settle();
  return { ...parts, frame, app, changes, opened, keys: events, clipboard };
}
