/**
 * Decides whether a finished render can replace only the content of the loaded preview page, and
 * extracts that content (T34).
 *
 * The preview document has a "shell" (head, toolbar, status region, scripts, stylesheets) and one
 * content container, `<main id="sphinx-myst-preview-content">`. Two renders of the same kind of
 * document have the same shell; only the container's inner HTML differs. The host patches the
 * loaded page in place when, and only when, the shell is unchanged. Everything else keeps today's
 * full document assignment.
 *
 * The host's sanitized render is the only source of the inner HTML. The patch refuses content that
 * carries a `nonce` attribute or a `<script`: a nonce is valid for the document that was loaded
 * with it, so such content would not work in a patched page (P-S1).
 */

import { parse, serialize, type DefaultTreeAdapterTypes } from "parse5";

import { MAX_PAGE_TEXT_LENGTH } from "../protocol/hostToPage";
import { ALIGNED_FLOAT_ATTRIBUTE } from "./alignedFloat";
import { countFullPlan, countPageParse, fullPlanCount, parsedPageCount, wholePageBuiltCount } from "./pageParseCounter";
import {
  type DescribedPage,
  describedContent,
  normalizeNonces,
  type PageDescription,
  trueDescription,
} from "./pageDescription";
import { STANDALONE_THEME_ATTRIBUTE, STANDALONE_THEME_BODY_CLASSES } from "./standaloneTheme";

import {
  PREVIEW_STARTUP_SETTING_KEYS,
  type PreviewStartupSettings,
} from "../configuration/previewConfiguration";

type TreeNode = DefaultTreeAdapterTypes.Node;
type TreeElement = DefaultTreeAdapterTypes.Element;
type TreeChildNode = DefaultTreeAdapterTypes.ChildNode;

const CONTENT_ID = "sphinx-myst-preview-content";

/** Upper bound for the content one patch message may carry (the runtime enforces the same). */
export const MAX_PATCH_CONTENT_LENGTH = MAX_PAGE_TEXT_LENGTH;

export interface MainContent {
  /** Offset of the first character after the opening tag of the content container. */
  start: number;
  /** Offset of the closing tag of the content container. */
  end: number;
  inner: string;
}

interface PageAnalysis {
  content: MainContent | undefined;
  key: string;
}

function hasAttribute(element: TreeElement, name: string): boolean {
  return element.attrs.some((attribute) => attribute.name === name);
}

function isContentContainer(node: TreeNode): node is TreeElement {
  return "tagName" in node
    && node.tagName === "main"
    && node.attrs.some((attribute) => attribute.name === "id" && attribute.value === CONTENT_ID);
}

function isStatusRegion(node: TreeNode): boolean {
  return "tagName" in node && node.tagName === "aside" && hasAttribute(node, "data-sphinx-preview-status");
}

/** The runtime script, inline or as a file, and the JSON element with the context it reads. */
function isRuntimeScript(node: TreeNode): node is TreeElement {
  return "tagName" in node && node.tagName === "script"
    && (hasAttribute(node, "data-sphinx-preview-scroll-sync") || hasAttribute(node, "data-sphinx-preview-runtime-context"));
}

/** The element that holds the token sets of a standalone page's theme. */
function isStandaloneTheme(node: TreeNode): boolean {
  return "tagName" in node && node.tagName === "style" && hasAttribute(node, STANDALONE_THEME_ATTRIBUTE);
}

/**
 * The attributes of `body` without the class of a standalone page's theme: the page switches it when
 * the host's theme changes (`themeChanged`), so it is not part of the shell.
 */
function withoutThemeClass(attrs: TreeElement["attrs"]): TreeElement["attrs"] {
  return attrs.flatMap((attribute) => {
    if (attribute.name !== "class") return [attribute];
    const kept = attribute.value.split(/\s+/u).filter((name) => name !== "" && !STANDALONE_THEME_BODY_CLASSES.includes(name));
    return kept.length === 0 ? [] : [{ ...attribute, value: kept.join(" ") }];
  });
}

export { fullPlanCount, parsedPageCount, wholePageBuiltCount };

