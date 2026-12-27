/**
 * The page-state messages (readiness, scrolling, reveal, the toolbar toggles and the inline edits)
 * used to be validated by one boolean chain in the host. They now have one validator per type in
 * the protocol registry. This test keeps that chain, frozen as it was (with the wire field renamed
 * to `revision`), as the oracle, and checks that the registry accepts exactly the same messages on
 * a corpus of well-formed messages, every single-field variant and every pair of variants.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { MAX_EDIT_TEXT_LENGTH, MAX_FIELD_NAME_LENGTH } from "../../../src/core/protocol/editLimits";
import { isPageToHostMessage } from "../../../src/core/protocol/pageToHost";
import { isPreviewThemeMode, isPreviewThemeModeChangedMessage } from "../../../src/core/state/previewTheme";

/** The validator of the page-state family before the protocol registry existed. */
function frozenStateValidator(value: unknown): boolean {
  if (!value || typeof value !== "object") {
    return false;
  }
  const message = value as Record<string, any>;
  const themeModeChange = isPreviewThemeModeChangedMessage(value);
  const validType = message.type === "previewReady"
    || message.type === "previewScroll"
    || message.type === "previewReveal"
    || message.type === "previewState"
    || message.type === "previewLink"
    || message.type === "previewLinkDiscover"
    || message.type === "previewRefresh"
    || message.type === "previewAnchorModeChanged"
    || message.type === "previewEditOpen"
    || message.type === "previewEditSave"
    || message.type === "previewEditCancel"
    || message.type === "previewFrontmatterSave"
    || message.type === "previewCheckboxToggle"
    || message.type === "previewEditModeChanged"
    || themeModeChange;
  const validLine = message.line === undefined
    || (Number.isSafeInteger(message.line) && message.line >= 1);
  const validEndLine = message.endLine === undefined
    || (Number.isSafeInteger(message.endLine) && message.endLine >= 1);
  const validSourceLine = message.sourceLine === undefined
    || (Number.isSafeInteger(message.sourceLine) && message.sourceLine >= 1);
  const validAnchorLine = message.anchorLine === undefined
    || (typeof message.anchorLine === "number" && Number.isFinite(message.anchorLine) && message.anchorLine >= 1);
  const validPin = (message.pinLine === undefined && message.pinViewportTop === undefined)
    || ((message.type === "previewFrontmatterSave"
      || (message.type === "previewEditSave" && message.final === true))
      && Number.isSafeInteger(message.pinLine)
      && message.pinLine >= 1
      && typeof message.pinViewportTop === "number"
      && Number.isFinite(message.pinViewportTop)
      && Math.abs(message.pinViewportTop) <= 100000);
  const validSelectionLine = message.selectionLine === undefined
    || (Number.isSafeInteger(message.selectionLine) && message.selectionLine >= 1);
  const validScrollTop = message.scrollTop === undefined
    || (typeof message.scrollTop === "number" && Number.isFinite(message.scrollTop) && message.scrollTop >= 0);
  const validThemeMode = message.previewThemeMode === undefined
    || isPreviewThemeMode(message.previewThemeMode);
  const validAnchorMode = message.anchorToEditor === undefined
    || typeof message.anchorToEditor === "boolean";
  const validEditMode = message.type === "previewEditModeChanged"
    ? typeof message.editMode === "boolean"
    : (message.editMode === undefined || typeof message.editMode === "boolean");
  const editRequest = message.type === "previewEditOpen"
    || message.type === "previewEditSave"
    || message.type === "previewEditCancel"
    || message.type === "previewFrontmatterSave"
    || message.type === "previewCheckboxToggle";
  const validEditRequest = !editRequest || (
    typeof message.editId === "string"
    && message.editId.length > 0
    && (message.type !== "previewFrontmatterSave"
      || (typeof message.fieldName === "string" && message.fieldName.length > 0
        && message.fieldName.length <= 1024))
    && (message.type === "previewFrontmatterSave"
      || (message.line !== undefined
        && message.endLine !== undefined
        && message.endLine >= message.line))
  );
  const validInsertAfterLine = message.insertAfterLine === undefined
    || ((message.type === "previewEditOpen"
      || message.type === "previewEditSave"
      || message.type === "previewEditCancel")
      && Number.isSafeInteger(message.insertAfterLine)
      && message.insertAfterLine >= 0);
  const validBlockEditOpen = message.blockEditOpen === undefined
    || (message.type === "previewReady" && typeof message.blockEditOpen === "boolean");
  const validEditPayload = message.type !== "previewEditSave"
    || (typeof message.originalText === "string" && typeof message.editedText === "string"
      && message.originalText.length <= 1024 * 1024 && message.editedText.length <= 1024 * 1024);
  const validEditFinal = message.final === undefined
    || (message.type === "previewEditSave" && typeof message.final === "boolean");
  const validFrontmatterPayload = message.type !== "previewFrontmatterSave"
    || message.frontmatterAction === "remove"
    || Object.prototype.hasOwnProperty.call(message, "fieldValue");
  const validFrontmatterFormat = message.fieldValueFormat === undefined
    || (message.type === "previewFrontmatterSave" && message.fieldValueFormat === "yaml");
  const validFrontmatterStyle = message.fieldValueStyle === undefined
    || (message.type === "previewFrontmatterSave"
      && message.fieldValueStyle === "plain"
      && message.frontmatterAction === undefined
      && message.fieldValueFormat === undefined);
  const validFlush = message.flush === undefined
    || ((message.type === "previewFrontmatterSave" || message.type === "previewEditSave")
      && message.flush === true);
  const validFrontmatterKey = message.newFieldName === undefined
    || (message.type === "previewFrontmatterSave" && typeof message.newFieldName === "string"
      && message.newFieldName.length <= 1024);
  const validCheckbox = message.type !== "previewCheckboxToggle"
    ? message.column === undefined && message.checked === undefined
    : Number.isSafeInteger(message.column) && message.column >= 0
      && typeof message.checked === "boolean"
      && message.line === message.endLine;
  const validAfterField = message.afterField === undefined
    || (message.type === "previewFrontmatterSave"
      && message.frontmatterAction === "add"
      && typeof message.afterField === "string"
      && message.afterField.length >= 1
      && message.afterField.length <= 1024
      && !/[\r\n]/u.test(message.afterField));
  const validFrontmatterAction = message.frontmatterAction === undefined
    || (message.type === "previewFrontmatterSave"
      && (message.frontmatterAction === "add" || message.frontmatterAction === "remove"));
  return validType
    && typeof message.documentId === "string"
    && Number.isSafeInteger(message.revision)
    && Number.isSafeInteger(message.requestId)
    && validLine && validEndLine && validSourceLine && validAnchorLine && validPin && validSelectionLine
    && validScrollTop && validThemeMode && validAnchorMode && validEditMode && validEditRequest
    && validInsertAfterLine && validBlockEditOpen && validEditPayload && validEditFinal
    && validFrontmatterPayload && validFrontmatterFormat && validFrontmatterKey && validFlush
    && validFrontmatterStyle && validFrontmatterAction && validAfterField && validCheckbox
    && (message.type !== "previewThemeModeChanged" || themeModeChange)
    && (message.type !== "previewAnchorModeChanged" || typeof message.anchorToEditor === "boolean")
    && (message.type !== "previewLinkDiscover" || (Array.isArray(message.requests)
      && message.requests.length <= 64
      && message.requests.every((request: unknown) => typeof request === "string" && request.length <= 4096)))
    && (message.request === undefined || typeof message.request === "string");
}

