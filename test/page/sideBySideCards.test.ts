import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

import { lineHunks } from "../../src/core/mapping/lineDiff";
import { isChromeProbe, type ChromeProbe } from "../../src/core/export/chromeMarks";
import { isPageChrome } from "../../src/page/features/rawCopy";
import { installSideBySide } from "../../src/page/modules/sideBySide";
import { DomDocument, DomElement } from "./sideBySideDom";

/**
 * The cards of the side-by-side diff (modules/sideBySide.ts) on a DOM stand-in (sideBySideDom.ts), so
 * the file runs where no browser is installed (the `static` CI job). The module is fed the
 * `previewBaselineDiff` payload (rendered HEAD html plus the line hunks). What needs layout and CSS
 * (the two columns, the hidden original) is checked in Chromium by test/visual/capture_sbs_checks.py.
 */

const BASE_TEXT = ["Alpha stays", "", "The quick red fox", "", "Gone paragraph", "", "Omega tail", ""].join("\n");
const CURRENT_TEXT = ["Alpha stays", "", "The quick brown fox", "", "Omega tail", "", "New paragraph", ""].join("\n");

const BASELINE_HTML = [
  '<p data-line="1">Alpha stays</p>',
  '<p data-line="3">The quick red fox</p>',
  '<p data-line="5">Gone paragraph</p>',
  '<p data-line="7">Omega tail</p>',
].join("");

const PAGE_HTML = `
<button data-sphinx-preview-sbs-toggle></button>
<main id="sphinx-myst-preview-content">
<p data-line="1" id="keep">Alpha stays</p>
<p data-line="3" data-sphinx-preview-changed="true" id="changed">The quick brown fox</p>
<p data-line="5" id="omega">Omega tail</p>
<p data-line="7" data-sphinx-preview-changed="true" id="added">New paragraph</p>
</main>`;

interface Opened {
  document: DomDocument;
  module: ReturnType<typeof installSideBySide>;
  posted: unknown[];
  layouts: { count: number };
  element(id: string): DomElement;
  cards(): DomElement[];
}

function open(pageHtml = PAGE_HTML, initialSideBySide?: boolean): Opened {
  const document = new DomDocument(pageHtml);
  document.documentElement.setAttribute("data-sphinx-preview-sbs", "off");
  const posted: unknown[] = [];
  const layouts = { count: 0 };
  const module = installSideBySide(
    document as unknown as Document,
    { postMessage: (message: unknown) => posted.push(message) },
    { documentId: "file:///a.md", revision: 7, requestId: 1, ...(initialSideBySide === undefined ? {} : { initialSideBySide }) },
    () => { layouts.count += 1; },
  );
  return {
    document,
    module,
    posted,
    layouts,
    element: (id) => document.getElementById(id)!,
    cards: () => document.body.querySelectorAll("[data-okf-sbs-card]"),
  };
}

function toggle(opened: Opened): void {
  opened.document.querySelector("[data-sphinx-preview-sbs-toggle]")!.click();
}

function sendBaseline(opened: Opened): void {
  opened.module.setBaseline({ html: BASELINE_HTML, hunks: lineHunks(BASE_TEXT, CURRENT_TEXT), revision: 7, available: true });
}

function setEditMode(opened: Opened, on: boolean): void {
  if (on) opened.document.documentElement.setAttribute("data-sphinx-preview-edit-mode", "on");
  else opened.document.documentElement.removeAttribute("data-sphinx-preview-edit-mode");
  opened.module.sync();
}

interface CardView {
  kind: string | null;
  left: string;
  right: string;
  leftWords: string[];
  rightWords: string[];
}

