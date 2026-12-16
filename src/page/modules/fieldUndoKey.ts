import { editCommandOfKey, type EditCommandKeyEvent } from "./editCommandKey";

/** The parts of a keydown event the field undo key reads and acts on. */
export interface FieldUndoKeyEvent extends EditCommandKeyEvent {
  keyCode?: number;
  target?: unknown;
  preventDefault?: () => void;
  stopPropagation?: () => void;
}

/** The part of a document the field undo key needs. */
export interface UndoDocument {
  execCommand?: (command: string, showUi?: boolean, value?: string) => boolean;
}

// @implements_req SwRS-MDOKFSTUDIO-FM-028
/**
 * The undo and redo keys of a typed-text field that no VS Code binding serves (a front matter field,
 * a comment box, the find bar, a rename or search input). Any Cmd/Ctrl+Z or +Y chord is stopped at
 * the field, so it never reaches the document. The default undo and redo keys (see
 * `editCommandOfKey`) are also cancelled and applied to the focused field with one
 * `document.execCommand`: on macOS the browser does not undo on Cmd+Z by itself, and the key would
 * go to VS Code's own undo of the document. Other chords (Cmd+Y on macOS) and a key pressed during an
 * IME composition run no command. Returns true when the key was taken.
 */
export function undoKeyInField(event: FieldUndoKeyEvent, mac: boolean, doc: UndoDocument): boolean {
  const mod = event.metaKey || event.ctrlKey;
  const code = event.keyCode;
  const letter = typeof event.key === "string" ? event.key.toLowerCase() : "";
  if (!mod || event.altKey || !(code === 90 || code === 89 || letter === "z" || letter === "y")) return false;
  event.stopPropagation?.();
  const command = editCommandOfKey(event, mac);
  if (command !== "undo" && command !== "redo") return true;
  if (holdsNoTypedText(event.target)) return true;
  event.preventDefault?.();
  try {
    doc.execCommand?.(command);
  } catch {
    // No native undo here: the key still stays in the field.
  }
  return true;
}

/** A select or a checkbox has no typed text to undo: the key is stopped, and runs no command. */
function holdsNoTypedText(target: unknown): boolean {
  const control = target as { tagName?: string; type?: string } | null | undefined;
  const tag = String(control?.tagName ?? "").toUpperCase();
  return tag === "SELECT" || (tag === "INPUT" && ["checkbox", "radio", "button"].includes(String(control?.type)));
}
