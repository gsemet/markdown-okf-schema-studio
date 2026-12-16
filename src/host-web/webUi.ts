/**
 * The `HostUi` port of the web host: the host's notices, questions and file picker are shown inside
 * the page (`previewNotice`, `previewConfirm`, `previewPickerListing`) and answered by it, so the
 * Studio never opens a window of its own. The file picker lists the application's files, below the
 * project root only. Without a page (none shown yet, or gone) a notice is dropped, a question is
 * answered "no" and the picker is cancelled. No host API, no Node built-ins.
 */

import type { PageIdentity } from "../core/protocol/envelope";
import type { HostToPageMessage, PickerEntry } from "../core/protocol/hostToPage";
import type { PageToHostMessage } from "../core/protocol/pageToHost";
import type { HostEvent } from "../host-api/events";
import type { ConfirmOptions, HostUi, PickedFile, PickFileOptions } from "../host-api/hostUi";
import { appPathOf, internalPathOf, isAppPath, type WebFiles } from "./webFiles";

/** The entries one listing of the file picker carries at most (the page's own bound is higher). */
const MAX_LISTED_ENTRIES = 1000;
/** The results of one search of the file picker. */
const MAX_FOUND = 200;

/** The clipboard the web host reads and writes: `navigator.clipboard`, or what a test gives. */
export interface ClipboardLike {
  readText(): Promise<string>;
  writeText(text: string): Promise<void>;
}

/** What the UI of the web host needs from the page and from the application. */
export interface WebUiOptions {
  files: WebFiles;
  /** The identity of the page's document now; undefined while no page is up. */
  identity(): PageIdentity | undefined;
  /** Sends a message to the page. */
  post(message: HostToPageMessage): PromiseLike<boolean>;
  /** The answers of the page. */
  answers: HostEvent<PageToHostMessage>;
  /** The clipboard; the browser's by default. */
  clipboard?: ClipboardLike;
}

/** How a notice with actions ended: `delivered` is false when no page showed it, so nobody could answer. */
export interface NoticeOutcome {
  action: string | undefined;
  delivered: boolean;
}

/** The UI port and what the host does with it. */
export interface WebUi extends HostUi {
  /** A warning with one action, and whether the page showed it (a notice no page showed can be offered again). */
  warnWithAction(message: string, action: string): Promise<NoticeOutcome>;
  /** Settles everything still waiting for an answer (no notice answered, no question confirmed, no pick). */
  dispose(): void;
}

interface Picker {
  filter: (name: string) => boolean;
  resolve: (picked: PickedFile | undefined) => void;
}

/** A matcher of the extensions the picker's filters name (no filter: every file). */
function extensionFilter(filters: Record<string, string[]>): (name: string) => boolean {
  const extensions = Object.values(filters).flat().map((extension) => extension.replace(/^\./u, "").toLowerCase()).filter((extension) => extension !== "" && extension !== "*");
  if (extensions.length === 0) return () => true;
  return (name) => {
    const dot = name.lastIndexOf(".");
    return dot >= 0 && extensions.includes(name.slice(dot + 1).toLowerCase());
  };
}

/** The glob that finds the files whose name holds `query` (every glob character of it is a literal). */
function searchGlob(query: string): string {
  return `**/*${query.replace(/[\\*?[\]{}()!+@]/gu, "")}*`;
}

function browserClipboard(): ClipboardLike {
  const clipboard = (globalThis as { navigator?: { clipboard?: ClipboardLike } }).navigator?.clipboard;
  if (!clipboard) {
    const unavailable = (): Promise<never> => Promise.reject(new Error("The clipboard is not available."));
    return { readText: unavailable, writeText: unavailable };
  }
  return clipboard;
}

