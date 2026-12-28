/**
 * The public types of the embeddable Studio: what an application gives `createStudio` and what it
 * gets back. The doc comments are the API's contract (experimental, see `index.ts`). Pure types: no
 * DOM, no Node built-ins, nothing is loaded by importing them.
 */

import type { StudioMode } from "../core/protocol/studioMode";

export type { StudioMode } from "../core/protocol/studioMode";

/** The theme kind of the application around the Studio. */
export type StudioTheme = "light" | "dark";

/** One entry of a folder, as `StudioFiles.list` answers. */
export interface StudioFileEntry {
  /** The name of the entry, without any folder. */
  name: string;
  type: "file" | "directory";
}

/**
 * The application's files. Every path the Studio gives is POSIX and relative to the project root: no
 * leading `/`, no `.` or `..` segment, no backslash. The project root itself is the empty string. The
 * Studio never asks for a path outside the root, never asks for a `.comments.json` file and never
 * writes a file; it saves nothing, the application saves from `onChange`.
 */
export interface StudioFiles {
  /**
   * The text of a file; `null` when the file does not exist; a rejection when it exists and cannot
   * be read as text. Answers are cached by the Studio until `refresh()`.
   */
  read(path: string): Promise<string | null>;
  /** The entries of a folder (`""` is the project root). The Studio never walks the project with it. */
  list(dir: string): Promise<StudioFileEntry[]>;
  /**
   * The address of an image or a media file: a short-lived `http(s)` or `data:` URL used only by
   * `img`, `video` and `audio` elements and never fetched by the Studio; `null` when there is none.
   */
  url(path: string): Promise<string | null>;
  /**
   * Searches the project for files whose path matches the glob `pattern` (relative to the project
   * root), at most `limit` of them. Optional: without it the Studio searches only the folder of the
   * document, and the file picker has no search field.
   */
  find?(pattern: string, limit: number): Promise<string[]>;
}

/** Where a followed link goes: a file below the project root, or an address outside it. */
export type OpenTarget =
  | { file: string; line?: number }
  | { url: string };

/** What `createStudio` takes. */
export interface StudioOptions {
  /** The document's path: POSIX, relative to the project root. */
  path: string;
  /** The document's text. */
  text: string;
  /**
   * What the reader may change (default `"readwrite"`). `"readwrite"`: everything the Studio edits.
   * `"limited"`: the reading view with its write gestures (task list checkboxes, radio buttons,
   * comments stored in the Markdown), no edit mode. `"readonly"`: no write gesture at all.
   */
  mode?: StudioMode;
  /** The application's theme kind; the reader's own preview theme mode applies on top of it. */
  theme: StudioTheme;
  /** The author of a new comment; absent or empty, "Anonymous". */
  userName?: string;
  /**
   * HTML comments to hide, like the tool comments: no chip and no empty row for a comment whose text
   * starts with one of these prefixes (for example `markspec:`). A prefix is compared with the start
   * of the comment text, is case-sensitive and takes no wildcard. TODO chips and review threads are
   * not affected. Absent or empty: every ordinary comment has its chip. `setHiddenComments` changes
   * the list later.
   */
  hiddenComments?: readonly string[];
  files: StudioFiles;
  /**
   * The whole text, after every change the Studio made to the document (an edit, a checkbox, a
   * comment, an undo, a redo); never after `setText`. The application saves it.
   */
  onChange(text: string): void;
  /**
   * The reader followed a link: a file below the project root (`line` is 1-based, when the link
   * names one), or an address outside it. The Studio never navigates the frame or the window itself.
   */
  onOpen(target: OpenTarget): void;
}

/** A Studio instance. */
export interface Studio {
  /**
   * The document changed elsewhere. The same text as the current one: nothing happens. Otherwise
   * the text replaces the document and the undo history is cleared; when the change touches a block
   * being edited, the edit is kept and a notice offers to reload the new text.
   */
  setText(text: string): void;
  /** The application's theme kind changed. */
  setTheme(theme: StudioTheme): void;
  /**
   * Replaces the list of hidden comments (see `StudioOptions.hiddenComments`); an empty list shows
   * every comment again. The document is rendered again in place: the text, the undo history, the
   * mode and the theme stay, and `onChange` is not called. With a block being edited, the chips
   * follow when its editor closes. A value that is not a list of strings is ignored.
   */
  setHiddenComments(prefixes: readonly string[]): void;
  /**
   * Changes the mode. Leaving `"readwrite"` first writes the text typed in the open block (through
   * `onChange`); rejects, and keeps the mode, when that text could not be written in time.
   */
  setMode(mode: StudioMode): Promise<void>;
  /** Forgets what was read and renders again: images, schemas and linked files are read again. */
  refresh(): void;
  /**
   * Writes the text being typed (the last `onChange`), then removes the Studio. Rejects, and the
   * instance stays usable, when the text could not be written in time; call it again. A second
   * call while one runs returns the same promise; after it resolved, every method does nothing.
   */
  dispose(): Promise<void>;
}