const envelope = { documentId: "file:///doc.md", revision: 4, requestId: 9 };

/** One well-formed message per page-state type (several for the types with variants). */
const BASES: ReadonlyArray<Record<string, unknown>> = [
  { type: "previewReady", ...envelope },
  { type: "previewReady", ...envelope, blockEditOpen: true },
  { type: "previewScroll", ...envelope, line: 3, anchorLine: 3.5, scrollTop: 10 },
  { type: "previewReveal", ...envelope, line: 3, activation: "click" },
  { type: "previewState", ...envelope, sourceLine: 2, scrollTop: 0, openDisclosures: [1] },
  { type: "previewLink", ...envelope, request: "other.md" },
  { type: "previewLinkDiscover", ...envelope, requests: ["a.md", "b.md"] },
  { type: "previewThemeModeChanged", ...envelope, previewThemeMode: "dark" },
  { type: "previewRefresh", ...envelope },
  { type: "previewAnchorModeChanged", ...envelope, anchorToEditor: false },
  { type: "previewEditModeChanged", ...envelope, editMode: true },
  { type: "previewEditOpen", ...envelope, editId: "e1", line: 3, endLine: 4 },
  { type: "previewEditOpen", ...envelope, editId: "e1", line: 3, endLine: 3, insertAfterLine: 0 },
  { type: "previewEditSave", ...envelope, editId: "e1", line: 3, endLine: 4, originalText: "a", editedText: "b", final: false },
  { type: "previewEditSave", ...envelope, editId: "e1", line: 3, endLine: 4, originalText: "a", editedText: "b",
    final: true, pinLine: 3, pinViewportTop: -20, flush: true },
  { type: "previewEditCancel", ...envelope, editId: "e1", line: 3, endLine: 4 },
  { type: "previewFrontmatterSave", ...envelope, editId: "f1", fieldName: "title", fieldValue: "x" },
  { type: "previewFrontmatterSave", ...envelope, editId: "f1", fieldName: "title", frontmatterAction: "remove" },
  { type: "previewFrontmatterSave", ...envelope, editId: "f1", fieldName: "new", frontmatterAction: "add",
    afterField: "title", fieldValue: 1, fieldValueFormat: "yaml" },
  { type: "previewFrontmatterSave", ...envelope, editId: "f1", fieldName: "k", fieldValue: "v", fieldValueStyle: "plain",
    newFieldName: "key", pinLine: 1, pinViewportTop: 0, flush: true },
  { type: "previewCheckboxToggle", ...envelope, editId: "c1", line: 5, endLine: 5, column: 2, checked: true },
];

