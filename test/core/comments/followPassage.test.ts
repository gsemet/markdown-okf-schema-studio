import * as assert from "node:assert/strict";
import { test } from "node:test";

import { codeTargetAt, findCodeTarget } from "../../../src/core/comments/codeTarget";
import {
  followCodeTarget, followLines, followRange, followSelection, type FollowedSelection,
} from "../../../src/core/comments/followPassage";
import { type CommentSelection, serializeThreadBlock, type ThreadComment } from "../../../src/core/comments/inFileFormat";
import { planNewThread, type SourceRange } from "../../../src/core/comments/inFilePlacement";

const message = (id: string): ThreadComment => ({ id, author: "Ada", createdAt: "2026-12-23T10:00:00.000Z", body: "why?" });
const doc = (...lines: string[]): string => `${lines.join("\n")}\n`;

/** The source range of the `nth` place of `passage` in `text`. */
function range(text: string, passage: string, nth = 0): SourceRange {
  let start = -1;
  for (let index = 0; index <= nth; index += 1) start = text.indexOf(passage, start + 1);
  assert.ok(start >= 0, `${passage} in ${text}`);
  return { kind: "offsets", start, end: start + passage.length };
}

/** The line (1-based) and the text of where the passage went, else why it did not. */
function followed(old: string, next: string, passage: string, nth = 0): string {
  const to = followRange(old, next, range(old, passage, nth));
  if (typeof to === "string") return to;
  return `${next.slice(0, to.start).split(/\n/u).length}:${next.slice(to.start, to.end)}`;
}

/** A selection of `passage` in the element on `line` (to `endLine`) whose rendered text is `text`. */
function selection(line: number, text: string, passage: string, endLine = line): CommentSelection {
  const offset = text.indexOf(passage);
  assert.ok(offset >= 0, `${passage} in ${text}`);
  const edge = { line, endLine, text };
  return { kind: "range", start: { ...edge, offset }, end: { ...edge, offset: offset + passage.length } };
}