function cardViews(opened: Opened): CardView[] {
  return opened.cards().map((card) => {
    const left = card.querySelector('[data-okf-sbs-side="base"]')!;
    const right = card.querySelector('[data-okf-sbs-side="current"]')!;
    const words = (side: DomElement): string[] => side.querySelectorAll("[data-okf-sbs-word]").map((word) => word.textContent);
    return {
      kind: card.getAttribute("data-okf-sbs-card"),
      left: left.textContent.trim(),
      right: right.textContent.trim(),
      leftWords: words(left),
      rightWords: words(right),
    };
  });
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-009#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-009#S5
test("CR147: a changed block is a card with HEAD left, now right and the words marked", () => {
  const opened = open();
  toggle(opened);
  sendBaseline(opened);
  const changed = cardViews(opened).find((card) => card.kind === "changed");
  assert.ok(changed, "a changed card exists");
  assert.equal(changed.left, "The quick red fox");
  assert.equal(changed.right, "The quick brown fox");
  assert.deepEqual(changed.leftWords, ["red"]);
  assert.deepEqual(changed.rightWords, ["brown"]);
  // The unchanged blocks get no card and the card copies carry no page id.
  assert.equal(opened.cards().length, 3);
  assert.equal(opened.cards().flatMap((card) => card.querySelectorAll("[id]")).length, 0);
  assert.equal(opened.element("keep").hasAttribute("data-okf-sbs-replaced"), false);
  assert.ok(opened.layouts.count > 0, "the page is told the layout changed");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-009#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-009#S8
test("CR147: an added block has an empty left side and a removed block an empty right side", () => {
  const opened = open();
  toggle(opened);
  sendBaseline(opened);
  const all = cardViews(opened);
  const added = all.find((card) => card.right === "New paragraph");
  assert.ok(added, "the added block has a card");
  assert.equal(added.kind, "added");
  assert.equal(added.left, "");
  assert.deepEqual(added.rightWords, []);
  const removed = all.find((card) => card.left === "Gone paragraph");
  assert.ok(removed, "the removed block comes back");
  assert.equal(removed.kind, "removed");
  assert.equal(removed.right, "");
  // The removed block shows where it was: before the paragraph that followed it.
  const card = opened.cards().find((element) => element.getAttribute("data-okf-sbs-card") === "removed")!;
  assert.equal(card.nextElementSibling?.getAttribute("id"), "omega");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-009#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-009#S5
test("CR147: the original of a changed block is marked replaced while its card shows, and the file text is untouched", () => {
  const opened = open();
  toggle(opened);
  sendBaseline(opened);
  // The CSS hides what carries the mark (checked in Chromium by the visual campaign).
  assert.equal(opened.element("changed").getAttribute("data-okf-sbs-replaced"), "");
  assert.equal(opened.element("keep").hasAttribute("data-okf-sbs-replaced"), false);
  // The green bar mark of the original stays, so the bars come back when the diff goes off.
  assert.equal(opened.element("changed").getAttribute("data-sphinx-preview-changed"), "true");
  assert.equal(opened.element("changed").textContent, "The quick brown fox");
  assert.equal(opened.document.documentElement.getAttribute("data-sphinx-preview-sbs"), "on");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-009#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-009#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-008#S2
test("CR147: edit mode shows and builds no cards and keeps the green bars; leaving it brings them back", () => {
  const opened = open();
  toggle(opened);
  sendBaseline(opened);
  setEditMode(opened, true);
  assert.equal(opened.cards().length, 0, "no card in edit mode");
  assert.equal(opened.document.body.querySelectorAll("[data-okf-sbs-replaced]").length, 0);
  assert.equal(opened.element("changed").getAttribute("data-sphinx-preview-changed"), "true");
  assert.equal(opened.element("added").getAttribute("data-sphinx-preview-changed"), "true");
  setEditMode(opened, false);
  assert.equal(opened.cards().length, 3, "the cards return after edit mode");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-009#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-009#S6
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-008#S1
test("CR147: toggling the diff off removes the cards and restores the default", () => {
  const opened = open();
  toggle(opened);
  sendBaseline(opened);
  assert.equal(opened.cards().length, 3);
  toggle(opened);
  assert.equal(opened.cards().length, 0);
  assert.equal(opened.document.body.querySelectorAll("[data-okf-sbs-replaced]").length, 0);
  assert.equal(opened.document.documentElement.getAttribute("data-sphinx-preview-sbs"), "off");
  assert.equal(opened.element("changed").getAttribute("data-sphinx-preview-changed"), "true");
  assert.equal(opened.posted.length, 2, "the host is told about both switches");
});

/**
 * CR 234: the buffer of the real-window scenario incoming-changes (test/integration/realWindowGaps.ts)
 * after its last edit: one paragraph edited, one added, and the paragraph before the edited one removed.
 */
const INCOMING_FIXTURE = path.resolve(__dirname, "../../../test/integration/fixtures/incoming-changes.md");

function incomingTexts(): { committed: string; current: string } {
  const committed = fs.readFileSync(INCOMING_FIXTURE, "utf8");
  const lines = committed.split("\n");
  const edited = lines.findIndex((line) => line.startsWith("This paragraph will change"));
  lines[edited] = "This paragraph changed in the buffer and is not saved.";
  lines.splice(lines.length - 1, 0, "", "A paragraph added after the commit.");
  const removed = lines.findIndex((line) => line.startsWith("This paragraph stays as committed"));
  lines.splice(removed, 2);
  return { committed, current: lines.join("\n") };
}

const INCOMING_BASELINE_HTML = [
  '<h1 data-line="1">Incoming changes</h1>',
  '<p data-line="3">This paragraph stays as committed.</p>',
  '<p data-line="5">This paragraph will change in the buffer.</p>',
  '<ul data-line="7" data-end-line="8"><li data-line="7">a committed item</li><li data-line="8">another committed item</li></ul>',
  '<p data-line="10">The last committed paragraph.</p>',
].join("");

const INCOMING_PAGE_HTML = `
<button data-sphinx-preview-sbs-toggle></button>
<main id="sphinx-myst-preview-content">
<h1 data-line="1" id="title">Incoming changes</h1>
<p data-line="3" data-sphinx-preview-changed="true" id="edited">This paragraph changed in the buffer and is not saved.</p>
<ul data-line="5" data-end-line="6" id="list"><li data-line="5">a committed item</li><li data-line="6">another committed item</li></ul>
<p data-line="8" id="last">The last committed paragraph.</p>
<p data-line="10" data-sphinx-preview-changed="true" id="added">A paragraph added after the commit.</p>
</main>`;

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-009#S5
test("CR234: a paragraph removed next to an edited one is a removed card, the edited one is paired with its own last-commit text", () => {
  const { committed, current } = incomingTexts();
  assert.equal(current.split("\n")[2], "This paragraph changed in the buffer and is not saved.", "the page lines follow the buffer");
  const opened = open(INCOMING_PAGE_HTML);
  toggle(opened);
  opened.module.setBaseline({ html: INCOMING_BASELINE_HTML, hunks: lineHunks(committed, current), revision: 7, available: true });
  const all = cardViews(opened);
  assert.deepEqual(all.map((card) => [card.kind, card.left, card.right]), [
    ["removed", "This paragraph stays as committed.", ""],
    ["changed", "This paragraph will change in the buffer.", "This paragraph changed in the buffer and is not saved."],
    ["added", "", "A paragraph added after the commit."],
  ]);
  const edited = all[1];
  assert.deepEqual(edited.leftWords, ["will change", "buffer."]);
  assert.deepEqual(edited.rightWords, ["changed", "buffer and is not saved."]);
  // The removed card stands where the removed paragraph was: right before the card of the edited one.
  const cards = opened.cards();
  assert.equal(cards[0].nextElementSibling, cards[1]);
  assert.equal(cards[1].nextElementSibling?.getAttribute("id"), "edited");
  assert.equal(opened.element("list").hasAttribute("data-okf-sbs-replaced"), false, "the unchanged list has no card");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-009#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-009#S8
test("CR234: two blocks inside one hunk do not share a last-commit block: the closer keeps it, the other is added", () => {
  const base = ["Alpha stays", "", "The quick red fox", "", "Omega tail", ""].join("\n");
  const current = ["Alpha stays", "", "The quick brown fox", "", "A new paragraph", "", "Omega tail", ""].join("\n");
  const hunks = lineHunks(base, current);
  assert.deepEqual(hunks, [{ baseStart: 3, baseEnd: 3, start: 3, end: 5 }], "one hunk holds both blocks");
  const opened = open(`
<button data-sphinx-preview-sbs-toggle></button>
<main id="sphinx-myst-preview-content">
<p data-line="1">Alpha stays</p>
<p data-line="3">The quick brown fox</p>
<p data-line="5">A new paragraph</p>
<p data-line="7">Omega tail</p>
</main>`);
  toggle(opened);
  opened.module.setBaseline({
    html: '<p data-line="1">Alpha stays</p><p data-line="3">The quick red fox</p><p data-line="5">Omega tail</p>',
    hunks,
    revision: 7,
    available: true,
  });
  assert.deepEqual(cardViews(opened).map((card) => [card.kind, card.left, card.right]), [
    ["changed", "The quick red fox", "The quick brown fox"],
    ["added", "", "A new paragraph"],
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-222#S1
test("CR463: a click on a block's bar asks for the baseline and shows the card of that block only; a second click closes it", () => {
  const opened = open();
  opened.module.toggleSingle({ element: opened.element("changed") as unknown as Element });
  assert.equal(opened.posted.length, 1);
  assert.equal((opened.posted[0] as { type: string }).type, "previewBaselineRequested");
  sendBaseline(opened);
  // The card of the clicked block, and the paragraph removed in the same hunk; the added block has none.
  const views = cardViews(opened);
  assert.deepEqual(views.map((view) => view.kind), ["changed", "removed"]);
  assert.equal(views[0].left, "The quick red fox");
  assert.equal(views[0].right, "The quick brown fox");
  assert.deepEqual(views[0].leftWords, ["red"]);
  assert.equal(opened.cards().every((card) => card.hasAttribute("data-okf-sbs-single")), true, "the CSS keeps a single card while the global diff is off");
  assert.equal(opened.element("changed").getAttribute("data-okf-sbs-replaced"), "single");
  assert.equal(opened.document.documentElement.getAttribute("data-sphinx-preview-sbs"), "off");
  assert.equal(opened.element("added").hasAttribute("data-okf-sbs-replaced"), false);
  // A second click on the same bar closes the card and leaves the block as it was.
  opened.module.toggleSingle({ element: opened.element("changed") as unknown as Element });
  assert.equal(opened.cards().length, 0);
  assert.equal(opened.element("changed").hasAttribute("data-okf-sbs-replaced"), false);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-222#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-222#S3
test("CR463: Escape closes the single card, edit mode takes the click away, and the Side-by-side button still shows every card", () => {
  const opened = open();
  opened.module.toggleSingle({ element: opened.element("changed") as unknown as Element });
  sendBaseline(opened);
  assert.equal(opened.cards().length, 2);
  opened.document.pressKey("Escape");
  assert.equal(opened.cards().length, 0, "Escape closes the card");
  // Edit mode: no card, and no request to the host.
  setEditMode(opened, true);
  const before = opened.posted.length;
  opened.module.toggleSingle({ element: opened.element("changed") as unknown as Element });
  assert.equal(opened.posted.length, before);
  assert.equal(opened.cards().length, 0);
  setEditMode(opened, false);
  // The global button keeps working: every changed block gets its card.
  toggle(opened);
  sendBaseline(opened);
  assert.equal(opened.cards().length, 3);
  assert.equal(opened.element("changed").getAttribute("data-okf-sbs-replaced"), "");
  // A single click has nothing to add while every card shows.
  const posted = opened.posted.length;
  opened.module.toggleSingle({ element: opened.element("changed") as unknown as Element });
  assert.equal(opened.posted.length, posted);
  assert.equal(opened.cards().length, 3);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-222#S2
test("CR463: a click on a removed-lines marker shows the removed card of that hunk, in place", () => {
  const base = ["Alpha", "", "Gone paragraph", "", "Omega", ""].join("\n");
  const current = ["Alpha", "", "Omega", ""].join("\n");
  const hunks = lineHunks(base, current);
  const removed = hunks.find((hunk) => hunk.end < hunk.start)!;
  assert.ok(removed, "a removal hunk exists");
  const opened = open('<main id="sphinx-myst-preview-content"><p data-line="1">Alpha</p><p data-line="3" id="omega">Omega</p></main>');
  const marker = { removed: { start: removed.start, baseStart: removed.baseStart, baseEnd: removed.baseEnd } };
  opened.module.toggleSingle(marker);
  opened.module.setBaseline({
    html: '<p data-line="1">Alpha</p><p data-line="3">Gone paragraph</p><p data-line="5">Omega</p>',
    hunks,
    revision: 7,
    available: true,
  });
  const views = cardViews(opened);
  assert.equal(views.length, 1);
  assert.equal(views[0].kind, "removed");
  assert.equal(views[0].left, "Gone paragraph");
  assert.equal(views[0].right, "");
  assert.equal(opened.cards()[0].nextElementSibling?.getAttribute("id"), "omega", "the card sits where the lines were");
  opened.module.toggleSingle(marker);
  assert.equal(opened.cards().length, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-222#S1
test("CR463: after a content change with the diff off, the next click on the same bar opens its card at once", () => {
  const document = new DomDocument(PAGE_HTML);
  document.documentElement.setAttribute("data-sphinx-preview-sbs", "off");
  const posted: unknown[] = [];
  const context = { documentId: "file:///a.md", revision: 7, requestId: 1 };
  const module = installSideBySide(document as unknown as Document, { postMessage: (message: unknown) => posted.push(message) }, context, () => undefined);
  const target = { element: document.getElementById("changed") as unknown as Element };
  module.toggleSingle(target);
  module.setBaseline({ html: BASELINE_HTML, hunks: lineHunks(BASE_TEXT, CURRENT_TEXT), revision: 7, available: true });
  assert.equal(document.body.querySelectorAll("[data-okf-sbs-card]").length, 2);
  // The page content changes (a new revision): the card goes, and so does the open state.
  context.revision = 8;
  module.apply();
  assert.equal(document.body.querySelectorAll("[data-okf-sbs-card]").length, 0);
  // The next click is an open, not a close: it asks the host again and shows the card on the answer.
  const before = posted.length;
  module.toggleSingle(target);
  assert.equal(posted.length, before + 1);
  module.setBaseline({ html: BASELINE_HTML, hunks: lineHunks(BASE_TEXT, CURRENT_TEXT), revision: 8, available: true });
  assert.equal(document.body.querySelectorAll("[data-okf-sbs-card]").length, 2);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-222#S1
test("CR463: a click on a bar whose card is not showing opens it again instead of closing nothing", () => {
  const opened = open();
  const target = { element: opened.element("changed") as unknown as Element };
  opened.module.toggleSingle(target);
  // No baseline answered yet: nothing shows, so the bar is not open.
  assert.equal(opened.cards().length, 0);
  const before = opened.posted.length;
  opened.module.toggleSingle(target);
  assert.equal(opened.posted.length, before + 1, "the second click asks the host again");
  sendBaseline(opened);
  assert.equal(opened.cards().length, 2);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-008#S1
test("CR579: a page that starts on is pressed, labelled to hide, draws the cards of its baseline and never posts off", () => {
  const opened = open(PAGE_HTML, true);
  const button = opened.document.querySelector("[data-sphinx-preview-sbs-toggle]")!;
  assert.equal(opened.module.on(), true);
  assert.equal(opened.document.documentElement.getAttribute("data-sphinx-preview-sbs"), "on");
  assert.equal(button.getAttribute("aria-pressed"), "true");
  assert.equal(button.getAttribute("title"), "Hide side-by-side changes since last commit");
  assert.equal(opened.cards().length, 0, "no card before the baseline");
  sendBaseline(opened);
  assert.equal(opened.cards().length, 3);
  assert.deepEqual(opened.posted, [], "a page that starts on tells the host nothing by itself");
  // The button turns it off and tells the host.
  toggle(opened);
  assert.equal(opened.cards().length, 0);
  assert.deepEqual(opened.posted.map((message) => (message as { on: boolean }).on), [false]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-008#S1
test("CR579: a page that starts with the choice off or absent is as before: off, and a baseline is answered with off", () => {
  for (const initial of [false, undefined]) {
    const opened = open(PAGE_HTML, initial);
    assert.equal(opened.module.on(), false);
    assert.equal(opened.document.documentElement.getAttribute("data-sphinx-preview-sbs"), "off");
    sendBaseline(opened);
    assert.equal(opened.cards().length, 0);
    assert.deepEqual(opened.posted.map((message) => (message as { on: boolean }).on), [false]);
  }
});

function unavailable(opened: Opened, revision = 7): void {
  opened.module.setBaseline({ html: "", hunks: [], revision, available: false });
}

function messages(opened: Opened): DomElement[] {
  return opened.document.body.querySelectorAll("[data-okf-sbs-unavailable]");
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-236#S1
test("CR579: an unavailable baseline while on shows one status message at the top of the content and no card", () => {
  const opened = open(PAGE_HTML, true);
  unavailable(opened);
  assert.equal(messages(opened).length, 1);
  const message = messages(opened)[0];
  assert.equal(message.getAttribute("role"), "status");
  assert.equal(message.textContent, "No comparison with the last commit is available for this document.");
  assert.equal(message.parentNode, opened.document.getElementById("sphinx-myst-preview-content"));
  assert.equal(message.parentNode?.children[0], message, "the first element of the content");
  assert.equal(opened.cards().length, 0);
  assert.equal(opened.document.documentElement.getAttribute("data-sphinx-preview-sbs"), "on", "the mode stays on");
  assert.ok(opened.layouts.count > 0, "the page is told the layout changed");
  // The same answer again leaves the one message (no second element, nothing re-announced).
  unavailable(opened);
  assert.equal(messages(opened).length, 1);
  assert.equal(messages(opened)[0], message);
  assert.deepEqual(opened.posted, []);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-236#S2
test("CR579: the message goes when an available baseline arrives, the mode goes off, edit mode starts or the content is replaced", () => {
  const opened = open(PAGE_HTML, true);
  unavailable(opened);
  assert.equal(messages(opened).length, 1);
  // An available baseline: cards, no message.
  sendBaseline(opened);
  assert.equal(messages(opened).length, 0);
  assert.equal(opened.cards().length, 3);
  // Edit mode hides it and leaving edit mode brings it back.
  unavailable(opened);
  assert.equal(messages(opened).length, 1);
  assert.equal(opened.cards().length, 0);
  setEditMode(opened, true);
  assert.equal(messages(opened).length, 0, "no message in edit mode");
  setEditMode(opened, false);
  assert.equal(messages(opened).length, 1, "the diff state is as it was");
  // The mode off takes it back, and turning it on shows it again for the held baseline.
  toggle(opened);
  assert.equal(messages(opened).length, 0);
  toggle(opened);
  assert.equal(messages(opened).length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-236#S2
test("CR579: replaced content takes the message back until the baseline of its render arrives", () => {
  const document = new DomDocument(PAGE_HTML);
  const context = { documentId: "file:///a.md", revision: 7, requestId: 1, initialSideBySide: true };
  const module = installSideBySide(document as unknown as Document, { postMessage: () => undefined }, context, () => undefined);
  module.setBaseline({ html: "", hunks: [], revision: 7, available: false });
  assert.equal(document.body.querySelectorAll("[data-okf-sbs-unavailable]").length, 1);
  context.revision = 8;
  module.apply();
  assert.equal(document.body.querySelectorAll("[data-okf-sbs-unavailable]").length, 0, "the baseline of the older render says nothing now");
  module.setBaseline({ html: "", hunks: [], revision: 8, available: false });
  assert.equal(document.body.querySelectorAll("[data-okf-sbs-unavailable]").length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-236#S2
test("CR579: a page that is off shows no message, and a message of another render draws nothing", () => {
  const off = open();
  unavailable(off);
  assert.equal(messages(off).length, 0);
  const other = open(PAGE_HTML, true);
  unavailable(other, 6);
  assert.equal(messages(other).length, 0, "an unavailable baseline of another revision says nothing");
  other.module.setBaseline({ html: BASELINE_HTML, hunks: lineHunks(BASE_TEXT, CURRENT_TEXT), revision: 6, available: true });
  assert.equal(other.cards().length, 0, "a baseline of another revision draws no card");
  assert.equal(other.document.body.querySelectorAll("[data-okf-sbs-replaced]").length, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-236#S2
test("CR579: with preview.showIncomingChanges off, no message and no card show, and both come back with the setting", () => {
  const opened = open(PAGE_HTML, true);
  const root = opened.document.documentElement;
  unavailable(opened);
  assert.equal(messages(opened).length, 1);
  root.setAttribute("data-okf-incoming-changes", "false");
  opened.module.apply();
  assert.equal(messages(opened).length, 0);
  // A baseline that arrives while the setting is off draws nothing either.
  sendBaseline(opened);
  assert.equal(opened.cards().length, 0);
  unavailable(opened);
  assert.equal(messages(opened).length, 0);
  assert.equal(opened.module.on(), true, "the choice is kept");
  root.setAttribute("data-okf-incoming-changes", "true");
  opened.module.apply();
  assert.equal(messages(opened).length, 1, "the held baseline says so again");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-236#S3
test("CR579: the message is page chrome: no copy and no export carries it", () => {
  const opened = open(PAGE_HTML, true);
  unavailable(opened);
  const probe = (element: DomElement): ChromeProbe => ({
    tagName: element.tagName.toLowerCase(),
    hasClass: () => false,
    attributeNames: () => Array.from(element.attrs.keys()),
  });
  assert.equal(isPageChrome(probe(messages(opened)[0])), true, "the raw copy leaves it out");
  assert.equal(isChromeProbe(probe(messages(opened)[0])), true, "the HTML export leaves it out");
  assert.equal(isPageChrome(probe(opened.element("keep"))), false);
});