/** Values each field is tried with: valid ones, invalid ones and absent. */
const VARIANTS: Readonly<Record<string, readonly unknown[]>> = {
  type: ["previewThemeModeChanged", "previewSomething", 7],
  documentId: [undefined, 3, "x".repeat(5000)],
  revision: [undefined, 1.5, "4", 0, -2],
  requestId: [undefined, Number.NaN, 2 ** 53],
  line: [undefined, 0, 1, 1.5, "3", 6],
  endLine: [undefined, 0, 2, 5, 9],
  sourceLine: [0, 2],
  anchorLine: [0.5, 1, Infinity, "2"],
  selectionLine: [0, 4],
  scrollTop: [-1, 0, Number.NaN],
  previewThemeMode: [undefined, "cream", "neon"],
  anchorToEditor: [undefined, true, "yes"],
  editMode: [undefined, false, 1],
  request: [undefined, "x.md", 4],
  editId: [undefined, "", "e2", 5],
  insertAfterLine: [undefined, 0, -1, 2.5],
  blockEditOpen: [undefined, false, "no"],
  originalText: [undefined, 3],
  editedText: [undefined, ""],
  final: [undefined, true, false, "true"],
  pinLine: [undefined, 0, 2],
  pinViewportTop: [undefined, 200000, 12, Number.NaN],
  flush: [undefined, true, false],
  fieldName: [undefined, "", "other"],
  fieldValue: [undefined, null],
  frontmatterAction: [undefined, "add", "remove", "rename"],
  afterField: [undefined, "", "a\nb", "x".repeat(1025), "title"],
  newFieldName: [undefined, 3, "renamed"],
  fieldValueFormat: [undefined, "yaml", "json"],
  fieldValueStyle: [undefined, "plain", "quoted"],
  column: [undefined, -1, 0, 1.5],
  checked: [undefined, false, "true"],
  requests: [undefined, [], ["a"], [1], Array.from({ length: 65 }, () => "x"), ["x".repeat(4097)]],
};

/** A message with one field replaced; `undefined` removes the field (not merely sets it). */
function withField(base: Record<string, unknown>, field: string, value: unknown): Record<string, unknown> {
  const next = { ...base };
  if (value === undefined) delete next[field];
  else next[field] = value;
  return next;
}