const thread = serializeThreadBlock("t_9", false, [message("c_1")], "\n").split("\n");
const replied = serializeThreadBlock("t_9", false, [message("c_1"), message("c_2")], "\n").split("\n");

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S1
test("a reply added to another thread, above or below, leaves the passage followed", () => {
  const above = (block: string[]) => doc("# Title", "", "Other words.", "", ...block, "", "The passage stays here.");
  assert.equal(followed(above(thread), above(replied), "passage"), `${above(replied).split("\n").indexOf("The passage stays here.") + 1}:passage`);
  const below = (block: string[]) => doc("# Title", "", "The passage stays here.", "", "Other words.", "", ...block);
  assert.equal(followed(below(thread), below(replied), "passage"), "3:passage");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S1
test("lines added above, and a section moved as a whole, move the passage with them", () => {
  const old = doc("# One", "", "First words.", "", "## Two", "", "Keep these words.", "", "## Three", "", "Last words.");
  assert.equal(followed(old, doc("new", "lines", "", old.trimEnd()), "these"), "10:these");
  const moved = doc("# One", "", "First words.", "", "## Three", "", "Last words.", "", "## Two", "", "Keep these words.");
  assert.equal(followed(old, moved, "these"), "11:these");
});

const rows = Array.from({ length: 10 }, (_, index) => `| row ${index + 1} | Yes |`);
const table = (lines: string[]) => doc("Intro.", "", "| Name | OK |", "|------|----|", ...lines, "", "Outro.");

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S1
test("one cell among ten twins is followed when its row is written once and the change is elsewhere", () => {
  const old = table(rows);
  const next = doc("A new first line.", old.trimEnd());
  assert.equal(followed(old, next, "Yes", 6), "12:Yes");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S2
test("identical rows with one added or removed and no line written once between are a doubt", () => {
  const twins = Array<string>(4).fill("| item | Yes |");
  const old = table(twins);
  for (const next of [table([...twins, "| item | Yes |"]), table(twins.slice(1))]) {
    assert.equal(followed(old, next, "Yes", 1), "doubtful");
    assert.equal(followLines(old, next, { start: 6, end: 6 }), "doubtful");
  }
  // Rows that stay the same number, with the change outside the table, are followed.
  assert.equal(followed(old, doc("New.", old.trimEnd()), "Yes", 1), "7:Yes");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S2
test("another word of the same paragraph changed: the passage is followed", () => {
  const old = doc("# Title", "", "The quick brown fox jumps.", "", "End.");
  assert.equal(followed(old, old.replace("brown", "red"), "quick"), "3:quick");
  assert.equal(followed(old, doc("Above.", "", old.replace("brown", "red").trimEnd()), "jumps"), "5:jumps");
  const two = doc("# Title", "", "Line one of the paragraph", "and the x = 1 line", "and x = 1 again.", "", "End.");
  assert.equal(followed(two, two.replace("Line one", "Line 1"), "the x = 1"), "4:the x = 1");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S3
test("a passage changed, removed, or removed and written elsewhere is not followed", () => {
  const old = doc("# Title", "", "The quick brown fox jumps.", "", "Second paragraph.", "", "## End");
  assert.equal(followed(old, old.replace("quick", "slow"), "quick"), "changed");
  assert.equal(followed(old, old.replace("quick", "quickest"), "quick"), "changed");
  assert.equal(followed(old, old.replace("The quick brown fox jumps.\n\n", ""), "quick"), "changed");
  const elsewhere = old.replace("quick ", "").replace("Second paragraph.", "Second quick paragraph.");
  assert.equal(followed(old, elsewhere, "quick"), "changed");
  const farther = old.replace("quick ", "").replace("## End", "## End\n\nA quick note.");
  assert.equal(followed(old, farther, "quick"), "changed");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S2
test("a changed line that now holds the passage twice is a doubt", () => {
  const old = doc("# Title", "", "Take the left door.", "", "End.");
  assert.equal(followed(old, old.replace("Take", "Never the left one, take"), "the left"), "doubtful");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S1
test("two outside changes, one on each side of the passage, leave it followed", () => {
  const old = doc("# Title", "", "Before.", "", "The passage here.", "", "After.");
  const next = old.replace("Before.", "Changed before.\n\nAdded.").replace("After.", "Changed after.");
  assert.equal(followed(old, next, "passage"), "7:passage");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S1
test("a whole block is followed when it moved and not when one of its lines changed", () => {
  const old = doc("# Title", "", "```text", "one", "two", "```", "", "End.");
  const moved = doc("New.", "", old.trimEnd());
  assert.deepEqual(followLines(old, moved, { start: 3, end: 6 }), { start: 5, end: 8 });
  assert.equal(followLines(old, moved.replace("two", "2"), { start: 3, end: 6 }), "changed");
  assert.equal(followLines(old, old.replace("one\ntwo", "one\nnew\ntwo"), { start: 3, end: 6 }), "changed");
  assert.deepEqual(followSelection(old, moved, { kind: "block", line: 3, endLine: 7 }), {
    selection: { kind: "block", line: 5, endLine: 8 },
  });
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S1
test("the source of a picture is followed when it moved and not when its address changed", () => {
  const old = doc("# Title", "", "See ![the settings](images/settings.png) here.", "", "End.");
  const picture = "![the settings](images/settings.png)";
  assert.equal(followed(old, doc("New.", "", old.trimEnd()), picture), `5:${picture}`);
  assert.equal(followed(old, old.replace("here", "there"), picture), `3:${picture}`);
  assert.equal(followed(old, old.replace("settings.png", "other.png"), picture), "changed");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S2
test("line endings alone are no change of the passage", () => {
  const twins = table(Array<string>(3).fill("| item | Yes |"));
  const crlf = twins.replace(/\n/gu, "\r\n");
  const to = followRange(twins, crlf, range(twins, "Yes", 2)) as SourceRange;
  assert.deepEqual(to, range(crlf, "Yes", 2));
  assert.deepEqual(followRange(crlf, twins, range(crlf, "Yes", 2)), range(twins, "Yes", 2));
  const lines = doc("# Title", "", "first line", "second line");
  assert.deepEqual(
    followRange(lines, lines.replace(/\n/gu, "\r\n"), range(lines, "line\nsecond")),
    { kind: "offsets", start: 17, end: 29 },
  );
  assert.deepEqual(followLines(lines, lines.trimEnd(), { start: 3, end: 4 }), { start: 3, end: 4 });
});

/** The new text with the comment placed where the selection of the old text went. */
async function place(old: string, next: string, chosen: CommentSelection): Promise<string> {
  const to = followSelection(old, next, chosen) as FollowedSelection;
  assert.equal(typeof to, "object", String(to));
  const placed = await planNewThread(next, to.selection, { id: "t_1", resolved: false, comments: [message("c_1")] });
  assert.ok("edits" in placed, "refused" in placed ? placed.refused : "");
  assert.equal(placed.exact, true);
  const start = placed.edits.map((edit) => edit.text).join("");
  assert.ok(start.includes("COMMENT:t_1:start"));
  return [...placed.edits].sort((one, other) => other.start - one.start)
    .reduce((text, edit) => text.slice(0, edit.start) + edit.text + text.slice(edit.end), next);
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S1
test("a followed selection keeps its element when its lines moved, else names source offsets", async () => {
  const text = "The quick brown fox jumps.";
  const old = doc("# Title", "", text, "", "End.");
  const moved = followSelection(old, doc("New.", "", old.trimEnd()), selection(3, text, "quick")) as FollowedSelection;
  assert.deepEqual(moved.selection, selection(5, text, "quick"));
  assert.deepEqual(moved.passage!.old, range(old, "quick"));
  const reworded = old.replace("brown", "red");
  assert.deepEqual((followSelection(old, reworded, selection(3, text, "quick")) as FollowedSelection).selection, range(reworded, "quick"));
  assert.ok((await place(old, reworded, selection(3, text, "jumps"))).includes("<!-- COMMENT:t_1:start -->jumps<!-- COMMENT:t_1:end -->"));
  assert.equal(followSelection(old, old.replace("quick", "slow"), selection(3, text, "quick")), "changed");
});

const CODE = ["```python", "def one():", "    total = 0", "    return total", "```"];
const code = (lines: string[]) => doc("# Title", "", ...lines, "", "End.");
const shown = CODE.slice(1, -1).join("\n");

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S1
test("a passage of code is followed to its new positions when another line of its block changed", () => {
  const old = code(CODE);
  const content = `${shown}\n`;
  const at = content.indexOf("return");
  const target = codeTargetAt(content, 1, at, at + "return total".length);
  const chosen = selection(3, content, "return total", 7);
  const cases = [
    { lines: [CODE[0]!, "def two():", ...CODE.slice(2)], line: 3 },
    { lines: [...CODE.slice(0, 2), "    other = 1", ...CODE.slice(2)], line: 4 },
  ];
  for (const { lines, line } of cases) {
    const next = code(lines);
    const to = followSelection(old, next, chosen) as FollowedSelection;
    assert.equal(typeof to, "object", String(to));
    const moved = followCodeTarget(old, next, to.passage!.old, to.passage!.new, target)!;
    assert.deepEqual(moved.start, { line, column: 5 });
    assert.equal(findCodeTarget(lines.slice(1, -1).join("\n"), moved)!.exact, true);
  }
  // A line of code changed on the left of the passage moves its columns; the line keeps other words.
  const summed = [...CODE.slice(0, 3), "    return total  # grand sum", "```"];
  const indented = code([...CODE.slice(0, 3), "    if x: return total  # grand sum", "```"]);
  const written = `${summed.slice(1, -1).join("\n")}\n`;
  const to = followSelection(code(summed), indented, selection(3, written, "return total", 7)) as FollowedSelection;
  assert.deepEqual(followCodeTarget(code(summed), indented, to.passage!.old, to.passage!.new, target)!.start, { line: 3, column: 11 });
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S2
test("a passage of code with a twin in its block is a doubt when the run around it broke", () => {
  const block = ["```python", "x = 1", "value = load()", "value = load()", "y = 2", "```"];
  const old = code(block);
  assert.equal(followed(old, code(block.map((line) => line === "y = 2" ? "y = 3" : line)), "load()", 1), "doubtful");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S2
test("a range outside the text, or lines outside it, are a doubt", () => {
  const old = doc("One.", "Two.");
  assert.equal(followRange(old, old, { start: 0, end: 0 }), "doubtful");
  assert.equal(followRange(old, old, { start: 0, end: 99 }), "doubtful");
  assert.equal(followLines(old, old, { start: 2, end: 3 }), "doubtful");
});

/** The old text without its line `gone`, with `gained` rewritten. */
const removed = (old: string, gone: string, gained: string, written: string): string =>
  old.replace(gone, "").replace(gained, written);

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S3
test("a removed passage is not followed into the next or the previous paragraph", () => {
  const old = doc("# Title", "", "The cat sat.", "", "A dog ran.", "", "## End");
  assert.equal(followed(old, removed(old, "The cat sat.\n\n", "A dog ran.", "A dog ran after the cat."), "cat"), "changed");
  assert.equal(followed(old, removed(old, "The cat sat.\n\n", "A dog ran.", "A dog ran. The cat sat."), "The cat sat."), "changed");
  const before = doc("# Title", "", "A dog ran.", "", "The cat sat.", "", "## End");
  assert.equal(followed(before, removed(before, "\n\nThe cat sat.", "A dog ran.", "A dog ran after the cat."), "cat"), "changed");
  const picture = "![the settings](images/settings.png)";
  const shown = doc("# Title", "", `See ${picture} here.`, "", "Other words.", "", "End.");
  assert.equal(followed(shown, removed(shown, `See ${picture} here.\n\n`, "Other words.", `Other ${picture} words.`), picture), "changed");
  // Nor when lines are also added after it, or what follows it changed.
  const gained = removed(old, "The cat sat.\n\n", "A dog ran.", "A dog ran after the cat.");
  assert.equal(followed(old, gained.replace("## End", "New.\n\n## End"), "cat"), "changed");
  assert.equal(followed(old, gained.replace("## End", "## The end"), "cat"), "changed");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S3
test("a removed passage is not followed into another list item", () => {
  const old = doc("# Title", "", "- the cat sat", "- a dog ran", "- a bird flew", "", "End.");
  assert.equal(followed(old, removed(old, "- the cat sat\n", "a dog ran", "a dog ran after the cat"), "cat"), "changed");
  assert.equal(followed(old, removed(old, "- a dog ran\n", "the cat sat", "the cat sat by the dog"), "dog"), "changed");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S3
test("a removed passage is not followed into another table row", () => {
  const old = table(["| Ann | cat |", "| Bob | dog |", "| Cyd | owl |"]);
  assert.equal(followed(old, removed(old, "| Ann | cat |\n", "| dog |", "| dog, cat |"), "cat"), "changed");
  assert.equal(followed(old, removed(old, "| Bob | dog |\n", "| cat |", "| cat, dog |"), "dog"), "changed");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S3
test("a removed passage of code is not followed into another line, block or paragraph", () => {
  const old = code(["```python", "first = load()", "other = 2", "last = 3", "```"]);
  assert.equal(followed(old, removed(old, "first = load()\n", "other = 2", "other = load()"), "load()"), "changed");
  const two = code(["```python", "first = load()", "other = 2", "```"]);
  assert.equal(followed(two, removed(two, "first = load()\n", "other = 2", "other = load()"), "load()"), "changed");
  const outside = doc("# Title", "", "```python", "x = load()", "y = 1", "```", "Call it once.", "", "End.");
  assert.equal(followed(outside, removed(outside, "x = load()\n", "Call it once.", "Call load() once."), "load()"), "changed");
  const blocks = doc("# Title", "", "```python", "x = load()", "```", "", "```python", "z = 2", "```", "", "End.");
  assert.equal(followed(blocks, removed(blocks, "```python\nx = load()\n```\n\n", "z = 2", "z = load()"), "load()"), "changed");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S3
test("a passage removed and written elsewhere in its paragraph, or in a new one at its place, is not followed", () => {
  const old = doc("# Title", "", "The cat sat.", "", "End.");
  assert.equal(followed(old, old.replace("The cat sat.", "I like my cat."), "cat"), "changed");
  const long = doc("# Title", "", "The cat sat.", "A dog ran.", "Birds flew home.", "", "End.");
  const moved = long.replace("The cat sat.\nA dog ran.", "A dog ran after the cat.");
  assert.equal(followed(long, moved, "cat"), "changed");
  assert.equal(followed(long, long.replace("The cat sat.\nA dog ran.", "A dog ran to the cat."), "cat"), "changed");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S2
test("another word of the same list item, row or short paragraph changed, others staying: followed", () => {
  const list = doc("# Title", "", "- the black cat sat", "- a dog ran", "", "End.");
  assert.equal(followed(list, list.replace("sat", "slept"), "cat"), "3:cat");
  const rows3 = table(["| Ann | tall | cat |", "| Bob | tall | dog |"]);
  assert.equal(followed(rows3, rows3.replace("tall", "small"), "cat"), "5:cat");
  const short = doc("# Title", "", "Hello big world.", "", "End.");
  assert.equal(followed(short, short.replace("world", "there"), "Hello"), "3:Hello");
  // Lines added right above or below the edited paragraph.
  const edited = short.replace("world", "there");
  assert.equal(followed(short, edited.replace("Hello", "New.\n\nHello"), "Hello"), "5:Hello");
  assert.equal(followed(short, edited.replace("End.", "New.\n\nEnd."), "Hello"), "3:Hello");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S2
test("another comment placed on the same paragraph is not another block around the passage", () => {
  const old = doc("# Title", "", "The quick brown fox jumps.", "", "End.");
  const next = doc(
    "# Title", "", "The quick brown <!-- COMMENT:t_9:start -->fox<!-- COMMENT:t_9:end --> jumps.", "", ...thread, "", "End.",
  );
  assert.equal(followed(old, next, "quick"), "3:quick");
});

/** A document whose one block, or run of lines, is `written`. */
const around = (...written: string[]): string => doc("# Title", "", "Above words.", "", ...written, "", "## Below");
const inTable = (...lines: string[]): string => around("| Name | State | Ok |", "|---|---|---|", ...lines);
const inCode = (...lines: string[]): string => around("```python", ...lines, "```");

/** A passage of a text that was replaced: what stands there now holds it, and must not take the comment. */
function replaced(cases: ReadonlyArray<readonly [string, string, string]>, wrap: (line: string) => string = around): void {
  for (const [was, now, passage] of cases) assert.equal(followed(wrap(was), wrap(now), passage), "changed", `${was} -> ${now}`);
}

const SOUR = "Never pour sour milk down the kitchen sink.";

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S3
test("a block that keeps no other word was replaced, however few it had", () => {
  replaced([
    ["Buy milk.", SOUR, "milk"],
    ["- Buy milk.", `- ${SOUR}`, "milk"],
    ["## Buy milk", `## ${SOUR}`, "milk"],
    ["milk", "pour milk", "milk"],
    ["Buy the milk.", "Never Buy the milk again today.", "Buy the milk"],
    ["## Install the server", "## Restart the server", "server"],
  ]);
  replaced([["| milk | buy | x |", "| Never pour sour milk | down the sink | y |", "milk"]], (line) => inTable(line));
  replaced([["| one | beta |", "| first | beta |", "beta"]], (line) => around("| A | B |", "|--|--|", line));
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S3
test("common words, short words and markup kept around a passage do not show its block", () => {
  replaced([
    ["Buy the milk.", "Never pour the milk down the sink.", "milk"],
    ["The milk.", "Never pour the milk down the sink.", "milk"],
    ["It is in the box.", "He was in the box.", "box"],
    ["Sell a car.", "Rent a car now please, somebody.", "car"],
    ["We go to it by car.", "Do it by boat or by car.", "car"],
    ["Step 1: milk.", "Item 1: pour the milk.", "milk"],
    ["1. Buy milk.", `1. ${SOUR}`, "milk"],
    ["- [x] Buy milk.", `- [x] ${SOUR}`, "milk"],
    ["> Buy milk.", `> ${SOUR}`, "milk"],
    ["<p>Buy milk</p>", "<p>Never pour sour milk down</p>", "milk"],
    ["Buy milk [here](https://a.test/shop).", "Never waste milk, see [there](https://a.test/shop).", "milk"],
    ["Buy milk {doc}`a`.", "Never pour sour milk down {doc}`b`.", "milk"],
    ["Buy milk[^1].", "Never pour sour milk down[^1].", "milk"],
    ["Restart the payment server nightly.", "Backup the payment server weekly.", "server"],
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S3
test("a sentence, a cell or a line of code written in place of another does not take its passage", () => {
  const first = "The first point stays exactly here.";
  const end = "The closing remark also remains.";
  replaced([
    [`${first} Buy milk. ${end}`, `${first} ${SOUR} ${end}`, "milk"],
    [`${first} Buy the milk. ${end}`, `${first} Never pour the milk away. ${end}`, "milk"],
    [`Buy milk. ${end}`, `Never pour sour milk away. ${end}`, "milk"],
    [`${first}\nBuy milk.\n${end}`, `${first}\nNever pour sour milk away.\n${end}`, "milk"],
    [`${first} Buy milk. ${end}`, `${first} ${end.replace("remark", "milk remark")}`, "milk"],
  ]);
  replaced([["| Ann | open | buy milk |", "| Ann | open | never pour milk |", "milk"]], (line) => inTable(line));
  replaced([
    ["total = price * rate", 'log.info("exchange rate")', "rate"],
    ["x = load(path)", "x = 1  # load(path) is gone", "load(path)"],
  ], (line) => inCode(line, "y = 2", "z = 3"));
  replaced([["return total", "# never return total here", "return total"]], (line) => inCode("a = 1", line, "b = 2"));
  // The language of the fence is no line of the block.
  replaced([["print(milk)", "# never pour milk away", "milk"]], (line) => inCode(line));
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S3
test("a table row written with another first cell, or a passage that left its column, is not followed", () => {
  const old = inTable("| Ann | open | Yes |", "| Cyd | shut | No |");
  assert.equal(followed(old, old.replace("Ann", "Bob"), "Yes"), "changed");
  assert.equal(followed(old, old.replace("Ann", "Bob"), "open"), "changed");
  assert.equal(followed(old, old.replace("open | Yes", "Yes | open"), "Yes"), "changed");
  const twins = inTable("| Ann | Yes | Yes |");
  assert.equal(followed(twins, twins.replace("| Yes |", "| No |"), "Yes"), "doubtful");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S2
test("an edited block keeps its passage: a word, a sentence added, a line of code", () => {
  const kept = (was: string, now: string, passage: string, wrap: (line: string) => string = around): void => {
    assert.equal(followed(wrap(was), wrap(now), passage).split(":").slice(1).join(":"), passage, `${was} -> ${now}`);
  };
  kept("Alpha beta gamma.", "Alpha beta delta.", "beta");
  kept("Buy the fresh milk.", "Buy the fresh milk. Then we will call the plumber about that leak.", "milk");
  kept("Buy the fresh milk.", "Before noon, and without fail: Buy the fresh milk.", "milk");
  kept("Stop. Buy the fresh milk today. Go.", "Stop. Buy the fresh bread and milk today. Go.", "milk");
  kept("Le serveur redémarre chaque nuit.", "Le serveur redémarre chaque soir.", "serveur");
  kept("Alpha beta gamma delta\nepsilon zeta.", "Alpha beta gamma\ndelta epsilon zeta.", "beta");
  kept("## Install the payment server", "## Restart the payment server", "server");
  kept("| Ann | open | the tall black cat |", "| Ann | open | the tall white cat |", "cat", (line) => inTable(line));
  kept("total = price * rate", "total = price * rate  # euros", "rate", (line) => inCode(line));
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S2
test("a passage with no letter nor digit is followed when another word changed, not into new text", () => {
  for (const sign of ["→", "🚀"]) {
    const old = around(`Deploy the service ${sign} then watch.`);
    assert.equal(followed(old, old.replace("watch", "rest"), sign), `5:${sign}`);
    assert.equal(followed(old, around(`Turn back now ${sign} or wait.`), sign), "changed");
    assert.equal(followed(around(`A ${sign} B.`), around(`C ${sign} D.`), sign), "changed");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S3
test("an alert marker, an attribute, an entity or a contraction kept does not show a block", () => {
  replaced([
    ["> [!NOTE]\n> Buy milk.", "> [!NOTE]\n> milk shortage.", "milk"],
    ["## Buy milk {#shopping}", "## milk shortage {#shopping}", "milk"],
    ["## Buy milk {.shopping}", "## milk shortage {.shopping}", "milk"],
    ["&nbsp; Buy milk.", "&nbsp; milk shortage.", "milk"],
    ["Don't pour milk.", "Don't milk cows.", "milk"],
    ["It doesn't need milk.", "It doesn't milk cows.", "milk"],
  ]);
});