function analyze(html: string): PageAnalysis {
  countPageParse();
  const document = parse(html, { sourceCodeLocationInfo: true });
  let content: MainContent | undefined;
  let contentSeen = false;
  const visit = (parent: { childNodes: TreeChildNode[] }): void => {
    parent.childNodes = parent.childNodes.filter((child) => !isStatusRegion(child));
    for (const child of parent.childNodes) {
      if (!("tagName" in child)) {
        continue;
      }
      if (!contentSeen && isContentContainer(child)) {
        contentSeen = true;
        const location = child.sourceCodeLocation;
        const start = location?.startTag?.endOffset;
        const end = location?.endTag?.startOffset;
        if (start !== undefined && end !== undefined && end >= start) {
          content = { start, end, inner: html.slice(start, end) };
        }
        // The content is what a patch replaces, so it is not part of the shell; nor is what the
        // container says of that content (the page sets it again after a patch).
        child.childNodes = [];
        child.attrs = child.attrs.filter((attribute) => attribute.name !== ALIGNED_FLOAT_ATTRIBUTE);
        continue;
      }
      if (isStandaloneTheme(child)) {
        // The token sets are written for the theme of the render; the page follows the theme itself.
        child.childNodes = [];
        continue;
      }
      if (child.tagName === "body") child.attrs = withoutThemeClass(child.attrs);
      if (isRuntimeScript(child)) {
        // The runtime context embeds the identifiers of its render; the patch updates them itself.
        child.childNodes = [];
        continue;
      }
      visit(child);
    }
  };
  visit(document);
  const key = normalizeNonces(serialize(document));
  return { content, key };
}

/** What the planner needs of a page it has already analyzed: the shell key, and whether it has content. */
interface PageShell {
  hasContent: boolean;
  key: string;
}

/**
 * The shells of the last pages analyzed, by the page text with its nonces normalized. The page
 * the host loaded was the new page of the previous plan, with its nonce swapped for the loaded one
 * (`reuseNonce`), so the next plan finds it here and parses only the new page (P-03).
 */
const MAX_REMEMBERED_SHELLS = 3;
const rememberedShells = new Map<string, PageShell>();

