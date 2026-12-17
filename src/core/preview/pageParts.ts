/**
 * The host's record of a preview page, kept in parts (CR-632): the shell before the content, the
 * properties table, the chunks, the blank runs and the shell after the content. The page text, which
 * only a load of the page, a full patch or an export reads, is put together by {@link pageText} the
 * first time something asks for it and remembered on the record.
 *
 * A record is a plain object that the session copies with a spread, so the text is a field and not a
 * lazy getter (a spread would evaluate the getter). The text and the description it came with are
 * memos of the parts: every function here that changes the parts drops them. A record without parts
 * (a status page, a page the JAR engine injected diagrams into) holds its text.
 * Pure module: no host API, no DOM.
 */

// @implements_req SwRS-MDOKFSTUDIO-WORK-015

import { extractMainContent, reuseNonce, reusePageNonce, shellKey } from "./contentPatch";
import { describedContent, type DescribedPage, type PageDescription, trueDescription } from "./pageDescription";
import { countWholePageBuilt } from "./pageParseCounter";
import { setPageStatus, setPreviewStatus, type PreviewStatus, type PreviewStatusDiagnostic } from "./previewStatus";

export interface PageParts {
  /** The page text before the content: the shell up to and with the container's opening tag. */
  readonly before: string;
  /** The properties table, the first child of the content ("" when there is none). */
  readonly table: string;
  /** The content after the table: one text, or the sanitized chunks, which the page joins by a newline. */
  readonly body: string | readonly string[];
  /** What follows the body inside the container: the blank runs ("" when there are none). */
  readonly tail: string;
  /** The page text after the content: from the container's closing tag. */
  readonly after: string;
  /** The key of the shell (see `PageDescription.key`). */
  readonly key: string;
}

/** What the functions below read and write of a record of a page. */
export interface PartedPage {
  /** The page text: a text record's own, or the memo of {@link pageText} on a record with parts. */
  html?: string;
  /** The description of `html` (the memo, on a record with parts). */
  description?: PageDescription;
  parts?: PageParts;
}

function bodyText(parts: PageParts): string {
  return typeof parts.body === "string" ? parts.body : parts.body.join("\n");
}

/** The page text put together from `parts`, and the description that is true of it. */
function putTogether(parts: PageParts): { html: string; description: PageDescription } {
  countWholePageBuilt();
  const content = `${parts.table}${bodyText(parts)}${parts.tail}`;
  const html = `${parts.before}${content}${parts.after}`;
  return {
    html,
    description: {
      html,
      contentStart: parts.before.length,
      contentEnd: parts.before.length + content.length,
      key: parts.key,
    },
  };
}

/** The text of the page the record describes: put together from its parts the first time, then remembered. */
export function pageText(record: PartedPage): string {
  if (record.parts !== undefined && record.html === undefined) {
    const built = putTogether(record.parts);
    record.html = built.html;
    record.description = built.description;
  }
  return record.html ?? "";
}

/** The record as a page text with its description, for the planner of a full patch. */
export function describedPageOf(record: PartedPage): DescribedPage {
  const html = pageText(record);
  return { html, description: record.description };
}

/**
 * The inner HTML of the content container of a record, without putting the page together when the
 * record keeps parts. Undefined when a record that holds its text has no content container.
 */
export function contentOf(record: PartedPage): string | undefined {
  const parts = record.parts;
  if (parts !== undefined) return `${parts.table}${bodyText(parts)}${parts.tail}`;
  if (record.html === undefined) return undefined;
  const description = trueDescription(record.html, record.description);
  return description === undefined ? extractMainContent(record.html)?.inner : describedContent(description);
}

/** The key of the shell a record carries: its parts' key, or its true description's. */
function carriedShellKey(record: PartedPage): string | undefined {
  if (record.parts !== undefined) return record.parts.key;
  return record.html === undefined ? undefined : trueDescription(record.html, record.description)?.key;
}

/**
 * Whether the shells of two records differ. Records that carry a key are compared by key. Without
 * one on each side (the JAR engine injected diagrams into the page, or an edit dropped the
 * description) the pages are analyzed, as the full plan does. A record with no page text and no key
 * says nothing about its shell: it does not differ.
 */
export function shellsDiffer(previous: PartedPage, next: PartedPage): boolean {
  const previousKey = carriedShellKey(previous);
  const nextKey = carriedShellKey(next);
  if (previousKey !== undefined && nextKey !== undefined) return previousKey !== nextKey;
  if (previous.parts === undefined && previous.html === undefined) return false;
  if (next.parts === undefined && next.html === undefined) return false;
  return shellKey(pageText(previous)) !== shellKey(pageText(next));
}

/** `record` with other parts: the text and the description it carried are dropped. */
function withParts<T extends PartedPage>(record: T, parts: PageParts): T {
  return { ...record, parts, html: undefined, description: undefined };
}

/** `record` as the page text `page` says (a page the host edited as text): its parts are dropped. */
export function withPageText<T extends PartedPage>(record: T, page: DescribedPage): T {
  return { ...record, parts: undefined, html: page.html, description: page.description };
}

/**
 * {@link setPageStatus} on a record: the status region is the first thing after the body's opening
 * tag, so a record with parts edits its `before` part only and builds no page text.
 */
export function withPageStatus<T extends PartedPage>(
  record: T,
  status: PreviewStatus,
  message: string | undefined,
  diagnostics: readonly PreviewStatusDiagnostic[],
): T {
  const parts = record.parts;
  if (parts === undefined || !/<body(?:\s[^>]*)?>/iu.test(parts.before)) {
    return withPageText(record, setPageStatus(describedPageOf(record), status, message, diagnostics));
  }
  return withParts(record, { ...parts, before: setPreviewStatus(parts.before, status, message, diagnostics) });
}

/**
 * {@link reusePageNonce} on a record: only the shell before and after the content carries nonces
 * (the content of a page that is patched holds none), so a record with parts changes those two parts
 * and builds no text.
 */
export function withReusedNonce<T extends PartedPage>(record: T, nonce: string, loadedNonce: string): T {
  const parts = record.parts;
  if (parts === undefined) {
    return record.html === undefined
      ? record
      : withPageText(record, reusePageNonce({ html: record.html, description: record.description }, nonce, loadedNonce));
  }
  return withParts(record, {
    ...parts,
    before: reuseNonce(parts.before, nonce, loadedNonce),
    after: reuseNonce(parts.after, nonce, loadedNonce),
  });
}

/**
 * The record with `markup` as its properties table, found where the parts keep it (the first child
 * of the content), with no parse. Undefined for a record without parts.
 */
export function withPropertiesTable<T extends PartedPage>(record: T, markup: string): T | undefined {
  const parts = record.parts;
  return parts === undefined ? undefined : withParts(record, { ...parts, table: markup });
}
