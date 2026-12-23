/**
 * The plain reason of a comment action that failed on an error: no message shown to the reader
 * holds a raw error or a path. The code that reads or writes the comments file marks its errors, so
 * that the file of an error is never guessed from its text.
 *
 * Pure module: no DOM and no host API.
 */

import { READ_ONLY_FILE } from "../edits/readOnlyReasons";

/** An error of a read or a write of the comments file. */
export class CommentsFileError extends Error {
  public constructor(public readonly error: unknown) {
    super("The comments file could not be read or written.");
    this.name = "CommentsFileError";
  }
}

/** Runs a read or a write of the comments file, marking its error. */
export async function inCommentsFile<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    throw new CommentsFileError(error);
  }
}

const DENIED = new Set(["EACCES", "EPERM", "EROFS", "NoPermissions"]);
const BUSY = new Set(["EBUSY", "Unavailable"]);

/** Whether `error` says that a file is there and may not be read: denied, or in use. */
export function isUnreadableFile(error: unknown): boolean {
  const code = (error as { code?: unknown } | null | undefined)?.code;
  return typeof code === "string" && (DENIED.has(code) || BUSY.has(code));
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-048
/** The reason, without a final period, that the reader is told for `error`. */
export function commentFailureReason(error: unknown): string {
  const fromCommentsFile = error instanceof CommentsFileError;
  const raw = error instanceof CommentsFileError ? error.error : error;
  // A reason that is already plain stays word for word.
  if (raw instanceof Error && raw.message === READ_ONLY_FILE) return READ_ONLY_FILE;
  const code = (raw as { code?: unknown } | null | undefined)?.code;
  if (typeof code === "string") {
    if (code === "ENOSPC") return "the disk is full";
    if (DENIED.has(code)) return fromCommentsFile ? "the comments file is read-only" : "a file could not be read";
    if (BUSY.has(code)) {
      return fromCommentsFile ? "the comments file is in use by another program" : "a file could not be read";
    }
  }
  return "an unexpected error occurred";
}
