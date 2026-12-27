import * as assert from "node:assert/strict";
import * as path from "node:path";
import { test } from "node:test";

import { renderMyst } from "../../../src/core/render/mystRenderer";
import { rewriteSphinxHtml } from "../../../src/core/security/html-sanitizer";
import { ResourcePolicy } from "../../../src/core/security/resource-policy";
import { attribute, findElement, findElements, hasClass, parseHtml, textContent } from "./dom";
import { createNodeFileSystem } from "../../../src/node-services/nodeFileSystem";

const workspaceRoot = path.resolve(__dirname, "../../../../../..");

async function render(source: string): Promise<{ html: string; doc: ReturnType<typeof parseHtml> }> {
  const { html } = await renderMyst(source);
  return { html, doc: parseHtml(html) };
}

const chips = (doc: ReturnType<typeof parseHtml>) => findElements(doc, (e) => hasClass(e, "okf-chip"));

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S2
test("a block comment renders as a positioned gray chip with a hidden body", async () => {
  const { doc } = await render("Before\n\n<!-- remember this -->\n\nAfter\n");
  const block = findElement(doc, (e) => hasClass(e, "okf-comment"));
  assert.ok(block, "block comment wrapper");
  assert.equal(block.tagName, "div");
  assert.equal(attribute(block, "data-line"), "3");
  assert.equal(attribute(block, "data-end-line"), "3");
  assert.equal(attribute(block, "data-okf-comment-kind"), "comment");
  const chip = chips(doc)[0];
  assert.equal(attribute(chip, "role"), "button");
  assert.equal(attribute(chip, "tabindex"), "0");
  assert.equal(attribute(chip, "title"), "remember this");
  assert.equal(hasClass(chip, "okf-chip--todo"), false);
  assert.equal(textContent(chip), "comment");
  const body = findElement(doc, (e) => hasClass(e, "okf-comment-body"));
  assert.ok(body && attribute(body, "hidden") !== undefined);
  assert.equal(textContent(body), "remember this");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S2
test("a multi-line block comment spans its source lines", async () => {
  const { doc } = await render("<!--\nline one\nline two\n-->\n\ntext\n");
  const block = findElement(doc, (e) => hasClass(e, "okf-comment"));
  assert.ok(block);
  assert.equal(attribute(block, "data-line"), "1");
  assert.equal(attribute(block, "data-end-line"), "4");
  assert.equal(attribute(chips(doc)[0], "title"), "line one\nline two");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S3
test("an inline comment renders as a chip inside its paragraph", async () => {
  const { doc } = await render("a <!-- inline note --> b\n");
  const paragraph = findElement(doc, (e) => e.tagName === "p");
  assert.ok(paragraph);
  const wrapper = findElement(paragraph, (e) => hasClass(e, "okf-comment"));
  assert.ok(wrapper);
  assert.equal(wrapper.tagName, "span");
  assert.equal(attribute(wrapper, "data-line"), undefined);
  assert.equal(attribute(chips(doc)[0], "title"), "inline note");
  const body = findElement(paragraph, (e) => hasClass(e, "okf-comment-body"));
  assert.equal(body?.tagName, "span");
  assert.equal(textContent(body!), "inline note");
});

test("a TODO comment is a green expandable chip", async () => {
  const { doc } = await render("<!-- TODO: finish the chapter -->\n");
  const block = findElement(doc, (e) => hasClass(e, "okf-comment"));
  assert.equal(attribute(block!, "data-okf-comment-kind"), "todo");
  const chip = chips(doc)[0];
  assert.ok(hasClass(chip, "okf-chip--todo"));
  assert.equal(textContent(chip), "TODO");
  assert.equal(attribute(chip, "title"), "TODO: finish the chapter");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-003#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-025#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-025#S5
test("a TODO comment is detected in any case, with or without a colon, on one or several lines", async () => {
  const sources = [
    "<!-- TODO -->", "<!-- todo cite the slop zone -->", "<!-- Todo: cite -->", "<!--TODO:cite-->",
    "<!--\nTODO: cite\nsecond line\n-->", "<!--\n  todo cite\n-->",
  ];
  for (const source of sources) {
    const { doc } = await render(`${source}\n`);
    const block = findElement(doc, (e) => hasClass(e, "okf-comment"));
    assert.equal(attribute(block!, "data-okf-comment-kind"), "todo", source);
    assert.ok(hasClass(chips(doc)[0], "okf-chip--todo"), source);
    assert.equal(textContent(chips(doc)[0]), "TODO", source);
  }
  for (const source of ["<!-- TODOS later -->", "<!-- TODO_x -->", "<!-- a TODO later -->", "<!-- note -->"]) {
    const { doc } = await render(`${source}\n`);
    const block = findElement(doc, (e) => hasClass(e, "okf-comment"));
    assert.equal(attribute(block!, "data-okf-comment-kind"), "comment", source);
    assert.equal(hasClass(chips(doc)[0], "okf-chip--todo"), false, source);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-003#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-003#S4
test("a comment body carries its literal edit-mode tag as data", async () => {
  const tagOf = async (source: string): Promise<string | undefined> => {
    const { doc } = await render(`${source}\n`);
    return attribute(findElement(doc, (e) => hasClass(e, "okf-comment-body"))!, "data-okf-tag");
  };
  assert.equal(await tagOf("<!-- a plain note -->"), "<!-- -->");
  assert.equal(await tagOf("<!-- TODO: cite the slop zone -->"), "<!-- TODO -->");
  assert.equal(await tagOf("<!-- todo lower -->"), "<!-- TODO -->");
  assert.equal(await tagOf("<!--\nTODO: a\nb\n-->"), "<!-- TODO -->");
  // The tag is a constant: the comment text never reaches the attribute.
  assert.equal(await tagOf('<!-- <img src=x onerror="alert(1)"> -->'), "<!-- -->");
  const inline = await render("a <!-- TODO inline --> b\n");
  assert.equal(attribute(findElement(inline.doc, (e) => hasClass(e, "okf-comment-body"))!, "data-okf-tag"), "<!-- TODO -->");
  const thread = await render("<!-- THREAD\nAda (2026-10-16 10:47):\n  first line\n-->\n");
  const body = findElement(thread.doc, (e) => hasClass(e, "okf-comment-body"));
  assert.ok(body);
  assert.equal(attribute(body, "data-okf-tag"), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-025#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-025#S2
test("the word TODO in prose becomes a green chip and the rest of the sentence is unchanged", async () => {
  const { doc } = await render("We still TODO this part, TODOs and todo stay plain.\n");
  const found = chips(doc);
  assert.equal(found.length, 1);
  assert.ok(hasClass(found[0], "okf-chip--todo"));
  const paragraph = findElement(doc, (e) => e.tagName === "p")!;
  assert.equal(textContent(paragraph), "We still TODO this part, TODOs and todo stay plain.");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-025#S3
test("TODO in code, inline code, link text and URLs is left alone", async () => {
  const { doc, html } = await render([
    "`TODO` and [TODO list](https://example.com/TODO) and https://example.com/TODO/x",
    "",
    "```",
    "TODO fenced",
    "```",
    "",
    "$TODO$",
    "",
  ].join("\n"));
  assert.equal(chips(doc).length, 0, html);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S6
test("tool comments stay hidden", async () => {
  const { doc, html } = await render([
    "<!-- markdownlint-disable MD013 -->",
    "",
    "<!-- prettier-ignore -->",
    "",
    "<!-- toc -->",
    "",
    "<!-- cspell:disable -->",
    "",
    "<!-- vale off -->",
    "",
    "text",
    "",
  ].join("\n"));
  assert.equal(chips(doc).length, 0, html);
  assert.equal(findElements(doc, (e) => hasClass(e, "okf-comment")).length, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S7
test("context tags still produce their admonition, with and without a comment inside", async () => {
  const plain = await render("<context>\n\ninner TODO text\n\n</context>\n");
  const admonition = findElement(plain.doc, (e) => hasClass(e, "myst-context-admonition"));
  assert.ok(admonition, plain.html);
  assert.match(textContent(admonition), /inner/u);
  assert.equal(chips(plain.doc).length, 1);
  const withComment = await render("<context>\n<!-- c -->\n</context>\n");
  const inner = findElement(withComment.doc, (e) => hasClass(e, "myst-context-admonition"));
  assert.ok(inner, withComment.html);
  assert.ok(findElement(inner, (e) => hasClass(e, "okf-comment")), withComment.html);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S3
test("a comment in a heading does not change the heading's id or attributes", async () => {
  const plain = await render("## Plan\n");
  const commented = await render("## Plan <!-- TODO fix later -->\n");
  const attributes = (doc: ReturnType<typeof parseHtml>) => {
    const h2 = findElement(doc, (e) => e.tagName === "h2")!;
    return h2.attrs.map((a) => `${a.name}=${a.value}`).sort();
  };
  assert.deepEqual(attributes(commented.doc), attributes(plain.doc));
  assert.equal(attribute(findElement(commented.doc, (e) => e.tagName === "h2")!, "id"), undefined);
});

test("data-line follows the frontmatter offset", async () => {
  const { doc } = await render("---\ntitle: x\n---\n\n<!-- note -->\n");
  const block = findElement(doc, (e) => hasClass(e, "okf-comment"));
  assert.equal(attribute(block!, "data-line"), "5");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S4
test("a comment followed by markup is never rendered as HTML", async () => {
  const { html, doc } = await render("<!-- x --><script>alert(1)</script>\n");
  assert.equal(findElements(doc, (e) => e.tagName === "script").length, 0);
  assert.doesNotMatch(html, /<script/u);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S4
test("comment text never reaches the DOM as HTML", async () => {
  const { html, doc } = await render("<!-- <img src=x onerror=alert(1)> & <b>bold</b> -->\n");
  assert.equal(findElements(doc, (e) => e.tagName === "img" || e.tagName === "b").length, 0, html);
  assert.equal(
    attribute(chips(doc)[0], "title"),
    "<img src=x onerror=alert(1)> & <b>bold</b>",
  );
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S8
test("chip markup survives the sanitizer without event attributes", async () => {
  const { html } = await renderMyst("<!-- note -->\n\nTODO here <!-- inline --> now\n");
  const rewritten = rewriteSphinxHtml(html, {
    outputRoot: workspaceRoot,
    policy: new ResourcePolicy(createNodeFileSystem(), []),
    nonce: "unit-nonce",
    resolveResource: () => undefined,
    resolveNavigation: () => ({ kind: "blocked" }),
  });
  const doc = parseHtml(rewritten.html);
  assert.equal(chips(doc).length, 3);
  assert.equal(findElements(doc, (e) => e.attrs.some((a) => a.name.startsWith("on"))).length, 0);
  assert.equal(attribute(chips(doc)[0], "role"), "button");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S5
test("a raw HTML table next to comments is unchanged", async () => {
  const { doc } = await render("<!-- c -->\n\n<table><tr><td>cell</td></tr></table>\n");
  assert.equal(findElements(doc, (e) => e.tagName === "td").length, 1);
});

const OKFKB_LIST = [
  "# okfkb",
  "",
  "<!-- generated by okfkb -->",
  "<!-- do not edit the list -->",
  "",
  "- first requirement",
  "- second requirement",
  "",
  "<!-- end of the list -->",
  "",
].join("\n");

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S5
test("comments before and after a list each render as a real comment chip, never as a `<!--` label", async () => {
  const { doc, html } = await render(OKFKB_LIST);
  const found = chips(doc);
  assert.equal(found.length, 3, html);
  for (const chip of found) {
    assert.equal(textContent(chip), "comment");
    assert.doesNotMatch(textContent(chip), /<!--/u);
  }
  assert.deepEqual(found.map((chip) => attribute(chip, "title")), [
    "generated by okfkb",
    "do not edit the list",
    "end of the list",
  ]);
  const list = findElement(doc, (e) => e.tagName === "ul");
  assert.ok(list);
  assert.equal(findElements(list, (e) => hasClass(e, "okf-comment")).length, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S5
test("comments written on one line, one after the other, are separate chips", async () => {
  const { doc, html } = await render("<!-- one --> <!-- TODO two -->\n<!-- markdownlint-disable -->\n\ntext\n");
  const found = chips(doc);
  assert.equal(found.length, 2, html);
  assert.deepEqual(found.map((chip) => textContent(chip)), ["comment", "TODO"]);
  assert.deepEqual(found.map((chip) => attribute(chip, "title")), ["one", "TODO two"]);
  assert.equal(findElements(doc, (e) => hasClass(e, "okf-comment-body")).length, 2);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S5
test("a list item can hold a comment chip between its items", async () => {
  const { doc } = await render("- one\n<!-- between -->\n- two\n");
  assert.deepEqual(chips(doc).map((chip) => textContent(chip)), ["comment"]);
});

const THREAD = "<!-- THREAD\nAda (2026-10-16 10:47):\n  first line\n  second line\nBob (2026-10-16 10:52):\n  a reply\n-->";

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-029#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-029#S2
test("a THREAD comment is a green thread chip with one entry per message", async () => {
  const { doc } = await render(`Before\n\n${THREAD}\n\nAfter\n`);
  const block = findElement(doc, (e) => hasClass(e, "okf-comment"));
  assert.ok(block);
  assert.equal(attribute(block, "data-okf-comment-kind"), "thread");
  assert.equal(attribute(block, "data-line"), "3");
  assert.equal(attribute(block, "data-end-line"), "9");
  const chip = chips(doc)[0];
  assert.ok(hasClass(chip, "okf-chip--thread"));
  assert.equal(attribute(chip, "role"), "button");
  assert.equal(attribute(chip, "aria-expanded"), "false");
  assert.equal(textContent(chip), "Ada (2)");
  assert.equal(attribute(block, "data-okf-thread-count"), "2");
  const body = findElement(doc, (e) => hasClass(e, "okf-comment-body"));
  assert.ok(body && attribute(body, "hidden") !== undefined);
  const messages = findElements(body, (e) => hasClass(e, "okf-thread-message"));
  assert.equal(messages.length, 2);
  assert.equal(textContent(findElement(messages[0], (e) => hasClass(e, "okf-thread-author"))!), "Ada");
  assert.equal(textContent(findElement(messages[0], (e) => hasClass(e, "okf-thread-date"))!), "2026-10-16 10:47");
  assert.equal(textContent(findElement(messages[0], (e) => hasClass(e, "okf-thread-text"))!), "first line\nsecond line");
  assert.equal(textContent(findElement(messages[1], (e) => hasClass(e, "okf-thread-text"))!), "a reply");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-029#S2
test("a THREAD comment with CRLF line ends and trailing spaces renders the same", async () => {
  const { doc } = await render(`${THREAD.replace(/\n/gu, "  \r\n")}\r\n`);
  const block = findElement(doc, (e) => hasClass(e, "okf-comment"));
  assert.equal(attribute(block!, "data-okf-comment-kind"), "thread");
  assert.equal(findElements(doc, (e) => hasClass(e, "okf-thread-message")).length, 2);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-029#S1
test("a single-message thread chip shows only the author", async () => {
  const { doc } = await render("<!-- THREAD\nAda (2026-10-16 10:47):\n  one\n-->\n");
  assert.equal(textContent(chips(doc)[0]), "Ada");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-029#S5
test("a THREAD without a valid message, or inside a paragraph, stays an ordinary comment", async () => {
  const bad = await render("<!-- THREAD\nno header\n-->\n");
  assert.equal(attribute(findElement(bad.doc, (e) => hasClass(e, "okf-comment"))!, "data-okf-comment-kind"), "comment");
  const inline = await render("a <!-- THREAD\nAda (2026-10-16 10:47):\n  x\n--> b\n");
  assert.equal(findElements(inline.doc, (e) => hasClass(e, "okf-chip--thread")).length, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S4
test("an image that fills its block renders the same with markers around it, in any container", async () => {
  const start = "<!-- COMMENT:t_1:start -->";
  const end = "<!-- COMMENT:t_1:end -->";
  const bare = (html: string): string => html
    .replace(/<(span|div) hidden data-okf-comment-(?:start|end)="t_1"><\/\1>/gu, "")
    .replace(/\sdata-(?:[a-z]+-)*line="[^"]*"/gu, "")
    .replace(/>\s+</gu, "><")
    .trim();
  // [before the line of the image, the start of that line, after the image]: the start marker ends
  // the line of text before the block, as the planner writes it.
  for (const [before, opening, after] of [
    ["Intro.\n\n- one", "\n- ", "\n"],
    ["Intro.", "\n\n> ", "\n"],
    ["Intro.", "\n\n:::{note}\n", "\n:::\n"],
    ["Term", "\n: ", "\n"],
  ] as const) {
    const source = `${before}${opening}![alt](a.png)${after}`;
    const { doc, html } = await render(`${before}${start}${opening}![alt](a.png)${end}${after}`);
    assert.equal(bare(html), bare((await render(source)).html), source);
    for (const side of ["start", "end"]) {
      assert.equal(findElements(doc, (e) => attribute(e, `data-okf-comment-${side}`) === "t_1").length, 1, html);
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S4
test("a marker between two raw tags of one paragraph keeps them in that paragraph", async () => {
  const image = "<img src=\"a.png\" alt=\"alt\">";
  const bare = (html: string): string => html
    .replace(/<(span|div) hidden data-okf-comment-(?:start|end)="t_1"><\/\1>/gu, "")
    .replace(/\sdata-(?:[a-z]+-)*line="[^"]*"/gu, "")
    .replace(/>\s+</gu, "><")
    .trim();
  const source = `Intro.\n\n${image}\n\n${image}\n`;
  const marked = `Intro.\n\n${image}\n<!-- COMMENT:t_1:end -->\n\n${image}\n`;
  const { html } = await render(marked);
  assert.equal(bare(html), bare((await render(source)).html), html);
  assert.match(html, /<span hidden data-okf-comment-end="t_1"><\/span>/u);
});

// A marker element after the image's paragraph would be the last child of the container and take
// the space the style removes under its last paragraph.
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S4
test("an end marker on the line under an img that closes a container goes into the image's paragraph", async () => {
  const image = "<img src=\"a.png\" alt=\"alt\">";
  const end = "<!-- COMMENT:t_1:end -->";
  for (const [before, after] of [[":::{note}\nwords\n\n", "\n:::\n"], ["> [!NOTE]\n> words\n>\n> ", "\n"]] as const) {
    const under = before.startsWith(">") ? `\n> ${end}` : `\n${end}`;
    const { doc, html } = await render(`${before}${image}${under}${after}`);
    const paragraph = findElement(doc, (e) => hasClass(e, "okf-html-block"))!;
    assert.ok(findElement(paragraph, (e) => attribute(e, "data-okf-comment-end") === "t_1"), html);
    // The marker has no line of its own: the paragraph still ends on the image's line.
    const bare = await render(`${before}${image}${after}`);
    const reference = findElement(bare.doc, (e) => hasClass(e, "okf-html-block"))!;
    for (const name of ["data-line", "data-end-line"]) assert.equal(attribute(paragraph, name), attribute(reference, name), html);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-047#S1
test("a heading after a number and a paragraph that opens with bold text render the same with markers", async () => {
  const start = "<!-- COMMENT:t_1:start -->";
  const end = "<!-- COMMENT:t_1:end -->";
  const bare = (html: string): string => html
    .replace(/<(span|div) hidden data-okf-comment-(?:start|end)="t_1"><\/\1>/gu, "")
    .replace(/\sdata-(?:[a-z]+-)*line="[^"]*"/gu, "")
    .replace(/>\s+</gu, "><")
    .trim();
  const thread = "<!-- COMMENT:t_1:thread\n<comment id=\"c_1\" name=\"Ada\" date=\"2026-12-09T09:29:45.615Z\">\nWhy?\n</comment>\n-->\n";
  // The two sources of CR 570, as the owner wrote them: [the text with markers, the text without].
  for (const [marked, plain, selector, words] of [
    [`## Decisions\n\n### D01. ${start}One daemon per user, thin clients around it${end}\n\n${thread}\n**Decision.** Text.\n`,
      "## Decisions\n\n### D01. One daemon per user, thin clients around it\n\n**Decision.** Text.\n",
      "h3", "One daemon per user, thin clients around it"],
    [`**Why.** Sign-in.\n\n**Rejected.** A ${start}self-contained CLI${end} per call: it pays.\n\n${thread}\nServes.\n`,
      "**Why.** Sign-in.\n\n**Rejected.** A self-contained CLI per call: it pays.\n\nServes.\n",
      "p", "self-contained CLI"],
  ] as const) {
    const { doc, html } = await render(marked);
    const reference = await render(plain);
    assert.equal(bare(html), bare(reference.html), marked);
    for (const side of ["start", "end"]) {
      const found = findElements(doc, (e) => attribute(e, `data-okf-comment-${side}`) === "t_1");
      assert.equal(found.length, 1, html);
      assert.equal(found[0]!.tagName, "span", "a marker inside a line of text is an inline element");
    }
    // The markers sit in the block that holds the words, between the same two pieces of text.
    const block = findElements(doc, (e) => e.tagName === selector && textContent(e).includes(words))[0];
    assert.ok(block, html);
    assert.equal(findElements(block, (e) => attribute(e, "data-okf-comment-start") === "t_1").length, 1, html);
    assert.equal(findElements(block, (e) => attribute(e, "data-okf-comment-end") === "t_1").length, 1, html);
    if (selector === "h3") {
      const heading = (d: ReturnType<typeof parseHtml>): string[] => findElement(d, (e) => e.tagName === "h3")!.attrs
        .map((a) => `${a.name}=${a.value}`).sort();
      assert.deepEqual(heading(doc), heading(reference.doc), "the heading's id and attributes do not change");
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S6
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S7
test("review thread markers become empty hidden elements and a thread block renders nothing", async () => {
  const source = [
    "Some <!-- COMMENT:t_1:start -->marked words<!-- COMMENT:t_1:end --> here.",
    "",
    "<!-- COMMENT:t_2:start -->",
    "",
    "| a |",
    "| - |",
    "",
    "<!-- COMMENT:t_2:end -->",
    "",
    "<!-- COMMENT:t_1:thread",
    '<comment id="c_1" name="Ada" date="2026-12-03T13:00:00.000Z">',
    "TODO body of the thread",
    "</comment>",
    "-->",
    "",
    "<!-- COMMENT:t_2:thread resolved",
    "-->",
    "",
  ].join("\n");
  for (const text of [source, source.replace(/\n/gu, "\r\n")]) {
    const { doc, html } = await render(text);
    assert.equal(chips(doc).length, 0, html);
    assert.equal(findElements(doc, (e) => hasClass(e, "okf-comment")).length, 0, html);
    assert.doesNotMatch(html, /COMMENT:|body of the thread|&lt;!--/u);
    const markers = (side: "start" | "end") => findElements(doc, (e) => attribute(e, `data-okf-comment-${side}`) !== undefined)
      .map((e) => [e.tagName, attribute(e, `data-okf-comment-${side}`), attribute(e, "hidden") !== undefined, textContent(e)]);
    assert.deepEqual(markers("start"), [["span", "t_1", true, ""], ["div", "t_2", true, ""]], html);
    assert.deepEqual(markers("end"), [["span", "t_1", true, ""], ["div", "t_2", true, ""]], html);
    assert.equal(findElements(doc, (e) => attribute(e, "data-sphinx-source-line") !== undefined
      && (attribute(e, "data-okf-comment-start") ?? attribute(e, "data-okf-comment-end")) !== undefined).length, 0, html);
  }
  const alone = await render("Text <!-- COMMENT:bad id:start --> and <!-- a note -->.\n");
  assert.equal(chips(alone.doc).length, 2, alone.html);
});