// @implements_req SwRS-MDOKFSTUDIO-EMBED-022
// @implements_req SwRS-MDOKFSTUDIO-EMBED-003
/** Creates the UI port of the web host. */
export function createWebUi(options: WebUiOptions): WebUi {
  const { files } = options;
  let counter = 0;
  const nextId = (kind: string): string => `${kind}${(counter += 1).toString(36)}`;
  const notices = new Map<string, (outcome: NoticeOutcome) => void>();
  const confirms = new Map<string, (confirmed: boolean) => void>();
  const pickers = new Map<string, Picker>();

  /** Posts a message to the page; false when no page is up or it was not delivered. */
  const send = async (build: (identity: PageIdentity) => HostToPageMessage): Promise<boolean> => {
    const identity = options.identity();
    if (!identity) return false;
    try {
      return await options.post(build(identity));
    } catch {
      return false;
    }
  };

  const listing = async (pickerId: string, folder: string, query?: string): Promise<void> => {
    const picker = pickers.get(pickerId);
    if (!picker) return;
    const base = { pickerId, folder, canSearch: files.canSearch, ...(query ? { query } : {}) };
    let message: Omit<Extract<HostToPageMessage, { type: "previewPickerListing" }>, keyof PageIdentity | "type">;
    try {
      if (!isAppPath(folder) || folder.endsWith(".comments.json")) throw new Error("This folder is not in the project.");
      let entries: PickerEntry[];
      let truncated = false;
      if (query && files.canSearch) {
        const found = (await files.search(searchGlob(query), MAX_FOUND)) ?? [];
        entries = found.filter((path) => picker.filter(path.slice(path.lastIndexOf("/") + 1)))
          .map((path) => ({ name: path.slice(path.lastIndexOf("/") + 1), path, kind: "file" as const }));
        truncated = found.length >= MAX_FOUND;
      } else {
        const listed = await files.entries(folder);
        entries = listed
          .filter((entry) => entry.type === "directory" || picker.filter(entry.name))
          .sort((left, right) => (left.type === right.type ? left.name.localeCompare(right.name) : left.type === "directory" ? -1 : 1))
          .map((entry) => ({
            name: entry.name,
            path: folder === "" ? entry.name : `${folder}/${entry.name}`,
            kind: entry.type === "directory" ? "folder" as const : "file" as const,
          }));
        if (entries.length > MAX_LISTED_ENTRIES) {
          entries = entries.slice(0, MAX_LISTED_ENTRIES);
          truncated = true;
        }
      }
      message = { ...base, entries, ...(truncated ? { truncated } : {}) };
    } catch (error) {
      message = { ...base, entries: [], error: error instanceof Error ? error.message : "The folder could not be listed." };
    }
    if (!pickers.has(pickerId)) return;
    const delivered = await send((identity) => ({ type: "previewPickerListing", ...identity, ...message }));
    if (!delivered) finishPicker(pickerId, undefined);
  };

  const finishPicker = (pickerId: string, picked: PickedFile | undefined): void => {
    const picker = pickers.get(pickerId);
    if (!picker) return;
    pickers.delete(pickerId);
    picker.resolve(picked);
  };

  const subscription = options.answers((message) => {
    switch (message.type) {
      case "previewNoticeAnswer": {
        const resolve = notices.get(message.noticeId);
        if (!resolve) return;
        notices.delete(message.noticeId);
        resolve({ action: message.action, delivered: true });
        return;
      }
      case "previewConfirmAnswer": {
        const resolve = confirms.get(message.confirmId);
        if (!resolve) return;
        confirms.delete(message.confirmId);
        resolve(message.confirmed);
        return;
      }
      case "previewPickerBrowse":
        void listing(message.pickerId, message.folder, message.query);
        return;
      case "previewPickerChoice": {
        const picker = pickers.get(message.pickerId);
        if (!picker) return;
        const path = message.path;
        // Only a file below the root can be chosen: anything else cancels the pick.
        if (path === undefined || !isAppPath(path) || path === "" || path.endsWith(".comments.json") || !picker.filter(path.slice(path.lastIndexOf("/") + 1))) {
          finishPicker(message.pickerId, undefined);
          return;
        }
        finishPicker(message.pickerId, { path: internalPathOf(path), local: true });
        return;
      }
      default:
        return;
    }
  });

  const notice = (severity: "information" | "warning" | "error", message: string, actions: readonly string[] = []): Promise<NoticeOutcome> => {
    const noticeId = nextId("n");
    const answered = new Promise<NoticeOutcome>((resolve) => {
      if (actions.length > 0) notices.set(noticeId, resolve);
      else resolve({ action: undefined, delivered: true });
    });
    void send((identity) => ({
      type: "previewNotice",
      ...identity,
      noticeId,
      severity,
      message,
      ...(actions.length > 0 ? { actions } : {}),
    })).then((delivered) => {
      if (!delivered) {
        const resolve = notices.get(noticeId);
        notices.delete(noticeId);
        resolve?.({ action: undefined, delivered: false });
      }
    });
    return answered;
  };
  const actionOf = async (shown: Promise<NoticeOutcome>): Promise<string | undefined> => (await shown).action;

  const ui: WebUi = {
    showInformation: (message) => actionOf(notice("information", message)),
    showWarning: (message, ...actions) => actionOf(notice("warning", message, actions)),
    showError: (message) => actionOf(notice("error", message)),
    warnWithAction: (message, action) => notice("warning", message, [action]),
    pickFile(pick: PickFileOptions) {
      const pickerId = nextId("p");
      const picked = new Promise<PickedFile | undefined>((resolve) => {
        pickers.set(pickerId, { filter: extensionFilter(pick.filters), resolve });
      });
      // The picker opens in the folder asked for when it is below the root, in the root otherwise.
      const start = appPathOf(pick.defaultDirectory) ?? "";
      void listing(pickerId, start);
      return picked;
    },
    // The application saves; there is no file to choose.
    pickSaveFile: () => Promise.resolve(undefined),
    confirm(question: ConfirmOptions) {
      const confirmId = nextId("c");
      const answered = new Promise<boolean>((resolve) => confirms.set(confirmId, resolve));
      const message = question.detail ? `${question.message}\n${question.detail}` : question.message;
      void send((identity) => ({ type: "previewConfirm", ...identity, confirmId, message, confirmLabel: question.confirmLabel })).then((delivered) => {
        if (!delivered) {
          const resolve = confirms.get(confirmId);
          confirms.delete(confirmId);
          resolve?.(false);
        }
      });
      return answered;
    },
    // The warnings are in the page: there is no problems view to show.
    showProblems: () => Promise.resolve(),
    setPreviewEditing: () => undefined,
    readClipboard: () => (options.clipboard ?? browserClipboard()).readText(),
    writeClipboard: (text) => (options.clipboard ?? browserClipboard()).writeText(text),
    dispose() {
      subscription.dispose();
      for (const resolve of [...notices.values()]) resolve({ action: undefined, delivered: true });
      notices.clear();
      for (const resolve of [...confirms.values()]) resolve(false);
      confirms.clear();
      for (const id of [...pickers.keys()]) finishPicker(id, undefined);
    },
  };
  return ui;
}
