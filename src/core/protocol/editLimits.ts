/**
 * Size caps of the edit messages the page posts, shared by the message validator
 * (`pageToHost.ts`) and by the page, which refuses to post an edit over a cap. Lengths are counted
 * in UTF-16 code units (`string.length`), as the validator counts them, not in bytes.
 */

/** The most characters of `editedText` or of `originalText` in a `previewEditSave` (1 MiB). */
export const MAX_EDIT_TEXT_LENGTH = 1024 * 1024;

/** The most characters of a frontmatter `fieldName`, and of an `afterField`. */
export const MAX_FIELD_NAME_LENGTH = 1024;

/** What an editor shows when an edit is over a cap and so is not saved from the preview. */
export const EDIT_TOO_BIG_MESSAGE = "This edit is too big to save from the preview. Shorten it, or edit the file in the text editor.";

/** True when a block edit is small enough to be posted. */
export function blockEditFitsMessage(originalText: string, editedText: string): boolean {
  return originalText.length <= MAX_EDIT_TEXT_LENGTH && editedText.length <= MAX_EDIT_TEXT_LENGTH;
}

/** True when every frontmatter field name of an edit is short enough to be posted. */
export function fieldNamesFitMessage(...names: ReadonlyArray<string | undefined>): boolean {
  return names.every((name) => name === undefined || name.length <= MAX_FIELD_NAME_LENGTH);
}