/** A 64-bit digest (two independent 32-bit mixes) plus the length: the memory keeps no page text. */
function digest(normalizedHtml: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < normalizedHtml.length; i += 1) {
    const code = normalizedHtml.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${normalizedHtml.length}:${(h1 >>> 0).toString(16)}${(h2 >>> 0).toString(16)}`;
}

function rememberShell(normalizedHtml: string, analysis: PageAnalysis): void {
  const id = digest(normalizedHtml);
  rememberedShells.delete(id);
  rememberedShells.set(id, { hasContent: analysis.content !== undefined, key: analysis.key });
  while (rememberedShells.size > MAX_REMEMBERED_SHELLS) {
    const oldest = rememberedShells.keys().next();
    if (oldest.done) break;
    rememberedShells.delete(oldest.value);
  }
}

/** The shell of `html`: from the memory when the page (up to its nonces) was analyzed before. */
function shellOf(html: string): PageShell {
  const normalized = normalizeNonces(html);
  const remembered = rememberedShells.get(digest(normalized));
  if (remembered) {
    return remembered;
  }
  const analysis = analyze(html);
  rememberShell(normalized, analysis);
  return { hasContent: analysis.content !== undefined, key: analysis.key };
}

/** The inner HTML of the content container, or undefined when the page has none. */
export function extractMainContent(html: string): MainContent | undefined {
  return analyze(html).content;
}

// @implements_req SwRS-MDOKFSTUDIO-WORK-016
// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-032
// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-034
/**
 * The page without its content, its status region and the identifiers embedded in the runtime
 * script and in the nonces. Equal keys mean that the loaded page already has the right shell.
 * Undefined when the page has no content container (a status page).
 */
export function shellKey(html: string): string | undefined {
  const shell = shellOf(html);
  return shell.hasContent ? shell.key : undefined;
}

function contentIsPatchable(inner: string): boolean {
  return inner.length <= MAX_PATCH_CONTENT_LENGTH
    && !/nonce\s*=/iu.test(inner)
    && !/<script/iu.test(inner);
}

// @implements_req SwRS-MDOKFSTUDIO-WORK-015
/**
 * The new content when the loaded page (`previous`) can be updated in place to `next`: the shells
 * are equal and the content carries no nonce and no script. Undefined otherwise.
 *
 * A page the builder described (and whose record still has its description, see `pageDescription.ts`)
 * is planned without a parse: the content is the described slice and the shells are compared by key.
 * A page given as text, or a pair with one text, is analyzed (one parse each, the loaded page from the
 * memory when it was analyzed before).
 */
export function planContentPatch(
  previous: string | PageDescription,
  next: string | PageDescription,
): { contentHtml: string } | undefined {
  countFullPlan();
  if (typeof previous !== "string" && typeof next !== "string") {
    if (previous.key !== next.key) return undefined;
    const inner = describedContent(next);
    return contentIsPatchable(inner) ? { contentHtml: inner } : undefined;
  }
  const previousHtml = typeof previous === "string" ? previous : previous.html;
  const nextHtml = typeof next === "string" ? next : next.html;
  const previousShell = shellOf(previousHtml);
  const analysis = analyze(nextHtml);
  rememberShell(normalizeNonces(nextHtml), analysis);
  if (!previousShell.hasContent || !analysis.content || previousShell.key !== analysis.key) {
    return undefined;
  }
  return contentIsPatchable(analysis.content.inner) ? { contentHtml: analysis.content.inner } : undefined;
}

export function canPatch(previousHtml: string, nextHtml: string): boolean {
  return planContentPatch(previousHtml, nextHtml) !== undefined;
}

/** Limits of the status fields of a patch message; the webview runtime enforces the same ones. */
export const MAX_PATCH_DIAGNOSTICS = 500;
const MAX_PATCH_DIAGNOSTIC_TEXT = 20_000;
const MAX_PATCH_DIAGNOSTIC_SEVERITY = 50;

/** True when the runtime would accept these status lines (otherwise it ignores the whole patch). */
export function diagnosticsFitPatch(diagnostics: readonly { severity: string; text: string }[]): boolean {
  return diagnostics.length <= MAX_PATCH_DIAGNOSTICS
    && diagnostics.every((diagnostic) => diagnostic.text.length <= MAX_PATCH_DIAGNOSTIC_TEXT
      && diagnostic.severity.length <= MAX_PATCH_DIAGNOSTIC_SEVERITY);
}

/**
 * The part of the runtime context that the loaded page reads once, at startup, and that only a new
 * document can change: which document it shows and the interaction settings. A patch keeps the
 * running page, so it is allowed only when the new render has the same key. The theme, the pairing
 * with a text editor, the theme mode and the edit mode are not in the key: the page follows them
 * with messages or owns them. The settings are the preview settings the settings registry marks as
 * read at startup (`PREVIEW_STARTUP_SETTING_KEYS`).
 */
export type RuntimeContextSettings = {
  documentId: string;
  activeSourceFile: string;
} & Partial<PreviewStartupSettings>;

// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-044
/** The key of {@link RuntimeContextSettings}: the document, then the startup settings in table order. */
export function runtimeContextKey(context: RuntimeContextSettings): string {
  return JSON.stringify([
    context.documentId,
    context.activeSourceFile,
    ...PREVIEW_STARTUP_SETTING_KEYS.map((key) => context[key] ?? null),
  ]);
}

/**
 * A page that was patched in place exists only in the webview: VS Code keeps the html of the last
 * assignment. If the webview is created again (for example when the editor moves to another
 * window), it loads that older html and reports ready with the identifiers of the assignment, not
 * with those of the current stage. The host recognizes the report and loads the current html.
 */
export function reportsReloadedDocument(
  report: { documentId: string; requestId: number },
  state: { documentId?: string; stageRequestId?: number; assignedRequestId?: number; reportedReady: boolean },
): boolean {
  return state.reportedReady
    && state.assignedRequestId !== undefined
    && state.stageRequestId !== undefined
    && report.documentId === state.documentId
    && report.requestId === state.assignedRequestId
    && report.requestId !== state.stageRequestId;
}

// @implements_req SwRS-MDOKFSTUDIO-TRUST-007
/**
 * `html` with the nonce of its render replaced by the nonce of the page that is loaded. A patch
 * does not change the loaded page's nonce, and the host's record of the page must match the page.
 * Nonces are random and long, so a plain replacement cannot touch anything else.
 */
export function reuseNonce(html: string, nonce: string, loadedNonce: string): string {
  return nonce === "" || loadedNonce === "" ? html : html.replaceAll(nonce, () => loadedNonce);
}

/**
 * {@link reuseNonce} on a record of a page, keeping its description true: the nonces are replaced
 * apart from the content (the content of a page that can be patched holds none), so the offsets move
 * by the change of the text before the content and the key, which ignores nonces, stays.
 */
export function reusePageNonce(page: DescribedPage, nonce: string, loadedNonce: string): DescribedPage {
  const description = trueDescription(page.html, page.description);
  if (description === undefined) {
    return { html: reuseNonce(page.html, nonce, loadedNonce) };
  }
  // Content of a patchable page carries no nonce: rewrite only the small shell prefix and suffix
  // instead of scanning the entire multi-megabyte HTML body.
  const before = reuseNonce(page.html.slice(0, description.contentStart), nonce, loadedNonce);
  const content = page.html.slice(description.contentStart, description.contentEnd);
  const after = reuseNonce(page.html.slice(description.contentEnd), nonce, loadedNonce);
  const html = `${before}${content}${after}`;
  const start = before.length;
  const end = start + content.length;
  return { html, description: { html, contentStart: start, contentEnd: end, key: description.key } };
}
