/**
 * The host's own messages, shown inside the page: notices (information, warning, error, with action
 * buttons), the modal question and the file picker. A host with a window of its own for them
 * (VS Code) never sends these messages; the web host has no other place. Everything is built with
 * `textContent`, never markup. Every control is a button or a text box, so the keyboard reaches it:
 * Tab moves inside a dialog, Escape cancels it, Enter on the search field searches.
 */

import type {
  PickerEntry,
  PreviewConfirmMessage,
  PreviewNoticeMessage,
  PreviewPickerListingMessage,
} from "../../core/protocol/hostToPage";
import type { PageRuntime } from "./pageRuntime";
import { undoKeyInField } from "../modules/fieldUndoKey";
import { isApplePlatform } from "../pageSettings";

/** The page's view of the host's messages. */
export interface HostDialogs {
  /** The notices shown now, by id. */
  openNotices(): readonly string[];
  /** The id of the confirmation or picker open now, if any. */
  openDialog(): string | undefined;
}

const NOTICES_ATTRIBUTE = "data-studio-notices";

// @implements_req SwRS-MDOKFSTUDIO-EMBED-022
/** Installs the notice, confirmation and picker of the host, and handles their messages. */
export function installHostDialogs(rt: PageRuntime): HostDialogs {
  const { document, context, host, hostMessages } = rt;
  const notices = new Map<string, HTMLElement>();
  let dialog: { id: string; backdrop: HTMLElement; cancel: () => void; previous: Element | null } | undefined;
  let region: HTMLElement | undefined;

  const send = (message: Record<string, unknown>): void => {
    host.postMessage({ ...message, documentId: context.documentId, revision: context.revision, requestId: context.requestId });
  };

  function button(label: string, onClick: () => void, primary = false): HTMLButtonElement {
    const control = document.createElement("button");
    control.setAttribute("type", "button");
    control.textContent = label;
    if (primary) control.setAttribute("data-studio-primary", "");
    control.addEventListener("click", onClick);
    return control;
  }

  // ---- notices ----------------------------------------------------------------------------

  function noticeRegion(): HTMLElement {
    if (region?.isConnected !== false && region) return region;
    region = document.createElement("div");
    region.setAttribute(NOTICES_ATTRIBUTE, "");
    document.body.appendChild(region);
    return region;
  }

  function closeNotice(id: string, action?: string): void {
    const element = notices.get(id);
    if (!element) return;
    notices.delete(id);
    element.remove();
    send({ type: "previewNoticeAnswer", noticeId: id, ...(action !== undefined ? { action } : {}) });
  }

  function showNotice(message: PreviewNoticeMessage): void {
    notices.get(message.noticeId)?.remove();
    const element = document.createElement("div");
    element.setAttribute("data-studio-notice", "");
    element.setAttribute("data-severity", message.severity);
    element.setAttribute("role", message.severity === "information" ? "status" : "alert");
    const text = document.createElement("span");
    text.setAttribute("data-studio-notice-text", "");
    text.textContent = message.message;
    element.appendChild(text);
    for (const label of message.actions ?? []) {
      element.appendChild(button(label, () => closeNotice(message.noticeId, label)));
    }
    const close = button("Close", () => closeNotice(message.noticeId));
    close.setAttribute("aria-label", "Close this message");
    close.textContent = "\u00d7";
    element.appendChild(close);
    element.addEventListener("keydown", (event) => {
      if ((event as KeyboardEvent).key === "Escape") closeNotice(message.noticeId);
    });
    notices.set(message.noticeId, element);
    noticeRegion().appendChild(element);
  }

  // ---- modal dialogs ------------------------------------------------------------------------

  // @implements_req SwRS-MDOKFSTUDIO-EMBED-022
  function closeDialog(): void {
    const open = dialog;
    dialog = undefined;
    if (!open) return;
    open.backdrop.remove();
    // The page stays where the reader left it, even with that element out of the window.
    (open.previous as HTMLElement | null)?.focus?.({ preventScroll: true });
  }

  /** Opens a modal dialog; a dialog already open is cancelled first. */
  function openModal(id: string, label: string, content: readonly HTMLElement[], cancel: () => void): HTMLElement {
    const previous = dialog;
    if (previous) {
      closeDialog();
      previous.cancel();
    }
    const backdrop = document.createElement("div");
    backdrop.setAttribute("data-studio-dialog-backdrop", "");
    const box = document.createElement("div");
    box.setAttribute("data-studio-dialog", "");
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-label", label);
    for (const part of content) box.appendChild(part);
    box.addEventListener("keydown", (event) => {
      const key = event as KeyboardEvent;
      if (key.key === "Escape") {
        key.preventDefault?.();
        key.stopPropagation?.();
        closeDialog();
        cancel();
        return;
      }
      if (key.key !== "Tab") return;
      // Focus stays inside the dialog.
      const focusable = [...box.querySelectorAll<HTMLElement>("button, input")].filter((item) => !item.hasAttribute("disabled"));
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (key.shiftKey && active === first) { key.preventDefault?.(); last?.focus(); }
      else if (!key.shiftKey && active === last) { key.preventDefault?.(); first?.focus(); }
    });
    backdrop.appendChild(box);
    document.body.appendChild(backdrop);
    dialog = { id, backdrop, cancel, previous: document.activeElement };
    return box;
  }

  function showConfirm(message: PreviewConfirmMessage): void {
    const answer = (confirmed: boolean): void => send({ type: "previewConfirmAnswer", confirmId: message.confirmId, confirmed });
    const question = document.createElement("p");
    question.textContent = message.message;
    const cancel = button("Cancel", () => { closeDialog(); answer(false); });
    const confirm = button(message.confirmLabel, () => { closeDialog(); answer(true); }, true);
    const buttons = document.createElement("div");
    buttons.setAttribute("data-studio-dialog-buttons", "");
    buttons.appendChild(cancel);
    buttons.appendChild(confirm);
    openModal(message.confirmId, "Confirmation", [question, buttons], () => answer(false));
    confirm.focus();
  }

  // ---- the file picker ----------------------------------------------------------------------

  function parentOf(folder: string): string {
    const cut = folder.lastIndexOf("/");
    return cut < 0 ? "" : folder.slice(0, cut);
  }

  function showPicker(message: PreviewPickerListingMessage): void {
    const { pickerId } = message;
    const choose = (path?: string): void => send({ type: "previewPickerChoice", pickerId, ...(path !== undefined ? { path } : {}) });
    const browse = (folder: string, query?: string): void =>
      send({ type: "previewPickerBrowse", pickerId, folder, ...(query ? { query } : {}) });
    const search = message.canSearch ? document.createElement("input") : undefined;
    let restore: Element | null | undefined;
    if (dialog?.id === pickerId) {
      // The same picker, browsed: its dialog is rebuilt around the new listing and gives the focus back to the same place.
      restore = dialog.previous;
      const previous = dialog.backdrop;
      dialog = undefined;
      previous.remove();
    }
    const title = document.createElement("p");
    title.setAttribute("data-studio-dialog-title", "");
    title.textContent = "Choose a file";
    const where = document.createElement("div");
    where.setAttribute("data-studio-picker-folder", "");
    where.textContent = message.query ? `Search: ${message.query}` : `/${message.folder}`;
    const parts: HTMLElement[] = [title, where];
    if (search) {
      search.setAttribute("type", "search");
      search.setAttribute("data-studio-picker-search", "");
      search.setAttribute("aria-label", "Search files");
      search.value = message.query ?? "";
      search.addEventListener("keydown", (event) => {
        if (undoKeyInField(event as KeyboardEvent, isApplePlatform(), document)) return;
        if ((event as KeyboardEvent).key === "Enter") { event.preventDefault?.(); browse(message.folder, search.value.trim()); }
      });
      parts.push(search);
    }
    if (message.error) {
      const error = document.createElement("div");
      error.setAttribute("data-studio-picker-error", "");
      error.setAttribute("role", "alert");
      error.textContent = message.error;
      parts.push(error);
    }
    const list = document.createElement("ul");
    list.setAttribute("data-studio-picker-entries", "");
    if (message.folder !== "" && !message.query) {
      const up = document.createElement("li");
      up.appendChild(button("..", () => browse(parentOf(message.folder))));
      list.appendChild(up);
    }
    const entryButton = (entry: PickerEntry): HTMLElement => {
      const item = document.createElement("li");
      const label = entry.kind === "folder" ? `${entry.name}/` : entry.name;
      const control = button(label, () => {
        if (entry.kind === "folder") { browse(entry.path); return; }
        closeDialog();
        choose(entry.path);
      });
      control.setAttribute("data-studio-picker-entry", entry.kind);
      item.appendChild(control);
      return item;
    };
    for (const entry of message.entries) list.appendChild(entryButton(entry));
    parts.push(list);
    if (message.truncated) {
      const note = document.createElement("div");
      note.setAttribute("data-studio-picker-truncated", "");
      note.textContent = "Only the first entries are shown. Search to narrow the list.";
      parts.push(note);
    }
    const buttons = document.createElement("div");
    buttons.setAttribute("data-studio-dialog-buttons", "");
    buttons.appendChild(button("Cancel", () => { closeDialog(); choose(); }));
    parts.push(buttons);
    const box = openModal(pickerId, "Choose a file", parts, () => choose());
    if (restore !== undefined && dialog) dialog.previous = restore;
    (search ?? box.querySelector<HTMLElement>("button"))?.focus();
  }

  hostMessages.on("previewNotice", showNotice);
  hostMessages.on("previewConfirm", showConfirm);
  hostMessages.on("previewPickerListing", showPicker);
  return { openNotices: () => [...notices.keys()], openDialog: () => dialog?.id };
}