function variantsOf(base: Record<string, unknown>): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  for (const [field, values] of Object.entries(VARIANTS)) {
    for (const value of values) out.push(withField(base, field, value));
  }
  return out;
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-042#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-001#S7
// @tests_req SwRS-MDOKFSTUDIO-WORK-027#S2
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-054#S12
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-061#S2
test("the page-state validators accept exactly what the frozen validator accepted", () => {
  let checked = 0;
  let accepted = 0;
  const fields = Object.entries(VARIANTS);
  for (const base of BASES) {
    assert.equal(isPageToHostMessage(base), true, `well-formed ${String(base.type)}`);
    assert.equal(frozenStateValidator(base), true, `the oracle accepts ${String(base.type)}`);
    for (const single of variantsOf(base)) {
      const expected = frozenStateValidator(single);
      assert.equal(isPageToHostMessage(single), expected, JSON.stringify(single));
      checked += 1;
      if (expected) accepted += 1;
      // Pairs: the single variant combined with every variant of a later field.
      for (const [field, values] of fields) {
        for (const value of values) {
          const pair = withField(single, field, value);
          const pairExpected = frozenStateValidator(pair);
          assert.equal(isPageToHostMessage(pair), pairExpected, JSON.stringify(pair));
          checked += 1;
          if (pairExpected) accepted += 1;
        }
      }
    }
  }
  // The corpus is not vacuous: it holds many messages of both outcomes.
  assert.ok(checked > 100_000, `checked ${checked}`);
  assert.ok(accepted > 10_000 && checked - accepted > 10_000, `accepted ${accepted} of ${checked}`);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-042#S4
// @tests_req SwRS-MDOKFSTUDIO-FM-036#S3
// @tests_req SwRS-MDOKFSTUDIO-EDIT-071#S2
// Changed for CR-606: the oracle above holds the caps (1 MiB of text, 1024 characters of field name);
// the values at the cap and one over it are not in the cross-product, they would make it huge.
test("the edit messages accept editedText, originalText and fieldName at their cap and refuse one character over", () => {
  const save = { type: "previewEditSave", ...envelope, editId: "e1", line: 3, endLine: 4, originalText: "a", editedText: "b", final: true };
  const cap = MAX_EDIT_TEXT_LENGTH;
  assert.equal(cap, 1024 * 1024);
  for (const field of ["editedText", "originalText"]) {
    assert.equal(isPageToHostMessage({ ...save, [field]: "x".repeat(cap) }), true, `${field} at the cap`);
    assert.equal(isPageToHostMessage({ ...save, [field]: "x".repeat(cap + 1) }), false, `${field} one over`);
  }
  const field = { type: "previewFrontmatterSave", ...envelope, editId: "f1", fieldName: "title", fieldValue: "x" };
  assert.equal(isPageToHostMessage({ ...field, fieldName: "k".repeat(MAX_FIELD_NAME_LENGTH) }), true);
  assert.equal(isPageToHostMessage({ ...field, fieldName: "k".repeat(MAX_FIELD_NAME_LENGTH + 1) }), false);
  assert.equal(isPageToHostMessage({ ...field, newFieldName: "k".repeat(MAX_FIELD_NAME_LENGTH) }), true);
  assert.equal(isPageToHostMessage({ ...field, newFieldName: "k".repeat(MAX_FIELD_NAME_LENGTH + 1) }), false);
});

test("a page-state message keeps accepting a document id longer than the registered bound", () => {
  const long = { type: "previewScroll", documentId: "x".repeat(5000), revision: 1, requestId: 1, line: 2 };
  assert.equal(isPageToHostMessage(long), true);
  assert.equal(isPageToHostMessage({ ...long, type: "previewCopyText", editId: "e", text: "code", userGesture: true }), false);
});

test("non-objects and inherited keys are not page messages", () => {
  for (const value of [null, undefined, 0, "previewReady", []]) {
    assert.equal(isPageToHostMessage(value), false, String(value));
  }
  for (const type of ["__proto__", "constructor", "toString", "hasOwnProperty"]) {
    assert.equal(isPageToHostMessage({ type, ...envelope }), false, type);
  }
});

/** The verdict of the registry on `base` with each change applied on its own. */
function verdicts(base: Record<string, unknown>, changes: ReadonlyArray<Record<string, unknown>>): boolean[] {
  return changes.map((change) => isPageToHostMessage({ ...base, ...change }));
}

// @tests_req SwRS-MDOKFSTUDIO-TRUST-011#S3
test("the identity fields of an envelope are of their kind and the document id is bounded", () => {
  const copy = { type: "previewCopyText", ...envelope, editId: "e", text: "code", userGesture: true };
  assert.equal(isPageToHostMessage({ ...copy, documentId: "x".repeat(4096) }), true);
  assert.equal(isPageToHostMessage({ ...copy, documentId: "x".repeat(4097) }), false);
  const scroll = { type: "previewScroll", ...envelope, line: 2 };
  assert.equal(isPageToHostMessage({ ...scroll, documentId: "x".repeat(5000) }), true, "a page-state message");
  for (const base of [copy, scroll]) {
    assert.deepEqual(verdicts(base, [{ documentId: undefined }, { documentId: 3 }]), [false, false]);
    assert.deepEqual(verdicts(base, [
      { revision: 7, requestId: 3 },
      { revision: 1.5 },
      { requestId: "3" },
      { revision: Number.MAX_SAFE_INTEGER + 1 },
    ]), [true, false, false, false]);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-011#S4
// @tests_req SwRS-MDOKFSTUDIO-WORK-027#S7
test("the shared optional fields of a page-state message are of their kind and within their bounds", () => {
  const scroll = { type: "previewScroll", ...envelope, line: 2, anchorLine: 3.5, scrollTop: 120, request: "other.md" };
  assert.equal(isPageToHostMessage(scroll), true);
  const refused = [
    { line: 0 }, { endLine: 0 }, { sourceLine: 0 }, { selectionLine: 0 }, { line: 1.5 },
    { anchorLine: 0.5 }, { scrollTop: -1 }, { editMode: "yes" }, { anchorToEditor: "yes" },
    { previewThemeMode: "neon" }, { request: 4 },
  ];
  for (const change of refused) {
    assert.equal(isPageToHostMessage({ ...scroll, ...change }), false, JSON.stringify(change));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-011#S5
test("a field is accepted only on the message type that owns it", () => {
  const frontmatter = { type: "previewFrontmatterSave", ...envelope, editId: "f1", fieldName: "title", fieldValue: "x" };
  const save = { type: "previewEditSave", ...envelope, editId: "e1", line: 3, endLine: 5, originalText: "a", editedText: "b" };
  const cancel = { type: "previewEditCancel", ...envelope, editId: "e1", line: 3, endLine: 5 };
  const ready = { type: "previewReady", ...envelope };
  const scroll = { type: "previewScroll", ...envelope, line: 2 };
  const pin = { pinLine: 3, pinViewportTop: 120 };
  for (const accepted of [
    { ...frontmatter, ...pin }, { ...save, final: true, ...pin }, { ...ready, blockEditOpen: true },
    { ...save, final: false },
  ]) {
    assert.equal(isPageToHostMessage(accepted), true, JSON.stringify(accepted));
  }
  for (const refused of [
    { ...cancel, ...pin },
    { ...frontmatter, pinLine: 3, pinViewportTop: 100_001 },
    { ...frontmatter, pinLine: 3 },
    { ...frontmatter, pinViewportTop: 120 },
    { ...frontmatter, pinLine: 0, pinViewportTop: 120 },
    { ...ready, blockEditOpen: "yes" },
    { ...save, final: "true" },
    { ...scroll, blockEditOpen: true },
    { ...cancel, flush: true },
  ]) {
    assert.equal(isPageToHostMessage(refused), false, JSON.stringify(refused));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-011#S6
test("a block edit or checkbox request names its editor and its lines", () => {
  const lines = { ...envelope, editId: "e1", line: 3, endLine: 5 };
  for (const base of [
    { type: "previewEditOpen", ...lines },
    { type: "previewEditSave", ...lines, originalText: "a", editedText: "b" },
    { type: "previewEditCancel", ...lines },
    // A checkbox toggle is on one line and names its column and state (SwRS-MDOKFSTUDIO-EDIT-001).
    { type: "previewCheckboxToggle", ...lines, line: 5, column: 2, checked: true },
  ]) {
    assert.equal(isPageToHostMessage(base), true, base.type);
    assert.deepEqual(verdicts(base, [{ endLine: 2 }, { editId: undefined }, { editId: "" }]), [false, false, false], base.type);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-019#S1
test("the open of a table cell editor says so with cellEditor true, and no other message may", () => {
  const open = { type: "previewEditOpen", ...envelope, editId: "e1", line: 3, endLine: 5 };
  assert.equal(isPageToHostMessage({ ...open, cellEditor: true }), true);
  assert.equal(isPageToHostMessage(open), true, "a block editor says nothing");
  for (const bad of [false, "true", 1, null]) {
    assert.equal(isPageToHostMessage({ ...open, cellEditor: bad }), false, `cellEditor ${String(bad)}`);
  }
  assert.equal(isPageToHostMessage({ type: "previewEditCancel", ...envelope, editId: "e1", line: 3, endLine: 5, cellEditor: true }), false);
  assert.equal(isPageToHostMessage({ type: "previewReady", ...envelope, cellEditor: true }), false);
});
